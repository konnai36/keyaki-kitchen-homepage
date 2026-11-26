# 本番公開手順

本番サーバーには、Git管理外の `.env.production` を用意し、`STAFF_PASSWORD` を設定する。`.env.production` はGitHubへコミットしない。

本番URLは Cloudflare Tunnel からホストの `8094` 番ポートへ到達し、Docker コンテナ `keyakigaoka-shokudo` が応答する。本番のHTMLと `server.js` はイメージ内へ固定し、`analytics-data` だけをホストへ永続化する。

## 毎月の更新

1. `html/data/site.json` の `nextEvent`（`type`、`date`、`title`、`time`、`menu`、`capacity`、必要なら `reservationUrl`）を更新する。
2. `node -e 'JSON.parse(require("fs").readFileSync("html/data/site.json","utf8"))'` と `node --check server.js` を実行する。
3. `docker compose -f docker-compose.yml.development up -d --build` を実行する。
4. `http://127.0.0.1:18094/` でPC・スマートフォン表示と予約リンクを確認する。
5. `analytics-data` を含む日時入りバックアップを `/srv/keyaki-kitchen-backups/` に作る。
6. `docker compose -f docker-compose.yml.production build` で本番イメージを作る。
7. 別ポートの検証用コンテナでHTTP 200と内容を確認する。
8. `docker compose -f docker-compose.yml.production up -d --no-build` で明示的に公開する。
9. 公開URL、予約、スタッフ画面、解析画面を確認する。

## ロールバック

公開前に旧イメージへ `keyaki-kitchen-homepage:rollback-日時` のタグを付けておく。問題時は本番composeの `image` をそのタグへ一時的に変更してコンテナを再作成する。ファイルや解析データも、同じ日時のバックアップから復元できる。解析データを戻す場合は、公開後に追加された記録が失われるため、必ず現行ファイルを別名で保全してから行う。
