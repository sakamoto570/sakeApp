import type {
  CreateDrinkRequest,
  UpdateDrinkRequest,
} from "@sake-app/shared";

import { apiJson, apiRequest } from "./client";

export async function createDrink(
  request: CreateDrinkRequest,
): Promise<void> {
  await apiJson<unknown>("/drinks", {
    method: "POST",
    body: request,
  });
}

export async function deleteDrink(actionKey: string): Promise<void> {
  await apiRequest<unknown>(`/drinks/${encodeActionKey(actionKey)}`, {
    method: "DELETE",
  });
}

export async function updateDrink(
  actionKey: string,
  request: UpdateDrinkRequest,
): Promise<void> {
  await apiJson<unknown>(`/drinks/${encodeActionKey(actionKey)}`, {
    method: "PUT",
    body: request,
  });
}

function encodeActionKey(actionKey: string): string {
  const bytes = new TextEncoder().encode(actionKey);
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
