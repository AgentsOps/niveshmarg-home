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

Signed-in pages (see "Sign-in and accounts"): `/login`, `/dashboard` and under it `portfolio`, `watchlist`,
`performance`, `transactions`, `markets` and `signals`; `/account`, `/account/password`; `/admin/users`,
`/admin/recorder` and `/admin/ui` (admins); and the chart, `/go/chart`.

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
- The signed-in app (`src/app/(app)/`: dashboard, account, admin) is built from `src/components/ui/` (cards, buttons,
  badges, stat tiles, tables, area chart, sparklines, allocation, dialog, menu, form fields, loading / empty / error
  states) on the design tokens in `src/components/ui/tokens.css`. `src/components/shell/` is the frame around it:
  the sidebar (collapsible; icons only under 1280px; a drawer under 768px) and the ticker tape of the ten coins in
  `src/lib/crypto/coins.ts` (Binance 24-hour tickers, then live `miniTicker` updates). Admins can see every piece in
  its states at `/admin/ui`. Coin icons in `public/coins/` are CC0 (see `SOURCE.md` there).

## GoCharting chart (`/go/chart`)

A full-viewport live chart drawn by GoCharting's SDK, ported from niveshmarg-edge's `/go/chart/` page
(plan and decisions: `docs/plans/gocharting-nextjs-port.md`). Instruments: BTC, ETH and SOL (Binance spot,
USDT) and gold and silver (OANDA spot, USD). `/go/chart/btc` redirects to `/go/chart/BINANCE:BTCUSDT`;
`?tf=1m|5m|15m|30m|1h|4h|1d` picks the interval. The page and all of its `/api/gochart/*` data need a signed-in user,
so the chart needs a database.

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

| Variable                                        | Default            | What it does                                                   |
| ----------------------------------------------- | ------------------ | -------------------------------------------------------------- |
| `OANDA_API_TOKEN`                               | none               | Needed for gold and silver. A free OANDA practice token works. |
| `OANDA_ENV`                                     | `practice`         | `live` for a live OANDA account's token.                       |
| `OANDA_ACCOUNT_ID`                              | the token's first  | Account the price stream runs under.                           |
| `GOCHARTING_SDK_URL` / `GOCHARTING_LICENSE_KEY` | GoCharting's demo  | A licensed GoCharting build and key.                           |
| `GOCHARTING_ENABLED`                            | `true`             | `false` turns the page off (404).                              |
| `ECONOMIC_CALENDAR_URL`                         | ForexFactory's     | Another weekly calendar JSON in the same shape; empty: off.    |
| `DATABASE_URL`                                  | none               | Postgres for accounts and recorded signals. Needed to sign in. |
| `DATABASE_POOL_MAX`                             | `5`                | Most connections the server opens.                             |
| `SIGNAL_RECORDER`                               | on with a database | `off`: record only the signals viewers request.                |
| `SIGNAL_RECORD_TIMEFRAMES`                      | `5m,15m,1h,4h,1d`  | Timeframes the recorder computes for every instrument.         |
| `ADMIN_BOOTSTRAP_EMAIL` / `_PASSWORD`           | none               | The first admin, created on start while there are no accounts. |
| `ADMIN_BOOTSTRAP_NAME`                          | `Administrator`    | That admin's name.                                             |
| `AUTH_COOKIE_SECURE`                            | `true` in prod     | `false` lets a production build sign in over plain http.       |

The metals stream and the signal recorder need a long-running Node process (the standalone server or Docker), not
serverless functions.
Tests: `npm test` (vitest, `tests/gochart/`). The Postgres tests run only with `TEST_DATABASE_URL` set to a throwaway
database (they drop and recreate its tables), e.g. `createdb niveshmarg_test` then
`TEST_DATABASE_URL=postgres://user:pass@localhost:5432/niveshmarg_test npm test`.

## Sign-in and accounts

The dashboard and the chart are for signed-in users; the marketing pages and `/learn` stay public. There is no sign-up:
an admin creates each account and gives it a role, `admin` or `trader` (plan: `docs/plans/crypto-dashboard-auth.md`).

- **The first admin.** With no accounts yet, the server creates one on start from `ADMIN_BOOTSTRAP_EMAIL` and
  `ADMIN_BOOTSTRAP_PASSWORD` (at least 12 characters). Sign in at `/login`, choose a new password when asked, then
  remove `ADMIN_BOOTSTRAP_PASSWORD` from `.env`: it is ignored once any account exists, and the log says so.
- **Sessions** live in Postgres (`sessions`): the browser holds a random token in an HttpOnly cookie
  (`__Host-nm_session`, or `nm_session` when not Secure) and the table only its SHA-256. A session lasts at most 7
  days and ends after 24 hours without use. Each request reads it afresh, so a disabled account or a revoked session
  stops working at once.
- **Passwords** are hashed with scrypt (`node:crypto`). After 5 failed sign-ins for one email, or 20 from one
  address, within 15 minutes, further tries wait. Sign-ins, failures and password changes go to `audit_log`.
- **Where it is checked:** `src/proxy.ts` sends requests without a session cookie to `/login` (pages) or answers 401
  (APIs); the real check is `src/server/auth/dal.ts` (`requireUser`, `requireRole`, `requireApiUser`), which every
  protected page and Route Handler calls. A test fails if a `/api/gochart` route doesn't.
- **Behind a proxy**, set `X-Forwarded-For` to the client's address, so the per-address limit counts visitors
  rather than the proxy. In nginx: `proxy_set_header X-Forwarded-For $remote_addr;`.

- **Managing accounts** (admins, `/admin/users`): create a user with a role and a temporary password (typed, or
  generated and shown once), make admin or trader, reset a password (new temporary one, signed out everywhere), sign a
  user out everywhere, and disable or enable an account. An admin can't change their own role or disable themselves,
  and the last active admin can't be demoted or disabled. "Recent activity" lists the audit log. Traders get the 403
  page there.
- **Every user's `/account`** shows their details, links to Change password, and lists the browsers signed in to the
  account, with "Sign out other browsers".

Lost the only admin password? Clear the accounts (with their sessions and the audit log) and start again with the
bootstrap settings. The recorded signals stay:

```bash
docker compose exec db psql -U niveshmarg niveshmarg -c "TRUNCATE users CASCADE"
docker compose restart app
```

## Holdings

Each user records their own crypto buys and sells (Transactions, or "Add transaction" on Portfolio); everything on
Portfolio is worked out from that list and live Binance prices, in US dollars. The table is `transactions`
(migration `003_holdings`).

- **Average cost**, fees included: a sell books (sell price − average cost) × quantity − fee as realized gain, and
  selling everything starts the average afresh. The maths is in `src/lib/portfolio/` (pure functions, with tests).
- **Quantities are exact**: stored as `numeric(38,18)` and added up as whole units of 10⁻¹⁸, so 0.1 + 0.2 sold after
  buying 0.3 leaves exactly nothing.
- **No overselling**: a save or delete that would leave any sell selling more than was held at its time is refused,
  with the date. Each user's writes are serialised (a per-user advisory lock).
- **Private to the user**: the user always comes from the session and every query filters by it. Admins don't see
  other users' holdings. Deleting a user deletes their transactions.
- The dialog fills in the price: the live price, or for a past time that minute's close
  (`/api/dashboard/price`). Transactions export to CSV (`/api/dashboard/transactions`, same filters as the page).

## Dashboard

`/dashboard` is where sign-in lands. Each widget loads on its own, with a skeleton meanwhile and "Try again" if its
data couldn't be loaded.

- **Portfolio performance**: the holdings' value over 1D, 1W, 1M, 3M, 1Y or ALL (Binance candles for the coins held,
  cached a minute; `/api/dashboard/performance?range=`). The dashed line is what the holdings cost; bars are money
  put in (green) or taken out (red). The range's gain leaves out money put in or taken out, so buying doesn't count as
  a gain. 1D starts from Binance's price 24 hours ago, so it matches "today" everywhere.
- **Balance** and **Allocation** (by coin or by category), from the same numbers as Portfolio.
- **Watchlist**: each user's own coins (table `watchlist`, migration `004_watchlist`), with price, 24h change and
  range, volume and a 7-day line; coins held are marked. Binance has no market cap, so the 24h range stands in for it.
- **Signals today**: signals the chart's studies recorded since midnight IST, and the setup with the best win rate
  over the last 7 days (at least 3 signals that reached a target or a stop).
- **Bell**: signals recorded since the user last opened it (`users.signals_seen_at`).
- **Search** (⌘K or Ctrl+K): pages, admin pages for admins, and the coins' charts.

Pages beside it:

- **Watchlist** (`/dashboard/watchlist`): the watchlist widget on its own page.
- **Markets** (`/dashboard/markets`): all 10 coins, sortable, filtered by watched, held or category; the star adds a
  coin to the watchlist or takes it off.
- **Performance** (`/dashboard/performance`): the performance chart, each coin's return (realized plus unrealized,
  against what was paid, coins sold out included) and realized gains by month (IST). The months add up to the
  realized total.
- **Signals** (`/dashboard/signals`): recorded signals, filtered by chart, timeframe, source, status and bar date
  (whole IST days), 50 a page, and each setup's outcomes for the same filters whatever their status: the 10 setups
  with the most signals, or all of them.

## Signal recording (Postgres)

With `DATABASE_URL` set, every trade signal /go/chart gives is kept in Postgres: Smart Money Concepts, ICT, chart
patterns and price action, for all five instruments.

- A recorder in the server process (`src/server/signals/recorder.ts`, started by `src/instrumentation.ts`) computes
  each instrument on each of `SIGNAL_RECORD_TIMEFRAMES` once per bar, 20 seconds after the bar closes, whether or not
  anyone has a chart open. The `smc`, `patterns` and `priceaction` routes also record what they serve, so other
  timeframes a viewer opens (1m, 30m) are kept too.
- One row per signal in `gochart_signals`, keyed by instrument, timeframe, source, setup, direction and signal time.
  Seeing it again updates its status (`DETECTED`, `ACTIVE`, `TARGET_HIT`, `STOPPED`, `EXPIRED`), prices and
  `last_seen_at`; reaching a final status sets `closed_at`. Each status it has had is a row in
  `gochart_signal_events`. `payload` holds the signal as the study gave it.
- `win_rate` is the setup's backtested rate when the signal was first seen; `closed_at` is when the recorder saw the
  outcome (the first start also picks up the recent signals already closed, with `closed_at` at that start).
- The tables are created when the server starts (`src/server/db/migrate.ts`, recorded in `schema_migrations`).
- Gold and silver need `OANDA_API_TOKEN`; without it they are skipped, said once in the log.
- `/admin/recorder` (admins) shows whether the recorder runs in this server process, its last pass (time, duration,
  signals written, last error), each scheduled chart's last recording and any study it skipped, and the signals
  stored by chart and status. The pass figures are held in memory, so they restart with the server.

Some queries:

```sql
-- the latest signals on a chart
SELECT signal_time, source, setup_label, direction, entry_price, stop_loss, tp1, status
FROM gochart_signals WHERE canonical_id = 'BINANCE:BTCUSDT' AND timeframe = '15m'
ORDER BY signal_time DESC LIMIT 20;

-- how each setup has done since recording began
SELECT source, setup_label, count(*) FILTER (WHERE status = 'TARGET_HIT') AS won,
       count(*) FILTER (WHERE status = 'STOPPED') AS lost, count(*) FILTER (WHERE closed_at IS NULL) AS open
FROM gochart_signals GROUP BY 1, 2 ORDER BY won + lost DESC;
```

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

To record signals while developing, start only the Compose database and point the dev server at it:

```bash
cp .env.example .env    # then set POSTGRES_PASSWORD
docker compose up -d db
```

and in `.env.local`: `DATABASE_URL=postgres://niveshmarg:<POSTGRES_PASSWORD>@localhost:5432/niveshmarg` (the port is
`POSTGRES_PORT` if you changed it), plus `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` for your first
account. The database listens on 127.0.0.1 only. Signing in, and so the chart, needs the database.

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

### Docker Compose (site and database)

`compose.yaml` runs the site and Postgres 18 together; the site waits for the database, creates its tables on start
and records signals from then on.

```bash
cp .env.example .env      # set POSTGRES_PASSWORD and ADMIN_BOOTSTRAP_*; add OANDA_API_TOKEN for gold and silver
docker compose up -d --build
docker compose logs -f app   # "[db] applied migrations", "[auth] created the first admin", "[signals] … new"
```

The data lives in the `niveshmarg_pgdata` volume, so `docker compose down` and rebuilds keep it (`down -v` deletes
it). `.env` is read by Compose and passed to the site; it is not copied into the image. To update:
`git pull && docker compose up -d --build`.

### Docker, site only

```bash
docker build -t niveshmarg-site .
docker run -p 3000:3000 -e DATABASE_URL=postgres://… niveshmarg-site   # without DATABASE_URL, no sign-in or chart
```

### The database in production

Either run Postgres with Compose on the same server, or use a managed Postgres (AWS RDS, Google Cloud SQL, Azure,
DigitalOcean, Neon, Supabase …). Postgres 14 or newer.

**Compose on the server**

1. Copy the repository to the server and create `.env` from `.env.example` with a long random password
   (`openssl rand -hex 24`); keep it readable only by you (`chmod 600 .env`).
2. Keep the site behind nginx (or similar) for TLS: set `APP_PORT=127.0.0.1:3000` in `.env` so only the proxy reaches
   it. The database is already bound to 127.0.0.1; don't open 5432 in the firewall.
3. `docker compose up -d --build`, then check: `docker compose ps` (db healthy, app up) and
   `docker compose exec db psql -U niveshmarg -d niveshmarg -c "SELECT count(*) FROM gochart_signals"`.
4. Back up daily (cron) and keep copies off the server:

   ```bash
   docker compose exec -T db pg_dump -U niveshmarg -Fc niveshmarg > niveshmarg-$(date +%F).dump
   ```

   Restore into an empty database with
   `docker compose exec -T db pg_restore -U niveshmarg -d niveshmarg --clean --if-exists < niveshmarg-<date>.dump`.

**A managed Postgres**

1. Create a database and a user that owns it (the site creates and changes its own tables), e.g. in psql as the
   admin user:

   ```sql
   CREATE ROLE niveshmarg LOGIN PASSWORD '<long random password>';
   CREATE DATABASE niveshmarg OWNER niveshmarg;
   ```

2. Allow connections from the site's server only (the provider's firewall or allowed IPs).
3. Give the site the URL with TLS verified, in its environment (`.env` for Compose, the service's environment for
   systemd or pm2), never in the repository:

   ```
   DATABASE_URL=postgres://niveshmarg:<password>@<host>:5432/niveshmarg?sslmode=verify-full
   ```

   For a provider with its own certificate authority (RDS, Cloud SQL), download its CA bundle and add
   `&sslrootcert=/path/to/ca.pem`. Percent-encode special characters in the password.

4. Run the site without the bundled database: the plain Node server, or its image with the settings in an env file
   (`.env` holding `DATABASE_URL`, `OANDA_API_TOKEN` …):

   ```bash
   docker build -t niveshmarg-site .
   docker run -d --name niveshmarg --restart unless-stopped --env-file .env -p 127.0.0.1:3000:3000 niveshmarg-site
   ```

5. Start the site and look for `[db] applied migrations: 001_gochart_signals` in its log; later starts apply only new
   migrations. Use the provider's automated backups.

One site instance records; more instances are safe (migrations take a lock, and rows are upserted by key) but each
computes the same studies, so set `SIGNAL_RECORDER=off` on all but one.

## Not wired up yet

- The **Request a demo** form (`/contact`) only shows a thank-you message; it does not send the details anywhere.
- The guide cards on `/docs` link to `#`; there are no guide pages yet.
