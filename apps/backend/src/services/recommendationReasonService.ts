import type {
  FlavorProfile,
  SakeRecommendation,
} from "@sake-app/shared";

import {
  BedrockClaudeClient,
  type BedrockTextClient,
} from "../clients/bedrockClient";
import {
  buildRecommendationReasonPrompt,
  type FlavorAxisKey,
  type RecommendationReasonCandidate,
} from "../prompts/recommendationReasonPrompt";

const BEDROCK_RECOMMENDATION_LIMIT = 5;
const FLAVOR_AXES: FlavorAxisKey[] = [
  "fruity",
  "mellow",
  "rich",
  "calm",
  "dry",
  "light",
];
const FLAVOR_AXIS_LABELS: Record<FlavorAxisKey, string> = {
  fruity: "\u83ef\u3084\u304b",
  mellow: "\u82b3\u9187",
  rich: "\u91cd\u539a",
  calm: "\u7a4f\u3084\u304b",
  dry: "\u30c9\u30e9\u30a4",
  light: "\u8efd\u5feb",
};
const PROHIBITED_REASON_PREFIXES = [
  /^この日本酒は[、,\s]*/,
  /^この銘柄は[、,\s]*/,
  /^この候補は[、,\s]*/,
  /^こちらの日本酒は[、,\s]*/,
  /^こちらの銘柄は[、,\s]*/,
  /^こちらは[、,\s]*/,
  /^推薦候補は[、,\s]*/,
];
const PROHIBITED_REASON_PREFIX_PATTERNS = [
  /^\u3053\u306e\u65e5\u672c\u9152\u306f[\u3001\u3002\s]*/u,
  /^\u3053\u306e\u9298\u67c4\u306f[\u3001\u3002\s]*/u,
  /^\u3053\u306e\u5019\u88dc\u306f[\u3001\u3002\s]*/u,
  /^\u3053\u306e\u304a\u9152\u306f[\u3001\u3002\s]*/u,
  /^\u3053\u3061\u3089\u306e\u65e5\u672c\u9152\u306f[\u3001\u3002\s]*/u,
  /^\u3053\u3061\u3089\u306e\u9298\u67c4\u306f[\u3001\u3002\s]*/u,
  /^\u3053\u3061\u3089\u306f[\u3001\u3002\s]*/u,
  /^\u63a8\u85a6\u5019\u88dc\u306f[\u3001\u3002\s]*/u,
];
const RAW_AXIS_PATTERNS: Array<[RegExp, string]> = FLAVOR_AXES.map((axis) => [
  new RegExp(`\\[?${axis}\\]?`, "gi"),
  FLAVOR_AXIS_LABELS[axis],
]);
const FOCUS_HINTS = [
  "\u8fd1\u3044\u5473\u308f\u3044\u306e\u8ef8\u3092\u4e2d\u5fc3\u306b\u3001\u5b89\u5fc3\u3057\u3066\u8a66\u305b\u308b\u7406\u7531\u3092\u66f8\u304f",
  "\u5019\u88dc\u5074\u3067\u7279\u306b\u5f37\u3044\u8ef8\u3092\u4e2d\u5fc3\u306b\u3001\u57fa\u6e96\u9152\u304b\u3089\u5e83\u304c\u308b\u9b45\u529b\u3092\u66f8\u304f",
  "\u5dee\u304c\u3042\u308b\u8ef8\u3092\u4e2d\u5fc3\u306b\u3001\u5c11\u3057\u9055\u3046\u697d\u3057\u307f\u65b9\u3068\u3057\u3066\u66f8\u304f",
  "\u8efd\u5feb\u3055\u3084\u7a4f\u3084\u304b\u3055\u306a\u3069\u98f2\u307f\u3084\u3059\u3055\u306b\u3064\u306a\u304c\u308b\u8ef8\u3092\u4e2d\u5fc3\u306b\u66f8\u304f",
  "\u83ef\u3084\u304b\u3055\u3084\u82b3\u9187\u3055\u306a\u3069\u9999\u308a\u3084\u3075\u304f\u3089\u307f\u306b\u95a2\u308f\u308b\u8ef8\u3092\u4e2d\u5fc3\u306b\u66f8\u304f",
];

interface RecommendationReasonResponseItem {
  sakeId: string;
  reason: string;
}

class RecommendationReasonParseError extends Error {
  constructor(
    message: string,
    readonly responsePreview: string,
  ) {
    super(message);
    this.name = "RecommendationReasonParseError";
  }
}

function isRecommendationReasonResponseItem(
  value: unknown,
): value is RecommendationReasonResponseItem {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const item = value as Record<string, unknown>;

  return (
    typeof item.sakeId === "string" &&
    typeof item.reason === "string" &&
    item.reason.trim().length > 0
  );
}

function parseReasonResponse(
  responseText: string,
): RecommendationReasonResponseItem[] {
  const normalizedResponseText = responseText.trim();
  const jsonText =
    normalizedResponseText.startsWith("[") &&
    normalizedResponseText.endsWith("]")
      ? normalizedResponseText
      : extractJsonArrayText(normalizedResponseText);
  let parsed: unknown;

  try {
    parsed = JSON.parse(jsonText);
  } catch (error) {
    throw new RecommendationReasonParseError(
      error instanceof Error
        ? `Failed to parse recommendation reason JSON: ${error.message}`
        : "Failed to parse recommendation reason JSON",
      normalizedResponseText.slice(0, 500),
    );
  }

  if (!Array.isArray(parsed)) {
    throw new RecommendationReasonParseError(
      "Recommendation reason response must be an array",
      normalizedResponseText.slice(0, 500),
    );
  }

  if (!parsed.every(isRecommendationReasonResponseItem)) {
    throw new RecommendationReasonParseError(
      "Recommendation reason response item is invalid",
      normalizedResponseText.slice(0, 500),
    );
  }

  return parsed;
}

function extractJsonArrayText(responseText: string): string {
  const firstBracketIndex = responseText.indexOf("[");
  const lastBracketIndex = responseText.lastIndexOf("]");

  if (
    firstBracketIndex === -1 ||
    lastBracketIndex === -1 ||
    lastBracketIndex <= firstBracketIndex
  ) {
    throw new RecommendationReasonParseError(
      "Recommendation reason response did not contain a JSON array",
      responseText.slice(0, 500),
    );
  }

  return responseText.slice(firstBracketIndex, lastBracketIndex + 1);
}

function normalizeRecommendationReason(reason: string): string {
  const trimmedReason = reason.trim();
  const withoutPrefix = [
    ...PROHIBITED_REASON_PREFIXES,
    ...PROHIBITED_REASON_PREFIX_PATTERNS,
  ].reduce(
    (currentReason, prefixPattern) => currentReason.replace(prefixPattern, ""),
    trimmedReason,
  ).trim();
  const withoutRawKeys = RAW_AXIS_PATTERNS.reduce(
    (currentReason, [rawAxisPattern, label]) =>
      currentReason.replace(rawAxisPattern, label),
    withoutPrefix,
  ).trim();

  return withoutRawKeys.length > 0 ? withoutRawKeys : trimmedReason;
}

function getAxesByDifference(
  inputFlavor: FlavorProfile,
  recommendationFlavor: FlavorProfile,
  sortDirection: "asc" | "desc",
): FlavorAxisKey[] {
  return [...FLAVOR_AXES]
    .sort((leftAxis, rightAxis) => {
      const leftDifference = Math.abs(
        recommendationFlavor[leftAxis] - inputFlavor[leftAxis],
      );
      const rightDifference = Math.abs(
        recommendationFlavor[rightAxis] - inputFlavor[rightAxis],
      );

      return sortDirection === "asc"
        ? leftDifference - rightDifference
        : rightDifference - leftDifference;
    })
    .slice(0, 2);
}

function getAxesByValue(
  flavor: FlavorProfile,
  sortDirection: "asc" | "desc",
): FlavorAxisKey[] {
  return [...FLAVOR_AXES]
    .sort((leftAxis, rightAxis) => {
      return sortDirection === "asc"
        ? flavor[leftAxis] - flavor[rightAxis]
        : flavor[rightAxis] - flavor[leftAxis];
    })
    .slice(0, 2);
}

function toAxisLabels(axes: FlavorAxisKey[]): string[] {
  return axes.map((axis) => FLAVOR_AXIS_LABELS[axis]);
}

function buildReasonCandidate(
  inputFlavor: FlavorProfile,
  recommendation: SakeRecommendation,
  index: number,
): RecommendationReasonCandidate {
  const focusHint =
    FOCUS_HINTS[index % FOCUS_HINTS.length] ?? FOCUS_HINTS[0] ?? "";

  return {
    ...recommendation,
    reasonHints: {
      closestAxes: toAxisLabels(
        getAxesByDifference(inputFlavor, recommendation.flavor, "asc"),
      ),
      differentAxes: toAxisLabels(
        getAxesByDifference(inputFlavor, recommendation.flavor, "desc"),
      ),
      strongestAxes: toAxisLabels(
        getAxesByValue(recommendation.flavor, "desc"),
      ),
      weakestAxes: toAxisLabels(getAxesByValue(recommendation.flavor, "asc")),
      focusHint,
    },
  };
}

export class RecommendationReasonService {
  constructor(
    private readonly bedrockClient: BedrockTextClient =
      new BedrockClaudeClient(),
  ) {}

  async addReasons(
    input: {
      sakeId: string;
      flavor: FlavorProfile;
    },
    recommendations: SakeRecommendation[],
  ): Promise<SakeRecommendation[]> {
    const targetRecommendations = recommendations.slice(
      0,
      BEDROCK_RECOMMENDATION_LIMIT,
    );

    if (targetRecommendations.length === 0) {
      return recommendations;
    }

    const prompt = buildRecommendationReasonPrompt({
      input,
      recommendations: targetRecommendations.map((recommendation, index) =>
        buildReasonCandidate(input.flavor, recommendation, index),
      ),
    });
    const responseText = await this.bedrockClient.generateText(prompt);
    const reasons = parseReasonResponse(responseText);
    const reasonBySakeId = new Map(
      reasons.map(
        (item) =>
          [item.sakeId, normalizeRecommendationReason(item.reason)] as const,
      ),
    );

    return recommendations.map((recommendation) => {
      const reason = reasonBySakeId.get(recommendation.sakeId);

      return reason
        ? {
            ...recommendation,
            reason,
          }
        : recommendation;
    });
  }
}
