/**
 * 商品リンクのクリック数: 公開ページから届いた分だけ数え、Insights に合計・推移・順位を出す。閲覧者の情報は持たない。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clickInsights, jstDay, recordClick, recordView } from "../lib/clicks";
import { classifySource, isBot } from "../lib/sources";
import { deleteInfluencer } from "../lib/account";
import { createEnv, executionCtx, seedInfluencer, seedPost, sessionCookie } from "./helpers";

vi.mock("../lib/sync", async (orig) => ({ ...(await orig<typeof import("../lib/sync")>()), checkForNewPosts: vi.fn(async () => false) }));
vi.mock("../lib/instagram", async (orig) => ({ ...(await orig<typeof import("../lib/instagram")>()), revokeAccess: vi.fn(async () => {}) }));
const app = (await import("../index")).default;

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0";

function setup() {
  const { env, raw } = createEnv();
  seedInfluencer(raw, "inf1");
  seedPost(raw, "p1", "inf1", "published", "春のリップ");
  seedPost(raw, "p2", "inf1", "published", "夏の日焼け止め");
  seedPost(raw, "p3", "inf1", "needs_review");
  raw
    .prepare(
      `INSERT INTO post_products (id, post_id, provider, title, price, product_url, affiliate_url, selected, rank) VALUES
       ('a','p1','rakuten','リップA',1000,'https://item/a','https://hb.afl.rakuten.co.jp/a',1,0),
       ('b','p2','rakuten','日焼け止めB',2000,'https://item/b','https://hb.afl.rakuten.co.jp/b',1,0),
       ('b2','p2','rakuten','候補',2000,'https://item/b2','https://hb.afl.rakuten.co.jp/b2',0,1),
       ('c','p3','rakuten','未公開',2000,'https://item/c','https://hb.afl.rakuten.co.jp/c',1,0)`,
    )
    .run();
  const { ctx } = executionCtx();
  const req = async (path: string, init: RequestInit & { as?: string } = {}) => {
    const headers = new Headers(init.headers);
    if (!headers.has("user-agent")) headers.set("user-agent", UA);
    if (init.as) headers.set("cookie", await sessionCookie(env, init.as));
    return app.request(path, { ...init, headers, redirect: "manual" }, env, ctx);
  };
  return { env, raw, req };
}
let t: ReturnType<typeof setup>;
beforeEach(() => {
  t = setup();
});

describe("クリックの記録", () => {
  it("公開ページのリンクは行き先を変えず、押されたリンクのIDだけを送る", async () => {
    const html = await (await t.req("/inf1_handle")).text();
    expect(html).toContain('href="https://hb.afl.rakuten.co.jp/a" data-click="a"');
    expect(html).toContain("sendBeacon('/api/click'");
    expect(html).not.toContain("/api/click?");
  });

  it("公開中の投稿に付いたリンクだけを、日ごとにまとめて数える", async () => {
    for (const p of ["a", "a", "b", "b2", "c", "nope"]) {
      const res = await t.req("/api/click", { method: "POST", body: new URLSearchParams({ p }) });
      expect(res.status).toBe(204);
    }
    const rows = t.raw.prepare("SELECT * FROM link_clicks ORDER BY product_id").all() as Record<string, unknown>[];
    expect(rows.map((r) => [r.product_id, r.clicks])).toEqual([
      ["a", 2],
      ["b", 1],
    ]);
    // 閲覧者を見分ける列は持たない
    expect(Object.keys(rows[0]).sort()).toEqual(["clicks", "day", "influencer_id", "post_id", "product_id", "provider", "title"]);
  });

  it("日付は日本時間で区切る", () => {
    expect(jstDay(new Date("2026-12-05T15:30:00Z"))).toBe("2026-12-06");
    expect(jstDay(new Date("2026-12-05T14:59:00Z"))).toBe("2026-12-05");
  });

  it("連携解除とデータ削除でクリック数も消える", async () => {
    await recordClick(t.env, "a");
    await deleteInfluencer(t.env, "inf1");
    expect(t.raw.prepare("SELECT COUNT(*) AS n FROM link_clicks").get()).toEqual({ n: 0 });
  });
});

describe("Insights", () => {
  const now = new Date("2026-12-06T03:00:00Z");
  const at = (iso: string) => new Date(iso);

  it("期間の合計・日ごとの棒・よく押された投稿と商品を出す", async () => {
    await recordClick(t.env, "a", at("2026-12-06T01:00:00Z"));
    await recordClick(t.env, "a", at("2026-12-05T01:00:00Z"));
    await recordClick(t.env, "b", at("2026-12-05T02:00:00Z"));
    await recordClick(t.env, "a", at("2026-11-01T01:00:00Z")); // 30日より前
    const week = await clickInsights(t.env, "inf1", "week", now);
    expect(week.total).toBe(3);
    expect(week.bars).toHaveLength(7);
    expect(week.bars.at(-1)).toEqual({ label: "12/6", clicks: 1 });
    expect(week.bars.at(-2)).toEqual({ label: "12/5", clicks: 2 });
    expect(week.topPosts.map((p) => [p.id, p.clicks])).toEqual([
      ["p1", 2],
      ["p2", 1],
    ]);
    expect(week.topProducts[0]).toMatchObject({ title: "リップA", provider: "rakuten", clicks: 2 });
    const year = await clickInsights(t.env, "inf1", "year", now);
    expect(year.total).toBe(4);
    expect(year.bars).toHaveLength(12);
    expect(year.bars.at(-1)).toEqual({ label: "12月", clicks: 3 });
    expect(year.bars.at(-2)).toEqual({ label: "11月", clicks: 1 });
  });

  it("まだクリックが無いときは0と案内だけ。収益の欄は出さない", async () => {
    const html = await (await t.req("/admin/earnings", { as: "inf1" })).text();
    expect(html).toContain("Clicks · Last 30 days");
    expect(html).toContain("the numbers show up here");
    expect(html).not.toContain('id="top-posts"');
    expect(html).not.toContain("Commission");
    expect(html).not.toContain("Earnings reports");
  });

  it("クリックがあれば順位を出し、期間を切り替えられる", async () => {
    await recordClick(t.env, "a");
    const html = await (await t.req("/admin/earnings?range=week", { as: "inf1" })).text();
    expect(html).toContain("Clicks · Last 7 days");
    expect(html).toContain('id="top-posts"');
    expect(html).toContain("春のリップ");
    expect(html).toContain("リップA");
    expect(html).not.toContain("the numbers show up here");
  });
});

describe("訪問元", () => {
  const view = (data: Record<string, string>, init: { as?: string; ua?: string } = {}) =>
    t.req("/api/view", { method: "POST", body: new URLSearchParams(data), as: init.as, headers: init.ua ? { "user-agent": init.ua } : {} });
  const counts = () => Object.fromEntries((t.raw.prepare("SELECT source, views FROM page_views").all() as { source: string; views: number }[]).map((r) => [r.source, r.views]));

  it("URLの目印を優先し、なければ参照元のドメインで分ける", () => {
    expect(classifySource({ marker: "ig", referrer: "https://www.google.com/" })).toBe("instagram");
    expect(classifySource({ marker: "newsletter" })).toBe("other");
    expect(classifySource({ referrer: "https://l.instagram.com/" })).toBe("instagram");
    expect(classifySource({ referrer: "https://t.co/abc" })).toBe("x");
    expect(classifySource({ referrer: "https://www.google.co.jp/" })).toBe("search");
    expect(classifySource({ referrer: "https://blog.example.com/post" })).toBe("other");
    expect(classifySource({ referrer: "" })).toBe("direct");
    expect(classifySource({ referrer: "https://example.test/admin", selfHost: "example.test" })).toBe("direct");
    expect(isBot("facebookexternalhit/1.1")).toBe(true);
    expect(isBot(UA)).toBe(false);
  });

  it("公開ページは開かれたときに持ち主と目印と参照元だけを送り、目印はアドレスバーから消す", async () => {
    const html = await (await t.req("/inf1_handle?from=instagram")).text();
    expect(html).toContain('data-h="inf1_handle"');
    expect(html).toContain("sendBeacon('/api/view'");
    expect(html).toContain("history.replaceState");
  });

  it("日ごと・訪問元ごとに数える。ボットと本人のログイン中の閲覧は数えない", async () => {
    await view({ h: "inf1_handle", f: "instagram", r: "" });
    await view({ h: "inf1_handle", f: "", r: "https://www.tiktok.com/" });
    await view({ h: "inf1_handle", f: "", r: "" });
    await view({ h: "inf1_handle", f: "", r: "" });
    await view({ h: "inf1_handle", f: "", r: "" }, { ua: "facebookexternalhit/1.1" });
    await view({ h: "inf1_handle", f: "", r: "" }, { as: "inf1" });
    await view({ h: "nobody", f: "", r: "" });
    expect(counts()).toEqual({ instagram: 1, tiktok: 1, direct: 2 });
    const rows = t.raw.prepare("SELECT * FROM page_views LIMIT 1").get() as Record<string, unknown>;
    expect(Object.keys(rows).sort()).toEqual(["day", "influencer_id", "source", "views"]);
  });

  it("本人がログイン中に押したリンクも数えない", async () => {
    await t.req("/api/click", { method: "POST", body: new URLSearchParams({ p: "a" }), as: "inf1" });
    await t.req("/api/click", { method: "POST", body: new URLSearchParams({ p: "a" }), headers: { "user-agent": "Googlebot/2.1" } });
    expect(t.raw.prepare("SELECT COUNT(*) AS n FROM link_clicks").get()).toEqual({ n: 0 });
  });

  it("Insights に閲覧数・クリック率・訪問元の内訳を出す", async () => {
    for (let i = 0; i < 3; i++) await recordView(t.env, "inf1", "instagram");
    await recordView(t.env, "inf1", "direct");
    await recordClick(t.env, "a");
    const html = await (await t.req("/admin/earnings", { as: "inf1" })).text();
    expect(html).toContain("4 views · 25% click rate");
    expect(html).toContain('id="sources"');
    expect(html.indexOf(">Instagram<")).toBeLessThan(html.indexOf(">Direct / unknown<"));
  });

  it("削除で閲覧数も消える", async () => {
    await recordView(t.env, "inf1", "instagram");
    await deleteInfluencer(t.env, "inf1");
    expect(t.raw.prepare("SELECT COUNT(*) AS n FROM page_views").get()).toEqual({ n: 0 });
  });
});
