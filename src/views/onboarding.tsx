import type { Child } from "hono/jsx";
import { IconCheck, IconInstagram, IconTikTok, IconYouTube } from "./icons";
import { Layout } from "./layout";
import { LegalLinks } from "./legal";

function PlatformRow(props: { icon: Child; name: string; right: Child }) {
  return (
    <div class="row" style="gap:14px;height:72px;border-bottom:1px solid var(--line)">
      <div class="row" style="width:40px;height:40px;flex-shrink:0;border-radius:10px;border:1px solid var(--line);justify-content:center">
        {props.icon}
      </div>
      <div style="flex-grow:1;font-size:15px;font-weight:600">{props.name}</div>
      {props.right}
    </div>
  );
}

/** 1. Onboarding - Connect */
export function ConnectPage(props: { igUsername?: string | null; error?: string }) {
  const connected = !!props.igUsername;
  return (
    <Layout title="Connect your accounts · Creator Shoten">
      <main class="frame" style="padding:24px 24px 32px;gap:32px">
        <div class="row" style="justify-content:space-between">
          <div class="wordmark">Creator Shoten</div>
          <div class="t13 sub">Step 1 of 4</div>
        </div>
        <div class="stack" style="gap:12px">
          <h1 style="font-size:30px;font-weight:700;line-height:1.12;letter-spacing:-0.025em">
            Create once.
            <br />
            Earn again and again.
          </h1>
          <p class="t15 sub" style="line-height:1.55">
            Connect where you already post. We turn your posts into shoppable links and a personal website.
          </p>
        </div>
        {props.error && <p class="notice err">{props.error}</p>}
        <div class="stack hair">
          <PlatformRow
            icon={<IconInstagram />}
            name="Instagram"
            right={
              connected ? (
                <div class="row t14" style="gap:6px;font-weight:500">
                  <IconCheck />@{props.igUsername}
                </div>
              ) : (
                <a class="btn" href="/auth/instagram">Connect</a>
              )
            }
          />
          <PlatformRow icon={<IconTikTok />} name="TikTok" right={<span class="btn soon">Soon</span>} />
          <PlatformRow icon={<IconYouTube />} name="YouTube" right={<span class="btn soon">Soon</span>} />
        </div>
        <div class="stack" style="gap:10px">
          <div class="t13" style="font-weight:600">What happens next</div>
          <div class="t14 sub" style="line-height:1.5">
            2. AI reads the first line of each caption
            <br />
            3. Products are matched and links are added
            <br />
            4. You review, publish and add the link to your bio
          </div>
          <div class="t12 sub" style="line-height:1.5">
            Instagram needs a Creator or Business account. In the app: Settings → Account type and tools → Switch to professional account.
          </div>
        </div>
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
            By connecting, you agree to the <a href="/terms">利用規約</a> and <a href="/privacy">プライバシーポリシー</a>.
          </div>
          <LegalLinks />
        </div>
      </main>
    </Layout>
  );
}
