/**
 * 楽天市場 商品検索API（2026年の新API: openapi.rakuten.co.jp）
 * - applicationId（UUID形式）はクエリ、accessKey（pk_〜）はHTTPヘッダで送る
 * - affiliateId を付けると各商品の affiliateUrl が返る
 * - 版番号は環境変数 RAKUTEN_ITEM_SEARCH_VERSION で切り替え可能
 */
import { env } from "../env";
import type { AffiliateCredentials, AffiliateProvider, ProductCandidate, ProductQuery } from "./types";

type RakutenItem = {
  itemName: string;
  itemCode: string;
  itemPrice: number;
  itemUrl: string;
  affiliateUrl?: string;
  mediumImageUrls?: (string | { imageUrl: string })[];
};

export function buildRakutenKeyword(q: ProductQuery): string {
  const parts = [q.brand, q.productName, q.variant].filter((p): p is string => !!p && p.trim() !== "");
  const base = parts.length > 0 ? parts : q.keywords.slice(0, 3);
  // 楽天のkeywordは各語2文字以上・全体128文字以内
  return base
    .join(" ")
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .join(" ")
    .slice(0, 128);
}

function imageOf(item: RakutenItem): string | null {
  const first = item.mediumImageUrls?.[0];
  if (!first) return null;
  return typeof first === "string" ? first : first.imageUrl;
}

export const rakutenProvider: AffiliateProvider = {
  id: "rakuten",
  displayName: "楽天市場",

  isConfigured(creds: AffiliateCredentials) {
    return !!creds.affiliateId && !!env.rakutenApplicationId() && !!env.rakutenAccessKey();
  },

  async search(query: ProductQuery, creds: AffiliateCredentials, limit: number): Promise<ProductCandidate[]> {
    const keyword = buildRakutenKeyword(query);
    if (!keyword) return [];
    const u = new URL(
      `https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/${env.rakutenSearchVersion()}`,
    );
    u.searchParams.set("applicationId", env.rakutenApplicationId()!);
    u.searchParams.set("affiliateId", creds.affiliateId);
    u.searchParams.set("keyword", keyword);
    u.searchParams.set("hits", String(Math.min(Math.max(limit, 1), 30)));
    u.searchParams.set("sort", "standard");
    u.searchParams.set("availability", "1");
    u.searchParams.set("format", "json");
    u.searchParams.set("formatVersion", "2");
    const res = await fetch(u, { headers: { accessKey: env.rakutenAccessKey()! }, cache: "no-store" });
    if (res.status === 404) return [];
    if (!res.ok) throw new Error(`楽天APIエラー ${res.status}: ${await res.text()}`);
    const body = (await res.json()) as { Items?: (RakutenItem | { Item: RakutenItem })[] };
    return (body.Items ?? []).map((raw) => {
      const item = "Item" in raw ? raw.Item : raw;
      return {
        provider: "rakuten",
        externalId: item.itemCode,
        title: item.itemName,
        price: item.itemPrice ?? null,
        imageUrl: imageOf(item),
        productUrl: item.itemUrl,
        // 規約上リンクの加工・短縮はしない。APIが返したURLをそのまま使う
        affiliateUrl: item.affiliateUrl ?? item.itemUrl,
      };
    });
  },
};
