/**
 * アカウントの削除（連携解除）と、Metaのデータ削除／認証解除コールバックの検証。
 */
import { newId, type Bindings } from "./env";
import { revokeAccess } from "./instagram";

/**
 * インフルエンサー1人分のデータをすべて削除する。
 * 投稿・商品リンク・自由なリンク・クリック数・閲覧数・アフィリエイトID・通知の購読・Instagramのトークンを消し、公開ページもなくなる。
 * 外部キーの ON DELETE CASCADE に頼らず、テーブルごとに明示的に消す。
 */
export async function deleteInfluencer(env: Bindings, influencerId: string): Promise<void> {
  const db = env.DB;
  const token = await db
    .prepare("SELECT access_token FROM instagram_accounts WHERE influencer_id = ?1")
    .bind(influencerId)
    .first<{ access_token: string }>();
  // Meta側の許可も取り消す（できなくても、こちらのデータ削除は続ける）
  if (token) await revokeAccess(env, token.access_token).catch((e) => console.warn("revoke failed", String(e)));
  await db.batch([
    db.prepare("DELETE FROM post_products WHERE post_id IN (SELECT id FROM posts WHERE influencer_id = ?1)").bind(influencerId),
    db.prepare("DELETE FROM link_clicks WHERE influencer_id = ?1").bind(influencerId),
    db.prepare("DELETE FROM profile_links WHERE influencer_id = ?1").bind(influencerId),
    db.prepare("DELETE FROM page_views WHERE influencer_id = ?1").bind(influencerId),
    db.prepare("DELETE FROM posts WHERE influencer_id = ?1").bind(influencerId),
    db.prepare("DELETE FROM affiliate_accounts WHERE influencer_id = ?1").bind(influencerId),
    db.prepare("DELETE FROM push_subscriptions WHERE influencer_id = ?1").bind(influencerId),
    db.prepare("DELETE FROM instagram_accounts WHERE influencer_id = ?1").bind(influencerId),
    db.prepare("DELETE FROM influencers WHERE id = ?1").bind(influencerId),
  ]);
}

/** 削除の受付記録を残し、確認コードを返す */
export async function recordDeletion(env: Bindings, source: "user" | "meta_deletion" | "meta_deauthorize", deleted: number) {
  const code = newId().replace(/-/g, "").slice(0, 16);
  await env.DB.prepare("INSERT INTO data_deletion_requests (code, source, deleted) VALUES (?1, ?2, ?3)").bind(code, source, deleted).run();
  return code;
}

/** Metaのコールバックで届いたユーザーIDに当たるアカウントをすべて削除し、件数を返す */
export async function deleteByMetaUserId(env: Bindings, userId: string): Promise<number> {
  const { results } = await env.DB.prepare("SELECT influencer_id FROM instagram_accounts WHERE fb_user_id = ?1 OR ig_user_id = ?1")
    .bind(userId)
    .all<{ influencer_id: string }>();
  for (const r of results) await deleteInfluencer(env, r.influencer_id);
  return results.length;
}

const b64urlBytes = (s: string) => {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(t + "===".slice((t.length + 3) % 4)), (c) => c.charCodeAt(0));
};

/**
 * Metaの signed_request（"署名.ペイロード"、HMAC-SHA256・アプリシークレット）を検証して中身を返す。
 * 署名が合わない・形式が違うときは null。
 */
export async function parseSignedRequest(appSecret: string, signedRequest: string | null | undefined): Promise<{ user_id?: string; [k: string]: unknown } | null> {
  if (!signedRequest) return null;
  const [sig, payload] = signedRequest.split(".", 2);
  if (!sig || !payload) return null;
  try {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("HMAC", key, b64urlBytes(sig), new TextEncoder().encode(payload));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(b64urlBytes(payload)));
    if (data?.algorithm && String(data.algorithm).toUpperCase() !== "HMAC-SHA256") return null;
    return data;
  } catch {
    return null;
  }
}
