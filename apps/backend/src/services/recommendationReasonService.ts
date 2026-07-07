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
const PROHIBITED_REASON_PREFIXES = [
  /^この日本酒は[、,\s]*/,
  /^この銘柄は[、,\s]*/,
  /^この候補は[、,\s]*/,
  /^こちらの日本酒は[、,\s]*/,
  /^こちらの銘柄は[、,\s]*/,
  /^こちらは[、,\s]*/,
  /^推薦候補は[、,\s]*/,
];
const FLAVOR_AXES: FlavorAxisKey[] = [
  "fruity",
  "mellow",
  "rich",
  "calm",
  "dry",
  "light",
];
const FOCUS_HINTS = [
  "近い味わいの軸を中心に、安心して試せる理由を書く",
  "候補側で特に強い軸を中心に、基準酒から広がる魅力を書く",
  "差がある軸を中心に、少し違う楽しみ方として書く",
  "軽快さや穏やかさなど飲みやすさにつながる軸を中心に書く",
  "華やかさや芳醇さなど香りやふくらみに関わる軸を中心に書く",
];

interface RecommendationReasonResponseItem {
  sakeId: string;
  reason: string;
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
  const parsed: unknown = JSON.parse(responseText);

  if (!Array.isArray(parsed)) {
    throw new Error("Recommendation reason response must be an array");
  }

  if (!parsed.every(isRecommendationReasonResponseItem)) {
    throw new Error("Recommendation reason response item is invalid");
  }

  return parsed;
}

function normalizeRecommendationReason(reason: string): string {
  const trimmedReason = reason.trim();
  const normalizedReason = PROHIBITED_REASON_PREFIXES.reduce(
    (currentReason, prefixPattern) => currentReason.replace(prefixPattern, ""),
    trimmedReason,
  ).trim();

  return normalizedReason.length > 0 ? normalizedReason : trimmedReason;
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
      closestAxes: getAxesByDifference(
        inputFlavor,
        recommendation.flavor,
        "asc",
      ),
      differentAxes: getAxesByDifference(
        inputFlavor,
        recommendation.flavor,
        "desc",
      ),
      strongestAxes: getAxesByValue(recommendation.flavor, "desc"),
      weakestAxes: getAxesByValue(recommendation.flavor, "asc"),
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
