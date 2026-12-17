# 地域食堂HP — Cloudflare Pages CI/CD

## 構成

GitHub preview → 静的ビルド・テスト → Cloudflare Pages preview → 人間が承認 → PRをmainへマージ → main CI → Pages production。
公開サイトにNode.jsサーバーは不要。server.jsは移行中の旧OMVとビルド時HTML生成にのみ残す。公開対象は dist/ の明示許可ファイルのみ。旧アクセス解析、スタッフ用画面、ポスター作成ツール、未匿名化写真を静的公開しない。

- 本番： https://kitchen.keyakigaoka.jp/ （現在のOMVを切替まで維持）
- プレビュー： https://preview.<PROJECT>.pages.dev/ （実際のURLはデプロイ後に確定）
- GA4：既存の G-ZW6GPBE9HQ を維持。本番独自ドメインのブラウザだけで読み込む。previewとpages.dev本番別名では計測しない。
- 予約・スタッフ：別ホストの既存業務サービスへ302。実際の接続先を確認するまで本番静的ビルド・公開を許可しない。過去の独自解析はOMVに保管。スタッフ画面の新しいアクセス解析値はGA4で確認する。旧独自解析APIへの新規ページビュー送信は停止。
- 開催日：JSONからビルド時にHTML生成、カウントダウンと開催終了後の表示はブラウザで日本時間に更新。
- プレビュー：noindex、外部リンク無効、GAなし。閲覧制限はCloudflare Access（noindexはアクセス制御ではない）。

## 1. 最初に旧OMV自動更新を停止（導入した場合のみ）

```bash
sudo systemctl disable --now keyaki-homepage-deploy.timer
```
既存の本番コンテナ、analytics-data、Cloudflare Tunnel/DNSは削除・変更しない。

## 2. Pages Direct Uploadプロジェクトを用意

GitHub Actionsのテスト合格がデプロイ条件となるため、PagesのGit自動連携は使わずDirect Uploadとする。Cloudflareの対象アカウントでWranglerにログインし、空のプロジェクトを作成（既存プロジェクトと名前が衝突しないように確認）。

```bash
npx wrangler@4 login
npx wrangler@4 pages project create keyaki-kitchen-homepage --production-branch=main
```

プロジェクト名は候補。作成されたPagesプロジェクトのproduction_branchがmainであることを確認。Cloudflare Accessでpreview URL（ブランチ別名と各デプロイURL）へのアクセスを許可したユーザーに限定。まだカスタムドメインを紐づけない。
参考: https://developers.cloudflare.com/pages/get-started/direct-upload/
https://developers.cloudflare.com/pages/configuration/preview-deployments/

## 3. GitHub Actionsの設定

Cloudflare API Tokensで対象アカウントの Account / Cloudflare Pages / Edit を許可した専用トークンを作成。DNS・他サービス権限は不要。トークンはGitHub Settings → Secrets and variables → Actions → Secretsに直接入力し、チャットやソースに貼らない。
https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/

Secrets:
- CLOUDFLARE_API_TOKEN
- CLOUDFLARE_ACCOUNT_ID

Variables:
- CF_PAGES_PROJECT = 作成したプロジェクト名
- CF_PRODUCTION_ENABLED = false（初期値）

設定後、previewブランチに新しいコミットをpushするか対象のActionsを再実行。verifyジョブが通るとdeploy-previewでdistをアップロードする。Actionsログで実際のデプロイURLとSHAを確認。未設定ならCIだけ実行し、公開しない。

Actionsのpages-preview artifactはテスト済み公開ファイル。初回の手動確認に使えるが、本番承認フローではdeploy-previewジョブの成功が必要。

## 4. 予約・スタッフ移行の検証

現在の /reserve/ は旧ドメインのパスであり、Pagesの静的配信に切り替えると既存のTunnelパスルーティングを失う可能性がある。独立したHTTPSホスト（例として reserve.keyakigaoka.jp、staff等、まだ未設定）を作成・検証する。既存の予約LINEログインのcallback、Cookie、CORS、リンク、QRを確認し、実際に予約可能であることをテスト。スタッフは既存認証の維持を確認。旧ポスター作成画面の利用有無も確認して必要なら別ホストへ。
GitHub Variablesに検証済みURLを設定：
- RESERVATION_URL
- STAFF_URL
いずれも本番HPとは別ホストのHTTPS URL。/reserve/ と /staff/、/analytics/ の旧リンクは _redirects で移送（末尾のパスを保持）。
本番向けのビルドは変数未設定時に失敗するようにしている。

## 5. 本番承認・切替

1. previewの実URL・コミットSHA・CI結果を確認。
2. ユーザーの明示承認を得る。CF_PRODUCTION_ENABLEDをtrueに設定する（承認前は禁止）。
3. preview→mainのPRをマージ。mainへの直接pushはデプロイ不可。main CIと、マージ元previewの実デプロイ成功、Git tree一致を確認して本番用ビルドとPagesアップロードを実行。
4. pages.dev本番URLで確認（この別名ではGA計測なし）。
5. Cloudflareのカスタムドメインで既存 kitchen.keyakigaoka.jp をPagesへ移行する。現在のTunnelと競合するため切替前にDNSとルーティングを記録し、復旧手順を準備。承認の上で切替。
6. 本番URL、予約、スタッフ画面、ポスター、GA4リアルタイムを確認。GA4の旧データは同一プロパティに保持。
7. 問題時はPagesのロールバック、初回切替なら旧TunnelへのDNS復旧。旧OMVは十分な確認が済むまで稼働させる。

## ローカルビルド

```bash
SITE_MODE=preview node scripts/build-static.cjs
python3 -m http.server 18095 --bind 127.0.0.1 --directory dist
```

現在はCloudflareアカウントへの直接操作が未実施。Pagesプロジェクト・Access・認証・予約/スタッフ実URL・DNSは要設定/検証。本番公開は禁止のまま。
