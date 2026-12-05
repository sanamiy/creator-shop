import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron";
import { syncAll } from "@/lib/sync";

export const maxDuration = 300;

/** 15分ごとに全アカウントの新着投稿を取り込む（vercel.json の crons） */
export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ results: await syncAll() });
}
