/**
 * 自由に置くリンクと、並べ替え・上に固定の画面パーツ。
 * 並べ替えはスマホで押しやすい上下の矢印ボタン（押すと1つずつ動く）。ドラッグは使わない。
 */
import type { ProfileLink, PinnedPost } from "../lib/links";
import { LINK_TITLE_MAX, shortHost } from "../lib/links";
import { IconChevronLeft, IconChevronRight, IconTag } from "./icons";
import { Layout } from "./layout";

const stroke = { fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" } as const;
const IconUp = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...stroke}>
    <path d="M6 14l6-6 6 6" />
  </svg>
);
const IconDown = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...stroke}>
    <path d="M6 10l6 6 6-6" />
  </svg>
);
export const IconPin = (props: { size?: number }) => (
  <svg width={props.size ?? 16} height={props.size ?? 16} viewBox="0 0 24 24" {...stroke}>
    <path d="M9 4h6l-1 6 3 3v1H7v-1l3-3z" />
    <path d="M12 14v6" />
  </svg>
);

const arrowStyle =
  "width:40px;height:40px;border-radius:50%;border:1px solid var(--line);background:var(--bg);color:var(--ink);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0";

/** 上下の矢印。端では押せない見た目にする */
function MoveButtons(props: { action: string; first: boolean; last: boolean; label: string }) {
  const btn = (dir: "up" | "down", disabled: boolean) => (
    <form action={props.action} method="post" style="margin:0">
      <input type="hidden" name="dir" value={dir} />
      <button
        type="submit"
        aria-label={`${dir === "up" ? "Move up" : "Move down"}: ${props.label}`}
        disabled={disabled}
        style={`${arrowStyle}${disabled ? ";opacity:.3;cursor:default" : ""}`}
      >
        {dir === "up" ? <IconUp /> : <IconDown />}
      </button>
    </form>
  );
  return (
    <div class="row" style="gap:6px;flex-shrink:0">
      {btn("up", props.first)}
      {btn("down", props.last)}
    </div>
  );
}

/** リンクの画面から戻る先や、開いたタブ（?from=）を引き継ぐための末尾 */
export const fromQuery = (from?: string) => (from ? `?from=${encodeURIComponent(from)}` : "");

/** プロフィール編集の「Links」: 公開ページの上に出るボタンの一覧。行を押すと編集、矢印で並べ替え */
export function LinksSection(props: { links: ProfileLink[]; from?: string }) {
  const n = props.links.length;
  const q = fromQuery(props.from);
  return (
    <div class="stack" id="links">
      <div class="between" style="align-items:center;margin-bottom:4px">
        <h2 class="h2">Links</h2>
        <a class="btn sm" href={`/admin/links/new${q}`}>
          Add link
        </a>
      </div>
      {n === 0 && (
        <p class="t14 sub" style="padding:10px 0;line-height:1.5">
          Add buttons for your YouTube, blog, shop or anything else. They show at the top of your page.
        </p>
      )}
      {props.links.map((l, i) => (
        <div class="row" style="gap:10px;padding:10px 0;border-bottom:1px solid var(--line)">
          <a href={`/admin/links/${l.id}${q}`} class="stack" style="flex:1;min-width:0;gap:2px;text-decoration:none;color:var(--ink);min-height:40px;justify-content:center">
            <div style={`font-size:15px;font-weight:600;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap${l.hidden ? ";color:var(--sub)" : ""}`}>{l.title}</div>
            <div class="t13 sub" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
              {l.hidden ? "Hidden · " : ""}
              {shortHost(l.url)}
            </div>
          </a>
          {n > 1 && <MoveButtons action={`/admin/links/${l.id}/move${q}`} first={i === 0} last={i === n - 1} label={l.title} />}
        </div>
      ))}
    </div>
  );
}

/** Content タブの「Pinned」: 上に固定した投稿。1件以上あるときだけ出す */
export function PinnedSection(props: { posts: PinnedPost[] }) {
  const n = props.posts.length;
  if (n === 0) return null;
  return (
    <div class="stack" id="pinned">
      <h2 class="h2" style="margin-bottom:4px">Pinned</h2>
      {props.posts.map((p, i) => (
        <div class="row" style="gap:12px;padding:10px 0;border-bottom:1px solid var(--line)">
          <a href={`/admin/posts/${p.id}`} class="row" style="flex:1;min-width:0;gap:12px;text-decoration:none;color:var(--ink)">
            {p.image_url ? (
              <img class="thumb" src={p.image_url} alt="" loading="lazy" style="width:44px;height:44px" />
            ) : (
              <div class="thumb" style="width:44px;height:44px">
                <IconTag />
              </div>
            )}
            <div class="stack" style="min-width:0;gap:2px">
              <div style="font-size:14px;font-weight:600;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">
                {p.first_sentence || "(no caption)"}
              </div>
              {p.status !== "published" && <div class="t12 sub">Not on your page</div>}
            </div>
          </a>
          {n > 1 && <MoveButtons action={`/admin/posts/${p.id}/move`} first={i === 0} last={i === n - 1} label={p.first_sentence || "post"} />}
        </div>
      ))}
    </div>
  );
}

/** リンクの追加・編集。題名とURLだけ。既存のリンクは隠す・削除もここで */
export function LinkEditPage(props: {
  link?: ProfileLink;
  values?: { title: string; url: string };
  error?: string;
  /** プロフィール編集を開いたタブ。戻るとプロフィール編集に戻り、そこからさらに元のタブへ戻れる */
  from?: string;
}) {
  const l = props.link;
  const v = props.values ?? { title: l?.title ?? "", url: l?.url ?? "" };
  const q = fromQuery(props.from);
  const action = l ? `/admin/links/${l.id}${q}` : `/admin/links${q}`;
  return (
    <Layout title={`${l ? "Edit link" : "Add link"} · Creator Shoten`}>
      <div class="frame">
        <header class="row" style="height:56px;padding:0 12px 0 4px;border-bottom:1px solid var(--line);justify-content:space-between">
          <a href={`/admin/profile${q}#links`} aria-label="Back" class="row" style="width:44px;height:44px;justify-content:center;color:var(--ink)">
            <IconChevronLeft />
          </a>
          <h1 class="t15" style="font-weight:600">{l ? "Edit link" : "Add link"}</h1>
          <span style="width:44px" aria-hidden="true" />
        </header>
        <main class="stack" style="padding:20px 20px 32px;gap:28px">
          <form action={action} method="post" class="stack" style="gap:16px;margin:0">
            <input type="hidden" name="action" value="save" />
            <div class="field">
              <label for="link-title">Title</label>
              <input class="input" id="link-title" name="title" type="text" value={v.title} maxlength={LINK_TITLE_MAX} placeholder="My YouTube" required />
            </div>
            <div class="field">
              <label for="link-url">URL</label>
              <input
                class={`input${props.error ? " bad" : ""}`}
                id="link-url"
                name="url"
                type="text"
                inputmode="url"
                value={v.url}
                placeholder="https://"
                autocomplete="off"
                autocapitalize="off"
                spellcheck={false}
                required
                aria-invalid={props.error ? "true" : undefined}
                aria-describedby={props.error ? "link-url-err" : undefined}
              />
              {props.error && (
                <p class="t12 err-text" id="link-url-err">
                  {props.error}
                </p>
              )}
            </div>
            <button class="btn primary lg">{l ? "Save" : "Add"}</button>
          </form>
          {l && (
            <div class="stack" style="gap:0">
              <form action={action} method="post" style="margin:0" class="hair">
                <input type="hidden" name="action" value={l.hidden ? "show" : "hide"} />
                <button type="submit" class="kv" style="width:100%;border:none;border-bottom:1px solid var(--line);background:transparent;padding:0;color:var(--ink);cursor:pointer;font:inherit;font-size:14px">
                  <span>{l.hidden ? "Show on my page" : "Hide from my page"}</span>
                  <IconChevronRight />
                </button>
              </form>
              <form action={action} method="post" style="margin:0">
                <input type="hidden" name="action" value="delete" />
                <button type="submit" class="kv" style="width:100%;border:none;border-bottom:1px solid var(--line);background:transparent;padding:0;color:#C62828;cursor:pointer;font:inherit;font-size:14px">
                  <span>Delete link</span>
                </button>
              </form>
            </div>
          )}
        </main>
      </div>
    </Layout>
  );
}

/** 公開ページのリンクのボタン（プロフィールのすぐ下）。押された回数だけ数える（行き先は変えない） */
export function PublicLinks(props: { links: ProfileLink[] }) {
  if (props.links.length === 0) return null;
  return (
    <nav class="stack" aria-label="Links" style="padding:24px 20px 0;gap:10px">
      {props.links.map((l) => (
        <a
          href={l.url}
          data-click={`l:${l.id}`}
          target="_blank"
          rel="noopener"
          class="row"
          style="min-height:54px;padding:8px 18px;border:1px solid var(--ink);border-radius:14px;justify-content:center;text-align:center;text-decoration:none;color:var(--ink);font-size:15px;font-weight:600;line-height:1.3;word-break:break-word"
        >
          {l.title}
        </a>
      ))}
    </nav>
  );
}
