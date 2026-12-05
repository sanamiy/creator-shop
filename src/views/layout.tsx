import type { Child } from "hono/jsx";

const CSS = `
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif;color:#111;background:#fff;line-height:1.6}
main{max-width:640px;margin:0 auto;padding:32px 16px}a{color:inherit}
.btn{display:inline-block;background:#111;color:#fff;border:0;border-radius:6px;padding:8px 14px;font-size:14px;text-decoration:none;cursor:pointer}
.btn-sub{background:#fff;color:#111;border:1px solid #ccc}.small{font-size:12px}.muted{color:#666}
.card{border:1px solid #e5e5e5;border-radius:12px;overflow:hidden;margin-bottom:24px}.pad{padding:16px}
.notice{background:#f3f3f3;border-radius:6px;padding:8px 12px;font-size:12px;color:#555}
.error{background:#fdecec;color:#a11;border-radius:6px;padding:10px 12px;font-size:14px}
.ok{background:#e9f7ec;color:#185c2b;border-radius:6px;padding:10px 12px;font-size:14px}
.product{display:flex;align-items:center;gap:12px;border:1px solid #e5e5e5;border-radius:8px;padding:8px;text-decoration:none;margin-top:8px}
.product img{width:56px;height:56px;object-fit:cover;border-radius:4px}.product .t{flex:1;min-width:0;font-size:12px}
.cover{display:block;width:100%;aspect-ratio:1/1;object-fit:cover}
.avatar{width:80px;height:80px;border-radius:50%;object-fit:cover}
.center{text-align:center}.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
input[type=text]{border:1px solid #ccc;border-radius:6px;padding:7px 10px;font-size:14px;flex:1}
table{width:100%;border-collapse:collapse;font-size:12px}td,th{border-top:1px solid #eee;padding:6px 4px;text-align:left}
`;

export function Layout(props: { title: string; description?: string; children: Child }) {
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{props.title}</title>
        {props.description && <meta name="description" content={props.description} />}
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        <main>{props.children}</main>
      </body>
    </html>
  );
}
