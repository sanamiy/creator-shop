import type { Child } from "hono/jsx";
import { guideUrl } from "./guide";
import { IconChevronLeft, IconChevronRight, IconExternal, IconGear, IconPencil, IconTag } from "./icons";
import { Layout } from "./layout";
import { RANGES, type ClickInsights, type Range } from "../lib/clicks";
import { SOURCE_LABEL } from "../lib/sources";
import { LegalLinks } from "./legal";
import { IconPin, LinksSection, MoveButtons, type LinkEditing } from "./links";
import type { ProfileLink } from "../lib/links";

/** タブは「Content（公開ページに載る投稿）」「Insights（数字）」「Connections（Instagram・Amazon・楽天）」の3つ。設定（website）はタブにせず、鉛筆とメニューの Settings から開く */
export type Tab = "content" | "earnings" | "connections" | "website" | "profile";
const TABS: { id: Tab; label: string; href: string }[] = [
  { id: "content", label: "Content", href: "/admin" },
  { id: "earnings", label: "Insights", href: "/admin/earnings" },
  { id: "connections", label: "Connections", href: "/admin/connections" },
];

export type Me = { handle: string; display_name: string | null; avatar_url: string | null };

/**
 * 管理画面共通のヘッダー。上は公開ページと同じつくり（中央にアイコンと名前）にして「自分のサイト」を編集している感覚にする。
 * 左上は公開ページの「PR」の位置に「Admin」、右上に「View my page」（公開ページを新しいタブで開く）、歯車（Settings: 通知・言語・データ削除・ログアウト）、鉛筆（プロフィール編集）。
 * アイコンと名前は表示だけ。その下にタブ。貼る場所ごとのリンクのコピーは訪問元と並べて Insights に置く。
 */
export function Shell(props: { tab: Tab; me: Me; title: string; flash?: string; children: Child; pad?: string }) {
  const name = props.me.display_name || props.me.handle;
  return (
    <Layout title={`${props.title} · Creator Shoten`}>
      <div class="frame">
        <header class="stack" style="padding:0 20px;border-bottom:1px solid var(--line)">
          <div class="row" style="height:52px;justify-content:space-between;margin:0 -8px">
            <span class="admin-tag" title="管理画面 / Admin">Admin</span>
            <div class="row" style="gap:0">
              {/* 見に来る人が開く公開ページ。矢印で「別のタブで開く」と分かるようにする */}
              <a class="chip view-page" href={`/${props.me.handle}`} target="_blank" rel="noopener">
                View my page
                <IconExternal />
              </a>
              <a class="icon-btn" href={`/admin/website?from=${props.tab}`} aria-label="Settings" title="Settings">
                <IconGear />
              </a>
              <a class="icon-btn" href={`/admin/profile?from=${props.tab}`} aria-label="Edit profile" title="Edit profile">
                <IconPencil />
              </a>
            </div>
          </div>
          <div class="stack" style="align-items:center;gap:8px;text-align:center;padding-bottom:4px">
            {props.me.avatar_url ? (
              <img src={props.me.avatar_url} alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover;display:block" />
            ) : (
              <span style="width:64px;height:64px;border-radius:50%;background:var(--ph);display:block" />
            )}
            <div style="font-size:20px;font-weight:700;line-height:1.15;letter-spacing:-0.02em">{name}</div>
          </div>
          <nav aria-label="Main" class="row" style="gap:18px;overflow-x:auto">
            {TABS.map((t) => (
              <a
                href={t.href}
                aria-current={t.id === props.tab ? "page" : undefined}
                style={`padding:12px 0;font-size:14px;text-decoration:none;white-space:nowrap;border-bottom:2px solid ${t.id === props.tab ? "var(--ink)" : "transparent"};font-weight:${t.id === props.tab ? 600 : 500};color:${t.id === props.tab ? "var(--ink)" : "var(--sub)"}`}
              >
                {t.label}
              </a>
            ))}
          </nav>
        </header>
        <main class="stack" style={`padding:${props.pad ?? "24px 20px 32px"};gap:28px`}>
          {props.children}
        </main>
        {props.flash && (
          <div class="toast" role="status">
            {props.flash}
          </div>
        )}
      </div>
    </Layout>
  );
}

/** タブから開いた編集画面の戻り先。from が分からないときは Content */
export const BACK: Record<string, string> = { content: "/admin", earnings: "/admin/earnings", connections: "/admin/connections" };
export const backHref = (from?: string) => (from && Object.hasOwn(BACK, from) ? BACK[from] : "/admin");

/** 鉛筆やメニューから開く画面（プロフィール編集・設定・データ削除）。タブは出さず、左上の戻るボタンと見出しだけ */
export function EditShell(props: { title: string; back: string; flash?: string; children: Child }) {
  return (
    <Layout title={`${props.title} · Creator Shoten`}>
      <div class="frame">
        <header class="row" style="height:56px;padding:0 12px 0 4px;border-bottom:1px solid var(--line);justify-content:space-between">
          <a href={props.back} aria-label="Back" class="row" style="width:44px;height:44px;justify-content:center;color:var(--ink)">
            <IconChevronLeft />
          </a>
          <h1 class="t15" style="font-weight:600">{props.title}</h1>
          <span style="width:44px" aria-hidden="true" />
        </header>
        <main class="stack" style="padding:20px 20px 32px;gap:28px">
          {props.children}
        </main>
        {props.flash && (
          <div class="toast" role="status">
            {props.flash}
          </div>
        )}
      </div>
    </Layout>
  );
}

/** 貼る場所の選択肢。目印は短く（公開ページは目印を数えたあとアドレスバーから消す）。Other は目印なしの今までのリンク */
const COPY_PLACES = [
  { label: "Instagram", q: "?from=ig" },
  { label: "TikTok", q: "?from=tt" },
  { label: "X", q: "?from=x" },
  { label: "Other", q: "" },
];

/** Insights の「Copy link for」: 貼る場所を押すと、その場所用の自分のページのURLをコピーしてトーストを出す */
const COPY_LINK_JS = `document.getElementById('copy-page-link')?.addEventListener('click',function(e){var b=e.target.closest('button[data-path]');if(!b)return;var url=new URL(b.dataset.path,location.origin).href;
function toast(m){var o=document.querySelector('.toast');if(o)o.remove();var t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.textContent=m;(document.querySelector('.frame')||document.body).appendChild(t)}
navigator.clipboard.writeText(url).then(function(){toast(b.dataset.done)},function(){toast("Couldn't copy the link")})});`;

/** 訪問元の下に置くリンクのコピー。場所ごとの目印付きリンクを貼ってもらうと、訪問元がその場所として数えられる */
function CopyLinks(props: { handle: string }) {
  return (
    <div class="stack" id="copy-page-link" style="gap:10px;padding-top:14px">
      <div class="stack" style="gap:2px">
        <div class="t14" style="font-weight:600">Copy link for</div>
        <p class="t13 sub">Paste the matching link in each bio, so visits show up here by place.</p>
      </div>
      <div class="copy-grid">
        {COPY_PLACES.map((p) => (
          <button type="button" class="chip copy-chip" data-path={`/${props.handle}${p.q}`} data-done={p.q ? `${p.label} link copied` : "Link copied"}>
            {p.label}
          </button>
        ))}
      </div>
      <script dangerouslySetInnerHTML={{ __html: COPY_LINK_JS }} />
    </div>
  );
}

const yen = (n: number | null) => (n == null ? "" : `¥${n.toLocaleString("ja-JP")}`);

function ago(iso: string | null): string {
  if (!iso) return "not synced yet";
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (min < 1) return "synced just now";
  if (min < 60) return `synced ${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `synced ${h} h ago` : `synced ${Math.round(h / 24)} d ago`;
}

function Thumb(props: { src?: string | null; w?: number; h?: number }) {
  const style = `width:${props.w ?? 56}px;height:${props.h ?? 68}px`;
  return props.src ? (
    <img class="thumb" src={props.src} alt="" style={style} loading="lazy" referrerpolicy="no-referrer" />
  ) : (
    <div class="thumb" style={style}>
      <IconTag />
    </div>
  );
}

export type ReviewItem = { id: string; first_sentence: string | null; candidates: number; image_url: string | null };

// ---------- 3. Content ----------

/** Content に並べる投稿（公開ページと同じ順: 固定したものが上、そのあとは新しい順） */
export type ContentPost = {
  id: string;
  first_sentence: string | null;
  status: string;
  image_url: string | null;
  pin_order: number | null;
  /** 付けている商品リンクの数 */
  products: number;
};
const OFF_PAGE_LABEL: Record<string, string> = { hidden: "Hidden", error: "Error", pending: "Processing", needs_review: "To review" };
/** 最初に見せる投稿の数。残りは「Show all」で開く */
const POSTS_SHOWN = 8;

const productsLabel = (n: number) => (n === 0 ? "No product link" : n === 1 ? "1 product" : `${n} products`);

function TopTag() {
  return (
    <span style="display:inline-block;font-size:10px;font-weight:700;letter-spacing:.04em;line-height:1;padding:3px 5px;border-radius:4px;background:var(--ink);color:var(--on-ink);margin-right:6px;vertical-align:2px">
      TOP
    </span>
  );
}

/** Posts の1行。固定した投稿には TOP と並べ替えの矢印 */
function PostRow(props: { p: ContentPost; sub: string; move?: { first: boolean; last: boolean } }) {
  const p = props.p;
  return (
    <div class="row" style="gap:12px;padding:10px 0;border-bottom:1px solid var(--line)">
      <a href={`/admin/posts/${p.id}`} class="row" style="flex:1;min-width:0;gap:12px;text-decoration:none;color:var(--ink)">
        <Thumb src={p.image_url} w={44} h={44} />
        <div class="stack" style="min-width:0;gap:2px">
          <div style="font-size:14px;font-weight:600;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">
            {p.pin_order != null && props.move && <TopTag />}
            {p.first_sentence || "(no caption)"}
          </div>
          <div class="t12 sub">{props.sub}</div>
        </div>
      </a>
      {props.move && <MoveButtons action={`/admin/posts/${p.id}/move`} first={props.move.first} last={props.move.last} label={p.first_sentence || "post"} />}
    </div>
  );
}

/**
 * ログインして最初に開く画面。公開ページに載るもの（プロフィールより下）を、ページと同じ順に並べる。
 * 写真・名前・自己紹介・リンクのボタンは鉛筆（Edit profile）で編集する。
 */
export function ContentPage(props: {
  me: Me;
  flash?: string;
  /** 確認待ちの投稿の数（上のお知らせに出す） */
  reviewCount: number;
  lastSyncedAt: string | null;
  syncError: string | null;
  /** 取り込み直後や確認待ちがあるとき。通知がまだオフなら、オンにするかを一度だけ尋ねる */
  askPush?: boolean;
  /** ページに出ている投稿（ページと同じ順） */
  posts: ContentPost[];
  /** ページに出ていない投稿（隠した・エラー・処理中） */
  offPage: ContentPost[];
}) {
  const pinned = props.posts.filter((p) => p.pin_order != null);
  const row = (p: ContentPost) => {
    const i = pinned.indexOf(p);
    const move = i >= 0 && pinned.length > 1 ? { first: i === 0, last: i === pinned.length - 1 } : i >= 0 ? { first: true, last: true } : undefined;
    return <PostRow p={p} sub={productsLabel(p.products)} move={move} />;
  };
  // 固定したものは並べ替えるので、いつも全部見せる
  const shown = Math.max(POSTS_SHOWN, pinned.length);
  const n = props.reviewCount;
  return (
    <Shell tab="content" me={props.me} title="Content" flash={props.flash} pad="20px 20px 32px">
      <div class="stack" style="gap:28px">
        {props.syncError && <p class="notice err">Sync error: {props.syncError}</p>}
        {n > 0 && (
          <a
            href="/admin/review"
            id="review"
            class="row"
            style="gap:12px;padding:14px 16px;border-radius:14px;background:var(--ink);color:var(--on-ink);text-decoration:none"
          >
            <span class="stack" style="flex:1;min-width:0;gap:2px">
              <span style="font-size:15px;font-weight:600">{n === 1 ? "1 new post from Instagram" : `${n} new posts from Instagram`}</span>
              <span style="font-size:13px;opacity:.75">Check the products, then add to your page</span>
            </span>
            <IconChevronRight />
          </a>
        )}

        <div class="stack" id="posts">
          <div class="between" style="align-items:center;margin-bottom:4px">
            <h2 class="h2">Posts</h2>
            <span class="t13 sub">{props.posts.length} on your page</span>
          </div>
          {props.posts.length === 0 && (
            <p class="t14 sub" style="padding:10px 0;line-height:1.5">
              Nothing on your page yet. New Instagram posts show up here after you check them.
            </p>
          )}
          {props.posts.slice(0, shown).map(row)}
          {props.posts.length > shown && (
            <details>
              <summary class="t14" style="padding:12px 0;cursor:pointer;font-weight:600">Show all {props.posts.length}</summary>
              {props.posts.slice(shown).map(row)}
            </details>
          )}
          {props.offPage.length > 0 && (
            <details id="off-page">
              <summary class="t14 sub" style="padding:12px 0;cursor:pointer">Not on your page ({props.offPage.length})</summary>
              {props.offPage.map((p) => (
                <PostRow p={p} sub={OFF_PAGE_LABEL[p.status] ?? p.status} />
              ))}
            </details>
          )}
          <form action="/admin/sync" method="post" class="row" style="margin:12px 0 0;gap:12px;justify-content:space-between">
            <span class="t12 sub" style="line-height:1.5">
              New posts are checked when you open this page ({ago(props.lastSyncedAt).replace("synced", "last check")}).
            </span>
            <button class="btn sm" style="flex-shrink:0">Check now</button>
          </form>
        </div>
      </div>
      {props.askPush && <PushPrompt />}
    </Shell>
  );
}

/** 確認待ちの投稿の一覧（Content のお知らせから開く）。1件ずつ商品を確かめてページに出す */
export function ReviewListPage(props: { review: ReviewItem[]; lastSyncedAt: string | null }) {
  return (
    <Layout title="New posts · Creator Shoten">
      <div class="frame">
        <header class="row" style="height:60px;padding:0 12px 0 4px;border-bottom:1px solid var(--line);gap:4px">
          <a href="/admin" aria-label="Back" class="row" style="width:44px;height:44px;justify-content:center">
            <IconChevronLeft />
          </a>
          <div style="font-size:16px;font-weight:600">New posts</div>
        </header>
        <main class="stack" style="padding:8px 20px 32px;gap:4px">
          {props.review.length === 0 && (
            <p class="t14 sub" style="padding:14px 0">
              Nothing to check. New posts are checked when you open Content ({ago(props.lastSyncedAt).replace("synced", "last check")}).
            </p>
          )}
          {props.review.map((r) => (
            <a class="list-row" href={`/admin/posts/${r.id}`}>
              <Thumb src={r.image_url} />
              <div class="stack" style="gap:4px;min-width:0">
                <div class="title">{r.first_sentence || "(no caption)"}</div>
                <div class="t13 sub">{r.candidates > 0 ? `${r.candidates} products to confirm` : "No product found"}</div>
              </div>
            </a>
          ))}
          <form action="/admin/sync" method="post" style="margin:16px 0 0">
            <button class="btn sm">Import posts</button>
          </form>
        </main>
      </div>
    </Layout>
  );
}

// ---------- 投稿の確認 ----------

export type ReviewCandidate = { id: string; title: string; price: number | null; image_url: string | null; selected: number; provider: string };

export function PostReviewPage(props: {
  post: { id: string; first_sentence: string | null; caption: string | null; permalink: string | null; status: string; confidence: number | null; error: string | null; posted_at: string };
  candidates: ReviewCandidate[];
  amazonEnabled?: boolean;
  pinned?: boolean;
}) {
  const p = props.post;
  const selected = props.candidates.filter((c) => c.selected).length;
  const products = props.candidates.filter((c) => c.provider !== "amazon");
  const amazon = props.candidates.find((c) => c.provider === "amazon");
  const statusLabel = { published: "Live", needs_review: "To review", hidden: "Hidden", error: "Error", pending: "Processing" }[p.status] ?? p.status;
  return (
    <Layout title="Review post · Creator Shoten">
      <div class="frame">
        <header class="row" style="height:60px;padding:0 12px 0 4px;border-bottom:1px solid var(--line);justify-content:space-between">
          <a href="/admin" aria-label="Back" class="row" style="width:44px;height:44px;justify-content:center">
            <IconChevronLeft />
          </a>
          <div class="t13 sub">{statusLabel}</div>
          <form action={`/admin/posts/${p.id}`} method="post" style="margin:0">
            <input type="hidden" name="action" value="publish" />
            <button class="btn primary sm" style="min-height:40px">Publish</button>
          </form>
        </header>
        <main class="stack" style="padding:20px 20px 32px;gap:24px">
          <div class="stack" style="gap:10px">
            <div class="eyebrow sm">
              Instagram · {new Date(p.posted_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Asia/Tokyo" })}
              {p.confidence != null && ` · ${Math.round(p.confidence * 100)}% match`}
            </div>
            <h1 style="font-size:24px;font-weight:700;letter-spacing:-0.02em;line-height:1.2">{p.first_sentence || "(no caption)"}</h1>
            {p.caption && p.caption !== p.first_sentence && (
              <p class="t15" style="line-height:1.55;color:var(--body);white-space:pre-line;max-height:9em;overflow:hidden">{p.caption}</p>
            )}
            {p.permalink && (
              <a class="t13" href={p.permalink} target="_blank" rel="noopener noreferrer">
                Open on Instagram
              </a>
            )}
            {p.error && <p class="notice">{p.error}</p>}
          </div>
          <div class="stack">
            <div class="between" style="margin-bottom:8px">
              <h2 class="h2">Products</h2>
              <div class="t13 sub">{selected > 0 ? `${selected} added` : `${props.candidates.length} found`}</div>
            </div>
            {props.candidates.length === 0 && <p class="t14 sub hair" style="padding:12px 0">No matching product was found for the first line.</p>}
            {products.map((c) => (
              <form action={`/admin/posts/${p.id}`} method="post" class="row hair" style="gap:12px;padding:12px 0;margin:0">
                <input type="hidden" name="productId" value={c.id} />
                <Thumb src={c.image_url} w={48} h={48} />
                <div class="stack" style="flex:1;min-width:0;gap:2px">
                  <div class="t14" style="font-weight:500;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">{c.title}</div>
                  <div class="t12 sub">
                    {yen(c.price)}
                    {c.provider === "rakuten" ? " · Rakuten" : ""}
                  </div>
                </div>
                {c.selected ? (
                  <span class="row" style="min-width:80px;min-height:36px;justify-content:center;border-radius:999px;background:var(--panel);color:var(--sub);font-size:13px;font-weight:600">Added</span>
                ) : (
                  <button class="btn sm" style="min-width:80px">Confirm</button>
                )}
              </form>
            ))}
            {props.amazonEnabled && <AmazonSearchLink postId={p.id} link={amazon} />}
          </div>
          <div class="row" style="gap:8px;flex-wrap:wrap">
            <form action={`/admin/posts/${p.id}`} method="post" style="margin:0">
              <input type="hidden" name="action" value="publish_without_link" />
              <button class="btn sm">Publish without link</button>
            </form>
            <form action={`/admin/posts/${p.id}`} method="post" style="margin:0">
              <input type="hidden" name="action" value="hide" />
              <button class="btn sm">Hide</button>
            </form>
            {/* 上に固定: 新しい投稿が増えても、ページのいちばん上（リンクの下）に出し続ける */}
            <form action={`/admin/posts/${p.id}`} method="post" style="margin:0">
              <input type="hidden" name="action" value={props.pinned ? "unpin" : "pin"} />
              <button class="btn sm" style="gap:6px">
                <IconPin size={14} />
                {props.pinned ? "Unpin" : "Pin to top"}
              </button>
            </form>
          </div>
        </main>
      </div>
    </Layout>
  );
}

/** Amazonの検索リンク: 検索する言葉を確認・修正し、付け外しする */
function AmazonSearchLink(props: { postId: string; link?: ReviewCandidate }) {
  const l = props.link;
  return (
    <div class="stack hair" style="gap:8px;padding:12px 0">
      <div class="between">
        <div class="t14" style="font-weight:500">Amazon search link</div>
        {l &&
          (l.selected ? (
            <form action={`/admin/posts/${props.postId}`} method="post" style="margin:0">
              <input type="hidden" name="action" value="remove" />
              <input type="hidden" name="productId" value={l.id} />
              <button class="btn sm" style="min-width:80px">Remove</button>
            </form>
          ) : (
            <form action={`/admin/posts/${props.postId}`} method="post" style="margin:0">
              <input type="hidden" name="productId" value={l.id} />
              <button class="btn sm" style="min-width:80px">Add</button>
            </form>
          ))}
      </div>
      <form action={`/admin/posts/${props.postId}`} method="post" class="row" style="gap:8px;margin:0">
        <input type="hidden" name="action" value="amazon_keyword" />
        <input class="input" name="keyword" type="text" value={l?.title ?? ""} placeholder="Brand, product name, shade" aria-label="Amazon search words" style="flex:1" />
        <button class="btn sm">Update</button>
      </form>
      <p class="t12 sub" style="line-height:1.5">The link opens Amazon search results for these words, with your tracking ID.</p>
    </div>
  );
}

// ---------- 6. Insights ----------

const RANGE_LABEL: Record<Range, { chip: string; title: string }> = {
  week: { chip: "7 days", title: "Last 7 days" },
  month: { chip: "30 days", title: "Last 30 days" },
  year: { chip: "12 months", title: "Last 12 months" },
};
const clicksText = (n: number) => `${n.toLocaleString()} ${n === 1 ? "click" : "clicks"}`;

/** Insights の各まとまりの見出し。左に見出し、右にその数字が何か（期間・Views・Clicks）。下に線を引き、その下の行と同じ線でそろえる */
function InsightsHead(props: { title: string; note: string }) {
  return (
    <div class="ins-head">
      <h2 class="h2">{props.title}</h2>
      <span class="t12 sub">{props.note}</span>
    </div>
  );
}

/** Insights の一覧の1行。訪問元・投稿・リンクで高さ・文字・右端の数字の位置をそろえる */
function InsightsRow(props: { href?: string; lead?: Child; title: Child; sub?: Child; n: number }) {
  const body = (
    <>
      {props.lead}
      <div class="stack" style="gap:4px;flex:1;min-width:0">
        <div class="ins-title">{props.title}</div>
        {props.sub}
      </div>
      <div class="ins-num">{props.n.toLocaleString()}</div>
    </>
  );
  return props.href ? (
    <a class="ins-row" href={props.href}>
      {body}
    </a>
  ) : (
    <div class="ins-row">{body}</div>
  );
}

/** Insights: 数字を見るページ。投稿・公開中・商品リンクの数と、期間の切り替え、クリック数（合計・推移）、閲覧数とクリック率、訪問元、よく押された投稿とリンク */
export function EarningsPage(props: { me: Me; counts: { posts: number; live: number; picks: number }; clicks: ClickInsights }) {
  const k = props.clicks;
  const max = Math.max(0, ...k.bars.map((b) => b.clicks));
  return (
    <Shell tab="earnings" me={props.me} title="Insights">
      <div class="stats">
        <div>
          <div class="v">{props.counts.posts.toLocaleString()}</div>
          <div class="l">Posts</div>
        </div>
        <div>
          <div class="v">{props.counts.live.toLocaleString()}</div>
          <div class="l">Live</div>
        </div>
        <div>
          <div class="v">{props.counts.picks.toLocaleString()}</div>
          <div class="l">Products</div>
        </div>
      </div>
      {/* ここから下はすべて選んだ期間の数字 */}
      <div class="ins-range" role="tablist" aria-label="Period">
        {RANGES.map((r) => (
          <a class={`chip${k.range === r ? " on" : ""}`} href={`/admin/earnings?range=${r}`} role="tab" aria-selected={k.range === r}>
            {RANGE_LABEL[r].chip}
          </a>
        ))}
      </div>
      <section class="stack" style="gap:16px" id="clicks">
        <InsightsHead title="Clicks" note={RANGE_LABEL[k.range].title} />
        <div class="stack" style="gap:4px">
          <h1 class="big">{k.total.toLocaleString()}</h1>
          {k.views > 0 && (
            <div class="t13 sub">
              {k.views.toLocaleString()} {k.views === 1 ? "view" : "views"}
              {k.total <= k.views && ` · ${Math.round((k.total / k.views) * 100)}% click rate`}
            </div>
          )}
        </div>
        {k.everSeen && (
          <div class="stack" style="gap:6px">
            <div class="bars" role="img" aria-label={`${RANGE_LABEL[k.range].title}: ${clicksText(k.total)}`}>
              {k.bars.map((b) => (
                <div class="bar" data-tip={`${b.label} · ${clicksText(b.clicks)}`}>
                  <span style={`height:${max > 0 && b.clicks > 0 ? Math.max(4, Math.round((b.clicks / max) * 100)) : 0}%`} />
                </div>
              ))}
            </div>
            <div class="between t12 sub">
              <span>{k.bars[0]?.label}</span>
              <span>{k.bars[k.bars.length - 1]?.label}</span>
            </div>
          </div>
        )}
        {!k.everSeen && <p class="t14 sub">When people visit your page or tap a product, the numbers show up here.</p>}
        {k.everSeen && k.total === 0 && k.views === 0 && <p class="t14 sub">No visits in this period.</p>}
      </section>
      {/* 訪問元はまだなくても見出しとコピーは出す。ここでコピーしたリンクから来た人が、この一覧に場所ごとに並ぶ */}
      <section class="stack" id="sources">
        <InsightsHead title="Where visitors came from" note="Views" />
        {k.sources.map((r) => (
          <InsightsRow
            title={SOURCE_LABEL[r.source] ?? r.source}
            sub={
              <div class="ins-meter">
                <span style={`width:${Math.max(2, Math.round((r.views / k.views) * 100))}%`} />
              </div>
            }
            n={r.views}
          />
        ))}
        <CopyLinks handle={props.me.handle} />
      </section>
      {k.topPosts.length > 0 && (
        <section class="stack" id="top-posts">
          <InsightsHead title="Top posts" note="Clicks" />
          {k.topPosts.map((p) => (
            <InsightsRow href={`/admin/posts/${p.id}`} lead={<Thumb src={p.image_url} w={40} h={40} />} title={p.first_sentence || "(no caption)"} n={p.clicks} />
          ))}
        </section>
      )}
      {k.topProducts.length > 0 && (
        <section class="stack" id="top-products">
          <InsightsHead title="Top links" note="Clicks" />
          {k.topProducts.map((p) => (
            <InsightsRow title={p.title} sub={<div class="t12 sub">{PROVIDER[p.provider] ?? p.provider}</div>} n={p.clicks} />
          ))}
        </section>
      )}
    </Shell>
  );
}
const PROVIDER: Record<string, string> = { rakuten: "Rakuten", amazon: "Amazon search", link: "Link" };

// ---------- 7. Connections ----------

type AffiliateProvider = "amazon" | "rakuten";

/**
 * 連携一覧の1行。3つとも同じ形: 左にサービス名、右にIDと接続状況、いちばん右に操作。
 * 操作は、つながっていれば文字リンク（Disconnect・Edit）、まだなら小さいボタン（Connect・Add）
 */
function ConnectionRow(props: { name: string; value: string | null; action: Child; hideRight?: boolean }) {
  return (
    <div class="conn-row">
      <span class="conn-name">{props.name}</span>
      <div class="conn-val" data-view hidden={props.hideRight}>
        {props.value ? (
          <>
            <span class="conn-id">
              {/* 楽天のIDは長いので、折り返すならドットのあとで */}
              {props.value.split(/(?<=\.)/).map((part, i) => (
                <>
                  {i > 0 && <wbr />}
                  {part}
                </>
              ))}
            </span>
            <span class="t12 sub row" style="gap:5px;justify-content:flex-end">
              <span class="conn-dot" aria-hidden="true" />
              Connected
            </span>
          </>
        ) : (
          <span class="t13 sub">Not connected</span>
        )}
      </div>
      <div class="conn-act" data-view hidden={props.hideRight}>
        {props.action}
      </div>
    </div>
  );
}

/**
 * Amazon・楽天の行。ふだんは保存済みのIDを読むだけで、Edit（未設定なら Add）で入力欄に切り替えて保存する。
 * JSがなくても ?edit=amazon で開ける。入力エラーのときは開いたまま、打った内容とエラーを出す
 */
function AffiliateRow(props: {
  provider: AffiliateProvider;
  name: string;
  field: string;
  saved: string;
  value: string;
  placeholder: string;
  error?: string;
  open: boolean;
}) {
  const id = `${props.provider}-id`;
  const errId = `${id}-err`;
  const editHref = `/admin/connections?edit=${props.provider}#${props.provider}`;
  return (
    <div class="conn" id={props.provider} data-conn>
      <ConnectionRow
        name={props.name}
        value={props.saved || null}
        hideRight={props.open}
        action={
          props.saved ? (
            <a class="t13 sub" href={editHref} data-edit>
              Edit
            </a>
          ) : (
            <a class="btn sm" href={editHref} data-edit>
              Add
            </a>
          )
        }
      />
      <form action="/admin/affiliate" method="post" class="stack conn-edit" style="gap:10px;margin:0" data-editor hidden={!props.open}>
        <div class="row" style="justify-content:space-between;gap:8px">
          <label class="t13 sub" for={id}>
            {props.provider === "amazon" ? "Tracking ID" : "Affiliate ID"}
          </label>
          <a class="t12 sub" href={guideUrl(`${props.provider}-id`)} target="_blank" rel="noopener noreferrer">
            Find it
          </a>
        </div>
        <input
          class={`input${props.error ? " bad" : ""}`}
          id={id}
          name={props.field}
          type="text"
          value={props.value}
          placeholder={props.placeholder}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          aria-invalid={props.error ? "true" : undefined}
          aria-describedby={props.error ? errId : undefined}
        />
        {props.error && (
          <p class="t12 err-text" id={errId}>
            {props.error}
          </p>
        )}
        <div class="row" style="justify-content:flex-end;gap:8px">
          <a class="btn sm" href="/admin/connections" data-cancel>
            Cancel
          </a>
          <button class="btn sm primary">Save</button>
        </div>
      </form>
    </div>
  );
}

const CONN_CSS = `
.conn{border-bottom:1px solid var(--line)}
.conn-row{display:grid;grid-template-columns:84px minmax(0,1fr) auto;align-items:center;gap:12px;min-height:64px;padding:10px 0}
.conn-name{font-size:15px;font-weight:500}
.conn-val{display:flex;flex-direction:column;align-items:flex-end;gap:2px;text-align:right;min-width:0}
.conn-id{font-size:14px;font-weight:500;overflow-wrap:anywhere;line-height:1.35}
.conn-dot{width:6px;height:6px;border-radius:50%;background:var(--ink);display:inline-block}
.conn-act{min-width:84px;display:flex;justify-content:flex-end}
.conn-edit{padding:0 0 16px}
`;

/** Edit で入力欄を開き、Cancel で元の値に戻して閉じる（ページは読み込み直さない） */
const CONN_JS = `document.querySelectorAll('[data-conn]').forEach(function(box){
var ed=box.querySelector('[data-editor]'),inp=ed.querySelector('input');
function show(open){box.querySelectorAll('[data-view]').forEach(function(v){v.hidden=open});ed.hidden=!open}
box.querySelector('[data-edit]').addEventListener('click',function(e){e.preventDefault();show(true);inp.focus();var n=inp.value.length;inp.setSelectionRange(n,n)});
box.querySelector('[data-cancel]').addEventListener('click',function(e){if(inp.getAttribute('aria-invalid'))return;e.preventDefault();inp.value=inp.defaultValue;show(false)});
});`;

/** 連携一覧（Connections タブ）: Instagram・Amazon・楽天を同じ形の行で並べる。Amazon・楽天のIDはここで編集する */
export function ConnectionsPage(props: {
  me: Me;
  igUsername: string | null;
  /** 保存済みのID */
  affiliate: { amazon: string; rakuten: string };
  /** 入力欄に出す値（入力エラーのときは打った内容）。なければ保存済みのID */
  draft?: { amazon?: string; rakuten?: string };
  errors?: { amazon?: string; rakuten?: string };
  /** 最初から入力欄を開いておく行 */
  editing?: string;
  flash?: string;
}) {
  const open = (p: AffiliateProvider) => props.editing === p || Boolean(props.errors?.[p]);
  return (
    <Shell tab="connections" me={props.me} title="Connections" flash={props.flash} pad="8px 20px 32px">
      <style dangerouslySetInnerHTML={{ __html: CONN_CSS }} />
      <div class="stack">
        <div class="conn">
          <ConnectionRow
            name="Instagram"
            value={props.igUsername ? `@${props.igUsername}` : null}
            action={
              props.igUsername ? (
                <a class="t13 sub" href="/admin/account">
                  Disconnect
                </a>
              ) : (
                <a class="btn sm" href="/admin/connect">
                  Connect
                </a>
              )
            }
          />
        </div>
        <AffiliateRow
          provider="amazon"
          name="Amazon"
          field="amazonTrackingId"
          saved={props.affiliate.amazon}
          value={props.draft?.amazon ?? props.affiliate.amazon}
          placeholder="yourname-22"
          error={props.errors?.amazon}
          open={open("amazon")}
        />
        <AffiliateRow
          provider="rakuten"
          name="Rakuten"
          field="rakutenAffiliateId"
          saved={props.affiliate.rakuten}
          value={props.draft?.rakuten ?? props.affiliate.rakuten}
          placeholder="0ea62065.34400275.0ea62066.204f04c0"
          error={props.errors?.rakuten}
          open={open("rakuten")}
        />
      </div>
      <script dangerouslySetInnerHTML={{ __html: CONN_JS }} />
    </Shell>
  );
}

/** プロフィール編集（右上の鉛筆から。タブはない）: 名前・自己紹介・テーマと、公開ページの上に出すリンク */
export function ProfileEditPage(props: {
  me: Me & { bio: string | null; theme: string };
  /** 公開ページの上に出す自由なリンク（非表示のものも含む）。追加・編集・並べ替えはそれぞれその場で保存される */
  links: ProfileLink[];
  /** 最初から開いておくリンクの入力欄（"new" は追加）と、入力エラーのときの打った内容 */
  linkEditing?: LinkEditing;
  from?: string;
  flash?: string;
}) {
  const themes = [
    { id: "light", label: "Light", swatch: "#FFFFFF", ink: "#111111" },
    { id: "dark", label: "Dark", swatch: "#111111", ink: "#F5F5F5" },
    { id: "paper", label: "Paper", swatch: "#F6F1E7", ink: "#1F1B16" },
  ];
  return (
    <EditShell title="Edit profile" back={backHref(props.from)} flash={props.flash}>
      <form action="/admin/profile" method="post" class="stack" style="gap:28px;margin:0">
        {props.from && <input type="hidden" name="from" value={props.from} />}
        <div class="stack" style="gap:12px">
          <div class="field">
            <label for="site-name">Name</label>
            <input class="input" id="site-name" name="displayName" type="text" value={props.me.display_name ?? ""} />
          </div>
          <div class="field">
            <label for="site-bio">Bio</label>
            <textarea class="input" id="site-bio" name="bio" rows={3}>
              {props.me.bio ?? ""}
            </textarea>
          </div>
        </div>
        <div class="stack" style="gap:12px">
          <h2 class="h2">Theme</h2>
          <div role="radiogroup" aria-label="Theme" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
            {themes.map((t) => (
              <label
                class="stack"
                style={`gap:8px;padding:10px;border-radius:12px;cursor:pointer;border:${props.me.theme === t.id ? "1.5px solid var(--ink)" : "1px solid var(--line)"}`}
              >
                <input type="radio" name="theme" value={t.id} checked={props.me.theme === t.id} style="position:absolute;opacity:0" />
                <div style={`height:56px;border-radius:8px;border:1px solid var(--line);background:${t.swatch};display:flex;align-items:flex-end;padding:8px`}>
                  <div style={`width:60%;height:6px;border-radius:3px;background:${t.ink}`} />
                </div>
                <div class="t13" style="font-weight:500">{t.label}</div>
              </label>
            ))}
          </div>
        </div>
        <button class="btn primary lg">Save</button>
      </form>
      {/* リンクは1件ずつその場で保存されるので、上の Save の外に置く */}
      <div style="border-top:1px solid var(--line);padding-top:24px">
        <LinksSection links={props.links} from={props.from} editing={props.linkEditing} />
      </div>
      <script
        dangerouslySetInnerHTML={{
          __html: `document.querySelectorAll('input[name=theme]').forEach(function(r){r.addEventListener('change',function(){document.querySelectorAll('input[name=theme]').forEach(function(x){x.parentElement.style.border=x.checked?'1.5px solid var(--ink)':'1px solid var(--line)'})})});`,
        }}
      />
    </EditShell>
  );
}

/** 設定（ヘッダーの歯車から）: 通知、言語、連携解除とデータ削除。プロフィールは鉛筆、連携は Connections タブ */
export function WebsitePage(props: { me: Me; from?: string; flash?: string }) {
  return (
    <EditShell title="Settings" back={backHref(props.from)} flash={props.flash}>
      <PushSetting />
      <div class="stack">
        <h2 class="h2" style="margin-bottom:6px">Languages</h2>
        <div class="kv hair">
          <div>Japanese</div>
          <div class="sub">Default</div>
        </div>
        <div class="kv">
          <div>English</div>
          <span class="soon-tag">Soon</span>
        </div>
        <div class="kv">
          <div>Chinese</div>
          <span class="soon-tag">Soon</span>
        </div>
      </div>
      <div class="stack" style="gap:8px">
        <h2 class="h2">Account</h2>
        <a class="kv hair" href="/admin/account" style="text-decoration:none;color:var(--ink)">
          <div>連携解除とデータ削除 / Disconnect and delete data</div>
          <IconChevronRight />
        </a>
        <LegalLinks />
      </div>
      {/* ログアウトは設定のいちばん下 */}
      <form action="/logout" method="post" style="margin:0">
        <button class="btn lg" type="submit" style="width:100%">
          Log out
        </button>
      </form>
    </EditShell>
  );
}

// ---------- ブラウザ通知 ----------
// ページを開いただけではブラウザの許可ダイアログを出さない。
// 自分たちの案内（Contentのシート、設定のスイッチ）で本人が押したときだけ許可を求める。
// 結果（オンにした・テストを送った）は画面下に数秒だけ出るトーストで伝える。

/** 通知の状態を調べ、オン・オフ・テスト送信をする共通の処理。設定のスイッチとContentのシートの両方で使う */
const PUSH_JS = `(function(){
var $=function(id){return document.getElementById(id)};
var ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
var standalone=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
var supported=('serviceWorker' in navigator)&&!!navigator.serviceWorker&&('PushManager' in window)&&('Notification' in window);
var regP=supported?navigator.serviceWorker.register('/sw.js'):null;
function toast(m){var o=document.querySelector('.toast');if(o)o.remove();var t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.textContent=m;(document.querySelector('.frame')||document.body).appendChild(t)}
function b64(s){s=s.replace(/-/g,'+').replace(/_/g,'/');var b=atob(s+'==='.slice((s.length+3)%4));return Uint8Array.from(b,function(c){return c.charCodeAt(0)})}
var json={'content-type':'application/json'};
/* on / off / denied / ios（iPhoneでホーム画面に追加していない）/ unsupported */
async function current(){
  if(!supported)return ios&&!standalone?'ios':'unsupported';
  if(Notification.permission==='denied')return 'denied';
  var reg=await regP;var sub=await reg.pushManager.getSubscription();
  return sub&&Notification.permission==='granted'?'on':'off';
}
async function enable(){
  var p=await Notification.requestPermission();
  if(p!=='granted')return p==='denied'?'denied':'off';
  var reg=await navigator.serviceWorker.ready;var k=await (await fetch('/api/push/key')).json();
  var sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(k.publicKey)});
  var r=await fetch('/api/push/subscribe',{method:'POST',headers:json,body:JSON.stringify(sub)});
  if(!r.ok)throw new Error('subscribe failed');
  fetch('/api/push/test',{method:'POST',headers:json,body:'{"welcome":true}'});
  return 'on';
}
async function disable(){
  var reg=await navigator.serviceWorker.ready;var sub=await reg.pushManager.getSubscription();
  if(sub){await fetch('/api/push/unsubscribe',{method:'POST',headers:json,body:JSON.stringify({endpoint:sub.endpoint})});await sub.unsubscribe()}
  return 'off';
}
var HINT={
  denied:ios&&standalone?'Notifications are blocked. Turn them on in iPhone Settings > Notifications > Creator Shoten.':'Notifications are blocked for this site. Allow them in your browser\\'s site settings, then reload this page.',
  ios:'On iPhone, add this site to your Home Screen first (Share > Add to Home Screen), then open it from there.',
  unsupported:'This browser can\\'t show notifications.'
};

/* 設定のスイッチ */
var sw=$('push-switch'),hint=$('push-hint'),test=$('push-test');
function show(st){
  if(!sw)return;
  sw.setAttribute('aria-checked',st==='on'?'true':'false');
  sw.disabled=st!=='on'&&st!=='off';
  test.hidden=st!=='on';
  hint.hidden=!HINT[st];hint.textContent=HINT[st]||'';
}
if(sw){
  current().then(show);
  sw.addEventListener('click',async function(){
    var was=sw.getAttribute('aria-checked')==='true';sw.disabled=true;
    try{var st=was?await disable():await enable();show(st);
      toast(st==='on'?'Notifications on':st==='denied'?'Notifications blocked':'Notifications off');
    }catch(e){show(was?'on':'off');toast(was?'Could not turn off. Try again.':'Could not turn on. Try again.')}
  });
  test.addEventListener('click',async function(){test.disabled=true;
    try{var r=await (await fetch('/api/push/test',{method:'POST'})).json();toast(r.sent?'Test sent':'Could not send. Turn off and on again.')}
    catch(e){toast('Could not send. Try again.')}finally{test.disabled=false}
  });
}

/* Contentのシート: 通知がまだオフで、最近「あとで」を押していなければ一度だけ出す */
var ask=$('push-ask');
if(ask){
  var KEY='cs_push_ask_until';
  var later=function(days){try{localStorage.setItem(KEY,String(Date.now()+days*864e5))}catch(e){}ask.hidden=true};
  var snoozed=false;try{snoozed=Number(localStorage.getItem(KEY)||0)>Date.now()}catch(e){}
  if(!snoozed)current().then(function(st){
    if(st!=='off'&&st!=='ios')return;
    if(st==='ios'){$('push-ask-text').textContent=HINT.ios;$('push-ask-on').hidden=true;$('push-ask-later').textContent='OK'}
    setTimeout(function(){ask.hidden=false},document.querySelector('.toast')?2600:400);
  });
  $('push-ask-later').addEventListener('click',function(){later(14)});
  $('push-ask-on').addEventListener('click',async function(){
    var b=$('push-ask-on');b.disabled=true;
    try{var st=await enable();
      if(st==='on'){later(3650);toast('Notifications on')}
      else if(st==='denied'){later(3650);toast('Notifications blocked')}
      else{later(14)}
    }catch(e){toast('Could not turn on. Try again.')}finally{b.disabled=false}
  });
}
})();`;

/** 設定（Website）の通知スイッチ。今の状態はブラウザ側で調べて反映する */
function PushSetting() {
  return (
    <div class="stack" style="gap:8px" id="notifications">
      <h2 class="h2">Notifications</h2>
      <div class="kv hair" style="gap:16px;min-height:64px">
        <label class="stack" for="push-switch" style="gap:2px;cursor:pointer">
          <span style="font-weight:500">New post alerts</span>
          <span class="t13 sub">When a new post needs a quick check</span>
        </label>
        <button class="switch" type="button" role="switch" aria-checked="false" id="push-switch" disabled />
      </div>
      <p class="t12 sub" id="push-hint" hidden style="line-height:1.5" />
      <button class="link-btn t13" type="button" id="push-test" hidden style="align-self:flex-start;min-height:32px">
        Send a test
      </button>
      <script dangerouslySetInnerHTML={{ __html: PUSH_JS }} />
    </div>
  );
}

/** Contentで一度だけ出す「通知をオンにする？」のシート。押したときだけブラウザの許可を求める */
function PushPrompt() {
  return (
    <div class="sheet" id="push-ask" role="dialog" aria-labelledby="push-ask-title" hidden>
      <div class="h2" id="push-ask-title">
        Know when a post needs a check
      </div>
      <p class="t14 sub" id="push-ask-text" style="line-height:1.5">
        Get a notification when a new post is imported, so you can confirm the product.
      </p>
      <div class="row" style="gap:8px">
        <button class="btn primary sm" type="button" id="push-ask-on">
          Turn on
        </button>
        <button class="btn sm" type="button" id="push-ask-later">
          Not now
        </button>
      </div>
      <script dangerouslySetInnerHTML={{ __html: PUSH_JS }} />
    </div>
  );
}
