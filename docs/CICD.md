# けやきが丘地域食堂HP CI/CD運用

## 目的

相談 → AIによる編集 → 自動テスト → OMVプレビュー → 人間の承認 → 本番公開。既存の本番コンテナとアクセス解析データを維持する。

| 環境 | ブランチ | ポート | データ |
|---|---|---|---|
| 本番 | main | 8094（既存） | analytics-data（既存） |
| プレビュー | preview | 127.0.0.1:18095（候補、空き確認必須） | tmpfsのテスト解析 |
| 既存開発 | 任意 | 127.0.0.1:18094 | analytics-data-dev |

本番URL https://kitchen.keyakigaoka.jp/ は維持。プレビューは初期状態では外部非公開。プレビュー用の別ドメインを設定するなら、Cloudflare Accessを先に有効にし、プレビューの予約パスを本番予約サービスにルーティングしないこと。noindexだけではアクセス制御にならない。

## 日々の運用

1. ChatGPT/Codexと変更内容を相談し、previewブランチへコミット。
2. GitHub ActionsでJSON、ポスター画像、HTTP、スタッフ画面の認証、解析API、Playwright（PC/モバイル）の検証。スクリーンショットはActionsのartifact。
3. OMVが5分ごとにCI合格版を取得し、Docker候補をビルド・確認してプレビューに配置する。
4. 人間がプレビューを確認。NGならpreviewで再修正。OKなら当該コミットSHAを確認しpreview→mainのPRをマージする（AIに明示承認してマージを依頼してもよい）。
5. OMVがmainのCI合格、マージされたPR、プレビューSHA、Git treeの一致を照合し、プレビューと同一イメージを本番へ昇格する。直接mainにpushしただけでは公開しない。
6. 本番のHTTP・コンテンツ・画像を確認。異常時は旧イメージへ復帰を試みる。

承認から本番反映までの間にpreviewを進めないこと。mainの保護はGitHub設定で別途有効化推奨。リポジトリの書込権限は本番へのコード実行権限につながるため限定する。

## 初回セットアップ（OMV）

前提: git、Docker Compose v2、gh CLI、curl、openssl、flock、systemd。rootで実行する場合の例。既存Git認証や作業ツリーを壊さない。

```bash
sudo -i
cd /srv/keyaki-kitchen-homepage
git status --short
git remote -v
docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}} {{index .Config.Labels "com.docker.compose.project.config_files"}}' keyakigaoka-shokudo
ss -lnt | grep -E ':(8094|18094|18095)\b' || true
command -v gh
```

追跡ファイルのローカル修正がある場合は停止し、先に調整する。既存コンテナの構成が上記と異なる場合も停止する。

非公開リポジトリなので、デプロイ専用のfine-grained PAT（対象リポジトリのみ、Contents / Actions / Pull requests をRead、Metadata Read）を推奨。GitHubで発行し、以下のファイルにviで直接保存する。トークンはチャットやGitHubに貼らない。既にrootのgh認証がある場合はその利用も可能だが、最小権限の専用トークンを推奨。

```bash
umask 077
vi /etc/keyaki-homepage-deploy.env
chmod 600 /etc/keyaki-homepage-deploy.env
```

ファイル内容:
```ini
GH_TOKEN=発行した読み取り専用トークン
```

初回だけ現在のmain作業ツリーを変更せずpreviewを取得し、登録済みスクリプトをレビューして配置する。

```bash
set -a
. /etc/keyaki-homepage-deploy.env
set +a
gh auth status --hostname github.com
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' fetch https://github.com/konnai36/keyaki-kitchen-homepage.git +refs/heads/preview:refs/remotes/origin/preview
tmp=$(mktemp -d)
for f in site-deploy.sh keyaki-homepage-deploy.service keyaki-homepage-deploy.timer; do
  git show "origin/preview:ops/$f" > "$tmp/$f"
done
bash -n "$tmp/site-deploy.sh"
less "$tmp/site-deploy.sh"
install -m 0755 "$tmp/site-deploy.sh" /usr/local/sbin/keyaki-homepage-deploy
install -m 0644 "$tmp/keyaki-homepage-deploy.service" /etc/systemd/system/
install -m 0644 "$tmp/keyaki-homepage-deploy.timer" /etc/systemd/system/
rm -rf "$tmp"
unset GH_TOKEN
systemctl daemon-reload
systemctl start keyaki-homepage-deploy.service
journalctl -u keyaki-homepage-deploy.service -n 60 --no-pager
```

ログに PREVIEW READY が出たら、OMV上で確認:
```bash
curl -fsS http://127.0.0.1:18095/ | head -c 500
cat /var/lib/keyaki-homepage-deploy/preview-sha
systemctl enable --now keyaki-homepage-deploy.timer
systemctl list-timers keyaki-homepage-deploy.timer
```

PCからはSSHポートフォワード（OMVにSSHできるアカウントとアドレスを使用）:
```bash
ssh -N -L 18095:127.0.0.1:18095 user@OMV
```
ブラウザで http://127.0.0.1:18095/ 。スマートフォン等から確認したい場合はCloudflare Access付きの別ホスト名を設定する。プレビューは外部リンクの通常クリックを止め、予約パスを拒否、GAスクリプトを除去する。本番予約のURLを直接開いたりコピーして使用しないこと。プレビュー専用スタッフパスワードはOMVの /var/lib/keyaki-homepage-deploy/preview-password に保存される。

## 運用・復旧

```bash
journalctl -u keyaki-homepage-deploy.service -n 100 --no-pager
cat /var/lib/keyaki-homepage-deploy/preview-sha
cat /var/lib/keyaki-homepage-deploy/production-sha
systemctl disable --now keyaki-homepage-deploy.timer
```

失敗後は原因を解消してから該当の failed 状態ファイルを削除して再試行する。CI失敗時は既存環境を維持。初期プレビュー反映は本番公開ではない。本番公開前に既存analytics-dataを日時付きバックアップし、旧イメージにタグを付ける。DB/解析データ自体の巻き戻しはしない。本番更新時に短時間の停止がある。Compose変更は自動適用しない。自動デプロイスクリプトそのものは自動更新せず、レビュー後に再installする。

本番作業ツリーは変更しないため、Git checkoutのHEADではなく production-sha と実際のコンテナイメージが稼働版を表す。手動で既存の本番build/upを実行すると旧コードに戻る可能性があるので、この運用に切替後は手動更新を併用しない。導入前の最初の確認では既存本番を維持し、最初のPRマージまで本番更新しない。

現時点ではOMVへの直接接続・実機デプロイ未検証。まずプレビューを起動し、承認後の初回本番反映を確認する。
