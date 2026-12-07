import { IconInstagramGlyph, IconShare } from "./icons";
import type { Child } from "hono/jsx";
import { Layout } from "./layout";
import { LegalLinks } from "./legal";
import { PublicLinks } from "./links";
import type { ProfileLink } from "../lib/links";

export type ProfileInfluencer = { handle: string; display_name: string | null; bio: string | null; avatar_url: string | null; theme: string; ig_username: string | null };
export type ProfileProduct = { id: string; provider: string; title: string; price: number | null; image_url: string | null; affiliate_url: string };
export type ProfilePost = {
  id: string;
  first_sentence: string | null;
  permalink: string | null;
  posted_at: string;
  thumbnail_url?: string | null;
  products: ProfileProduct[];
};

const yen = (n: number | null) => (n == null ? "" : `¥${n.toLocaleString("ja-JP")}`);
const dateJa = (iso: string) => new Date(iso).toLocaleDateString("ja-JP", { month: "long", day: "numeric", timeZone: "Asia/Tokyo" });

/** トップページ（サービス紹介） */
export function LandingPage(props: { loggedIn?: boolean } = {}) {
  return (
    <Layout title="Creator Shoten · クリエーターショップ" description="Instagramの投稿から、商品リンク付きのプロフィールページを自動で作ります。">
      <main class="frame" style="padding:24px 24px 32px;gap:32px">
        <div class="wordmark">Creator Shoten</div>
        <div class="stack" style="gap:12px;margin-top:40px">
          <h1 style="font-size:34px;font-weight:700;line-height:1.1;letter-spacing:-0.03em">
            Create once.
            <br />
            Earn again and again.
          </h1>
          <p class="t15 sub" style="line-height:1.55">
            Instagramに投稿するだけで、キャプションの一言目から商品を見つけ、アフィリエイトリンク付きのページに載せます。
          </p>
        </div>
        <div class="stack" style="margin-top:auto;gap:12px">
          {props.loggedIn ? (
            <a class="btn primary lg" href="/admin">Open dashboard</a>
          ) : (
            <>
              <a class="btn primary lg" href="/admin">Get started</a>
              <a class="btn lg" href="/admin">Log in</a>
            </>
          )}
        </div>
        <footer>
          <LegalLinks />
        </footer>
      </main>
    </Layout>
  );
}

function ProductLink(props: { p: ProfileProduct }) {
  const p = props.p;
  if (p.provider === "amazon") return <AmazonLink p={p} />;
  // affiliate_url はAPIが返したものをそのまま使う（短縮・リダイレクト・改変をしない）
  return (
    <a href={p.affiliate_url} data-click={p.id} target="_blank" rel="sponsored noopener" class="card row" style="gap:12px;text-decoration:none;padding:10px">
      {p.image_url ? (
        <img src={p.image_url} alt="" loading="lazy" style="width:64px;height:64px;flex-shrink:0;border-radius:8px;object-fit:cover;background:var(--panel)" />
      ) : (
        <div style="width:64px;height:64px;flex-shrink:0;border-radius:8px;background:var(--panel)" />
      )}
      <div class="stack" style="flex:1;min-width:0;gap:4px">
        <div class="t14" style="font-weight:600;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">{p.title}</div>
        <div class="t13 sub">
          {yen(p.price)}
          {p.provider === "rakuten" ? " · 楽天市場" : ""}
        </div>
      </div>
      <span class="btn sm primary" style="flex-shrink:0">Shop</span>
    </a>
  );
}

/** Amazonの検索リンク（商品名でAmazonを検索する。title は検索する言葉） */
function AmazonLink(props: { p: ProfileProduct }) {
  return (
    <a href={props.p.affiliate_url} data-click={props.p.id} target="_blank" rel="sponsored noopener" class="card row" style="gap:12px;text-decoration:none;padding:10px 10px 10px 14px">
      <div class="stack" style="flex:1;min-width:0;gap:4px">
        <div class="t14" style="font-weight:600;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">{props.p.title}</div>
        <div class="t13 sub">Amazonで探す</div>
      </div>
      <span class="btn sm" style="flex-shrink:0">Amazon</span>
    </a>
  );
}

/**
 * 商品リンクが押されたら、どのリンクかだけをこちらに知らせる（Insights のクリック数）。
 * リンクの行き先は変えず、移動も止めない（sendBeacon はページを離れても届く）。
 */
const CLICK_JS = `(function(){function send(e){if(e.button>1)return;var a=e.target.closest&&e.target.closest('a[data-click]');if(!a)return;var b=new URLSearchParams({p:a.dataset.click});try{if(navigator.sendBeacon&&navigator.sendBeacon('/api/click',b))return}catch(_){}fetch('/api/click',{method:'POST',body:b,keepalive:true}).catch(function(){})}document.addEventListener('click',send);document.addEventListener('auxclick',send)})();`;

/**
 * ページが開かれたら、訪問元を数えるための情報だけを送る（Insights の訪問元）。
 * URLの目印（?from= / utm_source=）は数えたあとアドレスバーから消し、そのまま共有されても次の人の訪問元が混ざらないようにする。
 */
const VIEW_JS = `(function(){var h=document.currentScript.dataset.h,u=new URL(location.href),q=u.searchParams,f=q.get('from')||q.get('utm_source')||'';var b=new URLSearchParams({h:h,f:f,r:document.referrer});try{if(!(navigator.sendBeacon&&navigator.sendBeacon('/api/view',b)))fetch('/api/view',{method:'POST',body:b,keepalive:true}).catch(function(){})}catch(_){}var ks=['from','utm_source','utm_medium','utm_campaign','utm_content','utm_term'];if(ks.some(function(k){return q.has(k)})){ks.forEach(function(k){q.delete(k)});var s=q.toString();history.replaceState(null,'',u.pathname+(s?'?'+s:'')+u.hash)}})();`;

/** 8. 公開プロフィール（投稿はリンクカード。サムネイルはInstagramのURLを参照するだけで、画像・動画は保存しない） */
export function ProfilePage(props: { influencer: ProfileInfluencer; posts: ProfilePost[]; url: string; amazonAssociate?: boolean; links?: ProfileLink[]; showPicks?: boolean }) {
  const inf = props.influencer;
  const name = inf.display_name || inf.handle;
  // Picks は個別の商品だけ（Amazonの検索リンクは画像も価格も無いので投稿の下にだけ出す）
  const picks = props.posts.flatMap((p) => p.products).filter((p) => p.provider !== "amazon");
  return (
    <Layout title={`${name} · Creator Shoten`} description={inf.bio ?? `${name}のおすすめ`} theme={inf.theme}>
      <div class="frame">
        <header class="row" style="height:56px;padding:0 12px;justify-content:space-between">
          <span class="soon-tag" title="このページには広告が含まれます">PR</span>
          <button
            id="share"
            aria-label="Share"
            data-url={props.url}
            style="width:44px;height:44px;border:none;background:transparent;display:flex;align-items:center;justify-content:center;color:var(--ink);cursor:pointer"
          >
            <IconShare />
          </button>
        </header>
        <div class="stack" style="padding:8px 24px 0;align-items:center;gap:14px;text-align:center">
          {inf.avatar_url ? (
            <img src={inf.avatar_url} alt={name} style="width:112px;height:112px;border-radius:50%;object-fit:cover;display:block" />
          ) : (
            <div style="width:112px;height:112px;border-radius:50%;background:var(--ph)" />
          )}
          <div class="stack" style="gap:8px;align-items:center">
            <h1 style="font-size:28px;font-weight:700;line-height:1.1;letter-spacing:-0.03em">{name}</h1>
            {inf.bio && <p style="max-width:300px;font-size:15px;line-height:1.5;color:var(--body);white-space:pre-line">{inf.bio}</p>}
          </div>
          <SocialLinks links={socialLinks(inf)} />
        </div>
        {/* 本人が自由に置いたリンク（lit.link のようなボタン）。投稿より上 */}
        <PublicLinks links={props.links ?? []} />
        <div style="margin:28px 20px 0;height:1px;background:var(--line)" />

        <div class="stack" style="padding:24px 20px 0;gap:28px">
          {props.posts.length === 0 && <p class="t14 sub" style="text-align:center">まだ投稿がありません。</p>}
          {props.posts.map((post) => (
            <article class="stack" style="gap:10px">
              <div class="eyebrow sm">Instagram · {dateJa(post.posted_at)}</div>
              <div style="font-size:19px;font-weight:700;line-height:1.3;letter-spacing:-0.01em">{post.first_sentence || "Instagramの投稿"}</div>
              {post.products.map((p) => (
                <ProductLink p={p} />
              ))}
              {post.permalink && <PostCard permalink={post.permalink} thumbnail={post.thumbnail_url ?? null} />}
            </article>
          ))}
        </div>

        {props.showPicks !== false && picks.length > 0 && (
          <div class="stack" id="picks" style="margin-top:40px;padding:28px 20px;background:var(--panel);gap:16px">
            <div class="between">
              <h2 style="font-size:20px;font-weight:700;letter-spacing:-0.02em">Picks</h2>
              <span class="t13" style="color:var(--body)">{picks.length} items</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">
              {picks.slice(0, 12).map((p) => (
                <a href={p.affiliate_url} data-click={p.id} target="_blank" rel="sponsored noopener" class="stack" style="gap:6px;text-decoration:none;color:var(--ink)">
                  {p.image_url ? (
                    <img src={p.image_url} alt="" loading="lazy" style="width:100%;aspect-ratio:1;object-fit:cover;display:block;background:var(--bg)" />
                  ) : (
                    <div style="width:100%;aspect-ratio:1;background:var(--bg)" />
                  )}
                  <div style="font-size:13px;font-weight:600;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">{p.title}</div>
                  <div class="t12 sub">{yen(p.price)}</div>
                </a>
              ))}
            </div>
          </div>
        )}

        <footer class="stack t12 sub" style="margin-top:auto;padding:24px 20px 32px;gap:8px;line-height:1.5">
          <div>このページの商品リンクには広告（アフィリエイトリンク）が含まれます。リンクから購入されると、{name}に紹介料が支払われることがあります。</div>
          {/* Amazonアソシエイト・プログラム運営規約で定められた表示 */}
          {props.amazonAssociate && <div>Amazonのアソシエイトとして、{name}は適格販売により収入を得ています。</div>}
          <div>
            Made with <a href="/">Creator Shoten</a>
          </div>
          <LegalLinks />
        </footer>
      </div>
      <script dangerouslySetInnerHTML={{ __html: CLICK_JS }} />
      <script data-h={inf.handle} dangerouslySetInnerHTML={{ __html: VIEW_JS }} />
      <script
        dangerouslySetInnerHTML={{
          __html: `document.getElementById('share').addEventListener('click',function(e){var u=e.currentTarget.dataset.url;if(navigator.share){navigator.share({url:u,title:document.title}).catch(function(){})}else{navigator.clipboard.writeText(u)}});`,
        }}
      />
    </Layout>
  );
}

type SocialLink = { network: string; href: string; label: string; icon: Child };

/** プロフィール上部に並べるSNSアカウント。ネットワークを増やすときはここに足す */
function socialLinks(inf: ProfileInfluencer): SocialLink[] {
  const links: SocialLink[] = [];
  if (inf.ig_username) {
    links.push({
      network: "instagram",
      href: `https://www.instagram.com/${inf.ig_username}/`,
      label: `Instagram（@${inf.ig_username}）`,
      icon: <IconInstagramGlyph />,
    });
  }
  return links;
}

/**
 * SNSアイコンのリンク列。タップ領域は48px、グリフは30px（Instagramの最小29px以上）。
 * 隣のアイコン・文字とはグリフの半分（15px）以上離す（ブランドガイドラインのクリアスペース）。
 */
function SocialLinks({ links }: { links: SocialLink[] }) {
  if (links.length === 0) return null;
  return (
    <ul class="row" aria-label="SNS" style="list-style:none;margin:0;padding:0;gap:12px;justify-content:center">
      {links.map((l) => (
        <li>
          <a
            href={l.href}
            target="_blank"
            rel="noopener"
            aria-label={l.label}
            title={l.label}
            data-social={l.network}
            style="width:48px;height:48px;display:flex;align-items:center;justify-content:center;color:var(--ink);border-radius:50%"
          >
            {l.icon}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Instagramの投稿へのリンクカード。サムネイルはInstagramのURLをそのまま参照する（保存しない） */
function PostCard({ permalink, thumbnail }: { permalink: string; thumbnail: string | null }) {
  return (
    <a
      class="post-card"
      href={permalink}
      target="_blank"
      rel="noopener"
      style="display:block;border:1px solid var(--line);border-radius:14px;overflow:hidden;color:inherit;text-decoration:none"
    >
      {thumbnail && (
        <img
          src={thumbnail}
          alt=""
          loading="lazy"
          referrerpolicy="no-referrer"
          onerror="this.remove()"
          style="display:block;width:100%;aspect-ratio:1/1;object-fit:cover;background:var(--ph)"
        />
      )}
      <div class="stack" style="gap:2px;padding:12px 14px">
        <span class="t13 sub">instagram.com</span>
        <span style="font-size:15px;font-weight:600">Instagramで投稿を見る</span>
      </div>
    </a>
  );
}
