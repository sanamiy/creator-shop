import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron";
import { refreshExpiringTokens } from "@/lib/sync";

/** 毎日1回、期限が近いInstagramの長期トークンを更新する */
export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ refreshed: await refreshExpiringTokens() });
}
