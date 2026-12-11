# Crypto dashboard with admin / trader sign-in

Status: plan, 2026-12-11. Nothing built yet. Holdings are entered by hand (decided 2026-12-11); the decisions still
open are in section 10.

## 1. What we are building

- **Sign-in with two roles, `admin` and `trader`.**
  - There is no sign-up page. An admin creates every account and picks its role.
  - The first admin comes from two environment settings on first start (section 3.6).
- **A dashboard for signed-in users, crypto only**, laid out like the reference design:
  - a sidebar, and a ticker tape across the top;
  - a header with the user's name, notifications, search and a main button;
  - a performance card with a large area chart of the user's portfolio;
  - a watchlist table with small trend lines;
  - an allocation card.
- **Holdings entered by hand.** Each user records their crypto buys and sells. That gives a balance, a portfolio
  performance curve, an allocation and a transaction history (section 5).
- **The chart needs sign-in.**
  - This covers `/go/chart` and every `/api/gochart/*` route it calls.
  - The marketing pages stay public.
- **Reusable components.**
  - The dashboard is built from small UI pieces (cards, stats, tables, charts, navigation) that later pages reuse.
  - Data-aware widgets are built from those pieces.

Out of scope here: sign-up, password reset by email (no email service; an admin resets passwords), OAuth or SSO, 2FA
(a later phase, section 9), placing orders or connecting exchange accounts, and the AI Assistant (left out of the
chart earlier).

## 2. What we start from

- **Next.js 16.5.1 (App Router):** standalone output, Docker Compose with Postgres 18, and `pg` with numbered migrations
  (`src/server/db/migrate.ts`). Server Actions and `forbidden()` / `unauthorized()` are available;
  `experimental.authInterrupts` is already on, and `src/app/forbidden.tsx` exists.
- **Market data:** Binance REST klines (`src/server/market/binance.ts`, `history.ts`) and the browser's Binance
  WebSocket client (`src/gochart/live/binance.ts`), which already handles connection limits and reconnects.
- **Crypto instruments:** BTC, ETH and SOL (`src/lib/gochart/instruments.ts`). Gold and silver stay on the chart but
  not on the dashboard.
- **Recorded signals:** every trade signal is kept in `gochart_signals` and `gochart_signal_events`. These give the
  dashboard real content (signals, setup performance) without a trading engine.
- **Today's sign-in link:** the marketing nav's "Sign in" (`LOGIN_URL` in `src/lib/nav.ts`) points at the old
  edge admin. It will point at `/login`.
- **Styles:** the marketing pages use inline styles converted from the prototype. The dashboard gets its own design
  tokens and CSS Modules (`learn.module.css` is the existing precedent), not inline styles.

## 3. Sign-in and roles

Built the way Next 16's authentication guide recommends (`node_modules/next/dist/docs/app/guides/authentication.md`):

- database sessions;
- a Data Access Layer (DAL) that every page, Server Action and Route Handler goes through;
- Proxy only for optimistic redirects.

No auth library: the needs are small (email and password, two roles), and we keep full control of the tables.

### 3.1 Tables (migration `002_auth`)

| Table        | Columns                                                                                                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`      | id, email (unique, lower-case), name, role (`admin` / `trader`, CHECK), password_hash, must_change_password, disabled_at, created_by, created_at, last_login_at, signals_seen_at |
| `sessions`   | id, token_hash (sha256 of the cookie token, unique), user_id (FK, cascade), created_at, expires_at, last_seen_at, ip, user_agent                                                 |
| `audit_log`  | id, at, actor_id, action (`login`, `login_failed`, `user_created`, `role_changed`, `user_disabled`, `password_reset`, `sessions_revoked` …), target_id, detail jsonb             |
| `watchlists` | user_id, symbol, position (a per-user watchlist; section 4)                                                                                                                      |

Login attempts are counted in `audit_log` (`login_failed` by email and by IP), so no separate table is needed.

### 3.2 Passwords

- **Hashing:** `scrypt` from `node:crypto`, so no native dependency, with a 16-byte salt and a 64-byte key. The
  stored string records its parameters (`scrypt$N$r$p$salt$hash`) so they can be raised later.
- **Checking:** with `timingSafeEqual`.
- **Rules:** at least 12 characters, and not the same as the email.
- **New accounts:** an admin sets a temporary password, and `must_change_password` sends the user to "Change your
  password" before anything else.

### 3.3 Sessions

- **Cookie:** 32 random bytes in `__Host-nm_session` (HttpOnly, Secure, SameSite=Lax, Path=/). The database keeps
  only the token's sha256, so a leaked database dump can't be replayed.
  - In development over http the name is `nm_session`, because a `__Host-` cookie needs Secure.
- **Lifetime:** 7 days at most, and 24 hours idle. `last_seen_at` and the expiry are refreshed at most once an hour.
- **Each request:** the session is looked up and joined with `users`. A role change, a disabled account or a revoked
  session therefore takes effect on the next request; nothing about the user is stored in the cookie.
- **Sign out:** deletes the session row and the cookie. An admin can revoke all of a user's sessions, and disabling a
  user revokes them too.

### 3.4 Where access is checked

| Layer                             | What it does                                                                                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/proxy.ts`                    | Optimistic only: no session cookie on a protected path redirects pages to `/login?next=…` and answers API calls with 401 JSON. It never touches the database.                                        |
| `src/server/auth/dal.ts`          | `getSession()` and `requireUser()` (wrapped in React `cache`): no user redirects to `/login`. `requireRole('admin')`: a trader gets `forbidden()`. `requireApiUser()` returns a 401 or 403 Response. |
| Pages and Server Components       | Call `requireUser()` or `requireRole()` themselves, not only in layouts: layouts don't re-render on client navigation (the guide's warning).                                                         |
| Server Actions                    | Every action starts with `requireUser()` / `requireRole('admin')`. Next checks the Origin header on actions, which covers CSRF.                                                                      |
| Route Handlers (`/api/gochart/*`) | Every handler starts with `requireApiUser()`. A test lists all route files and fails if one doesn't, so a new route can't be left open by mistake.                                                   |

Protected paths: `/dashboard/**`, `/admin/**`, `/account/**`, `/go/chart/**` and `/api/gochart/**`. Public: the
marketing pages, `/learn/**`, `/login`, and static assets.

- **The live metals stream** (`/api/gochart/live/<id>`, Server-Sent Events) checks the session when it opens. If the
  session is revoked later, the stream ends within a few minutes, because it re-checks on its keep-alive timer.
- **The signal recorder** runs inside the server and isn't affected.

### 3.5 Sign-in page

- `/login`: the brand, email, password and a "Sign in" button. There is no "create account" link. Underneath: "Accounts
  are created by an administrator."
- **Submission:** a Server Action, using `useActionState` for pending and error states.
- **Failures:**
  - Errors are generic ("Email or password is incorrect"), so the page doesn't reveal which emails exist.
  - Unknown emails still run a scrypt check against a dummy hash, so response time gives nothing away either.
  - 5 failures per email in 15 minutes, or 20 per IP, block further tries for 15 minutes with a clear message.
- **After sign-in:** `?next=` returns the user to where they were, but only to a path on this site, so the parameter
  can't be used to redirect elsewhere. Without `next`, users go to `/dashboard`.
- **Signed in already:** a signed-in user visiting `/login` is redirected to the dashboard.
- **Search engines:** `noindex`, and the page is left out of the sitemap.

### 3.6 The first admin

There's no sign-up, so the first account comes from the environment.

- **When:** on start, if `users` is empty and both `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` are set,
  `src/instrumentation.ts` creates that admin with `must_change_password`.
- **Log line:** "remove ADMIN_BOOTSTRAP_PASSWORD from the environment".
- **After that:** the settings are ignored once any user exists, so they can't be used later to create an account.
- **Compose:** both go in `.env`. The README gets a "First admin" step.

### 3.7 Managing users (admin only)

`/admin/users`:

- **The list:** name, email, role, status, last sign-in and created date.
- **Create user:** name, email, role, and a temporary password with a "Generate" button. The admin passes it on; the
  user must change it at first sign-in.
- **Per user:** change role, reset password (new temporary password, sessions revoked), disable or enable, and sign
  out everywhere.
- **Guards:** an admin can't demote or disable themselves, or the last active admin. This is enforced in the Server
  Action, not only hidden in the UI.
- **Audit:** a "Recent activity" list on the same page shows `audit_log`.

`/account` (every user): name, email, role, change password, and sign out everywhere.

| Can …                                         | admin | trader |
| --------------------------------------------- | :---: | :----: |
| Dashboard, Markets, Watchlist, Signals, Chart |  yes  |  yes   |
| Their own holdings and transactions           |  yes  |  yes   |
| Anyone else's holdings                        |  no   |   no   |
| Their own account and password                |  yes  |  yes   |
| Manage users, see the audit log               |  yes  |   no   |
| Recorder status (rows, last pass, errors)     |  yes  |   no   |

## 4. The dashboard, mapped to crypto

How each part of the reference design maps here (crypto only: BTC, ETH, SOL to start; decision 2 adds more coins):

| Reference                                                               | Here                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sidebar brand, collapse                                                 | Niveshmarg Edge mark; collapses to icons (state kept in a cookie so the server renders it right).                                                                                                                                                                                                                                                            |
| Balance card                                                            | The holdings' value now and the unrealized gain or loss. The "+" button opens "Add transaction".                                                                                                                                                                                                                                                             |
| MAIN: Dashboard, Portfolio, Watchlist, Performance, Transaction History | The same five: Portfolio (positions), Watchlist, Performance (the portfolio's returns) and Transactions (the user's buys and sells).                                                                                                                                                                                                                         |
| EXPLORE: Discover, Markets, Goals, Trade                                | Markets (every listed coin with price, change, volume and range), Signals (recorded signals and how each setup has done), and Chart (opens `/go/chart`). An ADMIN group (Users, Recorder) shows for admins only.                                                                                                                                             |
| "Get Investing Rewards" card                                            | "Signals today": the count of new signals and the best setup this week, linking to Signals.                                                                                                                                                                                                                                                                  |
| User card                                                               | Name, email and role; a menu with Account and Sign out.                                                                                                                                                                                                                                                                                                      |
| Ticker tape                                                             | Each coin's price, 24h change and a small 24h line, live from Binance's miniTicker stream.                                                                                                                                                                                                                                                                   |
| Welcome back + name                                                     | From the session (rendered in a Suspense boundary so the page streams first).                                                                                                                                                                                                                                                                                |
| Bell                                                                    | New signals since the user last opened the list (`users.signals_seen_at`), with a count badge.                                                                                                                                                                                                                                                               |
| Search with Cmd+K                                                       | A command palette over coins (opens the chart or the coin), pages, and admin pages for admins.                                                                                                                                                                                                                                                               |
| "AI Assistant" button                                                   | "Open chart" (the AI Assistant was left out earlier).                                                                                                                                                                                                                                                                                                        |
| Portfolio Performance card                                              | The portfolio's value, "up 1.2% today", today's gain or loss, and the day's low and high. An area chart of its value with ranges 1D, 1W, 1M, 3M, 1Y and ALL, a crosshair tooltip and the last-value tag. Bars beneath show the user's buys and sells (green, red) instead of volume. With no transactions: an empty state with "Add your first transaction". |
| Watchlist table                                                         | The user's watchlist (stored per user): coin icon, name and category, price, 24h change, market cap (decision 3), 24h volume and a 7-day trend line. Coins held are marked. Rows open the chart. Coins can be added and removed.                                                                                                                             |
| Portfolio Allocation                                                    | The holdings' value as a segmented bar and tiles (value and %), by coin or by category (Layer 1, smart-contract platform, payments, meme …), with a toggle. As the reference's sector tiles.                                                                                                                                                                 |

Every widget has the same states: loading skeleton, empty, error with retry, and live.

## 5. Holdings

Each user keeps a list of their own buys and sells. Everything about the portfolio (positions, balance, returns,
allocation, the performance curve) is computed from that list and Binance prices, so there is one source of truth
and nothing to keep in step.

### 5.1 Table `transactions` (migration `003_holdings`)

| Column                     | Notes                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `id`                       | bigserial                                                                          |
| `user_id`                  | FK to `users`, cascade on delete. Every query filters by the signed-in user's id.  |
| `symbol`                   | One of the dashboard's coins (`BTCUSDT` …), checked against the instrument list.   |
| `side`                     | `buy` or `sell`                                                                    |
| `quantity`                 | `numeric(38,18)`, more than 0                                                      |
| `price`                    | `numeric(38,18)`, USDT per coin, more than 0                                       |
| `fee`                      | `numeric(38,18)`, in USDT, 0 or more                                               |
| `executed_at`              | When the trade happened (the user's local time, stored as UTC). Not in the future. |
| `note`                     | Optional, up to 200 characters                                                     |
| `created_at`, `updated_at` |                                                                                    |

Indexed on `(user_id, executed_at)`. Amounts are `numeric` in Postgres so stored values are exact. The maths in
TypeScript uses numbers, which is accurate far beyond the cents shown.

### 5.2 The maths (`src/lib/portfolio/`, pure functions, fully unit-tested)

- **Positions:** for each coin, its trades in time order give:
  - the quantity held;
  - the average cost (weighted average of buys, fees included; decision 7);
  - the cost basis of what is held.
  - A sell lowers the quantity at the average cost and books a realized gain or loss: (sell price − average cost) ×
    quantity − fee.
  - Selling everything resets the average, so a later buy starts afresh.
- **No overselling:** a sell can't take the quantity below zero at its date. This is checked again whenever an
  earlier trade is edited or deleted, and the save is refused with the date it would break.
- **Balance:** the sum over coins of quantity × live price.
  - Unrealized gain: the balance minus the cost basis. Realized gain: the sum of booked sells.
  - Total return: realized plus unrealized, against everything ever paid in.
- **Today:** what the current holdings gained over the last 24 hours, Σ quantity × (price now − price 24h ago),
  shown as "up 1.2% today". The day's low and high are those of the value curve over the last 24 hours.
- **Performance curve:** for the chosen range, the value at each bar is Σ quantity held then × that bar's close.
  - Bars: 5m for 1D, 1h for 1W, 4h for 1M, 1d for longer ranges; ALL starts at the first trade.
  - Quantities step at each trade's time. A dashed line shows the money invested, so gains read as the gap.
  - Computed on the server from cached Binance klines, so the browser gets one small series.
- **Allocation:** each coin's share of the balance. By category uses a fixed coin-to-category map next to the
  instrument list.

### 5.3 Entering trades

- **"Add transaction"** (a dialog reachable from the Balance card, Portfolio, Transactions and Cmd+K):
  - coin, buy or sell, quantity, price, fee, date and time, note;
  - the price is pre-filled with the live price, or with that minute's close for a past date (one Binance kline
    call), and can be changed;
  - for a sell, it shows how much is held at that date.
- **Saving:** a Server Action that checks the session, validates every field on the server, rejects oversells,
  and writes inside a transaction.
- **Transactions page:** filters by coin, side and dates, edit and delete (with confirmation), totals, and CSV export.
- **CSV import** of an exchange's trade history (Binance first) is a later addition. It is worth doing once someone
  has many trades to enter.

### 5.4 Privacy

- Holdings belong to their user only. The DAL takes the user id from the session, never from the request, so one
  user can't read or change another's trades by changing an id.
- Admins don't see other users' holdings. Deleting a user deletes their trades; disabling keeps them.

## 6. Components

Two layers: plain UI pieces that know nothing about data, and widgets that fetch data and are built from those
pieces. Styles are CSS Modules over one token file, so the dashboard looks the same everywhere and can get a dark
theme later by swapping the token values.

```
src/components/ui/                 # no data, no app logic; reused everywhere
  tokens.css                       # colours, radius, shadows, spacing, type scale (CSS variables)
  Card.tsx  CardHeader.tsx         # white panel, title, actions slot
  Button.tsx  IconButton.tsx       # primary (green), secondary, ghost, danger; sizes
  Badge.tsx  ChangePill.tsx        # role badge; ▲ +1.18% / ▼ -0.84% coloured by sign
  Stat.tsx  StatTile.tsx           # label + value (+ change); the "Today's Gain", "Day Low" tiles
  SegmentedControl.tsx             # 1D 1W 1M … range tabs
  DataTable.tsx                    # columns config, sorting, row click, empty / loading rows
  Sparkline.tsx                    # SVG trend line, coloured by direction
  AreaChart.tsx                    # SVG area + line, crosshair, tooltip, price tag, volume bars
  AllocationBar.tsx  AllocationTile.tsx
  Avatar.tsx  CoinIcon.tsx
  Field.tsx  Input.tsx  Select.tsx  PasswordInput.tsx
  Dialog.tsx  Menu.tsx  CommandPalette.tsx  Toast.tsx
  Skeleton.tsx  EmptyState.tsx  ErrorState.tsx
src/components/shell/              # the app frame
  AppShell.tsx  Sidebar.tsx  SidebarNav.tsx  NavItem.tsx  UserCard.tsx
  TopBar.tsx  TickerTape.tsx  NotificationBell.tsx
src/components/dashboard/          # widgets: data-aware compositions of ui/
  BalanceCard.tsx  PerformanceCard.tsx  WatchlistCard.tsx
  AllocationCard.tsx  SignalsTodayCard.tsx  RecentSignalsCard.tsx
src/components/portfolio/
  HoldingsTable.tsx  TransactionsTable.tsx  TransactionDialog.tsx  ReturnsSummary.tsx
src/components/admin/
  UsersTable.tsx  CreateUserDialog.tsx  UserActionsMenu.tsx  AuditList.tsx
```

Rules:

- **No data in `ui/`.** Pieces take plain props (numbers, strings, arrays), so the same `AreaChart` draws the
  portfolio, a coin or a signal curve.
- **Server first.**
  - Pages are Server Components that call the DAL and load the first data (klines, 24h tickers, signals from
    Postgres).
  - Only interactive or live parts are Client Components: the ticker tape, the chart crosshair, range tabs, the
    command palette and dialogs.
  - The balance and positions update live: the server sends quantities and costs, and the browser multiplies them by
    live prices.
  - Live prices come from one shared Binance WebSocket per tab (reusing `BinanceStreams`) through a small
    `useLivePrices(symbols)` hook.
- **Our own SVG charts.** `AreaChart` and `Sparkline` are written here (about 300 lines): no chart library, matching
  tokens, small bundle. If interaction needs grow (zoom, many series), TradingView's Lightweight Charts is the
  fallback (Apache-2.0, with its attribution link).
- **Look:**
  - light grey page and white cards with a 12 px radius and soft shadow;
  - green for gains and the primary action, red for losses, dark navy for selected tabs;
  - tabular numbers for prices.
  - The font is the site's Schibsted Grotesk, unless decision 5 picks Inter as in the reference.
- **Responsive:** the sidebar collapses to icons under 1280 px and becomes a drawer under 768 px. Cards stack in one
  column on phones.
- **Accessibility:** keyboard-reachable navigation and palette, visible focus, `aria-sort` on tables, a text
  alternative for charts (the last value and the range change), and AA contrast for green and red text.
- **A component gallery** at `/admin/ui` (admin only) shows every `ui/` piece in each state. It doubles as a visual
  check after changes.

## 7. Routes and data

| Route                     | Who       | What                                                                                              |
| ------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| `/login`                  | public    | Sign-in (Server Action)                                                                           |
| `/dashboard`              | signed in | The dashboard (section 4)                                                                         |
| `/dashboard/portfolio`    | signed in | Positions: quantity, average cost, price, value, unrealized and realized gain, share              |
| `/dashboard/transactions` | signed in | The user's buys and sells: add, edit, delete, filter, CSV export                                  |
| `/dashboard/performance`  | signed in | The portfolio's returns: by range, by coin, realized gains by month                               |
| `/dashboard/watchlist`    | signed in | Full watchlist, add and remove coins                                                              |
| `/dashboard/markets`      | signed in | Every listed coin                                                                                 |
| `/dashboard/signals`      | signed in | Recorded signals with filters (coin, timeframe, source, status, dates), and each setup's outcomes |
| `/account`                | signed in | Own profile, change password, sign out everywhere                                                 |
| `/admin/users`            | admin     | Users and the audit log                                                                           |
| `/admin/recorder`         | admin     | Signal recorder status                                                                            |
| `/go/chart/**`            | signed in | The chart (unchanged, now gated)                                                                  |
| `/api/gochart/**`         | signed in | The chart's data (now gated)                                                                      |
| `/api/dashboard/*`        | signed in | What the client widgets refresh: tickers, the portfolio curve for a range, signals                |

Market data comes from existing server code: Binance klines for the chart ranges (cached per range: 1D uses 5m bars,
1W uses 1h bars, longer ranges use 1d bars) and one call for all 24h tickers, cached about 15 seconds. Market cap
depends on decision 3.

## 8. Testing

- **Unit:**
  - password hash and verify, and that the stored parameters are honoured;
  - session create, expire and refresh;
  - the redirect check on `next` (`//evil.com`, `https:…` and `/\evil` are refused);
  - the attempt limiter;
  - role guards, including the last-admin and self-demote guards;
  - the bootstrap admin only when there are no users;
  - the portfolio maths: average cost over several buys with fees, partial sells and realized gains, selling
    everything then buying again, oversells refused (including by editing an earlier trade), the 24h change, and the
    value curve stepping at trade times.
- **Route coverage:** every file under `src/app/api/gochart/` calls `requireApiUser()`. Without a session each returns
  401, and `/go/chart` redirects to `/login`.
- **Postgres (`TEST_DATABASE_URL`):** create a user, sign in, revoke sessions and disable the user against a real
  database, as the signal store tests do. One user can't read, edit or delete another's transactions, even by
  sending their ids.
- **Components:** the gallery page, plus render tests for the `ui/` pieces with props at their extremes (empty data,
  one point, negative change).
- **Browser:**
  - an admin signs in, creates a trader and signs out;
  - the trader signs in, changes the temporary password, adds a few trades and sees the balance, curve and
    allocation follow; sees the chart; and gets 403 on `/admin/users`;
  - revoking the trader's sessions signs them out on the next request;
  - the layout is checked at 1440, 1024 and 390 px.

## 9. Phases

1. **Sign-in foundation:**
   - migration `002_auth`, hashing, sessions, the DAL and `proxy.ts`;
   - `/login`, sign out and the bootstrap admin;
   - gating of `/go/chart` and `/api/gochart/**`, and "Sign in" pointing at `/login`.
   - With tests. After this, the chart needs an account.
2. **User management:** `/admin/users` (create, role, reset, disable, revoke), the audit log, `/account` and the forced
   password change.
3. **Design system and shell:** tokens, the `ui/` pieces, the gallery page, `AppShell` with the sidebar, top bar and
   ticker tape, and the responsive behaviour.
4. **Holdings:** migration `003_holdings`, the portfolio maths with its tests, the transaction dialog and Server
   Actions, and the Transactions and Portfolio pages.
5. **Dashboard:** the balance card, portfolio performance card, watchlist, allocation, "Signals today", the
   notification bell, and the command palette.
6. **Second-level pages:** Performance, Watchlist, Markets, Signals and admin Recorder.
7. **Hardening and docs:**
   - security headers (CSP for the dashboard; GoCharting needs its own allowances on `/go/chart`);
   - the README's "First admin" and user management sections, and a check of the production Compose setup.
   - Optional later: TOTP two-factor sign-in for admins, and CSV import of exchange trade history.

Each phase ends with tests, types, lint, the build and a browser check, then waits for your go-ahead to commit, as
before.

## 10. Decisions

1. **What "portfolio" means. Decided:** holdings entered by hand (section 5).

2. **Which coins.**
   - Keep BTC, ETH and SOL, or add more Binance USDT pairs (BNB, XRP, ADA, DOGE, AVAX, LINK, DOT …)?
   - Added to `INSTRUMENTS`, they also get the chart, studies and signal recording. The recorder's work grows with
     the count; ten coins is fine.
   - Recommended: the top 10 by volume.
3. **Market cap.** Binance has no market cap.
   - Either use CoinGecko's free Demo API (key in the environment, cached 10 minutes, its attribution shown), or
     drop the column for 24h high and low.
   - Recommended: CoinGecko if the column matters to you, otherwise drop it.
4. **Coin icons.** `cryptocurrency-icons` (CC0 SVGs copied into `public/`) or plain letter avatars.
   Recommended: the CC0 set.
5. **Font.** Keep the site's Schibsted Grotesk (consistent with the marketing pages) or use Inter as in the reference.
   Recommended: keep Schibsted Grotesk.
6. **Session length.** Proposed: 7 days at most, 24 hours idle.
7. **Cost method.** Average cost (what most portfolio trackers show, and simplest to follow) or first in, first out
   (FIFO, which matches some tax reports). Recommended: average cost; FIFO can be added as a setting later, as both
   come from the same trade list.
8. **Currency.** Show values in US dollars (prices are USDT on Binance), or also in rupees (needs a USD/INR rate
   from another source). Recommended: US dollars only to start.
