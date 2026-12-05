/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadProfile, PROVIDER_LABEL } from "@/lib/profile";

// 毎回最新のデータで描画する（管理画面・公開ページとも静的生成しない）
export const instant = false;

type Props = { params: Promise<{ handle: string }> };

function normalize(raw: string) {
  return decodeURIComponent(raw).replace(/^@/, "");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadProfile(normalize((await params).handle));
  if (!data) return {};
  const name = data.influencer.display_name ?? data.influencer.handle;
  return { title: `${name} の紹介アイテム`, description: data.influencer.bio ?? undefined };
}

export default async function ProfilePage({ params }: Props) {
  const data = await loadProfile(normalize((await params).handle));
  if (!data) notFound();
  const { influencer, posts } = data;

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <header className="flex flex-col items-center gap-3 text-center">
        {influencer.avatar_url && (
          <img src={influencer.avatar_url} alt="" className="h-20 w-20 rounded-full object-cover" />
        )}
        <h1 className="text-xl font-semibold">{influencer.display_name ?? influencer.handle}</h1>
        <p className="text-sm text-gray-500">@{influencer.handle}</p>
        {influencer.bio && <p className="whitespace-pre-line text-sm">{influencer.bio}</p>}
      </header>

      <p className="mt-6 rounded bg-gray-100 px-3 py-2 text-xs text-gray-600">
        PR：このページはアフィリエイト広告を利用しています。リンク先で購入されると、紹介者に報酬が支払われることがあります。
      </p>

      <ul className="mt-6 grid grid-cols-1 gap-6">
        {posts.length === 0 && <li className="text-center text-sm text-gray-500">まだ投稿がありません</li>}
        {posts.map((post) => (
          <li key={post.id} className="overflow-hidden rounded-xl border border-gray-200">
            {post.imageUrl && (
              <a href={post.permalink ?? undefined} target="_blank" rel="noopener noreferrer">
                <img src={post.imageUrl} alt={post.firstSentence ?? ""} className="aspect-square w-full object-cover" />
              </a>
            )}
            <div className="space-y-3 p-4">
              {post.firstSentence && <p className="text-sm">{post.firstSentence}</p>}
              {post.products.map((p) => (
                <a
                  key={p.id}
                  href={p.affiliateUrl}
                  target="_blank"
                  rel="sponsored nofollow noopener"
                  className="flex items-center gap-3 rounded-lg border border-gray-200 p-2 hover:bg-gray-50"
                >
                  {p.imageUrl && <img src={p.imageUrl} alt="" className="h-14 w-14 rounded object-cover" />}
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-xs">{p.title}</span>
                    {p.price != null && <span className="text-sm font-semibold">¥{p.price.toLocaleString()}</span>}
                  </span>
                  <span className="shrink-0 rounded bg-black px-3 py-1.5 text-xs text-white">
                    {PROVIDER_LABEL[p.provider] ?? "商品を見る"}
                  </span>
                </a>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
