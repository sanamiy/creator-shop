import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { getSession } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";

/**
 * 確認待ちの投稿を処理する。
 * form: productId=<post_products.id> で候補を選んで公開 / action=publish_without_link / action=hide
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const form = await req.formData();
  const db = supabaseAdmin();

  const { data: post } = await db.from("posts").select("id").eq("id", id).eq("influencer_id", s.influencerId).maybeSingle();
  if (!post) return NextResponse.json({ error: "not found" }, { status: 404 });

  const action = String(form.get("action") ?? "select");
  const productId = form.get("productId");
  await db.from("post_products").update({ selected: false }).eq("post_id", id);
  if (action === "select" && typeof productId === "string") {
    await db.from("post_products").update({ selected: true }).eq("post_id", id).eq("id", productId);
  }
  await db
    .from("posts")
    .update({ status: action === "hide" ? "hidden" : "published", error: null, updated_at: new Date().toISOString() })
    .eq("id", id);
  return NextResponse.redirect(`${env.appUrl()}/admin`, 303);
}
