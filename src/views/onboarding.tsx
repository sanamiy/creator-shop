import { IconCheck, IconInstagram } from "./icons";
import { Layout } from "./layout";
import { LegalLinks } from "./legal";
import { guideUrl } from "./guide";

/** 1. Onboarding - Connect */
export function ConnectPage(props: { igUsername?: string | null; error?: string }) {
  const connected = !!props.igUsername;
  return (
    <Layout title="Connect Instagram · Creator Shoten">
      <main class="frame" style="padding:24px 24px 32px;gap:32px">
        <div class="wordmark">Creator Shoten</div>
        <div class="stack" style="gap:12px">
          <h1 style="font-size:30px;font-weight:700;line-height:1.12;letter-spacing:-0.025em">
            Create once.
            <br />
            Earn again and again.
          </h1>
          <p class="t15 sub" style="line-height:1.55">
            Connect Instagram and we turn your posts into shoppable links and a personal website.
          </p>
        </div>
        {props.error && <p class="notice err">{props.error}</p>}
        {connected && (
          <div class="row t15" style="gap:10px;font-weight:600">
            <IconInstagram />
            <span style="flex-grow:1">@{props.igUsername}</span>
            <IconCheck />
          </div>
        )}
        <div class="stack" style="margin-top:auto;gap:12px">
          {connected ? (
            <form action="/admin/sync" method="post" style="margin:0;display:flex">
              <button class="btn primary lg">Import latest posts</button>
            </form>
          ) : (
            <a class="btn primary lg" href="/auth/instagram">
              Connect Instagram
            </a>
          )}
          <div class="t12 sub" style="line-height:1.5;text-align:center">
            Only your own posts are read, and no photos or videos are copied. Confident matches go live automatically; you can hide any post.
          </div>
          <div class="t12 sub" style="line-height:1.5;text-align:center">
            Requires an Instagram{" "}
            <a href={guideUrl("instagram-pro")} target="_blank" rel="noopener noreferrer">
              Creator or Business account
            </a>
            . By connecting, you agree to the <a href="/terms">利用規約</a> and{" "}
            <a href="/privacy">プライバシーポリシー</a>.
          </div>
          <LegalLinks />
        </div>
      </main>
    </Layout>
  );
}
