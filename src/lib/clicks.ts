/**
 * 公開ページの商品リンクのクリック数。
 * リンクはAPIが返したURLのまま（リダイレクトを挟まない）。押された瞬間にページから知らせてもらい、日ごとの合計だけを数える。
 * 閲覧者を見分ける情報は保存しない。
 */
import type { Bindings } from "./env";

export type Range = "week" | "month" | "year";
export const RANGES: Range[] = ["week", "month", "year"];

/** 日本時間の日付 YYYY-MM-DD */
export const jstDay = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

/** 押されたリンクを1回数える。公開中の投稿に付いている商品リンクと、表示中の自由なリンクだけ。数えたら true */
export async function recordClick(env: Bindings, productId: string, now = new Date()): Promise<boolean> {
  const db = env.DB;
  // 自由に置いたリンク（"l:" + リンクのID）。投稿には付かないので post_id は空、サービス名は link
  if (productId.startsWith("l:")) {
    const linkId = productId.slice(2);
    const l = await db
      .prepare("SELECT influencer_id, title FROM profile_links WHERE id = ?1 AND hidden = 0")
      .bind(linkId)
      .first<{ influencer_id: string; title: string }>();
    if (!l) return false;
    await db
      .prepare(
        `INSERT INTO link_clicks (influencer_id, day, post_id, product_id, provider, title, clicks) VALUES (?1, ?2, '', ?3, 'link', ?4, 1)
         ON CONFLICT (influencer_id, day, post_id, product_id) DO UPDATE SET clicks = clicks + 1, title = excluded.title`,
      )
      .bind(l.influencer_id, jstDay(now), linkId, l.title)
      .run();
    return true;
  }
  const link = await db
    .prepare(
      `SELECT p.influencer_id, pp.post_id, pp.provider, pp.title FROM post_products pp JOIN posts p ON p.id = pp.post_id
       WHERE pp.id = ?1 AND pp.selected = 1 AND p.status = 'published'`,
    )
    .bind(productId)
    .first<{ influencer_id: string; post_id: string; provider: string; title: string }>();
  if (!link) return false;
  await db
    .prepare(
      `INSERT INTO link_clicks (influencer_id, day, post_id, product_id, provider, title, clicks) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1)
       ON CONFLICT (influencer_id, day, post_id, product_id) DO UPDATE SET clicks = clicks + 1, title = excluded.title`,
    )
    .bind(link.influencer_id, jstDay(now), link.post_id, productId, link.provider, link.title)
    .run();
  return true;
}

export type Bar = { label: string; clicks: number };
export type TopPost = { id: string; first_sentence: string | null; image_url: string | null; clicks: number };
export type TopProduct = { provider: string; title: string; clicks: number };
export type ClickInsights = { range: Range; total: number; everClicked: boolean; bars: Bar[]; topPosts: TopPost[]; topProducts: TopProduct[] };

/** 期間ごとの棒の区切り。週・月は1日ずつ（7本・30本）、年は1か月ずつ（12本） */
function buckets(range: Range, now: Date): { keys: string[]; from: string; labels: string[] } {
  const today = jstDay(now);
  if (range === "year") {
    const [y, m] = today.split("-").map(Number);
    const keys = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(Date.UTC(y, m - 1 - (11 - i), 1));
      return d.toISOString().slice(0, 7);
    });
    return { keys, from: `${keys[0]}-01`, labels: keys.map((k) => `${Number(k.slice(5))}月`) };
  }
  const n = range === "week" ? 7 : 30;
  const base = Date.parse(`${today}T00:00:00Z`);
  const keys = Array.from({ length: n }, (_, i) => new Date(base - (n - 1 - i) * 86400_000).toISOString().slice(0, 10));
  return { keys, from: keys[0], labels: keys.map((k) => `${Number(k.slice(5, 7))}/${Number(k.slice(8))}`) };
}

export async function clickInsights(env: Bindings, influencerId: string, range: Range, now = new Date()): Promise<ClickInsights> {
  const db = env.DB;
  const { keys, from, labels } = buckets(range, now);
  const unit = range === "year" ? "substr(day, 1, 7)" : "day";
  const [series, posts, products, ever] = await Promise.all([
    db
      .prepare(`SELECT ${unit} AS k, SUM(clicks) AS clicks FROM link_clicks WHERE influencer_id = ?1 AND day >= ?2 GROUP BY k`)
      .bind(influencerId, from)
      .all<{ k: string; clicks: number }>(),
    db
      .prepare(
        `SELECT c.post_id AS id, p.first_sentence,
                COALESCE(p.thumbnail_url, (SELECT image_url FROM post_products pp WHERE pp.post_id = c.post_id AND pp.image_url IS NOT NULL ORDER BY pp.selected DESC, pp.rank LIMIT 1)) AS image_url,
                SUM(c.clicks) AS clicks
         FROM link_clicks c JOIN posts p ON p.id = c.post_id
         WHERE c.influencer_id = ?1 AND c.day >= ?2 GROUP BY c.post_id ORDER BY clicks DESC, MAX(c.day) DESC LIMIT 5`,
      )
      .bind(influencerId, from)
      .all<TopPost>(),
    db
      .prepare(
        `SELECT provider, title, SUM(clicks) AS clicks FROM link_clicks WHERE influencer_id = ?1 AND day >= ?2
         GROUP BY provider, title ORDER BY clicks DESC, MAX(day) DESC LIMIT 5`,
      )
      .bind(influencerId, from)
      .all<TopProduct>(),
    db.prepare("SELECT 1 AS x FROM link_clicks WHERE influencer_id = ?1 LIMIT 1").bind(influencerId).first(),
  ]);
  const byKey = new Map(series.results.map((r) => [r.k, Number(r.clicks)]));
  const bars = keys.map((k, i) => ({ label: labels[i], clicks: byKey.get(k) ?? 0 }));
  return {
    range,
    total: bars.reduce((s, b) => s + b.clicks, 0),
    everClicked: !!ever,
    bars,
    topPosts: posts.results.map((p) => ({ ...p, clicks: Number(p.clicks) })),
    topProducts: products.results.map((p) => ({ ...p, clicks: Number(p.clicks) })),
  };
}
