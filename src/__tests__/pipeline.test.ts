/**
 * 投稿の取り込み → 一言目から商品を特定 → アフィリエイトリンク → 公開/確認待ち の流れ。
 * 外部API（Claude・楽天・Instagram）はモックにして、DBは本物のマイグレーションを使う。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEnv, rakutenItem, seedInfluencer, seedPost } from "./helpers";

vi.mock("../lib/identify", async (orig) => {
  const real = await orig<typeof import("../lib/identify")>();
  return { ...real, extractProduct: vi.fn(), chooseCandidate: vi.fn() };
});
vi.mock("../lib/webpush", async (orig) => {
  const real = await orig<typeof import("../lib/webpush")>();
  return { ...real, notifyInfluencer: vi.fn(async () => 1) };
});

const identify = await import("../lib/identify");
const webpush = await import("../lib/webpush");
const { processPost, syncInfluencer, checkForNewPosts } = await import("../lib/sync");
const { resolveAffiliateAccounts } = await import("../lib/affiliate");

const extractProduct = vi.mocked(identify.extractProduct);
const chooseCandidate = vi.mocked(identify.chooseCandidate);
const notifyInfluencer = vi.mocked(webpush.notifyInfluencer);

const PRODUCT = { hasProduct: true, brand: "ルミエール", productName: "クッションファンデ", variant: "21", category: "コスメ", keywords: [] };

/** fetch をURLで振り分けるモック。呼ばれたURLを記録する */
function mockFetch(routes: { rakuten?: unknown[]; media?: unknown[][]; thumbs?: unknown[] }) {
  const calls: URL[] = [];
  let mediaPage = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const u = new URL(String(input instanceof Request ? input.url : input));
      calls.push(u);
      if (u.hostname === "openapi.rakuten.co.jp") return Response.json({ Items: routes.rakuten ?? [] });
      if (u.pathname.endsWith("/me/assigned_instagram_accounts"))
        return Response.json({ data: [{ id: "ig_inf1", username: "inf1_ig", profile_picture_url: "https://cdn.example/a.jpg" }] });
      // サムネイルの取り直し（captionを取らない呼び出し）
      if (u.pathname.endsWith("/media") && !u.searchParams.get("fields")?.includes("caption"))
        return Response.json({ data: routes.thumbs ?? [] });
      if (u.pathname.endsWith("/media")) return Response.json({ data: routes.media?.[mediaPage++] ?? [] });
      return new Response("not mocked", { status: 500 });
    }),
  );
  return calls;
}

const media = (n: number) => ({
  id: `m${n}`,
  caption: `投稿${n}の一言目です。\n#コスメ`,
  media_type: "IMAGE",
  permalink: `https://www.instagram.com/p/m${n}/`,
  timestamp: `2026-12-0${n}T00:00:00+0000`,
});

beforeEach(() => {
  extractProduct.mockReset();
  chooseCandidate.mockReset();
  notifyInfluencer.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("processPost（商品の特定と公開判定）", () => {
  it("確信度がしきい値以上なら、選ばれた商品を付けて自動公開する。リンクは楽天APIの値をそのまま保存", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw);
    seedPost(raw, "p1", "inf1");
    const calls = mockFetch({ rakuten: [rakutenItem(1), rakutenItem(2)] });
    extractProduct.mockResolvedValue(PRODUCT);
    chooseCandidate.mockResolvedValue({ index: 1, confidence: 0.92, reason: "一致" });

    await processPost(env, "p1");

    expect(raw.prepare("SELECT status, confidence FROM posts WHERE id = 'p1'").get()).toMatchObject({ status: "published", confidence: 0.92 });
    const products = raw.prepare("SELECT title, affiliate_url, selected FROM post_products WHERE post_id = 'p1' ORDER BY rank").all();
    expect(products).toEqual([
      { title: "商品1", affiliate_url: rakutenItem(1).affiliateUrl, selected: 0 },
      { title: "商品2", affiliate_url: rakutenItem(2).affiliateUrl, selected: 1 },
    ]);
    // インフルエンサー自身の楽天IDで検索している
    expect(calls.find((u) => u.hostname === "openapi.rakuten.co.jp")?.searchParams.get("affiliateId")).toBe("own-inf1");
  });

  it("確信度が低ければ確認待ちにして、理由を残す", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw);
    seedPost(raw, "p1", "inf1");
    mockFetch({ rakuten: [rakutenItem(1), rakutenItem(2)] });
    extractProduct.mockResolvedValue(PRODUCT);
    chooseCandidate.mockResolvedValue({ index: 0, confidence: 0.5, reason: "容量が判断できない" });

    await processPost(env, "p1");

    expect(raw.prepare("SELECT status, error FROM posts WHERE id = 'p1'").get()).toEqual({ status: "needs_review", error: "容量が判断できない" });
  });

  it("候補が無ければ確認待ち（勝手にリンクを付けない）", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw);
    seedPost(raw, "p1", "inf1");
    mockFetch({ rakuten: [] });
    extractProduct.mockResolvedValue(PRODUCT);
    chooseCandidate.mockResolvedValue({ index: -1, confidence: 0, reason: "候補なし" });

    await processPost(env, "p1");

    expect(raw.prepare("SELECT status FROM posts WHERE id = 'p1'").get()).toEqual({ status: "needs_review" });
    expect(raw.prepare("SELECT COUNT(*) AS n FROM post_products").get()).toEqual({ n: 0 });
  });

  it("商品の紹介でない投稿は、設定に従ってリンクなしで公開／非表示", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw);
    seedInfluencer(raw, "inf2");
    raw.prepare("UPDATE influencers SET no_product_policy = 'hide' WHERE id = 'inf2'").run();
    seedPost(raw, "p1", "inf1", "pending", "週末は公園でのんびり。");
    seedPost(raw, "p2", "inf2", "pending", "週末は公園でのんびり。");
    extractProduct.mockResolvedValue({ ...PRODUCT, hasProduct: false });

    await processPost(env, "p1");
    await processPost(env, "p2");

    expect(raw.prepare("SELECT id, status FROM posts ORDER BY id").all()).toEqual([
      { id: "p1", status: "published" },
      { id: "p2", status: "hidden" },
    ]);
  });

  it("AIが判定できなかったら確認待ち", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw);
    seedPost(raw, "p1", "inf1");
    extractProduct.mockResolvedValue(null);

    await processPost(env, "p1");

    expect(raw.prepare("SELECT status FROM posts WHERE id = 'p1'").get()).toEqual({ status: "needs_review" });
  });
});

describe("resolveAffiliateAccounts（誰のIDでリンクを作るか）", () => {
  it("インフルエンサー自身のIDが運営のIDより優先される", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw);
    raw.prepare("INSERT INTO affiliate_accounts (id, provider, owner_type, credentials) VALUES ('plat', 'rakuten', 'platform', ?)").run(JSON.stringify({ affiliateId: "platform-id" }));
    const accounts = await resolveAffiliateAccounts(env, "inf1");
    expect(accounts.map((a) => a.creds.affiliateId)).toEqual(["own-inf1"]);
  });

  it("自身のIDが無ければ運営（法人パートナー）のIDを使う", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw, "inf1", { affiliateId: null });
    raw.prepare("INSERT INTO affiliate_accounts (id, provider, owner_type, credentials) VALUES ('plat', 'rakuten', 'platform', ?)").run(JSON.stringify({ affiliateId: "platform-id" }));
    expect((await resolveAffiliateAccounts(env, "inf1")).map((a) => a.creds.affiliateId)).toEqual(["platform-id"]);
  });

  it("どちらも無ければリンクを作らない", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw, "inf1", { affiliateId: null });
    expect(await resolveAffiliateAccounts(env, "inf1")).toEqual([]);
  });
});

describe("syncInfluencer（取り込みと通知）", () => {
  beforeEach(() => {
    extractProduct.mockResolvedValue({ ...PRODUCT, hasProduct: false });
  });

  it("新しい投稿を取り込み、確認の通知を送る。2回目は同じ投稿を重複して取り込まない", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw);
    mockFetch({ media: [[media(2), media(1)], [media(3), media(2), media(1)]] });

    expect(await syncInfluencer(env, "inf1")).toBe(2);
    expect(notifyInfluencer).toHaveBeenCalledTimes(1);
    expect(notifyInfluencer.mock.calls[0][2]).toMatchObject({ title: "新しい投稿が2件あります", url: "/admin/content" });

    // 2回目: m3 だけが新しい
    expect(await syncInfluencer(env, "inf1")).toBe(1);
    expect(raw.prepare("SELECT ig_media_id FROM posts ORDER BY posted_at").all()).toEqual([
      { ig_media_id: "m1" },
      { ig_media_id: "m2" },
      { ig_media_id: "m3" },
    ]);
    expect(notifyInfluencer.mock.calls[1][2]).toMatchObject({ url: expect.stringMatching(/^\/admin\/posts\//) });
  });

  it("新しい投稿が無ければ通知しない", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw);
    mockFetch({ media: [[]] });
    await syncInfluencer(env, "inf1");
    expect(notifyInfluencer).not.toHaveBeenCalled();
  });

  it("投稿はキャプションとリンク、サムネイルのURLだけを保存する（画像は保存しない）", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw);
    mockFetch({ media: [[{ ...media(1), media_url: "https://cdn.example/m1.jpg" }]] });
    await syncInfluencer(env, "inf1");
    expect(raw.prepare("SELECT first_sentence, permalink, thumbnail_url FROM posts").get()).toEqual({
      first_sentence: "投稿1の一言目です。",
      permalink: "https://www.instagram.com/p/m1/",
      thumbnail_url: "https://cdn.example/m1.jpg",
    });
    const cols = raw.prepare("PRAGMA table_info(posts)").all() as { name: string }[];
    expect(cols.map((c) => c.name).filter((n) => /image|media_url|blob|key/.test(n))).toEqual([]);
  });

  it("期限付きのサムネイルURLは同期のたびに取り直す", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw);
    mockFetch({
      media: [[{ ...media(1), media_url: "https://cdn.example/old.jpg" }], []],
      thumbs: [{ id: "m1", media_type: "IMAGE", media_url: "https://cdn.example/new.jpg" }],
    });
    await syncInfluencer(env, "inf1");
    await syncInfluencer(env, "inf1");
    expect(raw.prepare("SELECT thumbnail_url FROM posts").get()).toEqual({ thumbnail_url: "https://cdn.example/new.jpg" });
  });
});

describe("checkForNewPosts（ページを開いたときの新着確認）", () => {
  it("5分以内の2回目は何もしない", async () => {
    const { env, raw } = createEnv();
    seedInfluencer(raw);
    const calls = mockFetch({ media: [[], []] });
    extractProduct.mockResolvedValue({ ...PRODUCT, hasProduct: false });

    expect(await checkForNewPosts(env, "inf1")).toBe(true);
    expect(await checkForNewPosts(env, "inf1")).toBe(false);
    expect(calls.filter((u) => u.pathname.endsWith("/media") && u.searchParams.get("fields")?.includes("caption"))).toHaveLength(1);
  });
});
