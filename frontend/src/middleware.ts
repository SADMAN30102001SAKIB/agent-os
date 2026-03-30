import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Protect dashboard and agent detail pages
// If no token in cookie/header → redirect to /login
const PROTECTED_PATHS = ["/dashboard", "/agent"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PATHS.some((path) => pathname.startsWith(path));

  if (isProtected) {
    // Token is stored in localStorage (client-side only).
    // Middleware runs on the edge, so we can't read localStorage here.
    // We rely on each protected page to redirect if no token is found.
    // This middleware is a placeholder — expand with cookie-based auth if needed.
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/agent/:path*"],
};
