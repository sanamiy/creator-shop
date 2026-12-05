-- インフルエンサー（プロフィールページの持ち主）
CREATE TABLE influencers (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE,                 -- 公開URL /{handle}
  display_name TEXT,
  bio TEXT,
  avatar_url TEXT,                             -- IGのプロフィール画像URL（同期のたびに更新）
  theme TEXT NOT NULL DEFAULT 'light',         -- 公開ページのテーマ: light | dark | paper
  -- 一言目に商品が無い投稿: 'show_without_link' | 'hide'
  no_product_policy TEXT NOT NULL DEFAULT 'show_without_link',
  -- 確信度がこの値以上なら自動公開、未満なら確認待ち
  auto_publish_threshold REAL NOT NULL DEFAULT 0.8,
  rights_consented_at TEXT,                    -- 投稿転載への同意日時
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Instagram連携（Instagram API with Instagram Login）
CREATE TABLE instagram_accounts (
  influencer_id TEXT PRIMARY KEY REFERENCES influencers(id) ON DELETE CASCADE,
  ig_user_id TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL,
  account_type TEXT,                           -- BUSINESS | MEDIA_CREATOR
  access_token TEXT NOT NULL,                  -- 長期トークン（60日）
  token_expires_at TEXT NOT NULL,
  last_synced_at TEXT,
  last_sync_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- アフィリエイトの認証情報
-- owner_type='influencer': インフルエンサー自身のID（既定）
-- owner_type='platform'  : 運営のID（法人パートナー・代理店方式。influencer_id は NULL）
CREATE TABLE affiliate_accounts (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,                      -- 'rakuten' | 'amazon' ...
  owner_type TEXT NOT NULL CHECK (owner_type IN ('influencer', 'platform')),
  influencer_id TEXT REFERENCES influencers(id) ON DELETE CASCADE,
  credentials TEXT NOT NULL DEFAULT '{}',      -- JSON 例: {"affiliateId": "..."}
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK ((owner_type = 'influencer') = (influencer_id IS NOT NULL))
);
CREATE UNIQUE INDEX affiliate_accounts_unique ON affiliate_accounts (provider, owner_type, IFNULL(influencer_id, ''));

-- 取り込んだInstagram投稿（画像や動画は保存しない。キャプションとリンクのみ）
CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  influencer_id TEXT NOT NULL REFERENCES influencers(id) ON DELETE CASCADE,
  ig_media_id TEXT NOT NULL UNIQUE,
  media_type TEXT NOT NULL,                    -- IMAGE | VIDEO | CAROUSEL_ALBUM
  caption TEXT,
  first_sentence TEXT,
  permalink TEXT,
  posted_at TEXT NOT NULL,
  -- pending / needs_review（確認待ち）/ published / hidden / error
  status TEXT NOT NULL DEFAULT 'pending',
  extracted TEXT,                              -- JSON: AIが一言目から読み取った商品情報
  confidence REAL,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX posts_influencer_posted ON posts (influencer_id, posted_at DESC);
CREATE INDEX posts_status ON posts (status);

-- 投稿に付く商品リンク（候補を含む）
CREATE TABLE post_products (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  external_id TEXT,                            -- 楽天itemCode / ASIN など
  title TEXT NOT NULL,
  price INTEGER,
  image_url TEXT,
  product_url TEXT NOT NULL,
  affiliate_url TEXT NOT NULL,
  selected INTEGER NOT NULL DEFAULT 0,         -- 公開ページに出すもの
  rank INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX post_products_post ON post_products (post_id, selected);
