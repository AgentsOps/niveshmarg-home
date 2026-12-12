/**
 * The database schema, as numbered migrations applied once each and in order (recorded in
 * schema_migrations). Applied when the server starts (src/instrumentation.ts), under an advisory
 * lock so two app instances starting together don't race. Add a migration to change the
 * schema; never edit one that has shipped.
 */
import type { Pool, PoolClient } from "pg";
import { getPool } from "./pool";

export interface Migration {
  id: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    id: "001_gochart_signals",
    sql: `
      -- Every trade signal the /go/chart studies have given: one row per signal, kept up to date
      CREATE TABLE gochart_signals (
        id                bigserial PRIMARY KEY,
        signal_key        text NOT NULL UNIQUE,     -- instrument|timeframe|source|setup|direction|signal time
        canonical_id      text NOT NULL,            -- BINANCE:BTCUSDT, OANDA:XAUUSD …
        timeframe         text NOT NULL,            -- 5m, 15m, 1h, 4h, 1d …
        source            text NOT NULL,            -- SMC, ICT, PATTERN, PRICE_ACTION
        setup_key         text NOT NULL,            -- head_shoulders, ross_hook, ote, ob_retest …
        setup_label       text NOT NULL,
        direction         text NOT NULL CHECK (direction IN ('LONG', 'SHORT')),
        signal_time       timestamptz NOT NULL,     -- open of the bar whose close gave the signal
        entry_price       double precision,
        stop_loss         double precision,
        tp1               double precision,
        tp2               double precision,
        reward_risk       double precision,
        quality           double precision,
        win_rate          double precision,         -- the setup's backtested win rate %, when first seen
        reason            text,
        status            text NOT NULL,            -- DETECTED, ACTIVE, TARGET_HIT, STOPPED, EXPIRED
        first_seen_at     timestamptz NOT NULL DEFAULT now(),
        last_seen_at      timestamptz NOT NULL DEFAULT now(),
        status_changed_at timestamptz NOT NULL DEFAULT now(),
        closed_at         timestamptz,              -- when it reached TARGET_HIT, STOPPED or EXPIRED
        payload           jsonb NOT NULL            -- the signal as the study gave it, last seen
      );
      CREATE INDEX gochart_signals_chart ON gochart_signals (canonical_id, timeframe, signal_time DESC);
      CREATE INDEX gochart_signals_setup ON gochart_signals (source, setup_key);
      CREATE INDEX gochart_signals_open ON gochart_signals (status) WHERE closed_at IS NULL;

      -- Each status a signal has had, in order (its first is the status it was recorded with)
      CREATE TABLE gochart_signal_events (
        id        bigserial PRIMARY KEY,
        signal_id bigint NOT NULL REFERENCES gochart_signals (id) ON DELETE CASCADE,
        status    text NOT NULL,
        at        timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX gochart_signal_events_signal ON gochart_signal_events (signal_id, at);
    `,
  },
  {
    id: "002_auth",
    sql: `
      -- Accounts. No sign-up: an admin creates each one (the first comes from ADMIN_BOOTSTRAP_*)
      CREATE TABLE users (
        id                    bigserial PRIMARY KEY,
        email                 text NOT NULL,             -- stored lower-case
        name                  text NOT NULL,
        role                  text NOT NULL CHECK (role IN ('admin', 'trader')),
        password_hash         text NOT NULL,             -- scrypt$log2N$r$p$salt$key
        must_change_password  boolean NOT NULL DEFAULT false,
        disabled_at           timestamptz,
        created_by            bigint REFERENCES users (id) ON DELETE SET NULL,
        created_at            timestamptz NOT NULL DEFAULT now(),
        updated_at            timestamptz NOT NULL DEFAULT now(),
        last_login_at         timestamptz,
        signals_seen_at       timestamptz
      );
      CREATE UNIQUE INDEX users_email ON users (lower(email));

      -- Signed-in browsers: the cookie holds a random token, this table only its sha256
      CREATE TABLE sessions (
        id            bigserial PRIMARY KEY,
        token_hash    text NOT NULL UNIQUE,
        user_id       bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at    timestamptz NOT NULL DEFAULT now(),
        expires_at    timestamptz NOT NULL,
        last_seen_at  timestamptz NOT NULL DEFAULT now(),
        ip            text,
        user_agent    text
      );
      CREATE INDEX sessions_user ON sessions (user_id);
      CREATE INDEX sessions_expires ON sessions (expires_at);

      -- Sign-ins, failed sign-ins (the attempt limiter counts these) and account changes
      CREATE TABLE audit_log (
        id         bigserial PRIMARY KEY,
        at         timestamptz NOT NULL DEFAULT now(),
        actor_id   bigint REFERENCES users (id) ON DELETE SET NULL,
        action     text NOT NULL,
        target_id  bigint REFERENCES users (id) ON DELETE SET NULL,
        ip         text,
        detail     jsonb NOT NULL DEFAULT '{}'
      );
      CREATE INDEX audit_log_at ON audit_log (at DESC);
      CREATE INDEX audit_log_login_failed ON audit_log (at) WHERE action = 'login_failed';
    `,
  },
  {
    id: "003_holdings",
    sql: `
      -- Each user's own buys and sells, entered by hand. Positions, balance and returns are
      -- computed from these and Binance prices (src/lib/portfolio). Amounts are exact numerics.
      CREATE TABLE transactions (
        id           bigserial PRIMARY KEY,
        user_id      bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        symbol       text NOT NULL,                       -- a dashboard coin pair, e.g. BTCUSDT
        side         text NOT NULL CHECK (side IN ('buy', 'sell')),
        quantity     numeric(38, 18) NOT NULL CHECK (quantity > 0),
        price        numeric(38, 18) NOT NULL CHECK (price > 0),   -- USDT per coin
        fee          numeric(38, 18) NOT NULL DEFAULT 0 CHECK (fee >= 0),  -- in USDT
        executed_at  timestamptz NOT NULL,
        note         text CHECK (char_length(note) <= 200),
        created_at   timestamptz NOT NULL DEFAULT now(),
        updated_at   timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX transactions_user ON transactions (user_id, executed_at);
    `,
  },
  {
    id: "004_watchlist",
    sql: `
      -- The coins each user watches on the dashboard, in the order they added them
      CREATE TABLE watchlist (
        user_id   bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        symbol    text NOT NULL,                          -- a dashboard coin pair, e.g. BTCUSDT
        added_at  timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, symbol)
      );
    `,
  },
  {
    id: "005_brokers",
    sql: `
      -- Each user's own exchange accounts, read with their API key (docs/plans/brokers-journal.md).
      -- The key and secret are encrypted with BROKER_KEY_SECRET (src/server/brokers/crypto.ts);
      -- only the key's last 4 characters are kept readable. The sync fields are used by the
      -- background sync.
      CREATE TABLE broker_connections (
        id               bigserial PRIMARY KEY,
        user_id          bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        broker           text NOT NULL CHECK (broker IN ('delta', 'shark', 'coindcx')),
        label            text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 60),
        key_hint         text NOT NULL,                  -- the API key's last 4 characters
        key_fingerprint  text NOT NULL,                  -- sha256 of the API key, to spot a key added twice
        secret_enc       bytea NOT NULL,                 -- version, IV, tag and ciphertext of {apiKey, apiSecret}
        status           text NOT NULL DEFAULT 'active'
                           CHECK (status IN ('active', 'needs_attention', 'paused', 'disabled_by_admin')),
        status_reason    text,
        sync_state       jsonb NOT NULL DEFAULT '{}',    -- where the next sync resumes, per feed
        last_sync_at     timestamptz,
        last_success_at  timestamptz,
        last_error       text,
        next_sync_at     timestamptz NOT NULL DEFAULT now(),
        created_at       timestamptz NOT NULL DEFAULT now(),
        updated_at       timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX broker_connections_user ON broker_connections (user_id);
      CREATE UNIQUE INDEX broker_connections_key ON broker_connections (user_id, broker, key_fingerprint);
      CREATE INDEX broker_connections_due ON broker_connections (next_sync_at) WHERE status = 'active';
    `,
  },
  {
    id: "006_broker_sync",
    sql: `
      -- What the background sync reads from each connection (src/server/brokers/sync.ts): fills and
      -- orders, normalised across exchanges, and a record of every sync run.
      ALTER TABLE broker_connections ADD COLUMN failures integer NOT NULL DEFAULT 0; -- in a row, for backoff

      CREATE TABLE broker_fills (
        id             bigserial PRIMARY KEY,
        connection_id  bigint NOT NULL REFERENCES broker_connections (id) ON DELETE CASCADE,
        user_id        bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        external_id    text NOT NULL,                     -- the exchange's fill id (or a stable hash)
        order_id       text,
        symbol         text NOT NULL,                     -- as the exchange names it
        base           text,
        quote          text,
        settle         text,                              -- the asset P&L and margin are in
        market         text NOT NULL CHECK (market IN ('spot', 'perpetual', 'future', 'option')),
        side           text NOT NULL CHECK (side IN ('buy', 'sell')),
        quantity       numeric(38, 18) NOT NULL,          -- in base units (coins), positive
        price          numeric(38, 18) NOT NULL,
        fee            numeric(38, 18) NOT NULL DEFAULT 0, -- negative for a rebate
        fee_asset      text,
        realized_pnl   numeric(38, 18),                   -- as the exchange reports it, when it does
        liquidity      text CHECK (liquidity IN ('maker', 'taker')),
        kind           text NOT NULL DEFAULT 'trade' CHECK (kind IN ('trade', 'liquidation', 'adl', 'settlement')),
        executed_at    timestamptz NOT NULL,
        raw            jsonb NOT NULL DEFAULT '{}',
        created_at     timestamptz NOT NULL DEFAULT now(),
        UNIQUE (connection_id, external_id)
      );
      CREATE INDEX broker_fills_user_time ON broker_fills (user_id, executed_at);
      CREATE INDEX broker_fills_connection_time ON broker_fills (connection_id, executed_at);

      CREATE TABLE broker_orders (
        id                 bigserial PRIMARY KEY,
        connection_id      bigint NOT NULL REFERENCES broker_connections (id) ON DELETE CASCADE,
        user_id            bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        external_id        text NOT NULL,
        symbol             text NOT NULL,
        side               text CHECK (side IN ('buy', 'sell')),
        type               text,
        status             text,
        quantity           numeric(38, 18),
        filled             numeric(38, 18),
        avg_price          numeric(38, 18),
        limit_price        numeric(38, 18),
        stop_price         numeric(38, 18),
        take_profit_price  numeric(38, 18),
        created_at_ex      timestamptz,
        updated_at_ex      timestamptz,
        raw                jsonb NOT NULL DEFAULT '{}',
        synced_at          timestamptz NOT NULL DEFAULT now(),
        UNIQUE (connection_id, external_id)
      );
      CREATE INDEX broker_orders_user ON broker_orders (user_id, created_at_ex);

      CREATE TABLE broker_sync_runs (
        id             bigserial PRIMARY KEY,
        connection_id  bigint NOT NULL REFERENCES broker_connections (id) ON DELETE CASCADE,
        started_at     timestamptz NOT NULL DEFAULT now(),
        finished_at    timestamptz,
        ok             boolean,
        more           boolean NOT NULL DEFAULT false,    -- stopped at its request budget; the next run carries on
        fills_added    integer NOT NULL DEFAULT 0,
        orders_added   integer NOT NULL DEFAULT 0,
        error          text
      );
      CREATE INDEX broker_sync_runs_connection ON broker_sync_runs (connection_id, started_at DESC);
      CREATE INDEX broker_sync_runs_started ON broker_sync_runs (started_at DESC);
    `,
  },
  {
    id: "007_journal",
    sql: `
      ALTER TABLE broker_connections ADD COLUMN journal_rebuild_pending boolean NOT NULL DEFAULT false;
      UPDATE broker_connections c SET journal_rebuild_pending = true
        WHERE EXISTS (SELECT 1 FROM broker_fills f WHERE f.connection_id = c.id);
      CREATE INDEX broker_connections_journal_pending ON broker_connections (id) WHERE journal_rebuild_pending;

      CREATE TABLE journal_trades (
        id                  bigserial PRIMARY KEY,
        user_id             bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        source              text NOT NULL CHECK (source IN ('manual', 'broker')),
        broker              text,
        connection_id       bigint REFERENCES broker_connections (id) ON DELETE SET NULL,
        trade_key           text,
        symbol              text NOT NULL,
        base                text,
        quote               text,
        settle              text,
        market              text,
        direction           text NOT NULL CHECK (direction IN ('long', 'short')),
        opened_at           timestamptz,
        closed_at           timestamptz,
        quantity            numeric NOT NULL,
        closed_quantity     numeric NOT NULL,
        open_quantity       numeric NOT NULL,
        entry_avg           numeric,
        exit_avg            numeric,
        open_entry_avg      numeric,
        fees                numeric,
        gross_pnl           numeric,
        net_pnl             numeric,
        pnl_currency        text,
        exchange_pnl        numeric,
        missing_entry       boolean NOT NULL DEFAULT false,
        orphaned            boolean NOT NULL DEFAULT false,
        notes               text,
        setup               text,
        rating              smallint CHECK (rating BETWEEN 1 AND 5),
        mistakes            text[] NOT NULL DEFAULT '{}',
        planned_stop        numeric,
        planned_target      numeric,
        UNIQUE (connection_id, trade_key)
      );
      CREATE INDEX journal_trades_user_time ON journal_trades (user_id, (COALESCE(closed_at, opened_at)) DESC, id DESC);

      CREATE TABLE journal_trade_fills (
        trade_id bigint NOT NULL REFERENCES journal_trades (id) ON DELETE CASCADE,
        fill_id  bigint NOT NULL REFERENCES broker_fills (id) ON DELETE CASCADE,
        quantity numeric NOT NULL CHECK (quantity > 0),
        PRIMARY KEY (trade_id, fill_id)
      );
      CREATE INDEX journal_trade_fills_fill ON journal_trade_fills (fill_id);

      CREATE TABLE journal_tags (
        id      bigserial PRIMARY KEY,
        user_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        name    text NOT NULL,
        UNIQUE (user_id, name)
      );
      CREATE TABLE journal_trade_tags (
        trade_id bigint NOT NULL REFERENCES journal_trades (id) ON DELETE CASCADE,
        tag_id   bigint NOT NULL REFERENCES journal_tags (id) ON DELETE CASCADE,
        PRIMARY KEY (trade_id, tag_id)
      );
    `,
  },
  {
    id: "008_journal_attachments",
    sql: `
      CREATE TABLE journal_attachments (
        id          bigserial PRIMARY KEY,
        trade_id    bigint NOT NULL REFERENCES journal_trades (id) ON DELETE CASCADE,
        user_id     bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        file_name   text NOT NULL,
        mime_type   text NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
        bytes       integer NOT NULL CHECK (bytes BETWEEN 1 AND 5242880),
        stored_name uuid NOT NULL UNIQUE,
        created_at  timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX journal_attachments_trade ON journal_attachments (trade_id, id);
      CREATE INDEX journal_attachments_owner ON journal_attachments (user_id);

      CREATE TABLE journal_attachment_cleanup (
        stored_name uuid PRIMARY KEY
      );
      CREATE FUNCTION enqueue_journal_attachment_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        INSERT INTO journal_attachment_cleanup (stored_name) VALUES (OLD.stored_name) ON CONFLICT DO NOTHING;
        RETURN OLD;
      END;
      $$;
      CREATE TRIGGER journal_attachment_cleanup_after_delete AFTER DELETE ON journal_attachments
        FOR EACH ROW EXECUTE FUNCTION enqueue_journal_attachment_cleanup();
    `,
  },
  {
    id: "009_chart_study_settings",
    sql: `
      CREATE TABLE chart_study_settings (
        user_id  bigint PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
        choices  jsonb NOT NULL,
        revision uuid NOT NULL
      );
    `,
  },
  {
    id: "010_signal_recorder_progress",
    sql: `
      ALTER TABLE gochart_signals ADD COLUMN recorder_version text;
      ALTER TABLE gochart_signal_events ADD COLUMN candle_open_at timestamptz, ADD COLUMN exit_price double precision;
      CREATE INDEX gochart_signals_recorder_open
        ON gochart_signals (canonical_id, timeframe, source, signal_time)
        WHERE recorder_version IS NOT NULL AND closed_at IS NULL;

      CREATE TABLE gochart_signal_checkpoints (
        canonical_id text NOT NULL,
        timeframe text NOT NULL,
        source text NOT NULL CHECK (source IN ('SMC', 'ICT', 'PATTERN', 'PRICE_ACTION')),
        version text NOT NULL,
        next_candle_open timestamptz NOT NULL,
        updated_at timestamptz,
        PRIMARY KEY (canonical_id, timeframe, source, version)
      );
    `,
  },
  {
    id: "011_crypto_market_catalogue",
    sql: `
      CREATE TABLE market_catalogue_runs (
        id                    bigserial PRIMARY KEY,
        provider              text NOT NULL CHECK (provider IN ('yfinance', 'binance')),
        region                text NOT NULL DEFAULT 'US',
        quote_currency        text NOT NULL DEFAULT 'USD',
        status                text NOT NULL CHECK (status IN ('running', 'published', 'failed', 'partial')),
        reported_total        integer,
        discovered_count      integer NOT NULL DEFAULT 0,
        snapshot_count        integer NOT NULL DEFAULT 0,
        history_count         integer NOT NULL DEFAULT 0,
        stream_verified_count integer NOT NULL DEFAULT 0,
        error                 text,
        started_at            timestamptz NOT NULL DEFAULT now(),
        finished_at           timestamptz
      );
      CREATE INDEX market_catalogue_runs_lookup
        ON market_catalogue_runs (provider, region, quote_currency, started_at DESC);

      CREATE TABLE market_assets (
        asset_id   text PRIMARY KEY,
        name       text NOT NULL,
        category   text,
        icon_url   text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE market_instruments (
        market_id          text PRIMARY KEY,
        asset_id           text NOT NULL REFERENCES market_assets (asset_id) ON DELETE CASCADE,
        base_symbol        text NOT NULL,
        quote_currency     text NOT NULL,
        name               text NOT NULL,
        category           text,
        region             text NOT NULL DEFAULT 'US',
        asset_class        text NOT NULL DEFAULT 'CRYPTO' CHECK (asset_class IN ('CRYPTO', 'METAL')),
        tick_size          double precision,
        icon_url           text,
        market_cap         double precision,
        rank               integer,
        in_catalogue       boolean NOT NULL DEFAULT true,
        snapshot_available boolean NOT NULL DEFAULT false,
        history_available  boolean NOT NULL DEFAULT false,
        stream_coverage    text NOT NULL DEFAULT 'unknown'
                             CHECK (stream_coverage IN ('unknown', 'verified', 'snapshot_only', 'unavailable')),
        last_snapshot      jsonb,
        snapshot_at        timestamptz,
        catalogue_run_id   bigint REFERENCES market_catalogue_runs (id) ON DELETE SET NULL,
        published_at       timestamptz,
        created_at         timestamptz NOT NULL DEFAULT now(),
        updated_at         timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX market_instruments_browse
        ON market_instruments (in_catalogue, quote_currency, rank NULLS LAST, market_id);
      CREATE INDEX market_instruments_mcap
        ON market_instruments (in_catalogue, quote_currency, market_cap DESC NULLS LAST);
      CREATE INDEX market_instruments_base
        ON market_instruments (base_symbol);

      CREATE TABLE market_provider_mappings (
        market_id     text NOT NULL REFERENCES market_instruments (market_id) ON DELETE CASCADE,
        provider      text NOT NULL CHECK (provider IN ('yfinance', 'binance', 'oanda')),
        source_symbol text NOT NULL,
        venue         text NOT NULL,
        venue_name    text NOT NULL,
        enabled       boolean NOT NULL DEFAULT true,
        priority      integer NOT NULL DEFAULT 100,
        metadata      jsonb NOT NULL DEFAULT '{}',
        PRIMARY KEY (market_id, provider),
        UNIQUE (provider, source_symbol)
      );

      CREATE TABLE market_aliases (
        alias      text PRIMARY KEY,
        market_id  text NOT NULL REFERENCES market_instruments (market_id) ON DELETE CASCADE,
        alias_kind text NOT NULL DEFAULT 'legacy'
      );
      CREATE INDEX market_aliases_market ON market_aliases (market_id);
    `,
  },
  {
    id: "012_delta_crypto_market",
    sql: `
      ALTER TABLE market_catalogue_runs DROP CONSTRAINT IF EXISTS market_catalogue_runs_provider_check;
      ALTER TABLE market_catalogue_runs ADD CONSTRAINT market_catalogue_runs_provider_check
        CHECK (provider IN ('delta', 'yfinance', 'binance'));

      ALTER TABLE market_provider_mappings DROP CONSTRAINT IF EXISTS market_provider_mappings_provider_check;
      ALTER TABLE market_provider_mappings ADD CONSTRAINT market_provider_mappings_provider_check
        CHECK (provider IN ('delta', 'yfinance', 'binance', 'oanda'));

      UPDATE market_provider_mappings SET enabled = false WHERE provider IN ('yfinance', 'binance');
      UPDATE market_instruments SET in_catalogue = false WHERE market_id LIKE 'CRYPTO:%-USD' OR market_id LIKE 'BINANCE:%';
    `,
  },
  {
    id: "013_remove_oanda_metals",
    sql: `
      DELETE FROM market_aliases WHERE market_id LIKE 'OANDA:%';
      UPDATE market_provider_mappings SET enabled = false WHERE provider = 'oanda';
      UPDATE market_instruments SET in_catalogue = false WHERE market_id LIKE 'OANDA:%' OR asset_class = 'METAL';
    `,
  },
];

const LOCK_ID = 7_301_955_011; // any constant: serialises migrations across app instances

/** Apply the migrations not yet applied; returns their ids. */
export async function migrate(pool: Pool, migrations: Migration[] = MIGRATIONS): Promise<string[]> {
  const client: PoolClient = await pool.connect();
  const applied: string[] = [];
  try {
    await client.query("SELECT pg_advisory_lock($1)", [LOCK_ID]);
    await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const done = new Set((await client.query<{ id: string }>("SELECT id FROM schema_migrations")).rows.map((r) => r.id));
    for (const m of migrations) {
      if (done.has(m.id)) continue;
      await client.query("BEGIN");
      try {
        await client.query(m.sql);
        await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [m.id]);
        await client.query("COMMIT");
        applied.push(m.id);
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${m.id} failed: ${(err as Error).message}`);
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [LOCK_ID]).catch(() => undefined);
    client.release();
  }
  return applied;
}

const g = globalThis as unknown as { __nmSchema?: Promise<boolean> };

/** Migrate once per process: true when the schema is ready, false without a database. */
export function ensureSchema(): Promise<boolean> {
  if (g.__nmSchema) return g.__nmSchema;
  const pool = getPool();
  if (!pool) return Promise.resolve(false);
  g.__nmSchema = migrate(pool).then(
    (ids) => {
      if (ids.length) console.log(`[db] applied migrations: ${ids.join(", ")}`);
      return true;
    },
    (err) => {
      g.__nmSchema = undefined; // try again next time
      throw err;
    },
  );
  return g.__nmSchema;
}
