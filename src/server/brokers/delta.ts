/**
 * Delta Exchange India (https://docs.delta.exchange). Keys from Delta India work only against
 * api.india.delta.exchange. Requests carry `api-key`, `timestamp` (Unix seconds) and `signature`,
 * the hex HMAC-SHA256 of METHOD + timestamp + path + "?query" + body, valid for 5 seconds.
 */
import { createHmac } from "node:crypto";
import type { BrokerAdapter } from "./adapter";
import { baseFrom } from "./adapter";
import type { Credentials } from "./crypto";
import { BrokerError, retryAfter, safeMessage, send, type BrokerResponse } from "./http";

export const DELTA_BASE = "https://api.india.delta.exchange";

export function deltaSignature(secret: string, method: string, timestamp: string, path: string, query: string, body: string): string {
  return createHmac("sha256", secret)
    .update(method + timestamp + path + (query ? `?${query}` : "") + body)
    .digest("hex");
}

/** Delta's error code: `{error: {code}}` or `{error: "Code"}`, as its docs show both. */
function errorCode(body: unknown): string {
  const err = (body as { error?: unknown } | null)?.error;
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && typeof (err as { code?: unknown }).code === "string") return (err as { code: string }).code;
  return "";
}

function clientIp(body: unknown): string | null {
  const ip = (body as { error?: { context?: { client_ip?: unknown } } } | null)?.error?.context?.client_ip;
  return typeof ip === "string" ? ip : null;
}

/** Turns a failed response into a BrokerError the user can act on. */
export function deltaError(res: BrokerResponse, creds: Credentials): BrokerError {
  const code = errorCode(res.body);
  if (res.status === 429) return new BrokerError("rate_limit", "Delta's rate limit was hit; the sync will wait and retry.", retryAfter(res.headers));
  switch (code) {
    case "invalid_api_key":
      return new BrokerError("auth", "Delta rejected the API key. It must be a Delta Exchange India key (keys from the global site don't work), and not deleted or regenerated.");
    case "ip_not_whitelisted_for_api_key": {
      const ip = clientIp(res.body);
      return new BrokerError("ip", `Delta needs this server's IP${ip ? ` (${ip})` : ""} added to the key's whitelisted IPs.`);
    }
    case "SignatureExpired":
      return new BrokerError("clock", "Delta says the request had expired: this server's clock is more than 5 seconds out. Ask the server admin to turn on time sync (NTP).");
    case "UnauthorizedApiAccess":
      return new BrokerError("permission", "The key isn't allowed to read trade history. Give it the Read Data permission.");
    case "Signature Mismatch":
    case "SignatureMismatch":
      return new BrokerError("auth", "Delta couldn't verify the request: the API secret doesn't match the key.");
  }
  if (res.status === 401 || res.status === 403) {
    if (safeMessage(res.body).includes("CDN")) return new BrokerError("exchange", "Delta's network blocked the request; try again later.");
    return new BrokerError("auth", `Delta refused the key${code ? ` (${safeMessage(code, [creds.apiKey, creds.apiSecret])})` : ""}.`);
  }
  return new BrokerError("exchange", `Delta answered with an error (HTTP ${res.status}${code ? `, ${safeMessage(code, [creds.apiKey, creds.apiSecret])}` : ""}).`);
}

export const delta: BrokerAdapter = {
  id: "delta",
  baseUrl: (env = process.env) => baseFrom(env, "BROKER_DELTA_URL", DELTA_BASE),

  async verify(creds, ctx = {}) {
    const path = "/v2/fills";
    const query = "page_size=1";
    const timestamp = String(Math.floor((ctx.now ?? Date.now)() / 1000));
    const res = await send({
      base: this.baseUrl(ctx.env),
      method: "GET",
      path,
      query,
      headers: { "api-key": creds.apiKey, timestamp, signature: deltaSignature(creds.apiSecret, "GET", timestamp, path, query, "") },
      fetchImpl: ctx.fetchImpl,
    });
    if (res.status !== 200 || (res.body as { success?: unknown } | null)?.success !== true) throw deltaError(res, creds);
  },
};
