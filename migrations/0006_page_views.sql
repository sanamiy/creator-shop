-- 公開ページが開かれた回数（日ごと・訪問元ごとの合計だけ）。
-- 訪問元は Instagram・検索などの大まかな分類だけを持ち、URLそのものや閲覧者を見分ける情報は持たない。
CREATE TABLE page_views (
  influencer_id TEXT NOT NULL REFERENCES influencers(id) ON DELETE CASCADE,
  day TEXT NOT NULL,                           -- 日本時間の日付 YYYY-MM-DD
  source TEXT NOT NULL,                        -- instagram | tiktok | x | youtube | facebook | threads | line | search | direct | other
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (influencer_id, day, source)
);
