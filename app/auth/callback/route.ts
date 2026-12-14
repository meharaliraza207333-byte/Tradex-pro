import { NextResponse, type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  if (!token) return NextResponse.redirect(new URL("/login?error=verification", request.url));
  const destination = new URL("/verify-email", request.url);
  destination.searchParams.set("token", token);
  return NextResponse.redirect(destination);
}
