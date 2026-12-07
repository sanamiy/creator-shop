import type { Child } from "hono/jsx";

/**
 * デザイン「Creator Shoten」のトークン。
 * フラット・モノクロ・影なし。ボタンはピル型、カードは1px #E5E5E5 の枠。
 */
const CSS = `
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--ink);font-family:Inter,system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;-webkit-font-smoothing:antialiased}
:root{--bg:#FFFFFF;--ink:#111111;--sub:#6B6B6B;--body:#444444;--line:#E5E5E5;--input:#DADADA;--panel:#F4F4F4;--ph:#E9E9E9;--on-ink:#FFFFFF}
.theme-dark{--bg:#111111;--ink:#F5F5F5;--sub:#A3A3A3;--body:#D4D4D4;--line:#2A2A2A;--input:#3A3A3A;--panel:#1C1C1C;--ph:#262626;--on-ink:#111111}
.theme-paper{--bg:#F6F1E7;--ink:#1F1B16;--sub:#6F665A;--body:#463F36;--line:#E2D9C8;--input:#D6CCB8;--panel:#EDE5D6;--ph:#E4DBCB;--on-ink:#F6F1E7}
a{color:inherit}
.frame{max-width:430px;margin:0 auto;min-height:100vh;display:flex;flex-direction:column;background:var(--bg)}
.wordmark{font-size:22px;font-weight:700;letter-spacing:-0.03em;text-decoration:none}
.sub{color:var(--sub)}.t12{font-size:12px}.t13{font-size:13px}.t14{font-size:14px}.t15{font-size:15px}
.eyebrow{font-size:12px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--sub)}
.eyebrow.sm{font-size:11px}
h1,h2,p{margin:0}
.h1{font-size:22px;font-weight:700;letter-spacing:-0.02em}
.h2{font-size:16px;font-weight:600}
.stack{display:flex;flex-direction:column}
.row{display:flex;align-items:center}
.between{display:flex;justify-content:space-between;align-items:baseline}
.btn{min-height:44px;padding:0 18px;border-radius:999px;border:1px solid var(--ink);background:var(--bg);color:var(--ink);font:600 14px Inter,system-ui,sans-serif;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;cursor:pointer}
.btn.primary{background:var(--ink);color:var(--on-ink)}
.btn.lg{min-height:52px;font-size:15px;width:100%}
.btn.sm{min-height:36px;padding:0 14px;font-size:13px}
.btn[disabled],.btn.soon{border-color:var(--line);color:var(--sub);cursor:default}
.link-btn{min-height:44px;padding:0;border:none;background:transparent;font:600 14px Inter,system-ui,sans-serif;color:var(--ink);text-decoration:underline;cursor:pointer}
.chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{min-height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:500 13px Inter,system-ui,sans-serif;display:inline-flex;align-items:center;text-decoration:none}
.chip.on{background:var(--ink);border-color:var(--ink);color:var(--on-ink)}
.card{border:1px solid var(--line);border-radius:12px;padding:12px}
.panel{background:var(--panel);border-radius:12px;padding:16px}
.hair{border-top:1px solid var(--line)}
.list-row{display:flex;gap:14px;align-items:center;padding:14px 0;border-bottom:1px solid var(--line);text-decoration:none;color:var(--ink)}
.list-row .title{font-size:15px;font-weight:600;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.thumb{width:56px;height:68px;flex-shrink:0;border-radius:8px;object-fit:cover;background:var(--panel);display:flex;align-items:center;justify-content:center}
.kv{display:flex;justify-content:space-between;align-items:center;min-height:48px;border-bottom:1px solid var(--line);font-size:14px}
.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.stats>div{padding:14px 0;display:flex;flex-direction:column;gap:2px}
.stats>div+div{padding-left:14px;border-left:1px solid var(--line)}
.stats .v{font-size:18px;font-weight:600}.stats .l{font-size:12px;color:var(--sub)}
.bars{display:flex;align-items:flex-end;gap:2px;height:96px;border-bottom:1px solid var(--line)}
.bar{flex:1;height:100%;display:flex;align-items:flex-end;position:relative;cursor:default}
.bar>span{display:block;width:100%;border-radius:4px 4px 0 0;background:var(--ink)}
.bar:hover>span{opacity:.7}
.bar:hover::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(-50%);white-space:nowrap;padding:4px 8px;border-radius:6px;background:var(--ink);color:var(--on-ink);font-size:12px;z-index:5;pointer-events:none}
.bar:nth-child(-n+4):hover::after{left:0;transform:none}.bar:nth-last-child(-n+4):hover::after{left:auto;right:0;transform:none}
.big{font-size:40px;font-weight:700;letter-spacing:-0.03em}
.big{line-height:1.1}
.ins-range{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.ins-range .chip{justify-content:center}
.ins-head{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding-bottom:10px;border-bottom:1px solid var(--line)}
.ins-row{display:flex;align-items:center;gap:12px;min-height:60px;padding:10px 0;border-bottom:1px solid var(--line);font-size:14px;text-decoration:none;color:var(--ink)}
.ins-title{font-weight:500;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.ins-num{min-width:44px;text-align:right;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}
.ins-row .thumb{border-radius:6px}
.ins-meter{height:4px;border-radius:2px;background:var(--panel)}
.ins-meter>span{display:block;height:4px;border-radius:2px;background:var(--ink)}
.field{display:flex;flex-direction:column;gap:6px}
.field label{font-size:13px;color:var(--sub)}
.input{min-height:46px;padding:0 14px;border-radius:10px;border:1px solid var(--input);font:400 15px Inter,system-ui,sans-serif;color:var(--ink);background:var(--bg);width:100%}
textarea.input{padding:12px 14px;line-height:1.5;resize:none}
.notice{font-size:13px;line-height:1.5;padding:10px 12px;border-radius:10px;background:var(--panel)}
.notice.err{background:#FDECEC;color:#8A1C1C}
.input.bad{border-color:#C62828}
.err-text{color:#C62828;line-height:1.5}
.ok{color:#1B7F3B;font-weight:500}
.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:20;padding:10px 16px;border-radius:999px;background:var(--ink);color:var(--on-ink);font:500 14px Inter,system-ui,sans-serif;animation:toast 2.6s ease forwards;pointer-events:none}
@keyframes toast{0%{opacity:0;transform:translate(-50%,8px)}8%,80%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,0)}}
.sheet{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:15;width:calc(100% - 24px);max-width:406px;padding:18px;border-radius:16px;border:1px solid var(--ink);background:var(--bg);display:flex;flex-direction:column;gap:10px;animation:sheet .25s ease}
@keyframes sheet{from{opacity:0;transform:translate(-50%,16px)}to{opacity:1;transform:translate(-50%,0)}}
.switch{flex-shrink:0;width:48px;height:28px;padding:0;border:none;border-radius:999px;background:var(--input);position:relative;cursor:pointer;transition:background .15s}
.switch::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#FFFFFF;transition:transform .15s}
.switch[aria-checked=true]{background:var(--ink)}
.switch[aria-checked=true]::after{transform:translateX(20px);background:var(--on-ink)}
.switch[disabled]{opacity:.4;cursor:default}
.copy-link{position:static}
.copy-link>summary{list-style:none;cursor:pointer}
.copy-link>summary::-webkit-details-marker{display:none}
.copy-menu{position:absolute;left:50%;transform:translateX(-50%);top:40px;z-index:10;padding:10px 12px;background:var(--bg);border:1px solid var(--line);border-radius:12px;display:flex;flex-direction:column;gap:8px;text-align:left;white-space:nowrap}
.copy-menu .chips{gap:6px;flex-wrap:nowrap}
.copy-menu .chip{min-height:32px;padding:0 12px;font-size:13px;cursor:pointer}
.icon-btn{width:44px;height:44px;display:flex;align-items:center;justify-content:center;border-radius:50%;color:var(--ink);text-decoration:none}
.admin-tag{font-size:11px;font-weight:600;letter-spacing:.04em;padding:3px 7px;border-radius:6px;background:var(--panel);color:var(--sub)}
.soon-tag{font-size:11px;font-weight:600;padding:3px 7px;border-radius:6px;border:1px solid var(--line);color:var(--sub)}
`;

export function Layout(props: { title: string; description?: string; theme?: string; children: Child }) {
  const theme = props.theme === "dark" || props.theme === "paper" ? `theme-${props.theme}` : "";
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{props.title}</title>
        {props.description && <meta name="description" content={props.description} />}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body class={theme}>{props.children}</body>
    </html>
  );
}
