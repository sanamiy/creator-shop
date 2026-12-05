import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getSession } from "@/lib/session";
import { syncInfluencer } from "@/lib/sync";

export const maxDuration = 300;

/** 管理画面の「今すぐ同期」 */
export async function POST() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await syncInfluencer(s.influencerId);
  return NextResponse.redirect(`${env.appUrl()}/admin`, 303);
}
