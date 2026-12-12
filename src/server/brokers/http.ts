/**
 * The one way the app talks to an exchange: a fixed base URL per exchange, a 15-second timeout,
 * redirects refused, JSON only. Failures become a BrokerError with a kind the sync can act on and
 * a message safe to store and show (never the key, the secret or request headers).
 */

export type BrokerErrorKind =
  /** The key or secret is wrong, deleted or for another environment. */
  | "auth"
  /** The key is fine but this server's IP isn't on its whitelist. */
  | "ip"
  /** The key may not read this data. */
  | "permission"
  /** The server's clock is too far from the exchange's. */
  | "clock"
  | "rate_limit"
  | "network"
  /** Anything else the exchange refused or broke on. */
  | "exchange";

export class BrokerError extends Error {
  constructor(
    readonly kind: BrokerErrorKind,
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "BrokerError";
  }

  /** Whether the user has to fix something (a new key, a whitelist) before syncing can resume. */
  get needsUser(): boolean {
    return this.kind === "auth" || this.kind === "ip" || this.kind === "permission";
  }
}

/** Environment settings: process.env, or a plain object in tests. */
export type Env = Record<string, string | undefined>;

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface RequestSpec {
  base: string;
  method: "GET" | "POST";
  path: string;
  /** Already encoded, without the leading "?"; sent exactly as given (it is what was signed). */
  query?: string;
  /** Sent exactly as given (it is what was signed). */
  body?: string;
  headers: Record<string, string>;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}

export interface BrokerResponse {
  status: number;
  body: unknown;
  headers: Headers;
}

export const USER_AGENT = "niveshmarg-edge/1.0 (+read-only trade sync)";

/**
 * Whether a base URL may be used: https, or http to this machine only (a local fake exchange in
 * tests and development). Anything else is refused before a request is made.
 */
export function allowedBase(base: string): boolean {
  try {
    const u = new URL(base);
    if (u.username || u.password || u.search || u.hash) return false;
    if (u.protocol === "https:") return true;
    return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  } catch {
    return false;
  }
}

/** Sends one request; resolves with any HTTP status (the adapter decides what it means). */
export async function send(spec: RequestSpec): Promise<BrokerResponse> {
  if (!allowedBase(spec.base)) throw new BrokerError("network", "This exchange's address is not allowed.");
  const url = `${spec.base.replace(/\/$/, "")}${spec.path}${spec.query ? `?${spec.query}` : ""}`;
  const fetchImpl = spec.fetchImpl ?? ((u: string, init: RequestInit) => fetch(u, init));
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: spec.method,
      headers: { accept: "application/json", "user-agent": USER_AGENT, ...spec.headers },
      body: spec.method === "GET" ? undefined : spec.body,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(spec.timeoutMs ?? 15_000),
    });
  } catch (err) {
    if (err instanceof BrokerError) throw err;
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    throw new BrokerError("network", timedOut ? "The exchange didn't answer within 15 seconds." : "Couldn't reach the exchange.");
  }
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { nonJson: text.slice(0, 200) };
    }
  }
  return { status: res.status, body, headers: res.headers };
}

/**
 * A short message from an exchange's error body, with anything secret removed: the key and
 * secret if echoed back, and long token-like strings.
 */
export function safeMessage(raw: unknown, secrets: string[] = []): string {
  let text = typeof raw === "string" ? raw : raw == null ? "" : JSON.stringify(raw);
  for (const s of secrets) if (s && s.length >= 4) text = text.split(s).join("…");
  text = text.replace(/[A-Za-z0-9+/_-]{32,}/g, "…");
  return text.replace(/\s+/g, " ").trim().slice(0, 160);
}

/** Milliseconds to wait from a 429's headers (Retry-After seconds, or Delta's X-RATE-LIMIT-RESET ms). */
export function retryAfter(headers: Headers): number | undefined {
  const delta = Number(headers.get("x-rate-limit-reset"));
  if (Number.isFinite(delta) && delta > 0) return delta;
  const seconds = Number(headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : undefined;
}
