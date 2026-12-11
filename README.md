# Niveshmarg Edge website

Marketing site for Niveshmarg Edge, built with Next.js 16 (App Router) from the design prototype in `UI_PROTO/`.

## Pages

| Route           | Source design                   |
| --------------- | ------------------------------- |
| `/`             | `UI_PROTO/Home.dc.html`         |
| `/builder`      | `UI_PROTO/Builder.dc.html`      |
| `/charts`       | `UI_PROTO/Charts.dc.html`       |
| `/backtesting`  | `UI_PROTO/Backtesting.dc.html`  |
| `/live`         | `UI_PROTO/Live.dc.html`         |
| `/live-stream`  | `UI_PROTO/LiveStream.dc.html`   |
| `/research`     | `UI_PROTO/Research.dc.html`     |
| `/integrations` | `UI_PROTO/Integrations.dc.html` |
| `/strategies`   | `UI_PROTO/Strategies.dc.html`   |
| `/docs`         | `UI_PROTO/Docs.dc.html`         |
| `/contact`      | `UI_PROTO/Contact.dc.html`      |

Old `/features/*` URLs from the previous site redirect permanently to the closest new page (`next.config.ts`).

## How it is put together

- `src/components/pages/*Page.tsx` and `src/app/hover.css` are **generated** from the prototype by
  `scripts/convert-proto.mjs`. When the design changes, update `UI_PROTO/` and run `npm run convert-proto`
  instead of hand-editing those files.
- `src/components/pages/DocsState.ts` and `ContactState.ts` hold the interactive state for those two pages
  (search/filter, form, FAQ). They are hand-written.
- `src/lib/siteMotion.ts` is the animation engine (scroll reveals, count-ups, live candle chart, equity curve,
  risk-gate loop, parallax). Pages opt in with `data-*` attributes; `MotionRoot` boots it per page.
- `SiteNav`, `SiteFooter` and `BrandMark` are hand-written shared components.

## GoCharting chart (`/go/chart`)

A full-viewport live chart drawn by GoCharting's SDK, ported from niveshmarg-edge's `/go/chart/` page
(plan and decisions: `docs/plans/gocharting-nextjs-port.md`). Instruments: BTC, ETH and SOL (Binance spot,
USDT) and gold and silver (OANDA spot, USD). `/go/chart/btc` redirects to `/go/chart/BINANCE:BTCUSDT`;
`?tf=1m|5m|15m|30m|1h|4h|1d` picks the interval.

- `src/lib/gochart/instruments.ts`: the instrument registry (shared by server and page).
- `src/server/market/`: history from Binance klines and OANDA candles (cached briefly), and the OANDA price
  stream behind the metals live feed.
- `src/app/api/gochart/`: `history/<id>`, `symbols`, `repair/<id>` (Fix candles), `live/<id>` (metals,
  Server-Sent Events), the studies: `smc/<id>`, `patterns/<id>`, `cycles/<id>`, `priceaction/<id>` and `levels/<id>`, `calendar`, `correlation/<id>`, and Market info's
  `mtf/<id>` (trend on 5m–1D) and `context/<id>` (day range against the ATR; Binance futures funding, open
  interest and long/short ratio for crypto; market hours for metals).
- `src/lib/quant/`: the study engines (Smart Money Concepts, chart patterns, key levels), ported line for line
  from edge's Python (`apps/quant/smc.py`, `chart_patterns.py`, `levels.py`). `tests/gochart/parity.test.ts`
  checks them against edge's own output on recorded candles; regenerate that reference with
  `tests/gochart/fixtures/make_fixtures.py` (instructions in the file) after an engine changes in edge.
- Win rates: edge counts recorded signals in its database; here each setup type's rate is backtested on the
  chart's last 1500 bars (target 1 or stop first) and labelled that way.
- `src/gochart/`: the page's client code, ported from edge's `src/gocharting/`. Crypto live prices go straight from
  the browser to Binance's public market-data WebSocket (`live/binance.ts`, which follows Binance's connection
  rules); metals come from `live/<id>`.
  - At the foot of the rail, Market info holds the trend on 5m–1D and the market context, and Reset settings
    (no drawer) puts every drawer back to its defaults after a confirmation; alerts are kept.
  - The right rail has Live signals and one drawer each for Smart Money Concepts, Chart patterns, Market
    cycles, Price action & gaps, Key levels and Exchange sessions.
  - The Smart Money Concepts drawer includes 23 ICT concepts (`src/lib/quant/ict.ts`): MSS, breakers, OTE,
    Judas swing, Silver Bullet and others.
  - The Chart patterns drawer adds 18 more classical patterns (`src/lib/quant/classical.ts`) and 12 harmonic
    patterns (`src/lib/quant/harmonics.ts`) to the nine classic families, each with its own switch and
    win rate.
  - The Market cycles drawer reads Wyckoff structures (`src/lib/quant/wyckoff.ts`): the climax, automatic
    rally or reaction, secondary tests, springs and upthrusts, LPS / LPSY, the break (JAC), SOS / SOW and the
    back-up, naming each range a possible accumulation, distribution, reaccumulation or redistribution. It also
    counts Elliott waves (`src/lib/quant/elliott.ts`): impulses, diagonals, zigzags, flats, combinations and
    triangles, each drawn through its numbered or lettered swings. Context only, with no signals.
  - The Price action & gaps drawer (`src/lib/quant/priceAction.ts`) has 30 setups in five groups: gaps,
    breakouts (opening range, Darvas, compression, VCP), traps and retests (edge's failed-breakout rule),
    trend setups (Ross hook, first pullback, second entry, three pushes, Wolfe) and bar context (NR4/NR7,
    inside and outside bars, HH/HL labels).
  - An Economic calendar drawer lists this week's events (ForexFactory's weekly JSON, kept an hour on the
    server) by currency and impact, with countdowns, and marks them on the chart; Live signals warns on a signal
    within 30 minutes of high-impact USD news.
  - A Correlation drawer shows the chart's instrument against the other four: 30- and 90-day correlation of
    daily returns with the rolling 30-day line, and the last 500 returns at the chart's interval.
  - The rail also has Alerts, which are checked in the browser while a chart tab is open (price, signal and
    pattern), plus Position size and a Glossary.
  - Plan: `docs/plans/gochart-trader-tools.md`.

Environment (all optional):

| Variable                                        | Default           | What it does                                                   |
| ----------------------------------------------- | ----------------- | -------------------------------------------------------------- |
| `OANDA_API_TOKEN`                               | none              | Needed for gold and silver. A free OANDA practice token works. |
| `OANDA_ENV`                                     | `practice`        | `live` for a live OANDA account's token.                       |
| `OANDA_ACCOUNT_ID`                              | the token's first | Account the price stream runs under.                           |
| `GOCHARTING_SDK_URL` / `GOCHARTING_LICENSE_KEY` | GoCharting's demo | A licensed GoCharting build and key.                           |
| `GOCHARTING_ENABLED`                            | `true`            | `false` turns the page off (404).                              |
| `ECONOMIC_CALENDAR_URL`                         | ForexFactory's    | Another weekly calendar JSON in the same shape; empty: off.    |

The metals stream needs a long-running Node process (the standalone server or Docker), not serverless functions.
Tests: `npm test` (vitest, `tests/gochart/`).

## SEO

`src/lib/seo.ts` is the single source of truth. Each entry in `PAGES` sets a page's title, meta description, keywords,
share-image text, and sitemap `changefreq`/`priority`. From that one entry the site generates:

- `<title>`, description, keywords, canonical URL, Open Graph and Twitter card tags (`pageMetadata`)
- a 1200×630 share image at `/<page>/opengraph-image` (`src/lib/shareImage.tsx`, rendered at build time)
- JSON-LD: Organization, WebSite, SoftwareApplication and WebPage on the home page; WebPage and BreadcrumbList on
  every other page; FAQPage on `/contact` (from `src/lib/content.ts`, the same copy the page shows)
- `/sitemap.xml` (same `loc`/`lastmod`/`changefreq`/`priority` format as the previous site), `/robots.txt` and
  `/manifest.webmanifest`

To add a page: add it to `PAGES`, create `src/app/<route>/page.tsx` using `pageMetadata` and `pageJsonLd` (copy an
existing route), and copy an `opengraph-image.tsx`.

## Error pages

All four share `src/components/ErrorScreen.tsx` and are marked `noindex`.

| Status | File                                     | When                                                                         |
| ------ | ---------------------------------------- | ---------------------------------------------------------------------------- |
| 404    | `src/app/not-found.tsx`                  | Unknown URLs, or `notFound()`                                                |
| 403    | `src/app/forbidden.tsx` (+ `/403` route) | `forbidden()` (enabled by `experimental.authInterrupts`), or visiting `/403` |
| 500    | `src/app/error.tsx`                      | A page throws while rendering                                                |
| 500    | `src/app/global-error.tsx`               | The root layout itself fails                                                 |

Behind nginx you can reuse the branded 403 page, e.g. `error_page 403 /403;` with `/403` proxied to the app.

## Develop

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Deploy

The build uses `output: "standalone"`, which produces a self-contained Node server in `.next/standalone`.

### Plain Node (e.g. with pm2 or systemd)

```bash
npm ci
npm run build
cp -r public .next/standalone/
cp -r .next/static .next/standalone/.next/
PORT=3000 HOSTNAME=0.0.0.0 node .next/standalone/server.js
```

Copy the whole `.next/standalone` folder to the server if you build elsewhere; it needs Node 20+ and nothing else.
Put nginx (or similar) in front for TLS.

### Docker

```bash
docker build -t niveshmarg-site .
docker run -p 3000:3000 niveshmarg-site
```

## Not wired up yet

- The **Request a demo** form (`/contact`) only shows a thank-you message; it does not send the details anywhere.
- The guide cards on `/docs` link to `#`; there are no guide pages yet.
