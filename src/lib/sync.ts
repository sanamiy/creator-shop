import { resolveAffiliateAccounts, type ProductCandidate } from "./affiliate";
import { extractFirstSentence, extractHashtags, extractMentions } from "./caption";
import { chooseCandidate, extractProduct, toQuery } from "./identify";
import { coverImageUrl, listRecentMedia, refreshToken, type IgMedia } from "./instagram";
import { supabaseAdmin } from "./supabase";

const CANDIDATES_PER_PROVIDER = 5;

/** 連携済みの全アカウントを同期する（15分ごとのCronから呼ばれる） */
export async function syncAll(): Promise<{ influencerId: string; added: number; error?: string }[]> {
  const { data, error } = await supabaseAdmin().from("instagram_accounts").select("influencer_id");
  if (error) throw error;
  const results = [];
  for (const row of data ?? []) {
    try {
      results.push({ influencerId: row.influencer_id, added: await syncInfluencer(row.influencer_id) });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await supabaseAdmin()
        .from("instagram_accounts")
        .update({ last_sync_error: message })
        .eq("influencer_id", row.influencer_id);
      results.push({ influencerId: row.influencer_id, added: 0, error: message });
    }
  }
  return results;
}

/** 1人分の新着投稿を取り込み、商品特定まで行う。取り込んだ件数を返す。 */
export async function syncInfluencer(influencerId: string): Promise<number> {
  const db = supabaseAdmin();
  const { data: account, error } = await db
    .from("instagram_accounts")
    .select("access_token")
    .eq("influencer_id", influencerId)
    .single();
  if (error) throw error;

  const { data: known } = await db
    .from("posts")
    .select("ig_media_id")
    .eq("influencer_id", influencerId)
    .order("posted_at", { ascending: false })
    .limit(100);
  const knownIds = new Set((known ?? []).map((r) => r.ig_media_id));

  // 初回は直近25件だけ取り込む
  const media = await listRecentMedia(account.access_token, { knownIds, maxPages: knownIds.size ? 4 : 1 });
  for (const m of media.reverse()) {
    const postId = await importMedia(influencerId, m);
    if (postId) await processPost(postId).catch((e) => markError(postId, e));
  }
  // 以前エラーになった投稿も再処理する
  const { data: retry } = await db
    .from("posts")
    .select("id")
    .eq("influencer_id", influencerId)
    .in("status", ["pending", "error"])
    .limit(10);
  for (const r of retry ?? []) await processPost(r.id).catch((e) => markError(r.id, e));

  await db
    .from("instagram_accounts")
    .update({ last_synced_at: new Date().toISOString(), last_sync_error: null })
    .eq("influencer_id", influencerId);
  return media.length;
}

async function markError(postId: string, e: unknown) {
  await supabaseAdmin()
    .from("posts")
    .update({ status: "error", error: e instanceof Error ? e.message : String(e), updated_at: new Date().toISOString() })
    .eq("id", postId);
}

/** IGの画像URLは時間がたつと失効するので、取り込み時にStorageへ複製する */
async function importMedia(influencerId: string, m: IgMedia): Promise<string | null> {
  const db = supabaseAdmin();
  let imagePath: string | null = null;
  const src = coverImageUrl(m);
  if (src) {
    const res = await fetch(src);
    if (res.ok) {
      const path = `${influencerId}/${m.id}.jpg`;
      const { error } = await db.storage
        .from("post-images")
        .upload(path, await res.arrayBuffer(), { contentType: res.headers.get("content-type") ?? "image/jpeg", upsert: true });
      if (!error) imagePath = path;
    }
  }
  const { data, error } = await db
    .from("posts")
    .upsert(
      {
        influencer_id: influencerId,
        ig_media_id: m.id,
        media_type: m.media_type,
        caption: m.caption ?? null,
        first_sentence: extractFirstSentence(m.caption),
        permalink: m.permalink,
        image_path: imagePath,
        posted_at: m.timestamp,
      },
      { onConflict: "ig_media_id", ignoreDuplicates: true },
    )
    .select("id")
    .maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}

/** 一言目から商品を特定し、アフィリエイトリンクを付けて公開／確認待ちにする */
export async function processPost(postId: string): Promise<void> {
  const db = supabaseAdmin();
  const { data: post, error } = await db
    .from("posts")
    .select("id, influencer_id, caption, first_sentence, influencers(no_product_policy, auto_publish_threshold)")
    .eq("id", postId)
    .single();
  if (error) throw error;
  const settings = (Array.isArray(post.influencers) ? post.influencers[0] : post.influencers) as {
    no_product_policy: string;
    auto_publish_threshold: number;
  };
  const now = new Date().toISOString();
  const noProductStatus = settings.no_product_policy === "hide" ? "hidden" : "published";

  const first = post.first_sentence ?? extractFirstSentence(post.caption);
  if (!first) {
    await db.from("posts").update({ status: noProductStatus, updated_at: now }).eq("id", postId);
    return;
  }

  const extracted = await extractProduct({
    firstSentence: first,
    hashtags: extractHashtags(post.caption),
    mentions: extractMentions(post.caption),
  });
  if (!extracted) {
    await db.from("posts").update({ status: "needs_review", error: "AIが判定できませんでした", updated_at: now }).eq("id", postId);
    return;
  }
  if (!extracted.hasProduct) {
    await db.from("posts").update({ status: noProductStatus, extracted, confidence: 1, updated_at: now }).eq("id", postId);
    return;
  }

  const accounts = await resolveAffiliateAccounts(post.influencer_id);
  const query = toQuery(extracted);
  const candidates: ProductCandidate[] = (
    await Promise.all(accounts.map(({ provider, creds }) => provider.search(query, creds, CANDIDATES_PER_PROVIDER)))
  ).flat();
  const choice = await chooseCandidate(first, extracted, candidates);

  await db.from("post_products").delete().eq("post_id", postId);
  if (candidates.length > 0) {
    const { error: insErr } = await db.from("post_products").insert(
      candidates.map((c, i) => ({
        post_id: postId,
        provider: c.provider,
        external_id: c.externalId,
        title: c.title,
        price: c.price,
        image_url: c.imageUrl,
        product_url: c.productUrl,
        affiliate_url: c.affiliateUrl,
        selected: i === choice.index,
        rank: i,
      })),
    );
    if (insErr) throw insErr;
  }

  const autoPublish = choice.index >= 0 && choice.confidence >= settings.auto_publish_threshold;
  await db
    .from("posts")
    .update({
      status: autoPublish ? "published" : "needs_review",
      extracted,
      confidence: choice.confidence,
      error: autoPublish ? null : choice.reason,
      updated_at: now,
    })
    .eq("id", postId);
}

/** 期限が10日以内に迫った長期トークンを更新する（毎日のCronから呼ばれる） */
export async function refreshExpiringTokens(): Promise<number> {
  const db = supabaseAdmin();
  const soon = new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await db
    .from("instagram_accounts")
    .select("influencer_id, access_token")
    .lt("token_expires_at", soon);
  if (error) throw error;
  let n = 0;
  for (const row of data ?? []) {
    try {
      const t = await refreshToken(row.access_token);
      await db
        .from("instagram_accounts")
        .update({ access_token: t.accessToken, token_expires_at: t.expiresAt.toISOString() })
        .eq("influencer_id", row.influencer_id);
      n++;
    } catch (e) {
      await db
        .from("instagram_accounts")
        .update({ last_sync_error: `トークン更新失敗: ${e instanceof Error ? e.message : e}` })
        .eq("influencer_id", row.influencer_id);
    }
  }
  return n;
}
