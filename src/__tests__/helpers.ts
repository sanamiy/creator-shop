/**
 * テスト用の道具: node:sqlite で D1 の最小限の互換レイヤーを作り、本物のマイグレーションを流す。
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Bindings } from "../lib/env";
import { seal } from "../lib/session";

type Row = Record<string, unknown>;

class Stmt {
  constructor(
    private db: DatabaseSync,
    private sql: string,
    private params: unknown[] = [],
  ) {}
  bind(...params: unknown[]) {
    return new Stmt(this.db, this.sql, params);
  }
  // D1 は ?1 形式。node:sqlite も対応しているが、undefined は使えないので null にする
  private args() {
    return this.params.map((p) => (p === undefined ? null : p)) as never[];
  }
  async first<T = Row>(): Promise<T | null> {
    return (this.db.prepare(this.sql).get(...this.args()) as T) ?? null;
  }
  async all<T = Row>() {
    return { results: this.db.prepare(this.sql).all(...this.args()) as T[], success: true, meta: {} };
  }
  async run() {
    const r = this.db.prepare(this.sql).run(...this.args());
    return { success: true, meta: { changes: Number(r.changes) }, results: [] };
  }
}

export function createD1() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const dir = join(__dirname, "../../migrations");
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(join(dir, f), "utf8"));
  const d1 = {
    prepare: (sql: string) => new Stmt(db, sql),
    batch: async (stmts: Stmt[]) => {
      db.exec("BEGIN");
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        db.exec("COMMIT");
        return out;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    exec: async (sql: string) => db.exec(sql),
  };
  return { d1: d1 as unknown as D1Database, raw: db };
}

export function createEnv(overrides: Partial<Bindings> = {}) {
  const { d1, raw } = createD1();
  const env: Bindings = {
    DB: d1,
    APP_URL: "https://example.test",
    INSTAGRAM_API_VERSION: "v24.0",
    RAKUTEN_ITEM_SEARCH_VERSION: "20220601",
    INSTAGRAM_APP_ID: "app",
    INSTAGRAM_CONFIG_ID: "cfg",
    INSTAGRAM_APP_SECRET: "secret",
    ANTHROPIC_API_KEY: "test",
    RAKUTEN_APPLICATION_ID: "rakuten-app",
    RAKUTEN_ACCESS_KEY: "rakuten-key",
    SESSION_SECRET: "test-session-secret",
    ...overrides,
  };
  return { env, raw };
}

/** インフルエンサー1人（Instagram連携済み・楽天ID登録済み）を入れる */
export function seedInfluencer(raw: DatabaseSync, id = "inf1", opts: { affiliateId?: string | null; threshold?: number } = {}) {
  raw.prepare("INSERT INTO influencers (id, handle, display_name, auto_publish_threshold) VALUES (?, ?, ?, ?)").run(id, `${id}_handle`, `Name ${id}`, opts.threshold ?? 0.8);
  raw
    .prepare("INSERT INTO instagram_accounts (influencer_id, ig_user_id, username, access_token, token_expires_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, `ig_${id}`, `${id}_ig`, `token_${id}`, "2099-12-31T00:00:00Z");
  if (opts.affiliateId !== null) {
    raw
      .prepare("INSERT INTO affiliate_accounts (id, provider, owner_type, influencer_id, credentials) VALUES (?, 'rakuten', 'influencer', ?, ?)")
      .run(`aff_${id}`, id, JSON.stringify({ affiliateId: opts.affiliateId ?? `own-${id}` }));
  }
}

export function seedPost(raw: DatabaseSync, id: string, influencerId: string, status = "pending", firstSentence = "新作のクッションファンデ、21番にしました！") {
  raw
    .prepare("INSERT INTO posts (id, influencer_id, ig_media_id, media_type, caption, first_sentence, permalink, posted_at, status) VALUES (?, ?, ?, 'IMAGE', ?, ?, ?, ?, ?)")
    .run(id, influencerId, `m_${id}`, firstSentence, firstSentence, `https://www.instagram.com/p/${id}/`, "2026-12-01T00:00:00Z", status);
}

export async function sessionCookie(env: Bindings, influencerId: string) {
  return `ip_session=${await seal(env.SESSION_SECRET, { influencerId, exp: Date.now() + 3600_000 })}`;
}

/** Workers の waitUntil を集めて、テストで待てるようにする */
export function executionCtx() {
  const pending: Promise<unknown>[] = [];
  return {
    ctx: { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {}, props: {} } as unknown as ExecutionContext,
    settle: () => Promise.allSettled(pending),
  };
}

export const rakutenItem = (n: number, affiliateUrl = `https://hb.afl.rakuten.co.jp/hgc/abc${n}/?pc=item${n}`) => ({
  itemCode: `shop:item${n}`,
  itemName: `商品${n}`,
  itemPrice: 1000 * n,
  itemUrl: `https://item.rakuten.co.jp/shop/item${n}/`,
  affiliateUrl,
  mediumImageUrls: [`https://thumbnail.image.rakuten.co.jp/item${n}.jpg`],
});
