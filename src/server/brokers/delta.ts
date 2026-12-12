/**
 * Delta Exchange India (https://docs.delta.exchange). Keys from Delta India work only against
 * api.india.delta.exchange. Requests carry `api-key`, `timestamp` (Unix seconds) and `signature`,
 * the hex HMAC-SHA256 of METHOD + timestamp + path + "?query" + body, valid for 5 seconds.
 */
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import type { AdapterContext, BrokerAdapter, Fill, Market, Order, SyncState } from "./adapter";
import { baseFrom, pacer } from "./adapter";
import type { Credentials } from "./crypto";
import { deltaProxyFetch } from "./deltaProxy";
import { BrokerError, retryAfter, safeMessage, send, type BrokerResponse } from "./http";
import { absDec, dec, listOf, mulDec, parseTime, side, str, subDec } from "./numbers";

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
  return typeof ip === "string" && isIP(ip) ? ip : null;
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
      return new BrokerError("ip", ip
        ? `Delta saw source IP ${ip}. Add this exact address to the API key's whitelist.`
        : "Delta refused the request because its source IP isn't on the API key's whitelist.");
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

function deltaFetch(base: string, ctx: AdapterContext) {
  return ctx.fetchImpl ?? (new URL(base).protocol === "https:" ? deltaProxyFetch(ctx.env) : undefined);
}

/** A signed GET; resolves with the body when Delta says success, else throws its BrokerError. */
async function signedGet(base: string, creds: Credentials, path: string, query: string, ctx: AdapterContext): Promise<unknown> {
  const timestamp = String(Math.floor((ctx.now ?? Date.now)() / 1000));
  const res = await send({
    base,
    method: "GET",
    path,
    query,
    headers: { "api-key": creds.apiKey, timestamp, signature: deltaSignature(creds.apiSecret, "GET", timestamp, path, query, "") },
    fetchImpl: deltaFetch(base, ctx),
  });
  if (res.status !== 200 || (res.body as { success?: unknown } | null)?.success !== true) throw deltaError(res, creds);
  return res.body;
}

// ---- normalising ------------------------------------------------------------------------------

/** The parts of a Delta product the sync needs (from the fill, or GET /v2/products/{symbol}). */
export interface DeltaProduct {
  contract_value?: unknown;
  contract_type?: unknown;
  contract_unit_currency?: unknown;
  notional_type?: unknown;
  underlying_asset?: { symbol?: unknown } | null;
  quoting_asset?: { symbol?: unknown } | null;
  settling_asset?: { symbol?: unknown } | null;
}

export function deltaMarket(contractType: unknown): Market {
  const t = String(contractType ?? "");
  if (t === "spot") return "spot";
  if (t === "futures") return "future";
  if (/options/.test(t)) return "option";
  return "perpetual";
}

/** Contracts to coins: size × contract value, or for inverse contracts size × value ÷ price. */
export function deltaQuantity(size: string, p: DeltaProduct | null, price: string | null): string | null {
  const cv = dec(p?.contract_value);
  if (!cv) return null;
  if (p?.notional_type === "inverse") {
    const px = Number(price);
    return px > 0 ? dec(Number(((Math.abs(Number(size)) * Number(cv)) / px).toFixed(12))) : null;
  }
  return mulDec(absDec(size), cv);
}

function baseOf(p: DeltaProduct): string | null {
  return p.notional_type === "inverse" ? str(p.underlying_asset?.symbol) : (str(p.contract_unit_currency) ?? str(p.underlying_asset?.symbol));
}

const KINDS: Record<string, Fill["kind"]> = { liquidation: "liquidation", adl: "adl", settlement: "settlement" };

/** One record of GET /v2/fills; null when it lacks what a fill needs. */
export function deltaFill(r: Record<string, unknown>, p: DeltaProduct | null): Fill | null {
  const id = str(r.id);
  const s = side(r.side);
  const price = dec(r.price);
  const size = dec(r.size);
  const at = parseTime(r.created_at);
  const symbol = str(r.product_symbol);
  if (!id || !s || !price || !size || !at || !symbol || !p) return null;
  const quantity = deltaQuantity(size, p, price);
  if (!quantity) return null;
  const settle = str(r.settling_asset_symbol) ?? str(p.settling_asset?.symbol);
  const role = String(r.role ?? "");
  return {
    externalId: id,
    orderId: str(r.order_id),
    symbol,
    base: baseOf(p),
    quote: str(p.quoting_asset?.symbol),
    settle,
    market: deltaMarket(p.contract_type),
    side: s,
    quantity,
    price,
    fee: dec(r.commission) ?? "0",
    feeAsset: settle,
    // meta_data's P&L figures are per position, not per fill; settled after a live check (plan, Phase 5)
    realizedPnl: null,
    liquidity: role === "maker" || role === "taker" ? role : null,
    kind: KINDS[String(r.fill_type ?? "")] ?? "trade",
    executedAt: at,
    raw: p.notional_type === "inverse" && !r.product ? { ...r, product: p } : r,
  };
}

/** One record of GET /v2/orders/history. */
export function deltaOrder(r: Record<string, unknown>, p: DeltaProduct | null): Order | null {
  const id = str(r.id);
  const symbol = str(r.product_symbol);
  if (!id || !symbol) return null;
  const size = dec(r.size);
  const unfilled = dec(r.unfilled_size);
  const avg = dec(r.average_fill_price);
  const type = str(r.order_type);
  const stopType = str(r.stop_order_type);
  return {
    externalId: id,
    symbol,
    side: side(r.side),
    type: stopType ? `${type ?? "order"}/${stopType}` : type,
    status: str(r.state),
    quantity: size ? deltaQuantity(size, p, avg ?? dec(r.limit_price)) : null,
    filled: size && unfilled ? deltaQuantity(subDec(size, unfilled), p, avg ?? dec(r.limit_price)) : null,
    avgPrice: avg,
    limitPrice: dec(r.limit_price),
    stopPrice: dec(r.stop_price) ?? dec(r.bracket_stop_loss_price),
    takeProfitPrice: dec(r.bracket_take_profit_price),
    createdAt: parseTime(r.created_at),
    updatedAt: parseTime(r.updated_at),
    raw: r,
  };
}

// ---- the sync ---------------------------------------------------------------------------------

const PAGE = 100;
const OVERLAP_US = 5 * 60 * 1_000_000; // each sync re-reads the last 5 minutes; duplicates are dropped
const PRODUCT_TTL = 3_600_000;
const products = new Map<string, { p: DeltaProduct | null; at: number }>();

export function forgetDeltaProducts(): void {
  products.clear();
}

/**
 * A feed's position. Between syncs: `from`, where the next one starts (µs). Mid-walk (stopped at
 * the request budget or an error): the window being read and the cursor to carry on from.
 */
interface Walk {
  from?: number;
  cursor?: string;
  start?: number;
  upTo?: number;
}

export const delta: BrokerAdapter = {
  id: "delta",
  baseUrl: (env = process.env) => baseFrom(env, "BROKER_DELTA_URL", DELTA_BASE),

  async verify(creds, ctx = {}) {
    await signedGet(this.baseUrl(ctx.env), creds, "/v2/fills", "page_size=1", ctx);
  },

  /** Fills, then order history, each read newest first within [from, now] with Delta's cursor. */
  async *sync(creds, state, ctx) {
    const pace = pacer(ctx, 250);
    const base = this.baseUrl(ctx.env);
    const now = ctx.now ?? Date.now;
    const product = async (symbol: string, embedded: unknown): Promise<DeltaProduct> => {
      if (embedded && typeof embedded === "object" && (embedded as DeltaProduct).contract_value != null) {
        products.set(symbol, { p: embedded as DeltaProduct, at: now() });
        return embedded as DeltaProduct;
      }
      const hit = products.get(symbol);
      if (hit?.p && now() - hit.at < PRODUCT_TTL) return hit.p;
      await pace();
      const res = await send({ base, method: "GET", path: `/v2/products/${encodeURIComponent(symbol)}`, headers: {}, fetchImpl: deltaFetch(base, ctx) });
      const p = res.status === 200 ? ((res.body as { result?: DeltaProduct } | null)?.result ?? null) : null;
      if (!p) throw new BrokerError("exchange", `Couldn't read Delta's details for ${symbol}; the sync will retry.`);
      products.set(symbol, { p, at: now() });
      return p;
    };

    let s: SyncState = { ...state };
    for (const feed of ["fills", "orders"] as const) {
      const path = feed === "fills" ? "/v2/fills" : "/v2/orders/history";
      const w = (s[feed] ?? {}) as Walk;
      const resuming = Boolean(w.cursor && w.start && w.upTo);
      const start = resuming ? w.start! : (w.from ?? ctx.backfillFrom * 1000);
      const upTo = resuming ? w.upTo! : now() * 1000;
      let cursor: string | null = resuming ? w.cursor! : null;
      do {
        const params = new URLSearchParams({ start_time: String(start), end_time: String(upTo), page_size: String(PAGE) });
        if (cursor) params.set("after", cursor);
        await pace();
        const body = await signedGet(base, creds, path, params.toString(), ctx);
        const fills: Fill[] = [];
        const orders: Order[] = [];
        for (const r of listOf(body)) {
          const symbol = str(r.product_symbol);
          if (!symbol) continue;
          const p = await product(symbol, r.product);
          if (feed === "fills") {
            const f = deltaFill(r, p);
            if (f) fills.push(f);
          } else {
            const o = deltaOrder(r, p);
            if (o) orders.push(o);
          }
        }
        cursor = str((body as { meta?: { after?: unknown } } | null)?.meta?.after);
        const next: Walk = cursor ? { cursor, start, upTo } : { from: Math.max(start, upTo - OVERLAP_US) };
        s = { ...s, [feed]: next };
        yield { fills, orders, state: s };
      } while (cursor);
    }
  },
};
