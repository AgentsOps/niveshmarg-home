# Broker connections, order sync and a trading journal

Status: broker connections, background sync, journal core, editable annotations and screenshots are implemented.
Live exchange checks are pending. Decided with the user on 2026-12-12:

- each user connects their **own** broker accounts with their own API keys;
- synced trades feed the **journal only**, never the hand-entered Portfolio;
- the journal has notes, tags and setup, stats and a P&L calendar, manual trades, and screenshots;
- the user will add real (read-only) keys after the build, to check the sync against live accounts.

## 1. What we are building

- **Broker connections** for three exchanges:
  - **Delta Exchange India**: futures and options;
  - **Shark Exchange**: perpetual futures in INR and USDT;
  - **CoinDCX**: spot, plus futures margined in INR or USDT.

  A user adds a connection on a new **Brokers** page under their account: exchange, label, API key and secret. The
  app checks the key with one read call before saving it.
- **A background sync.** Every few minutes it fetches each connection's new fills and orders and stores them.
  - A first sync backfills the last 90 days.
  - Each connection has a "Sync now" button.
  - Admins see every connection's health, but never the keys.
- **A trading journal**:
  - trades are built automatically from synced fills, from flat to flat;
  - trades can also be added by hand, for exchanges that aren't connected;
  - each trade can carry notes, a setup, tags, a 1–5 rating, a mistakes checklist, a planned stop and target (for
    R-multiples) and chart screenshots;
  - a stats page: net P&L, win rate, profit factor, expectancy, average win and loss, best and worst trades, an
    equity curve and a P&L calendar.

Out of scope: placing, editing or cancelling orders (the adapters only read), withdrawals, other exchanges, funding
payments in P&L (phase 5, section 9), currency conversion between INR and USD/USDT (section 6.4), and syncing into
the Portfolio.

## 2. Read-only by construction

We only ever need history, so the code has no way to trade:

- Each adapter implements only `verify`, `fetchFills` and `fetchOrders`, over GET or list endpoints.
- No order, withdrawal or transfer path appears anywhere in the code. A test scans the adapters for the exchanges'
  write paths (`/v2/orders` POST, `place-order`, `/orders/create`, and so on) and fails if any appear.
- The Brokers page tells users to create **read-only** keys with withdrawals off, and shows how for each exchange.
  - Delta documents a "Read Data" permission, so it supports read-only keys.
  - CoinDCX and Shark don't document key scopes. The page asks users to turn off trading and withdrawal where the
    exchange's key screen allows it.
- **IP whitelisting:** Delta requires an Indian IP for trading keys, and the docs are unclear for read-only ones.
  CoinDCX can bind a key to an IP. The Brokers page shows the server's outgoing IP so users can whitelist it. The
  page fetches it once from a fixed IP-echo service, which `BROKER_EGRESS_IP` can override.

## 3. Keeping keys safe

- **Encryption:** keys and secrets are encrypted with AES-256-GCM under `BROKER_KEY_SECRET`, a 32-byte key in base64
  set in `.env` or the Docker environment. Each record gets a fresh 12-byte IV and stores its auth tag.
  - Without that setting, the Brokers page says broker connections aren't configured, and the sync doesn't start.
  - The README explains how to generate the key, and warns that losing it means re-entering every key.
- **The key never comes back out:**
  - After saving, the page shows only the exchange, the label and the key's last 4 characters.
  - Editing a connection means entering a new key.
  - Admins see status, never keys.
- **No secrets in logs or errors.** Exchange errors are reduced to a code and a short message before they're stored
  or shown, and request headers are never logged.
- **Fixed hosts only:** outbound requests go to the three exchanges' known base URLs, with a 15-second timeout and no
  redirects followed.
- **Removing a connection** deletes the encrypted key at once. The user chooses whether to keep or delete its synced
  fills and the trades built from them (default: keep).
- **Audit log** entries: `broker_connected`, `broker_removed`, `broker_disabled` (by an admin) and `broker_key_replaced`.
- **Connect & save:** adding or replacing a key makes one read-only authentication request. History sync runs in
  the background. The separate "Sync now" action has its own cooldown.

## 4. The exchanges

Each adapter turns its exchange's records into one normalised fill:

| field | meaning |
|---|---|
| `external_id` | the exchange's fill or trade id; unique per connection |
| `order_id` | the exchange's order id |
| `symbol` | exchange symbol as given (`BTCUSD`, `BTCINR`, `B-BTC_USDT`, `BTCINR`…) |
| `base`, `quote`, `settle` | assets, e.g. BTC / USD / USD, or BTC / INR / INR |
| `market` | `spot`, `perpetual`, `future`, `option` |
| `side` | `buy` / `sell` |
| `quantity` | in base units (coins), always positive |
| `price` | quote per base |
| `fee`, `fee_asset` | fee paid (negative for a rebate) |
| `realized_pnl` | as the exchange reports it, when it does |
| `liquidity` | `maker` / `taker` / null |
| `kind` | `trade`, `liquidation`, `adl`, `settlement` |
| `executed_at` | time of the fill |
| `raw` | the exchange's record, for checking |

### 4.1 Delta Exchange India

- **Base URL:** `https://api.india.delta.exchange`. Keys from the global site don't work there.
- **Signing:** headers `api-key`, `signature`, `timestamp` and a `User-Agent`. Delta's CDN blocks requests without
  a `User-Agent`.
  - The signature is the hex HMAC-SHA256 of `METHOD + timestamp + path + ?query + body`.
  - The timestamp is Unix seconds, and a signature is only valid for 5 seconds, so the server clock must be right.
- **Verify:** `GET /v2/wallet/balances`, or the cheapest authenticated read that works with a read-only key. Which
  one is confirmed with the user's key.
- **Fills:** `GET /v2/fills?start_time=…&page_size=…&after=…`. Times are in microseconds; pages are followed with the
  `meta.after` cursor.
  - Quantity is `size × product.contract_value` (contracts to coins).
  - `fill_type` maps to `kind`.
  - `commission` is the fee; it's negative for maker rebates.
  - `meta_data.new_position.realized_pnl` gives realised P&L.
- **Orders:** `GET /v2/orders/history`, with the same paging. It provides stop and bracket prices for the journal.
- **Products:** `GET /v2/products`, public, cached for an hour. Provides `contract_value`, the assets and the contract
  type.
- **Rate limit:** fills and order history cost 10 units each, out of 20,000 per 5 minutes; well within budget.
- **To confirm with a live key:**
  - the `created_at` format;
  - the largest `page_size`;
  - whether read-only keys need a whitelisted IP;
  - whether the settling asset is INR or USD.

### 4.2 Shark Exchange

- **Base URL:** `https://api.sharkexchange.in`.
- **Signing:** headers `api-key` and `signature`, the hex HMAC-SHA256 of the exact query string sent, which must
  include `timestamp` in milliseconds.
- **Verify:** `GET /v1/wallet/futures-wallet/details?marginAsset=INR`, matching the `niveshmarg-edge` connection check.
- **Fills:** `GET /v1/user-data/trade-history?startTimestamp=…&endTimestamp=…&sortOrder=asc&pageSize=…`.
  - There's no cursor, so we walk forward in time windows. Each next window starts at the last fill's time, and
    duplicates are dropped by `external_id`.
  - Each fill carries `realizedProfit`, `fee`, `role`, and the base, quote and margin assets.
- **Orders:** `GET /v1/order/order-history`, with the same paging.
- **Closed positions:** `GET /v1/positions/CLOSED`, used to cross-check the journal's P&L.
- **Rate limit:** 60 requests a minute. The sync uses at most 20 a minute for each connection.
- **To confirm with a live key:**
  - whether the trade `id` is unique per fill (the docs call it the order id);
  - the quantity unit (it looks like coins);
  - the largest `pageSize`;
  - what key permissions exist.

### 4.3 CoinDCX

- **Base URL:** `https://api.coindcx.com`.
- **Signing:** every authenticated call is a POST with a JSON body that includes `timestamp` in milliseconds.
  - The headers are `X-AUTH-APIKEY` and `X-AUTH-SIGNATURE`, the hex HMAC-SHA256 of that exact compact JSON string.
  - We send the very string we sign.
- **Verify:** `POST /exchange/v1/users/balances`.
- **Spot fills:** `POST /exchange/v1/orders/trade_history` with `sort: "asc"`, `from_id` and `limit: 500`.
  - Market details (`GET /exchange/v1/markets_details`, public) map each symbol to its base and quote.
- **Futures fills:** `POST /exchange/v1/derivatives/futures/trades`, one call per pair and per margin currency (INR
  and USDT).
  - It takes a date range and page/size.
  - Futures fills have no id, so `external_id` is a hash of `order_id`, `timestamp`, `price` and `quantity`.
- **Futures P&L:** `POST /exchange/v1/derivatives/futures/positions/transactions`. Its `amount` gives realised P&L
  per fill, and `fee_amount` the fee.
- **Futures orders:** `POST /exchange/v1/derivatives/futures/orders`.
- **To confirm with a live key:**
  - whether futures fees on INR-margined trades are in INR or USDT (the docs disagree);
  - how to list the pairs a user has traded (the futures endpoints need a pair). The plan is to read positions
    first, then fills for each pair found.
  - the history depth.

## 5. The background sync

- **Where it runs:** started from `src/instrumentation.ts` beside the signal recorder, on the Node runtime only.
- **When it runs:** the scheduler checks for due connections every 30 seconds. A successful sync schedules that
  connection's next run after `BROKER_SYNC_INTERVAL`, which defaults to 5 minutes.
  - The scheduler takes due connections oldest `last_sync_at` first, at most 2 at a time.
  - It claims each connection by moving its `next_sync_at` 15 minutes ahead in one UPDATE, so two app instances
    never sync the same connection at once, and a sync cut short by a restart is retried later. (Built this way
    rather than with an advisory lock, which would hold one of the pool's few connections for the whole sync.)
- **What a sync does:**
  - It fetches fills, then orders, from where the last sync stopped. The resume point (cursor, last id or time) is
    stored in `broker_connections.sync_state`, and the first sync starts 90 days back (`BROKER_BACKFILL_DAYS`).
  - New rows are upserted on `(connection_id, external_id)`, so a repeated window adds nothing.
  - Saved fills are used to rebuild journal trades. Existing Phase 2 fills are picked up after migration, including
    paused connections.
- **Failures:**
  - **Auth errors** (bad key, expired, IP not whitelisted): the connection becomes `needs_attention` with the
    reason, stops syncing until the key is replaced, and the bell shows it.
  - **Other errors:** retried with backoff of 10 minutes, 30 minutes, then 1 hour, at most.
  - **Rate limits (429):** the sync waits as long as the exchange asks.
- **Recording runs:** every sync writes a row to `broker_sync_runs` (start, end, fills and orders added, error),
  keeping the last 200 per connection.
  - The Brokers page shows the latest run.
  - `/admin/brokers` shows recent runs across everyone.
- **Sync now** queues the connection for an immediate pass.

## 6. The journal

### 6.1 Data

Migration `005_brokers` adds the connections table, and `006_broker_sync` adds the fills, orders and runs:

- **`broker_connections`**: id, user_id, broker, label, key_hint, secret_enc (bytea), status (active,
  needs_attention, paused, disabled_by_admin), sync_state (jsonb), last_sync_at, last_success_at, last_error,
  next_sync_at, created_at.
- **`broker_fills`**: the normalised fill (section 4), with connection_id and user_id; unique on
  (connection_id, external_id).
- **`broker_orders`**: id, connection_id, user_id, external_id, symbol, side, type, status, quantity, filled, avg_price,
  limit_price, stop_price, created_at_ex, updated_at_ex, raw; unique on (connection_id, external_id).
- **`broker_sync_runs`**: as in section 5.

Migration `007_journal` adds:

- **`journal_trades`**: id, user_id, source (broker or manual), connection_id, trade_key (stable, section 6.2),
  symbol, base, quote, settle, market, direction (long or short), status (open or closed), opened_at, closed_at,
  quantity (largest size held), entry_avg, exit_avg, fees, gross_pnl, net_pnl, pnl_currency, exchange_pnl (as the
  exchange reported, to cross-check), plus the journal fields:
  - notes;
  - setup;
  - rating (1–5);
  - mistakes (text[]);
  - planned_stop and planned_target, for R.
- **`journal_trade_fills`**: (trade_id, fill_id).
- **`journal_tags`**: (user_id, name), plus **`journal_trade_tags`**: (trade_id, tag_id).

Migration `008_journal_attachments` adds **`journal_attachments`**: id, trade_id, user_id, file name, mime type,
bytes, stored name and created_at. It also queues files for deletion when their metadata is removed.

### 6.2 Trades from fills

- **Grouping:** for each connection and symbol, fills are taken in time order and the running position is tracked in
  base units.
  - A trade opens when the position leaves zero and closes when it returns to zero.
  - A fill that flips the position from long to short is split: one part closes the trade, the rest opens the next.
  - Inverse Delta fills with product metadata are matched by contract size because their coin equivalent changes
    with price.
- **Prices, P&L and fees:**
  - Entry and exit are volume-weighted averages.
  - Gross P&L is (exit − entry) × quantity closed, with the sign set by direction; net P&L subtracts fees.
  - The exchange's own realised P&L, when it gives one, is stored beside ours. If the two differ by more than 0.5%,
    the trade is flagged on its page.
  - Fees in another currency are left unresolved when a fill does not supply a conversion. The journal shows gross
    P&L, and net stats exclude that trade.
- **Stable keys:** a trade's `trade_key` is its first fill's `external_id`, so a rebuild finds the same trades. Notes,
  tags, ratings and screenshots therefore survive every sync.
  - If a trade disappears in a rebuild (for example, fills were deleted with a connection), its journal fields are
    kept as an orphaned note rather than lost.
- **Open positions:** still-open trades show unrealised P&L at the live price where the app has one (Binance USDT
  pairs). Otherwise they show "open".
- **Before the 90-day backfill:** fills that close a position opened earlier are marked "opened before sync start",
  with an unknown entry, and left out of the stats.

### 6.3 Manual trades

A form takes symbol, direction, entry and exit times and prices, quantity, fees and currency. Manual trades get the
same journal fields and count in the stats, and they can be edited or deleted. Broker trades can't be edited, only
annotated.

### 6.4 Currencies

- INR, USD and USDT P&L are never added together. The stats page has a currency selector, defaulting to the currency
  with the most trades. Its tiles, calendar and curve show that currency only.
- USD and USDT can be shown together, as the selector option "USD + USDT".
- Converting between currencies is left for later (section 9).

### 6.5 Screenshots

- **File types:** PNG, JPEG or WebP, up to 5 MB each and 6 per trade. The type is checked by the file's magic bytes,
  not its name.
- **Storage:** files are saved under `UPLOADS_DIR`, default `./data/uploads`, using a random name. In Docker this is a
  named volume.
- **Serving:** only through `/api/journal/attachments/[id]`, after checking the owner, with `nosniff`, the stored MIME
  type and `Content-Disposition: inline`.
- **Deleting:** removing a trade or an attachment deletes the file.
- **R:** one R is the distance from the average entry to the planned stop. Planned reward/risk uses the planned
  target. Realised R divides net P&L by that stop distance times the closed quantity when both amounts use the
  same currency. Long and short trades use opposite stop directions.

## 7. Pages

- **`/account/brokers`** (both roles):
  - the user's connections, each with exchange, label, `…1a2b`, status, last sync and fills synced;
  - per connection: Sync now, Replace key, Pause or Resume, Remove;
  - an "Add broker" dialog: pick the exchange, see that exchange's steps for creating a read-only key, enter label,
    key and secret, then Verify & save;
  - the server's outgoing IP, for whitelisting.
- **`/admin/brokers`** (admins only):
  - every connection, with user, exchange, status, last sync, last error and recent runs;
  - an admin can disable or re-enable a connection, and never sees keys.
- **`/dashboard/journal`**:
  - a currency selector;
  - stat tiles: net P&L, win rate, profit factor, expectancy;
  - an equity curve (AreaChart) and a P&L calendar month grid, where each day is coloured by net P&L and clicking it
    filters the list;
  - a trades table, filterable by exchange, symbol, direction, setup, tag, open or closed, and dates, plus CSV export
    and "Add trade".
- **`/dashboard/journal/[id]`**:
  - the trade's summary: direction, entry and exit, quantity, fees, P&L, R and duration;
  - its fills and the related orders, with stop and target prices taken from the orders where they exist;
  - a chart link for symbols the chart supports;
  - the journal fields: notes, setup, tags, rating, mistakes, planned stop and target;
  - screenshots.
- **Sidebar:** Journal joins Main and Brokers joins the user menu.
- **Search:** both pages join the ⌘K search, and the bell shows connections needing attention.

## 8. Testing

- **Unit tests:**
  - **Signing**, for each exchange: compare against the docs' own examples where they give one (Delta's openssl
    example) and against fixed vectors otherwise.
  - **Normalising:** recorded sample responses for each endpoint, written from the documented shapes and replaced by
    real (scrubbed) responses once the user's keys have been tried.
  - **Paging:** cursor, `from_id` and time-window walks, using a fake fetch.
  - **Trade building:**
    - open and close;
    - scaling in and out;
    - a flip from long to short;
    - partial fills;
    - fees and rebates;
    - liquidations;
    - fills before the backfill window;
    - a rebuild that must keep annotations.
  - **Encryption:** a round trip, a tampered ciphertext rejected, and the wrong key rejected.
  - **Read-only:** the adapter scan from section 2.
- **Store tests** against the test database: upserts are idempotent, a removed connection keeps or deletes its fills
  as chosen, and one user can't read another's data.
- **Routes:** the proxy covers the new pages, admin-only pages return 403 for traders, attachment ownership is
  checked, and adding a key sends one authentication request before background sync.
- **Browser:** adding a connection against a local fake exchange server. It answers like each exchange and checks the
  signature, so it also exercises the real HTTP client. The journal pages are checked with seeded fills.
- **Live check:** the user adds read-only keys on the Brokers page. We confirm the "to confirm" items in section 4
  and record real (scrubbed) fixtures.

## 9. Phases

1. **Connections:**
   - migration `005_brokers` (connections only), encryption, and the three adapters' `verify`;
   - the Brokers page and the add/replace/remove flows;
   - the admin view, audit entries, rate limits and the README section.
2. **Sync:**
   - fills and orders for each adapter, the scheduler and its runs;
   - Sync now, backoff and needs-attention handling, the bell;
   - the fake exchange server for tests.
3. **Journal core:**
   - the journal migration, the trade builder, the journal list and trade pages;
   - the stats, equity curve and calendar;
   - manual trades and CSV export.
4. **Annotations:** notes, setup, tags, rating, mistakes, planned stop and target with R, screenshots and the uploads
   volume.
5. **Live check:** with the user's keys, fix whatever the docs got wrong, then optionally add funding payments
   (Delta `meta_data`, Shark transaction history, CoinDCX `stage: funding`) to net P&L.

**Decided while building Phase 2:**

- Shark's trade `id` may be an order id, so a Shark fill's identity is its id with its time, quantity and price:
  partial fills of one order can't be mistaken for repeats.
- CoinDCX futures fills need a pair. The pairs come from the user's futures positions, their newest orders (3 pages
  per side and margin currency each sync) and the pairs seen before. The futures start only moves on once every
  pair has been read.
- Fills an exchange can't fully describe stop the sync with a retryable error instead of being dropped (a Delta
  product that can't be read). Records missing a field a fill needs (side, price, quantity, time) are skipped.
- Realised P&L per fill is kept only where the exchange reports it per fill (Shark). Delta's `meta_data` figures are
  per position, and CoinDCX's come from a separate endpoint; both wait for the live check.
- One sync makes at most 200 requests; a longer backfill continues a minute later.

**Later, not planned:** converting P&L between currencies, more exchanges, CSV import from exchanges that aren't
connected.

## 10. Settings added

| setting | default | meaning |
|---|---|---|
| `BROKER_KEY_SECRET` | (none) | 32-byte base64 key that encrypts API keys; brokers are off without it |
| `BROKER_SYNC_INTERVAL` | `5m` | how often the sync looks for due connections |
| `BROKER_BACKFILL_DAYS` | `90` | how far back a new connection's first sync goes |
| `BROKER_EGRESS_IP` | (looked up) | the IP shown for whitelisting, if looking it up isn't wanted |
| `UPLOADS_DIR` | `./data/uploads` | where journal screenshots are stored |
