/**
 * The exchange readers against a scripted fake exchange: paging (Delta's cursor, Shark's time
 * windows, CoinDCX's trade ids and per-pair futures reads), resuming, normalising, and the number
 * helpers they rely on. Record shapes follow each exchange's docs (to be checked against live
 * responses in the plan's Phase 5).
 */
import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { BudgetSpent, type Fill, type Order, type SyncBatch, type SyncContext, type SyncState } from "@/server/brokers/adapter";
import { coindcx, coindcxFuturesFill, forgetCoindcxMarkets, pairAssets } from "@/server/brokers/coindcx";
import { delta, deltaFill, deltaQuantity, forgetDeltaProducts } from "@/server/brokers/delta";
import { BrokerError, type FetchLike } from "@/server/brokers/http";
import { dec, listOf, mulDec, parseTime, subDec } from "@/server/brokers/numbers";
import { shark, sharkFill } from "@/server/brokers/shark";

const CREDS = { apiKey: "AKsync-0000", apiSecret: "sync-secret-0000" };
const NOW = Date.UTC(2026, 11, 12, 6, 0, 0);
const DAY = 86_400_000;
const hmac = (s: string) => createHmac("sha256", CREDS.apiSecret).update(s).digest("hex");

interface Call {
  method: string;
  path: string;
  query: URLSearchParams;
  rawQuery: string;
  body: string;
  headers: Record<string, string>;
}

/** A fake exchange: `answer` sees each request and returns [status, body]. */
function exchange(answer: (c: Call) => [number, unknown]) {
  const calls: Call[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    const u = new URL(url);
    const c: Call = {
      method: String(init.method),
      path: u.pathname,
      query: u.searchParams,
      rawQuery: u.search.slice(1),
      body: String(init.body ?? ""),
      headers: init.headers as Record<string, string>,
    };
    calls.push(c);
    const [status, body] = answer(c);
    return new Response(JSON.stringify(body), { status });
  };
  return { calls, fetchImpl };
}

function ctx(fetchImpl: FetchLike, extra: Partial<SyncContext> = {}): SyncContext {
  return { fetchImpl, now: () => NOW, env: {}, backfillFrom: NOW - 90 * DAY, sleep: async () => undefined, ...extra };
}

/** Runs a sync to the end (or its first throw), collecting what it yielded. */
async function drain(gen: AsyncGenerator<SyncBatch>): Promise<{ fills: Fill[]; orders: Order[]; state: SyncState; error: unknown }> {
  const fills: Fill[] = [];
  const orders: Order[] = [];
  let state: SyncState = {};
  try {
    for await (const b of gen) {
      fills.push(...b.fills);
      orders.push(...b.orders);
      state = b.state;
    }
    return { fills, orders, state, error: null };
  } catch (error) {
    return { fills, orders, state, error };
  }
}

afterEach(() => {
  forgetDeltaProducts();
  forgetCoindcxMarkets();
});

describe("numbers", () => {
  it("keeps exchange numbers as exact decimal strings", () => {
    expect(dec("0.00008272")).toBe("0.00008272");
    expect(dec(67.9)).toBe("67.9");
    expect(dec(1e-7)).toBe("0.0000001");
    expect(dec("abc")).toBeNull();
    expect(dec(null)).toBeNull();
    expect(mulDec("10", "0.001")).toBe("0.01");
    expect(mulDec("3", "0.1")).toBe("0.3");
    expect(subDec("10", "2.5")).toBe("7.5");
    expect(subDec("1", "1")).toBe("0");
  });

  it("reads seconds, milliseconds, microseconds and ISO times", () => {
    const t = Date.UTC(2026, 0, 2, 3, 4, 5, 678);
    expect(parseTime(t)?.getTime()).toBe(t);
    expect(parseTime(String(t * 1000))?.getTime()).toBe(t);
    expect(parseTime(Math.floor(t / 1000))?.getTime()).toBe(t - 678);
    expect(parseTime("2026-01-02T03:04:05.678Z")?.getTime()).toBe(t);
    expect(parseTime(1705645534425.8374)?.getTime()).toBe(1705645534425);
    expect(parseTime("soon")).toBeNull();
  });

  it("finds the list in a bare array or under result / data", () => {
    expect(listOf([{ a: 1 }])).toHaveLength(1);
    expect(listOf({ success: true, result: [{ a: 1 }, { a: 2 }] })).toHaveLength(2);
    expect(listOf({ data: [{ a: 1 }] })).toHaveLength(1);
    expect(listOf({ nope: 1 })).toEqual([]);
  });
});

describe("Delta Exchange India sync", () => {
  const BTC = { contract_value: "0.001", contract_type: "perpetual_futures", contract_unit_currency: "BTC", notional_type: "vanilla", quoting_asset: { symbol: "USD" }, settling_asset: { symbol: "USD" } };
  const fill = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    size: "10",
    side: "buy",
    price: "96000.5",
    role: "taker",
    commission: "0.48",
    fill_type: "normal",
    created_at: String((NOW - DAY) * 1000),
    product_id: 27,
    product_symbol: "BTCUSD",
    order_id: "o-1",
    settling_asset_symbol: "USD",
    ...extra,
  });

  it("follows the cursor through fills, then order history, converting contracts to coins", async () => {
    const ex = exchange((c) => {
      if (c.path === "/v2/products/ETHUSD") return [200, { success: true, result: { ...BTC, contract_value: "0.01", contract_unit_currency: "ETH" } }];
      if (c.path === "/v2/fills" && !c.query.get("after"))
        return [200, { success: true, result: [fill("f1", { product: BTC }), fill("f2", { product_symbol: "ETHUSD", size: "3", price: "3300" })], meta: { after: "c1" } }];
      if (c.path === "/v2/fills") return [200, { success: true, result: [fill("f3", { product: BTC, fill_type: "liquidation", role: "maker", commission: "-0.1" })], meta: { after: null } }];
      if (c.path === "/v2/orders/history")
        return [200, { success: true, result: [{ id: 9, product_symbol: "BTCUSD", side: "sell", order_type: "limit_order", stop_order_type: "stop_loss_order", state: "closed", size: 10, unfilled_size: 4, limit_price: "97000", stop_price: "95000", average_fill_price: "96990", created_at: String(NOW * 1000) }], meta: { after: null } }];
      return [404, {}];
    });
    const out = await drain(delta.sync(CREDS, {}, ctx(ex.fetchImpl)));
    expect(out.error).toBeNull();

    const fillCalls = ex.calls.filter((c) => c.path === "/v2/fills");
    expect(fillCalls).toHaveLength(2);
    expect(fillCalls[0].query.get("start_time")).toBe(String((NOW - 90 * DAY) * 1000));
    expect(fillCalls[0].query.get("end_time")).toBe(String(NOW * 1000));
    expect(fillCalls[1].query.get("after")).toBe("c1");
    // every call is signed over exactly the query it sent
    for (const c of fillCalls) expect(c.headers.signature).toBe(hmac(`GET${c.headers.timestamp}/v2/fills?${c.rawQuery}`));
    // the product not embedded in its fill is looked up once
    expect(ex.calls.filter((c) => c.path.startsWith("/v2/products/"))).toHaveLength(1);

    expect(out.fills.map((f) => [f.externalId, f.symbol, f.quantity, f.base])).toEqual([
      ["f1", "BTCUSD", "0.01", "BTC"],
      ["f2", "ETHUSD", "0.03", "ETH"],
      ["f3", "BTCUSD", "0.01", "BTC"],
    ]);
    expect(out.fills[0]).toMatchObject({ market: "perpetual", side: "buy", price: "96000.5", fee: "0.48", feeAsset: "USD", settle: "USD", quote: "USD", liquidity: "taker", kind: "trade", orderId: "o-1" });
    expect(out.fills[0].executedAt.getTime()).toBe(NOW - DAY);
    expect(out.fills[2]).toMatchObject({ kind: "liquidation", liquidity: "maker", fee: "-0.1" });
    expect(out.orders[0]).toMatchObject({ externalId: "9", type: "limit_order/stop_loss_order", status: "closed", quantity: "0.01", filled: "0.006", stopPrice: "95000", limitPrice: "97000" });
    expect(out.state).toEqual({ fills: { from: NOW * 1000 - 5 * 60 * 1_000_000 }, orders: { from: NOW * 1000 - 5 * 60 * 1_000_000 } });
  });

  it("starts the next sync where the last one ended, and resumes a walk cut short by its budget", async () => {
    const ex = exchange((c) => {
      if (c.path === "/v2/fills" && !c.query.get("after")) return [200, { success: true, result: [fill("f1", { product: BTC })], meta: { after: "c1" } }];
      return [200, { success: true, result: [], meta: { after: null } }];
    });
    const cut = await drain(delta.sync(CREDS, { fills: { from: 123 } }, ctx(ex.fetchImpl, { maxRequests: 1 })));
    expect(cut.error).toBeInstanceOf(BudgetSpent);
    expect(cut.fills).toHaveLength(1);
    expect(ex.calls[0].query.get("start_time")).toBe("123");
    expect(cut.state.fills).toEqual({ cursor: "c1", start: 123, upTo: NOW * 1000 });

    const later = exchange(() => [200, { success: true, result: [], meta: { after: null } }]);
    await drain(delta.sync(CREDS, cut.state, ctx(later.fetchImpl, { now: () => NOW + 60_000 })));
    expect(later.calls[0].query.get("after")).toBe("c1");
    expect(later.calls[0].query.get("start_time")).toBe("123");
    expect(later.calls[0].query.get("end_time")).toBe(String(NOW * 1000));
  });

  it("stops with a retryable error when a product can't be read, rather than dropping fills", async () => {
    const ex = exchange((c) => (c.path === "/v2/fills" ? [200, { success: true, result: [fill("f1")], meta: {} }] : [503, {}]));
    const out = await drain(delta.sync(CREDS, {}, ctx(ex.fetchImpl)));
    expect(out.error).toBeInstanceOf(BrokerError);
    expect((out.error as BrokerError).kind).toBe("exchange");
    expect(out.fills).toEqual([]);
  });

  it("passes a refused key on as the sync's error", async () => {
    const ex = exchange(() => [401, { success: false, error: { code: "invalid_api_key" } }]);
    const out = await drain(delta.sync(CREDS, {}, ctx(ex.fetchImpl)));
    expect((out.error as BrokerError).needsUser).toBe(true);
  });

  it("converts inverse contracts by price and skips malformed records", () => {
    expect(deltaQuantity("100", { contract_value: "1", notional_type: "inverse" }, "50000")).toBe("0.002");
    expect(deltaQuantity("5", {}, "1")).toBeNull();
    expect(deltaFill({ id: "x", side: "buy" }, BTC)).toBeNull();
  });
});

describe("Shark Exchange sync", () => {
  const trade = (id: number, at: number, extra: Record<string, unknown> = {}) => ({
    id,
    time: new Date(at).toISOString(),
    symbol: "BTCINR",
    type: "LIMIT",
    side: "BUY",
    price: 8_100_000,
    quantity: 0.002,
    role: "MAKER",
    fee: 3.2,
    realizedProfit: 0,
    contractType: "PERPETUAL",
    clientOrderId: `c${id}`,
    baseAsset: "BTC",
    quoteAsset: "INR",
    marginAsset: "INR",
    ...extra,
  });

  it("walks forward in week-long windows, continuing from the last record when a page is full", async () => {
    const start = NOW - 10 * DAY;
    const full = Array.from({ length: 100 }, (_, i) => trade(i + 1, start + 1000 + i * 1000));
    const ex = exchange((c) => {
      if (c.path === "/v1/order/order-history") return [200, []];
      const from = Number(c.query.get("startTimestamp"));
      if (from === start) return [200, full];
      if (from === start + 100_000) return [200, [trade(101, start + 200_000, { side: "SELL", realizedProfit: 12.5 })]];
      return [200, []];
    });
    const out = await drain(shark.sync(CREDS, {}, ctx(ex.fetchImpl, { backfillFrom: start })));
    expect(out.error).toBeNull();
    const windows = ex.calls.filter((c) => c.path === "/v1/user-data/trade-history").map((c) => [Number(c.query.get("startTimestamp")) - start, Number(c.query.get("endTimestamp")) - start]);
    expect(windows).toEqual([
      [0, 7 * DAY],
      [100_000, 7 * DAY + 100_000],
      [7 * DAY + 100_000, 10 * DAY],
    ]);
    for (const c of ex.calls) {
      expect(c.headers.signature).toBe(hmac(c.rawQuery));
      expect(c.rawQuery).toMatch(/&timestamp=\d+$/);
    }
    expect(out.fills).toHaveLength(101);
    expect(out.state).toEqual({ fills: NOW - 5 * 60_000, orders: NOW - 5 * 60_000 });
  });

  it("normalises a trade, keeping partial fills of one order apart", () => {
    const a = sharkFill(trade(7, NOW))!;
    const b = sharkFill(trade(7, NOW + 5, { quantity: 0.001 }))!;
    expect(a).toMatchObject({ symbol: "BTCINR", side: "buy", quantity: "0.002", price: "8100000", fee: "3.2", feeAsset: "INR", settle: "INR", base: "BTC", quote: "INR", liquidity: "maker", market: "perpetual", orderId: "c7", realizedPnl: "0" });
    expect(a.externalId).not.toBe(b.externalId);
    expect(sharkFill(trade(7, NOW))!.externalId).toBe(a.externalId);
    expect(sharkFill({ id: 1 })).toBeNull();
  });
});

describe("CoinDCX sync", () => {
  const spot = (id: number) => ({ id, order_id: `so-${id}`, side: "buy", fee_amount: 0.5, ecode: "I", quantity: 0.01, price: 8_000_000, symbol: "BTCINR", timestamp: NOW - DAY + id });
  const fut = (n: number, pair = "B-ETH_USDT") => ({ price: 3300 + n, quantity: 0.5, is_maker: n % 2 === 0, fee_amount: 0.8, pair, side: "sell", timestamp: NOW - DAY + n + 0.37, order_id: `fo-${n}` });

  function coindcxExchange(opts: { failTrades?: boolean } = {}) {
    return exchange((c) => {
      if (c.path === "/exchange/v1/markets_details") return [200, [{ symbol: "BTCINR", target_currency_short_name: "BTC", base_currency_short_name: "INR", pair: "I-BTC_INR" }]];
      const body = c.body ? (JSON.parse(c.body) as Record<string, unknown>) : {};
      const margin = (body.margin_currency_short_name as string[] | undefined)?.[0];
      switch (c.path) {
        case "/exchange/v1/orders/trade_history":
          return [200, body.from_id ? [] : [spot(1), spot(2)]];
        case "/exchange/v1/derivatives/futures/positions":
          return [200, margin === "USDT" ? [{ id: "p1", pair: "B-BTC_USDT", active_pos: 0 }] : []];
        case "/exchange/v1/derivatives/futures/orders":
          return [200, margin === "USDT" && body.side === "sell" && body.page === "1" ? [{ id: "ord-1", pair: "B-ETH_USDT", side: "sell", status: "filled", order_type: "market_order", total_quantity: 0.5, remaining_quantity: 0, avg_price: 3301, created_at: NOW - DAY }] : []];
        case "/exchange/v1/derivatives/futures/trades":
          if (opts.failTrades && body.pair === "B-ETH_USDT") return [500, { message: "Internal error" }];
          return [200, margin === "USDT" && body.pair === "B-ETH_USDT" ? [fut(1), fut(2)] : []];
      }
      return [404, {}];
    });
  }

  it("reads spot by trade id, finds futures pairs from positions and orders, then reads each pair's fills", async () => {
    const ex = coindcxExchange();
    const out = await drain(coindcx.sync(CREDS, {}, ctx(ex.fetchImpl)));
    expect(out.error).toBeNull();
    for (const c of ex.calls.filter((x) => x.method === "POST")) {
      expect(c.headers["x-auth-signature"]).toBe(hmac(c.body));
      expect(JSON.parse(c.body).timestamp).toBe(NOW);
    }
    const firstSpot = JSON.parse(ex.calls.find((c) => c.path === "/exchange/v1/orders/trade_history")!.body);
    expect(firstSpot).toMatchObject({ from_timestamp: NOW - 90 * DAY, sort: "asc", limit: 500 });

    const spotFills = out.fills.filter((f) => f.market === "spot");
    expect(spotFills.map((f) => [f.externalId, f.base, f.quote, f.feeAsset])).toEqual([
      ["spot:1", "BTC", "INR", "INR"],
      ["spot:2", "BTC", "INR", "INR"],
    ]);
    const tradeCalls = ex.calls.filter((c) => c.path.endsWith("/futures/trades")).map((c) => JSON.parse(c.body));
    expect(tradeCalls.map((b) => `${b.pair}/${b.margin_currency_short_name[0]}`)).toEqual(["B-BTC_USDT/USDT", "B-BTC_USDT/INR", "B-ETH_USDT/USDT", "B-ETH_USDT/INR"]);
    expect(tradeCalls[0]).toMatchObject({ from_date: "2026-09-13", to_date: "2026-12-13", page: "1", size: "100" });

    const futures = out.fills.filter((f) => f.market === "perpetual");
    expect(futures).toHaveLength(2);
    expect(futures[0]).toMatchObject({ symbol: "B-ETH_USDT", base: "ETH", quote: "USDT", settle: "USDT", feeAsset: "USDT", side: "sell", liquidity: "taker", orderId: "fo-1" });
    expect(out.orders).toEqual([expect.objectContaining({ externalId: "ord-1", symbol: "B-ETH_USDT", filled: "0.5", avgPrice: "3301" })]);
    expect(out.state).toEqual({ spotFromId: 2, pairs: ["B-BTC_USDT", "B-ETH_USDT"], futuresFrom: NOW - DAY });

    // the next sync carries on from the last trade id and the known pairs
    const next = coindcxExchange();
    await drain(coindcx.sync(CREDS, out.state, ctx(next.fetchImpl)));
    expect(JSON.parse(next.calls.find((c) => c.path === "/exchange/v1/orders/trade_history")!.body)).toMatchObject({ from_id: 2 });
    expect(JSON.parse(next.calls.find((c) => c.path.endsWith("/futures/trades"))!.body).from_date).toBe("2026-12-11");
  });

  it("doesn't move the futures start on when a pair couldn't be read", async () => {
    const ex = coindcxExchange({ failTrades: true });
    const out = await drain(coindcx.sync(CREDS, { futuresFrom: NOW - 3 * DAY }, ctx(ex.fetchImpl)));
    expect(out.error).toBeInstanceOf(BrokerError);
    expect(out.state.futuresFrom).toBe(NOW - 3 * DAY);
  });

  it("gives a futures fill the same identity every time it is read", () => {
    const a = coindcxFuturesFill(fut(1), "B-ETH_USDT", "USDT")!;
    expect(coindcxFuturesFill(fut(1), "B-ETH_USDT", "USDT")!.externalId).toBe(a.externalId);
    expect(coindcxFuturesFill(fut(1), "B-ETH_USDT", "INR")!.externalId).not.toBe(a.externalId);
    expect(coindcxFuturesFill(fut(2), "B-ETH_USDT", "USDT")!.externalId).not.toBe(a.externalId);
    expect(pairAssets("B-1000SHIB_USDT")).toEqual({ base: "1000SHIB", quote: "USDT" });
  });
});
