import { supabaseAdmin } from "./supabase";
import { env } from "./env";

export type ProfilePost = {
  id: string;
  firstSentence: string | null;
  permalink: string | null;
  imageUrl: string | null;
  postedAt: string;
  products: { id: string; provider: string; title: string; price: number | null; imageUrl: string | null; affiliateUrl: string }[];
};

export function publicImageUrl(path: string | null): string | null {
  return path ? `${env.supabaseUrl()}/storage/v1/object/public/post-images/${path}` : null;
}

export async function loadProfile(handle: string) {
  const db = supabaseAdmin();
  const { data: influencer } = await db
    .from("influencers")
    .select("id, handle, display_name, bio, avatar_url")
    .eq("handle", handle.toLowerCase())
    .maybeSingle();
  if (!influencer) return null;

  const { data: posts } = await db
    .from("posts")
    .select("id, first_sentence, permalink, image_path, posted_at, post_products(id, provider, title, price, image_url, affiliate_url, selected)")
    .eq("influencer_id", influencer.id)
    .eq("status", "published")
    .order("posted_at", { ascending: false })
    .limit(60);

  return {
    influencer,
    posts: (posts ?? []).map<ProfilePost>((p) => ({
      id: p.id,
      firstSentence: p.first_sentence,
      permalink: p.permalink,
      imageUrl: publicImageUrl(p.image_path),
      postedAt: p.posted_at,
      products: (p.post_products ?? [])
        .filter((x) => x.selected)
        .map((x) => ({ id: x.id, provider: x.provider, title: x.title, price: x.price, imageUrl: x.image_url, affiliateUrl: x.affiliate_url })),
    })),
  };
}

export const PROVIDER_LABEL: Record<string, string> = { rakuten: "楽天市場で見る", amazon: "Amazonで見る" };
