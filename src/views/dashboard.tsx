import type { Child } from "hono/jsx";
import { IconChevronLeft, IconChevronRight, IconPlay, IconTag } from "./icons";
import { Layout } from "./layout";
import { LegalLinks } from "./legal";

export type Me = { handle: string; display_name: string | null; avatar_url: string | null };

/** 管理画面共通のヘッダー（ワードマーク＋「Admin」＋アカウントメニュー）。タブはなく、1ページを縦にスクロールする */
export function Shell(props: { me: Me; title: string; flash?: string; children: Child; pad?: string }) {
  return (
    <Layout title={`${props.title} · Creator Shoten`}>
      <div class="frame">
        <header class="stack" style="padding:10px 20px;border-bottom:1px solid var(--line)">
          <div class="row" style="justify-content:space-between">
            {/* 公開ページではなく管理画面にいることがひと目でわかるように「Admin」を添える */}
            <a class="row" href="/admin" style="gap:8px;text-decoration:none;color:var(--ink)">
              <span class="wordmark">Creator Shoten</span>
              <span class="admin-tag">Admin</span>
            </a>
            {/* アバターはアカウントメニュー。押しただけでログアウトしない */}
            <details class="acct">
              <summary aria-label="Account menu" title="Account">
                {props.me.avatar_url ? (
                  <img src={props.me.avatar_url} alt="" style="width:32px;height:32px;border-radius:50%;object-fit:cover" />
                ) : (
                  <span style="width:32px;height:32px;border-radius:50%;background:var(--ph);display:block" />
                )}
              </summary>
              <div class="acct-menu" role="menu">
                <div class="t13 sub" style="padding:8px 14px 6px">@{props.me.handle}</div>
                <a role="menuitem" href={`/${props.me.handle}`} target="_blank" rel="noopener">View my page</a>
                {/* Instagramのプロフィールに貼るリンク。コピーしたらトーストで知らせる */}
                <button role="menuitem" type="button" id="copy-page-link" data-path={`/${props.me.handle}`}>
                  Copy link
                </button>
                <a role="menuitem" href="/admin#settings">Settings</a>
                <form action="/logout" method="post" style="margin:0" class="hair">
                  <button role="menuitem" type="submit">Log out</button>
                </form>
              </div>
            </details>
          </div>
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
      <script dangerouslySetInnerHTML={{ __html: COPY_LINK_JS }} />
    </Layout>
  );
}

/** アカウントメニューの「Copy link」: 自分のページのURLをコピーし、メニューを閉じてトーストを出す */
const COPY_LINK_JS = `document.getElementById('copy-page-link')?.addEventListener('click',function(e){var b=e.currentTarget;var url=new URL(b.dataset.path,location.origin).href;
function toast(m){var o=document.querySelector('.toast');if(o)o.remove();var t=document.createElement('div');t.className='toast';t.setAttribute('role','status');t.textContent=m;(document.querySelector('.frame')||document.body).appendChild(t)}
navigator.clipboard.writeText(url).then(function(){b.closest('details').open=false;toast('Link copied')},function(){toast("Couldn't copy the link")})});`;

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
    <img class="thumb" src={props.src} alt="" style={style} loading="lazy" />
  ) : (
    <div class="thumb" style={style}>
      <IconTag />
    </div>
  );
}

// ---------- 管理画面（1ページ） ----------
// タブで画面を分けず、上から「確認待ち → 投稿 → 収益 → 設定」の順に並べる。
// 長くなる一覧は最初の数件だけ出し、残りは「Show all」で開く。

export type ReviewItem = { id: string; first_sentence: string | null; candidates: number; image_url: string | null };

export type ContentPost = {
  id: string;
  first_sentence: string | null;
  media_type: string;
  status: string;
  image_url: string | null;
  permalink: string | null;
};
const BADGE: Record<string, string> = { published: "Live", needs_review: "Review", hidden: "Hidden", error: "Error", pending: "New" };

/** 確認待ちは最初の3件、投稿は最初の9枚（3列×3段）だけ出す */
const REVIEW_SHOWN = 3;
const POSTS_SHOWN = 9;

export type AdminProps = {
  me: Me & { bio: string | null; theme: string };
  siteUrl: string;
  flash?: string;
  counts: { posts: number; live: number; picks: number };
  review: ReviewItem[];
  posts: ContentPost[];
  lastSyncedAt: string | null;
  syncError: string | null;
  /** 入力欄に出す値（入力エラーのときは打った内容） */
  affiliate: { amazon: string; rakuten: string };
  /** 保存済みの値（「Added」の表示やIDの登録済みかの判断に使う） */
  saved: { amazon: string; rakuten: string };
  errors?: { amazon?: string; rakuten?: string };
  /** 取り込み直後や確認待ちがあるとき。通知がまだオフなら、オンにするかを一度だけ尋ねる */
  askPush?: boolean;
};

export function AdminPage(props: AdminProps) {
  const hasAffiliateId = !!(props.saved.rakuten || props.saved.amazon);
  return (
    <Shell me={props.me} title="Admin" flash={props.flash}>
      {props.syncError && <p class="notice err">Sync error: {props.syncError}</p>}
      {!hasAffiliateId && (
        <a class="list-row" href="#affiliate" style="border-top:1px solid var(--line)">
          <Thumb />
          <div class="stack" style="gap:4px;min-width:0">
            <div class="title">Add your affiliate ID</div>
            <div class="t13 sub">Amazon or Rakuten. Needed before product links can be added</div>
          </div>
        </a>
      )}
      <ReviewSection review={props.review} lastSyncedAt={props.lastSyncedAt} />
      <PostsSection posts={props.posts} counts={props.counts} lastSyncedAt={props.lastSyncedAt} />
      <EarningsSection />
      <SettingsSection {...props} />
      {props.askPush && <PushPrompt />}
      {/* 通知の処理は設定のスイッチとシートで共通。二重に動かないよう1回だけ読み込む */}
      <script dangerouslySetInnerHTML={{ __html: PUSH_JS }} />
    </Shell>
  );
}

/** 大きな区切りの見出し */
function SectionHead(props: { id: string; title: string; aside?: Child }) {
  return (
    <div class="between">
      <h2 class="h1" id={`${props.id}-title`}>
        {props.title}
      </h2>
      {props.aside}
    </div>
  );
}

function ReviewRow(props: { r: ReviewItem }) {
  const r = props.r;
  return (
    <a class="list-row" href={`/admin/posts/${r.id}`}>
      <Thumb src={r.image_url} />
      <div class="stack" style="gap:4px;min-width:0">
        <div class="title">{r.first_sentence || "(no caption)"}</div>
        <div class="t13 sub">{r.candidates > 0 ? `New post · ${r.candidates} products to confirm` : "New post · no product found"}</div>
      </div>
    </a>
  );
}

function ReviewSection(props: { review: ReviewItem[]; lastSyncedAt: string | null }) {
  const first = props.review.slice(0, REVIEW_SHOWN);
  const rest = props.review.slice(REVIEW_SHOWN);
  return (
    <section class="stack" id="review" aria-labelledby="review-title" style="gap:4px">
      <SectionHead id="review" title="To review" aside={props.review.length > 0 && <span class="t13 sub">{props.review.length}</span>} />
      {props.review.length === 0 && (
        <p class="t14 sub" style="padding:14px 0">
          Nothing to review. New posts are checked when you open this page ({ago(props.lastSyncedAt).replace("synced", "last check")}).
        </p>
      )}
      {first.map((r) => (
        <ReviewRow r={r} />
      ))}
      {rest.length > 0 && (
        <details class="more">
          <summary class="t13">Show {rest.length} more</summary>
          {rest.map((r) => (
            <ReviewRow r={r} />
          ))}
        </details>
      )}
      <form action="/admin/sync" method="post" style="margin:16px 0 0">
        <button class="btn sm">Import posts</button>
      </form>
    </section>
  );
}

function PostTile(props: { p: ContentPost }) {
  const p = props.p;
  return (
    <a href={`/admin/posts/${p.id}`} style="aspect-ratio:4/5;position:relative;display:block;background:var(--panel);text-decoration:none;color:var(--ink);overflow:hidden">
      {p.image_url ? (
        <img src={p.image_url} alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block" />
      ) : (
        <div style="padding:10px;font-size:12px;line-height:1.4;font-weight:500;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden">
          {p.first_sentence || "(no caption)"}
        </div>
      )}
      {p.media_type === "VIDEO" && (
        <span style="position:absolute;top:8px;right:8px;color:#FFFFFF;filter:drop-shadow(0 0 1px rgba(0,0,0,.4))">
          <IconPlay />
        </span>
      )}
      <span style="position:absolute;left:6px;bottom:6px;font-size:11px;font-weight:600;padding:3px 7px;border-radius:6px;background:#FFFFFF;color:#111111">
        {BADGE[p.status] ?? p.status}
      </span>
    </a>
  );
}

const GRID = "display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px;margin:0 -20px";

function PostsSection(props: { posts: ContentPost[]; counts: { posts: number; live: number; picks: number }; lastSyncedAt: string | null }) {
  const first = props.posts.slice(0, POSTS_SHOWN);
  const rest = props.posts.slice(POSTS_SHOWN);
  return (
    <section class="stack" id="posts" aria-labelledby="posts-title" style="gap:12px">
      <SectionHead id="posts" title="Posts" aside={<span class="t13 sub">{ago(props.lastSyncedAt).replace("synced", "last import")}</span>} />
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
          <div class="l">Picks</div>
        </div>
      </div>
      {first.length > 0 ? (
        <div style={GRID}>
          {first.map((p) => (
            <PostTile p={p} />
          ))}
        </div>
      ) : (
        <p class="t14 sub">No posts yet. Press Import posts to fetch your latest posts.</p>
      )}
      {rest.length > 0 && (
        <details class="more">
          <summary class="t13">Show all {props.posts.length}</summary>
          <div style={`${GRID};margin-top:2px`}>
            {rest.map((p) => (
              <PostTile p={p} />
            ))}
          </div>
        </details>
      )}
    </section>
  );
}

/** 収益（レポートは準備中なので、楽天アフィリエイトの管理画面へ案内するだけ） */
function EarningsSection() {
  return (
    <section class="stack" id="earnings" aria-labelledby="earnings-title" style="gap:8px">
      <SectionHead id="earnings" title="Earnings" />
      <p class="t14 sub" style="line-height:1.5">
        Reports are coming soon. Until then, check clicks and commission on Rakuten Affiliate.
      </p>
      <a class="t14" href="https://affiliate.rakuten.co.jp/" target="_blank" rel="noopener noreferrer" style="font-weight:600;align-self:flex-start">
        Open Rakuten Affiliate
      </a>
    </section>
  );
}


// ---------- 投稿の確認 ----------

export type ReviewCandidate = { id: string; title: string; price: number | null; image_url: string | null; selected: number; provider: string };

export function PostReviewPage(props: {
  post: { id: string; first_sentence: string | null; caption: string | null; permalink: string | null; status: string; confidence: number | null; error: string | null; posted_at: string };
  candidates: ReviewCandidate[];
  amazonEnabled?: boolean;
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
          <div class="row" style="gap:8px">
            <form action={`/admin/posts/${p.id}`} method="post" style="margin:0">
              <input type="hidden" name="action" value="publish_without_link" />
              <button class="btn sm">Publish without link</button>
            </form>
            <form action={`/admin/posts/${p.id}`} method="post" style="margin:0">
              <input type="hidden" name="action" value="hide" />
              <button class="btn sm">Hide</button>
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

// ---------- Settings ----------

/** アフィリエイトIDの入力欄（Amazon・楽天で同じ形）。ラベル、保存済みの印、入力欄、エラー、見つけ方 */
function AffiliateField(props: {
  id: string;
  name: string;
  label: string;
  value: string;
  added: boolean;
  placeholder: string;
  error?: string;
  hint: string;
  link: { href: string; label: string };
}) {
  const hintId = `${props.id}-hint`;
  const errId = `${props.id}-err`;
  return (
    <div class="field">
      <div class="row" style="justify-content:space-between;gap:8px">
        <label for={props.id}>{props.label}</label>
        {props.added && !props.error && <span class="t12 ok">✓ Added</span>}
      </div>
      <input
        class={`input${props.error ? " bad" : ""}`}
        id={props.id}
        name={props.name}
        type="text"
        value={props.value}
        placeholder={props.placeholder}
        autocomplete="off"
        autocapitalize="off"
        spellcheck={false}
        aria-invalid={props.error ? "true" : undefined}
        aria-describedby={props.error ? `${errId} ${hintId}` : hintId}
      />
      {props.error && (
        <p class="t12 err-text" id={errId}>
          {props.error}
        </p>
      )}
      <p class="t12 sub" id={hintId} style="line-height:1.5">
        {props.hint}{" "}
        <a href={props.link.href} target="_blank" rel="noopener noreferrer" style="color:var(--ink);font-weight:500">
          {props.link.label}
        </a>
      </p>
    </div>
  );
}

function SettingsSection(props: AdminProps) {
  const themes = [
    { id: "light", label: "Light", swatch: "#FFFFFF", ink: "#111111" },
    { id: "dark", label: "Dark", swatch: "#111111", ink: "#F5F5F5" },
    { id: "paper", label: "Paper", swatch: "#F6F1E7", ink: "#1F1B16" },
  ];
  const shortUrl = props.siteUrl.replace(/^https?:\/\//, "");
  return (
    <section class="stack" id="settings" aria-labelledby="settings-title" style="gap:28px">
      <SectionHead id="settings" title="Settings" />
      <form action="/admin/website" method="post" class="stack" style="gap:28px;margin:0">
        <div class="stack" style="gap:12px">
          <h3 class="h2">Profile</h3>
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
          <h3 class="h2">Theme</h3>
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
        <div class="stack" style="gap:16px" id="affiliate">
          <div class="stack" style="gap:4px">
            <h3 class="h2">Affiliate IDs</h3>
            <p class="t13 sub" style="line-height:1.5">Links on your page use your own IDs, so commission goes to you. Add one or both.</p>
          </div>
          <AffiliateField
            id="amazon-id"
            name="amazonTrackingId"
            label="Amazon tracking ID"
            value={props.affiliate.amazon}
            added={!!props.saved.amazon && props.saved.amazon === props.affiliate.amazon}
            placeholder="yourname-22"
            error={props.errors?.amazon}
            hint={`Find it at the top right of Amazon Associates. Also add ${shortUrl} to your Associates website list.`}
            link={{ href: "https://affiliate.amazon.co.jp/", label: "Open Amazon Associates" }}
          />
          <AffiliateField
            id="rakuten-id"
            name="rakutenAffiliateId"
            label="Rakuten affiliate ID"
            value={props.affiliate.rakuten}
            added={!!props.saved.rakuten && props.saved.rakuten === props.affiliate.rakuten}
            placeholder="0ea62065.34400275.0ea62066.204f04c0"
            error={props.errors?.rakuten}
            hint="Find it under Affiliate ID on Rakuten Web Service."
            link={{ href: "https://webservice.rakuten.co.jp/", label: "Open Rakuten Web Service" }}
          />
        </div>
        <button class="btn primary lg">Save</button>
      </form>

      <PushSetting />
      <div class="stack">
        <h3 class="h2" style="margin-bottom:6px">Languages</h3>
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
        <h3 class="h2">Account</h3>
        <a class="kv hair" href="/admin/account" style="text-decoration:none;color:var(--ink)">
          <div>連携解除とデータ削除 / Disconnect and delete data</div>
          <IconChevronRight />
        </a>
        <LegalLinks />
      </div>
      <script
        dangerouslySetInnerHTML={{
          __html: `document.querySelectorAll('input[name=theme]').forEach(function(r){r.addEventListener('change',function(){document.querySelectorAll('input[name=theme]').forEach(function(x){x.parentElement.style.border=x.checked?'1.5px solid var(--ink)':'1px solid var(--line)'})})});`,
        }}
      />
    </section>
  );
}



// ---------- ブラウザ通知 ----------
// ページを開いただけではブラウザの許可ダイアログを出さない。
// 自分たちの案内（Homeのシート、設定のスイッチ）で本人が押したときだけ許可を求める。
// 結果（オンにした・テストを送った）は画面下に数秒だけ出るトーストで伝える。

/** 通知の状態を調べ、オン・オフ・テスト送信をする共通の処理。設定のスイッチとHomeのシートの両方で使う */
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

/* Homeのシート: 通知がまだオフで、最近「あとで」を押していなければ一度だけ出す */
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

/** 設定の通知スイッチ。今の状態はブラウザ側で調べて反映する */
function PushSetting() {
  return (
    <div class="stack" style="gap:8px" id="notifications">
      <h3 class="h2">Notifications</h3>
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
    </div>
  );
}

/** 管理画面で一度だけ出す「通知をオンにする？」のシート。押したときだけブラウザの許可を求める */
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
    </div>
  );
}
