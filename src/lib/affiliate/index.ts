import type { Bindings } from "../env";
import { amazonProvider } from "./amazon";
import { rakutenProvider } from "./rakuten";
import type { AffiliateCredentials, AffiliateProvider } from "./types";

export * from "./types";

/** 使えるアフィリエイトサービスの一覧。新しいサービスはここに追加する。 */
export const providers: Record<string, AffiliateProvider> = {
  [rakutenProvider.id]: rakutenProvider,
  [amazonProvider.id]: amazonProvider,
};

/**
 * そのインフルエンサーの投稿に使う認証情報を決める。
 * インフルエンサー自身のIDがあればそれを優先し、なければ運営（法人パートナー等）のIDを使う。
 */
export async function resolveAffiliateAccounts(
  env: Bindings,
  influencerId: string,
): Promise<{ provider: AffiliateProvider; creds: AffiliateCredentials }[]> {
  const { results } = await env.DB.prepare(
    `SELECT provider, owner_type, credentials FROM affiliate_accounts
     WHERE enabled = 1 AND (influencer_id = ?1 OR owner_type = 'platform')`,
  )
    .bind(influencerId)
    .all<{ provider: string; owner_type: string; credentials: string }>();

  const byProvider = new Map<string, { ownerType: string; creds: AffiliateCredentials }>();
  for (const row of results) {
    const current = byProvider.get(row.provider);
    if (!current || (current.ownerType === "platform" && row.owner_type === "influencer")) {
      byProvider.set(row.provider, { ownerType: row.owner_type, creds: JSON.parse(row.credentials || "{}") });
    }
  }
  return [...byProvider.entries()]
    .map(([id, v]) => ({ provider: providers[id], creds: v.creds }))
    .filter((x) => x.provider && x.provider.isConfigured(env, x.creds));
}
