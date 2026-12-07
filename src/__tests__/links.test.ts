/**
 * 自由に置くリンクと、並べ替え・上に固定。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEnv, executionCtx, seedInfluencer, seedPost, sessionCookie } from "./helpers";
import { moved, normalizeUrl } from "../lib/links";
import { recordClick } from "../lib/clicks";

vi.mock("../lib/sync", async (orig) => ({ ...(await orig<typeof import("../lib/sync")>()), checkForNewPosts: vi.fn(async () => false) }));
const app = (await import("../index")).default;

async function setup() {
  const { env, raw } = createEnv();
  seedInfluencer(raw, "inf1");
  seedInfluencer(raw, "inf2");
  const { ctx } = executionCtx();
  const req = async (path: string, init: RequestInit & { as?: string } = {}) => {
    const headers = new Headers(init.headers);
    if (init.as) headers.set("cookie", await sessionCookie(env, init.as));
    return app.request(path, { ...init, headers, redirect: "manual" }, env, ctx);
  };
  const post = (path: string, data: Record<string, string>, as = "inf1") => req(path, { method: "POST", body: new URLSearchParams(data), as });
  const links = (id = "inf1") =>
    raw.prepare("SELECT id, title, url, hidden FROM profile_links WHERE influencer_id = ? ORDER BY position").all(id) as { id: string; title: string; url: string; hidden: number }[];
  return { env, raw, req, post, links };
}

let t: Awaited<ReturnType<typeof setup>>;
beforeEach(async () => {
  t = await setup();
});

describe("URLの確かめ", () => {
  it("http と https だけ。頭が無ければ https を付ける", () => {
    expect(normalizeUrl("https://youtube.com/@a")).toBe("https://youtube.com/@a");
    expect(normalizeUrl("http://example.jp/x")).toBe("http://example.jp/x");
    expect(normalizeUrl("  note.com/me ")).toBe("https://note.com/me");
    expect(normalizeUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeUrl("data:text/html,hi")).toBeNull();
    expect(normalizeUrl("ftp://example.com")).toBeNull();
    expect(normalizeUrl("mailto:a@b.jp")).toBeNull();
    expect(normalizeUrl("https://user:pw@example.com")).toBeNull();
    expect(normalizeUrl("hello")).toBeNull();
    expect(normalizeUrl("https://exa mple.com")).toBeNull();
    expect(normalizeUrl("")).toBeNull();
  });

  it("並べ替えは隣と入れ替えるだけ。端では変えない", () => {
    expect(moved(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moved(["a", "b", "c"], "b", 1)).toEqual(["a", "c", "b"]);
    const ids = ["a", "b"];
    expect(moved(ids, "a", -1)).toBe(ids);
    expect(moved(ids, "b", 1)).toBe(ids);
  });
});

describe("リンクの追加・編集", () => {
  it("足したリンクはいちばん上に入り、公開ページでプロフィールの下・投稿の上にボタンで出る", async () => {
    seedPost(t.raw, "p1", "inf1", "published");
    expect((await t.post("/admin/links", { title: "YouTube", url: "youtube.com/@me" })).headers.get("location")).toBe("/admin/profile?link=added#links");
    await t.post("/admin/links", { title: "ブログ", url: "https://note.com/me" });
    expect(t.links().map((l) => l.title)).toEqual(["ブログ", "YouTube"]);
    expect(t.links()[1].url).toBe("https://youtube.com/@me");

    const html = await (await t.req("/inf1_handle")).text();
    expect(html).toMatch(/<a href="https:\/\/note.com\/me" data-click="l:[^"]+" target="_blank" rel="noopener"[^>]*>ブログ<\/a>/);
    expect(html.indexOf("ブログ")).toBeLessThan(html.indexOf("YouTube"));
    expect(html.indexOf("YouTube")).toBeLessThan(html.indexOf("<article"));

    // 管理画面では Content ではなく、プロフィール編集（鉛筆）の Save の下に出る
    const content = await (await t.req("/admin", { as: "inf1" })).text();
    expect(content).not.toContain('id="links"');
    const profile = await (await t.req("/admin/profile?link=added", { as: "inf1" })).text();
    expect(profile).toContain('id="links"');
    expect(profile).toContain("youtube.com");
    expect(profile).toContain("Link added");
    expect(profile.indexOf('name="theme"')).toBeLessThan(profile.indexOf('id="links"'));
  });

  it("使えないURLは保存せず、プロフィール編集の追加の入力欄を開いたまま、入力とエラーを出す", async () => {
    const res = await t.post("/admin/links", { title: "x", url: "javascript:alert(1)" });
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain("Edit profile");
    expect(html).toContain("Enter a web address");
    expect(html).toContain('value="javascript:alert(1)"');
    expect(html).not.toMatch(/action="\/admin\/links" method="post"[^>]*hidden/);
    expect(t.links()).toEqual([]);

    await t.post("/admin/links", { title: "A", url: "https://a.example.com" });
    const id = t.links()[0].id;
    const bad = await t.post(`/admin/links/${id}`, { action: "save", title: "A", url: "nope" });
    expect(bad.status).toBe(400);
    expect(await bad.text()).toContain('value="nope"');
    expect(t.links()[0].url).toBe("https://a.example.com/");
  });

  it("題名が空ならドメインを題名にする", async () => {
    await t.post("/admin/links", { title: "  ", url: "https://www.example.com/a" });
    expect(t.links()[0].title).toBe("example.com");
  });

  it("編集・隠す・表示・削除。隠したものは公開ページに出ない", async () => {
    await t.post("/admin/links", { title: "A", url: "https://a.example.com" });
    const id = t.links()[0].id;
    // 別ページには行かず、プロフィール編集のその行に入力欄がある（JSなしでは ?edit= で開いた状態で出る）
    const page = await (await t.req("/admin/profile", { as: "inf1" })).text();
    expect(page).toContain(`action="/admin/links/${id}"`);
    expect(page).toContain('value="https://a.example.com/"');
    expect(page).toMatch(new RegExp(`action="/admin/links/${id}" method="post"[^>]*hidden=""`));
    const opened = await (await t.req(`/admin/profile?edit=${id}`, { as: "inf1" })).text();
    expect(opened).not.toMatch(new RegExp(`action="/admin/links/${id}" method="post"[^>]*hidden`));
    // 以前の別ページのURLは、入力欄を開いたプロフィール編集へ
    expect((await t.req(`/admin/links/${id}`, { as: "inf1" })).headers.get("location")).toBe(`/admin/profile?edit=${id}#links`);

    await t.post(`/admin/links/${id}`, { action: "save", title: "Shop", url: "https://shop.example.com" });
    expect(t.links()[0]).toMatchObject({ title: "Shop", url: "https://shop.example.com/" });

    await t.post(`/admin/links/${id}`, { action: "hide" });
    expect(await (await t.req("/inf1_handle")).text()).not.toContain("shop.example.com");
    expect(await (await t.req("/admin/profile", { as: "inf1" })).text()).toContain("Hidden · ");

    await t.post(`/admin/links/${id}`, { action: "show" });
    expect(await (await t.req("/inf1_handle")).text()).toContain("shop.example.com");

    expect((await t.post(`/admin/links/${id}`, { action: "delete" })).headers.get("location")).toBe("/admin/profile?link=deleted#links");
    expect(t.links()).toEqual([]);
  });

  it("矢印で1つずつ並べ替えられる", async () => {
    for (const x of ["C", "B", "A"]) await t.post("/admin/links", { title: x, url: `https://${x.toLowerCase()}.example.com` });
    const [a, b] = t.links();
    await t.post(`/admin/links/${a.id}/move`, { dir: "down" });
    expect(t.links().map((l) => l.title)).toEqual(["B", "A", "C"]);
    await t.post(`/admin/links/${b.id}/move`, { dir: "up" });
    expect(t.links().map((l) => l.title)).toEqual(["B", "A", "C"]);
    await t.post(`/admin/links/${a.id}/move`, { dir: "up" });
    expect(t.links().map((l) => l.title)).toEqual(["A", "B", "C"]);
  });

  it("他人のリンクは見られず、変えられない", async () => {
    await t.post("/admin/links", { title: "Mine", url: "https://mine.example.com" }, "inf2");
    const id = t.links("inf2")[0].id;
    expect(await (await t.req(`/admin/profile?edit=${id}`, { as: "inf1" })).text()).not.toContain("mine.example.com");
    expect((await t.post(`/admin/links/${id}`, { action: "delete" })).status).toBe(404);
    await t.post(`/admin/links/${id}/move`, { dir: "down" });
    expect(t.links("inf2")).toHaveLength(1);
  });

  it("未ログインでは追加できない", async () => {
    const res = await t.req("/admin/links", { method: "POST", body: new URLSearchParams({ title: "x", url: "https://x.example.com" }) });
    expect(res.status).toBe(303);
    expect(t.links()).toEqual([]);
  });

  it("プロフィール編集を開いたタブ（from）はリンクの画面を通っても引き継ぎ、知らない値は捨てる", async () => {
    const added = await t.post("/admin/links?from=earnings", { title: "A", url: "https://a.example.com" });
    expect(added.headers.get("location")).toBe("/admin/profile?link=added&from=earnings#links");
    const id = t.links()[0].id;
    const profile = await (await t.req("/admin/profile?from=earnings", { as: "inf1" })).text();
    expect(profile).toContain(`href="/admin/profile?edit=${id}&amp;from=earnings#links"`);
    expect(profile).toContain(`action="/admin/links/${id}?from=earnings"`);
    expect(profile).toContain('href="/admin/profile?from=earnings#links" data-cancel');
    expect((await t.post(`/admin/links/${id}/move?from=evil`, { dir: "up" })).headers.get("location")).toBe("/admin/profile#links");
  });

  it("押された回数を数え、Insights の Top links に出る。隠したリンクは数えない", async () => {
    await t.post("/admin/links", { title: "YouTube", url: "https://youtube.com/@me" });
    const id = t.links()[0].id;
    expect(await recordClick(t.env, `l:${id}`)).toBe(true);
    expect(await recordClick(t.env, `l:${id}`)).toBe(true);
    const insights = await (await t.req("/admin/earnings", { as: "inf1" })).text();
    expect(insights).toContain("Top links");
    expect(insights).toMatch(/YouTube[\s\S]*Link[\s\S]*>2</);
    await t.post(`/admin/links/${id}`, { action: "hide" });
    expect(await recordClick(t.env, `l:${id}`)).toBe(false);
    expect(await recordClick(t.env, "l:nope")).toBe(false);
  });
});

describe("投稿を上に固定", () => {
  const order = (html: string) => [...html.matchAll(/<article[\s\S]*?<\/article>/g)].map((m) => m[0].match(/instagram\.com\/p\/(\w+)\//)?.[1]);

  beforeEach(() => {
    for (const [id, day] of [
      ["old", "2026-11-01"],
      ["mid", "2026-11-15"],
      ["new", "2026-12-01"],
    ]) {
      seedPost(t.raw, id, "inf1", "published");
      t.raw.prepare("UPDATE posts SET posted_at = ? WHERE id = ?").run(`${day}T00:00:00Z`, id);
    }
  });

  it("固定した投稿がいちばん上に出て、そのあとは新しい順のまま", async () => {
    expect(order(await (await t.req("/inf1_handle")).text())).toEqual(["new", "mid", "old"]);
    expect((await t.post("/admin/posts/old", { action: "pin" })).headers.get("location")).toBe("/admin#posts");
    expect(order(await (await t.req("/inf1_handle")).text())).toEqual(["old", "new", "mid"]);

    // 新しく固定したものは固定の中でいちばん上。矢印で入れ替えられる
    await t.post("/admin/posts/mid", { action: "pin" });
    expect(order(await (await t.req("/inf1_handle")).text())).toEqual(["mid", "old", "new"]);
    await t.post("/admin/posts/mid/move", { dir: "down" });
    expect(order(await (await t.req("/inf1_handle")).text())).toEqual(["old", "mid", "new"]);

    const admin = await (await t.req("/admin", { as: "inf1" })).text();
    // Content の Posts も公開ページと同じ順で、固定したものに TOP が付く
    expect([...admin.matchAll(/href="\/admin\/posts\/(\w+)"/g)].map((m) => m[1])).toEqual(["old", "mid", "new"]);
    expect(admin.match(/>TOP</g)).toHaveLength(2);
    expect(await (await t.req("/admin/posts/old", { as: "inf1" })).text()).toContain("Unpin");

    await t.post("/admin/posts/old", { action: "unpin" });
    expect(order(await (await t.req("/inf1_handle")).text())).toEqual(["mid", "new", "old"]);
  });

  it("固定していても、隠した投稿は公開ページに出ない", async () => {
    await t.post("/admin/posts/old", { action: "pin" });
    await t.post("/admin/posts/old", { action: "hide" });
    expect(order(await (await t.req("/inf1_handle")).text())).toEqual(["new", "mid"]);
    expect(await (await t.req("/admin", { as: "inf1" })).text()).toContain("Not on your page");
  });

  it("隠した固定の投稿は、矢印の入れ替えでは飛ばす", async () => {
    for (const id of ["old", "mid", "new"]) await t.post(`/admin/posts/${id}`, { action: "pin" });
    await t.post("/admin/posts/mid", { action: "hide" });
    // ページ上は new, old。old を上げると old, new になる（隠した mid をはさんで空振りしない）
    await t.post("/admin/posts/old/move", { dir: "up" });
    expect(order(await (await t.req("/inf1_handle")).text())).toEqual(["old", "new"]);
  });

  it("固定がなければ TOP は出さない。他人の投稿は固定できない", async () => {
    expect(await (await t.req("/admin", { as: "inf1" })).text()).not.toContain(">TOP<");
    seedPost(t.raw, "theirs", "inf2", "published");
    expect((await t.post("/admin/posts/theirs", { action: "pin" })).status).toBe(404);
    await t.post("/admin/posts/theirs/move", { dir: "up" });
    expect(t.raw.prepare("SELECT pin_order FROM posts WHERE id = 'theirs'").get()).toEqual({ pin_order: null });
  });
});

describe("Content の確認待ち", () => {
  it("商品は投稿の下にだけ出し、別の商品グリッド（Picks）は出さない", async () => {
    seedPost(t.raw, "p", "inf1", "published");
    t.raw
      .prepare("INSERT INTO post_products (id, post_id, provider, title, product_url, affiliate_url, selected, rank) VALUES ('r1','p','rakuten','ケトル','https://r.example.com','https://r.example.com/a',1,1)")
      .run();
    const html = await (await t.req("/inf1_handle")).text();
    expect(html.match(/href="https:\/\/r\.example\.com\/a"/g)).toHaveLength(1);
    expect(html).not.toContain('id="picks"');
    expect(await (await t.req("/admin", { as: "inf1" })).text()).not.toContain("Picks");
  });


  it("確認して公開すると、まだ確認待ちがあれば一覧に戻る", async () => {
    seedPost(t.raw, "a", "inf1", "needs_review");
    seedPost(t.raw, "b", "inf1", "needs_review");
    expect(await (await t.req("/admin", { as: "inf1" })).text()).toContain("2 new posts from Instagram");
    expect((await t.post("/admin/posts/a", { action: "publish" })).headers.get("location")).toBe("/admin/review");
    expect((await t.post("/admin/posts/b", { action: "hide" })).headers.get("location")).toBe("/admin");
    const admin = await (await t.req("/admin", { as: "inf1" })).text();
    expect(admin).not.toContain('href="/admin/review"');
    expect(admin).toContain("Not on your page (1)");
  });
});
