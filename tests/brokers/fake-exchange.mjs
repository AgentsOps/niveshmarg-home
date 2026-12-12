// A local stand-in for Delta India, Shark and CoinDCX, answering the key check and the sync's
// reads with a few fills and orders, checking signatures as each exchange documents them.
// FAKEKEY0001 works on all three exchanges. Delta's FLIPKEY002 passes verification but is
// refused when the sync reads history. Both use the test secret fake-secret-0001.
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const SECRET = "fake-secret-0001";
const KEYS = new Set(["FAKEKEY0001", "FLIPKEY002"]);
const hmac = (s) => createHmac("sha256", SECRET).update(s).digest("hex");
const send = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};
const NOW = Date.now();
const H = 3_600_000;
const BTC = {
  contract_value: "0.001",
  contract_type: "perpetual_futures",
  contract_unit_currency: "BTC",
  notional_type: "vanilla",
  quoting_asset: { symbol: "USD" },
  settling_asset: { symbol: "USD" },
};
const deltaFill = (id, hoursAgo, side, size, price) => ({
  id,
  size,
  side,
  price,
  role: "taker",
  commission: "0.42",
  fill_type: "normal",
  created_at: String((NOW - hoursAgo * H) * 1000),
  product_symbol: "BTCUSD",
  order_id: `o-${id}`,
  settling_asset_symbol: "USD",
  product: BTC,
});

function respond(req, res) {
  const url = new URL(req.url, "http://x");
  const query = req.url.includes("?") ? req.url.slice(req.url.indexOf("?") + 1) : "";
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const key = req.headers["api-key"] ?? req.headers["x-auth-apikey"];
    console.log(`${req.method} ${url.pathname}${url.searchParams.has("after") ? " (cursor page)" : ""}`);
    const p = url.pathname;
    // public
    if (p.startsWith("/v2/products/")) return send(res, 200, { success: true, result: BTC });
    if (p === "/exchange/v1/markets_details")
      return send(res, 200, [
        { symbol: "BTCINR", target_currency_short_name: "BTC", base_currency_short_name: "INR", pair: "I-BTC_INR" },
      ]);

    // Delta
    if (req.method === "GET" && (p === "/v2/fills" || p === "/v2/orders/history")) {
      if (!KEYS.has(key)) return send(res, 401, { success: false, error: { code: "invalid_api_key" } });
      const ts = Number(req.headers.timestamp);
      if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 5)
        return send(res, 401, { error: "SignatureExpired" });
      if (req.headers.signature !== hmac(`GET${ts}${p}?${query}`))
        return send(res, 401, { success: false, error: { code: "Signature Mismatch" } });
      if (key === "FLIPKEY002" && url.searchParams.get("start_time"))
        return send(res, 401, { success: false, error: { code: "invalid_api_key" } });
      if (p === "/v2/orders/history")
        return send(res, 200, {
          success: true,
          result: [
            {
              id: 501,
              product_symbol: "BTCUSD",
              side: "sell",
              order_type: "limit_order",
              stop_order_type: "stop_loss_order",
              state: "closed",
              size: 20,
              unfilled_size: 0,
              limit_price: "97500",
              stop_price: "95500",
              average_fill_price: "97450",
              created_at: String((NOW - 3 * H) * 1000),
            },
          ],
          meta: { after: null },
        });
      if (!url.searchParams.get("start_time"))
        return send(res, 200, { success: true, result: [], meta: { after: null } });
      if (url.searchParams.get("after") !== "page2")
        return send(res, 200, {
          success: true,
          result: [deltaFill("d3", 2, "sell", "20", "97450.5"), deltaFill("d2", 30, "buy", "10", "95210")],
          meta: { after: "page2" },
        });
      return send(res, 200, {
        success: true,
        result: [deltaFill("d1", 50, "buy", "10", "94880")],
        meta: { after: null },
      });
    }

    // Shark
    if (req.method === "GET" && (p === "/v1/wallet/futures-wallet/details" || p === "/v1/user-data/trade-history" || p === "/v1/order/order-history")) {
      if (key !== "FAKEKEY0001" || req.headers.signature !== hmac(query))
        return send(res, 401, { success: false, message: "Invalid API key or signature" });
      if (p === "/v1/wallet/futures-wallet/details") return send(res, 200, { walletBalance: "0", marginAsset: "INR" });
      const from = Number(url.searchParams.get("startTimestamp") ?? 0);
      const to = Number(url.searchParams.get("endTimestamp") ?? NOW);
      if (p === "/v1/order/order-history") {
        const time = NOW - 10 * H;
        return send(
          res,
          200,
          from <= time && time <= to
            ? [
                {
                  clientOrderId: "sc-1",
                  symbol: "ETHINR",
                  side: "SELL",
                  type: "LIMIT",
                  status: "FILLED",
                  origQty: "0.05",
                  executedQty: "0.05",
                  avgPrice: "291000",
                  updatedAt: new Date(time).toISOString(),
                },
              ]
            : [],
        );
      }
      const all = [1, 2, 3].map((i) => ({
        id: 9000 + i,
        time: new Date(NOW - i * 10 * H).toISOString(),
        symbol: "ETHINR",
        type: "LIMIT",
        side: i === 1 ? "SELL" : "BUY",
        price: 290000 + i * 1000,
        quantity: 0.05,
        role: "MAKER",
        fee: 7.25,
        realizedProfit: i === 1 ? 312.5 : 0,
        contractType: "PERPETUAL",
        clientOrderId: `sc-${i}`,
        baseAsset: "ETH",
        quoteAsset: "INR",
        marginAsset: "INR",
      }));
      return send(
        res,
        200,
        url.searchParams.get("pageSize") === "1"
          ? []
          : all.filter((t) => Date.parse(t.time) >= from && Date.parse(t.time) <= to),
      );
    }

    // CoinDCX
    if (p.startsWith("/exchange/v1/") && req.method === "POST") {
      if (key !== "FAKEKEY0001" || req.headers["x-auth-signature"] !== hmac(body))
        return send(res, 401, { code: 401, message: "Invalid credentials", status: "error" });
      let b;
      try {
        b = JSON.parse(body);
      } catch {
        return send(res, 400, { message: "Expected a JSON body" });
      }
      if (!b || typeof b.timestamp !== "number") return send(res, 400, { message: "Expected a numeric timestamp" });
      const margin = (b.margin_currency_short_name ?? ["USDT"])[0];
      if (p === "/exchange/v1/orders/trade_history")
        return send(
          res,
          200,
          b.limit === 1 || b.from_id
            ? []
            : [
                {
                  id: 7001,
                  order_id: "so-1",
                  side: "buy",
                  fee_amount: 40,
                  ecode: "I",
                  quantity: 0.005,
                  price: 8050000,
                  symbol: "BTCINR",
                  timestamp: NOW - 20 * H,
                },
              ],
        );
      if (p === "/exchange/v1/derivatives/futures/positions")
        return send(res, 200, margin === "USDT" ? [{ id: "pos1", pair: "B-SOL_USDT", active_pos: 0 }] : []);
      if (p === "/exchange/v1/derivatives/futures/orders")
        return send(
          res,
          200,
          margin === "USDT" && b.side === "sell" && b.page === "1"
            ? [
                {
                  id: "fo-2",
                  pair: "B-SOL_USDT",
                  side: "sell",
                  order_type: "limit",
                  status: "filled",
                  total_quantity: 4,
                  remaining_quantity: 0,
                  avg_price: 191.2,
                  updated_at: NOW - H,
                },
              ]
            : [],
        );
      if (p === "/exchange/v1/derivatives/futures/trades")
        return send(
          res,
          200,
          margin === "USDT" && b.pair === "B-SOL_USDT" && b.page === "1"
            ? [
                {
                  price: 186.4,
                  quantity: 4,
                  is_maker: false,
                  fee_amount: 0.37,
                  pair: "B-SOL_USDT",
                  side: "buy",
                  timestamp: NOW - 6 * H + 0.5,
                  order_id: "fo-1",
                },
                {
                  price: 191.2,
                  quantity: 4,
                  is_maker: true,
                  fee_amount: 0.19,
                  pair: "B-SOL_USDT",
                  side: "sell",
                  timestamp: NOW - 1 * H + 0.25,
                  order_id: "fo-2",
                },
              ]
            : [],
        );
    }
    send(res, 404, { error: "not found" });
  });
}

export function createFakeExchange() {
  return createServer(respond);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2] ?? 4100);
  createFakeExchange().listen(port, "127.0.0.1", () => console.log(`fake exchange on http://127.0.0.1:${port}`));
}
