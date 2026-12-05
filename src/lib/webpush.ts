/**
 * Web Push（RFC 8030 / 8291 / 8292）を WebCrypto だけで送る。
 * VAPID鍵はD1の app_settings に初回だけ自動生成して保存する（シークレット登録が不要）。
 */
import type { Bindings } from "./env";

const enc = new TextEncoder();

export const b64u = {
  encode(buf: ArrayBuffer | Uint8Array): string {
    const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let s = "";
    for (const x of b) s += String.fromCharCode(x);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  decode(s: string): Uint8Array {
    const t = s.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(t + "===".slice((t.length + 3) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  },
};

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}

export type Vapid = { publicKey: string; privateJwk: JsonWebKey };

/** VAPID鍵を取得（無ければ生成して保存） */
export async function getVapid(env: Bindings): Promise<Vapid> {
  const row = await env.DB.prepare("SELECT value FROM app_settings WHERE key = 'vapid'").first<{ value: string }>();
  if (row) return JSON.parse(row.value);
  const kp = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const vapid: Vapid = {
    publicKey: b64u.encode((await crypto.subtle.exportKey("raw", kp.publicKey)) as ArrayBuffer),
    privateJwk: (await crypto.subtle.exportKey("jwk", kp.privateKey)) as JsonWebKey,
  };
  await env.DB.prepare("INSERT INTO app_settings (key, value) VALUES ('vapid', ?1) ON CONFLICT(key) DO NOTHING")
    .bind(JSON.stringify(vapid))
    .run();
  // 同時に生成された場合に備えて、保存された方を使う
  const saved = await env.DB.prepare("SELECT value FROM app_settings WHERE key = 'vapid'").first<{ value: string }>();
  return saved ? JSON.parse(saved.value) : vapid;
}

async function vapidAuth(vapid: Vapid, endpoint: string, subject: string): Promise<string> {
  const header = b64u.encode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u.encode(
    enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })),
  );
  const key = await crypto.subtle.importKey("jwk", vapid.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64u.encode(sig)}, k=${vapid.publicKey}`;
}

/** RFC 8291 aes128gcm でペイロードを暗号化する */
export async function encryptPayload(
  payload: Uint8Array,
  uaPublic: Uint8Array,
  authSecret: Uint8Array,
  opts: { salt?: Uint8Array; asKeys?: CryptoKeyPair } = {},
): Promise<Uint8Array> {
  const as = opts.asKeys ?? ((await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair);
  const asPublic = new Uint8Array((await crypto.subtle.exportKey("raw", as.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey } as unknown as SubtleCryptoDeriveKeyAlgorithm, as.privateKey, 256));

  const prkKey = await hmac(authSecret, shared);
  const keyInfo = concat(enc.encode("WebPush: info\0"), uaPublic, asPublic, new Uint8Array([1]));
  const ikm = (await hmac(prkKey, keyInfo)).slice(0, 32);

  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);

  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(payload, new Uint8Array([2]))));

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, cipher);
}

export type PushSub = { endpoint: string; p256dh: string; auth: string };
export type PushMessage = { title: string; body: string; url: string; tag?: string };

/** 1件送る。購読が無効になっていれば "gone" を返す */
export async function sendPush(env: Bindings, sub: PushSub, msg: PushMessage): Promise<"ok" | "gone" | "error"> {
  const vapid = await getVapid(env);
  const body = await encryptPayload(enc.encode(JSON.stringify(msg)), b64u.decode(sub.p256dh), b64u.decode(sub.auth));
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidAuth(vapid, sub.endpoint, env.APP_URL),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(3 * 24 * 3600),
      Urgency: "normal",
    },
    body,
  });
  if (res.status === 404 || res.status === 410) return "gone";
  if (!res.ok) {
    console.error("web push failed", res.status, await res.text().catch(() => ""));
    return "error";
  }
  return "ok";
}

/** インフルエンサーの全端末に送り、無効になった購読は消す */
export async function notifyInfluencer(env: Bindings, influencerId: string, msg: PushMessage): Promise<number> {
  const { results } = await env.DB.prepare("SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE influencer_id = ?1")
    .bind(influencerId)
    .all<PushSub & { id: string }>();
  let sent = 0;
  for (const s of results) {
    const r = await sendPush(env, s, msg).catch(() => "error" as const);
    if (r === "ok") sent++;
    if (r === "gone") await env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?1").bind(s.id).run();
  }
  return sent;
}
