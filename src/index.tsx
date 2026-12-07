import { Hono } from "hono";
import { newId, nowIso, type Bindings } from "./lib/env";
import { deleteByMetaUserId, deleteInfluencer, parseSignedRequest, recordDeletion } from "./lib/account";
import { authorizeUrl, exchangeCode, getFacebookUserId, getProfile } from "./lib/instagram";
import { clearSession, getSession, seal, setSession, unseal } from "./lib/session";
import { amazonSearchUrl, isValidAmazonTag } from "./lib/affiliate/amazon";
import { isValidRakutenAffiliateId } from "./lib/affiliate/rakuten";
import { amazonTagFor, checkForNewPosts, notifyNewPosts, refreshAmazonLinks, refreshExpiringTokens, syncInfluencer } from "./lib/sync";
import { getVapid, notifyInfluencer } from "./lib/webpush";
import { clickInsights, recordClick, recordView, RANGES, type Range } from "./lib/clicks";
import { classifySource, isBot } from "./lib/sources";
import {
  BACK,
  ConnectionsPage,
  ProfileEditPage,
  ContentPage,
  EarningsPage,
  PostReviewPage,
  ReviewListPage,
  WebsitePage,
  type ContentPost,
  type Me,
  type ReviewCandidate,
  type ReviewItem,
} from "./views/dashboard";
import { ConnectPage } from "./views/onboarding";
import { DataDeletionPage, PrivacyPage, TermsPage, type Lang } from "./views/legal";
import { DeleteAccountPage } from "./views/account";
import { addLink, getLink, LINK_TITLE_MAX, listLinks, MAX_LINKS, moveLink, movePinnedPost, normalizeUrl, pinPost, unpinPost } from "./lib/links";
import { LinkEditPage } from "./views/links";
import { LandingPage, ProfilePage, type ProfileInfluencer, type ProfileProduct } from "./views/site";
import type { Context } from "hono";

const app = new Hono<{ Bindings: Bindings }>();

// 公開URL /{handle} が既存のパスと衝突しないようにする
const RESERVED = new Set(["admin", "auth", "img", "logout", "api", "static", "sw.js", "favicon.ico", "robots.txt", "privacy", "terms", "data-deletion", "meta", "en"]);
const toHandle = (username: string) => {
  const h = username.toLowerCase();
  return RESERVED.has(h) ? `${h}-ig` : h;
};

app.get("/", async (c) => c.html(<LandingPage loggedIn={!!(await getSession(c))} />));

// ---- 規約・ポリシー（Metaのアプリ審査でも、この固定URLを登録する） ----

const lang = (c: Context): Lang => (c.req.query("lang") === "en" ? "en" : "ja");
app.get("/privacy", (c) => c.html(<PrivacyPage lang={lang(c)} />));
app.get("/terms", (c) => c.html(<TermsPage lang={lang(c)} />));
app.get("/data-deletion", async (c) => {
  const code = c.req.query("code");
  const status = code
    ? await c.env.DB.prepare("SELECT code, deleted, requested_at FROM data_deletion_requests WHERE code = ?1")
        .bind(code)
        .first<{ code: string; deleted: number; requested_at: string }>()
    : null;
  return c.html(<DataDeletionPage lang={lang(c)} code={code} status={status} />);
});

// ---- Instagram連携（ログイン） ----

// state は署名付き（SESSION_SECRET の HMAC と期限）。Cookie が届かない戻り方
// （スマホで Facebook アプリが別のブラウザで戻す、別タブで連携を始め直した等）でも
// 改ざんと期限切れだけは確実に弾けるよう、Cookie との一致は必須にしない。
const OAUTH_STATE_TTL_MS = 30 * 60 * 1000;

app.get("/auth/instagram", async (c) => {
  const state = await seal(c.env.SESSION_SECRET, { n: crypto.randomUUID(), exp: Date.now() + OAUTH_STATE_TTL_MS });
  return c.redirect(authorizeUrl(c.env, state));
});

app.get("/auth/instagram/callback", async (c) => {
  const fail = (reason: string) => c.redirect(`/admin/connect?error=${encodeURIComponent(reason)}`);

  if (c.req.query("error")) return fail("Instagramでの連携がキャンセルされました");
  const code = c.req.query("code");
  const state = await unseal<{ n: string; exp: number }>(c.env.SESSION_SECRET, c.req.query("state"));
  if (!code || !state || state.exp < Date.now()) {
    console.warn("instagram callback rejected", { hasCode: !!code, stateValid: !!state, expired: !!state && state.exp < Date.now() });
    return fail("連携の確認に失敗しました。もう一度お試しください");
  }

  let token: Awaited<ReturnType<typeof exchangeCode>>;
  let profile: Awaited<ReturnType<typeof getProfile>>;
  try {
    token = await exchangeCode(c.env, code.replace(/#_$/, ""));
    profile = await getProfile(c.env, token.accessToken);
  } catch (e) {
    console.error("instagram callback", e);
    return fail("Instagramアカウントを取得できませんでした。ビジネスまたはクリエイターアカウントを選んで、もう一度連携してください");
  }

  const fbUserId = await getFacebookUserId(c.env, token.accessToken);
  const db = c.env.DB;
  const existing = await db
    .prepare("SELECT influencer_id FROM instagram_accounts WHERE ig_user_id = ?1")
    .bind(profile.user_id)
    .first<{ influencer_id: string }>();
  let influencerId = existing?.influencer_id;
  if (!influencerId) {
    influencerId = newId();
    await db
      .prepare("INSERT INTO influencers (id, handle, display_name, avatar_url) VALUES (?1, ?2, ?3, ?4)")
      .bind(influencerId, toHandle(profile.username), profile.name ?? profile.username, profile.profile_picture_url ?? null)
      .run();
  }
  await db
    .prepare(
      `INSERT INTO instagram_accounts (influencer_id, ig_user_id, username, account_type, access_token, token_expires_at, fb_user_id)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT(influencer_id) DO UPDATE SET username = excluded.username, account_type = excluded.account_type,
         access_token = excluded.access_token, token_expires_at = excluded.token_expires_at,
         fb_user_id = COALESCE(excluded.fb_user_id, instagram_accounts.fb_user_id)`,
    )
    .bind(influencerId, profile.user_id, profile.username, profile.account_type ?? null, token.accessToken, token.expiresAt.toISOString(), fbUserId)
    .run();

  await setSession(c, influencerId);
  // 連携した直後に一度だけ裏で取り込む。それ以降は「Import posts」ボタンで手動
  c.executionCtx.waitUntil(syncInfluencer(c.env, influencerId).catch(() => {}));
  return c.redirect("/admin/connect");
});

app.post("/logout", (c) => {
  clearSession(c);
  return c.redirect("/", 303);
});

// ---- Metaからのコールバック（データ削除・認証解除） ----

/** signed_request を検証し、該当するアカウントを削除する */
async function handleMetaCallback(c: Context<{ Bindings: Bindings }>, source: "meta_deletion" | "meta_deauthorize") {
  const form = await c.req.formData().catch(() => null);
  const data = await parseSignedRequest(c.env.INSTAGRAM_APP_SECRET, form?.get("signed_request")?.toString());
  if (!data?.user_id) return null;
  const deleted = await deleteByMetaUserId(c.env, String(data.user_id));
  return recordDeletion(c.env, source, deleted);
}

// データ削除リクエスト: 削除してから、状況を確認できるURLと確認コードを返す（Metaの仕様）
app.post("/meta/data-deletion", async (c) => {
  const code = await handleMetaCallback(c, "meta_deletion");
  if (!code) return c.json({ error: "invalid signed_request" }, 400);
  return c.json({ url: `${c.env.APP_URL}/data-deletion?code=${code}`, confirmation_code: code });
});

// 認証解除: ユーザーがMeta側でアプリを外したら、トークンを含むデータをすべて削除する
app.post("/meta/deauthorize", async (c) => {
  const code = await handleMetaCallback(c, "meta_deauthorize");
  if (!code) return c.json({ error: "invalid signed_request" }, 400);
  return c.json({ ok: true });
});

// ---- 管理画面 ----

type C = Context<{ Bindings: Bindings }>;

/** ログイン中のインフルエンサー。未ログインなら null */
async function loadMe(c: C) {
  const s = await getSession(c);
  if (!s) return null;
  const me = await c.env.DB.prepare("SELECT id, handle, display_name, avatar_url, bio, theme FROM influencers WHERE id = ?1")
    .bind(s.influencerId)
    .first<Me & { id: string; bio: string | null; theme: string }>();
  if (!me) clearSession(c);
  return me;
}

const toConnect = (c: C) => c.redirect("/admin/connect", 303);

/** 商品画像（投稿の画像は保存しないので、選択中→候補1位の商品画像を使う） */
// 管理画面の投稿の画像: Instagramのサムネイル（URLのみ保存）を優先し、無ければ商品の画像
const POST_IMAGE_SQL = `COALESCE(posts.thumbnail_url, (SELECT image_url FROM post_products pp WHERE pp.post_id = posts.id AND pp.image_url IS NOT NULL ORDER BY pp.selected DESC, pp.rank LIMIT 1))`;

async function counts(c: C, id: string) {
  const r = await c.env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM posts WHERE influencer_id = ?1) AS posts,
            (SELECT COUNT(*) FROM posts WHERE influencer_id = ?1 AND status = 'published') AS live,
            (SELECT COUNT(*) FROM post_products pp JOIN posts p ON p.id = pp.post_id
              WHERE p.influencer_id = ?1 AND p.status = 'published' AND pp.selected = 1) AS picks`,
  )
    .bind(id)
    .first<{ posts: number; live: number; picks: number }>();
  return r ?? { posts: 0, live: 0, picks: 0 };
}

function igAccount(c: C, id: string) {
  return c.env.DB.prepare("SELECT username, last_synced_at, last_sync_error FROM instagram_accounts WHERE influencer_id = ?1")
    .bind(id)
    .first<{ username: string; last_synced_at: string | null; last_sync_error: string | null }>();
}

/** インフルエンサー本人が登録したアフィリエイトID（楽天のaffiliateId、AmazonのトラッキングID） */
async function ownAffiliateIds(c: C, id: string) {
  const { results } = await c.env.DB.prepare("SELECT provider, credentials FROM affiliate_accounts WHERE influencer_id = ?1")
    .bind(id)
    .all<{ provider: string; credentials: string }>();
  const creds = (provider: string) => JSON.parse(results.find((r) => r.provider === provider)?.credentials ?? "{}");
  return { rakuten: String(creds("rakuten").affiliateId ?? ""), amazon: String(creds("amazon").trackingId ?? "") };
}

app.get("/admin/connect", async (c) => {
  const s = await getSession(c);
  const ig = s ? await igAccount(c, s.influencerId) : null;
  return c.html(<ConnectPage igUsername={ig?.username} error={c.req.query("error")} />);
});

// ログインして最初に開く画面（Content）: 公開ページに載る投稿をページと同じ順に。確認待ちは上のお知らせにまとめる
app.get("/admin", async (c) => {
  const me = await loadMe(c);
  if (!me) return toConnect(c);
  // 開かれたときに新着を確認（5分に1回まで。裏で動かし、見つかれば通知が届く）
  c.executionCtx.waitUntil(checkForNewPosts(c.env, me.id));
  const [ig, reviewCount, posts, opts] = await Promise.all([
    igAccount(c, me.id),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM posts WHERE influencer_id = ?1 AND status = 'needs_review'")
      .bind(me.id)
      .first<{ n: number }>(),
    c.env.DB.prepare(
      // 公開ページと同じ並び（固定したものが上、そのあとは新しい順）。ページに出ていないものはあとで分ける
      `SELECT id, first_sentence, status, pin_order, ${POST_IMAGE_SQL} AS image_url,
              (SELECT COUNT(*) FROM post_products pp WHERE pp.post_id = posts.id AND pp.selected = 1) AS products
       FROM posts WHERE influencer_id = ?1 AND status != 'needs_review'
       ORDER BY pin_order IS NULL, pin_order, posted_at DESC LIMIT 200`,
    )
      .bind(me.id)
      .all<ContentPost>(),
    c.env.DB.prepare("SELECT show_picks FROM influencers WHERE id = ?1").bind(me.id).first<{ show_picks: number }>(),
  ]);
  const n = reviewCount?.n ?? 0;
  return c.html(
    <ContentPage
      me={me}
      reviewCount={n}
      lastSyncedAt={ig?.last_synced_at ?? null}
      syncError={ig?.last_sync_error ?? null}
      flash={c.req.query("synced") ? "Import finished." : c.req.query("picks") ? "Saved" : undefined}
      askPush={!!c.req.query("synced") || n > 0}
      posts={posts.results.filter((p) => p.status === "published")}
      offPage={posts.results.filter((p) => p.status !== "published")}
      showPicks={opts?.show_picks !== 0}
    />,
  );
});

// 確認待ちの投稿（Content のお知らせから）
app.get("/admin/review", async (c) => {
  const me = await loadMe(c);
  if (!me) return toConnect(c);
  const [ig, review] = await Promise.all([
    igAccount(c, me.id),
    c.env.DB.prepare(
      `SELECT id, first_sentence, ${POST_IMAGE_SQL} AS image_url,
              (SELECT COUNT(*) FROM post_products pp WHERE pp.post_id = posts.id) AS candidates
       FROM posts WHERE influencer_id = ?1 AND status = 'needs_review' ORDER BY posted_at DESC LIMIT 50`,
    )
      .bind(me.id)
      .all<ReviewItem>(),
  ]);
  return c.html(<ReviewListPage review={review.results} lastSyncedAt={ig?.last_synced_at ?? null} />);
});

// 公開ページの Picks（下の商品グリッド）を出す・出さない
app.post("/admin/picks", async (c) => {
  const s = await getSession(c);
  if (!s) return toConnect(c);
  const form = await c.req.formData();
  await c.env.DB.prepare("UPDATE influencers SET show_picks = ?1 WHERE id = ?2")
    .bind(form.get("show") === "1" ? 1 : 0, s.influencerId)
    .run();
  return c.redirect("/admin?picks=1#picks", 303);
});

app.post("/admin/sync", async (c) => {
  const s = await getSession(c);
  if (!s) return toConnect(c);
  // 手動取り込み。期限が近いトークンもここで更新する
  await refreshExpiringTokens(c.env, s.influencerId);
  await syncInfluencer(c.env, s.influencerId);
  return c.redirect("/admin?synced=1", 303);
});

// 以前の Content タブのURL（通知やブックマーク）は、いまの最初の画面へ
app.get("/admin/content", (c) => c.redirect("/admin", 302));

app.get("/admin/posts/:id", async (c) => {
  const me = await loadMe(c);
  if (!me) return toConnect(c);
  const post = await c.env.DB.prepare(
    "SELECT id, first_sentence, caption, permalink, status, confidence, error, posted_at, pin_order FROM posts WHERE id = ?1 AND influencer_id = ?2",
  )
    .bind(c.req.param("id"), me.id)
    .first<Parameters<typeof PostReviewPage>[0]["post"] & { pin_order: number | null }>();
  if (!post) return c.notFound();
  const { results } = await c.env.DB.prepare(
    "SELECT id, title, price, image_url, selected, provider FROM post_products WHERE post_id = ?1 ORDER BY rank",
  )
    .bind(post.id)
    .all<ReviewCandidate>();
  const amazonTag = await amazonTagFor(c.env, me.id);
  return c.html(<PostReviewPage post={post} candidates={results} amazonEnabled={!!amazonTag} pinned={post.pin_order != null} />);
});

/** 投稿の確認: productId で商品を確定 / action=publish / publish_without_link / hide */
app.post("/admin/posts/:id", async (c) => {
  const s = await getSession(c);
  if (!s) return toConnect(c);
  const postId = c.req.param("id");
  const db = c.env.DB;
  const owned = await db.prepare("SELECT 1 FROM posts WHERE id = ?1 AND influencer_id = ?2").bind(postId, s.influencerId).first();
  if (!owned) return c.notFound();

  const form = await c.req.formData();
  const action = String(form.get("action") ?? "select");
  const productId = form.get("productId");
  const setStatus = (status: string) =>
    db.prepare("UPDATE posts SET status = ?1, error = NULL, updated_at = ?2 WHERE id = ?3").bind(status, nowIso(), postId);

  if (action === "select" && typeof productId === "string") {
    // 商品（楽天など）は1つだけ。Amazonの検索リンクはそれとは別に付け外しする
    const row = await db.prepare("SELECT provider FROM post_products WHERE post_id = ?1 AND id = ?2").bind(postId, productId).first<{ provider: string }>();
    if (row) {
      await db.batch([
        ...(row.provider === "amazon" ? [] : [db.prepare("UPDATE post_products SET selected = 0 WHERE post_id = ?1 AND provider != 'amazon'").bind(postId)]),
        db.prepare("UPDATE post_products SET selected = 1 WHERE post_id = ?1 AND id = ?2").bind(postId, productId),
      ]);
    }
    return c.redirect(`/admin/posts/${postId}`, 303);
  }
  if (action === "remove" && typeof productId === "string") {
    await db.prepare("UPDATE post_products SET selected = 0 WHERE post_id = ?1 AND id = ?2").bind(postId, productId).run();
    return c.redirect(`/admin/posts/${postId}`, 303);
  }
  if (action === "amazon_keyword") {
    // Amazonで検索する言葉を本人が直す（直したリンクは付けた状態にする）
    const keyword = String(form.get("keyword") ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
    const tag = await amazonTagFor(c.env, s.influencerId);
    if (keyword && tag) {
      await db.batch([
        db.prepare("DELETE FROM post_products WHERE post_id = ?1 AND provider = 'amazon'").bind(postId),
        db.prepare(
          `INSERT INTO post_products (id, post_id, provider, title, product_url, affiliate_url, selected, rank)
           VALUES (?1, ?2, 'amazon', ?3, ?4, ?5, 1, 1000)`,
        ).bind(newId(), postId, keyword, amazonSearchUrl(keyword), amazonSearchUrl(keyword, tag)),
      ]);
    }
    return c.redirect(`/admin/posts/${postId}`, 303);
  }
  if (action === "pin" || action === "unpin") {
    await (action === "pin" ? pinPost : unpinPost)(c.env, s.influencerId, postId);
    return c.redirect(action === "pin" ? "/admin#posts" : `/admin/posts/${postId}`, 303);
  }
  if (action === "publish") {
    await setStatus("published").run();
  } else if (action === "publish_without_link") {
    await db.batch([db.prepare("UPDATE post_products SET selected = 0 WHERE post_id = ?1").bind(postId), setStatus("published")]);
  } else if (action === "hide") {
    await setStatus("hidden").run();
  }
  // 確認待ちがまだあれば一覧に戻って次を確かめられるように
  const left = await db.prepare("SELECT 1 FROM posts WHERE influencer_id = ?1 AND status = 'needs_review' LIMIT 1").bind(s.influencerId).first();
  return c.redirect(left ? "/admin/review" : "/admin", 303);
});

/** 固定した投稿の並べ替え（Content タブの矢印） */
app.post("/admin/posts/:id/move", async (c) => {
  const s = await getSession(c);
  if (!s) return toConnect(c);
  const form = await c.req.formData();
  await movePinnedPost(c.env, s.influencerId, c.req.param("id"), form.get("dir") === "up" ? -1 : 1);
  return c.redirect("/admin#posts", 303);
});

// ---- 自由に置くリンク（公開ページのボタン） ----

const URL_ERROR = "Enter a web address, like https://youtube.com/@yourname";

/** フォームの題名とURLを確かめる。URLは http / https だけ。題名が空ならドメインを使う */
function readLinkForm(form: FormData) {
  const rawUrl = String(form.get("url") ?? "").trim();
  const url = normalizeUrl(rawUrl);
  const rawTitle = String(form.get("title") ?? "").replace(/\s+/g, " ").trim().slice(0, LINK_TITLE_MAX);
  const title = rawTitle || (url ? new URL(url).hostname.replace(/^www\./, "") : "");
  return { url, title, values: { title: rawTitle, url: rawUrl } };
}

/** リンクの画面はプロフィール編集から開く。開いたタブ（?from=）は知っているものだけ引き継ぐ */
const linkFrom = (c: Context) => {
  const from = c.req.query("from") ?? "";
  return Object.hasOwn(BACK, from) ? from : undefined;
};
const LINK_FLASH: Record<string, string> = { added: "Link added", saved: "Saved", deleted: "Link deleted" };
/** リンクを変えたあとはプロフィール編集の Links に戻る */
const toProfileLinks = (from: string | undefined, done?: keyof typeof LINK_FLASH) => {
  const q = new URLSearchParams();
  if (done) q.set("link", done);
  if (from) q.set("from", from);
  const qs = q.toString();
  return `/admin/profile${qs ? `?${qs}` : ""}#links`;
};

app.get("/admin/links/new", async (c) => {
  const me = await loadMe(c);
  if (!me) return toConnect(c);
  return c.html(<LinkEditPage from={linkFrom(c)} />);
});

app.post("/admin/links", async (c) => {
  const s = await getSession(c);
  if (!s) return toConnect(c);
  const from = linkFrom(c);
  const f = readLinkForm(await c.req.formData());
  if (!f.url) return c.html(<LinkEditPage values={f.values} error={URL_ERROR} from={from} />, 400);
  const count = (await listLinks(c.env, s.influencerId)).length;
  if (count >= MAX_LINKS) return c.html(<LinkEditPage values={f.values} error={`You can add up to ${MAX_LINKS} links.`} from={from} />, 400);
  await addLink(c.env, s.influencerId, f.title, f.url);
  return c.redirect(toProfileLinks(from, "added"), 303);
});

app.get("/admin/links/:id", async (c) => {
  const me = await loadMe(c);
  if (!me) return toConnect(c);
  const link = await getLink(c.env, me.id, c.req.param("id"));
  if (!link) return c.notFound();
  return c.html(<LinkEditPage link={link} from={linkFrom(c)} />);
});

/** リンクの保存・隠す・表示・削除（action で切り替え） */
app.post("/admin/links/:id", async (c) => {
  const s = await getSession(c);
  if (!s) return toConnect(c);
  const link = await getLink(c.env, s.influencerId, c.req.param("id"));
  if (!link) return c.notFound();
  const from = linkFrom(c);
  const form = await c.req.formData();
  const action = String(form.get("action") ?? "save");
  const db = c.env.DB;
  const where = "WHERE id = ?2 AND influencer_id = ?3";
  if (action === "delete") {
    await db.prepare(`DELETE FROM profile_links WHERE id = ?1 AND influencer_id = ?2`).bind(link.id, s.influencerId).run();
    return c.redirect(toProfileLinks(from, "deleted"), 303);
  }
  if (action === "hide" || action === "show") {
    await db.prepare(`UPDATE profile_links SET hidden = ?1 ${where}`).bind(action === "hide" ? 1 : 0, link.id, s.influencerId).run();
    return c.redirect(toProfileLinks(from), 303);
  }
  const f = readLinkForm(form);
  if (!f.url) return c.html(<LinkEditPage link={link} values={f.values} error={URL_ERROR} from={from} />, 400);
  await db.prepare(`UPDATE profile_links SET title = ?1, url = ?4 ${where}`).bind(f.title, link.id, s.influencerId, f.url).run();
  return c.redirect(toProfileLinks(from, "saved"), 303);
});

app.post("/admin/links/:id/move", async (c) => {
  const s = await getSession(c);
  if (!s) return toConnect(c);
  const form = await c.req.formData();
  await moveLink(c.env, s.influencerId, c.req.param("id"), form.get("dir") === "up" ? -1 : 1);
  return c.redirect(toProfileLinks(linkFrom(c)), 303);
});

app.get("/admin/earnings", async (c) => {
  const me = await loadMe(c);
  if (!me) return toConnect(c);
  const q = c.req.query("range") as Range;
  const range: Range = RANGES.includes(q) ? q : "month";
  const [cnt, clicks] = await Promise.all([counts(c, me.id), clickInsights(c.env, me.id, range)]);
  return c.html(<EarningsPage me={me} counts={cnt} clicks={clicks} />);
});

app.get("/admin/website", async (c) => {
  const me = await loadMe(c);
  if (!me) return toConnect(c);
  return c.html(<WebsitePage me={me} from={c.req.query("from")} flash={c.req.query("saved") ? "Saved" : undefined} />);
});

// 連携一覧: Instagram・Amazon・楽天
app.get("/admin/connections", async (c) => {
  const me = await loadMe(c);
  if (!me) return toConnect(c);
  const [ig, aff] = await Promise.all([igAccount(c, me.id), ownAffiliateIds(c, me.id)]);
  return c.html(
    <ConnectionsPage
      me={me}
      igUsername={ig?.username ?? null}
      affiliate={{ amazon: aff.amazon, rakuten: aff.rakuten }}
      flash={c.req.query("saved") ? "Saved" : undefined}
    />,
  );
});

// プロフィール編集（鉛筆から）: 名前・自己紹介・テーマと、公開ページの上に出すリンク
app.get("/admin/profile", async (c) => {
  const me = await loadMe(c);
  if (!me) return toConnect(c);
  const links = await listLinks(c.env, me.id);
  const flash = c.req.query("saved") ? "Saved" : LINK_FLASH[c.req.query("link") ?? ""];
  return c.html(<ProfileEditPage me={me} links={links} from={c.req.query("from")} flash={flash} />);
});

app.post("/admin/profile", async (c) => {
  const s = await getSession(c);
  if (!s) return toConnect(c);
  const form = await c.req.formData();
  const text = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  const theme = ["light", "dark", "paper"].includes(text("theme", 10)) ? text("theme", 10) : "light";
  await c.env.DB.prepare("UPDATE influencers SET display_name = ?1, bio = ?2, theme = ?3 WHERE id = ?4")
    .bind(text("displayName", 80) || null, text("bio", 300) || null, theme, s.influencerId)
    .run();
    // 保存したら同じ画面に「Saved」を出す。戻るボタンの行き先（開いたタブ）は引き継ぐ
  const from = String(form.get("from") ?? "");
  return c.redirect(`/admin/profile?saved=1${Object.hasOwn(BACK, from) ? `&from=${from}` : ""}`, 303);
});

// アフィリエイトID（連携一覧で入れる）: Amazon のトラッキングID・楽天のアフィリエイトID
app.post("/admin/affiliate", async (c) => {
  const s = await getSession(c);
  if (!s) return toConnect(c);
  const form = await c.req.formData();
  const text = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  const affiliateId = text("rakutenAffiliateId", 100).replace(/\s+/g, "");
  const amazonTag = text("amazonTrackingId", 80).replace(/\s+/g, "");
  // 保存済みのまま変えていないIDは確かめ直さない（もう片方だけ直したいときに止めない）
  const current = await ownAffiliateIds(c, s.influencerId);
  const errors = {
    amazon: amazonTag && amazonTag !== current.amazon && !isValidAmazonTag(amazonTag) ? "This doesn't look like a tracking ID. It ends with -22, like yourname-22." : undefined,
    rakuten:
      affiliateId && affiliateId !== current.rakuten && !isValidRakutenAffiliateId(affiliateId)
        ? "This doesn't look like an affiliate ID. It's four groups of 8 letters and numbers, separated by dots."
        : undefined,
  };
  if (errors.amazon || errors.rakuten) {
    // 何も保存せず、入力した内容をそのまま残して画面を出し直す
    const me = await loadMe(c);
    if (!me) return toConnect(c);
    return c.html(
      <ConnectionsPage
        me={me}
        igUsername={(await igAccount(c, me.id))?.username ?? null}
        affiliate={{ amazon: amazonTag, rakuten: affiliateId }}
        errors={errors}
      />,
      400,
    );
  }
  const db = c.env.DB;
  const before = await amazonTagFor(c.env, s.influencerId);
  const setOwnId = (provider: string, creds: Record<string, string> | null) => [
    db.prepare("DELETE FROM affiliate_accounts WHERE provider = ?1 AND influencer_id = ?2").bind(provider, s.influencerId),
    ...(creds
      ? [
          db.prepare("INSERT INTO affiliate_accounts (id, provider, owner_type, influencer_id, credentials) VALUES (?1, ?2, 'influencer', ?3, ?4)").bind(
            newId(),
            provider,
            s.influencerId,
            JSON.stringify(creds),
          ),
        ]
      : []),
  ];
  await db.batch([...setOwnId("rakuten", affiliateId ? { affiliateId } : null), ...setOwnId("amazon", amazonTag ? { trackingId: amazonTag } : null)]);
  // AmazonのIDが変わったら、取り込み済みの投稿のAmazonリンクも合わせる
  if (before || amazonTag) await refreshAmazonLinks(c.env, s.influencerId);
  return c.redirect("/admin/connections?saved=1", 303);
});

// 連携解除とデータ削除（確認画面 → 実行）
app.get("/admin/account", async (c) => {
  const me = await loadMe(c);
  return me ? c.html(<DeleteAccountPage me={me} />) : toConnect(c);
});

app.post("/admin/account/delete", async (c) => {
  const s = await getSession(c);
  if (!s) return toConnect(c);
  const form = await c.req.formData();
  if (form.get("confirm") !== "yes") return c.redirect("/admin/account", 303);
  await deleteInfluencer(c.env, s.influencerId);
  const code = await recordDeletion(c.env, "user", 1);
  clearSession(c);
  return c.redirect(`/data-deletion?code=${code}`, 303);
});

// ---- ブラウザ通知（Web Push） ----

/** 通知を受け取って表示し、クリックで確認画面を開く Service Worker */
const SW = `self.addEventListener('push',function(e){var d={};try{d=e.data.json()}catch(_){d={title:'Creator Shoten',body:e.data&&e.data.text()}}
e.waitUntil(self.registration.showNotification(d.title||'Creator Shoten',{body:d.body||'',tag:d.tag,data:{url:d.url||'/admin'}}))});
self.addEventListener('notificationclick',function(e){e.notification.close();var u=new URL(e.notification.data.url,self.location.origin).href;
e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(function(cs){for(var c of cs){if(c.url===u&&'focus' in c)return c.focus()}return clients.openWindow(u)}))});`;

app.get("/sw.js", (c) => c.body(SW, 200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" }));

app.get("/api/push/key", async (c) => c.json({ publicKey: (await getVapid(c.env)).publicKey }));

app.post("/api/push/subscribe", async (c) => {
  const s = await getSession(c);
  if (!s) return c.json({ error: "unauthorized" }, 401);
  const sub = await c.req.json<{ endpoint?: string; keys?: { p256dh?: string; auth?: string } }>();
  if (!sub.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) return c.json({ error: "invalid" }, 400);
  await c.env.DB.prepare(
    `INSERT INTO push_subscriptions (id, influencer_id, endpoint, p256dh, auth) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(endpoint) DO UPDATE SET influencer_id = excluded.influencer_id, p256dh = excluded.p256dh, auth = excluded.auth`,
  )
    .bind(newId(), s.influencerId, sub.endpoint, sub.keys.p256dh, sub.keys.auth)
    .run();
  return c.json({ ok: true });
});

app.post("/api/push/unsubscribe", async (c) => {
  const s = await getSession(c);
  if (!s) return c.json({ error: "unauthorized" }, 401);
  const { endpoint } = await c.req.json<{ endpoint?: string }>();
  await c.env.DB.prepare("DELETE FROM push_subscriptions WHERE influencer_id = ?1 AND endpoint = ?2").bind(s.influencerId, endpoint ?? "").run();
  return c.json({ ok: true });
});

/** 動作確認用: 最新の投稿で確認通知を送る（投稿が無いとき・オンにした直後は「通知はオンです」） */
app.post("/api/push/test", async (c) => {
  const s = await getSession(c);
  if (!s) return c.json({ error: "unauthorized" }, 401);
  const { welcome } = await c.req.json<{ welcome?: boolean }>().catch(() => ({ welcome: false }));
  const latest = welcome
    ? null
    : await c.env.DB.prepare("SELECT id FROM posts WHERE influencer_id = ?1 ORDER BY posted_at DESC LIMIT 1")
        .bind(s.influencerId)
        .first<{ id: string }>();
  const sent = latest
    ? await notifyNewPosts(c.env, s.influencerId, [latest.id])
    : await notifyInfluencer(c.env, s.influencerId, { title: "通知はオンです", body: "新しい投稿を取り込むと、ここでお知らせします。", url: "/admin" });
  return c.json({ sent });
});

// ---- 商品リンクのクリック数 ----

/**
 * 公開ページで商品リンクが押されたときに、ページの小さなスクリプトが送ってくる（sendBeacon）。
 * リンクの行き先は変えない。届くのは押されたリンクのIDだけで、閲覧者を見分ける情報は保存しない。
 */
app.post("/api/click", async (c) => {
  const form = await c.req.formData().catch(() => null);
  const id = form?.get("p");
  if (typeof id === "string" && id.length > 0 && id.length <= 64 && !isBot(c.req.header("user-agent"))) {
    const own = (await getSession(c))?.influencerId;
    await recordClick(c.env, id, new Date(), own).catch((e) => console.warn("click", String(e)));
  }
  return c.body(null, 204);
});

/**
 * 公開ページが開かれたときに、ページの小さなスクリプトが送ってくる（sendBeacon）。
 * 届くのはページの持ち主（h）、URLの目印（f: ?from= / utm_source=）、参照元（r）。保存するのは訪問元の分類と日ごとの回数だけ。
 * ボットと、持ち主本人がログインした状態で開いたときは数えない。
 */
app.post("/api/view", async (c) => {
  const form = await c.req.formData().catch(() => null);
  const field = (k: string, max: number) => String(form?.get(k) ?? "").slice(0, max);
  const handle = field("h", 80).toLowerCase();
  if (!handle || isBot(c.req.header("user-agent"))) return c.body(null, 204);
  const inf = await c.env.DB.prepare("SELECT id FROM influencers WHERE handle = ?1").bind(handle).first<{ id: string }>();
  if (inf && (await getSession(c))?.influencerId !== inf.id) {
    const source = classifySource({ marker: field("f", 40), referrer: field("r", 500), selfHost: new URL(c.req.url).hostname });
    await recordView(c.env, inf.id, source).catch((e) => console.warn("view", String(e)));
  }
  return c.body(null, 204);
});

// ---- 公開プロフィールページ ----

app.get("/:handle", async (c) => {
  const handle = decodeURIComponent(c.req.param("handle")).replace(/^@/, "").toLowerCase();
  const db = c.env.DB;
  const influencer = await db
    .prepare(
      `SELECT i.id, i.handle, i.display_name, i.bio, i.avatar_url, i.theme, i.show_picks, a.username AS ig_username
       FROM influencers i LEFT JOIN instagram_accounts a ON a.influencer_id = i.id WHERE i.handle = ?1`,
    )
    .bind(handle)
    .first<ProfileInfluencer & { id: string; show_picks: number }>();
  if (!influencer) return c.notFound();
  // 公開ページが開かれたときも新着を確認（5分に1回まで）
  c.executionCtx.waitUntil(checkForNewPosts(c.env, influencer.id));

  const { results: posts } = await db
    .prepare(
      // 上に固定した投稿を先に（固定した順）、そのあとは新しい順
      `SELECT id, first_sentence, permalink, posted_at, thumbnail_url FROM posts WHERE influencer_id = ?1 AND status = 'published'
       ORDER BY pin_order IS NULL, pin_order, posted_at DESC LIMIT 60`,
    )
    .bind(influencer.id)
    .all<{ id: string; first_sentence: string | null; permalink: string | null; posted_at: string; thumbnail_url: string | null }>();
  const { results: products } = await db
    .prepare(
      `SELECT pp.post_id, pp.id, pp.provider, pp.title, pp.price, pp.image_url, pp.affiliate_url
       FROM post_products pp JOIN posts p ON p.id = pp.post_id
       WHERE p.influencer_id = ?1 AND p.status = 'published' AND pp.selected = 1`,
    )
    .bind(influencer.id)
    .all<ProfileProduct & { post_id: string }>();

  const links = await listLinks(c.env, influencer.id, { visibleOnly: true });

  const byPost = new Map<string, ProfileProduct[]>();
  for (const p of products) byPost.set(p.post_id, [...(byPost.get(p.post_id) ?? []), p]);
  c.header("cache-control", "public, max-age=60");
  return c.html(
    <ProfilePage
      influencer={influencer}
      url={`${c.env.APP_URL}/${influencer.handle}`}
      links={links}
      posts={posts.map((p) => ({ ...p, products: byPost.get(p.id) ?? [] }))}
      amazonAssociate={products.some((p) => p.provider === "amazon")}
      showPicks={influencer.show_picks !== 0}
    />,
  );
});

export default app;
