import { describe, expect, it, vi } from "vitest";
import { buildRakutenKeyword, rakutenProvider } from "../affiliate/rakuten";
import type { ProductQuery } from "../affiliate/types";
import type { Bindings } from "../env";

describe("buildRakutenKeyword", () => {
  it("ブランド・商品名・バリエーションを並べる", () => {
    expect(
      buildRakutenKeyword({ brand: "ブランドA", productName: "クッションファンデ", variant: "21", category: null, keywords: [] }),
    ).toBe("ブランドA クッションファンデ 21");
  });
  it("1文字の語は落とす（楽天APIの制約）", () => {
    expect(buildRakutenKeyword({ brand: "A", productName: "リップ", variant: null, category: null, keywords: [] })).toBe("リップ");
  });
  it("ブランドも商品名も無ければキーワードを使う", () => {
    expect(
      buildRakutenKeyword({ brand: null, productName: null, variant: null, category: null, keywords: ["白スニーカー", "厚底", "軽量", "春"] }),
    ).toBe("白スニーカー 厚底 軽量");
  });
});

describe("rakutenProvider.search", () => {
  it("許可サイトとの照合のため、APP_URL を Referer と Origin に付けて呼ぶ", async () => {
    const fetchMock = vi.fn(async (_u: URL, _init?: RequestInit) => Response.json({ Items: [] }));
    vi.stubGlobal("fetch", fetchMock);
    const env = { APP_URL: "https://shop.example/", RAKUTEN_ITEM_SEARCH_VERSION: "20220601", RAKUTEN_APPLICATION_ID: "app", RAKUTEN_ACCESS_KEY: "pk_x" } as unknown as Bindings;
    await rakutenProvider.search(env, { brand: "ルミエール", productName: "ファンデ", keywords: [] } as unknown as ProductQuery, { affiliateId: "aff" }, 5);
    const headers = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers).toMatchObject({ accessKey: "pk_x", Referer: "https://shop.example/", Origin: "https://shop.example" });
    vi.unstubAllGlobals();
  });
});
