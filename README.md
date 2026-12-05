# influencer-profile

Instagramに投稿すると、キャプションの一言目から紹介商品を特定し、アフィリエイトリンク付きでインフルエンサーのプロフィールページに自動掲載するサービスです。

設計の詳細: [設計案ドキュメント](https://claude.ai/artifact/U5CdQ8rQ1BSg2Zy4jFTcLu)

## しくみ

1. インフルエンサーが管理画面（`/admin`）からInstagramと連携する（クリエイター/ビジネスアカウントのみ）
2. 15分ごとのCron（`/api/cron/sync`）で新着投稿を取り込み、画像をSupabase Storageへ保存
3. キャプションの一言目（最初の改行・句点・感嘆符まで）をClaude APIで解析し、ブランド・商品名・色や型番を読み取る
4. アフィリエイトのサービス（現在は楽天市場）で商品を検索し、候補から最も合うものをClaudeが選んで確信度を付ける
5. 確信度がしきい値（既定 0.8）以上なら自動公開、未満なら管理画面の「確認待ち」へ
6. 公開ページ `/{handle}` に投稿画像・一言目・購入リンクが並ぶ（PR表記つき）

## 技術スタック

Cloudflare Workers（Hono）/ D1（データベース）/ R2（投稿画像）/ Cron Triggers（15分ごとの同期・毎日のトークン更新）/ Claude API（`claude-opus-5-5`）/ Instagram API with Instagram Login / 楽天ウェブサービス

## セットアップ

1. `npm install`
2. `npx wrangler login`（Cloudflareアカウントでログイン）
3. `npx wrangler d1 create influencer-profile` を実行し、表示された `database_id` を `wrangler.jsonc` に書く
4. `npx wrangler r2 bucket create influencer-profile-images`
5. `npm run db:migrate:remote`（ローカル開発は `npm run db:migrate:local`）
6. シークレットを登録: `npx wrangler secret put INSTAGRAM_APP_ID` など（一覧は `wrangler.jsonc` の末尾。ローカルは `.dev.vars.example` を `.dev.vars` にコピー）
7. `wrangler.jsonc` の `APP_URL` を本番URLにして `npm run deploy`
8. [Meta for Developers](https://developers.facebook.com/) でアプリを作り、「Instagram API with Instagram Login」を追加
   - リダイレクトURI: `${APP_URL}/auth/instagram/callback`
   - 権限: `instagram_business_basic`
   - 自分以外のインフルエンサーに使ってもらうにはMetaのアプリ審査が必要
9. [楽天ウェブサービス](https://webservice.rakuten.co.jp/) でアプリを登録し、applicationId と accessKey を取得

## アフィリエイトの扱い

- 既定ではインフルエンサー自身の楽天アフィリエイトID（管理画面で登録）でリンクを生成する
- 法人パートナー・代理店方式にする場合は `affiliate_accounts` に `owner_type='platform'` の行を入れる。インフルエンサー自身のIDがあればそちらが優先される
- リンクはAPIが返したURLをそのまま使い、短縮やリダイレクトでの加工はしない
- サービスを追加するときは `src/lib/affiliate/types.ts` の `AffiliateProvider` を実装し、`src/lib/affiliate/index.ts` に登録する

## 開発

```bash
npm run dev         # http://localhost:8787
npm test            # 一言目の抽出などのユニットテスト
npm run typecheck
```
