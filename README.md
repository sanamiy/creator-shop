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

Next.js 16（App Router）/ Supabase（PostgreSQL・Storage）/ Vercel（ホスティング・Cron）/ Claude API（`claude-opus-5-5`）/ Instagram API with Instagram Login / 楽天ウェブサービス

## セットアップ

1. `npm install`
2. `.env.example` を `.env.local` にコピーして値を入れる
3. Supabaseのプロジェクトを作り、`supabase/migrations/0001_init.sql` を実行する
4. [Meta for Developers](https://developers.facebook.com/) でアプリを作り、「Instagram API with Instagram Login」を追加
   - リダイレクトURI: `${APP_URL}/api/auth/instagram/callback`
   - 権限: `instagram_business_basic`
   - 自分以外のインフルエンサーに使ってもらうにはMetaのアプリ審査が必要
5. [楽天ウェブサービス](https://webservice.rakuten.co.jp/) でアプリを登録し、applicationId と accessKey を取得（サーバーから呼ぶので接続元IPの登録が必要）
6. `npm run dev` で起動し、`http://localhost:3000/admin` から連携
7. 本番はVercelにデプロイ。`vercel.json` のCronが15分ごとの同期と毎日のトークン更新を実行する（`CRON_SECRET` を設定）

## アフィリエイトの扱い

- 各社の規約上、運営のアフィリエイトリンクをインフルエンサーに再配布する形は認められていないため、既定ではインフルエンサー自身のID（管理画面で登録）でリンクを生成する
- 代理店方式（もしもアフィリエイト等で運営がまとめて登録）にする場合は `affiliate_accounts` に `owner_type='platform'` の行を入れる。インフルエンサー自身のIDがあればそちらが優先される
- リンクはAPIが返したURLをそのまま使い、短縮やリダイレクトでの加工はしない
- サービスを追加するときは `src/lib/affiliate/types.ts` の `AffiliateProvider` を実装し、`src/lib/affiliate/index.ts` に登録する

## 開発

```bash
npm test        # 一言目の抽出などのユニットテスト
npm run lint
npm run build
```
