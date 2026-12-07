-- 公開ページの下の「Picks」（投稿の商品を並べたグリッド）を出すかどうか。1 = 出す（これまで通り）、0 = 出さない。
ALTER TABLE influencers ADD COLUMN show_picks INTEGER NOT NULL DEFAULT 1;
