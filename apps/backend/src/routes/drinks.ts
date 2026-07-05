import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import {
  getAuthenticatedUserId,
  type AuthenticatedLambdaEvent,
  type CreateDrinkRequest,
  type DrinkRating,
  type FlavorProfile,
  type UpdateDrinkRequest,
} from "@sake-app/shared";

import {
  getUserActionRepository,
  UserActionNotFoundError,
} from "../repositories/userActionRepository";
import { DrinkService } from "../services/drinkService";

interface LambdaDecoratedRequest extends FastifyRequest {
  awsLambda?: {
    event?: AuthenticatedLambdaEvent;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function decodePathParam(value: string): string {
  let decoded = value;

  for (let index = 0; index < 2; index += 1) {
    try {
      const nextDecoded = decodeURIComponent(decoded);

      if (nextDecoded === decoded) {
        return decoded;
      }

      decoded = nextDecoded;
    } catch {
      return decoded;
    }
  }

  return decoded;
}

function decodeBase64Url(value: string): string | undefined {
  try {
    return Buffer.from(value, "base64url").toString("utf8");
  } catch {
    return undefined;
  }
}

function decodeActionKeyParam(value: string): string {
  const decodedPathParam = decodePathParam(value);

  if (decodedPathParam.startsWith("DRINK#")) {
    return decodedPathParam;
  }

  const decodedBase64Url = decodeBase64Url(decodedPathParam);

  return decodedBase64Url ?? decodedPathParam;
}

function isDrinkRating(value: unknown): value is DrinkRating {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  );
}

function isFlavorProfile(value: unknown): value is FlavorProfile {
  if (!isRecord(value)) {
    return false;
  }

  return ["fruity", "mellow", "rich", "calm", "dry", "light"].every(
    (key) => typeof value[key] === "number",
  );
}

function parseCreateDrinkRequest(
  body: unknown,
): { data?: CreateDrinkRequest; message?: string } {
  if (!isRecord(body)) {
    return { message: "Request body must be an object" };
  }

  if (!isNonEmptyString(body.sakeId)) {
    return { message: "sakeId is required" };
  }

  if (!isNonEmptyString(body.sakeNameSnapshot)) {
    return { message: "sakeNameSnapshot is required" };
  }

  if (!isNonEmptyString(body.drankAt)) {
    return { message: "drankAt is required" };
  }

  if (body.rating !== undefined && !isDrinkRating(body.rating)) {
    return { message: "rating must be between 1 and 5" };
  }

  if (
    body.breweryNameSnapshot !== undefined &&
    typeof body.breweryNameSnapshot !== "string"
  ) {
    return { message: "breweryNameSnapshot must be a string" };
  }

  if (body.memo !== undefined && typeof body.memo !== "string") {
    return { message: "memo must be a string" };
  }

  if (body.imageUrl !== undefined && typeof body.imageUrl !== "string") {
    return { message: "imageUrl must be a string" };
  }

  if (
    body.flavorSnapshot !== undefined &&
    !isFlavorProfile(body.flavorSnapshot)
  ) {
    return { message: "flavorSnapshot is invalid" };
  }

  return {
    data: {
      sakeId: body.sakeId,
      sakeNameSnapshot: body.sakeNameSnapshot,
      breweryNameSnapshot: body.breweryNameSnapshot,
      flavorSnapshot: body.flavorSnapshot,
      imageUrl: body.imageUrl,
      rating: body.rating,
      memo: body.memo,
      drankAt: body.drankAt,
    },
  };
}

function parseUpdateDrinkRequest(
  body: unknown,
): { data?: UpdateDrinkRequest; message?: string } {
  if (!isRecord(body)) {
    return { message: "Request body must be an object" };
  }

  const data: UpdateDrinkRequest = {};

  if (Object.hasOwn(body, "rating")) {
    if (!isDrinkRating(body.rating)) {
      return { message: "rating must be between 1 and 5" };
    }

    data.rating = body.rating;
  }

  if (Object.hasOwn(body, "memo")) {
    if (typeof body.memo !== "string") {
      return { message: "memo must be a string" };
    }

    data.memo = body.memo;
  }

  if (Object.hasOwn(body, "drankAt")) {
    if (!isNonEmptyString(body.drankAt)) {
      return { message: "drankAt must be a non-empty string" };
    }

    data.drankAt = body.drankAt;
  }

  if (Object.hasOwn(body, "imageUrl")) {
    if (typeof body.imageUrl !== "string") {
      return { message: "imageUrl must be a string" };
    }

    data.imageUrl = body.imageUrl;
  }

  if (Object.keys(data).length === 0) {
    return { message: "At least one update field is required" };
  }

  return { data };
}

export const drinkRoutes: FastifyPluginAsync = async (app) => {
  app.post("/", async (request, reply) => {
    const event = (request as LambdaDecoratedRequest).awsLambda?.event;
    const userId = event ? getAuthenticatedUserId(event) : undefined;

    if (!userId) {
      return reply.status(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication is required",
        },
      });
    }

    const parsed = parseCreateDrinkRequest(request.body);

    if (!parsed.data) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.message ?? "Invalid request body",
        },
      });
    }

    const drinkService = new DrinkService(getUserActionRepository());
    const drink = await drinkService.createDrink(userId, parsed.data);

    return reply.status(201).send({ data: drink });
  });

  app.put<{
    Params: { actionKey: string };
  }>("/:actionKey", async (request, reply) => {
    const event = (request as LambdaDecoratedRequest).awsLambda?.event;
    const userId = event ? getAuthenticatedUserId(event) : undefined;

    if (!userId) {
      return reply.status(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication is required",
        },
      });
    }

    const actionKey = decodeActionKeyParam(request.params.actionKey);

    if (!isNonEmptyString(actionKey)) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "actionKey is required",
        },
      });
    }

    if (!actionKey.startsWith("DRINK#")) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "actionKey must start with DRINK#",
        },
      });
    }

    const parsed = parseUpdateDrinkRequest(request.body);

    if (!parsed.data) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.message ?? "Invalid request body",
        },
      });
    }

    const drinkService = new DrinkService(getUserActionRepository());

    try {
      await drinkService.updateDrink(userId, actionKey, parsed.data);
    } catch (error) {
      if (error instanceof UserActionNotFoundError) {
        return reply.status(404).send({
          error: {
            code: "NOT_FOUND",
            message: "Drink record was not found",
          },
        });
      }

      throw error;
    }

    return reply.send({ success: true });
  });

  app.delete<{
    Params: { actionKey: string };
  }>("/:actionKey", async (request, reply) => {
    const event = (request as LambdaDecoratedRequest).awsLambda?.event;
    const userId = event ? getAuthenticatedUserId(event) : undefined;

    if (!userId) {
      return reply.status(401).send({
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication is required",
        },
      });
    }

    const actionKey = decodeActionKeyParam(request.params.actionKey);

    if (!isNonEmptyString(actionKey)) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "actionKey is required",
        },
      });
    }

    if (!actionKey.startsWith("DRINK#")) {
      return reply.status(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "actionKey must start with DRINK#",
        },
      });
    }

    const drinkService = new DrinkService(getUserActionRepository());
    await drinkService.deleteDrink(userId, actionKey);

    return reply.send({ success: true });
  });

  app.get("/", async () => {
    throw new Error("Not implemented");
  });
};
