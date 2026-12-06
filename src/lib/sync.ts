import { resolveAffiliateAccounts, type ProductCandidate } from "./affiliate";
import { amazonSearchCandidate, amazonSearchUrl, buildAmazonKeyword } from "./affiliate/amazon";
import { extractFirstSentence, extractHashtags, extractMentions } from "./caption";
import { newId, nowIso, type Bindings } from "./env";
import { chooseCandidate, extractProduct, toQuery, type Extracted } from "./identify";
import { notifyInfluencer } from "./webpush";
import { getProfile, listRecentMedia, listRecentThumbnails, refreshToken, thumbnailOf, type IgMedia } from "./instagram";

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
  const newPostIds: string[] = [];
  for (const m of media.reverse()) {
    const postId = await importMedia(env, influencerId, m);
    if (postId) {
      newPostIds.push(postId);
      await processPost(env, postId).catch((e) => markError(env, postId, e));
    }
  }
  // サムネイルのURLは期限付きなので、直近の投稿の分を取り直す（画像そのものは保存しない）
  await refreshThumbnails(env, account.access_token, account.ig_user_id).catch((e) => console.error("thumbnails", e));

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
  if (newPostIds.length) await notifyNewPosts(env, influencerId, newPostIds).catch((e) => console.error("notify", e));
  return media.length;
}

async function refreshThumbnails(env: Bindings, accessToken: string, igUserId: string) {
  const thumbs = await listRecentThumbnails(env, accessToken, igUserId);
  if (!thumbs.length) return;
  await env.DB.batch(
    thumbs.map((t) => env.DB.prepare("UPDATE posts SET thumbnail_url = ?1 WHERE ig_media_id = ?2").bind(t.thumbnail, t.id)),
  );
}

async function markError(env: Bindings, postId: string, e: unknown) {
  await env.DB.prepare("UPDATE posts SET status = 'error', error = ?1, updated_at = ?2 WHERE id = ?3")
    .bind(errMsg(e), nowIso(), postId)
    .run();
}

/** 投稿のキャプションとリンク、サムネイルのURLだけを保存する（画像・動画はダウンロードしない） */
async function importMedia(env: Bindings, influencerId: string, m: IgMedia): Promise<string | null> {
  const id = newId();
  const r = await env.DB.prepare(
    `INSERT INTO posts (id, influencer_id, ig_media_id, media_type, caption, first_sentence, permalink, posted_at, thumbnail_url)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) ON CONFLICT(ig_media_id) DO NOTHING`,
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
      thumbnailOf(m),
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
  const searchAll = (list: typeof accounts) =>
    Promise.all(list.map(({ provider, creds }) => provider.search(env, query, creds, CANDIDATES_PER_PROVIDER))).then((r) => r.flat());
  // 商品の候補（楽天）はAIが1つ選ぶ。検索リンク（Amazon）は照合せずにそのまま付ける
  const [candidates, searchLinks]: ProductCandidate[][] = await Promise.all([
    searchAll(accounts.filter((a) => a.provider.kind !== "search_link")),
    searchAll(accounts.filter((a) => a.provider.kind === "search_link")),
  ]);
  const choice = await chooseCandidate(env, first, extracted, candidates);

  const insert = (c: ProductCandidate, selected: boolean, rank: number) =>
    env.DB.prepare(
      `INSERT INTO post_products (id, post_id, provider, external_id, title, price, image_url, product_url, affiliate_url, selected, rank)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`,
    ).bind(newId(), postId, c.provider, c.externalId, c.title, c.price, c.imageUrl, c.productUrl, c.affiliateUrl, selected ? 1 : 0, rank);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM post_products WHERE post_id = ?1").bind(postId),
    ...candidates.map((c, i) => insert(c, i === choice.index, i)),
    ...searchLinks.map((c, i) => insert(c, true, candidates.length + i)),
  ]);

  // 検索リンクだけのときは、検索する言葉が合っているかをインフルエンサーに確認してもらう
  if (candidates.length === 0 && searchLinks.length > 0) {
    await setStatus("needs_review", { extracted, error: "Amazonの検索リンクを付けました。検索する言葉が商品に合っているか確認してください" });
    return;
  }
  const autoPublish = choice.index >= 0 && choice.confidence >= post.auto_publish_threshold;
  await setStatus(autoPublish ? "published" : "needs_review", {
    extracted,
    confidence: choice.confidence,
    error: autoPublish ? null : choice.reason,
  });
}

/** そのインフルエンサーのAmazonトラッキングID（無ければ null） */
export async function amazonTagFor(env: Bindings, influencerId: string): Promise<string | null> {
  const acct = (await resolveAffiliateAccounts(env, influencerId)).find((a) => a.provider.id === "amazon");
  return acct?.creds.trackingId ?? null;
}

/**
 * AmazonのトラッキングIDを登録・変更・削除したときに、取り込み済みの投稿のAmazonリンクを合わせる。
 * - 削除: Amazonリンクを消す
 * - 変更: 既存リンクのIDを差し替える（検索する言葉はそのまま）
 * - 登録: 商品を読み取れている投稿にリンクを付ける。確認待ちの投稿には付けた状態で、
 *   公開済み・非表示の投稿には候補として入れるだけにする（本人が確認するまで公開ページは変えない）
 */
export async function refreshAmazonLinks(env: Bindings, influencerId: string): Promise<void> {
  const tag = await amazonTagFor(env, influencerId);
  const ofInfluencer = "post_id IN (SELECT id FROM posts WHERE influencer_id = ?1)";
  if (!tag) {
    await env.DB.prepare(`DELETE FROM post_products WHERE provider = 'amazon' AND ${ofInfluencer}`).bind(influencerId).run();
    return;
  }
  const { results: links } = await env.DB.prepare(`SELECT id, title FROM post_products WHERE provider = 'amazon' AND ${ofInfluencer}`)
    .bind(influencerId)
    .all<{ id: string; title: string }>();
  const { results: missing } = await env.DB.prepare(
    `SELECT id, status, extracted FROM posts WHERE influencer_id = ?1 AND extracted IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM post_products pp WHERE pp.post_id = posts.id AND pp.provider = 'amazon')`,
  )
    .bind(influencerId)
    .all<{ id: string; status: string; extracted: string }>();

  const stmts = links.map((l) =>
    env.DB.prepare("UPDATE post_products SET product_url = ?1, affiliate_url = ?2 WHERE id = ?3").bind(
      amazonSearchUrl(l.title),
      amazonSearchUrl(l.title, tag),
      l.id,
    ),
  );
  for (const p of missing) {
    const e = JSON.parse(p.extracted) as Extracted;
    const keyword = e?.hasProduct ? buildAmazonKeyword(toQuery(e)) : "";
    if (!keyword) continue;
    const c = amazonSearchCandidate(keyword, tag);
    stmts.push(
      env.DB.prepare(
        `INSERT INTO post_products (id, post_id, provider, external_id, title, price, image_url, product_url, affiliate_url, selected, rank)
         VALUES (?1, ?2, 'amazon', NULL, ?3, NULL, NULL, ?4, ?5, ?6, 1000)`,
      ).bind(newId(), p.id, c.title, c.productUrl, c.affiliateUrl, p.status === "needs_review" ? 1 : 0),
    );
  }
  if (stmts.length) await env.DB.batch(stmts);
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

/** 新しく取り込んだ投稿について、商品の結びつきを確認するようブラウザ通知を送る */
export async function notifyNewPosts(env: Bindings, influencerId: string, postIds: string[]): Promise<number> {
  if (postIds.length > 1) {
    return notifyInfluencer(env, influencerId, {
      title: `新しい投稿が${postIds.length}件あります`,
      body: "リンクした商品が合っているか確認してください。",
      url: "/admin/content",
      tag: "new-posts",
    });
  }
  const post = await env.DB.prepare(
    `SELECT p.first_sentence,
            (SELECT title FROM post_products pp WHERE pp.post_id = p.id ORDER BY pp.selected DESC, pp.rank LIMIT 1) AS product
     FROM posts p WHERE p.id = ?1`,
  )
    .bind(postIds[0])
    .first<{ first_sentence: string | null; product: string | null }>();
  const line = (post?.first_sentence ?? "新しい投稿").slice(0, 40);
  return notifyInfluencer(env, influencerId, {
    title: "新しい投稿の商品を確認してください",
    body: post?.product
      ? `「${line}」に「${post.product.slice(0, 40)}」をリンクしました。合っていますか？`
      : `「${line}」の商品が見つかりませんでした。商品を選んでください。`,
    url: `/admin/posts/${postIds[0]}`,
    tag: `post-${postIds[0]}`,
  });
}

/** ページが開かれたときの新着チェック（定期実行の代わり）。前回から5分以内なら何もしない */
export const CHECK_INTERVAL_MS = 5 * 60 * 1000;
export async function checkForNewPosts(env: Bindings, influencerId: string): Promise<boolean> {
  const since = new Date(Date.now() - CHECK_INTERVAL_MS).toISOString();
  // 先に時刻を書き込んで「確認する権利」を取る。同時に開かれても1回だけ動く
  const r = await env.DB.prepare(
    "UPDATE instagram_accounts SET last_checked_at = ?1 WHERE influencer_id = ?2 AND (last_checked_at IS NULL OR last_checked_at < ?3)",
  )
    .bind(nowIso(), influencerId, since)
    .run();
  if (!r.meta.changes) return false;
  await syncInfluencer(env, influencerId).catch(async (e) => {
    await env.DB.prepare("UPDATE instagram_accounts SET last_sync_error = ?1 WHERE influencer_id = ?2").bind(errMsg(e), influencerId).run();
  });
  return true;
}
