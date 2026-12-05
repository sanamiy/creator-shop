/**
 * 一言目から商品を特定する（Claude API）。
 * 1) extractProduct: 一言目（＋ハッシュタグ・メンション）からブランド・商品名などを読み取る
 * 2) chooseCandidate: アフィリエイト検索の候補から最も合うものを選び、確信度を付ける
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { ProductCandidate, ProductQuery } from "./affiliate/types";
import type { Bindings } from "./env";

// キャプションの一言目から商品を読む軽い作業なので Sonnet で十分
const MODEL = "claude-sonnet-5-5";
// 安全分類で断られた場合はサーバー側で自動的に別モデルで再実行する
const FALLBACK: { betas: Anthropic.Beta.AnthropicBeta[]; fallbacks: "default" } = {
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
};

const anthropic = (env: Bindings) => new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

const ExtractSchema = z.object({
  hasProduct: z.boolean().describe("一言目が特定の商品を紹介しているか"),
  brand: z.string().nullable(),
  productName: z.string().nullable(),
  variant: z.string().nullable().describe("色番号・型番・容量・サイズなど"),
  category: z.string().nullable().describe("例: クッションファンデ、スニーカー"),
  keywords: z.array(z.string()).describe("商品検索に使う語。重要な順"),
});
export type Extracted = z.infer<typeof ExtractSchema>;

const EXTRACT_SYSTEM = `あなたはInstagram投稿のキャプションから、紹介されている商品を読み取るアシスタントです。
主な手がかりは「一言目」（キャプションの最初の一文）です。一言目で決めきれないときだけ、ハッシュタグとメンションを補助的に使ってください。
書かれていない情報を推測で補わないでください。わからない項目は null にします。
商品の紹介でない投稿（日常・風景・告知のみなど）は hasProduct を false にします。`;

export async function extractProduct(env: Bindings, input: {
  firstSentence: string;
  hashtags: string[];
  mentions: string[];
}): Promise<Extracted | null> {
  const res = await anthropic(env).beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(ExtractSchema) },
    system: EXTRACT_SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          `一言目: ${input.firstSentence}`,
          `ハッシュタグ: ${input.hashtags.map((h) => `#${h}`).join(" ") || "なし"}`,
          `メンション: ${input.mentions.map((m) => `@${m}`).join(" ") || "なし"}`,
        ].join("\n"),
      },
    ],
  });
  if (res.stop_reason === "refusal") return null;
  return res.parsed_output ?? null;
}

export function toQuery(e: Extracted): ProductQuery {
  return {
    brand: e.brand,
    productName: e.productName,
    variant: e.variant,
    category: e.category,
    keywords: e.keywords,
  };
}

const ChooseSchema = z.object({
  index: z.number().int().describe("最も合う候補の番号。合うものが無ければ -1"),
  confidence: z.number().describe("0〜1。ブランド・商品名・バリエーションまで一致していれば高く"),
  reason: z.string(),
});

export async function chooseCandidate(
  env: Bindings,
  firstSentence: string,
  extracted: Extracted,
  candidates: ProductCandidate[],
): Promise<{ index: number; confidence: number; reason: string }> {
  if (candidates.length === 0) return { index: -1, confidence: 0, reason: "候補なし" };
  const list = candidates
    .map((c, i) => `${i}. [${c.provider}] ${c.title}${c.price != null ? `（${c.price}円）` : ""}`)
    .join("\n");
  const res = await anthropic(env).beta.messages.parse({
    model: MODEL,
    max_tokens: 2000,
    ...FALLBACK,
    output_config: { effort: "low", format: betaZodOutputFormat(ChooseSchema) },
    system:
      "Instagram投稿の一言目で紹介されている商品と、通販サイトの検索候補を照合します。" +
      "同じ商品の正規品で、色や型番まで一致するものを選んでください。中古・まとめ売り・互換品・別商品は選ばないでください。",
    messages: [
      {
        role: "user",
        content: `一言目: ${firstSentence}\n読み取った商品: ${JSON.stringify(extracted)}\n\n候補:\n${list}`,
      },
    ],
  });
  const out = res.stop_reason === "refusal" ? null : res.parsed_output;
  if (!out || out.index < 0 || out.index >= candidates.length) {
    return { index: -1, confidence: 0, reason: out?.reason ?? "判定できず" };
  }
  return { ...out, confidence: Math.min(Math.max(out.confidence, 0), 1) };
}
