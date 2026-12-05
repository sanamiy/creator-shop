/** 管理画面用の簡易セッション（HMAC-SHA256署名付きCookie）。Instagram連携でログインする。 */
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Bindings } from "./env";

const COOKIE = "ip_session";
const MAX_AGE = 30 * 24 * 3600;
const enc = new TextEncoder();

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const fromB64url = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));

async function key(secret: string) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function seal(secret: string, payload: Record<string, unknown>): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(body));
  return `${body}.${b64url(sig)}`;
}

export async function unseal<T>(secret: string, token: string | undefined): Promise<T | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const sigBytes = Uint8Array.from(fromB64url(sig), (c) => c.charCodeAt(0));
    const ok = await crypto.subtle.verify("HMAC", await key(secret), sigBytes, enc.encode(body));
    if (!ok) return null;
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(fromB64url(body), (c) => c.charCodeAt(0)))) as T;
  } catch {
    return null;
  }
}

type Ctx = Context<{ Bindings: Bindings }>;

export async function setSession(c: Ctx, influencerId: string) {
  setCookie(c, COOKIE, await seal(c.env.SESSION_SECRET, { influencerId, exp: Date.now() + MAX_AGE * 1000 }), {
    httpOnly: true,
    secure: c.env.APP_URL.startsWith("https://"),
    sameSite: "Lax",
    maxAge: MAX_AGE,
    path: "/",
  });
}

export async function getSession(c: Ctx): Promise<{ influencerId: string } | null> {
  const s = await unseal<{ influencerId: string; exp: number }>(c.env.SESSION_SECRET, getCookie(c, COOKIE));
  if (!s || s.exp < Date.now()) return null;
  return { influencerId: s.influencerId };
}

export function clearSession(c: Ctx) {
  deleteCookie(c, COOKIE, { path: "/" });
}
