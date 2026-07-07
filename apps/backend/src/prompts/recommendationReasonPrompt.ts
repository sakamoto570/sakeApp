import type {
  FlavorProfile,
  SakeRecommendation,
} from "@sake-app/shared";

export type FlavorAxisKey = keyof FlavorProfile;

export type RecommendationReasonCandidate = SakeRecommendation & {
  reasonHints: {
    closestAxes: FlavorAxisKey[];
    differentAxes: FlavorAxisKey[];
    strongestAxes: FlavorAxisKey[];
    weakestAxes: FlavorAxisKey[];
    focusHint: string;
  };
};

interface RecommendationReasonPromptInput {
  input: {
    sakeId: string;
    flavor: FlavorProfile;
  };
  recommendations: RecommendationReasonCandidate[];
}

export function buildRecommendationReasonPrompt(
  input: RecommendationReasonPromptInput,
): string {
  return [
    "あなたは日本酒の推薦理由を生成するアシスタントです。",
    "必ず与えられたJSONだけを根拠にしてください。",
    "存在しない情報を追加しないでください。",
    "日本酒度、酸度、精米歩合、価格、入手性、季節限定、酒質の断定など、入力にない情報は書かないでください。",
    "各推薦理由は、対応する推薦候補のカード内に表示される前提です。",
    "そのため、「この日本酒は」「この銘柄は」「この候補は」「こちらは」から文章を始めないでください。",
    "基準酒との共通点や違いから直接説明してください。",
    "推薦理由は1件あたり80〜120文字程度にしてください。",
    "flavorの各項目は、fruity=華やか、mellow=芳醇、rich=重厚、calm=穏やか、dry=ドライ、light=軽快として扱ってください。",
    "reasonHints.closestAxesは基準酒に近い軸、differentAxesは差がある軸、strongestAxesとweakestAxesは候補自身の特徴です。",
    "各候補ではfocusHintを優先して、文章の観点や言い回しを候補ごとに変えてください。",
    "複数候補で同じ書き出し、同じ文末、同じ語順を繰り返さないでください。",
    "出力はJSON配列のみです。Markdownや説明文は不要です。",
    '配列要素は {"sakeId":"...","reason":"..."} の形にしてください。',
    "入力JSON:",
    JSON.stringify(input),
  ].join("\n");
}
