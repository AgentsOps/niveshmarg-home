/**
 * Security headers. Every response gets SECURITY_HEADERS (next.config.ts). Signed-in pages and
 * /login also get a Content Security Policy from the proxy (src/proxy.ts) with a fresh nonce per
 * request: those pages render per request anyway, which nonces need. The public pages are static,
 * so they get no CSP.
 *
 * No imports: next.config.ts loads this file directly.
 */

/** Sent with every response. HSTS only counts over HTTPS, where browsers then refuse plain HTTP for a year. */
export const SECURITY_HEADERS: { key: string; value: string }[] = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

/** Live crypto & metals WebSockets connect to same-origin `/ws/live/`, so `'self'` suffices. */
export const CRYPTO_STREAMS: string[] = [];

/**
 * What the GoCharting SDK loads besides its own script's origin (seen in Chrome's CSP reports):
 * exchange and coin logos from www.gocharting.com, Bootstrap's icon font from its CDN.
 */
export const CHART_EXTRA = ["https://www.gocharting.com", "https://maxcdn.bootstrapcdn.com"];

/** Google Analytics 4 (loaded by the root layout), as Google's CSP guide lists it. */
const GA_CONNECT = ["https://*.google-analytics.com", "https://*.analytics.google.com", "https://*.googletagmanager.com"];
const GA_IMG = ["https://*.google-analytics.com", "https://*.googletagmanager.com"];
/** Coin icons served locally or via approved static CDN. */
const COIN_IMG = ["https://s2.coinmarketcap.com"];

export interface CspOptions {
  /** This request's nonce (base64). */
  nonce: string;
  /** 'sha256-…' sources for the root layout's inline scripts. */
  scriptHashes: string[];
  /** next dev: React needs eval for its debugging, and hot reload a websocket. */
  dev?: boolean;
  /**
   * On /go/chart: the GoCharting SDK's origin. The chart page also allows CHART_EXTRA and eval,
   * which the SDK and its panels need to run.
   */
  chartOrigin?: string;
}

/**
 * The policy for signed-in pages. Scripts run only with this request's nonce (Next.js puts it on
 * its own scripts), a listed hash, or when loaded by such a script ('strict-dynamic': gtag.js and
 * the GoCharting SDK, which next/script adds). No eval, except on the chart page, where the SDK
 * can't run without it. Inline styles stay allowed: React's style attributes and the chart SDK
 * need them, and they can't run code.
 */
export function contentSecurityPolicy({ nonce, scriptHashes, dev = false, chartOrigin }: CspOptions): string {
  const chart = chartOrigin ? [...new Set([chartOrigin, ...CHART_EXTRA])] : [];
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...scriptHashes.map((h) => `'${h}'`), ...(dev || chartOrigin ? ["'unsafe-eval'"] : [])]],
    ["style-src", ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", ...chart]],
    ["img-src", ["'self'", "data:", "blob:", ...GA_IMG, ...COIN_IMG, ...chart]],
    ["font-src", ["'self'", "data:", "https://fonts.gstatic.com", ...chart]],
    ["connect-src", ["'self'", ...GA_CONNECT, ...chart, ...(dev ? ["ws:"] : [])]],
    ["worker-src", ["'self'", "blob:"]],
    ["frame-src", ["'self'", ...chart]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
  ];
  return directives.map(([name, sources]) => `${name} ${sources.join(" ")}`).join("; ");
}

/** The origin of a URL, or undefined if it isn't an absolute http(s) URL. */
export function originOf(url: string): string | undefined {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : undefined;
  } catch {
    return undefined;
  }
}
