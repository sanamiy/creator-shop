-- 公開ページに本人が自由に置くリンク（YouTube、ブログ、予約ページなど）。投稿とは関係なく、題名とURLだけ。
-- position の小さい順に並べる。hidden = 1 は公開ページに出さない（消さずにしまっておく）。
CREATE TABLE profile_links (
  id TEXT PRIMARY KEY,
  influencer_id TEXT NOT NULL REFERENCES influencers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL,                           -- http(s) のURLだけ
  position INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX profile_links_influencer ON profile_links (influencer_id, position);

-- 上に固定した投稿。NULL は固定なし（新しい順に並ぶ）。値があるものを小さい順に、いちばん上に出す。
ALTER TABLE posts ADD COLUMN pin_order INTEGER;
