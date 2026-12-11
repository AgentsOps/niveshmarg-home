/**
 * The session cookie's name and options, and the `next` redirect check. No database here, so
 * Proxy (src/proxy.ts) and tests can import it.
 */

/**
 * Secure cookies by default in production. AUTH_COOKIE_SECURE=false allows signing in over plain
 * http (a production build reached by IP address without TLS); browsers treat localhost as secure
 * either way.
 */
export function cookieSecure(env: Record<string, string | undefined> = process.env): boolean {
  const flag = env.AUTH_COOKIE_SECURE?.trim().toLowerCase();
  if (flag === "false" || flag === "0") return false;
  if (flag === "true" || flag === "1") return true;
  return env.NODE_ENV === "production";
}

/** `__Host-` makes the browser refuse the cookie unless it is Secure, host-only and Path=/. */
export const SECURE_COOKIE = "__Host-nm_session";
export const PLAIN_COOKIE = "nm_session";

export function sessionCookieName(env: Record<string, string | undefined> = process.env): string {
  return cookieSecure(env) ? SECURE_COOKIE : PLAIN_COOKIE;
}

export function sessionCookieOptions(expiresAt: Date, env: Record<string, string | undefined> = process.env) {
  return { httpOnly: true, secure: cookieSecure(env), sameSite: "lax" as const, path: "/", expires: expiresAt };
}

/** Where to go after signing in when there's no `next`. */
export const AFTER_LOGIN = "/dashboard";

/**
 * `next` as a path on this site, or null. Refuses anything that would leave it: `//host`,
 * `/\host`, `https://…`, `javascript:…`, and control characters; and /login itself.
 */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || next.length > 2000 || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return null;
  let url: URL;
  try {
    url = new URL(next, "http://site.invalid");
  } catch {
    return null;
  }
  if (url.origin !== "http://site.invalid" || url.pathname === "/login" || url.pathname.startsWith("/login/")) return null;
  return url.pathname + url.search + url.hash;
}
