import { Layout } from "./layout";

const STATUS: Record<string, string> = {
  pending: "処理待ち",
  needs_review: "確認待ち",
  published: "公開中",
  hidden: "非公開",
  error: "エラー",
};

export function LoginPage({ error }: { error?: string }) {
  return (
    <Layout title="インフルエンサー管理画面">
      <h1 style="font-size:20px">インフルエンサー管理画面</h1>
      {error && <p class="error">{error}</p>}
      <p style="font-size:14px">
        Instagramのクリエイターアカウントまたはビジネスアカウントで連携してください。個人アカウントの場合は、Instagramアプリの
        「設定とアクティビティ → アカウントの種類とツール → プロアカウントに切り替える」から無料で切り替えられます。
      </p>
      <a href="/auth/instagram" class="btn">Instagramと連携する</a>
    </Layout>
  );
}

export type ReviewPost = {
  id: string;
  first_sentence: string | null;
  image_key: string | null;
  error: string | null;
  candidates: { id: string; title: string; price: number | null; image_url: string | null }[];
};

export function AdminPage(props: {
  connected: boolean;
  influencer: { handle: string; display_name: string | null };
  account: { username: string; last_synced_at: string | null; last_sync_error: string | null } | null;
  rakutenAffiliateId: string;
  review: ReviewPost[];
  recent: { id: string; first_sentence: string | null; status: string; posted_at: string; confidence: number | null }[];
}) {
  const { influencer, account } = props;
  const fmt = (iso: string, dateOnly = false) =>
    new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", ...(dateOnly ? { dateStyle: "short" } : {}) });
  return (
    <Layout title="管理画面">
      <div class="row" style="justify-content:space-between">
        <h1 style="font-size:20px;margin:0">{influencer.display_name ?? influencer.handle} さんの管理画面</h1>
        <form action="/logout" method="post">
          <button class="btn btn-sub small">ログアウト</button>
        </form>
      </div>
      {props.connected && <p class="ok">Instagramと連携しました。最新の投稿を取り込んでいます。</p>}

      <section class="card pad" style="font-size:14px">
        <p style="margin-top:0">
          公開ページ：<a href={`/${influencer.handle}`}>/{influencer.handle}</a>
        </p>
        <p>
          Instagram：@{account?.username}（最終同期 {account?.last_synced_at ? fmt(account.last_synced_at) : "未"}）
        </p>
        {account?.last_sync_error && <p class="error">同期エラー：{account.last_sync_error}</p>}
        <form action="/admin/sync" method="post">
          <button class="btn btn-sub">今すぐ同期</button>
        </form>
      </section>

      <section class="card pad">
        <h2 style="font-size:16px;margin-top:0">アフィリエイト設定</h2>
        <form action="/admin/affiliate" method="post" class="row">
          <input type="text" name="rakutenAffiliateId" value={props.rakutenAffiliateId} placeholder="楽天アフィリエイトID" />
          <button class="btn">保存</button>
        </form>
      </section>

      <h2 style="font-size:16px">確認待ち（{props.review.length}件）</h2>
      {props.review.map((post) => (
        <section class="card pad">
          <div class="row" style="align-items:flex-start">
            {post.image_key && <img src={`/img/${post.image_key}`} alt="" style="width:80px;height:80px;object-fit:cover;border-radius:6px" />}
            <div style="flex:1;font-size:14px">
              <p style="margin:0">{post.first_sentence}</p>
              {post.error && <p class="small muted">理由：{post.error}</p>}
            </div>
          </div>
          {post.candidates.map((p) => (
            <form action={`/admin/posts/${post.id}`} method="post" class="row small" style="margin-top:8px">
              <input type="hidden" name="productId" value={p.id} />
              {p.image_url && <img src={p.image_url} alt="" style="width:40px;height:40px;object-fit:cover;border-radius:4px" />}
              <span style="flex:1">
                {p.title}
                {p.price != null && `（¥${p.price.toLocaleString("ja-JP")}）`}
              </span>
              <button class="btn small">これで公開</button>
            </form>
          ))}
          <div class="row" style="margin-top:12px">
            <form action={`/admin/posts/${post.id}`} method="post">
              <input type="hidden" name="action" value="publish_without_link" />
              <button class="btn btn-sub small">リンクなしで公開</button>
            </form>
            <form action={`/admin/posts/${post.id}`} method="post">
              <input type="hidden" name="action" value="hide" />
              <button class="btn btn-sub small">掲載しない</button>
            </form>
          </div>
        </section>
      ))}

      <h2 style="font-size:16px">最近の投稿</h2>
      <table>
        <thead>
          <tr class="muted">
            <th>投稿日</th>
            <th>一言目</th>
            <th>状態</th>
            <th>確信度</th>
          </tr>
        </thead>
        <tbody>
          {props.recent.map((p) => (
            <tr>
              <td>{fmt(p.posted_at, true)}</td>
              <td>{p.first_sentence}</td>
              <td>{STATUS[p.status] ?? p.status}</td>
              <td>{p.confidence != null ? `${Math.round(p.confidence * 100)}%` : "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Layout>
  );
}

export function HomePage() {
  return (
    <Layout title="インフルエンサー・プロフィールページ">
      <div class="center" style="padding-top:20vh">
        <h1 style="font-size:24px">インフルエンサー・プロフィールページ</h1>
        <p class="muted" style="font-size:14px">
          Instagramに投稿するだけで、紹介した商品の購入リンク付きプロフィールページが自動で更新されます。
        </p>
        <a href="/admin" class="btn">はじめる（Instagramと連携）</a>
      </div>
    </Layout>
  );
}
