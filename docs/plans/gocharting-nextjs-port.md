# Plan: GoCharting chart page in niveshmarg-home (Next.js only)

Goal: rebuild niveshmarg-edge's `/go/chart/<id>/` page (GoCharting SDK + our own panels) inside
this Next.js 16 app, with no Python or PHP. The app's own route handlers serve the data, and the
studies and signals engines are ported to TypeScript. Instruments for now: **BTC, ETH, SOL, XAU,
XAG**.

**Out of scope (owner's call, 2026-12-11):** strategy runner, backtest results, paper trading
(Trade panel, Positions & orders, header Sell / Buy, draggable SL / TP lines), Ask Nimo and the
AI check of signals. Nothing in this plan calls an AI model, keeps per-user state on the server or needs a
database.

Status: Phases 0, 1 and 2 built on 2026-12-11 (`/go/chart` with Studies and Live signals; the engines
match edge's Python on recorded candles). Gold and silver wait for an OANDA token (`OANDA_API_TOKEN`);
until then the page says so. Phase 3 (order flow map) was dropped on 2026-12-11, so the port is
complete.

---

## 1. What we are copying (inventory of niveshmarg-edge)

Source: `niveshmarg-edge/src/gocharting/` (~7,500 lines of framework-free TypeScript) plus the
Django APIs behind it.

Rows marked **(dropped)** stay listed so the inventory is complete; they are not built.

| Feature | Edge client file | Edge server dependency |
|---|---|---|
| GoCharting SDK chart: candles, its own indicators and drawing tools, layouts, theme | `index.ts` | SDK script + licence key from gocharting.com (demo build) |
| Datafeed: history pages, live bars folded into the chart interval, reconnect reload | `datafeed.ts` | `/api/chart/history/`, `/ws/live/` |
| ChartHub (symbol, interval and theme sync, events, URL follows symbol) | `hub.ts`, `suite.ts` | none |
| Overlay layers (diffed, sliced shape drawing, stale-overlay purge) | `overlay.ts` | none |
| Right rail + docked panels, toasts, modal, styles (`gcx-`) | `ui/*` | none |
| Symbol search popup (tabs, recents, watchlists, Ctrl/⌘K, type-to-search) | `features/symbolSearch.ts` | `/api/chart/symbols/` |
| Studies: SMC (OB, FVG, BOS/CHoCH, sweeps, equilibrium, setup levels) | `features/studies.ts` | `/api/chart/smc/` → `apps/quant/smc.py` (1,420 lines) |
| Studies: chart patterns + breakout lines + win rates | `features/studies.ts` | `/api/chart/patterns/` → `apps/quant/chart_patterns.py` (1,277 lines) |
| Studies: key levels (PDH/PDL, PWH, PMH, session H/L) | `features/studies.ts` | `/api/chart/levels/` → `apps/quant/levels.py` (199 lines) |
| Studies: exchange session boxes | `features/sessions.ts` | none (pure TS) |
| Entry arrows | `features/studies.ts` | the SMC and pattern payloads |
| Live signals + recorded win rate per setup | `features/signals.ts` | `signal_analysis.py` (DB of recorded outcomes) |
| **(dropped)** AI check of a signal | `features/aiCheck.ts` | `signal_validation.py` (LLM) |
| **(dropped)** Ask Nimo chat assistant + chart operations | `features/nimo.ts`, `nimoOps.ts` | `apps/chart_agent/*` (LLM) |
| **(dropped)** Trade panel + header Sell/Buy | `features/trade.ts` | `manual_paper.py` (DB) |
| **(dropped)** Positions & orders, draggable SL/TP | `features/positions.ts` | paper trades (DB) |
| **(dropped)** Strategy runner panel | `features/runner.ts` | runner engine + DB |
| **(dropped)** Backtest results (summary, equity curve, trades on chart) | `features/backtest.ts` | strategy and backtest engine + DB |
| Fix candles (backfill, then step interval to force reload) | `features/repair.ts` | `/api/chart/repair/` |
| **(dropped)** Order flow map button + page | `features/orderflow.ts`, `src/orderflow/` (2,845 lines) | L2 book + trade stream |
| Glossary | `features/glossary.ts` | none (static) |
| SDK font redirect (IBM Plex Mono → local mono font) | n/a | `gocharting_font_view` |

## 2. Market data sources (replacing Yahoo)

Tested from this machine on 2026-12-11:

| Source | Key needed | Result |
|---|---|---|
| Yahoo streamer | no | Crypto ticks about every 5 s. Gold/silver futures (GC=F, SI=F) sent **nothing** in 70 s; spot XAUUSD=X doesn't exist. Rejected. |
| **Binance public market data** (`data-api.binance.vision`, `data-stream.binance.vision`) | **no** | Works. Real spot: trades (~15/s on BTC, with the buyer/seller flag), 1m klines, depth20 every 1 s. |
| `api.binance.com` / `fapi.binance.com` | no | Timed out from this network (regional block). The `.vision` market-data mirrors are the documented alternative. |
| Binance REST from a browser | no | `data-api.binance.vision` answers `Access-Control-Allow-Origin: *`, so a page can read klines directly. |
| Kraken WebSocket v2 (`wss://ws.kraken.com/v2`) | no | Works: BTC/USD, ETH/USD, SOL/USD trades (USD-quoted, fewer trades than Binance). Reserve source only, not in v1. |
| Binance PAXGUSDT (tokenized gold) | no | Works but thin (2 trades in 15 s, 0-volume bars), and there's no silver. Not a gold feed. |
| **OANDA v20 practice API** | free account + token | Not tested yet (needs your token). Real spot XAU_USD / XAG_USD: candles at every granularity (history), plus a price stream. Volume is tick volume only. |
| Swissquote public BBO quotes | no | Works: live XAU/USD and XAG/USD bid/ask. No history, and the endpoint is undocumented. Live fallback only. |
| gold-api.com | no | Works: XAU/XAG price only, no candles. |

**Recommendation**
- **BTC, ETH, SOL → Binance spot** (BTCUSDT, ETHUSDT, SOLUSDT, quoted in **USDT**, labelled
  so on the chart). Live prices go **straight from the browser to Binance**, as in the reference
  page `live-crypto.html`: `wss://data-stream.binance.vision` first, then
  `wss://stream.binance.com:443` if that fails. History goes through our own route, so the
  studies share one cache. See section 2a for the connection rules.
- **XAU, XAG → OANDA v20 practice account** (free sign-up; token in `OANDA_API_TOKEN`). It's the
  only free source tested that gives both spot candle history and a live stream. Swissquote can
  be a no-key live fallback if OANDA is down.
- Bonus: Binance gives trades with the aggressor side plus depth, so the **Order flow map** could
  be ported for crypto (it was impossible with Yahoo). It was dropped on 2026-12-11.

## 2a. Binance stream rules (from the official docs, `web-socket-streams.md`)

What the reference page `live-crypto.html` already does right: it uses the market-data-only host
`data-stream.binance.vision` with `stream.binance.com` as the fallback, lowercase stream names, and
the raw `@trade` payload (`p` price, `T` trade time). The browser answers Binance's ping frames by
itself.

What the chart's `BinanceLiveFeed` adds on top of it:

| Docs rule | What the client does |
|---|---|
| A connection lasts at most **24 h**; the server sends a `serverShutdown` event before closing | Reconnect on `serverShutdown`, on any close, and on its own just before 24 h. The page keeps running instead of stopping at "Disconnected". |
| **5 incoming messages a second** per connection (subscribe/unsubscribe count); repeated disconnects can get an IP banned | One combined connection (`/stream?streams=a/b/c`). An interval change sends **one** `UNSUBSCRIBE` + **one** `SUBSCRIBE` with every stream in `params`, never one message per stream. |
| **300 connection attempts per 5 min per IP**; 1024 streams per connection | Exponential backoff with jitter (1 s → 30 s cap). Never reconnect in a tight loop. One socket per tab carries every stream. |
| `@kline_<interval>`: Binance's own OHLCV, `x` = bar closed, update every **2 s**; intervals include 1m 5m 15m 30m 1h 4h 1d | Subscribe `<sym>@kline_<chart tf>`. Binance's bar is the source of truth, so no folding error on higher intervals. `x: true` fires the hub's `barClosed`, which drives the study refresh. |
| `@aggTrade`: real-time price, `m` = buyer is maker (so the taker sold) | Folded into the forming bar between kline updates, so the last price moves tick by tick (111 aggTrades vs 5 klines in 12 s on BTC in testing). It also gives the order flow map its buy/sell side. |
| `@depth20@100ms` / `@1000ms`: partial book, `bids`/`asks` as `[price, qty]` | Was for the order flow map (Phase 3, dropped); not used. |
| Timestamps in ms (`timeUnit=MICROSECOND` optional) | Keep ms, matching the datafeed's `Bar.time`. |

After any reconnect, the feed refetches bars closed while it was down (history route) and calls
the datafeed's `onReconnected`, the same reload edge's `repair.ts` does.

Kraken stays out of v1: it's USD-quoted, so switching mid-chart would join two different
markets' prices. If Binance turns out to be unreachable for real users, the fallback would be a
separate `KRAKEN:BTCUSD` instrument (its own history and live feed), not a silent swap.

## 3. Architecture

```
Browser (client components)                     Next.js server (Node runtime, standalone)
┌───────────────────────────────────┐          ┌──────────────────────────────────────────────┐
│ /go/chart/[symbol]                │          │ src/server/market/                           │
│  GoCharting SDK (next/script)     │  HTTP    │  instruments.ts  registry of the 5 symbols   │
│  gochart/ (ported edge TS)        │◀────────▶│  binance.ts      REST klines (history only)  │
│   datafeed ─ getBars ───────────▶ │ /api/... │  oanda.ts        candles + pricing stream    │
│   LiveFeed                        │          │  hub.ts          OANDA upstream per symbol,  │
│    ├ metals ◀─ SSE ────────────── │          │                  SSE fan-out, bar builder,   │
│    └ crypto ◀─ WSS ─ Binance      │          │                  reconnect                   │
│   panels: studies, signals,       │          │ src/lib/quant/   smc, patterns, levels,      │
│   glossary                        │          │                  win rates (ported from py)  │
└───────────────────────────────────┘          └──────────────────────────────────────────────┘
```

Key decisions:
- **Keep the GoCharting SDK.** It *is* the chart, and "exact same" means the same engine, with
  the same demo build and key as edge (`GOCHARTING_SDK_URL`, `GOCHARTING_LICENSE_KEY`,
  `GOCHARTING_ENABLED` env vars). Loaded with `next/script` in a client component.
- **Port the edge client TS almost verbatim** into `src/gochart/`. It's framework-free DOM code,
  so it mounts from one `"use client"` component's effect (`ssr: false`). Rewriting it in React
  would risk losing behaviour; only the endpoints and the socket class change. The dropped
  panels (and `?markers=backtest:` links) are left out of `suite.ts`, the rail and
  `ChartHub.shared`, and GoCharting's own
  trading mode stays off (no `trading` option, no `appCallback`).
- **Live data, two transports behind one interface.** A `LiveFeed` interface gives the datafeed
  what edge's `ChartWebSocket` gave it (bar, barClosed, reconnected):
  - `BinanceLiveFeed` (crypto): the browser's own WebSocket to Binance (section 2a). No server in
    the path, so the server load doesn't grow with viewers.
  - `SseLiveFeed` (metals): the OANDA token must stay on the server, so the server holds one
    upstream per symbol and fans it out over Server-Sent Events. Next route handlers can't
    upgrade to WebSocket (Next docs, backend-for-frontend guide), but a streaming `GET` route
    handler (`ReadableStream`, `text/event-stream`) works on the standalone server.
- **Deploy stays the existing Docker standalone server** (one long-lived Node process). The
  metals SSE stream and the OANDA upstream need a process that stays up, so not serverless.
  No new dependency: browsers and Node 22 both have a global `WebSocket`.
- **History**: `/api/gochart/history/[id]?tf&limit&to`. Binance klines go to 1000 a request
  (page backwards with `endTime`); OANDA goes to 5000. Native intervals cover
  `1m 5m 15m 30m 1h 4h 1D`, so no resampling is needed. An in-memory LRU cache (keyed by
  symbol|tf|page) is merged with the forming live bar.
- **Instrument ids**: `BINANCE:BTCUSDT`, `BINANCE:ETHUSDT`, `BINANCE:SOLUSDT`, `OANDA:XAUUSD`,
  `OANDA:XAGUSD`, with short URLs `/go/chart/BTC` … `/go/chart/XAG` redirecting to them. Each
  registry entry holds the tick size, decimals, session (crypto 24×7, metals Sun 22:00 to Fri
  21:00 UTC with the daily break), and the search tab (Crypto / Metals).
- **Time zone**: edge shows IST, with crypto on UTC hours. Kept the same.

## 4. Phases

Each phase ends in something usable, verified in the browser pane.

### Phase 0: data foundation
- `src/server/market/`: registry, Binance REST klines client (`.vision` host, `api.binance.com`
  fallback), OANDA REST + pricing-stream client, upstream hub for metals with backoff reconnect
  and heartbeat, metals bar builder (prices → OHLC + tick count).
- `src/gochart/live/`: `LiveFeed` interface, `BinanceLiveFeed` (section 2a rules), `SseLiveFeed`.
- Routes: `/api/gochart/history/[id]`, `/api/gochart/live/[id]` (SSE, metals),
  `/api/gochart/symbols`.
- Unit tests (add **vitest**): kline and aggTrade mapping, folding aggTrades into the forming
  bar, `x` → barClosed, one-message (un)subscribe on interval change, backoff, `serverShutdown`
  and 24 h reconnect, history paging, SSE framing.

### Phase 1: the chart page
- `src/app/go/chart/[symbol]/page.tsx` (server: config, `notFound` for unknown symbols) plus
  `GoChartClient.tsx` (client: SDK script, mount, teardown on unmount/pagehide).
- Port `datafeed.ts` (swap `ChartWebSocket` → `LiveFeed`, picked per instrument), `hub.ts`, `suite.ts`, `overlay.ts`,
  `ui/*`, `glossary.ts`, `symbolSearch.ts` (5 symbols, recents and watchlists in localStorage),
  `repair.ts` (Fix candles = drop the server cache + the same interval-step reload).
- URL follows symbol, `?tf=` wins over the saved layout, light/dark theme, SDK font redirect
  (`next.config.ts` redirect), `/go/chart` → last charted symbol (cookie).
- Port `tests/js/gocharting_datafeed.js` and the relevant parts of `gocharting_suite.js`.
- **Milestone: live candles for all five symbols, same look and chart behaviour as edge.**

### Phase 2: studies and live signals (TS engines)
- Port `apps/quant/smc.py`, `chart_patterns.py` and `levels.py` to `src/lib/quant/` as pure
  functions over `Bar[]` (pandas → plain arrays).
- **Parity tests:** run the edge Python on fixed candle sets (exported once to JSON fixtures)
  and assert the TS output matches field for field. That's how "exact same" gets checked.
- Routes `/api/gochart/smc|patterns|levels/[id]` (cached a minute, dropped on bar close, as edge).
- Port `studies.ts`, `sessions.ts`, `signals.ts` (without the AI check donut and button), plus
  the entry arrows.
- Win rates: edge reads recorded outcomes from its database. With no database here, the plan is
  to replay each setup over the symbol's history (did target 1 hit before the stop?) and report
  that as the win rate, labelled "backtested over N signals". Needs your OK (decision D2).

### Phase 3: order flow map (crypto) — dropped 2026-12-11, not built
- Port `src/orderflow/` (heatmap, bubbles, volume profile, CVD, walls, L2 ladder, time & sales)
  onto Binance `@depth20@100ms` + `@aggTrade`, straight from the browser (`m` gives the taker side).
  Metals show "no order book for this market".
- Header button in the chart, as in edge.

## 5. Decisions needed

| # | Decision | Recommendation |
|---|---|---|
| D1 | XAU/XAG data source | OANDA v20 practice account (free sign-up). You create the token; it goes in `.env.local` / Docker env, never in the repo. |
| D2 | Win rate meaning | Backtested over history (no recorded-signal DB here). |
| D3 | GoCharting licence | Same demo build/key as edge until a licensed one is set via env. |
| D4 | Who can open the page | Public like the rest of the site. No AI routes or per-user server state, so only the market-data routes need light per-IP limits. |

## 6. Risks
- `api.binance.com` is geo-blocked in some regions (here, and the US). The `.vision`
  market-data hosts work now; Binance could change that. With crypto live data going browser to
  Binance, a viewer whose own network blocks both hosts sees history but no live ticks. The page
  says so, and the Kraken instrument is the fallback if that turns out to be common.
- The GoCharting demo build is a third-party script on a public site. Licence terms for public
  use need checking before launch.
- Porting about 3,000 lines of pandas code is the biggest single job. The parity fixtures are the
  safety net.
- SSE through any proxy/CDN needs buffering off (`X-Accel-Buffering: no`, no compression on that
  route).
