import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getBackendOrigin } from "@/lib/backend-url";

const publicRoutes = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/auth/callback"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (publicRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`))) {
    return NextResponse.next();
  }
  // This flag only permits browsing the sample-data UI. It is not an auth token
  // and does not grant access to any API endpoint or user data.
  if (request.cookies.get("tx_demo")?.value === "1") return NextResponse.next();
  const backend = getBackendOrigin();
  if (!backend.ok && process.env.NODE_ENV !== "production") return NextResponse.next();
  if (request.cookies.has("tx_access") || request.cookies.has("tx_refresh")) return NextResponse.next();

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", pathname);
  if (!backend.ok) loginUrl.searchParams.set("error", "backend");
  return NextResponse.redirect(loginUrl);
}

export const config = { matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"] };
