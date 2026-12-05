import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { getSession } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";

/** インフルエンサー自身のアフィリエイトID（楽天）を保存する */
export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const form = await req.formData();
  const affiliateId = String(form.get("rakutenAffiliateId") ?? "").trim();
  const db = supabaseAdmin();
  await db.from("affiliate_accounts").delete().eq("provider", "rakuten").eq("influencer_id", s.influencerId);
  if (affiliateId) {
    await db.from("affiliate_accounts").insert({
      provider: "rakuten",
      owner_type: "influencer",
      influencer_id: s.influencerId,
      credentials: { affiliateId },
    });
  }
  return NextResponse.redirect(`${env.appUrl()}/admin`, 303);
}
