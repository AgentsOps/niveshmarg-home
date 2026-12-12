import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { cookieSecure, PLAIN_COOKIE, safeNext, SECURE_COOKIE, sessionCookieName, sessionCookieOptions } from "@/server/auth/cookie";
import { config, proxy } from "@/proxy";

describe("next redirect", () => {
  it("keeps paths on this site", () => {
    expect(safeNext("/go/chart/BINANCE:BTCUSDT?tf=1h")).toBe("/go/chart/BINANCE:BTCUSDT?tf=1h");
    expect(safeNext("/dashboard#top")).toBe("/dashboard#top");
    expect(safeNext("/a/../dashboard")).toBe("/dashboard");
    expect(safeNext("/%0d%0aSet-Cookie:x")).toBe("/%0d%0aSet-Cookie:x"); // stays percent-encoded: harmless
  });

  it("refuses anything that leaves it, and /login itself", () => {
    for (const bad of [
      null,
      "",
      "dashboard",
      "//evil.example",
      "/\\evil.example",
      "/\\/evil.example",
      "https://evil.example/",
      "javascript:alert(1)",
      "/\tevil",
      "/\u0000x",
      "/login",
      "/login?next=/x",
      "/" + "a".repeat(2001),
    ]) {
      expect(safeNext(bad), String(bad)).toBeNull();
    }
  });
});

describe("session cookie", () => {
  it("is Secure with the __Host- name in production, unless turned off", () => {
    expect(cookieSecure({ NODE_ENV: "production" })).toBe(true);
    expect(cookieSecure({ NODE_ENV: "development" })).toBe(false);
    expect(cookieSecure({ NODE_ENV: "production", AUTH_COOKIE_SECURE: "false" })).toBe(false);
    expect(cookieSecure({ NODE_ENV: "development", AUTH_COOKIE_SECURE: "true" })).toBe(true);
    expect(sessionCookieName({ NODE_ENV: "production" })).toBe(SECURE_COOKIE);
    expect(sessionCookieName({ NODE_ENV: "test" })).toBe(PLAIN_COOKIE);
    const expires = new Date("2026-12-18T00:00:00Z");
    expect(sessionCookieOptions(expires, { NODE_ENV: "production" })).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/", expires });
  });
});

describe("proxy", () => {
  const req = (path: string, cookie?: string) =>
    new NextRequest(new URL(path, "http://localhost:3000"), { headers: cookie ? { cookie } : {} });

  it("sends pages without a session cookie to /login, keeping where they were going", () => {
    const res = proxy(req("/go/chart/BINANCE:BTCUSDT?tf=1h"));
    expect(res.status).toBe(307);
    const to = new URL(res.headers.get("location")!);
    expect(to.pathname).toBe("/login");
    expect(to.searchParams.get("next")).toBe("/go/chart/BINANCE:BTCUSDT?tf=1h");
  });

  it("answers APIs without a session cookie with 401", async () => {
    const res = proxy(req("/api/gochart/history/BINANCE:BTCUSDT?tf=1h"));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Sign in to use this." });
  });

  it("lets a request with either cookie through to the real check", () => {
    for (const name of [SECURE_COOKIE, PLAIN_COOKIE]) {
      const res = proxy(req("/dashboard?x=1", `${name}=abc`));
      expect(res.status).toBe(200);
      expect(res.headers.get("x-middleware-request-x-nm-path")).toBe("/dashboard?x=1");
    }
  });

  it("covers the signed-in areas and /login (for its CSP), nothing else public", () => {
    expect(config.matcher).toEqual(["/dashboard/:path*", "/admin/:path*", "/account/:path*", "/go/chart/:path*", "/login", "/api/gochart/:path*", "/api/dashboard/:path*", "/api/market/:path*", "/api/journal/:path*"]);
  });
});

function filesNamed(dir: string, file: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) filesNamed(path, file, found);
    else if (name === file) found.push(path);
  }
  return found;
}

describe("signed-in pages", () => {
  it("all check the session themselves, not only through Proxy", () => {
    // (app) is the route group behind the sidebar: every page in it is signed-in only
    const pages = ["go/chart", "(app)", "account"].flatMap((area) => filesNamed(join(process.cwd(), "src/app", area), "page.tsx"));
    expect(pages.length).toBeGreaterThanOrEqual(7);
    for (const page of pages) {
      expect(readFileSync(page, "utf8"), page).toMatch(/await require(User|Role)\(/);
    }
  });
});

describe("signed-in API routes (chart and dashboard)", () => {
  const files = ["gochart", "dashboard"].flatMap((area) => filesNamed(join(process.cwd(), "src/app/api", area), "route.ts"));

  it("all check the session first", () => {
    expect(files.length).toBeGreaterThanOrEqual(15);
    for (const file of files) {
      const src = readFileSync(file, "utf8");
      const handlers = [...src.matchAll(/^export (?:async )?function (?:GET|POST|PUT|PATCH|DELETE)\([^)]*\) \{\n(.*)\n(.*)\n/gm)];
      expect(handlers.length, file).toBeGreaterThan(0);
      for (const h of handlers) {
        expect(h[1].trim(), file).toBe("const user = await requireApiUser();");
        expect(h[2].trim(), file).toBe("if (user instanceof Response) return user;");
      }
    }
  });
});
