/** はじめかたガイド（guide/ を別の Worker で配信）。アンカーは guide/public/index.html の見出しの id と合わせる */
export const GUIDE_URL = "https://creator-shop-guide.sanami-53a.workers.dev/";

export type GuideAnchor = "instagram" | "instagram-pro" | "connect" | "amazon" | "amazon-id" | "amazon-site" | "rakuten" | "rakuten-id" | "bio";

export const guideUrl = (anchor: GuideAnchor) => `${GUIDE_URL}#${anchor}`;
