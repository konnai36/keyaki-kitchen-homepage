名称	けやきが丘地域食堂
運営	けやきが丘地域食堂運営チーム
Email	keyaki.community.kitchen@gmail.com
Instagram	@KEYAKI.COMMUNITY.KITCHEN
LINE公式アカウント	@
LINE公式アカウント	https://lin.ee/tHW65GE
Instagram		https://www.instagram.com/keyaki.community.kitchen/
ホームページ		https://kitchen.keyakigaoka.jp/

## Docker運用メモ

開発環境は本番と異なるコンテナ名・ポート・アクセス解析データを使う。`html` と `server.js` は bind mount され、編集内容を `http://127.0.0.1:18094/` で確認できる。

```bash
docker compose -f docker-compose.yml.development up -d
```

本番環境では `html` と `server.js` を bind mount しない。`Dockerfile` の `COPY` で一式をイメージに含め、リリース単位を固定する。`analytics-data` だけを永続化するため、コンテナを更新してもアクセス解析データは保持される。

```bash
docker compose -f docker-compose.yml.production up -d --build
```

本番手順とロールバック方法は `DEPLOYMENT.md` を参照する。通常の編集確認で、本番用の `docker-compose.yml` を起動しないこと。

## GitHub運用

ソースコードは非公開リポジトリ `konnai36/keyaki-kitchen-homepage` の `main` ブランチで管理する。

```bash
git pull --ff-only origin main
# ファイルを編集し、開発環境で確認
git status
git add <変更したファイル>
git commit -m "変更内容を簡潔に記載"
git push origin main
```

GitHubへのpushだけでは本番公開されない。本番反映は `DEPLOYMENT.md` の手順に従い、バックアップと別ポート確認後に明示的に実施する。

次のデータはGitHubへ保存しない。

- `analytics-data/` などのアクセス解析データ
- アクセスログ
- `.env`、秘密鍵、認証情報
- `node_modules/`
- Web表示に使わない大容量の元画像や作業用ファイル
