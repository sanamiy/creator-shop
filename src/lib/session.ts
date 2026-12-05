/** 管理画面用の簡易セッション（HMAC署名付きCookie）。Instagram連携でログインする。 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { env } from "./env";

const COOKIE = "ip_session";
const MAX_AGE = 30 * 24 * 3600;

function sign(value: string): string {
  return createHmac("sha256", env.sessionSecret()).update(value).digest("base64url");
}

export function seal(payload: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function unseal<T>(token: string | undefined): T | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString()) as T;
  } catch {
    return null;
  }
}

export async function setSession(influencerId: string) {
  (await cookies()).set(COOKIE, seal({ influencerId, exp: Date.now() + MAX_AGE * 1000 }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: MAX_AGE,
    path: "/",
  });
}

export async function getSession(): Promise<{ influencerId: string } | null> {
  const s = unseal<{ influencerId: string; exp: number }>((await cookies()).get(COOKIE)?.value);
  if (!s || s.exp < Date.now()) return null;
  return { influencerId: s.influencerId };
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}
