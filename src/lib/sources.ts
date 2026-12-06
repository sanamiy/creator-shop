/**
 * 公開ページの訪問元の分類。URLの目印（?from= / utm_source=）を優先し、なければ参照元（Referer）のドメインで決める。
 * アプリ内ブラウザは参照元を送らないことが多いので、何も分からないときは direct（直接・不明）。
 */
export const SOURCES = ["instagram", "tiktok", "x", "youtube", "facebook", "threads", "line", "search", "direct", "other"] as const;
export type Source = (typeof SOURCES)[number];

export const SOURCE_LABEL: Record<Source, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  x: "X",
  youtube: "YouTube",
  facebook: "Facebook",
  threads: "Threads",
  line: "LINE",
  search: "Search",
  direct: "Direct / unknown",
  other: "Other sites",
};

/** 目印の値（?from=ig など）の言い換え */
const MARKER: Record<string, Source> = {
  instagram: "instagram", ig: "instagram", insta: "instagram",
  tiktok: "tiktok", tt: "tiktok",
  x: "x", twitter: "x",
  youtube: "youtube", yt: "youtube",
  facebook: "facebook", fb: "facebook",
  threads: "threads",
  line: "line",
  google: "search", yahoo: "search", bing: "search", search: "search",
};

/** 参照元のドメイン（末尾一致） */
const DOMAINS: [string, Source][] = [
  ["instagram.com", "instagram"],
  ["tiktok.com", "tiktok"],
  ["x.com", "x"], ["twitter.com", "x"], ["t.co", "x"],
  ["youtube.com", "youtube"], ["youtu.be", "youtube"],
  ["facebook.com", "facebook"], ["fb.com", "facebook"], ["fb.me", "facebook"],
  ["threads.net", "threads"], ["threads.com", "threads"],
  ["line.me", "line"], ["line-apps.com", "line"],
  ["bing.com", "search"], ["search.yahoo.co.jp", "search"], ["search.yahoo.com", "search"], ["duckduckgo.com", "search"], ["ecosia.org", "search"],
];

export function classifySource(input: { marker?: string | null; referrer?: string | null; selfHost?: string }): Source {
  const m = input.marker?.trim().toLowerCase();
  if (m) return MARKER[m] ?? "other";
  let host = "";
  try {
    host = input.referrer ? new URL(input.referrer).hostname.toLowerCase() : "";
  } catch {
    host = "";
  }
  if (!host || host === input.selfHost) return "direct";
  if (/(^|\.)google\.[a-z.]+$/.test(host)) return "search";
  for (const [d, s] of DOMAINS) if (host === d || host.endsWith(`.${d}`)) return s;
  return "other";
}

/** 明らかなボット・リンクのプレビュー取得 */
export const isBot = (ua: string | null | undefined) =>
  !ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|meta-externalagent|headless|lighthouse|curl|wget|python|okhttp|go-http/i.test(ua);
