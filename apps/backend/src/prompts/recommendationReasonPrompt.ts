import type {
  FlavorProfile,
  SakeRecommendation,
} from "@sake-app/shared";

export type FlavorAxisKey = keyof FlavorProfile;

export type RecommendationReasonCandidate = SakeRecommendation & {
  reasonHints: {
    closestAxes: string[];
    differentAxes: string[];
    strongestAxes: string[];
    weakestAxes: string[];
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
    "You generate sake recommendation reasons for Japanese end users.",
    "Use only the given JSON as evidence. Do not invent facts.",
    "Write every reason in natural Japanese.",
    "Do not mention sake meter value, acidity, rice polishing ratio, price, availability, seasonality, or definitive quality unless present in the input.",
    "Each reason is displayed inside the matching recommendation card.",
    "Do not start with these phrases: \u3053\u306e\u65e5\u672c\u9152\u306f, \u3053\u306e\u9298\u67c4\u306f, \u3053\u306e\u5019\u88dc\u306f, \u3053\u3061\u3089\u306f.",
    "Explain directly from similarities and differences with the base sake.",
    "Use 80 to 120 Japanese characters per reason.",
    "The public flavor labels are: \u83ef\u3084\u304b, \u82b3\u9187, \u91cd\u539a, \u7a4f\u3084\u304b, \u30c9\u30e9\u30a4, \u8efd\u5feb.",
    "Never output raw internal keys such as fruity, mellow, rich, calm, dry, light.",
    "reasonHints.closestAxes are similar axes, differentAxes are axes with differences, strongestAxes and weakestAxes describe the candidate itself.",
    "Use focusHint to vary the viewpoint for each candidate. Avoid repeating the same opening, ending, and sentence order across candidates.",
    "Return only a JSON array. Do not include Markdown or explanations.",
    'Each array item must be {"sakeId":"...","reason":"..."}.',
    "Input JSON:",
    JSON.stringify(input),
  ].join("\n");
}
