export type BackendUrlResult = { ok: true; origin: string } | { ok: false; reason: "missing" | "invalid"; message: string };

/** API_INTERNAL_URL must be the private Express origin; API paths are appended by the proxy. */
export function getBackendOrigin(value = process.env.API_INTERNAL_URL): BackendUrlResult {
  if (!value?.trim()) return { ok: false, reason: "missing", message: "API_INTERNAL_URL is not configured. Set it to the Render Express service origin (for example, https://your-service.onrender.com)." };
  try {
    const url = new URL(value.trim());
    if (!(["http:", "https:"].includes(url.protocol)) || url.username || url.password || url.search || url.hash || (url.pathname !== "/" && url.pathname !== "")) throw new Error();
    if (process.env.NODE_ENV === "production" && (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "::1")) throw new Error();
    return { ok: true, origin: url.origin };
  } catch {
    return { ok: false, reason: "invalid", message: "API_INTERNAL_URL must be an HTTP(S) origin only, without credentials, path, query, or fragment. In production, use the Render service URL, not localhost." };
  }
}
