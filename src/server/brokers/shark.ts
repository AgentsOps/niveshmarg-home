/**
 * Shark Exchange (https://docs.sharkexchange.in). Requests carry `api-key` and `signature`, the
 * hex HMAC-SHA256 of the exact query string sent, which includes `timestamp` in milliseconds.
 * Its error bodies and key permissions aren't documented, so errors are mapped by HTTP status.
 */
import { createHmac } from "node:crypto";
import type { BrokerAdapter } from "./adapter";
import { baseFrom } from "./adapter";
import type { Credentials } from "./crypto";
import { BrokerError, retryAfter, safeMessage, send, type BrokerResponse } from "./http";

export const SHARK_BASE = "https://api.sharkexchange.in";

export function sharkSignature(secret: string, query: string): string {
  return createHmac("sha256", secret).update(query).digest("hex");
}

/** `k=v&k=v` in the order given, with `timestamp` last: the string that is both signed and sent. */
export function sharkQuery(params: Record<string, string | number>, timestamp: number): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) q.append(k, String(v));
  q.append("timestamp", String(timestamp));
  return q.toString();
}

function message(body: unknown): string {
  const b = body as { message?: unknown; msg?: unknown; error?: unknown } | null;
  return typeof b?.message === "string" ? b.message : typeof b?.msg === "string" ? b.msg : typeof b?.error === "string" ? b.error : "";
}

function code(body: unknown): number | null {
  const c = Number((body as { code?: unknown } | null)?.code);
  return Number.isFinite(c) ? c : null;
}

export function sharkError(res: BrokerResponse, creds: Credentials): BrokerError {
  const said = safeMessage(message(res.body), [creds.apiKey, creds.apiSecret]);
  if (res.status === 429 || code(res.body) === 3020) return new BrokerError("rate_limit", "Shark's rate limit was hit; the sync will wait and retry.", retryAfter(res.headers));
  if (/ip/i.test(said) && /whitelist|allow|not permitted/i.test(said)) return new BrokerError("ip", `Shark refused this server's IP: ${said}`);
  if (/timestamp|recv|expired/i.test(said)) return new BrokerError("clock", `Shark refused the request's time: ${said}. Ask the server admin to turn on time sync (NTP).`);
  if (/permission|not allowed|unauthori[sz]ed access/i.test(said)) return new BrokerError("permission", `Shark says the key may not read trade history${said ? `: ${said}` : ""}.`);
  if (res.status === 401 || res.status === 403) return new BrokerError("auth", `Shark rejected the API key or secret${said ? `: ${said}` : ""}.`);
  return new BrokerError("exchange", `Shark answered with an error (HTTP ${res.status}${said ? `: ${said}` : ""}).`);
}

export const shark: BrokerAdapter = {
  id: "shark",
  baseUrl: (env = process.env) => baseFrom(env, "BROKER_SHARK_URL", SHARK_BASE),

  async verify(creds, ctx = {}) {
    const query = sharkQuery({ pageSize: 1 }, (ctx.now ?? Date.now)());
    const res = await send({
      base: this.baseUrl(ctx.env),
      method: "GET",
      path: "/v1/user-data/trade-history",
      query,
      headers: { "api-key": creds.apiKey, signature: sharkSignature(creds.apiSecret, query) },
      fetchImpl: ctx.fetchImpl,
    });
    const failed = (res.body as { success?: unknown; status?: unknown } | null)?.success === false;
    if (res.status !== 200 || failed) throw sharkError(res, creds);
  },
};
