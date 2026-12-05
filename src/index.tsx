import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { newId, nowIso, type Bindings } from "./lib/env";
import { authorizeUrl, exchangeCode, getProfile } from "./lib/instagram";
import { clearSession, getSession, setSession } from "./lib/session";
import { refreshExpiringTokens, syncAll, syncInfluencer } from "./lib/sync";
import { AdminPage, HomePage, LoginPage, type ReviewPost } from "./views/admin";
import { ProfilePage, type ProfileInfluencer, type ProfilePost, type ProfileProduct } from "./views/profile";

const app = new Hono<{ Bindings: Bindings }>();

const PRO_TYPES = new Set(["BUSINESS", "MEDIA_CREATOR"]);
// 公開URL /{handle} が既存のパスと衝突しないようにする
const RESERVED = new Set(["admin", "auth", "img", "logout", "favicon.ico", "robots.txt"]);
const toHandle = (username: string) => {
  const h = username.toLowerCase();
  return RESERVED.has(h) ? `${h}-ig` : h;
};

app.get("/", (c) => c.html(<HomePage />));

// ---- Instagram連携（ログイン） ----

app.get("/auth/instagram", (c) => {
  const state = crypto.randomUUID();
  setCookie(c, "ig_oauth_state", state, { httpOnly: true, sameSite: "Lax", maxAge: 600, path: "/" });
  return c.redirect(authorizeUrl(c.env, state));
});

app.get("/auth/instagram/callback", async (c) => {
  const expected = getCookie(c, "ig_oauth_state");
  deleteCookie(c, "ig_oauth_state", { path: "/" });
  const fail = (reason: string) => c.redirect(`/admin?error=${encodeURIComponent(reason)}`);

  if (c.req.query("error")) return fail("Instagramでの連携がキャンセルされました");
  const code = c.req.query("code");
  if (!code || !expected || c.req.query("state") !== expected) return fail("連携の確認に失敗しました。もう一度お試しください");

  const token = await exchangeCode(c.env, code.replace(/#_$/, ""));
  const profile = await getProfile(c.env, token.accessToken);
  if (profile.account_type && !PRO_TYPES.has(profile.account_type)) {
    return fail("個人アカウントは連携できません。Instagramでクリエイターアカウントに切り替えてから、もう一度連携してください");
  }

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
      `INSERT INTO instagram_accounts (influencer_id, ig_user_id, username, account_type, access_token, token_expires_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(influencer_id) DO UPDATE SET username = excluded.username, account_type = excluded.account_type,
         access_token = excluded.access_token, token_expires_at = excluded.token_expires_at`,
    )
    .bind(influencerId, profile.user_id, profile.username, profile.account_type ?? null, token.accessToken, token.expiresAt.toISOString())
    .run();

  await setSession(c, influencerId);
  // 初回の取り込みは裏で走らせる（失敗しても次のCronで再試行される）
  c.executionCtx.waitUntil(syncInfluencer(c.env, influencerId).catch(() => {}));
  return c.redirect("/admin?connected=1");
});

app.post("/logout", (c) => {
  clearSession(c);
  return c.redirect("/", 303);
});

// ---- 管理画面 ----

app.get("/admin", async (c) => {
  const session = await getSession(c);
  if (!session) return c.html(<LoginPage error={c.req.query("error")} />);
  const db = c.env.DB;
  const id = session.influencerId;

  const [influencer, account, aff, reviewRows, recent] = await Promise.all([
    db.prepare("SELECT handle, display_name FROM influencers WHERE id = ?1").bind(id).first<{ handle: string; display_name: string | null }>(),
    db
      .prepare("SELECT username, last_synced_at, last_sync_error FROM instagram_accounts WHERE influencer_id = ?1")
      .bind(id)
      .first<{ username: string; last_synced_at: string | null; last_sync_error: string | null }>(),
    db
      .prepare("SELECT credentials FROM affiliate_accounts WHERE influencer_id = ?1 AND provider = 'rakuten'")
      .bind(id)
      .first<{ credentials: string }>(),
    db
      .prepare("SELECT id, first_sentence, image_key, error FROM posts WHERE influencer_id = ?1 AND status = 'needs_review' ORDER BY posted_at DESC")
      .bind(id)
      .all<Omit<ReviewPost, "candidates">>(),
    db
      .prepare("SELECT id, first_sentence, status, posted_at, confidence FROM posts WHERE influencer_id = ?1 ORDER BY posted_at DESC LIMIT 20")
      .bind(id)
      .all<{ id: string; first_sentence: string | null; status: string; posted_at: string; confidence: number | null }>(),
  ]);
  if (!influencer) {
    clearSession(c);
    return c.html(<LoginPage />);
  }

  const review: ReviewPost[] = [];
  for (const p of reviewRows.results) {
    const { results } = await db
      .prepare("SELECT id, title, price, image_url FROM post_products WHERE post_id = ?1 ORDER BY rank")
      .bind(p.id)
      .all<ReviewPost["candidates"][number]>();
    review.push({ ...p, candidates: results });
  }

  return c.html(
    <AdminPage
      connected={c.req.query("connected") === "1"}
      influencer={influencer}
      account={account}
      rakutenAffiliateId={aff ? (JSON.parse(aff.credentials).affiliateId ?? "") : ""}
      review={review}
      recent={recent.results}
    />,
  );
});

app.post("/admin/sync", async (c) => {
  const s = await getSession(c);
  if (!s) return c.redirect("/admin", 303);
  await syncInfluencer(c.env, s.influencerId);
  return c.redirect("/admin", 303);
});

app.post("/admin/affiliate", async (c) => {
  const s = await getSession(c);
  if (!s) return c.redirect("/admin", 303);
  const affiliateId = String((await c.req.formData()).get("rakutenAffiliateId") ?? "").trim();
  const stmts = [c.env.DB.prepare("DELETE FROM affiliate_accounts WHERE provider = 'rakuten' AND influencer_id = ?1").bind(s.influencerId)];
  if (affiliateId) {
    stmts.push(
      c.env.DB.prepare(
        "INSERT INTO affiliate_accounts (id, provider, owner_type, influencer_id, credentials) VALUES (?1, 'rakuten', 'influencer', ?2, ?3)",
      ).bind(newId(), s.influencerId, JSON.stringify({ affiliateId })),
    );
  }
  await c.env.DB.batch(stmts);
  return c.redirect("/admin", 303);
});

/** 確認待ちの投稿: productId で候補を選んで公開 / action=publish_without_link / action=hide */
app.post("/admin/posts/:id", async (c) => {
  const s = await getSession(c);
  if (!s) return c.redirect("/admin", 303);
  const postId = c.req.param("id");
  const owned = await c.env.DB.prepare("SELECT 1 FROM posts WHERE id = ?1 AND influencer_id = ?2").bind(postId, s.influencerId).first();
  if (!owned) return c.notFound();

  const form = await c.req.formData();
  const action = String(form.get("action") ?? "select");
  const productId = form.get("productId");
  const stmts = [c.env.DB.prepare("UPDATE post_products SET selected = 0 WHERE post_id = ?1").bind(postId)];
  if (action === "select" && typeof productId === "string") {
    stmts.push(c.env.DB.prepare("UPDATE post_products SET selected = 1 WHERE post_id = ?1 AND id = ?2").bind(postId, productId));
  }
  stmts.push(
    c.env.DB.prepare("UPDATE posts SET status = ?1, error = NULL, updated_at = ?2 WHERE id = ?3").bind(
      action === "hide" ? "hidden" : "published",
      nowIso(),
      postId,
    ),
  );
  await c.env.DB.batch(stmts);
  return c.redirect("/admin", 303);
});

// ---- 画像（R2） ----

app.get("/img/*", async (c) => {
  const key = c.req.path.slice("/img/".length);
  const obj = await c.env.IMAGES.get(key);
  if (!obj) return c.notFound();
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("cache-control", "public, max-age=31536000, immutable");
  return new Response(obj.body, { headers });
});

// ---- 公開プロフィールページ ----

app.get("/:handle", async (c) => {
  const handle = decodeURIComponent(c.req.param("handle")).replace(/^@/, "").toLowerCase();
  const db = c.env.DB;
  const influencer = await db
    .prepare("SELECT id, handle, display_name, bio, avatar_url FROM influencers WHERE handle = ?1")
    .bind(handle)
    .first<ProfileInfluencer & { id: string }>();
  if (!influencer) return c.notFound();

  const { results: posts } = await db
    .prepare(
      "SELECT id, first_sentence, permalink, image_key FROM posts WHERE influencer_id = ?1 AND status = 'published' ORDER BY posted_at DESC LIMIT 60",
    )
    .bind(influencer.id)
    .all<Omit<ProfilePost, "products">>();
  const { results: products } = await db
    .prepare(
      `SELECT pp.post_id, pp.id, pp.provider, pp.title, pp.price, pp.image_url, pp.affiliate_url
       FROM post_products pp JOIN posts p ON p.id = pp.post_id
       WHERE p.influencer_id = ?1 AND p.status = 'published' AND pp.selected = 1`,
    )
    .bind(influencer.id)
    .all<ProfileProduct & { post_id: string }>();

  const byPost = new Map<string, ProfileProduct[]>();
  for (const p of products) byPost.set(p.post_id, [...(byPost.get(p.post_id) ?? []), p]);
  c.header("cache-control", "public, max-age=60");
  return c.html(<ProfilePage influencer={influencer} posts={posts.map((p) => ({ ...p, products: byPost.get(p.id) ?? [] }))} />);
});

export default {
  fetch: app.fetch,
  /** Cron Triggers: 15分ごとに同期、毎日トークン更新（wrangler.jsonc の triggers） */
  async scheduled(controller, env, ctx) {
    if (controller.cron === "0 18 * * *") ctx.waitUntil(refreshExpiringTokens(env));
    else ctx.waitUntil(syncAll(env));
  },
} satisfies ExportedHandler<Bindings>;
