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
`performance`, `transactions`, `markets` and `signals`; `/account`, `/account/password`, `/account/brokers`;
`/admin/users`, `/admin/brokers`, `/admin/recorder` and `/admin/ui` (admins); and the chart, `/go/chart`.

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
| `SIGNAL_RECORDER_DURABLE`                       | off                 | `on` enables the durable BTC/ETH 15m and 1h pilot.               |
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

### First admin

There is no sign-up, so the first account comes from the environment. On a new install:

1. In `.env` (Compose) or the server's environment, set `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` (at
   least 12 characters; `openssl rand -base64 18` makes one), and optionally `ADMIN_BOOTSTRAP_NAME`.
2. Start the site. With no accounts yet it creates that admin and logs
   `[auth] created the first admin, <email>`. Other messages say what's missing: `no accounts yet: set …` (neither
   is set) or `first admin not created: …` (not an email, or the password is too short).
3. Sign in at `/login`. You're asked to choose a new password before anything else.
4. Remove `ADMIN_BOOTSTRAP_PASSWORD` from the environment. Once any account exists it is ignored (the log warns while
   it's still there), but it shouldn't be left lying around.

Two instances starting together create one admin: the unique email index lets only one insert win.

### Managing accounts

- **Admins** (`/admin/users`) create each user with a role and a temporary password (typed, or generated and shown
  once). The user must choose their own password at first sign-in. Admins can also:
  - make a user admin or trader;
  - reset a password (a new temporary one; the user is signed out everywhere);
  - sign a user out everywhere;
  - disable or enable an account (disabled users are signed out at once and can't sign in).

  An admin can't change their own role or disable themselves, and the last active admin can't be demoted or
  disabled. "Recent activity" lists the audit log. Traders get the 403 page there.
- **Every user's `/account`** shows their details, links to Change password, lists the browsers signed in to the
  account with "Sign out other browsers", and holds the theme (see "Themes").

### Lost admin password

If another admin can sign in, they reset it on `/admin/users`. If not, give the account back from the environment;
nothing else changes (holdings, watchlists, signals and other accounts stay):

1. Set `ADMIN_RESET_EMAIL` to the admin's email and `ADMIN_BOOTSTRAP_PASSWORD` to a temporary password (12+
   characters), then restart: `docker compose up -d app` (Compose re-reads `.env`) or restart the service.
2. The log says `[auth] reset <email>: …`. That account is now an active admin with that temporary password,
   signed out everywhere; the audit log records it.
3. Sign in, choose a new password, then **remove both settings** and restart. While `ADMIN_RESET_EMAIL` is set, every
   start resets the password again.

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

## Broker connections

Each user connects their own exchange accounts on **Account → Brokers** with an API key: Delta Exchange India,
Shark Exchange and CoinDCX. Their fills and orders are read in the background for the trading journal; the plan is
`docs/plans/brokers-journal.md`. So far: connections, key checks, the background sync and the admin view (the
journal comes next).

- **Turning it on**: set `BROKER_KEY_SECRET` to 32 random bytes in base64 (`openssl rand -base64 32`) in `.env` or
  the Docker environment, and restart. Without it the Brokers page says connections are off. Keep the value safe and
  stable: it decrypts every stored key, and if it is lost or changed each user must enter their keys again.
- **Keys are encrypted** with AES-256-GCM (`src/server/brokers/crypto.ts`), bound to their owner and exchange. Only
  the key's last 4 characters are ever shown, to the user or to admins; the secret is never shown again.
- **Connect & save** makes one read-only request to verify the key. For Shark it reads the INR futures wallet.
  On success the connection is saved and trade history is synced in the background. Connection attempts are
  audited. Exchange refusals report the reason the exchange returned.
- **Read-only by construction**: the clients in `src/server/brokers/` have no code to place orders or move funds,
  and a test fails if any exchange write endpoint appears there. Users are still told to create read-only keys.
- **Whitelisting**: Delta requires whitelisted (Indian) IPs on trading keys, and CoinDCX can bind a key to an IP. The
  Brokers page shows the server's outgoing IP, looked up once an hour from `api.ipify.org`; set `BROKER_EGRESS_IP` to
  show a fixed address and skip the lookup.
- **Broker proxies**: `BROKER_DELTA_PROXY_URL`, `BROKER_SHARK_PROXY_URL` and `BROKER_COINDCX_PROXY_URL` set the
  default HTTP(S) proxy for each exchange. The setup form shows the outgoing IP of that default route.
  Use **Proxy URL** when adding a connection, or **Change proxy** on an existing one, to override it.
  Custom URLs and their credentials are encrypted with the API key. Users can enter origins already configured
  by the server admin or listed in `BROKER_PROXY_ALLOWED_ORIGINS` (comma-separated HTTP(S) origins with ports).
  The same route is used to verify the key and sync. To apply a changed server proxy in Docker, recreate the
  app container with `docker compose up -d --no-deps app`.
- **Users** see and change only their own connections: replace the key, pause or resume, remove (which deletes the
  key at once). **Admins** see every connection's status on `/admin/brokers` and can turn one off, which the user
  can't undo; they never see keys.
- **Testnets and testing**: `BROKER_DELTA_URL`, `BROKER_SHARK_URL` and `BROKER_COINDCX_URL` point an exchange
  elsewhere (https, or http to localhost only), e.g. Delta's testnet `https://cdn-ind.testnet.deltaex.org` with a
  testnet key.

**The background sync** (`src/server/brokers/scheduler.ts`, started with the server):

- Every 30 seconds it syncs the connections that are due, two at a time. After a sync the next is due
  `BROKER_SYNC_INTERVAL` later (default `5m`). A new connection's first sync reads `BROKER_BACKFILL_DAYS` back
  (default 90). `BROKER_SYNC=off` turns it off; it is also off without `BROKER_KEY_SECRET`.
- Each sync reads new fills, then orders, a page at a time, saving each page and where to carry on. Fills are stored
  once each (by the exchange's id), so re-reading a window adds nothing. A sync makes at most 200 requests; a long
  first backfill carries on a minute later.
  - **Delta**: fills and order history with Delta's cursor; contracts are converted to coins with each product's
    contract value (`/v2/products`, cached for an hour).
  - **Shark**: trade and order history in week-long windows, oldest first, at most one request every 3 seconds.
  - **CoinDCX**: spot fills by trade id; futures fills pair by pair (pairs come from the user's positions and recent
    orders), in USDT and INR margin.
- A sync claims its connection by moving its next sync 15 minutes ahead, so two app instances never sync it at
  once, and one cut short by a restart is simply retried.
- **When it fails**: a refused key (or IP, or permission) marks the connection **needs attention**; it stops syncing
  until the key is replaced, and the bell shows it. A rate limit waits as long as the exchange asks (at least a
  minute). Anything else retries after 10 minutes, 30 minutes, then hourly.
- **Sync now** in a connection's ⋯ menu syncs it straight away (not while it is syncing, or in the 30 seconds after a
  sync). The Brokers page shows each connection's fills, its last sync and what it found, and refreshes itself while
  a sync is running. `/admin/brokers` shows whether the sync is running, its last pass, and the latest 20 runs.
- Every run is recorded (the latest 200 per connection are kept). Removing a connection deletes its fills, orders
  and runs.
- Some details aren't in the exchanges' docs (CoinDCX's futures fee currency, Shark's order quantities, how Delta
  reports P&L per fill) and are settled with real keys (plan, Phase 5). The raw record of every fill is kept for that.

The tables are `broker_connections` (migration `005_brokers`), and `broker_fills`, `broker_orders` and
`broker_sync_runs` (migration `006_broker_sync`).

### Verify broker sync locally

Run `node tests/brokers/fake-exchange.mjs`. Start the app against a throwaway database with a generated
`BROKER_KEY_SECRET` and `BROKER_DELTA_URL`, `BROKER_SHARK_URL` and `BROKER_COINDCX_URL` all set to
`http://127.0.0.1:4100`. Pass a different port to the script if needed and update the three URLs to match.
Set `BROKER_BACKFILL_DAYS=7` for a shorter Shark test.

In **Account → Brokers**, add each exchange using `FAKEKEY0001` and the test secret `fake-secret-0001`. Each should
sync three fills and one order, visible in **Admin → Brokers**. After the 30-second cooldown, **Sync now** should
add zero rows. Add another Delta connection using `FLIPKEY002` with the same test secret. It should pass
verification and then show **Needs attention** on the Brokers page and in the notification bell.

## Trading journal

Open **Dashboard → Trading journal** to review synced trades or add a closed trade manually. Broker fills are grouped
from opening to flat per market. A fill that reverses the position is split between the closing trade and the new
one. The first visit also builds trades from fills already stored by broker sync. Removing a broker archives its
journal trades and deletes the underlying fills and orders.

The equity curve and calendar use realised net P&L in the selected currency. Choose USD + USDT to display those two
together. Other currencies remain separate. Trades with an unknown entry or fees that cannot be expressed in the
P&L currency stay visible but do not count toward stats. The calendar and date filters use IST, and CSV timestamps
are in UTC.

Open a trade to edit its notes, setup, tags, rating, mistakes checklist, and planned stop and target. The trade
shows planned reward/risk and realised net P&L in R when the corresponding prices and P&L are available.

Each trade accepts six PNG, JPEG or WebP screenshots, up to 5 MB per file. Screenshots are private to the
trade owner. Docker Compose stores them in the `journal_uploads` named volume. Back up that volume alongside
Postgres. For a standalone server, set `UPLOADS_DIR` to a persistent writable directory. It defaults to
`./data/uploads`.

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

## Security headers

Every response carries `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`X-Frame-Options: SAMEORIGIN`, a `Permissions-Policy` that turns off camera, microphone, geolocation, payment and USB,
`Cross-Origin-Opener-Policy: same-origin` and HSTS (`max-age` one year; browsers honour it only over HTTPS). There is
no `X-Powered-By`. The list is `src/lib/security/headers.ts`, applied in `next.config.ts`.

The signed-in pages and `/login` also get a **Content Security Policy** from `src/proxy.ts`, with a fresh nonce per
request (they render per request anyway, which nonces need; the public pages are static and get none):

- Scripts run only with the nonce (Next.js puts it on its own scripts), by hash (the root layout's two inline
  scripts, kept in `src/lib/inlineScripts.ts` so the hashes follow them), or when loaded by those
  (`'strict-dynamic'`: gtag.js and the GoCharting SDK). No `eval`, no inline event handlers.
- Connections go to this site, Binance's market-data streams (ticker tape, chart) and Google Analytics. Styles may be
  inline (React's style attributes; they can't run code). Fonts from Google Fonts.
- `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
- `/go/chart` adds what the GoCharting SDK needs: its script's origin (from `GOCHARTING_SDK_URL`), `www.gocharting.com`
  (logos), Bootstrap's CDN (an icon font) and `'unsafe-eval'`, which the SDK can't run without. Checked in Chrome
  with no CSP reports on any signed-in page.
- `next dev` also allows `eval` and the hot-reload websocket.

Adding a third-party script or an embed to a signed-in page means adding its origin there; Chrome's console names
what the policy blocked.

## Themes

The signed-in app has a light and a dark mode, or follows the device ("System", the default), and five skins:
Indigo, Teal, Ocean, Sunset and Graphite. Pick them from the top bar's theme button or on `/account`. The choice is
kept in the `nm_theme` cookie for that browser, so pages render in it from the first paint, and the chart
(`/go/chart`) follows the mode too.

- The shell puts `data-nm-mode` and `data-nm-skin` on its root. `src/components/ui/tokens.css` defines each colour as a
  `light-dark()` pair, picked by the shell's `color-scheme`, so "System" needs no script. A skin changes the accent
  (links, focus, info notices) and the ink of selected tabs and primary buttons; Graphite also drops the blue tint
  from the greys. Gains and losses stay green and red in every skin.
- Browsers without `light-dark()` (before Safari 17.5 and Chrome 123) show the light Indigo theme.
- `tests/theme/tokens.test.ts` checks every mode and skin for contrast (4.5:1 for text, 3:1 for marks), and that each
  colour has a dark value. Components use only the tokens; a new colour goes in `tokens.css` as a pair.
- The public pages, `/login` and the password change page keep their own light design.

## Signal recording (Postgres)

With `DATABASE_URL` set, the trade signals in the chart's study responses are kept in Postgres for all five
instruments. The responses contain recent Smart Money Concepts, ICT, chart pattern and price action signals.

- A recorder in the server process (`src/server/signals/recorder.ts`, started by `src/instrumentation.ts`) computes
  each instrument on each of `SIGNAL_RECORD_TIMEFRAMES`. A bar is eligible 20 seconds after close and the recorder
  retries incomplete studies on the next pass. Binance charts wait for the expected closed candle. The `smc`,
  `patterns` and `priceaction` routes also record what they serve, so other timeframes a viewer opens (1m, 30m)
  are kept too. Studies generate signals from confirmed candles. The live chart continues to display the forming candle.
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

### Durable recorder pilot

Set `SIGNAL_RECORDER_DURABLE=on` and use the same `SIGNAL_RECORD_TIMEFRAMES` on every app instance when enabling
the pilot. At least one instance must run the recorder. Web-only instances can set `SIGNAL_RECORDER=off`.
The pilot applies to the scheduled
BTCUSDT and ETHUSDT charts on 15m and 1h. On first activation it starts with the most recent eligible candle.
After a restart it processes missed candles in order, up to eight per study per pass. A study waits at its
checkpoint when the venue is missing the candle or its required history. Admin → Recorder shows the stored
next candle per study.

Pilot detections are saved before chart display limits and tagged `closed-candle-v1`. Entry, stop, and target
levels are frozen at first write. Settlement starts with the next candle, uses the opening price on a gap
through a level, treats both levels touched inside one candle as a stop, and expires after 100 candles. Outcome
events store the candle opening time and exit price. These are modeled outcomes. The chart's historical
pattern overlay still uses its existing intrabar rules. Older records keep their original provenance and
existing keys. This pilot catches up from its own checkpoint and leaves reconciliation of older records for
the next phase.

Some queries:

```sql
-- the latest signals on a chart
SELECT signal_time, source, setup_label, direction, entry_price, stop_loss, tp1, status
FROM gochart_signals WHERE canonical_id = 'BINANCE:BTCUSDT' AND timeframe = '15m'
ORDER BY signal_time DESC LIMIT 20;

-- how each durable pilot setup has done
SELECT source, setup_label, count(*) FILTER (WHERE status = 'TARGET_HIT') AS won,
       count(*) FILTER (WHERE status = 'STOPPED') AS lost, count(*) FILTER (WHERE closed_at IS NULL) AS open
FROM gochart_signals WHERE recorder_version = 'closed-candle-v1' GROUP BY 1, 2 ORDER BY won + lost DESC;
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

`docker compose ps` shows both services healthy once the site answers. The site runs under `init` (stop signals reach
Node), and each service keeps its last 3 × 10 MB of logs.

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
