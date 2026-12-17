# 地域食堂HP — AI開発ルール（Cloudflare Pages）

- 相談・修正は preview ブランチだけで行う。main へ直接 push しない。
- 公開成果物は scripts/build-static.cjs が生成する dist/ のみ。html全体やスタッフ画面、未匿名化素材、分析ログ、秘密鍵を公開しない。
- site-ci.yml の成功と deploy-preview の成功を確認し、プレビューのコミットSHA・URL・変更点・テスト結果をユーザーに示す。
- ユーザーが対象のプレビューを明示的に承認するまでPRをmainにマージしない。単なる「いいね」「続けて」は本番承認とみなさない。
- 承認時はプレビューに反映されたSHAとPRの最新headを照合し、expected_head_shaを指定してマージする。承認後に変更されたら再確認する。
- mainのCI成功後、承認済みPRの同一Git tree・previewの実デプロイ成功を照合してCloudflare Pagesへ本番配信。CF_PRODUCTION_ENABLEDがtrueになるまで本番配信は禁止。
- GA4は既存測定IDを本番独自ドメインのみで使う。プレビューでは計測しない。予約・外部リンクはプレビューで無効。
- 日程・料金・定員等はユーザーが確認した内容を使用。月例更新は html/data/site.json を優先。
- 旧OMV用デプロイ機構は廃止予定。切替完了までは既存本番・解析データを維持し、自動更新を止める。Cloudflareの本番ドメイン切替は別途承認。
- docs/CICD.md を参照する。

- スタッフ用アクセス解析画面は廃止（2026-12-17承認）。GA4に一本化し、旧データは保存する。
