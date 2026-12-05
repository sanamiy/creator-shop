import { supabaseAdmin } from "../supabase";
import { rakutenProvider } from "./rakuten";
import type { AffiliateCredentials, AffiliateProvider } from "./types";

export * from "./types";

/** 使えるアフィリエイトサービスの一覧。Amazon等はここに追加する。 */
export const providers: Record<string, AffiliateProvider> = {
  [rakutenProvider.id]: rakutenProvider,
};

/**
 * そのインフルエンサーの投稿に使う認証情報を決める。
 * インフルエンサー自身のIDがあればそれを優先し、なければ運営（代理店方式）のIDを使う。
 */
export async function resolveAffiliateAccounts(
  influencerId: string,
): Promise<{ provider: AffiliateProvider; creds: AffiliateCredentials }[]> {
  const { data, error } = await supabaseAdmin()
    .from("affiliate_accounts")
    .select("provider, owner_type, influencer_id, credentials")
    .eq("enabled", true)
    .or(`influencer_id.eq.${influencerId},owner_type.eq.platform`);
  if (error) throw error;

  const byProvider = new Map<string, { ownerType: string; creds: AffiliateCredentials }>();
  for (const row of data ?? []) {
    const current = byProvider.get(row.provider);
    if (!current || (current.ownerType === "platform" && row.owner_type === "influencer")) {
      byProvider.set(row.provider, { ownerType: row.owner_type, creds: row.credentials ?? {} });
    }
  }
  return [...byProvider.entries()]
    .map(([id, v]) => ({ provider: providers[id], creds: v.creds }))
    .filter((x) => x.provider && x.provider.isConfigured(x.creds));
}
