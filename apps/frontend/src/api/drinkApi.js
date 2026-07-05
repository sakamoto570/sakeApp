import { apiJson, apiRequest } from "./client";
export async function createDrink(request) {
    await apiJson("/drinks", {
        method: "POST",
        body: request,
    });
}
export async function deleteDrink(actionKey) {
    await apiRequest(`/drinks/${encodeActionKey(actionKey)}`, {
        method: "DELETE",
    });
}
export async function updateDrink(actionKey, request) {
    await apiJson(`/drinks/${encodeActionKey(actionKey)}`, {
        method: "PUT",
        body: request,
    });
}
function encodeActionKey(actionKey) {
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
