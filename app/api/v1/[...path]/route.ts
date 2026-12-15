import { NextResponse, type NextRequest } from "next/server";
import { getBackendOrigin } from "@/lib/backend-url";

const API_PREFIX = "/api/v1";
const excludedHeaders = ["connection", "content-encoding", "content-length", "host", "keep-alive", "transfer-encoding"];

async function forward(request: NextRequest) {
  const backend = getBackendOrigin();
  if (!backend.ok) {
    return NextResponse.json({
      success: false,
      message: backend.message,
      code: backend.reason === "missing" ? "API_NOT_CONFIGURED" : "API_URL_INVALID",
    }, { status: 503 });
  }

  const sourceUrl = new URL(request.url);
  const apiPath = sourceUrl.pathname.slice(API_PREFIX.length).replace(/^\/+/, "");
  const targetUrl = new URL(`/api/v1/${apiPath}${sourceUrl.search}`, backend.origin);
  const headers = new Headers(request.headers);
  for (const header of excludedHeaders) headers.delete(header);
  headers.set("x-forwarded-host", sourceUrl.host);
  headers.set("x-forwarded-proto", sourceUrl.protocol.slice(0, -1));

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : await request.arrayBuffer(),
      cache: "no-store",
      redirect: "manual",
    });
    const responseHeaders = new Headers(upstream.headers);
    for (const header of excludedHeaders) responseHeaders.delete(header);
    responseHeaders.delete("set-cookie");
    const upstreamHeaders = upstream.headers as Headers & { getSetCookie?: () => string[] };
    for (const cookie of upstreamHeaders.getSetCookie?.() ?? []) responseHeaders.append("set-cookie", cookie);
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "UnknownError";
    console.error(`Could not reach the TradeX Pro API: ${errorType}`);
    return NextResponse.json({
      success: false,
      message: "The backend API is unavailable. Try again when the service is running.",
      code: "API_UNAVAILABLE",
    }, { status: 502 });
  }
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const PUT = forward;
export const DELETE = forward;
