/* eslint-disable @next/next/no-img-element */
import { publicImageUrl } from "@/lib/profile";
import { getSession } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";

// 毎回最新のデータで描画する（管理画面・公開ページとも静的生成しない）
export const instant = false;

type Props = { searchParams: Promise<{ error?: string; connected?: string }> };

export default async function AdminPage({ searchParams }: Props) {
  const { error, connected } = await searchParams;
  const session = await getSession();

  if (!session) {
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-12">
        <h1 className="text-xl font-semibold">インフルエンサー管理画面</h1>
        {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <p className="text-sm">
          Instagramのクリエイターアカウントまたはビジネスアカウントで連携してください。個人アカウントの場合は、Instagramアプリの
          「設定とアクティビティ → アカウントの種類とツール → プロアカウントに切り替える」から無料で切り替えられます。
        </p>
        {/* OAuthのリダイレクトなので<a>で遷移する */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/api/auth/instagram" className="inline-block rounded bg-black px-4 py-2 text-sm text-white">
          Instagramと連携する
        </a>
      </main>
    );
  }

  const db = supabaseAdmin();
  const [{ data: influencer }, { data: account }, { data: aff }, { data: review }, { data: recent }] = await Promise.all([
    db.from("influencers").select("handle, display_name").eq("id", session.influencerId).single(),
    db.from("instagram_accounts").select("username, last_synced_at, last_sync_error, token_expires_at").eq("influencer_id", session.influencerId).single(),
    db.from("affiliate_accounts").select("credentials").eq("influencer_id", session.influencerId).eq("provider", "rakuten").maybeSingle(),
    db
      .from("posts")
      .select("id, first_sentence, image_path, error, post_products(id, provider, title, price, image_url, rank)")
      .eq("influencer_id", session.influencerId)
      .eq("status", "needs_review")
      .order("posted_at", { ascending: false }),
    db
      .from("posts")
      .select("id, first_sentence, status, posted_at, confidence")
      .eq("influencer_id", session.influencerId)
      .order("posted_at", { ascending: false })
      .limit(20),
  ]);

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-8">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{influencer?.display_name} さんの管理画面</h1>
        <form action="/api/logout" method="post">
          <button className="text-sm text-gray-500 underline">ログアウト</button>
        </form>
      </header>
      {connected && <p className="rounded bg-green-50 p-3 text-sm text-green-800">Instagramと連携しました。最新の投稿を取り込んでいます。</p>}

      <section className="space-y-2 rounded border p-4 text-sm">
        <p>
          公開ページ：<a className="underline" href={`/${influencer?.handle}`}>/{influencer?.handle}</a>
        </p>
        <p>Instagram：@{account?.username}（最終同期 {account?.last_synced_at ? new Date(account.last_synced_at).toLocaleString("ja-JP") : "未"}）</p>
        {account?.last_sync_error && <p className="text-red-700">同期エラー：{account.last_sync_error}</p>}
        <form action="/api/sync-now" method="post">
          <button className="rounded border px-3 py-1">今すぐ同期</button>
        </form>
      </section>

      <section className="space-y-2 rounded border p-4 text-sm">
        <h2 className="font-semibold">アフィリエイト設定</h2>
        <form action="/api/settings/affiliate" method="post" className="flex gap-2">
          <input
            name="rakutenAffiliateId"
            defaultValue={(aff?.credentials as { affiliateId?: string } | undefined)?.affiliateId ?? ""}
            placeholder="楽天アフィリエイトID"
            className="flex-1 rounded border px-2 py-1"
          />
          <button className="rounded bg-black px-3 py-1 text-white">保存</button>
        </form>
      </section>

      <section className="space-y-4">
        <h2 className="font-semibold">確認待ち（{review?.length ?? 0}件）</h2>
        {review?.map((post) => (
          <div key={post.id} className="space-y-3 rounded border p-4">
            <div className="flex gap-3">
              {post.image_path && <img src={publicImageUrl(post.image_path)!} alt="" className="h-20 w-20 rounded object-cover" />}
              <div className="text-sm">
                <p>{post.first_sentence}</p>
                {post.error && <p className="mt-1 text-xs text-gray-500">理由：{post.error}</p>}
              </div>
            </div>
            <div className="space-y-2">
              {[...(post.post_products ?? [])]
                .sort((a, b) => a.rank - b.rank)
                .map((p) => (
                  <form key={p.id} action={`/api/posts/${post.id}/select`} method="post" className="flex items-center gap-2 text-xs">
                    <input type="hidden" name="productId" value={p.id} />
                    {p.image_url && <img src={p.image_url} alt="" className="h-10 w-10 rounded object-cover" />}
                    <span className="flex-1">{p.title}{p.price != null && `（¥${p.price.toLocaleString()}）`}</span>
                    <button className="rounded bg-black px-2 py-1 text-white">これで公開</button>
                  </form>
                ))}
            </div>
            <div className="flex gap-2 text-xs">
              <form action={`/api/posts/${post.id}/select`} method="post">
                <input type="hidden" name="action" value="publish_without_link" />
                <button className="rounded border px-2 py-1">リンクなしで公開</button>
              </form>
              <form action={`/api/posts/${post.id}/select`} method="post">
                <input type="hidden" name="action" value="hide" />
                <button className="rounded border px-2 py-1">掲載しない</button>
              </form>
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">最近の投稿</h2>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-gray-500">
              <th className="py-1">投稿日</th>
              <th>一言目</th>
              <th>状態</th>
              <th>確信度</th>
            </tr>
          </thead>
          <tbody>
            {recent?.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="py-1">{new Date(p.posted_at).toLocaleDateString("ja-JP")}</td>
                <td>{p.first_sentence}</td>
                <td>{STATUS[p.status] ?? p.status}</td>
                <td>{p.confidence != null ? Math.round(p.confidence * 100) + "%" : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}

const STATUS: Record<string, string> = {
  pending: "処理待ち",
  needs_review: "確認待ち",
  published: "公開中",
  hidden: "非公開",
  error: "エラー",
};
