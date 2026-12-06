import type { Child } from "hono/jsx";
import { Layout } from "./layout";

/**
 * プライバシーポリシー・利用規約・データ削除の案内（Metaのアプリ審査に登録する固定URL）。
 * 内容はコードの実際の動きに合わせてある。保存するデータや送り先を変えたら、ここも直すこと。
 *
 * 運営者情報は https://synome.jp の会社概要から。
 */
export type Lang = "ja" | "en";

export const OPERATOR = {
  ja: {
    name: "Synome株式会社",
    address: "〒231-0027 神奈川県横浜市中区扇町1丁目1-25 キンガビル",
    email: "info@synome.jp",
    court: "横浜地方裁判所",
    effective: "2026年12月6日",
  },
  en: {
    name: "Synome Inc.",
    address: "Kinga Building, 1-1-25 Ogimachi, Naka-ku, Yokohama, Kanagawa 231-0027, Japan",
    email: "info@synome.jp",
    court: "The Yokohama District Court",
    effective: "December 6, 2026",
  },
};

const SERVICE = { ja: "クリエーターショップ（Creator Shoten）", en: "Creator Shoten (クリエーターショップ)" };

type Section = { h: string; p?: string[]; ul?: string[] };

/** "[文字](URL)" だけをリンクにする小さな変換 */
function rich(text: string): Child[] {
  const out: Child[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const external = /^https?:/.test(m[2]);
    out.push(
      <a href={m[2]} {...(external ? { target: "_blank", rel: "noopener" } : {})}>
        {m[1]}
      </a>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const LEGAL_CSS = `
.legal{max-width:720px;margin:0 auto;padding:24px 22px 40px;line-height:1.75;font-size:15px;color:var(--body)}
.legal h1{font-size:26px;line-height:1.3;color:var(--ink);letter-spacing:-0.02em;margin:28px 0 6px}
.legal h2{font-size:17px;color:var(--ink);margin:30px 0 8px}
.legal p{margin:0 0 10px}
.legal ul{margin:0 0 10px;padding-left:1.3em}
.legal li{margin:4px 0}
.legal .meta{font-size:13px;color:var(--sub)}
.legal .box{background:var(--panel);border-radius:12px;padding:14px 16px;margin:16px 0}
`;

function LegalShell(props: { lang: Lang; path: string; title: string; children: Child }) {
  const other = props.lang === "ja" ? { href: `${props.path}?lang=en`, label: "English" } : { href: props.path, label: "日本語" };
  return (
    <Layout title={`${props.title} · Creator Shoten`}>
      <style dangerouslySetInnerHTML={{ __html: LEGAL_CSS }} />
      <div class="legal" lang={props.lang}>
        <div class="row" style="justify-content:space-between">
          <a class="wordmark" href="/" style="color:var(--ink)">
            Creator Shoten
          </a>
          <a class="t13" href={other.href} hreflang={props.lang === "ja" ? "en" : "ja"}>
            {other.label}
          </a>
        </div>
        <h1>{props.title}</h1>
        {props.children}
        <LegalLinks lang={props.lang} />
      </div>
    </Layout>
  );
}

function Sections(props: { sections: Section[] }) {
  return (
    <>
      {props.sections.map((s) => (
        <section>
          {s.h && <h2>{s.h}</h2>}
          {s.p?.map((t) => (
            <p>{rich(t)}</p>
          ))}
          {s.ul && (
            <ul>
              {s.ul.map((t) => (
                <li>{rich(t)}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}

/** フッターに置く規約類へのリンク */
export function LegalLinks(props: { lang?: Lang }) {
  const en = props.lang === "en";
  const q = en ? "?lang=en" : "";
  return (
    <nav aria-label={en ? "Legal" : "規約とポリシー"} class="row t12 sub" style="gap:14px;flex-wrap:wrap;margin-top:24px">
      <a href={`/privacy${q}`}>{en ? "Privacy Policy" : "プライバシーポリシー"}</a>
      <a href={`/terms${q}`}>{en ? "Terms of Service" : "利用規約"}</a>
      <a href={`/data-deletion${q}`}>{en ? "Data deletion" : "データ削除"}</a>
    </nav>
  );
}

// ---------------------------------------------------------------- プライバシーポリシー

function privacyJa(): Section[] {
  const o = OPERATOR.ja;
  return [
    {
      h: "1. はじめに",
      p: [
        `${o.name}（以下「運営者」）は、${SERVICE.ja}（以下「本サービス」）における利用者の情報の取り扱いを、このプライバシーポリシーで定めます。本サービスは、インフルエンサーのInstagram投稿を読み取り、紹介している商品を特定して、アフィリエイトリンク付きのプロフィールページを作るサービスです。`,
        "このポリシーでは、Instagramアカウントを連携して本サービスを使う方を「利用者」、利用者の公開プロフィールページを見る方を「閲覧者」と呼びます。",
      ],
    },
    {
      h: "2. 取得する情報",
      p: ["(1) Instagramとの連携で取得する情報（Metaを通じて、利用者が許可した範囲のみ）"],
      ul: [
        "InstagramアカウントのID、ユーザー名、表示名、プロフィール画像のURL",
        "アクセストークン（本サービスが利用者の投稿を読み取るためのもの）",
        "Facebookのアプリ用ユーザーID（Metaからのデータ削除依頼に対応するため。取得できた場合のみ）",
        "利用者自身の投稿の、メディアID、種類（画像・動画など）、キャプション、投稿へのリンク、投稿日時、サムネイル画像のURL",
        "画像や動画のファイルそのものはダウンロード・保存しません。サムネイルは画像の保存場所（URL）だけを持ち、表示のたびにInstagramから読み込みます",
        "フォロワー、ほかの人の投稿、ダイレクトメッセージ、コメントは取得しません",
      ],
    },
    {
      h: "",
      p: ["(2) 利用者が入力する情報"],
      ul: ["公開ページの表示名、自己紹介、テーマ", "楽天アフィリエイトID"],
    },
    {
      h: "",
      p: ["(3) 本サービスが作る情報"],
      ul: [
        "キャプションの一言目（最初の一文）",
        "AIが一言目から読み取った商品の情報（ブランド、商品名、色や型番など）と、その確からしさ（確信度）",
        "楽天市場の商品候補（商品名、価格、商品画像のURL、商品ページとアフィリエイトリンクのURL）",
        "各投稿の公開状態（公開・確認待ち・非表示など）",
      ],
    },
    {
      h: "",
      p: ["(4) その他"],
      ul: [
        "ブラウザ通知をオンにした場合：通知を届けるためにブラウザが発行する宛先情報",
        "ログイン状態を保つためのCookie。広告やアクセス解析のためのCookieは使いません",
        "サーバーの処理上記録されるIPアドレス、ブラウザの種類、アクセス日時、エラーの内容などの技術情報",
      ],
    },
    {
      h: "",
      p: [
        "閲覧者について、本サービスは氏名や連絡先などの情報を取得せず、アクセス解析ツールも使っていません。ただし、上記の技術情報はサーバーの処理上記録されます。",
        "公開ページが開かれたときと商品リンクが押されたときは、どこから来たか（Instagram、検索などの大まかな分類）とどのリンクが押されたかを、日ごとの回数として記録し、利用者が管理画面で見られるようにします。この記録には、IPアドレスやCookie、来る前のページのURLなど閲覧者を見分ける情報は含めません。",
      ],
    },
    {
      h: "3. 利用目的",
      ul: [
        "利用者の公開プロフィールページを作り、表示するため",
        "投稿で紹介している商品を特定し、利用者のアフィリエイトIDでリンクを作るため",
        "新しい投稿を取り込んだときに、リンクした商品が合っているか利用者に確認をお願いする通知を送るため",
        "ログイン状態の維持、お問い合わせへの対応のため",
        "不正利用の防止、障害の調査、本サービスの改善のため",
      ],
      p: ["Instagramから取得した情報を、広告の配信や、第三者への販売・提供の目的で使うことはありません。"],
    },
    {
      h: "4. 外部サービスへの送信・委託",
      p: ["本サービスは、次の外部サービスを使っています。各サービスには、目的に必要な範囲の情報だけを送ります。"],
      ul: [
        "Meta Platforms, Inc.：Instagramとの連携のため、利用者の許可にもとづいてプロフィールと投稿の情報を取得します。",
        "Anthropic, PBC（米国）：AIで投稿の商品を特定するため、キャプションの一言目、ハッシュタグ、メンションと、楽天市場の商品候補の名前・価格を送ります。キャプションの全文、画像、利用者のアカウント情報は送りません。[Anthropicのプライバシーポリシー](https://www.anthropic.com/legal/privacy)",
        "楽天グループ株式会社：商品を検索するため、AIが読み取った検索語と、利用者の楽天アフィリエイトIDを送ります。[楽天グループの個人情報保護方針](https://corp.rakuten.co.jp/privacy/)",
        "Cloudflare, Inc.（米国）：本サービスの運用基盤として使っています。上記の情報はCloudflareの設備に保存されます。",
        "ブラウザ提供元の通知サービス（Google、Apple、Mozillaなど）：通知をオンにした利用者に、暗号化した通知を届けるために使います。",
        "Google LLC（米国）：画面の文字表示のためにGoogleのフォント配信を使っており、その際にIPアドレスなどがGoogleに送られます。",
      ],
    },
    {
      h: "",
      p: ["上記のほか、法令にもとづく場合を除き、利用者の同意なく個人情報を第三者に提供しません。"],
    },
    {
      h: "5. 外国にある第三者への提供",
      p: [
        "上記のAnthropic、Cloudflare、Meta、Googleは米国の事業者で、情報は米国などの国外のサーバーで処理されることがあります。米国の個人情報保護制度については、[個人情報保護委員会の資料](https://www.ppc.go.jp/personalinfo/legal/kaiseihogohou/#gaikoku)をご覧ください。各事業者は、それぞれのプライバシーポリシーにもとづいて情報を保護する措置をとっています。",
      ],
    },
    {
      h: "6. 公開される情報",
      p: [
        "利用者の公開プロフィールページ（例：/ユーザー名）は、誰でも見ることができます。ページには、表示名、自己紹介、プロフィール画像、公開状態の投稿の一言目・サムネイル・Instagramの投稿へのリンク、商品リンクが表示されます。",
        "AIによる商品の判定が十分に確かな投稿は自動で公開され、それ以外の投稿は利用者が管理画面で確認してから公開します。公開した投稿は、管理画面からいつでも非表示にできます。",
      ],
    },
    {
      h: "7. アフィリエイトリンクについて",
      p: [
        "公開ページの商品リンクは、楽天アフィリエイトの広告リンクです。ページには広告であることを表示しています。閲覧者がリンクから楽天市場で購入すると、利用者（利用者がアフィリエイトIDを登録していない場合は運営者）に紹介料が支払われることがあります。",
        "リンクをクリックすると楽天市場のサイトに移動し、楽天グループがCookieなどで情報を取得します。その取り扱いは楽天グループのポリシーに従います。",
      ],
    },
    {
      h: "8. 保存期間",
      ul: [
        "利用者の情報は、Instagramの連携を続けている間保存します。",
        "利用者が管理画面で連携解除とデータ削除を行った場合、またはMetaの設定から本サービスを外した場合、データベースからただちに削除します。",
        "サーバーの技術ログは、一定期間が過ぎると自動で消えます。",
        "削除を受け付けた記録（確認コード、日時、削除件数のみ。個人を特定できる情報は含みません）は残ります。",
      ],
    },
    {
      h: "9. 連携の解除とデータの削除",
      p: ["方法は[データ削除の案内](/data-deletion)にまとめています。"],
    },
    {
      h: "10. 安全管理",
      p: [
        "通信の暗号化、本人確認、本人以外がデータを見たり変えたりできないアクセス制限など、情報を守るための措置をとっています。",
      ],
    },
    {
      h: "11. 開示・訂正・利用停止などのご請求",
      p: [`ご自身の情報の開示、訂正、利用停止、削除などをご希望の場合は、下記の連絡先までご連絡ください。ご本人であることを確認したうえで、法令に従って対応します。`],
    },
    {
      h: "12. 未成年の方の利用",
      p: ["18歳未満の方は、保護者の同意を得てから本サービスを利用してください。"],
    },
    {
      h: "13. このポリシーの変更",
      p: ["このポリシーを変更するときは、本ページで変更内容と施行日をお知らせします。重要な変更は、管理画面などでもお知らせします。"],
    },
    {
      h: "14. お問い合わせ",
      ul: [`運営者：${o.name}`, `所在地：${o.address}`, `メール：${o.email}`],
    },
  ];
}

function privacyEn(): Section[] {
  const o = OPERATOR.en;
  return [
    {
      h: "1. Introduction",
      p: [
        `This Privacy Policy explains how ${o.name} ("we") handles information in ${SERVICE.en} (the "Service"). The Service reads an influencer's Instagram posts, identifies the product mentioned in each post, and builds a public profile page with affiliate links.`,
        `"Users" are people who connect their Instagram account to the Service. "Visitors" are people who view a user's public profile page.`,
      ],
    },
    {
      h: "2. Information we collect",
      p: ["(1) From Instagram, through Meta, only within the permissions the user grants:"],
      ul: [
        "Instagram account ID, username, display name and profile picture URL",
        "An access token, used to read the user's own posts",
        "The app-scoped Facebook user ID, when available, so we can act on data deletion requests from Meta",
        "For the user's own posts: media ID, media type, caption, post link, timestamp and thumbnail location",
        "We do not download or store image or video files. We keep only the thumbnail's location (URL), and the image is loaded from Instagram each time it is shown",
        "We do not collect followers, other people's posts, direct messages or comments",
      ],
    },
    {
      h: "",
      p: ["(2) Information the user enters"],
      ul: ["Display name, bio and page theme", "Rakuten affiliate ID"],
    },
    {
      h: "",
      p: ["(3) Information the Service generates"],
      ul: [
        "The first sentence of each caption",
        "Product details read from that sentence by AI (brand, product name, color or model) and a confidence score",
        "Rakuten Ichiba product candidates (title, price, image URL, product URL and affiliate URL)",
        "The status of each post (published, waiting for review, hidden, etc.)",
      ],
    },
    {
      h: "",
      p: ["(4) Other"],
      ul: [
        "If the user turns on browser notifications: the delivery details issued by the browser",
        "A login cookie. We do not use advertising or analytics cookies",
        "Technical data recorded by our servers, such as IP address, browser type, access time and error details",
      ],
    },
    {
      h: "",
      p: [
        "We do not collect names or contact details of visitors and do not use analytics tools. Technical data is still recorded by our servers.",
        "When a profile page is opened or a product link on it is clicked, we record where the visitor came from (a broad category such as Instagram or search) and which link was clicked, as daily counts the user can see in the dashboard. This record does not include anything that identifies the visitor, such as IP address, cookies or the URL of the previous page.",
      ],
    },
    {
      h: "3. How we use information",
      ul: [
        "To build and show the user's public profile page",
        "To identify products in posts and create links with the user's affiliate ID",
        "To send the user a notification asking them to confirm the matched product when new posts are imported",
        "To keep the user logged in and to answer inquiries",
        "To prevent abuse, investigate problems and improve the Service",
      ],
      p: ["We do not use information obtained from Instagram for advertising, and we do not sell it or share it with third parties for their own purposes."],
    },
    {
      h: "4. Third-party services",
      p: ["We use the following services and send each only what it needs:"],
      ul: [
        "Meta Platforms, Inc.: to connect Instagram and read the user's profile and posts with their permission.",
        "Anthropic, PBC (United States): to identify products with AI, we send the first sentence of the caption, its hashtags and mentions, and the names and prices of Rakuten product candidates. We do not send the full caption, images or account details. [Anthropic Privacy Policy](https://www.anthropic.com/legal/privacy)",
        "Rakuten Group, Inc.: to search for products, we send search keywords read by AI and the user's Rakuten affiliate ID. [Rakuten Privacy Policy](https://corp.rakuten.co.jp/privacy/en/)",
        "Cloudflare, Inc. (United States): our hosting provider, where the information above is stored.",
        "Browser push services (Google, Apple, Mozilla, etc.): deliver encrypted notifications to users who turn them on.",
        "Google LLC (United States): we use Google's font service, which receives the visitor's IP address.",
      ],
    },
    {
      h: "",
      p: ["Except as above or as required by law, we do not share personal information with third parties without consent."],
    },
    {
      h: "5. International transfers",
      p: ["Anthropic, Cloudflare, Meta and Google are based in the United States, and information may be processed outside Japan. Each takes protective measures under its own privacy policy."],
    },
    {
      h: "6. What is public",
      p: [
        "A user's profile page can be viewed by anyone. It shows the display name, bio, profile picture, and, for published posts, the first sentence, thumbnail, link to the Instagram post and product links.",
        "Posts where the AI is confident about the product are published automatically; others are published only after the user reviews them. Users can hide any post at any time.",
      ],
    },
    {
      h: "7. Affiliate links",
      p: [
        "Product links on profile pages are Rakuten affiliate (advertising) links, and pages are labeled as containing ads. When a visitor buys through a link, the user (or us, if the user has not registered an affiliate ID) may receive a commission.",
        "Clicking a link takes the visitor to Rakuten Ichiba, where Rakuten collects information under its own policy.",
      ],
    },
    {
      h: "8. Retention",
      ul: [
        "We keep a user's information while their Instagram account stays connected.",
        "When the user disconnects and deletes their data in the dashboard, or removes the Service in Meta's settings, we delete it from our database immediately.",
        "Server logs are deleted automatically after a limited period.",
        "We keep a record that a deletion was processed (confirmation code, time and count only; no personal information).",
      ],
    },
    {
      h: "9. Disconnecting and deleting data",
      p: ["See [Data deletion instructions](/data-deletion?lang=en)."],
    },
    {
      h: "10. Security",
      p: ["We use encryption in transit, authentication, and access controls so only the user can see or change their data."],
    },
    {
      h: "11. Your rights",
      p: ["To request access to, correction of, or deletion of your information, or to stop its use, contact us below. We will verify your identity and respond as required by law."],
    },
    {
      h: "12. Minors",
      p: ["Users under 18 must have a parent's or guardian's consent."],
    },
    {
      h: "13. Changes",
      p: ["We will post changes and their effective date on this page, and announce important changes in the dashboard."],
    },
    {
      h: "14. Contact",
      ul: [`Operator: ${o.name}`, `Address: ${o.address}`, `Email: ${o.email}`],
    },
  ];
}

export function PrivacyPage(props: { lang: Lang }) {
  const en = props.lang === "en";
  return (
    <LegalShell lang={props.lang} path="/privacy" title={en ? "Privacy Policy" : "プライバシーポリシー"}>
      <p class="meta">{en ? `Effective: ${OPERATOR.en.effective}` : `制定日：${OPERATOR.ja.effective}`}</p>
      <Sections sections={en ? privacyEn() : privacyJa()} />
    </LegalShell>
  );
}

// ---------------------------------------------------------------- 利用規約

function termsJa(): Section[] {
  const o = OPERATOR.ja;
  return [
    {
      h: "第1条（適用）",
      p: [`この利用規約（以下「本規約」）は、${o.name}（以下「運営者」）が提供する${SERVICE.ja}（以下「本サービス」）の利用条件を定めます。本サービスを利用した方（以下「利用者」）は、本規約と[プライバシーポリシー](/privacy)に同意したものとみなします。`],
    },
    {
      h: "第2条（本サービスの内容）",
      ul: [
        "利用者のInstagramアカウントを連携し、利用者自身の投稿のキャプションとリンクを取り込みます。",
        "キャプションの一言目をAIで解析して紹介商品を特定し、楽天市場の商品を検索して、アフィリエイトリンクを作ります。",
        "利用者ごとの公開プロフィールページに、投稿へのリンクと商品リンクを掲載します。",
        "AIによる商品の判定が十分に確かな投稿は自動で公開され、それ以外の投稿は利用者の確認後に公開されます。",
        "新しい投稿を取り込んだとき、利用者が希望すればブラウザ通知で確認をお願いします。",
      ],
    },
    {
      h: "第3条（利用条件）",
      ul: [
        "Instagramのプロアカウント（ビジネスまたはクリエイター）が必要です。",
        "利用者は、Instagram利用規約、Metaのプラットフォーム規約、楽天アフィリエイトの規約を守るものとします。",
        "18歳未満の方は、保護者の同意を得てから利用してください。",
      ],
    },
    {
      h: "第4条（投稿の権利と利用の許諾）",
      ul: [
        "投稿の著作権などの権利は、利用者または正当な権利者に残ります。",
        "利用者は運営者に対し、本サービスの提供に必要な範囲で、投稿のキャプション、一言目、投稿へのリンク、サムネイル（InstagramのURLを参照して表示）を、無償で利用（保存・解析・表示）することを許諾します。この許諾は、データを削除した時点で終わります。",
        "利用者は、取り込まれる投稿について必要な権利を持っていること、第三者の権利を侵害していないことを保証します。",
      ],
    },
    {
      h: "第5条（AIによる商品の特定）",
      p: [
        "商品の特定はAIが自動で行うため、誤った商品が選ばれることがあります。利用者は、公開ページの内容を確認し、誤りがあれば管理画面で修正または非表示にするものとします。公開ページに掲載された内容は、利用者が自身の紹介として掲載するものとして扱います。",
      ],
    },
    {
      h: "第6条（アフィリエイトと広告の表示）",
      ul: [
        "公開ページの商品リンクは広告（アフィリエイトリンク）です。本サービスは、公開ページに広告である旨を表示します。",
        "利用者は、景品表示法（いわゆるステルスマーケティング規制）その他の法令に従い、Instagramの投稿そのものにも必要な広告表示を行うものとします。",
        "紹介料の発生・支払いは、楽天アフィリエイトと利用者の間の契約によります。運営者は紹介料の金額や支払いを保証しません。",
        "利用者がアフィリエイトIDを登録していない場合、運営者のアフィリエイトIDでリンクを作ることがあり、その紹介料は運営者に支払われます。",
      ],
    },
    {
      h: "第7条（料金）",
      p: ["本サービスは、現在無料で提供しています。有料の機能を設ける場合は、事前にお知らせします。"],
    },
    {
      h: "第8条（禁止事項）",
      ul: [
        "法令や公序良俗に反する行為",
        "他人の権利（著作権、商標権、肖像権、プライバシーなど）を侵害する行為",
        "虚偽・誇大な広告、または広告であることを隠す行為",
        "他人のInstagramアカウントを連携する行為",
        "本サービスのサーバーやネットワークに過度な負荷をかける行為、不正アクセス",
        "Instagram、Meta、楽天の規約に違反する行為",
        "その他、運営者が不適切と判断する行為",
      ],
    },
    {
      h: "第9条（利用の停止）",
      p: ["利用者が本規約に違反した場合、運営者は事前の通知なく、公開ページの非表示、利用の停止、データの削除を行うことがあります。"],
    },
    {
      h: "第10条（退会とデータの削除）",
      p: ["利用者は、管理画面の「連携解除とデータ削除」からいつでも退会できます。退会するとデータはただちに削除され、公開ページも表示されなくなります。詳しくは[データ削除の案内](/data-deletion)をご覧ください。"],
    },
    {
      h: "第11条（サービスの変更・中断・終了）",
      p: ["運営者は、事前の通知なく本サービスの内容を変更し、または提供を中断・終了することがあります。InstagramやMeta、楽天などの外部サービスの仕様変更・停止により、機能が使えなくなることがあります。"],
    },
    {
      h: "第12条（免責）",
      ul: [
        "運営者は、本サービスが利用者の特定の目的に合うこと、紹介料が発生すること、商品情報（価格・在庫など）が正確であることを保証しません。",
        "閲覧者と楽天市場の店舗との間の売買について、運営者は責任を負いません。",
        "運営者の責任は、運営者に故意または重大な過失がある場合を除き、直接かつ通常の損害に限られます。ただし、消費者契約法その他の法令でこの制限が認められない場合は、この限りではありません。",
      ],
    },
    {
      h: "第13条（規約の変更）",
      p: ["運営者は、必要に応じて本規約を変更できます。変更後の規約は本ページに掲載した時点から効力を持ち、重要な変更は事前にお知らせします。"],
    },
    {
      h: "第14条（準拠法と管轄）",
      p: [`本規約は日本法に従います。本サービスに関する紛争は、${o.court}を第一審の専属的合意管轄裁判所とします。`],
    },
    {
      h: "お問い合わせ",
      ul: [`運営者：${o.name}`, `所在地：${o.address}`, `メール：${o.email}`],
    },
  ];
}

function termsEn(): Section[] {
  const o = OPERATOR.en;
  return [
    {
      h: "1. Scope",
      p: [`These Terms govern the use of ${SERVICE.en} (the "Service") provided by ${o.name} ("we"). By using the Service you agree to these Terms and our [Privacy Policy](/privacy?lang=en). The Japanese version prevails if the two versions differ.`],
    },
    {
      h: "2. The Service",
      ul: [
        "You connect your Instagram account and we import the captions and links of your own posts.",
        "AI reads the first sentence of each caption to identify the product, searches Rakuten Ichiba, and creates affiliate links.",
        "We show links to your posts and the products on your public profile page.",
        "Posts where the AI is confident about the product are published automatically; others after you review them.",
        "If you opt in, we send a browser notification asking you to confirm new matches.",
      ],
    },
    {
      h: "3. Eligibility",
      ul: [
        "You need an Instagram professional (Business or Creator) account.",
        "You must follow Instagram's Terms of Use, Meta Platform Terms and Rakuten Affiliate terms.",
        "Users under 18 need a parent's or guardian's consent.",
      ],
    },
    {
      h: "4. Your content",
      ul: [
        "You (or the rights holder) keep all rights to your posts.",
        "You grant us a free license to store, analyze and display your captions, first sentences, post links and thumbnails (shown from Instagram's URLs) as needed to provide the Service. The license ends when your data is deleted.",
        "You confirm you have the rights needed for the imported posts and that they do not infringe anyone's rights.",
      ],
    },
    {
      h: "5. AI product matching",
      p: ["Matching is automatic and can be wrong. You are responsible for reviewing your page and correcting or hiding wrong matches in the dashboard. Content on your page is treated as your own recommendation."],
    },
    {
      h: "6. Affiliate links and disclosure",
      ul: [
        "Product links are advertising (affiliate) links, and your page is labeled as containing ads.",
        "You must also disclose advertising in your Instagram posts as required by Japan's Act against Unjustifiable Premiums and Misleading Representations and other laws.",
        "Commissions are governed by your agreement with Rakuten Affiliate. We do not guarantee any amount or payment.",
        "If you have not registered your own affiliate ID, links may use our ID and the commission goes to us.",
      ],
    },
    { h: "7. Fees", p: ["The Service is currently free. We will announce any paid features in advance."] },
    {
      h: "8. Prohibited conduct",
      ul: [
        "Breaking the law or public order",
        "Infringing others' rights (copyright, trademark, publicity, privacy, etc.)",
        "False or exaggerated advertising, or hiding that content is advertising",
        "Connecting someone else's Instagram account",
        "Overloading or gaining unauthorized access to the Service",
        "Violating Instagram, Meta or Rakuten terms",
        "Anything else we reasonably consider inappropriate",
      ],
    },
    { h: "9. Suspension", p: ["If you break these Terms, we may hide your page, suspend your use or delete your data without notice."] },
    {
      h: "10. Leaving and data deletion",
      p: ["You can leave at any time from \"Disconnect and delete data\" in the dashboard. Your data is deleted immediately and your page goes offline. See [Data deletion instructions](/data-deletion?lang=en)."],
    },
    {
      h: "11. Changes to the Service",
      p: ["We may change, suspend or end the Service without notice. Features may stop working if Instagram, Meta, Rakuten or other external services change or stop."],
    },
    {
      h: "12. Disclaimer",
      ul: [
        "We do not guarantee that the Service fits your purpose, that you will earn commissions, or that product information (price, stock, etc.) is accurate.",
        "We are not responsible for purchases between visitors and Rakuten Ichiba shops.",
        "Except for our intent or gross negligence, our liability is limited to direct and ordinary damages, unless the law (including Japan's Consumer Contract Act) does not allow this limit.",
      ],
    },
    { h: "13. Changes to these Terms", p: ["We may change these Terms. Changes take effect when posted here, and we will announce important changes in advance."] },
    { h: "14. Governing law", p: [`These Terms are governed by the laws of Japan. ${o.court} has exclusive jurisdiction in the first instance.`] },
    { h: "Contact", ul: [`Operator: ${o.name}`, `Address: ${o.address}`, `Email: ${o.email}`] },
  ];
}

export function TermsPage(props: { lang: Lang }) {
  const en = props.lang === "en";
  return (
    <LegalShell lang={props.lang} path="/terms" title={en ? "Terms of Service" : "利用規約"}>
      <p class="meta">{en ? `Effective: ${OPERATOR.en.effective}` : `制定日：${OPERATOR.ja.effective}`}</p>
      <Sections sections={en ? termsEn() : termsJa()} />
    </LegalShell>
  );
}

// ---------------------------------------------------------------- データ削除の案内

function deletionJa(): Section[] {
  const o = OPERATOR.ja;
  return [
    {
      h: "方法1：管理画面から削除する（おすすめ）",
      ul: [
        "[管理画面](/admin)にログインします。",
        "「Website」タブのいちばん下にある「連携解除とデータ削除」を開きます。",
        "内容を確認し、チェックを入れて「連携を解除してデータを削除」を押します。",
        "データはただちに削除され、公開ページも表示されなくなります。完了後に確認コードが表示されます。",
      ],
    },
    {
      h: "方法2：Facebookの設定から本サービスを外す",
      ul: [
        "Facebookの「設定とプライバシー」→「設定」→「ビジネス統合」を開きます。",
        "「クリエーターショップ」を選んで削除します。",
        "Metaから本サービスに通知が届き、そのアカウントのデータを自動で削除します。",
      ],
    },
    {
      h: "方法3：メールで依頼する",
      p: [`管理画面にログインできない場合は、${o.email} まで、Instagramのユーザー名を添えてご連絡ください。ご本人であることを確認したうえで削除します。`],
    },
    {
      h: "削除されるデータ",
      ul: [
        "Instagramのアカウント情報（ID、ユーザー名、表示名、プロフィール画像のURL）とアクセストークン",
        "取り込んだ投稿のキャプション、一言目、投稿へのリンク、サムネイルのURL",
        "AIが読み取った商品情報、商品リンク、ページの閲覧数とクリック数",
        "楽天アフィリエイトID、公開ページの設定（表示名・自己紹介・テーマ）",
        "ブラウザ通知の登録情報",
        "公開プロフィールページ",
      ],
    },
    {
      h: "削除されないもの",
      ul: [
        "Instagram上の投稿そのもの（本サービスはInstagramの投稿を変更・削除しません）",
        "楽天アフィリエイトの成果や報酬の記録（楽天グループが管理しています）",
        "委託先の外部サービスが各社のポリシーに従って一定期間保持する処理記録",
        "削除を受け付けた記録（確認コード、日時、件数のみ。個人を特定できる情報は含みません）",
      ],
    },
  ];
}

function deletionEn(): Section[] {
  const o = OPERATOR.en;
  return [
    {
      h: "Option 1: Delete from the dashboard (recommended)",
      ul: [
        "Log in to the [dashboard](/admin).",
        "Open \"Disconnect and delete data\" at the bottom of the Website tab.",
        "Check the confirmation box and press the delete button.",
        "Your data is deleted immediately and your profile page goes offline. A confirmation code is shown when it is done.",
      ],
    },
    {
      h: "Option 2: Remove the app in Facebook settings",
      ul: [
        "In Facebook, open Settings & privacy → Settings → Business integrations.",
        "Select \"クリエーターショップ\" (Creator Shoten) and remove it.",
        "Meta notifies us and we automatically delete the data for that account.",
      ],
    },
    {
      h: "Option 3: Email us",
      p: [`If you cannot log in, email ${o.email} with your Instagram username. We will verify your identity and delete your data.`],
    },
    {
      h: "What is deleted",
      ul: [
        "Instagram account details (ID, username, display name, profile picture URL) and the access token",
        "Imported captions, first sentences, post links and thumbnail URLs",
        "Product details read by AI, product links, page view and click counts",
        "Your Rakuten affiliate ID and page settings (name, bio, theme)",
        "Browser notification subscriptions",
        "Your public profile page",
      ],
    },
    {
      h: "What is not deleted",
      ul: [
        "Your posts on Instagram (the Service never changes or deletes them)",
        "Rakuten Affiliate sales and commission records (managed by Rakuten)",
        "Processing records kept for a limited time by our service providers under their policies",
        "A record that the deletion was processed (confirmation code, time and count only; no personal information)",
      ],
    },
  ];
}

export function DataDeletionPage(props: {
  lang: Lang;
  code?: string;
  status?: { code: string; deleted: number; requested_at: string } | null;
}) {
  const en = props.lang === "en";
  return (
    <LegalShell lang={props.lang} path="/data-deletion" title={en ? "Data deletion instructions" : "データ削除の案内"}>
      {props.code && (
        <div class="box" role="status">
          {props.status ? (
            <p style="margin:0">
              {en
                ? `Deletion completed. Confirmation code: ${props.status.code} (processed ${props.status.requested_at.slice(0, 10)}).`
                : `削除が完了しました。確認コード：${props.status.code}（受付日 ${props.status.requested_at.slice(0, 10)}）`}
            </p>
          ) : (
            <p style="margin:0">{en ? "No deletion request was found for this code." : "この確認コードの削除依頼は見つかりませんでした。"}</p>
          )}
        </div>
      )}
      <p>
        {en
          ? "You can disconnect your Instagram account from Creator Shoten and have all of your data deleted at any time, in any of the ways below."
          : "クリエーターショップとInstagramの連携はいつでも解除でき、本サービスが保存しているデータをすべて削除できます。次のいずれかの方法で行ってください。"}
      </p>
      <Sections sections={en ? deletionEn() : deletionJa()} />
    </LegalShell>
  );
}
