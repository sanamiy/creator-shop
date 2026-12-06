-- Metaのデータ削除コールバック／認証解除コールバックは、FacebookのアプリスコープのユーザーIDで届く。
-- 連携時に取得できた場合だけ保存し、コールバックでどのアカウントを消すか特定するのに使う。
ALTER TABLE instagram_accounts ADD COLUMN fb_user_id TEXT;
CREATE INDEX instagram_accounts_fb_user ON instagram_accounts (fb_user_id);

-- データ削除の受付記録（確認コードで状況ページを表示するため）。個人を特定できる情報は持たない。
CREATE TABLE data_deletion_requests (
  code TEXT PRIMARY KEY,
  source TEXT NOT NULL,                        -- 'user'（管理画面から）| 'meta_deletion' | 'meta_deauthorize'
  deleted INTEGER NOT NULL DEFAULT 0,          -- 該当するアカウントを削除した件数
  requested_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
