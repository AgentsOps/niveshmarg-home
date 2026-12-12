/**
 * Runs before the signed-in areas and /login.
 *
 * - Sign-in: an optimistic check (Next's authentication guide). A request with no session cookie
 *   is sent to /login (pages) or answered 401 (APIs) without touching the database. A cookie is
 *   not trusted here: pages, actions and Route Handlers check it against the sessions table
 *   through the DAL (src/server/auth/dal.ts), which is the real gate.
 * - Content Security Policy for pages, with a fresh nonce per request (src/lib/security/headers.ts).
 *   Next.js reads the nonce from the request's header and puts it on its own scripts.
 */
import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { goChartingSettings } from "@/lib/gochart/config";
import { GA_INLINE, MOTION_PENDING } from "@/lib/inlineScripts";
import { contentSecurityPolicy, originOf } from "@/lib/security/headers";
import { PLAIN_COOKIE, SECURE_COOKIE } from "@/server/auth/cookie";

const PATH_HEADER = "x-nm-path"; // as in dal.ts, which can't be imported here (server-only)
const CSP = "Content-Security-Policy";

/** The root layout's inline scripts, allowed by hash. */
const SCRIPT_HASHES = [MOTION_PENDING, GA_INLINE].map((text) => `sha256-${createHash("sha256").update(text).digest("base64")}`);

/** Paths open without signing in (the proxy only adds the CSP to them). */
const PUBLIC = ["/login"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const here = pathname + search;
  const api = pathname.startsWith("/api/");
  const hasCookie = Boolean(request.cookies.get(SECURE_COOKIE)?.value || request.cookies.get(PLAIN_COOKIE)?.value);

  if (!hasCookie && !PUBLIC.includes(pathname)) {
    if (api) return NextResponse.json({ error: "Sign in to use this." }, { status: 401 });
    const login = new URL("/login", request.url);
    login.searchParams.set("next", here);
    return NextResponse.redirect(login);
  }

  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, here);
  let csp: string | undefined;
  if (!api) {
    const chart = pathname === "/go/chart" || pathname.startsWith("/go/chart/");
    csp = contentSecurityPolicy({
      nonce: Buffer.from(crypto.randomUUID()).toString("base64"),
      scriptHashes: SCRIPT_HASHES,
      dev: process.env.NODE_ENV === "development",
      chartOrigin: chart ? originOf(goChartingSettings().sdkUrl) : undefined,
    });
    headers.set(CSP, csp);
  }
  const response = NextResponse.next({ request: { headers } });
  if (csp) response.headers.set(CSP, csp);
  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*", "/account/:path*", "/go/chart/:path*", "/login", "/api/gochart/:path*", "/api/dashboard/:path*", "/api/market/:path*", "/api/journal/:path*"],
};
