/**
 * 自由に置くリンクと、並べ替え・上に固定の画面パーツ。
 * 並べ替えはスマホで押しやすい上下の矢印ボタン（押すと1つずつ動く）。ドラッグは使わない。
 */
import type { ProfileLink } from "../lib/links";
import { LINK_TITLE_MAX, shortHost } from "../lib/links";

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
export function MoveButtons(props: { action: string; first: boolean; last: boolean; label: string }) {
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

/** 開いたタブ（?from=）を引き継ぐための末尾 */
export const fromQuery = (from?: string, lead = "?") => (from ? `${lead}from=${encodeURIComponent(from)}` : "");

/** 入力欄を開いたまま出し直すとき（入力エラー、JSなしで ?edit= を開いたとき）の中身 */
export type LinkEditing = { id: string; values?: { title: string; url: string }; error?: string };

/**
 * リンクの題名とURLの入力欄。追加（id="new"）も編集も同じ形で、行のその場に開く。
 * 編集のときは Save の下に「隠す・表示」と「削除」を置く
 */
function LinkEditor(props: { link?: ProfileLink; editing?: LinkEditing; from?: string }) {
  const l = props.link;
  const key = l?.id ?? "new";
  const open = props.editing?.id === key;
  const v = (open && props.editing?.values) || { title: l?.title ?? "", url: l?.url ?? "" };
  const error = open ? props.editing?.error : undefined;
  const q = fromQuery(props.from);
  const action = l ? `/admin/links/${l.id}${q}` : `/admin/links${q}`;
  const errId = `link-${key}-err`;
  return (
    <form action={action} method="post" class="stack link-edit" style="gap:12px;margin:0" data-editor hidden={!open}>
      <div class="field">
        <label for={`link-${key}-title`}>Title</label>
        <input class="input" id={`link-${key}-title`} name="title" type="text" value={v.title} maxlength={LINK_TITLE_MAX} placeholder="My YouTube" />
      </div>
      <div class="field">
        <label for={`link-${key}-url`}>URL</label>
        <input
          class={`input${error ? " bad" : ""}`}
          id={`link-${key}-url`}
          name="url"
          type="text"
          inputmode="url"
          value={v.url}
          placeholder="https://"
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          required
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? errId : undefined}
          // 入力エラーで出し直したページは上から始まるので、入力欄にスクロールして合わせる
          autofocus={error ? true : undefined}
        />
        {error && (
          <p class="t12 err-text" id={errId}>
            {error}
          </p>
        )}
      </div>
      <div class="row" style="justify-content:flex-end;gap:8px">
        <a class="btn sm" href={`/admin/profile${q}#links`} data-cancel>
          Cancel
        </a>
        {/* Enter で送ると最初のボタン（Save）が押される */}
        <button class="btn sm primary" name="action" value="save">
          {l ? "Save" : "Add"}
        </button>
      </div>
      {l && (
        <div class="row" style="justify-content:space-between;gap:8px">
          <button class="link-act" name="action" value={l.hidden ? "show" : "hide"} formnovalidate>
            {l.hidden ? "Show on my page" : "Hide from my page"}
          </button>
          <button class="link-act" name="action" value="delete" formnovalidate style="color:#C62828">
            Delete link
          </button>
        </div>
      )}
    </form>
  );
}

const LINKS_CSS = `
.link-item{border-bottom:1px solid var(--line)}
.link-edit{padding:4px 0 16px}
.link-act{border:none;background:none;padding:8px 0;min-height:36px;font:inherit;font-size:13px;color:var(--sub);cursor:pointer}
`;

/** 行を押すと入力欄に切り替え、Cancel で元の値に戻して閉じる（ページは読み込み直さない）。開くのは一度に1つ */
const LINKS_JS = `(function(){
var boxes=[].slice.call(document.querySelectorAll('[data-link]'));
function show(box,open){box.querySelectorAll('[data-view]').forEach(function(v){v.hidden=open});box.querySelector('[data-editor]').hidden=!open}
function reset(box){box.querySelectorAll('[data-editor] input').forEach(function(i){i.value=i.defaultValue})}
boxes.forEach(function(box){
var inp=box.querySelector('[data-editor] input');
box.querySelector('[data-edit]').addEventListener('click',function(e){e.preventDefault();boxes.forEach(function(b){if(b!==box&&!b.querySelector('[aria-invalid]')){reset(b);show(b,false)}});show(box,true);inp.focus()});
box.querySelector('[data-cancel]').addEventListener('click',function(e){if(box.querySelector('[aria-invalid]'))return;e.preventDefault();reset(box);show(box,false)});
});
})();`;

/** プロフィール編集の「Links」: 公開ページの上に出るボタンの一覧。追加も編集もこの場で開く入力欄で行い、矢印で並べ替え */
export function LinksSection(props: { links: ProfileLink[]; from?: string; editing?: LinkEditing }) {
  const n = props.links.length;
  const q = fromQuery(props.from);
  const editHref = (id: string) => `/admin/profile?edit=${id}${fromQuery(props.from, "&")}#links`;
  const addOpen = props.editing?.id === "new";
  return (
    <div class="stack" id="links">
      <style dangerouslySetInnerHTML={{ __html: LINKS_CSS }} />
      {/* 追加の入力欄は見出しのすぐ下に開く（足したリンクはいちばん上に入るので） */}
      <div class="stack" data-link>
        <div class="between" style="align-items:center;margin-bottom:4px">
          <h2 class="h2">Links</h2>
          <a class="btn sm" href={editHref("new")} data-edit data-view hidden={addOpen}>
            Add link
          </a>
        </div>
        <LinkEditor editing={props.editing} from={props.from} />
      </div>
      {n === 0 && (
        <p class="t14 sub" style="padding:10px 0;line-height:1.5">
          Add buttons for your YouTube, blog, shop or anything else. They show at the top of your page.
        </p>
      )}
      {props.links.map((l, i) => {
        const open = props.editing?.id === l.id;
        return (
          <div class="link-item" id={`link-${l.id}`} data-link>
            <div class="row" style="gap:10px;padding:10px 0" data-view hidden={open}>
              <a href={editHref(l.id)} data-edit class="stack" style="flex:1;min-width:0;gap:2px;text-decoration:none;color:var(--ink);min-height:40px;justify-content:center">
                <div style={`font-size:15px;font-weight:600;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap${l.hidden ? ";color:var(--sub)" : ""}`}>{l.title}</div>
                <div class="t13 sub" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                  {l.hidden ? "Hidden · " : ""}
                  {shortHost(l.url)}
                </div>
              </a>
              {n > 1 && <MoveButtons action={`/admin/links/${l.id}/move${q}`} first={i === 0} last={i === n - 1} label={l.title} />}
            </div>
            <LinkEditor link={l} editing={props.editing} from={props.from} />
          </div>
        );
      })}
      <script dangerouslySetInnerHTML={{ __html: LINKS_JS }} />
    </div>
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
