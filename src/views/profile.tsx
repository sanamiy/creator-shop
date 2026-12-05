import { Layout } from "./layout";

export type ProfileProduct = { id: string; provider: string; title: string; price: number | null; image_url: string | null; affiliate_url: string };
export type ProfilePost = { id: string; first_sentence: string | null; permalink: string | null; image_key: string | null; products: ProfileProduct[] };
export type ProfileInfluencer = { handle: string; display_name: string | null; bio: string | null; avatar_url: string | null };

const PROVIDER_LABEL: Record<string, string> = { rakuten: "楽天市場で見る", amazon: "Amazonで見る" };

export function ProfilePage({ influencer, posts }: { influencer: ProfileInfluencer; posts: ProfilePost[] }) {
  const name = influencer.display_name ?? influencer.handle;
  return (
    <Layout title={`${name} の紹介アイテム｜クリエーターショップ`} description={influencer.bio ?? undefined}>
      <header class="center">
        {influencer.avatar_url && <img src={influencer.avatar_url} alt="" class="avatar" />}
        <h1 style="font-size:20px;margin:8px 0 0">{name}</h1>
        <p class="muted small" style="margin:0">@{influencer.handle}</p>
        {influencer.bio && <p style="white-space:pre-line;font-size:14px">{influencer.bio}</p>}
      </header>

      <p class="notice" style="margin:24px 0">
        PR：このページはアフィリエイト広告を利用しています。リンク先で購入されると、紹介者に報酬が支払われることがあります。
      </p>

      {posts.length === 0 && <p class="center muted small">まだ投稿がありません</p>}
      {posts.map((post) => (
        <article class="card">
          {post.image_key && (
            <a href={post.permalink ?? undefined} target="_blank" rel="noopener noreferrer">
              <img src={`/img/${post.image_key}`} alt={post.first_sentence ?? ""} class="cover" loading="lazy" />
            </a>
          )}
          <div class="pad">
            {post.first_sentence && <p style="margin:0;font-size:14px">{post.first_sentence}</p>}
            {post.products.map((p) => (
              <a href={p.affiliate_url} target="_blank" rel="sponsored nofollow noopener" class="product">
                {p.image_url && <img src={p.image_url} alt="" loading="lazy" />}
                <span class="t">
                  {p.title}
                  {p.price != null && <strong style="display:block;font-size:14px">¥{p.price.toLocaleString("ja-JP")}</strong>}
                </span>
                <span class="btn small">{PROVIDER_LABEL[p.provider] ?? "商品を見る"}</span>
              </a>
            ))}
          </div>
        </article>
      ))}
    </Layout>
  );
}
