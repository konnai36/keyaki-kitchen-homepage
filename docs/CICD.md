# 地域食堂HP — Cloudflare Pages CI/CD

## 構成

GitHub preview → 静的ビルド・テスト → Cloudflare Pages preview → 人間が承認 → PRをmainへマージ → main CI → Pages production。
公開サイトにNode.jsサーバーは不要。server.jsは移行中の旧OMVとビルド時HTML生成にのみ残す。公開対象は dist/ の明示許可ファイルのみ。旧アクセス解析、スタッフ用画面、ポスター作成ツール、未匿名化写真を静的公開しない。

- 本番： https://kitchen.keyakigaoka.jp/ （現在のOMVを切替まで維持）
- プレビュー： https://preview.<PROJECT>.pages.dev/ （実際のURLはデプロイ後に確定）
- GA4：既存の G-ZW6GPBE9HQ を維持。本番独自ドメインのブラウザだけで読み込む。previewとpages.dev本番別名では計測しない。
- 予約：別ホストの既存予約サービスへ302。実際の接続先を確認するまで本番静的ビルド・公開を許可しない。スタッフ用アクセス解析画面は廃止しGA4に一本化。旧独自解析データはOMVに保管する。
- 開催日：JSONからビルド時にHTML生成、カウントダウンと開催終了後の表示はブラウザで日本時間に更新。
- プレビュー：noindex、外部リンク無効、GAなし。閲覧制限はCloudflare Access（noindexはアクセス制御ではない）。

## 1. 最初に旧OMV自動更新を停止（導入した場合のみ）

```bash
sudo systemctl disable --now keyaki-homepage-deploy.timer
```
既存の本番コンテナ、analytics-data、Cloudflare Tunnel/DNSは削除・変更しない。

## 2. Pages Git連携プロジェクトを用意

Cloudflare Pagesで既存のGitリポジトリをインポートし、konnai36/keyaki-kitchen-homepage を選択。
- プロジェクト名: keyaki-kitchen-homepage
- 本番ブランチ: main
- フレームワーク: なし
- ビルドコマンド: node scripts/build-pages.cjs
- 出力ディレクトリ: dist
- ルートディレクトリ: 空欄
- 環境変数: NODE_VERSION=22、CF_PRODUCTION_ENABLED=false（本番）

初回mainはビルドスクリプトがまだ存在しないため失敗する。意図した状態であり、mainに追加して回避しない。本番の自動デプロイは設定で停止し、プレビューブランチをpreviewのみに限定。previewをpushして自動デプロイする。Cloudflare Accessでpreview URL（ブランチ別名と各デプロイURL）へのアクセスを許可したユーザーに限定。まだカスタムドメインを紐づけない。

## 3. テストと公開制御

GitHub Actionsで静的ビルドの検証とPlaywrightを実行する。Cloudflare側のビルドではブランチを確認し、静的テストが合格した場合にdistを生成する。CloudflareとGitHub Actionsは並行実行され、previewへの配信そのものはPlaywright合格を待たない。人間へのプレビュー承認依頼は両方の成功を確認してから行う。GitHub直接連携のためAPIトークンは不要。本番は承認前にマージしない。可能ならmainの保護ルールでCIを必須にする。

## 4. 予約移行の検証

現在の /reserve/ は旧ドメインのパスであり、Pagesの静的配信に切り替えると既存のTunnelパスルーティングを失う可能性がある。独立したHTTPSホスト（例として reserve.keyakigaoka.jp、まだ未設定）を作成・検証する。既存の予約LINEログインのcallback、Cookie、CORS、リンク、QRを確認し、実際に予約可能であることをテスト。旧ポスター作成画面の利用有無も確認して必要なら別ホストへ。
Cloudflare Pagesの本番環境変数に検証済みURLを設定：
- RESERVATION_URL
本番HPとは別ホストのHTTPS URL。/reserve/ の旧リンクは _redirects で移送（末尾のパスを保持）。/staff/ と /analytics/ は廃止（404）。
本番向けのビルドは変数未設定時に失敗するようにしている。

## 5. 本番承認・切替

1. previewの実URL・コミットSHA・CI結果を確認。
2. ユーザーの明示承認を得る。Cloudflare Pagesの本番環境変数CF_PRODUCTION_ENABLEDをtrueに設定し、本番自動デプロイを有効にする（承認前は禁止）。
3. previewのCI・実デプロイ・承認済みSHAを確認してからpreview→mainのPRをマージする。直接pushは禁止する運用とし、可能ならmain保護で強制する。Cloudflareが静的テストを実行して本番をビルドする。
4. pages.dev本番URLで確認（この別名ではGA計測なし）。
5. Cloudflareのカスタムドメインで既存 kitchen.keyakigaoka.jp をPagesへ移行する。現在のTunnelと競合するため切替前にDNSとルーティングを記録し、復旧手順を準備。承認の上で切替。
6. 本番URL、予約、ポスター、GA4リアルタイムを確認。GA4の旧データは同一プロパティに保持。
7. 問題時はPagesのロールバック、初回切替なら旧TunnelへのDNS復旧。旧OMVは十分な確認が済むまで稼働させる。

## ローカルビルド

```bash
SITE_MODE=preview node scripts/build-static.cjs
python3 -m http.server 18095 --bind 127.0.0.1 --directory dist
```

現在はCloudflareアカウントへの直接操作が未実施。Pagesプロジェクト・Access・認証・予約実URL・DNSは要設定/検証。本番公開は禁止のまま。
