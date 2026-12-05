/** Workers のバインディングと環境変数（wrangler.jsonc の vars とシークレット） */
export type Bindings = {
  DB: D1Database;
  APP_URL: string;
  INSTAGRAM_API_VERSION: string;
  RAKUTEN_ITEM_SEARCH_VERSION: string;
  INSTAGRAM_APP_ID: string;
  /** ビジネス向けFacebookログインの設定ID（統合ログイン） */
  INSTAGRAM_CONFIG_ID: string;
  INSTAGRAM_APP_SECRET: string;
  ANTHROPIC_API_KEY: string;
  RAKUTEN_APPLICATION_ID?: string;
  RAKUTEN_ACCESS_KEY?: string;
  SESSION_SECRET: string;
};

export const nowIso = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();
