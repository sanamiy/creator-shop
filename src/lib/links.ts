/**
 * 公開ページの「自由に置くリンク」と、並べ替え・上に固定。
 * リンクは本人が入れたURLへそのまま飛ぶ普通のリンク（こちらのリダイレクトは挟まない）。
 */
import { newId, type Bindings } from "./env";

export type ProfileLink = { id: string; title: string; url: string; hidden: number };

export const LINK_TITLE_MAX = 80;
export const MAX_LINKS = 50;

/**
 * 入力されたURLを確かめて整える。http と https だけ。
 * 「youtube.com/@name」のように頭が無いときは https:// を付ける。使えないときは null。
 */
export function normalizeUrl(input: string): string | null {
  const s = input.trim();
  if (!s || s.length > 2000 || /\s/.test(s)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s.replace(/^\/+/, "")}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  // ドメインらしい形（点を含む・localhost でない）だけ
  if (!u.hostname.includes(".") || u.hostname.endsWith(".")) return null;
  return u.href;
}

/** 管理画面に出す短い行き先（www. を除いたドメイン） */
export const shortHost = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** ids の中で id を1つ上（-1）か下（+1）に動かした並びを返す。端なら変えない */
export function moved(ids: string[], id: string, dir: -1 | 1): string[] {
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const out = [...ids];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export async function listLinks(env: Bindings, influencerId: string, opts: { visibleOnly?: boolean } = {}) {
  const { results } = await env.DB.prepare(
    `SELECT id, title, url, hidden FROM profile_links WHERE influencer_id = ?1 ${opts.visibleOnly ? "AND hidden = 0" : ""} ORDER BY position, created_at`,
  )
    .bind(influencerId)
    .all<ProfileLink>();
  return results;
}

export function getLink(env: Bindings, influencerId: string, id: string) {
  return env.DB.prepare("SELECT id, title, url, hidden FROM profile_links WHERE id = ?1 AND influencer_id = ?2").bind(id, influencerId).first<ProfileLink>();
}

/** 新しいリンクはいちばん上に足す（足したものがすぐ目に入る） */
export async function addLink(env: Bindings, influencerId: string, title: string, url: string) {
  const id = newId();
  const db = env.DB;
  await db.batch([
    db.prepare("UPDATE profile_links SET position = position + 1 WHERE influencer_id = ?1").bind(influencerId),
    db.prepare("INSERT INTO profile_links (id, influencer_id, title, url, position) VALUES (?1, ?2, ?3, ?4, 0)").bind(id, influencerId, title, url),
  ]);
  return id;
}

/** リンクを1つ上か下へ。全体の並びを書き直す（数十件までなので単純に） */
export async function moveLink(env: Bindings, influencerId: string, id: string, dir: -1 | 1) {
  const ids = (await listLinks(env, influencerId)).map((l) => l.id);
  const next = moved(ids, id, dir);
  if (next === ids) return;
  const db = env.DB;
  await db.batch(next.map((lid, i) => db.prepare("UPDATE profile_links SET position = ?1 WHERE id = ?2 AND influencer_id = ?3").bind(i, lid, influencerId)));
}

// ---------- 投稿の固定 ----------

/** 固定した投稿（上から順に）。非公開にしたものも、ここでは並びを保つために含める */
export async function pinnedPostIds(env: Bindings, influencerId: string) {
  const { results } = await env.DB.prepare("SELECT id FROM posts WHERE influencer_id = ?1 AND pin_order IS NOT NULL ORDER BY pin_order, posted_at DESC")
    .bind(influencerId)
    .all<{ id: string }>();
  return results.map((r) => r.id);
}

async function writePinOrder(env: Bindings, influencerId: string, ids: string[]) {
  const db = env.DB;
  await db.batch(ids.map((pid, i) => db.prepare("UPDATE posts SET pin_order = ?1 WHERE id = ?2 AND influencer_id = ?3").bind(i, pid, influencerId)));
}

/** 上に固定する。固定した投稿の中でいちばん上に入れる */
export async function pinPost(env: Bindings, influencerId: string, postId: string) {
  const ids = (await pinnedPostIds(env, influencerId)).filter((id) => id !== postId);
  await writePinOrder(env, influencerId, [postId, ...ids]);
}

export async function unpinPost(env: Bindings, influencerId: string, postId: string) {
  await env.DB.prepare("UPDATE posts SET pin_order = NULL WHERE id = ?1 AND influencer_id = ?2").bind(postId, influencerId).run();
}

/** 固定した投稿を1つ上か下へ。ページに出ているもの同士で入れ替え、隠したものは後ろに回す */
export async function movePinnedPost(env: Bindings, influencerId: string, postId: string, dir: -1 | 1) {
  const { results } = await env.DB.prepare(
    "SELECT id, status FROM posts WHERE influencer_id = ?1 AND pin_order IS NOT NULL ORDER BY pin_order, posted_at DESC",
  )
    .bind(influencerId)
    .all<{ id: string; status: string }>();
  const live = results.filter((r) => r.status === "published").map((r) => r.id);
  const next = moved(live, postId, dir);
  if (next === live) return;
  await writePinOrder(env, influencerId, [...next, ...results.filter((r) => r.status !== "published").map((r) => r.id)]);
}
