# Delta Exchange Market Data & Real-Time WebSocket Streaming Plan (Node.js + Next.js)

Replace Yahoo Finance completely with **Delta Exchange India** (`api.india.delta.exchange/v2` + `wss://socket.india.delta.exchange`) for all crypto market data, and replicate `niveshmarg-edge`'s same-origin `/ws/live/<canonical_id>/` + `BarBuilder` + `ChartWebSocket` architecture in pure Node.js + Next.js (no Python sidecar, no Yahoo Finance, no Binance).

---

## 1. Why Switching Everything to Delta Exchange + `niveshmarg-edge` Architecture Solves the Issue

Measured directly inside `niveshmarg-app-1`:
- **Sub-second live trades (`wss://socket.india.delta.exchange`, keyless `all_trades`)**: Delivered **60+ live trade ticks in 6s (~10+ ticks/sec)** with microsecond timestamps and real trade sizes (compared to Yahoo WS pushing once every `4–5s` with `~2.9s` timestamp lag and `~2.86s` cold handshake).
- **Clean UTC-aligned candle history (`GET https://api.india.delta.exchange/v2/history/candles`, keyless)**: Directly serves `1m`, `5m`, `15m`, `30m`, `1h`, `4h`, `1d`, and `1w` bars on exact UTC boundaries (`1797086400`), eliminating Yahoo's unaligned `:29` intra-minute candles and missing active slots.
- **Single-call live catalogue & 24h stats**:
  - `GET https://api.india.delta.exchange/v2/products` returns `252` live USD perpetual futures (covering all 10 dashboard default coins: `BTCUSD`, `ETHUSD`, `SOLUSD`, `BNBUSD`, `XRPUSD`, `DOGEUSD`, `ADAUSD`, `TRXUSD`, `AVAXUSD`, `LINKUSD`, plus `DOTUSD`, etc.) and `4` live INR spot pairs (`BTC_INR`, `ETH_INR`, `SOL_INR`, `XRP_INR`).
  - `GET https://api.india.delta.exchange/v2/tickers` returns `close`, `open`, `high`, `low`, `volume`, `turnover_usd`, `mark_change_24h`, `spot_price`, `mark_price`, `funding_rate`, `oi_value_usd`, `oi_change_usd_6h`, `quotes`, and `tick_size` in a single fast request.
- **Same-origin `/ws/live/<canonical_id>/` + server `BarBuilder`**: Eliminates cold browser tab starts and extra HTTP round-trips by merging the server's warm forming 1m bar into `/api/gochart/history/` and pushing `connection_established` (`latest_price` + `bar`) on frame 0 followed by real-time `tick` and `bar_closed` frames.

---

## 2. Architecture Overview (Pure Node.js + Next.js)

```text
Public Upstream Feeds (Server, Shared IPv4-first undici Dispatcher)
  ├─ Crypto (CRYPTO:*) -> wss://socket.india.delta.exchange (`all_trades` + `v2/ticker`)
  │                       & https://api.india.delta.exchange/v2/{products,tickers,history/candles}
  └─ Metals (OANDA:*)  -> OANDA REST candles + streaming price lines
          │
          ▼
Node `LiveFeedManager` + `ServerBarBuilder` (`src/server/live/`)
  ├─ Continuous 1m forming bars + quiet-minute flat fill (24x7 crypto) + 2s close grace
  ├─ Warm `latestPrice` + `liveBar` store on `globalThis`
  └─ Publishes `tick` & `bar_closed` to active subscribers
          │
          ├──► Node HTTP + `ws` Upgrade Server (`/ws/live/<canonical_id>/`)
          │      ├─ Cookie session auth (`findSession`) on HTTP Upgrade
          │      ├─ Immediate `connection_established` snapshot (`latest_price` + forming `bar`)
          │      ├─ Real-time `tick`, `bar_closed`, and `ping`/`pong`
          │      └─ Consumed by browser `ChartWebSocket` (`src/gochart/live/chartWs.ts`) & `alerts.ts`
          │
          ├──► `/api/gochart/history/<id>` (`mergeLiveBar` with warm active bar)
          └──► `/api/market/stream` (Markets table / Watchlist / TickerTape SSE via `LiveFeedManager`)
```

---

## 3. Complete Removal of Yahoo Finance

Delete all Yahoo Finance code, types, and tests:
- `src/server/market/yahoo.ts`
- `src/server/market/yahooHub.ts`
- `src/server/market/yahooProto.ts`
- `src/server/market/providers/yfinance.ts`
- `src/lib/market/pricingProto.ts`
- `src/gochart/live/cryptoWs.ts` (direct browser connection to `streamer.finance.yahoo.com`)
- `tests/market/yahooAndProvider.test.ts` (replaced by Delta adapter + `LiveFeedManager` tests)
- `tests/gochart/cryptoWs.test.ts` (replaced by `tests/gochart/chartWs.test.ts`)

Clean remaining references across:
- `src/lib/crypto/coins.ts` (`pair: "BTCUSD"`, `chartId: "CRYPTO:BTCUSD"`, `toDeltaSymbol()`, remove `toYahooSymbol`)
- `src/lib/market/types.ts` (`MarketProviderId = "delta" | "oanda"`, `CryptoProviderId = "delta"`, remove `YAHOO` / `yfinance`)
- `src/lib/gochart/instruments.ts` (static defaults on `CRYPTO:BTCUSD`..`CRYPTO:LINKUSD` with `source: "delta"`, `venue: "CRYPTO"`)
- `src/lib/security/headers.ts` (remove `CRYPTO_STREAMS` / `streamer.finance.yahoo.com` and `s.yimg.com`; keep CSP `connect-src` `'self'` only, plus `GOCHARTING_ORIGIN` on `/go/chart`)
- `src/server/market/provider.ts`, `history.ts`, `catalogue.ts`, `rows.ts`, `tickers.ts`, `context.ts`, `resolve.ts`
- `src/server/db/migrate.ts` (new append-only migration `012_delta_crypto_market` or startup sync in `ensureBaselineCatalogue` retiring `provider = 'yfinance'` mappings and seeding `provider = 'delta'`)
- `src/server/portfolio/performance.ts`, `src/server/signals/recorder.ts`, `src/server/signals/durable.ts`
- `src/app/api/dashboard/price/route.ts`, `src/app/api/market/*`, `src/app/api/gochart/*`, `src/app/(app)/dashboard/journal/[id]/page.tsx`, `src/app/(app)/dashboard/markets/page.tsx`

---

## 4. Step-by-Step Implementation Plan

### Step 1: Delta Exchange Market Adapter & Catalogue (`src/server/market/delta.ts`, `src/server/market/providers/delta.ts`)
- Build pure Node/Next.js public Delta Exchange client using the Alpine-safe IPv4-first `undici.Agent` / `EnvHttpProxyAgent` dispatcher (`deltaDispatcher()`, concurrency queue, retry on `429`/5xx):
  - `fetchDeltaProducts(opts)`: fetches `https://api.india.delta.exchange/v2/products`, filters `state === "live"` and `contract_type` in `("perpetual_futures", "spot")` (USD-quoted default, optional INR spot/regional support), extracts `sourceSymbol` (`BTCUSD`), `base`, `quote`, `name`/`description`, `tickSize`, `contractType`.
  - `fetchDeltaTickers()`: fetches `https://api.india.delta.exchange/v2/tickers` in a single request (`close`, `open`, `high`, `low`, `volume`, `turnover_usd`, `mark_change_24h` / `ltp_change_24h`, `mark_price`, `spot_price`, `funding_rate`, `oi_value_usd`, `oi_change_usd_6h`, `quotes.best_bid`, `quotes.best_ask`).
  - `fetchDeltaCandles(symbol, tf, limit, before)`: calls `/v2/history/candles` (`1m`, `5m`, `15m`, `30m`, `1h`, `4h`, `1d`, `1w`), paginating backward up to `limit` bars (up to `2000` per request), normalizing ascending order (`cleanCandles`), deduplicating, and tagging `complete: time + step <= nowSec`.
- Implement `DeltaMarketAdapter` implementing `CryptoMarketAdapter` (`id = "delta"`).
- Update `src/server/market/catalogue.ts`:
  - `ensureBaselineCatalogue` + `refreshCryptoCatalogue` populate `CRYPTO:<SYMBOL>` (e.g., `CRYPTO:BTCUSD`) with `provider = 'delta'`, `venue = 'CRYPTO'`, `venue_name = 'Crypto'`, retiring any `provider IN ('binance', 'yfinance')` rows.
  - Register aliases in `market_aliases` for `CRYPTO:<BASE>-USD` (bookmark continuity), `DELTA:<SYMBOL>`, `DELTA:<SYMBOL>-CRYPTO`, `BINANCE:<BASE>USDT`, `<BASE>USDT`, `<BASE>-USD`, `<SYMBOL>`, and lowercase short names (`btc` -> `CRYPTO:BTCUSD`).

### Step 2: History Cache + Live Forming-Bar Merge (`src/server/market/history.ts`, `src/app/api/gochart/history/[id]/route.ts`)
- Route `inst.source === "delta"` in `getHistory()` to `fetchDeltaCandles`.
- Port `niveshmarg-edge`'s `merge_live_bar` (`mergeLiveBar(candles, liveBar, tf)`):
  - On latest `1m` history (`before === null`), merge or append the active forming 1m bar from `LiveFeedManager` so initial chart paint immediately shows the live open/high/low/close.
  - On latest intraday higher timeframes (`5m`, `15m`, `30m`, `1h`, `4h`), fold the active 1m bar into the open UTC bucket (`Math.floor(barTime / step) * step`).

### Step 3: Node.js `ServerBarBuilder` & `LiveFeedManager` (`src/server/live/`)
- **`src/server/live/barBuilder.ts`**: Port `niveshmarg-edge`'s `apps/market_data/bar_builder.py`:
  - Tracks per-symbol `_activeBars`, `_lastClosed`, and `_interrupted`.
  - Runs a `1s` close-due sweep closing forming bars after `60s + 2s` grace (`CLOSE_GRACE_MS = 2000`).
  - Fills quiet minutes with flat zero-volume bars on continuous 24x7 crypto (`MAX_QUIET_FILL_MINUTES = 60`) unless `markInterrupted` is set during a reconnect.
  - Stores in-memory `latestPrice` + `liveBar` + optional `spread` / funding/ticker stats on `globalThis`.
- **`src/server/live/deltaWs.ts`**: Persistent upstream WebSocket client to `wss://socket.india.delta.exchange` using `undici.WebSocket` with `deltaDispatcher()`:
  - Sends `{"type":"enable_heartbeat"}` and subscribes to `all_trades` for active chart/alert/watch symbols and `v2/ticker` for Markets/Watchlist/TickerTape live rows.
  - Parses both batch snapshot `"trades"` arrays and individual `"all_trades"` messages with microsecond timestamps (`Math.floor(ts / 1000)` ms), price, size/volume, and buyer/seller role.
  - Detects silent upstream (> `45s` without trade or heartbeat) and reconnects with exponential backoff + jitter (`1s..30s`), marking interrupted symbols cleanly.
- **`src/server/live/feedManager.ts`**: Central coordinator on `globalThis`:
  - Pre-warms dashboard `COINS` + active chart views (`60s` TTL refreshed by `ping` and `/ws/live/` connections) + armed signals/alerts.
  - Drives both `CRYPTO:*` (via Delta WS) and `OANDA:*` (via `streamOandaPrices`) through `ServerBarBuilder`.
  - Backs `/api/market/stream` (SSE for Markets/Watchlist/TickerTape) and `/api/market/health`.

### Step 4: Custom Node HTTP + `ws` Upgrade Server for `/ws/live/<canonical_id>/`
- Add `ws` and `@types/ws` to `package.json`; set `serverExternalPackages: ["undici", "ws"]` in `next.config.ts`.
- Create `src/server/live/wsServer.ts` and a custom entrypoint `server.mjs` (or compiled `server.ts`) wrapping Next.js dev & production standalone servers on port `3000`:
  - Intercepts `server.on("upgrade", ...)` on `/ws/live/<canonical_id>/`:
    - Verifies session cookie (`sessionCookieName()` + `findSession(pool, token)`), rejecting unauthorized upgrades (`HTTP/1.1 401`).
    - Resolves `canonical_id` (supporting aliases like `CRYPTO:BTC-USD` -> `CRYPTO:BTCUSD`) and subscribes to `LiveFeedManager`.
    - Immediately sends:
      ```json
      {
        "type": "connection_established",
        "canonical_id": "CRYPTO:BTCUSD",
        "status": "subscribed",
        "latest_price": { "price": 48058.0, "volume": 6, "timestamp": "...", "bar": { ... } }
      }
      ```
    - Streams `{ "type": "tick", ... }` and `{ "type": "bar_closed", ... }` frames in real time.
    - Handles `{ "action": "ping" }` -> `{ "action": "pong" }` while extending active view TTL.
- Update `Dockerfile` (`CMD ["node", "server.mjs"]` with standalone Next server + WS upgrade handler) and `package.json` `dev` / `start` scripts.

### Step 5: Port `ChartWebSocket` & Update `datafeed.ts`, `alerts.ts`, `marketInfo.ts`, CSP
- **`src/gochart/live/chartWs.ts`**: Port `niveshmarg-edge/src/chart/core/ChartWebSocket.ts`:
  - Connects to same-origin `${ws/wss}://${location.host}/ws/live/${encodeURIComponent(canonicalId)}/`.
  - Handles `connection_established` (`{ snapshot: true }`), `tick`, `bar_closed`.
  - Sends `15s` `{ action: "ping" }` heartbeat, detects `45s` silence (`isStale()`), reconnects with exponential backoff + jitter, and wakes immediately on `window` `"online"` and `document` `"visibilitychange"` (`visible`).
- **`src/gochart/live/index.ts` & `src/gochart/features/alerts.ts`**: Share tab-level `ChartWebSocket` connections by `canonicalId` across both chart subscriptions and armed price alerts (works uniformly for `CRYPTO:*` and `OANDA:*`).
- **`src/gochart/datafeed.ts`**:
  - Snap `barStart` cleanly to UTC bucket boundaries (`Math.floor(t / stepSeconds) * stepSeconds` for intraday steps) so ticks never drift off `:00`.
  - Remove the extra Yahoo HTTP `fetchBars(..., 3)` refetch on `CRYPTO:*` `barClosed` since server `bar_closed` provides the authoritative candle from the same exchange trade stream.
- **`src/server/market/context.ts` & `src/gochart/features/marketInfo.ts`**: Surface Delta's live 24h change, funding rate, and open interest (`oi_value_usd`) cleanly without Yahoo references.
- **`src/lib/security/headers.ts`**: Remove `wss://streamer.finance.yahoo.com` and `https://s.yimg.com`, returning CSP `connect-src` strictly to `'self'` (plus `GOCHARTING_ORIGIN` on `/go/chart`).

### Step 6: Tests & Docker End-to-End Verification
- **Automated Tests**:
  - `tests/market/deltaAndProvider.test.ts`: Delta `/v2/products`, `/v2/tickers`, `/v2/history/candles` pagination/alignment, alias resolution (`CRYPTO:BTC-USD`, `BINANCE:BTCUSDT`, `DELTA:BTCUSD` -> `CRYPTO:BTCUSD`).
  - `tests/server/liveFeed.test.ts`: `ServerBarBuilder` (1m accumulation, quiet-minute fill, reconnect interruption, close grace), `deltaWs` trade frame normalization, `wsServer` upgrade cookie auth + `connection_established` snapshot + `tick`/`bar_closed`/`pong`.
  - `tests/gochart/chartWs.test.ts`: `ChartWebSocket` snapshot handling, `15s` ping, `45s` stale reconnect, `online`/`visibilitychange` recovery.
  - `tests/gochart/datafeed.test.ts` & `tests/security/headers.test.ts`: UTC bucket alignment in `foldLiveTick`, zero Yahoo/Binance references in codebase and CSP.
- **Verification**:
  - `npm run typecheck && npm run lint && npm test && npm run build`
  - `docker compose up -d --build app`
  - Verify inside `niveshmarg-app-1` & `niveshmarg-db-1`:
    - `market_instruments` / `market_provider_mappings` populated cleanly with Delta (`252+` active `CRYPTO:*` pairs, `0` `yfinance` / `YAHOO` / active `BINANCE` rows).
    - `/ws/live/CRYPTO:BTCUSD/` returns immediate `connection_established` (`<50ms`) and sub-second live trade `tick` updates.
    - Clean Next.js + WS server logs with zero errors.
