/** 一言目からAIが読み取った商品情報 */
export type ProductQuery = {
  brand: string | null;
  productName: string | null;
  variant: string | null; // 色・型番・容量など
  category: string | null;
  keywords: string[]; // 検索に使う語（優先順）
};

export type ProductCandidate = {
  provider: string;
  externalId: string | null;
  title: string;
  price: number | null;
  imageUrl: string | null;
  productUrl: string;
  affiliateUrl: string;
};

import type { Bindings } from "../env";

/** アフィリエイトの認証情報。誰のIDでリンクを作るかはこの値で決まる。 */
export type AffiliateCredentials = Record<string, string>;

/**
 * アフィリエイトのサービスごとの実装。
 * 新しいサービスを足すときはこれを実装して registry に登録する。
 */
export interface AffiliateProvider {
  readonly id: string;
  readonly displayName: string;
  /**
   * product: 個別の商品を検索して候補を返す（楽天）。候補からAIが1つ選ぶ
   * search_link: 商品名での検索結果へのリンクを1本返す（Amazon。APIキー不要）。AIの照合は通さない
   */
  readonly kind?: "product" | "search_link";
  /** この認証情報で使えるか（必要なIDが揃っているか） */
  isConfigured(env: Bindings, creds: AffiliateCredentials): boolean;
  /** 商品を検索し、アフィリエイトリンク付きの候補を返す */
  search(env: Bindings, query: ProductQuery, creds: AffiliateCredentials, limit: number): Promise<ProductCandidate[]>;
}
