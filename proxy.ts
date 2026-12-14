import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const publicRoutes = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/auth/callback"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (publicRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`))) {
    return NextResponse.next();
  }
  if (!process.env.API_INTERNAL_URL && process.env.NODE_ENV !== "production") return NextResponse.next();
  if (request.cookies.has("tx_access") || request.cookies.has("tx_refresh")) return NextResponse.next();

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", pathname);
  if (!process.env.API_INTERNAL_URL) loginUrl.searchParams.set("error", "backend");
  return NextResponse.redirect(loginUrl);
}

export const config = { matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"] };
