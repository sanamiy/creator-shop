function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`環境変数 ${name} が設定されていません`);
  return v;
}

export const env = {
  appUrl: () => required("APP_URL"),
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseServiceKey: () => required("SUPABASE_SERVICE_ROLE_KEY"),
  instagramAppId: () => required("INSTAGRAM_APP_ID"),
  instagramAppSecret: () => required("INSTAGRAM_APP_SECRET"),
  instagramApiVersion: () => process.env.INSTAGRAM_API_VERSION ?? "v24.0",
  sessionSecret: () => required("SESSION_SECRET"),
  cronSecret: () => required("CRON_SECRET"),
  rakutenApplicationId: () => process.env.RAKUTEN_APPLICATION_ID,
  rakutenAccessKey: () => process.env.RAKUTEN_ACCESS_KEY,
  rakutenSearchVersion: () => process.env.RAKUTEN_ITEM_SEARCH_VERSION ?? "20220601",
};
