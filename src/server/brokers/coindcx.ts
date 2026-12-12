/**
 * CoinDCX (https://docs.coindcx.com). Authenticated calls are POSTs whose JSON body includes
 * `timestamp` (ms); `X-AUTH-SIGNATURE` is the hex HMAC-SHA256 of that exact compact JSON string,
 * which is also the string sent.
 */
import { createHmac } from "node:crypto";
import type { BrokerAdapter } from "./adapter";
import { baseFrom } from "./adapter";
import type { Credentials } from "./crypto";
import { BrokerError, retryAfter, safeMessage, send, type BrokerResponse } from "./http";

export const COINDCX_BASE = "https://api.coindcx.com";

export function coindcxSignature(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

/** The compact JSON body, with `timestamp` added: the string that is both signed and sent. */
export function coindcxBody(params: Record<string, unknown>, timestamp: number): string {
  return JSON.stringify({ ...params, timestamp });
}

function message(body: unknown): string {
  const b = body as { message?: unknown; error?: unknown } | null;
  return typeof b?.message === "string" ? b.message : typeof b?.error === "string" ? b.error : "";
}

export function coindcxError(res: BrokerResponse, creds: Credentials): BrokerError {
  const said = safeMessage(message(res.body), [creds.apiKey, creds.apiSecret]);
  if (res.status === 429) return new BrokerError("rate_limit", "CoinDCX's rate limit was hit; the sync will wait and retry.", retryAfter(res.headers));
  if (/ip/i.test(said) && /bind|whitelist|not allowed|mismatch/i.test(said)) return new BrokerError("ip", `CoinDCX refused this server's IP; the key may be bound to another IP: ${said}`);
  if (/timestamp/i.test(said)) return new BrokerError("clock", `CoinDCX refused the request's time: ${said}. Ask the server admin to turn on time sync (NTP).`);
  if (res.status === 401 || res.status === 403 || /invalid credentials|invalid api key|signature/i.test(said)) {
    return new BrokerError("auth", `CoinDCX rejected the API key or secret${said ? `: ${said}` : ""}.`);
  }
  return new BrokerError("exchange", `CoinDCX answered with an error (HTTP ${res.status}${said ? `: ${said}` : ""}).`);
}

export const coindcx: BrokerAdapter = {
  id: "coindcx",
  baseUrl: (env = process.env) => baseFrom(env, "BROKER_COINDCX_URL", COINDCX_BASE),

  async verify(creds, ctx = {}) {
    const body = coindcxBody({ limit: 1 }, (ctx.now ?? Date.now)());
    const res = await send({
      base: this.baseUrl(ctx.env),
      method: "POST",
      path: "/exchange/v1/orders/trade_history",
      body,
      headers: { "content-type": "application/json", "x-auth-apikey": creds.apiKey, "x-auth-signature": coindcxSignature(creds.apiSecret, body) },
      fetchImpl: ctx.fetchImpl,
    });
    if (res.status !== 200 || !Array.isArray(res.body)) throw coindcxError(res, creds);
  },
};
