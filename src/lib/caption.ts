/**
 * キャプションの「一言目」を取り出す。
 * 先頭から、最初の改行・句点（。．.）・感嘆符（！!）・疑問符（？?）までを一言目とする。
 * 先頭の空行や絵文字だけの行は飛ばす。
 */
export function extractFirstSentence(caption: string | null | undefined): string {
  if (!caption) return "";
  const lines = caption.split(/\r?\n/).map((l) => l.trim());
  const firstLine = lines.find((l) => /[\p{L}\p{N}]/u.test(l)) ?? "";
  const m = firstLine.match(/^(.+?[。．！!？?]+)/u);
  const sentence = (m ? m[1] : firstLine).trim();
  // 英文のピリオドは "Vol.2" などと衝突するので、後ろが空白か末尾のときだけ文末とみなす
  const dot = sentence.length === firstLine.length ? firstLine.match(/^(.+?\.)(\s|$)/u) : null;
  return (dot ? dot[1] : sentence).trim();
}

export function extractHashtags(caption: string | null | undefined): string[] {
  if (!caption) return [];
  return [...caption.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1]);
}

export function extractMentions(caption: string | null | undefined): string[] {
  if (!caption) return [];
  return [...caption.matchAll(/@([A-Za-z0-9._]+)/g)].map((m) => m[1].replace(/\.$/, ""));
}
