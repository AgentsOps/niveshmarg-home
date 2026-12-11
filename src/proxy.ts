/**
 * Optimistic sign-in check for the signed-in areas (Next's authentication guide): a request with
 * no session cookie is sent to /login (pages) or answered 401 (APIs) without touching the database.
 * A cookie is not trusted here: pages, actions and Route Handlers check it against the sessions
 * table through the DAL (src/server/auth/dal.ts), which is the real gate.
 */
import { NextResponse, type NextRequest } from "next/server";
import { PLAIN_COOKIE, SECURE_COOKIE } from "@/server/auth/cookie";

const PATH_HEADER = "x-nm-path"; // as in dal.ts, which can't be imported here (server-only)

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const here = pathname + search;
  const hasCookie = Boolean(request.cookies.get(SECURE_COOKIE)?.value || request.cookies.get(PLAIN_COOKIE)?.value);

  if (!hasCookie) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Sign in to use this." }, { status: 401 });
    }
    const login = new URL("/login", request.url);
    login.searchParams.set("next", here);
    return NextResponse.redirect(login);
  }

  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, here);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*", "/account/:path*", "/go/chart/:path*", "/api/gochart/:path*", "/api/dashboard/:path*"],
};
