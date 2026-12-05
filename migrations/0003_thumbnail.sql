-- 投稿のサムネイル。画像そのものは保存せず、Instagram の CDN の URL（期限付き）だけを持つ。
-- 同期のたびに直近の投稿の URL を取り直す。
ALTER TABLE posts ADD COLUMN thumbnail_url TEXT;
