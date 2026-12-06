-- 公開ページの商品リンクが押された回数（日ごと・リンクごとの合計だけ）。
-- 閲覧者を見分ける情報（IPアドレス、Cookie、ブラウザの種類など）は持たない。
-- リンクの行（post_products）は付け直しで消えることがあるので、商品名とサービス名を写しておく。
CREATE TABLE link_clicks (
  influencer_id TEXT NOT NULL REFERENCES influencers(id) ON DELETE CASCADE,
  day TEXT NOT NULL,                           -- 日本時間の日付 YYYY-MM-DD
  post_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  title TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (influencer_id, day, post_id, product_id)
);
