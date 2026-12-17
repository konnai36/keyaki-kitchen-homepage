# 地域食堂HP — AI開発ルール（Cloudflare Pages）

- 相談・修正は preview ブランチだけで行う。main へ直接 push しない。
- 公開成果物は scripts/build-static.cjs が生成する dist/ のみ。html全体やスタッフ画面、未匿名化素材、分析ログ、秘密鍵を公開しない。
- site-ci.yml の成功と Cloudflare preview デプロイの成功を確認し、プレビューのコミットSHA・URL・変更点・テスト結果をユーザーに示す。
- ユーザーが対象のプレビューを明示的に承認するまでPRをmainにマージしない。単なる「いいね」「続けて」は本番承認とみなさない。
- 承認時はプレビューに反映されたSHAとPRの最新headを照合し、expected_head_shaを指定してマージする。承認後に変更されたら再確認する。
- Git直接連携を使用する。PRマージ前にCI成功・プレビュー実デプロイ・承認SHAを確認する。Cloudflareの本番ビルドは静的テストを実行し、CF_PRODUCTION_ENABLEDがtrueになるまで禁止。直接push禁止は運用ルールであり、可能ならmain保護で強制する。
- GA4は既存測定IDを本番独自ドメインのみで使う。プレビューでは計測しない。予約・外部リンクはプレビューで無効。
- 日程・料金・定員等はユーザーが確認した内容を使用。月例更新は html/data/site.json を優先。
- 旧OMV用デプロイ機構は廃止予定。切替完了までは既存本番・解析データを維持し、自動更新を止める。本番は既存DNS/Tunnelを維持し、Worker Routeで静的HPのみPagesへ振り分ける。/reserve、/pos、/ohsho、/accountは既存OMVへ。Worker Routeの有効化は別途承認。
- docs/CICD.md を参照する。

- スタッフ用アクセス解析画面は廃止（2026-12-17承認）。GA4に一本化し、旧データは保存する。

- 開催予定の確定と予約受付開始は別。各開催回の reservationOpen は受付開始が確認された場合に限り true とし、未設定・false は「予約受付前」として予約リンクを表示しない。

- デザインは白・生成りとブルーグレーを基調に、朝食はくすみピンク、夜はブルーグレー。生成AI風の装飾や情報の重複を避ける。アイコンは実在のフリー素材を使い、出典とライセンスを保存する（Lucide: https://github.com/lucide-icons/lucide、同梱LICENSE.txt）。いらすとやを追加するときは公式素材・規約を確認し、数を絞る。
- 濃い緑は使用しない。文字は全体を日本語ゴシック体（Noto Sans JP、ヒラギノ角ゴ、游ゴシック、メイリオ等）に統一し、明朝体は使用しない。

## ページ構成（固定名称）
- HEADER: ヘッダー（サイト名・ナビ）
- SCHEDULE: 開催予定（#next / data-section=schedule）
- NEWS: お知らせ（#news / data-section=news）
- ARCHIVE: 過去のポスター（#records / data-section=archive）
- GALLERY: ギャラリー（#gallery / data-section=gallery、既存の匿名化済み活動写真4枚、説明文なし）
- FAQ: よくある質問（#faq / data-section=faq、参加者・支援FAQ統合）
- OVERVIEW: 団体概要・お問い合わせ（#contact / data-section=overview、開催内容・連絡先をoverview-cardに統合）
- FOOTER: フッター
- 2026-12-17 指示：独立したヒーロー、理念・紹介、開催内容、募集、企業向け、statカード、contact-cardは復活させない。サイト名のみの簡潔な冒頭。旧情報のうちFAQ・連絡先は統合先に維持。

- セクション境界は淡い背景差・明確な区切り線・統一された見出しで表示する。ARCHIVEのポスターは元画像の縦横比のまま表示し、上下の固定余白・レターボックスを設けない。

- FAQは簡潔な折りたたみ式とし、地域食堂の理念（世代間交流・地域のつながり・地元の若者の育成）を含める。ボランティア・若手リーダー候補を歓迎し、実績に基づく活動証明書の発行、総合型選抜（旧AO入試）等の提出書類作成支援、実践で学べる運営スキルを掲載する。独立した募集・理念セクションは設けない。

- OVERVIEWには公式リンク集、登録・所属、外部掲載を掲載する。横浜市の登録、ネットワーク参加は運営者確認情報として扱い、行政認定・推薦や法人としての会員資格を断定しない。外部リンクは html/data/site.json の organization.links で管理する。

- 2026-12-17 追加指示：ギャラリーのみ復活。既存の公開用匿名化画像・料理写真を使用し、未匿名化原本は公開しない。ARCHIVEとFAQの間に配置する。
