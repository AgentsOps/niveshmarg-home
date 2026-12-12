/**
 * Shark Exchange (https://docs.sharkexchange.in). Requests carry `api-key` and `signature`, the
 * hex HMAC-SHA256 of the exact query string sent, which includes `timestamp` in milliseconds.
 * Its error bodies and key permissions aren't documented, so errors are mapped by HTTP status.
 */
import { createHmac } from "node:crypto";
import type { AdapterContext, BrokerAdapter, Fill, Market, Order, SyncState } from "./adapter";
import { baseFrom, pacer } from "./adapter";
import type { Credentials } from "./crypto";
import { brokerFetch } from "./proxy";
import { BrokerError, retryAfter, safeMessage, send, type BrokerResponse } from "./http";
import { dec, listOf, parseTime, side, str } from "./numbers";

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
  const b = body as { message?: unknown; msg?: unknown; error?: unknown; details?: unknown } | null;
  const head = b?.message ?? b?.msg;
  return [head, b?.details].filter((value): value is string => typeof value === "string").join(": ")
    || (typeof b?.error === "string" ? b.error : "");
}

function code(body: unknown): number | null {
  const payload = body as { code?: unknown; error?: unknown } | null;
  const c = Number(payload?.code ?? payload?.error);
  return Number.isFinite(c) ? c : null;
}

export function sharkError(res: BrokerResponse, creds: Credentials): BrokerError {
  const said = safeMessage(message(res.body), [creds.apiKey, creds.apiSecret]);
  if (res.status === 429 || code(res.body) === 3020) return new BrokerError("rate_limit", "Shark's rate limit was hit; the sync will wait and retry.", retryAfter(res.headers));
  if (/\bip(?:v[46])?\b/i.test(said) && /white[\s-]*list|allow|not permitted|denied|restrict/i.test(said)) {
    return new BrokerError("ip", `Shark refused the outgoing IP: ${said}`);
  }
  if (/timestamp|recv|expired/i.test(said)) return new BrokerError("clock", `Shark refused the request's time: ${said}. Ask the server admin to turn on time sync (NTP).`);
  if (/permission|not allowed|unauthori[sz]ed access/i.test(said)) return new BrokerError("permission", `Shark says the key may not read trade history${said ? `: ${said}` : ""}.`);
  if (res.status === 401 || res.status === 403 || code(res.body) === 4002) {
    return new BrokerError("auth", `Shark rejected the API key or secret${said ? `: ${said}` : ""}.`);
  }
  return new BrokerError("exchange", `Shark answered with an error (HTTP ${res.status}${said ? `: ${said}` : ""}).`);
}

/** A signed GET; resolves with the body, or throws Shark's BrokerError. */
async function signedGet(base: string, creds: Credentials, path: string, params: Record<string, string | number>, ctx: AdapterContext): Promise<unknown> {
  const query = sharkQuery(params, (ctx.now ?? Date.now)());
  const res = await send({ base, method: "GET", path, query, headers: { "api-key": creds.apiKey, signature: sharkSignature(creds.apiSecret, query) }, fetchImpl: brokerFetch("shark", base, ctx) });
  const payload = res.body as { success?: unknown; error?: unknown } | null;
  const failed = payload?.success === false || (typeof payload?.error === "string" && payload.error !== "");
  if (res.status !== 200 || failed) throw sharkError(res, creds);
  return res.body;
}

// ---- normalising ------------------------------------------------------------------------------

function market(contractType: unknown): Market {
  return /future|delivery/i.test(String(contractType ?? "")) && !/perp/i.test(String(contractType)) ? "future" : "perpetual";
}

/**
 * One record of GET /v1/user-data/trade-history. Shark's docs call its `id` an order id, so the
 * fill's identity adds its time, quantity and price: partial fills of one order stay apart.
 */
export function sharkFill(r: Record<string, unknown>): Fill | null {
  const id = str(r.id);
  const s = side(r.side);
  const price = dec(r.price);
  const quantity = dec(r.quantity);
  const at = parseTime(r.time ?? r.createdAt ?? r.timestamp);
  const symbol = str(r.symbol);
  if (!id || !s || !price || !quantity || !at || !symbol) return null;
  const role = String(r.role ?? "").toLowerCase();
  const margin = str(r.marginAsset);
  return {
    externalId: `${id}|${at.getTime()}|${quantity}|${price}`,
    orderId: str(r.clientOrderId) ?? str(r.orderId),
    symbol,
    base: str(r.baseAsset),
    quote: str(r.quoteAsset),
    settle: margin ?? str(r.quoteAsset),
    market: market(r.contractType),
    side: s,
    quantity: quantity.replace(/^-/, ""),
    price,
    fee: dec(r.fee) ?? "0",
    feeAsset: margin ?? str(r.quoteAsset),
    realizedPnl: dec(r.realizedProfit),
    liquidity: role === "maker" || role === "taker" ? role : null,
    kind: /liquidat/i.test(String(r.type ?? "")) ? "liquidation" : "trade",
    executedAt: at,
    raw: r,
  };
}

/** One record of GET /v1/order/order-history (which has no order id; clientOrderId stands in). */
export function sharkOrder(r: Record<string, unknown>): Order | null {
  const symbol = str(r.symbol);
  const updated = parseTime(r.updatedAt ?? r.time);
  const id = str(r.clientOrderId) ?? str(r.orderId) ?? (symbol && updated ? `${symbol}|${updated.getTime()}|${str(r.side) ?? ""}|${str(r.origQty) ?? ""}` : null);
  if (!id || !symbol) return null;
  return {
    externalId: id,
    symbol,
    side: side(r.side),
    type: str(r.type),
    status: str(r.status),
    // the docs describe origQty as an INR amount before conversion; settled after a live check (plan, Phase 5)
    quantity: dec(r.origQty),
    filled: dec(r.executedQty) ?? dec(r.cumQty),
    avgPrice: dec(r.avgPrice),
    limitPrice: dec(r.price),
    stopPrice: dec(r.stopPrice),
    takeProfitPrice: null,
    createdAt: parseTime(r.createdAt),
    updatedAt: updated,
    raw: r,
  };
}

// ---- the sync ---------------------------------------------------------------------------------

const PAGE = 100;
const WINDOW_MS = 7 * 86_400_000; // date-range limits aren't documented; a week per request is safe
const OVERLAP_MS = 5 * 60_000;

/** Shark has no cursor: each feed walks forward in time windows, oldest first. */
export const shark: BrokerAdapter = {
  id: "shark",
  baseUrl: (env = process.env) => baseFrom(env, "BROKER_SHARK_URL", SHARK_BASE),

  async verify(creds, ctx = {}) {
    const body = await signedGet(this.baseUrl(ctx.env), creds, "/v1/wallet/futures-wallet/details", { marginAsset: "INR" }, ctx);
    const envelope = body as { data?: unknown; result?: unknown } | null;
    const wallet = (envelope?.data ?? envelope?.result ?? body) as { walletBalance?: unknown; marginBalance?: unknown } | null;
    if (dec(wallet?.walletBalance) === null && dec(wallet?.marginBalance) === null) {
      throw new BrokerError("exchange", "Shark didn't return its futures wallet details. Check that the key can read the futures account.");
    }
  },

  async *sync(creds, state, ctx) {
    const pace = pacer(ctx, 3_000); // Shark allows 60 requests a minute; one sync uses at most 20
    const base = this.baseUrl(ctx.env);
    const now = ctx.now ?? Date.now;
    let s: SyncState = { ...state };
    const feeds = [
      { key: "fills", path: "/v1/user-data/trade-history", time: (r: Record<string, unknown>) => parseTime(r.time ?? r.createdAt ?? r.timestamp) },
      { key: "orders", path: "/v1/order/order-history", time: (r: Record<string, unknown>) => parseTime(r.updatedAt ?? r.time) },
    ] as const;
    for (const feed of feeds) {
      const end = now();
      let from = typeof s[feed.key] === "number" ? (s[feed.key] as number) : ctx.backfillFrom;
      while (from < end) {
        const to = Math.min(from + WINDOW_MS, end);
        await pace();
        const rows = listOf(await signedGet(base, creds, feed.path, { startTimestamp: from, endTimestamp: to, sortOrder: "asc", pageSize: PAGE }, ctx));
        let next = to;
        if (rows.length >= PAGE) {
          // a full page: carry on from the last record's time (repeats at that instant are dropped)
          const last = rows.reduce((m, r) => Math.max(m, feed.time(r)?.getTime() ?? 0), 0);
          next = last > from ? last : from + 1;
        }
        from = next;
        s = { ...s, [feed.key]: from >= end ? Math.max(ctx.backfillFrom, end - OVERLAP_MS) : from };
        yield {
          fills: feed.key === "fills" ? rows.map(sharkFill).filter((f): f is Fill => f !== null) : [],
          orders: feed.key === "orders" ? rows.map(sharkOrder).filter((o): o is Order => o !== null) : [],
          state: s,
        };
      }
    }
  },
};
