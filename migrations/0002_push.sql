-- ブラウザ通知（Web Push）の購読
CREATE TABLE push_subscriptions (
  id TEXT PRIMARY KEY,
  influencer_id TEXT NOT NULL REFERENCES influencers(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,                        -- ブラウザの公開鍵（base64url）
  auth TEXT NOT NULL,                          -- 認証シークレット（base64url）
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX push_subscriptions_influencer ON push_subscriptions (influencer_id);

-- アプリ全体の設定（VAPID鍵など。初回に自動生成）
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- ページが開かれたときの新着チェックの間隔を空けるため、最後に確認した時刻
ALTER TABLE instagram_accounts ADD COLUMN last_checked_at TEXT;
