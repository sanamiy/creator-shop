/**
 * 画面とAPIの大事な振る舞い: ログイン必須、他人の投稿は触れない、確認→公開の流れ、公開ページのPR表記とリンク。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { seal, unseal } from "../lib/session";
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

  it("アイコンのメニューはなく、右上の歯車から Settings へ。Log out は Settings のいちばん下", async () => {
    const html = await (await t.req("/admin", { as: "inf1" })).text();
    expect(html).not.toContain('aria-label="Account menu"');
    expect(html).not.toContain('class="acct');
    expect(html).not.toContain('action="/logout"');
    expect(html).toContain('href="/admin/website?from=content" aria-label="Settings"');
    const settings = await (await t.req("/admin/website", { as: "inf1" })).text();
    expect(settings).toMatch(/<form action="\/logout"[^>]*>\s*<button[^>]*>\s*Log out\s*<\/button>/);
    expect(settings.lastIndexOf("Log out")).toBeGreaterThan(settings.indexOf('href="/admin/account"'));
  });

  it("ログイン中はトップにLog inを出さず、管理画面への導線を出す", async () => {
    const out = await (await t.req("/")).text();
    expect(out).toContain("Log in");
    const inn = await (await t.req("/", { as: "inf1" })).text();
    expect(inn).not.toContain("Log in");
    expect(inn).toContain("Open dashboard");
  });

  it("改ざんしたセッションは通らない", async () => {
    // 末尾の1文字はbase64の余りビットで、書き換えても同じバイト列になることがあるので、少し手前を書き換える
    const cookie = (await sessionCookie(t.env, "inf1")).replace(/.(?=.{4}$)/, (ch) => (ch === "A" ? "B" : "A"));
    const res = await t.req("/admin", { headers: { cookie } });
    expect(res.status).toBe(303);
  });

  it("Instagram連携は統合ログイン（config_id）で始まり、署名付きのstateを渡す", async () => {
    const res = await t.req("/auth/instagram");
    const u = new URL(res.headers.get("location")!);
    expect(u.hostname).toBe("www.facebook.com");
    expect(u.searchParams.get("config_id")).toBe("cfg");
    expect(u.searchParams.get("redirect_uri")).toBe("https://example.test/auth/instagram/callback");
    expect(await unseal(t.env.SESSION_SECRET, u.searchParams.get("state")!)).toMatchObject({ n: expect.any(String) });
  });

  it("改ざん・期限切れのstateは拒否する", async () => {
    const bad = await t.req("/auth/instagram/callback?code=x&state=wrong");
    expect(decodeURIComponent(bad.headers.get("location")!)).toContain("連携の確認に失敗しました");
    const expired = await seal(t.env.SESSION_SECRET, { n: "a", exp: Date.now() - 1 });
    const old = await t.req(`/auth/instagram/callback?code=x&state=${encodeURIComponent(expired)}`);
    expect(decodeURIComponent(old.headers.get("location")!)).toContain("連携の確認に失敗しました");
  });

  it("Cookieが届かない戻り方でも、正しいstateならトークン交換に進む", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 400 }));
    const start = new URL((await t.req("/auth/instagram")).headers.get("location")!);
    const res = await t.req(`/auth/instagram/callback?code=x&state=${encodeURIComponent(start.searchParams.get("state")!)}`);
    expect(fetchMock).toHaveBeenCalled();
    expect(decodeURIComponent(res.headers.get("location")!)).not.toContain("連携の確認に失敗しました");
    fetchMock.mockRestore();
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

  it("投稿はサムネイル付きのリンクカードで出し、画像はInstagramのURLを参照する", async () => {
    t.raw.prepare("UPDATE posts SET status='published', thumbnail_url='https://scontent.cdninstagram.com/p1.jpg' WHERE id='p1'").run();
    const html = await (await t.req("/inf1_handle")).text();
    expect(html).toMatch(/<a class="post-card" href="https:\/\/www\.instagram\.com\/p\/p1\/"/);
    expect(html).toMatch(/<img src="https:\/\/scontent\.cdninstagram\.com\/p1\.jpg"[^>]*referrerpolicy="no-referrer"/);
  });

  it("Instagramのアカウントは文字ではなく、読み上げ用ラベル付きのアイコンリンクで出す", async () => {
    const html = await (await t.req("/inf1_handle")).text();
    const link = html.match(/<a href="https:\/\/www\.instagram\.com\/([^/"]+)\/"[^>]*data-social="instagram"[^>]*>([\s\S]*?)<\/a>/);
    expect(link).not.toBeNull();
    expect(link![0]).toMatch(/aria-label="Instagram（@[^"]+）"/);
    expect(link![2]).toContain("<svg");
    expect(link![2]).not.toContain("Instagram");
  });

  it("管理画面の確認待ちと投稿一覧にも、Instagramのサムネイルを出す（商品の画像より優先）", async () => {
    t.raw.prepare("UPDATE posts SET thumbnail_url='https://scontent.cdninstagram.com/p1.jpg' WHERE id='p1'").run();
    const thumbs = (html: string) => html.match(/<img[^>]*src="https:\/\/scontent\.cdninstagram\.com\/p1\.jpg"[^>]*>/g) ?? [];
    const review = thumbs(await (await t.req("/admin/review", { as: "inf1" })).text());
    t.raw.prepare("UPDATE posts SET status='published' WHERE id='p1'").run();
    const content = thumbs(await (await t.req("/admin", { as: "inf1" })).text());
    expect(review).toHaveLength(1);
    expect(content).toHaveLength(1);
    for (const img of [...review, ...content]) expect(img).toContain('referrerpolicy="no-referrer"');
  });

  it("Amazonリンクを出すときは、規約で決まったアソシエイトの表示を入れる", async () => {
    t.raw.prepare("UPDATE posts SET status='published' WHERE id='p1'").run();
    t.raw
      .prepare("INSERT INTO post_products (id, post_id, provider, title, product_url, affiliate_url, selected, rank) VALUES ('a1','p1','amazon','ルミエール クッションファンデ','https://www.amazon.co.jp/s?k=x','https://www.amazon.co.jp/s?k=x&tag=mytag-22',1,9)")
      .run();
    const html = await (await t.req("/inf1_handle")).text();
    expect(html).toMatch(/<a href="https:\/\/www\.amazon\.co\.jp\/s\?k=x&amp;tag=mytag-22"[^>]*rel="sponsored noopener"/);
    expect(html).toContain("Amazonのアソシエイトとして、Name inf1は適格販売により収入を得ています。");
  });

  it("Amazonリンクが無いページにはアソシエイトの表示を出さない", async () => {
    t.raw.prepare("UPDATE posts SET status='published' WHERE id='p1'").run();
    expect(await (await t.req("/inf1_handle")).text()).not.toContain("Amazonのアソシエイト");
  });

  it("存在しないハンドルは404", async () => {
    expect((await t.req("/nobody")).status).toBe(404);
  });
});

describe("アフィリエイトID（Amazon・楽天）", () => {
  const save = (data: Record<string, string>) => t.req("/admin/affiliate", { ...t.form(data), as: "inf1" });
  const count = () => t.raw.prepare("SELECT COUNT(*) AS n FROM affiliate_accounts WHERE provider='amazon'").get();

  it("形が違うIDは保存せず、入力した内容を残して欄ごとにエラーを出す", async () => {
    const res = await save({ amazonTrackingId: "not-an-id", rakutenAffiliateId: "abc" });
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain('value="not-an-id"');
    expect(html).toContain('value="abc"');
    expect(html).toContain("It ends with -22");
    expect(html).toContain("four groups of 8");
    expect(count()).toEqual({ n: 0 });
    // 楽天のIDも元のまま
    expect(t.raw.prepare("SELECT credentials FROM affiliate_accounts WHERE provider='rakuten' AND influencer_id='inf1'").get()).toEqual({ credentials: JSON.stringify({ affiliateId: "own-inf1" }) });
  });

  it("保存済みのまま変えていないIDは、もう片方の保存を止めない", async () => {
    const res = await save({ amazonTrackingId: "mytag-22", rakutenAffiliateId: "own-inf1" });
    expect(res.headers.get("location")).toBe("/admin/connections?saved=1");
  });

  it("本人のIDだけを保存し、保存済みの印を出す", async () => {
    const res = await save({ amazonTrackingId: " mytag-22 ", rakutenAffiliateId: "0ea62065.34400275.0ea62066.204f04c0" });
    expect(res.headers.get("location")).toBe("/admin/connections?saved=1");
    expect(t.raw.prepare("SELECT provider, owner_type, influencer_id, credentials FROM affiliate_accounts WHERE influencer_id = 'inf1' ORDER BY provider").all()).toEqual([
      { provider: "amazon", owner_type: "influencer", influencer_id: "inf1", credentials: JSON.stringify({ trackingId: "mytag-22" }) },
      {
        provider: "rakuten",
        owner_type: "influencer",
        influencer_id: "inf1",
        credentials: JSON.stringify({ affiliateId: "0ea62065.34400275.0ea62066.204f04c0" }),
      },
    ]);
    const html = await (await t.req("/admin/connections?saved=1", { as: "inf1" })).text();
    expect(html).toContain('value="mytag-22"');
    expect(html).toContain('value="0ea62065.34400275.0ea62066.204f04c0"');
    expect(html).toContain('class="toast"');
  });

  it("入力欄は連携一覧だけにあり、設定と Insights には出さない。Content に「Add your affiliate ID」は出さない", async () => {
    const conn = await (await t.req("/admin/connections", { as: "inf1" })).text();
    expect(conn).toContain('name="amazonTrackingId"');
    expect(conn).toContain("@inf1_ig");
    expect(await (await t.req("/admin", { as: "inf1" })).text()).toMatch(/href="\/admin\/connections"[^>]*>Connections</);
    expect(conn).toMatch(/aria-current="page"[^>]*>Connections</);
    expect(await (await t.req("/admin/website", { as: "inf1" })).text()).not.toContain('name="amazonTrackingId"');
    expect(await (await t.req("/admin/earnings", { as: "inf1" })).text()).not.toContain('name="amazonTrackingId"');
    t.raw.prepare("DELETE FROM affiliate_accounts").run();
    expect(await (await t.req("/admin", { as: "inf1" })).text()).not.toContain("Add your affiliate ID");
  });

  it("鉛筆の先はプロフィール（名前・自己紹介・テーマ）だけ。通知とデータ削除はメニューの Settings に", async () => {
    const profile = await (await t.req("/admin/profile", { as: "inf1" })).text();
    expect(profile).toContain('name="displayName"');
    expect(profile).toContain('name="theme"');
    expect(profile).not.toContain('id="push-switch"');
    expect(profile).not.toContain('href="/admin/account"');
    const settings = await (await t.req("/admin/website", { as: "inf1" })).text();
    expect(settings).not.toContain('name="displayName"');
    expect(settings).toContain('id="push-switch"');
    expect(settings).toContain('href="/admin/account"');
  });

  it("鉛筆の先と Settings はタブなしで、開いたタブへの戻るボタンがある", async () => {
    const insights = await (await t.req("/admin/earnings", { as: "inf1" })).text();
    expect(insights).toContain('href="/admin/profile?from=earnings"');
    expect(insights).toContain('href="/admin/website?from=earnings"');
    for (const path of ["/admin/profile?from=earnings", "/admin/website?from=earnings"]) {
      const html = await (await t.req(path, { as: "inf1" })).text();
      expect(html).not.toContain('aria-label="Main"');
      expect(html).toContain('href="/admin/earnings" aria-label="Back"');
    }
    // 分からない from は Content へ
    expect(await (await t.req("/admin/profile?from=toString", { as: "inf1" })).text()).toContain('href="/admin" aria-label="Back"');
    const res = await t.req("/admin/profile", { ...t.form({ displayName: "A", theme: "light", from: "connections" }), as: "inf1" });
    expect(res.headers.get("location")).toBe("/admin/profile?saved=1&from=connections");
    expect(await (await t.req("/admin/account", { as: "inf1" })).text()).toContain('href="/admin/website" aria-label="Back"');
  });

  it("プロフィール（名前・自己紹介・テーマ）を保存してもIDは消えない", async () => {
    const res = await t.req("/admin/profile", { ...t.form({ displayName: "新しい名前", bio: "", theme: "dark" }), as: "inf1" });
    expect(res.headers.get("location")).toBe("/admin/profile?saved=1");
    expect(t.raw.prepare("SELECT display_name, theme FROM influencers WHERE id='inf1'").get()).toEqual({ display_name: "新しい名前", theme: "dark" });
    expect(t.raw.prepare("SELECT credentials FROM affiliate_accounts WHERE provider='rakuten' AND influencer_id='inf1'").get()).toEqual({ credentials: JSON.stringify({ affiliateId: "own-inf1" }) });
  });

  it("IDはふだん読むだけで、Edit で入力欄を開く。行ごとに保存し、もう片方は変えない", async () => {
    await save({ amazonTrackingId: "mytag-22" });
    const html = await (await t.req("/admin/connections", { as: "inf1" })).text();
    // 3つとも同じ行の形で、右にIDと接続状況
    expect(html.match(/class="conn-row"/g)).toHaveLength(3);
    expect(html).toMatch(/class="conn-id">mytag-22</);
    expect(html).toMatch(/class="conn-id">own-inf1</);
    expect(html).toContain('href="/admin/connections?edit=amazon#amazon"');
    expect(html.match(/data-editor="true" hidden=""/g)).toHaveLength(2);
    // ?edit=amazon なら Amazon の入力欄だけ開いている
    const editing = await (await t.req("/admin/connections?edit=amazon", { as: "inf1" })).text();
    expect(editing.match(/data-editor="true" hidden=""/g)).toHaveLength(1);
    // 楽天だけ保存しても Amazon は残る
    const res = await save({ rakutenAffiliateId: "0ea62065.34400275.0ea62066.204f04c0" });
    expect(res.headers.get("location")).toBe("/admin/connections?saved=1");
    expect(count()).toEqual({ n: 1 });
    // 形が違えば、その行を開いたまま打った内容を残す
    const bad = await save({ amazonTrackingId: "nope" });
    expect(bad.status).toBe(400);
    const badHtml = await bad.text();
    expect(badHtml).toContain('value="nope"');
    expect(badHtml).toMatch(/class="conn-id">mytag-22</);
    expect(badHtml.match(/data-editor="true" hidden=""/g)).toHaveLength(1);
  });

  it("空にすると消える", async () => {
    await save({ amazonTrackingId: "mytag-22" });
    await save({ amazonTrackingId: "" });
    expect(count()).toEqual({ n: 0 });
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

describe("通知をオンにする案内", () => {
  it("Homeでは取り込み直後か確認待ちがあるときだけ、オンにするかを尋ねるシートを置く", async () => {
    expect(await (await t.req("/admin", { as: "inf1" })).text()).toContain('id="push-ask"');
    t.raw.prepare("UPDATE posts SET status = 'published' WHERE influencer_id = 'inf1'").run();
    expect(await (await t.req("/admin", { as: "inf1" })).text()).not.toContain('id="push-ask"');
    expect(await (await t.req("/admin?synced=1", { as: "inf1" })).text()).toContain('id="push-ask"');
  });

  it("設定に通知のスイッチがあり、許可ダイアログはボタンを押したときだけ求める", async () => {
    const html = await (await t.req("/admin/website", { as: "inf1" })).text();
    expect(html).toContain('role="switch"');
    // requestPermission は enable() の中だけ（ページを開いた時点では呼ばない）
    expect(html.match(/requestPermission/g)).toHaveLength(1);
    expect(html).toMatch(/async function enable\(\)\{\s*var p=await Notification\.requestPermission\(\)/);
  });

  it("公開ページは上の段の View my page（歯車の左）から開き、場所ごとのリンクは Insights でコピーする", async () => {
    for (const path of ["/admin", "/admin/earnings", "/admin/connections"]) {
      const html = await (await t.req(path, { as: "inf1" })).text();
      expect(html).toMatch(/class="admin-tag"[^>]*>Admin</);
      expect(html).toContain('aria-label="Main"');
      // 上は自分のサイト風（名前＋鉛筆）。サービス名のロゴは出さない
      expect(html).toContain("Name inf1");
      // 公開ページを開くボタンは1つだけで、上の段の歯車・鉛筆より前（左）にある
      expect(html.match(/href="\/inf1_handle" target="_blank"/g)?.length).toBe(1);
      const view = html.indexOf('href="/inf1_handle" target="_blank"');
      expect(view).toBeGreaterThan(html.indexOf('class="admin-tag"'));
      expect(view).toBeLessThan(html.indexOf('aria-label="Settings"'));
      expect(html.indexOf('aria-label="Settings"')).toBeLessThan(html.indexOf('aria-label="Edit profile"'));
      expect(html).toMatch(/href="\/admin\/profile\?from=\w+" aria-label="Edit profile"/);
      expect(html).not.toContain('class="wordmark"');
      // ヘッダーにはもうコピーを置かない
      if (path !== "/admin/earnings") expect(html).not.toContain('id="copy-page-link"');
    }
    expect(await (await t.req("/admin", { as: "inf1" })).text()).not.toContain("Your posts");
    // Insights では、訪問がまだなくても訪問元の見出しとコピーが出る
    const ins = await (await t.req("/admin/earnings", { as: "inf1" })).text();
    expect(ins).toContain('id="copy-page-link"');
    expect(ins).toContain("Where visitors came from");
    expect(ins.indexOf("Where visitors came from")).toBeLessThan(ins.indexOf('id="copy-page-link"'));
    // 貼る場所ごとの短い目印。Other は目印なし
    for (const q of ["?from=ig", "?from=tt", "?from=x", ""]) expect(ins).toContain(`data-path="/inf1_handle${q}"`);
  });

  it("タブは Content と Insights だけ。Content が最初の画面で、確認待ちが上に出る", async () => {
    const html = await (await t.req("/admin", { as: "inf1" })).text();
    expect(html).toContain('aria-current="page"');
    expect(html).toMatch(/aria-current="page"[^>]*>Content</);
    expect(html).toMatch(/>Insights</);
    expect(html).not.toMatch(/>Home</);
    expect(html).not.toMatch(/href="\/admin\/website"[^>]*>Website</);
    expect(html.indexOf('id="review"')).toBeLessThan(html.indexOf('id="posts"'));
    expect(html).toContain('href="/admin/review"');
    expect(await (await t.req("/admin/review", { as: "inf1" })).text()).toContain("/admin/posts/p1");
    const insights = await (await t.req("/admin/earnings", { as: "inf1" })).text();
    expect(insights).toContain('class="stats"');
    expect((await t.req("/admin/content?platform=tiktok", { as: "inf1" })).headers.get("location")).toBe("/admin");
    const settings = await (await t.req("/admin/website", { as: "inf1" })).text();
    expect(settings).not.toContain("Your website");
    expect(settings).not.toContain("Add to bio");
  });
});
