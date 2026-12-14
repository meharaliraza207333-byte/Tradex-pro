export type ApiEnvelope<T> = {
  success: true;
  message: string;
  data: T;
  requestId: string;
};

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function getCsrfToken() {
  const response = await fetch("/api/v1/auth/csrf", {
    credentials: "same-origin",
    cache: "no-store",
  });
  const body = await response.json() as { data?: { csrfToken?: string }; message?: string; code?: string };
  if (!response.ok || !body.data?.csrfToken) {
    throw new ApiError(body.message ?? "Could not initialize request security.", response.status, body.code);
  }
  return body.data.csrfToken;
}

async function refreshSession() {
  const csrfToken = await getCsrfToken();
  const response = await fetch("/api/v1/auth/refresh", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "content-type": "application/json", "x-csrf-token": csrfToken },
    body: "{}",
  });
  return response.ok;
}

async function request<T>(path: string, init: RequestInit, retryRefresh: boolean): Promise<ApiEnvelope<T>> {
  const response = await fetch(path, { ...init, credentials: "same-origin", cache: "no-store" });
  if (response.status === 401 && retryRefresh) {
    try {
      if (await refreshSession()) return request<T>(path, init, false);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
    }
  }
  const body = await response.json().catch(() => null) as
    | { success?: boolean; data?: T; message?: string; code?: string; details?: Record<string, string[]>; requestId?: string }
    | null;
  if (!response.ok || !body || body.success !== true || !("data" in body)) {
    throw new ApiError(
      body?.message ?? "The request could not be completed.",
      response.status,
      body?.code,
      body?.details,
    );
  }
  return body as ApiEnvelope<T>;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}) {
  const method = (init.method ?? "GET").toUpperCase();
  const mutating = !["GET", "HEAD", "OPTIONS"].includes(method);
  const headers = new Headers(init.headers);
  if (mutating) {
    const csrfToken = await getCsrfToken();
    headers.set("x-csrf-token", csrfToken);
    if (init.body && !(init.body instanceof FormData)) headers.set("content-type", "application/json");
  }
  const retryRefresh = !["/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/logout",
    "/api/v1/auth/forgot-password", "/api/v1/auth/reset-password", "/api/v1/auth/verify-email"].includes(path);
  return request<T>(path, { ...init, headers }, retryRefresh);
}
