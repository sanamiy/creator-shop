/**
 * 画面とAPIの大事な振る舞い: ログイン必須、他人の投稿は触れない、確認→公開の流れ、公開ページのPR表記とリンク。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEnv, executionCtx, seedInfluencer, seedPost, sessionCookie } from "./helpers";

// ページを開いたときの新着確認は外部APIを呼ぶので、ここでは止める
vi.mock("../lib/sync", async (orig) => ({ ...(await orig<typeof import("../lib/sync")>()), checkForNewPosts: vi.fn(async () => false) }));

const app = (await import("../index")).default;

async function setup() {
  const { env, raw } = createEnv();
  seedInfluencer(raw, "inf1");
  seedInfluencer(raw, "inf2");
  seedPost(raw, "p1", "inf1", "needs_review");
  raw
    .prepare(
      "INSERT INTO post_products (id, post_id, provider, title, price, product_url, affiliate_url, selected, rank) VALUES ('c1','p1','rakuten','候補A',1000,'https://item/a','https://hb.afl.rakuten.co.jp/a',0,0), ('c2','p1','rakuten','候補B',2000,'https://item/b','https://hb.afl.rakuten.co.jp/b',0,1)",
    )
    .run();
  seedPost(raw, "p2", "inf2", "needs_review");
  const { ctx } = executionCtx();
  const req = async (path: string, init: RequestInit & { as?: string } = {}) => {
    const headers = new Headers(init.headers);
    if (init.as) headers.set("cookie", await sessionCookie(env, init.as));
    return app.request(path, { ...init, headers, redirect: "manual" }, env, ctx);
  };
  const form = (data: Record<string, string>) => ({ method: "POST", body: new URLSearchParams(data) });
  return { env, raw, req, form };
}

let t: Awaited<ReturnType<typeof setup>>;
beforeEach(async () => {
  t = await setup();
});

describe("ログイン", () => {
  it("未ログインで管理画面を開くと連携画面へ", async () => {
    const res = await t.req("/admin");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/admin/connect");
  });

  it("改ざんしたセッションは通らない", async () => {
    const cookie = (await sessionCookie(t.env, "inf1")).replace(/.$/, (ch) => (ch === "A" ? "B" : "A"));
    const res = await t.req("/admin", { headers: { cookie } });
    expect(res.status).toBe(303);
  });

  it("Instagram連携は統合ログイン（config_id）で始まり、stateをCookieに保存する", async () => {
    const res = await t.req("/auth/instagram");
    const u = new URL(res.headers.get("location")!);
    expect(u.hostname).toBe("www.facebook.com");
    expect(u.searchParams.get("config_id")).toBe("cfg");
    expect(u.searchParams.get("redirect_uri")).toBe("https://example.test/auth/instagram/callback");
    expect(res.headers.get("set-cookie")).toContain(`ig_oauth_state=${u.searchParams.get("state")}`);
  });

  it("stateが合わないコールバックは拒否する", async () => {
    const res = await t.req("/auth/instagram/callback?code=x&state=wrong", { headers: { cookie: "ig_oauth_state=right" } });
    expect(res.headers.get("location")).toMatch(/^\/admin\/connect\?error=/);
  });
});

describe("投稿の確認", () => {
  it("商品を確定してから公開すると、公開ページにその商品だけが出る", async () => {
    await t.req("/admin/posts/p1", { ...t.form({ productId: "c2" }), as: "inf1" });
    expect(t.raw.prepare("SELECT status FROM posts WHERE id='p1'").get()).toEqual({ status: "needs_review" });

    await t.req("/admin/posts/p1", { ...t.form({ action: "publish" }), as: "inf1" });
    expect(t.raw.prepare("SELECT status FROM posts WHERE id='p1'").get()).toEqual({ status: "published" });

    const html = await (await t.req("/inf1_handle")).text();
    expect(html).toContain("候補B");
    expect(html).not.toContain("候補A");
    expect(html).toContain('href="https://hb.afl.rakuten.co.jp/b"');
  });

  it("リンクなしで公開すると、選んでいた商品も外れる", async () => {
    await t.req("/admin/posts/p1", { ...t.form({ productId: "c1" }), as: "inf1" });
    await t.req("/admin/posts/p1", { ...t.form({ action: "publish_without_link" }), as: "inf1" });
    expect(t.raw.prepare("SELECT SUM(selected) AS n FROM post_products WHERE post_id='p1'").get()).toEqual({ n: 0 });
    expect(t.raw.prepare("SELECT status FROM posts WHERE id='p1'").get()).toEqual({ status: "published" });
  });

  it("他のインフルエンサーの投稿は見ることも変えることもできない", async () => {
    expect((await t.req("/admin/posts/p2", { as: "inf1" })).status).toBe(404);
    expect((await t.req("/admin/posts/p2", { ...t.form({ action: "publish" }), as: "inf1" })).status).toBe(404);
    expect(t.raw.prepare("SELECT status FROM posts WHERE id='p2'").get()).toEqual({ status: "needs_review" });
  });
});

describe("公開ページ", () => {
  it("公開済みの投稿だけを出し、PR表記と sponsored のリンクを付ける", async () => {
    t.raw.prepare("UPDATE posts SET status='published' WHERE id='p1'").run();
    t.raw.prepare("UPDATE post_products SET selected=1 WHERE id='c1'").run();
    seedPost(t.raw, "p3", "inf1", "needs_review", "まだ確認していない投稿");
    const html = await (await t.req("/inf1_handle")).text();
    expect(html).toContain("広告（アフィリエイトリンク）");
    expect(html).toMatch(/<a href="https:\/\/hb\.afl\.rakuten\.co\.jp\/a"[^>]*rel="sponsored noopener"/);
    expect(html).not.toContain("まだ確認していない投稿");
  });

  it("存在しないハンドルは404", async () => {
    expect((await t.req("/nobody")).status).toBe(404);
  });
});

describe("ブラウザ通知の購読", () => {
  it("ログインしていれば登録でき、同じ端末の再登録は1件にまとまる", async () => {
    const body = JSON.stringify({ endpoint: "https://push.example/abc", keys: { p256dh: "pk", auth: "au" } });
    const init = { method: "POST", body, headers: { "content-type": "application/json" } };
    expect((await t.req("/api/push/subscribe", init)).status).toBe(401);
    expect((await t.req("/api/push/subscribe", { ...init, as: "inf1" })).status).toBe(200);
    expect((await t.req("/api/push/subscribe", { ...init, as: "inf1" })).status).toBe(200);
    expect(t.raw.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").get()).toEqual({ n: 1 });
  });

  it("https 以外の宛先は受け付けない", async () => {
    const body = JSON.stringify({ endpoint: "http://evil.example/", keys: { p256dh: "pk", auth: "au" } });
    const res = await t.req("/api/push/subscribe", { method: "POST", body, headers: { "content-type": "application/json" }, as: "inf1" });
    expect(res.status).toBe(400);
  });
});
