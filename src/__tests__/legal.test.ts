/**
 * 規約・ポリシーのページ、連携解除とデータ削除、Metaのデータ削除／認証解除コールバック。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEnv, executionCtx, seedInfluencer, seedPost, sessionCookie } from "./helpers";

vi.mock("../lib/sync", async (orig) => ({ ...(await orig<typeof import("../lib/sync")>()), checkForNewPosts: vi.fn(async () => false) }));
const app = (await import("../index")).default;

const b64url = (b: Uint8Array) => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function signedRequest(secret: string, payload: Record<string, unknown>) {
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
  return `${b64url(sig)}.${body}`;
}

async function setup() {
  const { env, raw } = createEnv();
  seedInfluencer(raw, "inf1");
  seedInfluencer(raw, "inf2");
  raw.prepare("UPDATE instagram_accounts SET fb_user_id = 'fb_inf1' WHERE influencer_id = 'inf1'").run();
  seedPost(raw, "p1", "inf1", "published");
  raw
    .prepare("INSERT INTO post_products (id, post_id, provider, title, product_url, affiliate_url, selected) VALUES ('c1','p1','rakuten','A','https://item/a','https://hb.afl.rakuten.co.jp/a',1)")
    .run();
  raw.prepare("INSERT INTO push_subscriptions (id, influencer_id, endpoint, p256dh, auth) VALUES ('s1','inf1','https://push.example/1','k','a')").run();
  seedPost(raw, "p2", "inf2", "published");
  const { ctx } = executionCtx();
  const req = async (path: string, init: RequestInit & { as?: string } = {}) => {
    const headers = new Headers(init.headers);
    if (init.as) headers.set("cookie", await sessionCookie(env, init.as));
    return app.request(path, { ...init, headers, redirect: "manual" }, env, ctx);
  };
  const count = (table: string, where: string) => (raw.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get() as { n: number }).n;
  const inf1Rows = () =>
    count("influencers", "id = 'inf1'") +
    count("instagram_accounts", "influencer_id = 'inf1'") +
    count("posts", "influencer_id = 'inf1'") +
    count("post_products", "post_id = 'p1'") +
    count("affiliate_accounts", "influencer_id = 'inf1'") +
    count("push_subscriptions", "influencer_id = 'inf1'");
  return { env, raw, req, count, inf1Rows };
}

let t: Awaited<ReturnType<typeof setup>>;
let fetchMock: ReturnType<typeof vi.spyOn<typeof globalThis, "fetch">>;
beforeEach(async () => {
  t = await setup();
  // Meta側の許可の取り消し（DELETE /me/permissions）
  fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response('{"success":true}'));
  return () => fetchMock.mockRestore();
});

describe("規約・ポリシーのページ", () => {
  it.each([
    ["/privacy", "プライバシーポリシー"],
    ["/terms", "利用規約"],
    ["/data-deletion", "データ削除の案内"],
    ["/privacy?lang=en", "Privacy Policy"],
    ["/terms?lang=en", "Terms of Service"],
    ["/data-deletion?lang=en", "Data deletion instructions"],
  ])("%s は誰でも見られる", async (path, title) => {
    const res = await t.req(path);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain(title);
    expect(html).toContain("info@synome.jp");
  });

  it("トップ・公開ページ・連携画面のフッターにリンクがある", async () => {
    for (const path of ["/", "/inf1_handle", "/admin/connect"]) {
      const html = await (await t.req(path)).text();
      expect(html, path).toContain('href="/privacy"');
      expect(html, path).toContain('href="/terms"');
      expect(html, path).toContain('href="/data-deletion"');
    }
  });

  it("規約のURLはハンドルとして取られない", async () => {
    const { raw } = t;
    raw.prepare("INSERT INTO influencers (id, handle) VALUES ('x', 'privacy')").run();
    expect(await (await t.req("/privacy")).text()).toContain("プライバシーポリシー");
  });
});

describe("連携解除とデータ削除（管理画面）", () => {
  it("確認画面はログインが必要", async () => {
    expect((await t.req("/admin/account")).status).toBe(303);
    expect((await t.req("/admin/account", { as: "inf1" })).status).toBe(200);
  });

  it("チェックなしでは削除しない", async () => {
    const res = await t.req("/admin/account/delete", { method: "POST", body: new URLSearchParams({}), as: "inf1" });
    expect(res.headers.get("location")).toBe("/admin/account");
    expect(t.inf1Rows()).toBeGreaterThan(0);
  });

  it("自分のデータだけをすべて消し、許可を取り消し、確認コードを出す", async () => {
    const res = await t.req("/admin/account/delete", { method: "POST", body: new URLSearchParams({ confirm: "yes" }), as: "inf1" });
    expect(res.status).toBe(303);
    const loc = res.headers.get("location")!;
    expect(loc).toMatch(/^\/data-deletion\?code=\w+$/);
    expect(res.headers.get("set-cookie")).toContain("ip_session=;");
    expect(t.inf1Rows()).toBe(0);
    expect(t.count("posts", "influencer_id = 'inf2'")).toBe(1);
    const revoke = fetchMock.mock.calls.find(([u, init]) => String(u).includes("/me/permissions") && init?.method === "DELETE");
    expect(String(revoke?.[0])).toContain("access_token=token_inf1");
    expect((await t.req("/inf1_handle")).status).toBe(404);
    expect(await (await t.req(loc)).text()).toContain("削除が完了しました");
  });

  it("Meta側の取り消しに失敗しても、こちらのデータは消す", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 500 }));
    await t.req("/admin/account/delete", { method: "POST", body: new URLSearchParams({ confirm: "yes" }), as: "inf1" });
    expect(t.inf1Rows()).toBe(0);
  });
});

describe("Metaからのコールバック", () => {
  const post = async (path: string, signed: string) => t.req(path, { method: "POST", body: new URLSearchParams({ signed_request: signed }) });

  it("データ削除: 署名が正しければ削除し、状況URLと確認コードを返す", async () => {
    const res = await post("/meta/data-deletion", await signedRequest("secret", { algorithm: "HMAC-SHA256", user_id: "fb_inf1" }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string; confirmation_code: string };
    expect(body.url).toBe(`https://example.test/data-deletion?code=${body.confirmation_code}`);
    expect(t.inf1Rows()).toBe(0);
    expect(t.count("influencers", "id = 'inf2'")).toBe(1);
    expect(await (await t.req(body.url.replace("https://example.test", ""))).text()).toContain(body.confirmation_code);
  });

  it("署名が違えば何も消さない", async () => {
    const res = await post("/meta/data-deletion", await signedRequest("wrong", { algorithm: "HMAC-SHA256", user_id: "fb_inf1" }));
    expect(res.status).toBe(400);
    expect(t.inf1Rows()).toBeGreaterThan(0);
  });

  it("認証解除: そのユーザーのデータを削除する（InstagramのIDでも一致する）", async () => {
    const res = await post("/meta/deauthorize", await signedRequest("secret", { algorithm: "HMAC-SHA256", user_id: "ig_inf1" }));
    expect(res.status).toBe(200);
    expect(t.inf1Rows()).toBe(0);
  });
});
