import { env } from "./env";

/** Vercel Cron は Authorization: Bearer <CRON_SECRET> を付けて呼ぶ */
export function isCronRequest(req: Request): boolean {
  return req.headers.get("authorization") === `Bearer ${env.cronSecret()}`;
}
