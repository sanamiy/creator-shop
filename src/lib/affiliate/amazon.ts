/**
 * Amazonアソシエイト（amazon.co.jp）の検索リンク
 * - APIキーは使わない。一言目から読み取った商品名で amazon.co.jp を検索するリンクに、
 *   インフルエンサー本人のトラッキングID（tag、日本は末尾 -22）を付ける
 * - 商品を自動で特定するAPI（Creators API）は、アソシエイトで直近30日に10件以上の売上がないと使えないため、
 *   まずは検索リンクで始める。条件を満たしたら、この provider を商品検索に置き換えられる
 */
import type { Bindings } from "../env";
import type { AffiliateCredentials, AffiliateProvider, ProductCandidate, ProductQuery } from "./types";

/** 日本のトラッキングIDの形（例: yourname-22, yourname0a-22） */
export const AMAZON_TAG_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,60}-22$/;

export function isValidAmazonTag(tag: string): boolean {
  return AMAZON_TAG_PATTERN.test(tag);
}

/** 検索する言葉: ブランド・商品名・色や型番。無ければ検索語の上位3つ */
export function buildAmazonKeyword(q: ProductQuery): string {
  const parts = [q.brand, q.productName, q.variant].filter((p): p is string => !!p && p.trim() !== "");
  const base = parts.length > 0 ? parts : q.keywords.slice(0, 3);
  return base.join(" ").replace(/\s+/g, " ").trim().slice(0, 100);
}

/** amazon.co.jp の検索結果へのリンク。tag を付けるとアソシエイトのリンクになる */
export function amazonSearchUrl(keyword: string, tag?: string): string {
  const u = new URL("https://www.amazon.co.jp/s");
  u.searchParams.set("k", keyword);
  if (tag) u.searchParams.set("tag", tag);
  return u.toString();
}

export function amazonSearchCandidate(keyword: string, tag: string): ProductCandidate {
  return {
    provider: "amazon",
    externalId: null,
    // 検索リンクでは title に検索する言葉を入れる（確認画面で直せる）
    title: keyword,
    price: null,
    imageUrl: null,
    productUrl: amazonSearchUrl(keyword),
    affiliateUrl: amazonSearchUrl(keyword, tag),
  };
}

export const amazonProvider: AffiliateProvider = {
  id: "amazon",
  displayName: "Amazon",
  kind: "search_link",

  isConfigured(_env: Bindings, creds: AffiliateCredentials) {
    return !!creds.trackingId && isValidAmazonTag(creds.trackingId);
  },

  async search(_env: Bindings, query: ProductQuery, creds: AffiliateCredentials): Promise<ProductCandidate[]> {
    const keyword = buildAmazonKeyword(query);
    return keyword ? [amazonSearchCandidate(keyword, creds.trackingId)] : [];
  },
};
