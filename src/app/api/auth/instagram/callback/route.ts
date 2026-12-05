import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { exchangeCode, getProfile } from "@/lib/instagram";
import { setSession } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { syncInfluencer } from "@/lib/sync";

const PRO_TYPES = new Set(["BUSINESS", "MEDIA_CREATOR"]);
// 公開URL /{handle} が既存のページと衝突しないようにする
const RESERVED = new Set(["admin", "api", "_next", "favicon.ico"]);
const toHandle = (username: string) => {
  const h = username.toLowerCase();
  return RESERVED.has(h) ? `${h}-ig` : h;
};

export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const jar = await cookies();
  const expected = jar.get("ig_oauth_state")?.value;
  jar.delete("ig_oauth_state");
  const fail = (reason: string) => NextResponse.redirect(`${env.appUrl()}/admin?error=${encodeURIComponent(reason)}`);

  if (url.searchParams.get("error")) return fail("Instagramでの連携がキャンセルされました");
  const code = url.searchParams.get("code");
  if (!code || !expected || url.searchParams.get("state") !== expected) return fail("連携の確認に失敗しました。もう一度お試しください");

  const token = await exchangeCode(code.replace(/#_$/, ""));
  const profile = await getProfile(token.accessToken);
  if (profile.account_type && !PRO_TYPES.has(profile.account_type)) {
    return fail("個人アカウントは連携できません。Instagramでクリエイターアカウントに切り替えてから、もう一度連携してください");
  }

  const db = supabaseAdmin();
  const { data: existing } = await db
    .from("instagram_accounts")
    .select("influencer_id")
    .eq("ig_user_id", profile.user_id)
    .maybeSingle();

  let influencerId = existing?.influencer_id as string | undefined;
  if (!influencerId) {
    const { data, error } = await db
      .from("influencers")
      .insert({ handle: toHandle(profile.username), display_name: profile.name ?? profile.username, avatar_url: profile.profile_picture_url })
      .select("id")
      .single();
    if (error) throw error;
    influencerId = data.id as string;
  }

  const { error } = await db.from("instagram_accounts").upsert({
    influencer_id: influencerId,
    ig_user_id: profile.user_id,
    username: profile.username,
    account_type: profile.account_type ?? null,
    access_token: token.accessToken,
    token_expires_at: token.expiresAt.toISOString(),
  });
  if (error) throw error;

  await setSession(influencerId);
  // 初回の取り込みは裏で走らせる（失敗しても次のCronで再試行される）
  syncInfluencer(influencerId).catch(() => {});
  return NextResponse.redirect(`${env.appUrl()}/admin?connected=1`);
}
