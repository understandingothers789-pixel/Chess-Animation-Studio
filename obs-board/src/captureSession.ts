const storageKey = "obs-board-capture-token";
export const heartbeatMs = 1000;
export const connectionTimeoutMs = 5500;
export function rememberedCapture() {
  try {
    return sessionStorage.getItem(storageKey);
  } catch {
    return null;
  }
}
export function rememberCapture(token: string | null) {
  try {
    if (token) sessionStorage.setItem(storageKey, token);
    else sessionStorage.removeItem(storageKey);
  } catch {
    // Capture still works until reload when session storage is disabled.
  }
}
