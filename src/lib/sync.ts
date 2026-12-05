import { resolveAffiliateAccounts, type ProductCandidate } from "./affiliate";
import { extractFirstSentence, extractHashtags, extractMentions } from "./caption";
import { newId, nowIso, type Bindings } from "./env";
import { chooseCandidate, extractProduct, toQuery } from "./identify";
import { getProfile, listRecentMedia, refreshToken, type IgMedia } from "./instagram";

const CANDIDATES_PER_PROVIDER = 5;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** 連携済みの全アカウントを同期する（今は未使用。自動取り込みに戻すときにCron Triggerから呼ぶ） */
export async function syncAll(env: Bindings) {
  const { results } = await env.DB.prepare("SELECT influencer_id FROM instagram_accounts").all<{ influencer_id: string }>();
  const out: { influencerId: string; added: number; error?: string }[] = [];
  for (const row of results) {
    try {
      out.push({ influencerId: row.influencer_id, added: await syncInfluencer(env, row.influencer_id) });
    } catch (e) {
      await env.DB.prepare("UPDATE instagram_accounts SET last_sync_error = ?1 WHERE influencer_id = ?2")
        .bind(errMsg(e), row.influencer_id)
        .run();
      out.push({ influencerId: row.influencer_id, added: 0, error: errMsg(e) });
    }
  }
  return out;
}

/** 1人分の新着投稿を取り込み、商品特定まで行う。取り込んだ件数を返す。 */
export async function syncInfluencer(env: Bindings, influencerId: string): Promise<number> {
  const account = await env.DB.prepare("SELECT access_token, ig_user_id FROM instagram_accounts WHERE influencer_id = ?1")
    .bind(influencerId)
    .first<{ access_token: string; ig_user_id: string }>();
  if (!account) throw new Error("Instagram未連携です");

  const { results: known } = await env.DB.prepare(
    "SELECT ig_media_id FROM posts WHERE influencer_id = ?1 ORDER BY posted_at DESC LIMIT 100",
  )
    .bind(influencerId)
    .all<{ ig_media_id: string }>();
  const knownIds = new Set(known.map((r) => r.ig_media_id));

  // プロフィール画像のURLは期限付きなので、同期のたびに取り直す
  const profile = await getProfile(env, account.access_token).catch(() => null);
  if (profile?.profile_picture_url) {
    await env.DB.prepare("UPDATE influencers SET avatar_url = ?1 WHERE id = ?2").bind(profile.profile_picture_url, influencerId).run();
  }

  // 初回は直近25件だけ取り込む
  const media = await listRecentMedia(env, account.access_token, account.ig_user_id, { knownIds, maxPages: knownIds.size ? 4 : 1 });
  for (const m of media.reverse()) {
    const postId = await importMedia(env, influencerId, m);
    if (postId) await processPost(env, postId).catch((e) => markError(env, postId, e));
  }
  // 以前エラーになった投稿も再処理する
  const { results: retry } = await env.DB.prepare(
    "SELECT id FROM posts WHERE influencer_id = ?1 AND status IN ('pending', 'error') LIMIT 10",
  )
    .bind(influencerId)
    .all<{ id: string }>();
  for (const r of retry) await processPost(env, r.id).catch((e) => markError(env, r.id, e));

  await env.DB.prepare("UPDATE instagram_accounts SET last_synced_at = ?1, last_sync_error = NULL WHERE influencer_id = ?2")
    .bind(nowIso(), influencerId)
    .run();
  return media.length;
}

async function markError(env: Bindings, postId: string, e: unknown) {
  await env.DB.prepare("UPDATE posts SET status = 'error', error = ?1, updated_at = ?2 WHERE id = ?3")
    .bind(errMsg(e), nowIso(), postId)
    .run();
}

/** 投稿のキャプションとリンクだけを保存する（画像・動画はダウンロードしない） */
async function importMedia(env: Bindings, influencerId: string, m: IgMedia): Promise<string | null> {
  const id = newId();
  const r = await env.DB.prepare(
    `INSERT INTO posts (id, influencer_id, ig_media_id, media_type, caption, first_sentence, permalink, posted_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT(ig_media_id) DO NOTHING`,
  )
    .bind(
      id,
      influencerId,
      m.id,
      m.media_type,
      m.caption ?? null,
      extractFirstSentence(m.caption),
      m.permalink,
      new Date(m.timestamp).toISOString(),
    )
    .run();
  return r.meta.changes > 0 ? id : null;
}

/** 一言目から商品を特定し、アフィリエイトリンクを付けて公開／確認待ちにする */
export async function processPost(env: Bindings, postId: string): Promise<void> {
  const post = await env.DB.prepare(
    `SELECT p.influencer_id, p.caption, p.first_sentence, i.no_product_policy, i.auto_publish_threshold
     FROM posts p JOIN influencers i ON i.id = p.influencer_id WHERE p.id = ?1`,
  )
    .bind(postId)
    .first<{
      influencer_id: string;
      caption: string | null;
      first_sentence: string | null;
      no_product_policy: string;
      auto_publish_threshold: number;
    }>();
  if (!post) return;

  const setStatus = (status: string, fields: { extracted?: unknown; confidence?: number; error?: string | null } = {}) =>
    env.DB.prepare("UPDATE posts SET status = ?1, extracted = ?2, confidence = ?3, error = ?4, updated_at = ?5 WHERE id = ?6")
      .bind(
        status,
        fields.extracted === undefined ? null : JSON.stringify(fields.extracted),
        fields.confidence ?? null,
        fields.error ?? null,
        nowIso(),
        postId,
      )
      .run();
  const noProductStatus = post.no_product_policy === "hide" ? "hidden" : "published";

  const first = post.first_sentence || extractFirstSentence(post.caption);
  if (!first) {
    await setStatus(noProductStatus);
    return;
  }

  const extracted = await extractProduct(env, {
    firstSentence: first,
    hashtags: extractHashtags(post.caption),
    mentions: extractMentions(post.caption),
  });
  if (!extracted) {
    await setStatus("needs_review", { error: "AIが判定できませんでした" });
    return;
  }
  if (!extracted.hasProduct) {
    await setStatus(noProductStatus, { extracted, confidence: 1 });
    return;
  }

  const accounts = await resolveAffiliateAccounts(env, post.influencer_id);
  const query = toQuery(extracted);
  const candidates: ProductCandidate[] = (
    await Promise.all(accounts.map(({ provider, creds }) => provider.search(env, query, creds, CANDIDATES_PER_PROVIDER)))
  ).flat();
  const choice = await chooseCandidate(env, first, extracted, candidates);

  await env.DB.batch([
    env.DB.prepare("DELETE FROM post_products WHERE post_id = ?1").bind(postId),
    ...candidates.map((c, i) =>
      env.DB.prepare(
        `INSERT INTO post_products (id, post_id, provider, external_id, title, price, image_url, product_url, affiliate_url, selected, rank)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`,
      ).bind(newId(), postId, c.provider, c.externalId, c.title, c.price, c.imageUrl, c.productUrl, c.affiliateUrl, i === choice.index ? 1 : 0, i),
    ),
  ]);

  const autoPublish = choice.index >= 0 && choice.confidence >= post.auto_publish_threshold;
  await setStatus(autoPublish ? "published" : "needs_review", {
    extracted,
    confidence: choice.confidence,
    error: autoPublish ? null : choice.reason,
  });
}

/** 期限が10日以内に迫った長期トークンを更新する（手動取り込みのときに呼ばれる） */
export async function refreshExpiringTokens(env: Bindings, influencerId?: string): Promise<number> {
  const soon = new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString();
  const { results } = await env.DB.prepare(
    "SELECT influencer_id, access_token FROM instagram_accounts WHERE token_expires_at < ?1 AND (?2 IS NULL OR influencer_id = ?2)",
  )
    .bind(soon, influencerId ?? null)
    .all<{ influencer_id: string; access_token: string }>();
  let n = 0;
  for (const row of results) {
    try {
      const t = await refreshToken(row.access_token);
      await env.DB.prepare("UPDATE instagram_accounts SET access_token = ?1, token_expires_at = ?2 WHERE influencer_id = ?3")
        .bind(t.accessToken, t.expiresAt.toISOString(), row.influencer_id)
        .run();
      n++;
    } catch (e) {
      await env.DB.prepare("UPDATE instagram_accounts SET last_sync_error = ?1 WHERE influencer_id = ?2")
        .bind(`トークン更新失敗: ${errMsg(e)}`, row.influencer_id)
        .run();
    }
  }
  return n;
}
