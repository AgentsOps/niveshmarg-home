/** Security headers and the signed-in pages' Content Security Policy. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GOCHARTING_DEMO_SDK_URL } from "@/lib/gochart/config";
import { GA_INLINE, MOTION_PENDING } from "@/lib/inlineScripts";
import { CHART_EXTRA, contentSecurityPolicy, originOf, SECURITY_HEADERS } from "@/lib/security/headers";
import { proxy } from "@/proxy";
import { PLAIN_COOKIE } from "@/server/auth/cookie";

/** The policy as directive → sources. */
function parse(csp: string): Record<string, string[]> {
  return Object.fromEntries(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources]));
}

const sha = (text: string) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;

describe("content security policy", () => {
  const base = { nonce: "abc123", scriptHashes: ["sha256-AAA"] };

  it("runs only scripts with the nonce, a listed hash, or loaded by those", () => {
    const p = parse(contentSecurityPolicy(base));
    expect(p["script-src"]).toEqual(["'self'", "'nonce-abc123'", "'strict-dynamic'", "'sha256-AAA'"]);
    expect(p["script-src"]).not.toContain("'unsafe-inline'");
    expect(p["script-src"]).not.toContain("'unsafe-eval'");
    expect(p["object-src"]).toEqual(["'none'"]);
    expect(p["frame-ancestors"]).toEqual(["'none'"]);
    expect(p["base-uri"]).toEqual(["'self'"]);
    expect(p["form-action"]).toEqual(["'self'"]);
    expect(p["connect-src"]).toContain("'self'");
  });

  it("lets next dev use eval and its hot-reload socket", () => {
    const p = parse(contentSecurityPolicy({ ...base, dev: true }));
    expect(p["script-src"]).toContain("'unsafe-eval'");
    expect(p["connect-src"]).toContain("ws:");
  });

  it("opens what the chart's SDK needs on /go/chart only: its origins and eval", () => {
    const origin = originOf(GOCHARTING_DEMO_SDK_URL)!;
    expect(origin).toBe("https://gocharting.com");
    const p = parse(contentSecurityPolicy({ ...base, chartOrigin: origin }));
    for (const d of ["style-src", "img-src", "font-src", "connect-src", "frame-src"]) expect(p[d]).toEqual(expect.arrayContaining([origin, ...CHART_EXTRA]));
    expect(p["script-src"]).toContain("'unsafe-eval'");
    expect(contentSecurityPolicy(base)).not.toContain(origin);
    expect(contentSecurityPolicy(base)).not.toContain("bootstrapcdn");
    expect(originOf("not a url")).toBeUndefined();
    expect(originOf("javascript:alert(1)")).toBeUndefined();
  });

  it("allows same-origin SSE/WS streams without external Yahoo or Binance origins", () => {
    const p = parse(contentSecurityPolicy(base));
    expect(p["connect-src"]).toContain("'self'");
    expect(p["connect-src"].join(" ")).not.toContain("binance");
    expect(p["connect-src"].join(" ")).not.toContain("yahoo");
  });

  it("keeps the root layout's inline scripts in one place, so their hashes match", () => {
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    expect(layout).toContain("{ __html: MOTION_PENDING }");
    expect(layout).toContain("{GA_INLINE}");
    expect(layout).not.toMatch(/gtag\('config'/);
  });
});

describe("headers on every response", () => {
  it("include nosniff, referrer, framing, permissions, COOP and HSTS", () => {
    const h = Object.fromEntries(SECURITY_HEADERS.map(({ key, value }) => [key, value]));
    expect(h).toMatchObject({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "SAMEORIGIN",
      "Cross-Origin-Opener-Policy": "same-origin",
    });
    expect(h["Permissions-Policy"]).toContain("camera=()");
    expect(h["Strict-Transport-Security"]).toMatch(/^max-age=\d{7,}/);
  });
});

describe("proxy's CSP", () => {
  const req = (path: string, cookie?: string) => new NextRequest(new URL(path, "http://localhost:3000"), { headers: cookie ? { cookie } : {} });
  const signedIn = `${PLAIN_COOKIE}=abc`;

  it("gives signed-in pages a fresh nonce, in the response and in the request Next.js renders", () => {
    const a = proxy(req("/dashboard", signedIn));
    const b = proxy(req("/dashboard", signedIn));
    const csp = a.headers.get("content-security-policy")!;
    expect(csp).toMatch(/'nonce-[A-Za-z0-9+/=]{20,}'/);
    expect(a.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
    expect(b.headers.get("content-security-policy")).not.toBe(csp);
    // the layout's inline scripts, by hash
    expect(csp).toContain(sha(MOTION_PENDING));
    expect(csp).toContain(sha(GA_INLINE));
  });

  it("covers /login without a session, and doesn't send it to itself", () => {
    const res = proxy(req("/login?next=%2Fdashboard"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toContain("'strict-dynamic'");
  });

  it("adds the SDK origin on the chart, and nothing to APIs", () => {
    expect(proxy(req("/go/chart/BINANCE:BTCUSDT", signedIn)).headers.get("content-security-policy")).toContain("https://gocharting.com");
    expect(proxy(req("/dashboard", signedIn)).headers.get("content-security-policy")).not.toContain("gocharting");
    expect(proxy(req("/api/dashboard/price?pair=BTCUSDT", signedIn)).headers.get("content-security-policy")).toBeNull();
  });
});
