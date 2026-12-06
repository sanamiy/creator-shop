import type { Child } from "hono/jsx";
import { IconChevronLeft, IconChevronRight, IconPlay, IconTag } from "./icons";
import { Layout } from "./layout";
import { LegalLinks } from "./legal";

export type Tab = "home" | "content" | "earnings" | "website";
const TABS: { id: Tab; label: string; href: string }[] = [
  { id: "home", label: "Home", href: "/admin" },
  { id: "content", label: "Content", href: "/admin/content" },
  { id: "earnings", label: "Earnings", href: "/admin/earnings" },
  { id: "website", label: "Website", href: "/admin/website" },
];

export type Me = { handle: string; display_name: string | null; avatar_url: string | null };

/** ダッシュボード共通のヘッダー（ワードマーク＋アバター＋タブ） */
export function Shell(props: { tab: Tab; me: Me; title: string; flash?: string; children: Child; pad?: string }) {
  return (
    <Layout title={`${props.title} · Creator Shoten`}>
      <div class="frame">
        <header class="stack" style="padding:16px 20px 0;gap:6px;border-bottom:1px solid var(--line)">
          <div class="row" style="justify-content:space-between">
            <a class="wordmark" href="/admin">Creator Shoten</a>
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
                <a role="menuitem" href="/admin/website">Settings</a>
                <form action="/logout" method="post" style="margin:0" class="hair">
                  <button role="menuitem" type="submit">Log out</button>
                </form>
              </div>
            </details>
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

// ---------- 2. Home ----------

export type ReviewItem = { id: string; first_sentence: string | null; candidates: number; image_url: string | null };

export function HomePage(props: {
  me: Me;
  flash?: string;
  counts: { posts: number; live: number; picks: number };
  review: ReviewItem[];
  lastSyncedAt: string | null;
  syncError: string | null;
  hasAffiliateId: boolean;
  /** 取り込み直後や確認待ちがあるとき。通知がまだオフなら、オンにするかを一度だけ尋ねる */
  askPush?: boolean;
}) {
  return (
    <Shell tab="home" me={props.me} title="Home" flash={props.flash}>
      <div class="stack" style="gap:6px">
        <div class="t13 sub">Earnings this month</div>
        <h1 class="big">—</h1>
        <div class="t13 sub">Earnings reports are coming soon</div>
      </div>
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
      {props.syncError && <p class="notice err">Sync error: {props.syncError}</p>}
      {!props.hasAffiliateId && (
        <a class="list-row" href="/admin/website#affiliate" style="border-top:1px solid var(--line)">
          <Thumb />
          <div class="stack" style="gap:4px;min-width:0">
            <div class="title">Add your affiliate ID</div>
            <div class="t13 sub">Amazon or Rakuten. Needed before product links can be added</div>
          </div>
        </a>
      )}
      <div class="stack" style="gap:4px">
        <div class="between">
          <h2 class="h2">To review</h2>
          <a class="t13 sub" href="/admin/content?status=review">See all</a>
        </div>
        {props.review.length === 0 && <p class="t14 sub" style="padding:14px 0">Nothing to review. New posts are checked when you open this page ({ago(props.lastSyncedAt).replace("synced", "last check")}).</p>}
        {props.review.slice(0, 5).map((r) => (
          <a class="list-row" href={`/admin/posts/${r.id}`}>
            <Thumb src={r.image_url} />
            <div class="stack" style="gap:4px;min-width:0">
              <div class="title">{r.first_sentence || "(no caption)"}</div>
              <div class="t13 sub">
                {r.candidates > 0 ? `New post · ${r.candidates} products to confirm` : "New post · no product found"}
              </div>
            </div>
          </a>
        ))}
        <form action="/admin/sync" method="post" style="margin:16px 0 0">
          <button class="btn sm">Import posts</button>
        </form>
      </div>
      {props.askPush && <PushPrompt />}
    </Shell>
  );
}

// ---------- 3. Content ----------

export type ContentPost = {
  id: string;
  first_sentence: string | null;
  media_type: string;
  status: string;
  image_url: string | null;
  permalink: string | null;
};
const BADGE: Record<string, string> = { published: "Live", needs_review: "Review", hidden: "Hidden", error: "Error", pending: "New" };

export function ContentPage(props: {
  me: Me;
  igUsername: string | null;
  posts: ContentPost[];
  total: number;
  live: number;
  lastSyncedAt: string | null;
  platform: string;
  status: string;
}) {
  const chip = (id: string, label: string) => (
    <a class={`chip${props.platform === id ? " on" : ""}`} href={`/admin/content?platform=${id}`} role="tab" aria-selected={props.platform === id}>
      {label}
    </a>
  );
  const showIg = props.platform === "all" || props.platform === "instagram";
  return (
    <Shell tab="content" me={props.me} title="Content" pad="20px 0 32px">
      <div class="stack" style="padding:0 20px;gap:4px">
        <h1 class="h1">Your posts</h1>
        <div class="t13 sub">
          {props.total} imported · {props.live} live · {ago(props.lastSyncedAt).replace("synced", "last import")}
        </div>
      </div>
      <div class="stack hair" style="margin:0 20px">
        <div class="kv">
          <div style="font-weight:500">Instagram</div>
          <div class="sub">{props.igUsername ? `${props.total} posts` : "Not connected"}</div>
        </div>
        <div class="kv">
          <div style="font-weight:500">TikTok</div>
          <span class="soon-tag">Soon</span>
        </div>
        <div class="kv">
          <div style="font-weight:500">YouTube</div>
          <span class="soon-tag">Soon</span>
        </div>
      </div>
      <div class="chips" role="tablist" aria-label="Filter by platform" style="padding:0 20px">
        {chip("all", "All")}
        {chip("instagram", "Instagram")}
        {chip("tiktok", "TikTok")}
        {chip("youtube", "YouTube")}
      </div>
      {showIg && props.posts.length > 0 ? (
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px">
          {props.posts.map((p) => (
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
          ))}
        </div>
      ) : (
        <p class="t14 sub" style="padding:0 20px">
          {showIg ? "No posts yet. Press Import posts on Home to fetch your latest posts." : "This platform is coming soon."}
        </p>
      )}
      <p class="t12 sub" style="padding:0 20px;line-height:1.5">
        Photos and videos stay on Instagram. Tiles show the matched product image, or the first line of the caption.
      </p>
    </Shell>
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

// ---------- 6. Earnings（見た目のみ） ----------

export function EarningsPage(props: { me: Me }) {
  return (
    <Shell tab="earnings" me={props.me} title="Earnings">
      <div class="chips">
        <span class="chip">Week</span>
        <span class="chip on">Month</span>
        <span class="chip">Year</span>
      </div>
      <div class="stack" style="gap:6px">
        <div class="t13 sub">Commission · {new Date().toLocaleDateString("en-US", { month: "long", timeZone: "Asia/Tokyo" })}</div>
        <h1 class="big">—</h1>
      </div>
      <div style="display:flex;align-items:flex-end;gap:6px;height:96px" aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => (
          <div style={`flex:1;height:${12 + ((i * 37) % 50)}%;border-radius:3px;background:var(--line)`} />
        ))}
      </div>
      <div class="panel stack" style="gap:6px">
        <div class="h2">Earnings reports are coming soon</div>
        <p class="t14 sub" style="line-height:1.5">Until then, check clicks and commission in your Rakuten Affiliate dashboard.</p>
        <a class="t14" href="https://affiliate.rakuten.co.jp/" target="_blank" rel="noopener noreferrer" style="font-weight:600">
          Open Rakuten Affiliate
        </a>
      </div>
    </Shell>
  );
}

// ---------- 7. Website ----------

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

export function WebsitePage(props: {
  me: Me & { bio: string | null; theme: string };
  siteUrl: string;
  counts: { live: number; picks: number };
  /** 入力欄に出す値（入力エラーのときは打った内容） */
  affiliate: { amazon: string; rakuten: string };
  /** 保存済みの値（「Added」の表示に使う） */
  saved: { amazon: string; rakuten: string };
  flash?: string;
  errors?: { amazon?: string; rakuten?: string };
}) {
  const themes = [
    { id: "light", label: "Light", swatch: "#FFFFFF", ink: "#111111" },
    { id: "dark", label: "Dark", swatch: "#111111", ink: "#F5F5F5" },
    { id: "paper", label: "Paper", swatch: "#F6F1E7", ink: "#1F1B16" },
  ];
  const shortUrl = props.siteUrl.replace(/^https?:\/\//, "");
  return (
    <Shell tab="website" me={props.me} title="Website" flash={props.flash} pad="20px 20px 32px">
      <div class="stack" style="gap:12px">
        <h1 class="h1">Your website</h1>
        <a class="card row" href={props.siteUrl} target="_blank" rel="noopener" style="gap:14px;text-decoration:none">
          <div style="width:64px;height:88px;flex-shrink:0;border-radius:6px;background:var(--panel);overflow:hidden">
            {props.me.avatar_url && <img src={props.me.avatar_url} alt="" style="width:100%;height:100%;object-fit:cover" />}
          </div>
          <div class="stack" style="flex-grow:1;gap:4px;min-width:0">
            <div class="t15" style="font-weight:600;overflow-wrap:anywhere">{shortUrl}</div>
            <div class="t13 sub">
              Live · {props.counts.live} posts · {props.counts.picks} picks
            </div>
          </div>
          <IconChevronRight />
        </a>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">
          <button class="btn" type="button" data-copy={props.siteUrl} id="copy-link">
            Copy link
          </button>
          <a class="btn primary" href="https://www.instagram.com/accounts/edit/" target="_blank" rel="noopener noreferrer">
            Add to bio
          </a>
        </div>
      </div>

      <form action="/admin/website" method="post" class="stack" style="gap:28px;margin:0">
        <div class="stack" style="gap:12px">
          <h2 class="h2">Profile</h2>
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
        <div class="stack" style="gap:16px" id="affiliate">
          <div class="stack" style="gap:4px">
            <h2 class="h2">Affiliate IDs</h2>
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
      <script
        dangerouslySetInnerHTML={{
          __html: `document.getElementById('copy-link')?.addEventListener('click',function(e){var b=e.currentTarget;navigator.clipboard.writeText(b.dataset.copy).then(function(){b.textContent='Copied';setTimeout(function(){b.textContent='Copy link'},1500)})});
document.querySelectorAll('input[name=theme]').forEach(function(r){r.addEventListener('change',function(){document.querySelectorAll('input[name=theme]').forEach(function(x){x.parentElement.style.border=x.checked?'1.5px solid var(--ink)':'1px solid var(--line)'})})});`,
        }}
      />
    </Shell>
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

/** Homeで一度だけ出す「通知をオンにする？」のシート。押したときだけブラウザの許可を求める */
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
