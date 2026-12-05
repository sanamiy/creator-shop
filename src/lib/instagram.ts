/**
 * Instagram API with Instagram Login のラッパー。
 * 対象はプロアカウント（ビジネス/クリエイター）のみ。Facebookページは不要。
 * https://developers.facebook.com/documentation/instagram-platform/overview
 */
import { env } from "./env";

const GRAPH = "https://graph.instagram.com";
export const INSTAGRAM_SCOPES = ["instagram_business_basic"];

export type IgMedia = {
  id: string;
  caption?: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  media_url?: string;
  thumbnail_url?: string;
  permalink: string;
  timestamp: string;
  children?: { data: { media_type: string; media_url?: string; thumbnail_url?: string }[] };
};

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
  const res = await fetch(url, { ...init, cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (body as { error?: { message?: string } })?.error?.message ?? res.statusText;
    throw new InstagramError(`Instagram API error: ${msg}`, res.status, body);
  }
  return body as T;
}

export function authorizeUrl(state: string): string {
  const u = new URL("https://www.instagram.com/oauth/authorize");
  u.searchParams.set("client_id", env.instagramAppId());
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", INSTAGRAM_SCOPES.join(","));
  u.searchParams.set("state", state);
  return u.toString();
}

export function redirectUri(): string {
  return `${env.appUrl()}/api/auth/instagram/callback`;
}

/** 認可コード → 短期トークン（1時間）→ 長期トークン（60日） */
export async function exchangeCode(code: string): Promise<{ accessToken: string; expiresAt: Date }> {
  const form = new URLSearchParams({
    client_id: env.instagramAppId(),
    client_secret: env.instagramAppSecret(),
    grant_type: "authorization_code",
    redirect_uri: redirectUri(),
    code,
  });
  const short = await call<{ access_token: string }>("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    body: form,
  });
  const u = new URL(`${GRAPH}/access_token`);
  u.searchParams.set("grant_type", "ig_exchange_token");
  u.searchParams.set("client_secret", env.instagramAppSecret());
  u.searchParams.set("access_token", short.access_token);
  const long = await call<{ access_token: string; expires_in: number }>(u.toString());
  return { accessToken: long.access_token, expiresAt: new Date(Date.now() + long.expires_in * 1000) };
}

/** 長期トークンを更新（発行から24時間以上経過かつ期限内のトークンのみ可） */
export async function refreshToken(accessToken: string): Promise<{ accessToken: string; expiresAt: Date }> {
  const u = new URL(`${GRAPH}/refresh_access_token`);
  u.searchParams.set("grant_type", "ig_refresh_token");
  u.searchParams.set("access_token", accessToken);
  const r = await call<{ access_token: string; expires_in: number }>(u.toString());
  return { accessToken: r.access_token, expiresAt: new Date(Date.now() + r.expires_in * 1000) };
}

export async function getProfile(accessToken: string): Promise<IgProfile> {
  const u = new URL(`${GRAPH}/${env.instagramApiVersion()}/me`);
  u.searchParams.set("fields", "user_id,username,account_type,profile_picture_url,name");
  u.searchParams.set("access_token", accessToken);
  return call<IgProfile>(u.toString());
}

/** 新しい順に投稿を取得。取り込み済み（knownIds）の投稿に当たったところで止める。 */
export async function listRecentMedia(
  accessToken: string,
  opts: { knownIds?: Set<string>; maxPages?: number } = {},
): Promise<IgMedia[]> {
  const out: IgMedia[] = [];
  const u = new URL(`${GRAPH}/${env.instagramApiVersion()}/me/media`);
  u.searchParams.set(
    "fields",
    "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}",
  );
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

/** 一覧表示用の画像URL（動画はサムネイル、カルーセルは1枚目） */
export function coverImageUrl(m: IgMedia): string | undefined {
  if (m.media_type === "VIDEO") return m.thumbnail_url;
  if (m.media_type === "CAROUSEL_ALBUM") {
    const first = m.children?.data?.[0];
    return first?.media_type === "VIDEO" ? first.thumbnail_url : first?.media_url ?? m.media_url;
  }
  return m.media_url;
}
