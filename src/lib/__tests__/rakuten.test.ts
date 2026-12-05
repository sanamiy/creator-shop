import { describe, expect, it } from "vitest";
import { buildRakutenKeyword } from "../affiliate/rakuten";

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
