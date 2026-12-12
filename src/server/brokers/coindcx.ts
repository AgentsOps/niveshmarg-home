/**
 * CoinDCX (https://docs.coindcx.com). Authenticated calls are POSTs whose JSON body includes
 * `timestamp` (ms); `X-AUTH-SIGNATURE` is the hex HMAC-SHA256 of that exact compact JSON string,
 * which is also the string sent.
 */
import { createHash, createHmac } from "node:crypto";
import type { AdapterContext, BrokerAdapter, Fill, Order, SyncState } from "./adapter";
import { baseFrom, pacer } from "./adapter";
import type { Credentials } from "./crypto";
import { brokerFetch } from "./proxy";
import { BrokerError, retryAfter, safeMessage, send, type BrokerResponse } from "./http";
import { dec, listOf, parseTime, side, str } from "./numbers";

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

/** A signed POST; resolves with the body, or throws CoinDCX's BrokerError. */
async function signedPost(base: string, creds: Credentials, path: string, params: Record<string, unknown>, ctx: AdapterContext): Promise<unknown> {
  const body = coindcxBody(params, (ctx.now ?? Date.now)());
  const res = await send({
    base,
    method: "POST",
    path,
    body,
    headers: { "content-type": "application/json", "x-auth-apikey": creds.apiKey, "x-auth-signature": coindcxSignature(creds.apiSecret, body) },
    fetchImpl: brokerFetch("coindcx", base, ctx),
  });
  const failed = res.body && typeof res.body === "object" && !Array.isArray(res.body) && (res.body as { status?: unknown }).status === "error";
  if (res.status !== 200 || failed) throw coindcxError(res, creds);
  return res.body;
}

// ---- normalising ------------------------------------------------------------------------------

/** A spot market's coin and quote, from GET /exchange/v1/markets_details. */
export interface SpotMarket {
  base: string | null;
  quote: string | null;
}

/** One record of the spot trade history. The fee is taken to be in the quote (to confirm live). */
export function coindcxSpotFill(r: Record<string, unknown>, m: SpotMarket | undefined): Fill | null {
  const id = str(r.id);
  const s = side(r.side);
  const price = dec(r.price);
  const quantity = dec(r.quantity);
  const at = parseTime(r.timestamp);
  const symbol = str(r.symbol);
  if (!id || !s || !price || !quantity || !at || !symbol) return null;
  return {
    externalId: `spot:${id}`,
    orderId: str(r.order_id),
    symbol,
    base: m?.base ?? null,
    quote: m?.quote ?? null,
    settle: m?.quote ?? null,
    market: "spot",
    side: s,
    quantity,
    price,
    fee: dec(r.fee_amount) ?? "0",
    feeAsset: m?.quote ?? null,
    realizedPnl: null,
    liquidity: null,
    kind: "trade",
    executedAt: at,
    raw: r,
  };
}

/** "B-BTC_USDT" → BTC / USDT. */
export function pairAssets(pair: string): { base: string | null; quote: string | null } {
  const m = /^[A-Z]+-([A-Z0-9]+)_([A-Z0-9]+)$/.exec(pair);
  return m ? { base: m[1], quote: m[2] } : { base: null, quote: null };
}

/**
 * One futures fill. They carry no id, so the identity is a hash of what makes one unique. The fee
 * is taken to be in the margin currency (the docs disagree for INR margin; to confirm live).
 */
export function coindcxFuturesFill(r: Record<string, unknown>, pair: string, margin: string): Fill | null {
  const s = side(r.side);
  const price = dec(r.price);
  const quantity = dec(r.quantity);
  const at = parseTime(r.timestamp);
  if (!s || !price || !quantity || !at) return null;
  const orderId = str(r.order_id);
  const identity = [margin, pair, orderId ?? "", String(r.timestamp), price, quantity, s].join("|");
  const { base, quote } = pairAssets(str(r.pair) ?? pair);
  return {
    externalId: `fut:${createHash("sha256").update(identity).digest("hex").slice(0, 40)}`,
    orderId,
    symbol: str(r.pair) ?? pair,
    base,
    quote,
    settle: margin,
    market: "perpetual",
    side: s,
    quantity: quantity.replace(/^-/, ""),
    price,
    fee: dec(r.fee_amount) ?? "0",
    feeAsset: margin,
    realizedPnl: null,
    liquidity: r.is_maker === true ? "maker" : r.is_maker === false ? "taker" : null,
    kind: "trade",
    executedAt: at,
    raw: r,
  };
}

/** One futures order. */
export function coindcxOrder(r: Record<string, unknown>): Order | null {
  const id = str(r.id);
  const symbol = str(r.pair);
  if (!id || !symbol) return null;
  const total = Number(r.total_quantity);
  const left = Number(r.remaining_quantity ?? 0) + Number(r.cancelled_quantity ?? 0);
  return {
    externalId: id,
    symbol,
    side: side(r.side),
    type: str(r.order_type),
    status: str(r.status),
    quantity: dec(r.total_quantity),
    filled: Number.isFinite(total) && Number.isFinite(left) ? dec(Math.max(0, total - left)) : null,
    avgPrice: dec(r.avg_price),
    limitPrice: dec(r.price),
    stopPrice: dec(r.stop_price),
    takeProfitPrice: null,
    createdAt: parseTime(r.created_at),
    updatedAt: parseTime(r.updated_at),
    raw: r,
  };
}

// ---- the sync ---------------------------------------------------------------------------------

const SPOT_PAGE = 500;
const FUT_PAGE = 100;
const MARGINS = ["USDT", "INR"] as const;
const ORDER_STATUSES = "open,filled,partially_filled,partially_cancelled,cancelled,rejected,untriggered";
const ORDER_PAGES = 3; // newest orders, per side and margin currency, each sync
const MAX_FUT_PAGES = 20;
const MARKETS_TTL = 3_600_000;
let markets: { map: Map<string, SpotMarket>; at: number } | null = null;

export function forgetCoindcxMarkets(): void {
  markets = null;
}

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

interface CoindcxState extends SyncState {
  /** The last spot trade id read. */
  spotFromId?: number;
  /** Futures pairs seen so far: from positions, orders and earlier syncs. */
  pairs?: string[];
  /** Where the next futures read starts (ms; read by whole UTC days). */
  futuresFrom?: number;
}

export const coindcx: BrokerAdapter = {
  id: "coindcx",
  baseUrl: (env = process.env) => baseFrom(env, "BROKER_COINDCX_URL", COINDCX_BASE),

  async verify(creds, ctx = {}) {
    const body = await signedPost(this.baseUrl(ctx.env), creds, "/exchange/v1/orders/trade_history", { limit: 1 }, ctx);
    if (!Array.isArray(body)) throw new BrokerError("exchange", "CoinDCX answered in an unexpected way; try again later.");
  },

  async *sync(creds, state, ctx) {
    const pace = pacer(ctx, 500);
    const base = this.baseUrl(ctx.env);
    const now = ctx.now ?? Date.now;
    let s: CoindcxState = { ...state };
    const post = async (path: string, params: Record<string, unknown>) => {
      await pace();
      return signedPost(base, creds, path, params, ctx);
    };

    // spot: oldest first, by trade id
    if (!markets || now() - markets.at > MARKETS_TTL) {
      await pace();
      const res = await send({ base, method: "GET", path: "/exchange/v1/markets_details", headers: {}, fetchImpl: brokerFetch("coindcx", base, ctx) });
      const map = new Map<string, SpotMarket>();
      if (res.status === 200) for (const m of listOf(res.body)) if (str(m.symbol)) map.set(str(m.symbol)!, { base: str(m.target_currency_short_name), quote: str(m.base_currency_short_name) });
      if (map.size) markets = { map, at: now() };
    }
    for (;;) {
      const fromId = s.spotFromId;
      const rows = listOf(await post("/exchange/v1/orders/trade_history", fromId ? { from_id: fromId, limit: SPOT_PAGE, sort: "asc" } : { from_timestamp: ctx.backfillFrom, to_timestamp: now(), limit: SPOT_PAGE, sort: "asc" }));
      const lastId = rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), fromId ?? 0);
      s = { ...s, spotFromId: lastId || fromId };
      yield { fills: rows.map((r) => coindcxSpotFill(r, markets?.map.get(String(r.symbol)))).filter((f): f is Fill => f !== null), orders: [], state: s };
      if (rows.length < SPOT_PAGE || lastId <= (fromId ?? 0)) break;
    }

    // futures: find the pairs (positions and recent orders), then read each pair's fills by day
    const pairs = new Set(s.pairs ?? []);
    for (const margin of MARGINS) {
      const positions = listOf(await post("/exchange/v1/derivatives/futures/positions", { page: "1", size: String(FUT_PAGE), margin_currency_short_name: [margin] }));
      for (const p of positions) if (str(p.pair)) pairs.add(str(p.pair)!);
      for (const sd of ["buy", "sell"]) {
        for (let page = 1; page <= ORDER_PAGES; page++) {
          const rows = listOf(await post("/exchange/v1/derivatives/futures/orders", { status: ORDER_STATUSES, side: sd, page: String(page), size: String(FUT_PAGE), margin_currency_short_name: [margin] }));
          for (const r of rows) if (str(r.pair)) pairs.add(str(r.pair)!);
          yield { fills: [], orders: rows.map(coindcxOrder).filter((o): o is Order => o !== null), state: s };
          if (rows.length < FUT_PAGE) break;
        }
      }
    }
    s = { ...s, pairs: [...pairs].sort() };
    const startedAt = now();
    const from = day(s.futuresFrom ?? ctx.backfillFrom);
    const to = day(startedAt + 86_400_000);
    for (const pair of s.pairs ?? []) {
      for (const margin of MARGINS) {
        for (let page = 1; page <= MAX_FUT_PAGES; page++) {
          const rows = listOf(await post("/exchange/v1/derivatives/futures/trades", { pair, from_date: from, to_date: to, page: String(page), size: String(FUT_PAGE), margin_currency_short_name: [margin] }));
          yield { fills: rows.map((r) => coindcxFuturesFill(r, pair, margin)).filter((f): f is Fill => f !== null), orders: [], state: s };
          if (rows.length < FUT_PAGE) break;
        }
      }
    }
    // only once every pair is read does the next sync start later (from yesterday, as fills are read by day)
    s = { ...s, futuresFrom: Math.max(ctx.backfillFrom, startedAt - 86_400_000) };
    yield { fills: [], orders: [], state: s };
  },
};
