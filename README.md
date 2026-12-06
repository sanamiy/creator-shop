# クリエーターショップ（creator-shop）

Instagramに投稿すると、キャプションの一言目から紹介商品を特定し、アフィリエイトリンク付きでインフルエンサーのプロフィールページに自動掲載するサービスです。

設計の詳細: [設計案ドキュメント](https://claude.ai/artifact/U5CdQ8rQ1BSg2Zy4jFTcLu)

## しくみ

1. インフルエンサーが管理画面（`/admin`）からInstagramと連携する（クリエイター/ビジネスアカウントのみ）
2. 連携した直後に一度取り込み、その後は管理画面か公開ページが開かれたとき（5分に1回まで）と「Import posts」ボタンで新着投稿のキャプションとリンクを取り込む（定期実行なし。画像・動画はダウンロードしない）
3. キャプションの一言目（最初の改行・句点・感嘆符まで）をClaude APIで解析し、ブランド・商品名・色や型番を読み取る
4. アフィリエイトのサービス（楽天市場）で商品を検索し、候補から最も合うものをClaudeが選んで確信度を付ける。Amazonは読み取った商品名での検索結果へのリンク（APIキー不要）を付ける
5. 確信度がしきい値（既定 0.8）以上なら自動公開、未満なら管理画面の「確認待ち」へ
5.5 新しい投稿を取り込むと、インフルエンサーにブラウザ通知で「リンクした商品が合っているか」の確認をお願いする（Homeの Notifications でオン。VAPID鍵はD1に自動生成）
6. 公開ページ `/{handle}` に一言目・商品カード・Instagramへのリンクが並ぶ（PR表記つき）

## 技術スタック

Cloudflare Workers（Hono）/ D1（データベース）/ Claude API（`claude-sonnet-5-5`）/ Instagram API（統合ログイン） / 楽天ウェブサービス

## セットアップ

1. `npm install`
2. `npx wrangler login`（Cloudflareアカウントでログイン）
3. D1データベース `creator-shop` は作成済み（`database_id` は `wrangler.jsonc` に記載）
4. `npm run db:migrate:remote`（ローカル開発は `npm run db:migrate:local`）
5. シークレットを登録: `npx wrangler secret put INSTAGRAM_APP_ID` など（一覧は `wrangler.jsonc` の末尾。ローカルは `.dev.vars.example` を `.dev.vars` にコピー）
6. `wrangler.jsonc` の `APP_URL` を本番URLにして `npm run deploy`
7. Metaアプリ「クリエーターショップ」（ID 1096814310047535、ビジネスポートフォリオ Synome）作成済み。ユースケース「Instagramでメッセージとコンテンツを管理」→「API setup with Unified login」で設定ID 1725411719374718 を発行済み（新しいMetaアプリはInstagramログインが使えず、統合ログインになる）
   - リダイレクトURI: `${APP_URL}/auth/instagram/callback`
   - トークンはシステムユーザーアクセストークン（期限なし）。APIは graph.facebook.com を使う
   - アプリシークレットは `npx wrangler secret put INSTAGRAM_APP_SECRET` で登録
   - 自分以外のインフルエンサーに使ってもらうにはMetaのアプリ審査が必要
8. [楽天ウェブサービス](https://webservice.rakuten.co.jp/) でアプリを登録し、applicationId と accessKey を取得

## アフィリエイトの扱い

- 既定ではインフルエンサー自身の楽天アフィリエイトID・AmazonトラッキングID（管理画面の Website → Affiliate で登録）でリンクを生成する
- Amazonは `https://www.amazon.co.jp/s?k={ブランド 商品名 色}&tag={本人のID}` の検索リンク。商品を特定するCreators APIは、アソシエイトで直近30日に10件以上の売上がある人しか使えないため、まず検索リンクで始める。検索リンクだけの投稿は確認待ちにし、本人が検索する言葉を確認・修正してから公開する
- Amazonリンクを出すページには、運営規約で決まった「Amazonのアソシエイトとして、〇〇は適格販売により収入を得ています。」を表示する。インフルエンサーはアソシエイト・セントラルに自分のページのURLを登録しておく必要がある
- 法人パートナー・代理店方式にする場合は `affiliate_accounts` に `owner_type='platform'` の行を入れる。インフルエンサー自身のIDがあればそちらが優先される
- リンクはAPIが返したURLをそのまま使い、短縮やリダイレクトでの加工はしない
- サービスを追加するときは `src/lib/affiliate/types.ts` の `AffiliateProvider` を実装し、`src/lib/affiliate/index.ts` に登録する

## はじめかたガイド（guide/）

インフルエンサー向けのセットアップ手順をまとめた静的サイト。本体とは別の Worker `creator-shop-guide`（`https://creator-shop-guide.sanami-53a.workers.dev`）で配信する。

- 中身は `guide/public/` の HTML と CSS だけ。`npx wrangler dev --config guide/wrangler.jsonc` でローカル確認
- `guide/` を変えて main に入ると `.github/workflows/guide.yml` がデプロイする（本体と同じ Cloudflare のシークレットを使う）
- 管理画面の「Find it」などから各手順へ直接飛べるよう、見出しに固定のアンカーを付けている: `#instagram` `#instagram-pro` `#connect` `#amazon` `#amazon-id` `#amazon-dedicated` `#amazon-enter` `#amazon-site` `#rakuten` `#rakuten-id` `#rakuten-enter` `#bio`。名前を変えるとリンクが切れるので変えない

## 開発

```bash
npm run dev         # http://localhost:8787
npm test            # テスト（外部APIはモック、DBは本物のマイグレーションをメモリ上のSQLiteに流す）
npm run typecheck
```

## テストで守っていること

- 商品の特定と公開判定: 確信度がしきい値以上なら自動公開、低い・候補なし・AIが判定できないときは確認待ち。商品でない投稿は設定どおり公開／非表示
- アフィリエイト: インフルエンサー自身の楽天IDを優先し、無ければ運営のID。リンクはAPIの値をそのまま保存・表示
- 取り込み: 同じ投稿を重複して取り込まない。画像は保存しない。新しい投稿があるときだけ確認の通知を送る。ページを開いたときの確認は5分に1回まで
- 画面: ログイン必須、改ざんしたセッションは拒否、他人の投稿は見られない・変えられない、確定→公開の流れ、公開ページのPR表記と `rel="sponsored"`
- 連携: 統合ログイン（config_id）で始まり、state が合わないコールバックは拒否
- 通知: ペイロードがブラウザ側で復号できること、購読は https のみ・同じ端末は1件
