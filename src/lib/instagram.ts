/**
 * Instagram API（統合ログイン / Unified Login）のラッパー。
 * 2026年以降に作成したMetaアプリは「Instagramログイン」が使えず、
 * ビジネス向けFacebookログインの設定（config_id）で認可する。
 * 発行されるのはシステムユーザーアクセストークンで、期限なし。
 * 対象はプロアカウント（ビジネス/クリエイター）のみ。Facebookページは不要。
 */
import type { Bindings } from "./env";

const GRAPH = "https://graph.facebook.com";
/** システムユーザートークンは期限なし。DBの列を埋めるための遠い日付 */
const NEVER = new Date("2099-12-31T00:00:00Z");

export type IgMedia = {
  id: string;
  caption?: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  permalink: string;
  timestamp: string;
  /** 画像のURL（期限付き）。動画では動画ファイルのURL */
  media_url?: string;
  /** 動画のサムネイルURL（期限付き） */
  thumbnail_url?: string;
};

/** 一覧に出すサムネイルのURL。動画はサムネイル、それ以外は画像そのもの */
export const thumbnailOf = (m: Pick<IgMedia, "media_type" | "media_url" | "thumbnail_url">) =>
  (m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url ?? m.thumbnail_url) ?? null;

export type IgProfile = {
  user_id: string;
  username: string;
  account_type?: string;
  profile_picture_url?: string;
  name?: string;
};

export class InstagramError extends Error {
  constructor(message: string, readonly status: number, readonly body: unknown) {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (body as { error?: { message?: string } })?.error?.message ?? res.statusText;
    throw new InstagramError(`Instagram API error: ${msg}`, res.status, body);
  }
  return body as T;
}

export const redirectUri = (env: Bindings) => `${env.APP_URL}/auth/instagram/callback`;
const graph = (env: Bindings, path: string) => new URL(`${GRAPH}/${env.INSTAGRAM_API_VERSION}/${path}`);

export function authorizeUrl(env: Bindings, state: string): string {
  const u = new URL(`https://www.facebook.com/${env.INSTAGRAM_API_VERSION}/dialog/oauth`);
  u.searchParams.set("client_id", env.INSTAGRAM_APP_ID);
  u.searchParams.set("config_id", env.INSTAGRAM_CONFIG_ID);
  u.searchParams.set("redirect_uri", redirectUri(env));
  u.searchParams.set("response_type", "code");
  u.searchParams.set("override_default_response_type", "true");
  u.searchParams.set("state", state);
  return u.toString();
}

/** 認可コード → システムユーザーアクセストークン（期限なし） */
export async function exchangeCode(env: Bindings, code: string): Promise<{ accessToken: string; expiresAt: Date }> {
  const u = graph(env, "oauth/access_token");
  u.searchParams.set("client_id", env.INSTAGRAM_APP_ID);
  u.searchParams.set("client_secret", env.INSTAGRAM_APP_SECRET);
  u.searchParams.set("redirect_uri", redirectUri(env));
  u.searchParams.set("code", code);
  const r = await call<{ access_token: string; expires_in?: number }>(u.toString());
  const expiresAt = r.expires_in ? new Date(Date.now() + r.expires_in * 1000) : NEVER;
  return { accessToken: r.access_token, expiresAt };
}

/** 統合ログインのトークンは期限がないので更新しない（期限付きで発行された場合に備えて形だけ残す） */
export async function refreshToken(accessToken: string): Promise<{ accessToken: string; expiresAt: Date }> {
  return { accessToken, expiresAt: NEVER };
}

/** 認可されたInstagramアカウント（1件目）のプロフィール */
export async function getProfile(env: Bindings, accessToken: string): Promise<IgProfile> {
  const u = graph(env, "me/assigned_instagram_accounts");
  u.searchParams.set("fields", "id,username,name,profile_picture_url");
  u.searchParams.set("access_token", accessToken);
  const r = await call<{ data: { id: string; username: string; name?: string; profile_picture_url?: string }[] }>(u.toString());
  const a = r.data?.[0];
  if (!a) throw new InstagramError("Instagramアカウントが選択されていません", 400, r);
  return { user_id: a.id, username: a.username, name: a.name, profile_picture_url: a.profile_picture_url };
}

/**
 * ログインしたFacebookユーザーのアプリスコープID。Metaのデータ削除／認証解除コールバックで届くIDと突き合わせる。
 * 取れなくても連携は続ける（null を返す）。
 */
export async function getFacebookUserId(env: Bindings, accessToken: string): Promise<string | null> {
  try {
    const u = graph(env, "me");
    u.searchParams.set("fields", "id");
    u.searchParams.set("access_token", accessToken);
    const r = await call<{ id?: string }>(u.toString());
    return r.id ?? null;
  } catch {
    return null;
  }
}

/** アプリに与えた許可を取り消す（連携解除）。失敗したら例外 */
export async function revokeAccess(env: Bindings, accessToken: string): Promise<void> {
  const u = graph(env, "me/permissions");
  u.searchParams.set("access_token", accessToken);
  await call(u.toString(), { method: "DELETE" });
}

/** 新しい順に投稿を取得。取り込み済み（knownIds）の投稿に当たったところで止める。 */
export async function listRecentMedia(
  env: Bindings,
  accessToken: string,
  igUserId: string,
  opts: { knownIds?: Set<string>; maxPages?: number } = {},
): Promise<IgMedia[]> {
  const out: IgMedia[] = [];
  const u = graph(env, `${igUserId}/media`);
  u.searchParams.set("fields", "id,caption,media_type,permalink,timestamp,media_url,thumbnail_url");
  u.searchParams.set("limit", "25");
  u.searchParams.set("access_token", accessToken);
  let next: string | undefined = u.toString();
  for (let page = 0; next && page < (opts.maxPages ?? 4); page++) {
    const r: { data: IgMedia[]; paging?: { next?: string } } = await call(next);
    for (const m of r.data) {
      if (opts.knownIds?.has(m.id)) return out;
      out.push(m);
    }
    next = r.paging?.next;
  }
  return out;
}

/** 直近の投稿のサムネイルURLだけを取り直す（URLは期限付きのため） */
export async function listRecentThumbnails(env: Bindings, accessToken: string, igUserId: string, limit = 50) {
  const u = graph(env, `${igUserId}/media`);
  u.searchParams.set("fields", "id,media_type,media_url,thumbnail_url");
  u.searchParams.set("limit", String(limit));
  u.searchParams.set("access_token", accessToken);
  const r: { data: Pick<IgMedia, "id" | "media_type" | "media_url" | "thumbnail_url">[] } = await call(u.toString());
  return r.data.map((m) => ({ id: m.id, thumbnail: thumbnailOf(m) }));
}
