/**
 * Postgres-backed market catalogue, provider mappings, legacy aliases, and atomic refresh.
 *
 * - Crypto pairs come exclusively from Delta Exchange (USD-quoted perpetuals by default; regional
 *   catalogues such as INR spot supported via region/quote_currency).
 * - Legacy identifiers (e.g. CRYPTO:BTC-USD, BINANCE:BTCUSDT, DELTA:BTCUSD-CRYPTO, BTCUSDT) map
 *   via market_aliases to their active Delta USD equivalents (CRYPTO:BTCUSD) so existing links,
 *   watchlists, and transactions keep working.
 */
import type { Pool } from "pg";
import { COINS, toDeltaSymbol } from "@/lib/crypto/coins";
import { INSTRUMENTS, instrumentById } from "@/lib/gochart/instruments";
import { computePositions } from "@/lib/portfolio/positions";
import type {
  CatalogueCoverageStats,
  CryptoProviderId,
  DataAvailability,
  MarketCataloguePage,
  MarketCatalogueRow,
  MarketIdentity,
  MarketProviderId,
  NormalizedQuote,
  StreamCoverage,
} from "@/lib/market/types";
import { ensureSchema } from "@/server/db/migrate";
import { getPool } from "@/server/db/pool";
import { listTrades } from "@/server/portfolio/store";
import { listWatchlist } from "@/server/watchlist/store";
import type { ResolvedMarket } from "./provider";
import { fetchDeltaCryptoCatalogue, fetchDeltaQuotes, type DeltaCatalogueResult } from "./delta";
import { liveFeed } from "../live/feedManager";

const CATALOGUE_REFRESH_MS = 30 * 60_000;
const VISIBLE_SNAPSHOT_TTL_MS = 60_000;
const STALE_SNAPSHOT_MS = 5 * 60_000;

const g = globalThis as unknown as {
  __nmBaselineSeeded?: Promise<void> | null;
  __nmCatalogueRefresh?: Promise<CatalogueCoverageStats> | null;
  __nmCatalogueTimer?: ReturnType<typeof setInterval> | null;
};

interface DbMarketRow {
  market_id: string;
  asset_id: string;
  base_symbol: string;
  quote_currency: string;
  name: string;
  category: string | null;
  region: string;
  asset_class: "CRYPTO" | "METAL";
  tick_size: number | null;
  icon_url: string | null;
  market_cap: number | null;
  rank: number | null;
  in_catalogue: boolean;
  snapshot_available: boolean;
  history_available: boolean;
  stream_coverage: StreamCoverage;
  last_snapshot: Record<string, unknown> | null;
  snapshot_at: Date | null;
  provider: MarketProviderId | null;
  source_symbol: string | null;
  venue: string | null;
  venue_name: string | null;
}

function parseSnapshot(
  raw: Record<string, unknown> | null,
  fallbackMarket: {
    marketId: string;
    base: string;
    quote: string;
    provider: MarketProviderId;
    sourceSymbol: string;
  },
  snapshotAt: Date | null,
): NormalizedQuote | null {
  if (!raw || typeof raw !== "object") return null;
  const price = typeof raw.price === "number" && Number.isFinite(raw.price) && raw.price > 0 ? raw.price : null;
  if (price === null) return null;
  const receiptTs = typeof raw.receiptTs === "number" ? raw.receiptTs : snapshotAt ? snapshotAt.getTime() : Date.now();
  const upstreamTs = typeof raw.upstreamTs === "number" ? raw.upstreamTs : null;
  const age = Date.now() - (upstreamTs ?? receiptTs);
  const stale = age > STALE_SNAPSHOT_MS;
  const avail: DataAvailability = stale ? "stale" : ((raw.availability as DataAvailability) || "snapshot");
  return {
    marketId: fallbackMarket.marketId,
    base: fallbackMarket.base,
    quote: fallbackMarket.quote,
    provider: (raw.provider as MarketProviderId) || fallbackMarket.provider,
    sourceSymbol: (raw.sourceSymbol as string) || fallbackMarket.sourceSymbol,
    price,
    changePct: typeof raw.changePct === "number" && Number.isFinite(raw.changePct) ? raw.changePct : null,
    high24h: typeof raw.high24h === "number" && Number.isFinite(raw.high24h) ? raw.high24h : null,
    low24h: typeof raw.low24h === "number" && Number.isFinite(raw.low24h) ? raw.low24h : null,
    volume24h: typeof raw.volume24h === "number" && Number.isFinite(raw.volume24h) ? raw.volume24h : null,
    volumeUnit: typeof raw.volumeUnit === "string" ? raw.volumeUnit : fallbackMarket.quote,
    upstreamTs,
    receiptTs,
    availability: avail,
    stale,
  };
}

function rowToIdentity(r: DbMarketRow, fallbackProvider: MarketProviderId = "delta"): MarketIdentity {
  const provider = r.provider ?? fallbackProvider;
  return {
    marketId: r.market_id,
    assetId: r.asset_id,
    base: r.base_symbol,
    quote: r.quote_currency,
    name: r.name,
    category: r.category,
    region: r.region,
    provider,
    sourceSymbol: r.source_symbol ?? r.market_id.split(":")[1] ?? r.market_id,
    venue: r.venue ?? (provider === "oanda" ? "OANDA" : "CRYPTO"),
    venueName: r.venue_name ?? (provider === "oanda" ? "OANDA" : "Crypto"),
    assetClass: r.asset_class,
    tickSize: r.tick_size,
    iconUrl: r.icon_url,
    inCatalogue: r.in_catalogue,
    snapshotAvailable: r.snapshot_available,
    historyAvailable: r.history_available,
    streamCoverage: r.stream_coverage,
  };
}

/** Seed baseline Delta USD crypto coins and OANDA metals, retiring legacy Binance/yfinance mappings. */
export async function ensureBaselineCatalogue(pool: Pool): Promise<void> {
  if (g.__nmBaselineSeeded) return g.__nmBaselineSeeded;
  const run = (async () => {
    const ok = await ensureSchema();
    if (!ok) return;

    const assetIds: string[] = [];
    const assetNames: string[] = [];
    const assetCats: (string | null)[] = [];
    const assetIcons: (string | null)[] = [];

    const marketIds: string[] = [];
    const mAssetIds: string[] = [];
    const bases: string[] = [];
    const quotes: string[] = [];
    const names: string[] = [];
    const cats: (string | null)[] = [];
    const regions: string[] = [];
    const classes: string[] = [];
    const ticks: (number | null)[] = [];
    const icons: (string | null)[] = [];
    const ranks: number[] = [];

    const providers: string[] = [];
    const sourceSymbols: string[] = [];
    const venues: string[] = [];
    const venueNames: string[] = [];

    const aliases: string[] = [];
    const aliasTargets: string[] = [];
    const aliasKinds: string[] = [];

    COINS.forEach((c, idx) => {
      const marketId = c.chartId; // CRYPTO:BTC-USD
      assetIds.push(c.symbol);
      assetNames.push(c.name);
      assetCats.push(c.category);
      assetIcons.push(c.icon);

      marketIds.push(marketId);
      mAssetIds.push(c.symbol);
      bases.push(c.symbol);
      quotes.push("USD");
      names.push(c.name);
      cats.push(c.category);
      regions.push("US");
      classes.push("CRYPTO");
      ticks.push(0.01);
      icons.push(c.icon);
      ranks.push(idx + 1);

      providers.push("delta");
      sourceSymbols.push(c.pair);
      venues.push("CRYPTO");
      venueNames.push("Crypto");

      const legacyDash = `${c.symbol}-USD`;
      const legacyUsdt = `${c.symbol}USDT`;
      aliases.push(
        marketId,
        c.pair,
        `DELTA:${c.pair}`,
        `DELTA:${c.pair}-CRYPTO`,
        `CRYPTO:${legacyDash}`,
        legacyDash,
        `YAHOO:${legacyDash}`,
        `BINANCE:${legacyUsdt}`,
        legacyUsdt,
      );
      aliasTargets.push(marketId, marketId, marketId, marketId, marketId, marketId, marketId, marketId, marketId);
      aliasKinds.push("canonical", "source", "legacy", "legacy", "legacy", "legacy", "legacy", "legacy", "legacy");
    });

    for (const inst of INSTRUMENTS.filter((i) => i.source === "oanda")) {
      assetIds.push(inst.short);
      assetNames.push(inst.name);
      assetCats.push("Metals");
      assetIcons.push(null);

      marketIds.push(inst.id);
      mAssetIds.push(inst.short);
      bases.push(inst.short);
      quotes.push(inst.quote);
      names.push(inst.name);
      cats.push("Metals");
      regions.push("GLOBAL");
      classes.push("METAL");
      ticks.push(inst.tickSize);
      icons.push(null);
      ranks.push(1);

      providers.push("oanda");
      sourceSymbols.push(inst.sourceSymbol);
      venues.push(inst.venue);
      venueNames.push(inst.venueName);

      aliases.push(inst.id, inst.symbol, inst.short, inst.sourceSymbol);
      aliasTargets.push(inst.id, inst.id, inst.id, inst.id);
      aliasKinds.push("canonical", "pair", "short", "source");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE market_provider_mappings SET enabled = false WHERE provider IN ('binance', 'yfinance')");
      await client.query("UPDATE market_provider_mappings SET venue = 'CRYPTO', venue_name = 'Crypto' WHERE provider = 'delta' AND venue <> 'CRYPTO'");
      await client.query("UPDATE market_instruments SET in_catalogue = false WHERE market_id LIKE 'BINANCE:%' OR market_id LIKE 'CRYPTO:%-USD'");
      await client.query(
        `INSERT INTO market_assets (asset_id, name, category, icon_url)
         SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[])
         ON CONFLICT (asset_id) DO UPDATE SET
           name = EXCLUDED.name,
           category = COALESCE(market_assets.category, EXCLUDED.category),
           icon_url = COALESCE(market_assets.icon_url, EXCLUDED.icon_url),
           updated_at = now()`,
        [assetIds, assetNames, assetCats, assetIcons],
      );
      await client.query(
        `INSERT INTO market_instruments (
           market_id, asset_id, base_symbol, quote_currency, name, category, region,
           asset_class, tick_size, icon_url, rank, in_catalogue, snapshot_available, history_available
         )
         SELECT market_id, asset_id, base_symbol, quote_currency, name, category, region,
                asset_class, tick_size, icon_url, rank, true, true, true
         FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::double precision[], $10::text[], $11::int[])
           AS t(market_id, asset_id, base_symbol, quote_currency, name, category, region, asset_class, tick_size, icon_url, rank)
         ON CONFLICT (market_id) DO UPDATE SET
           name = EXCLUDED.name,
           category = COALESCE(EXCLUDED.category, market_instruments.category),
           tick_size = COALESCE(EXCLUDED.tick_size, market_instruments.tick_size),
           icon_url = COALESCE(EXCLUDED.icon_url, market_instruments.icon_url),
           in_catalogue = true,
           updated_at = now()`,
        [marketIds, mAssetIds, bases, quotes, names, cats, regions, classes, ticks, icons, ranks],
      );
      await client.query(
        `INSERT INTO market_provider_mappings (market_id, provider, source_symbol, venue, venue_name, enabled, priority)
         SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], array_fill(true, ARRAY[array_length($1::text[], 1)]), array_fill(100, ARRAY[array_length($1::text[], 1)]))
         ON CONFLICT (market_id, provider) DO UPDATE SET
           source_symbol = EXCLUDED.source_symbol,
           venue = EXCLUDED.venue,
           venue_name = EXCLUDED.venue_name,
           enabled = true`,
        [marketIds, providers, sourceSymbols, venues, venueNames],
      );
      await client.query(
        `INSERT INTO market_aliases (alias, market_id, alias_kind)
         SELECT * FROM unnest($1::text[], $2::text[], $3::text[])
         ON CONFLICT (alias) DO UPDATE SET market_id = EXCLUDED.market_id`,
        [aliases, aliasTargets, aliasKinds],
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  })().catch((err) => {
    g.__nmBaselineSeeded = null;
    throw err;
  });

  g.__nmBaselineSeeded = run;
  return run;
}

/**
 * Atomically publish a discovered Delta Exchange crypto catalogue into Postgres.
 * Preserves the previous complete catalogue if this refresh returned 0 items or dropped by >30%.
 */
export async function publishDeltaCatalogue(pool: Pool, result: DeltaCatalogueResult): Promise<CatalogueCoverageStats> {
  await ensureBaselineCatalogue(pool);
  const { region, quote, reportedTotal, items } = result;
  const prevRes = await pool.query<{ cnt: string }>(
    `SELECT count(*)::text AS cnt FROM market_instruments m
     JOIN market_provider_mappings p ON p.market_id = m.market_id AND p.provider = 'delta' AND p.enabled = true
     WHERE m.market_id LIKE 'CRYPTO:%' AND m.region = $1 AND m.quote_currency = $2 AND m.in_catalogue = true`,
    [region, quote],
  );
  const prevCount = Number(prevRes.rows[0]?.cnt ?? 0);

  if (items.length === 0 || (prevCount > 20 && items.length < Math.floor(prevCount * 0.7))) {
    const errMsg = `Refused catalogue cutover: discovered ${items.length} vs previous ${prevCount} (reportedTotal=${reportedTotal ?? "null"}).`;
    await pool.query(
      `INSERT INTO market_catalogue_runs (provider, region, quote_currency, status, reported_total, discovered_count, error, finished_at)
       VALUES ('delta', $1, $2, 'failed', $3, $4, $5, now())`,
      [region, quote, reportedTotal, items.length, errMsg],
    );
    throw new Error(errMsg);
  }

  const localCoins = new Map(COINS.map((c) => [c.symbol, c]));
  const assetSeen = new Set<string>();
  const assetIds: string[] = [];
  const assetNames: string[] = [];
  const assetCats: (string | null)[] = [];
  const assetIcons: (string | null)[] = [];

  const marketIds: string[] = [];
  const mAssets: string[] = [];
  const mBases: string[] = [];
  const mQuotes: string[] = [];
  const mNames: string[] = [];
  const mCats: (string | null)[] = [];
  const mIcons: (string | null)[] = [];
  const mCaps: (number | null)[] = [];
  const mRanks: number[] = [];
  const mSnapAvail: boolean[] = [];
  const mSnaps: (string | null)[] = [];

  const pSources: string[] = [];
  const aliases: string[] = [];
  const aliasTargets: string[] = [];
  const aliasKinds: string[] = [];

  let snapshotCount = 0;

  items.forEach((item, idx) => {
    const marketId = `CRYPTO:${item.sourceSymbol}`;
    const known = localCoins.get(item.base);
    const icon = known?.icon ?? item.iconUrl;
    if (!assetSeen.has(item.base)) {
      assetSeen.add(item.base);
      assetIds.push(item.base);
      assetNames.push(known?.name ?? item.name);
      assetCats.push(known?.category ?? null);
      assetIcons.push(icon);
    }

    if (item.snapshotAvailable) snapshotCount += 1;
    const snap = item.snapshotAvailable
      ? JSON.stringify({
          marketId,
          base: item.base,
          quote: item.quote,
          provider: "delta",
          sourceSymbol: item.sourceSymbol,
          price: item.price,
          changePct: item.changePct,
          high24h: item.high24h,
          low24h: item.low24h,
          volume24h: item.volume24h,
          volumeUnit: item.quote,
          upstreamTs: item.upstreamTs,
          receiptTs: item.receiptTs,
          availability: "snapshot",
          stale: false,
        })
      : null;

    marketIds.push(marketId);
    mAssets.push(item.base);
    mBases.push(item.base);
    mQuotes.push(item.quote);
    mNames.push(known?.name ?? item.name);
    mCats.push(known?.category ?? null);
    mIcons.push(icon);
    mCaps.push(item.turnoverUsd);
    mRanks.push(idx + 1);
    mSnapAvail.push(item.snapshotAvailable);
    mSnaps.push(snap);
    pSources.push(item.sourceSymbol);

    const legacyDash = `${item.base}-${item.quote}`;
    const legacyUsdt = `${item.base}USDT`;
    aliases.push(marketId, item.sourceSymbol, `DELTA:${item.sourceSymbol}`, `CRYPTO:${legacyDash}`, legacyDash, `BINANCE:${legacyUsdt}`, legacyUsdt);
    aliasTargets.push(marketId, marketId, marketId, marketId, marketId, marketId, marketId);
    aliasKinds.push("canonical", "source", "legacy", "legacy", "legacy", "legacy", "legacy");
  });

  const client = await pool.connect();
  let runId: number;
  try {
    await client.query("BEGIN");
    const runRow = await client.query<{ id: string }>(
      `INSERT INTO market_catalogue_runs (provider, region, quote_currency, status, reported_total, discovered_count, snapshot_count, finished_at)
       VALUES ('delta', $1, $2, $3, $4, $5, $6, now()) RETURNING id`,
      [region, quote, result.complete ? "published" : "partial", reportedTotal, items.length, snapshotCount],
    );
    runId = Number(runRow.rows[0].id);

    await client.query(
      `INSERT INTO market_assets (asset_id, name, category, icon_url)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[])
       ON CONFLICT (asset_id) DO UPDATE SET
         name = COALESCE(market_assets.name, EXCLUDED.name),
         category = COALESCE(market_assets.category, EXCLUDED.category),
         icon_url = COALESCE(EXCLUDED.icon_url, market_assets.icon_url),
         updated_at = now()`,
      [assetIds, assetNames, assetCats, assetIcons],
    );

    await client.query(
      `INSERT INTO market_instruments (
         market_id, asset_id, base_symbol, quote_currency, name, category, region,
         asset_class, icon_url, market_cap, rank, in_catalogue, snapshot_available,
         last_snapshot, snapshot_at, catalogue_run_id, published_at
       )
       SELECT
         market_id, asset_id, base_symbol, quote_currency, name, category, $1,
         'CRYPTO', icon_url, market_cap, rank, true, snapshot_available,
         snap::jsonb, CASE WHEN snap IS NOT NULL THEN now() ELSE NULL END, $2, now()
       FROM unnest(
         $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[],
         $9::text[], $10::double precision[], $11::int[], $12::boolean[], $13::text[]
       ) AS t(market_id, asset_id, base_symbol, quote_currency, name, category, icon_url, market_cap, rank, snapshot_available, snap)
       ON CONFLICT (market_id) DO UPDATE SET
         name = EXCLUDED.name,
         category = COALESCE(EXCLUDED.category, market_instruments.category),
         icon_url = COALESCE(EXCLUDED.icon_url, market_instruments.icon_url),
         market_cap = COALESCE(EXCLUDED.market_cap, market_instruments.market_cap),
         rank = EXCLUDED.rank,
         in_catalogue = true,
         snapshot_available = EXCLUDED.snapshot_available OR market_instruments.snapshot_available,
         last_snapshot = COALESCE(EXCLUDED.last_snapshot, market_instruments.last_snapshot),
         snapshot_at = COALESCE(EXCLUDED.snapshot_at, market_instruments.snapshot_at),
         catalogue_run_id = EXCLUDED.catalogue_run_id,
         published_at = now(),
         updated_at = now()`,
      [region, runId, marketIds, mAssets, mBases, mQuotes, mNames, mCats, mIcons, mCaps, mRanks, mSnapAvail, mSnaps],
    );

    await client.query(
      `INSERT INTO market_provider_mappings (market_id, provider, source_symbol, venue, venue_name, enabled, priority)
       SELECT market_id, 'delta', source_symbol, 'CRYPTO', 'Crypto', true, 100
       FROM unnest($1::text[], $2::text[]) AS t(market_id, source_symbol)
       ON CONFLICT (market_id, provider) DO UPDATE SET
         source_symbol = EXCLUDED.source_symbol,
         enabled = true`,
      [marketIds, pSources],
    );

    await client.query(
      `INSERT INTO market_aliases (alias, market_id, alias_kind)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[])
       ON CONFLICT (alias) DO UPDATE SET market_id = EXCLUDED.market_id`,
      [aliases, aliasTargets, aliasKinds],
    );

    if (result.complete) {
      await client.query(
        `UPDATE market_instruments
         SET in_catalogue = false, updated_at = now()
         WHERE market_id LIKE 'CRYPTO:%' AND region = $1 AND quote_currency = $2
           AND (catalogue_run_id IS NULL OR catalogue_run_id <> $3)`,
        [region, quote, runId],
      );
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  return getCatalogueCoverage(pool, "delta", region, quote);
}

export async function getCatalogueCoverage(
  pool: Pool | null,
  provider: CryptoProviderId = "delta",
  region = "US",
  quote = "USD",
): Promise<CatalogueCoverageStats> {
  if (!pool) {
    return {
      provider,
      region,
      quote,
      reportedTotal: null,
      discoveredCount: COINS.length,
      snapshotCount: 0,
      historyCount: COINS.length,
      streamVerifiedCount: liveFeed.metrics().subscribedCryptoCount,
      lastRefreshAt: null,
      lastRunStatus: null,
    };
  }

  const [countsRes, runRes] = await Promise.all([
    pool.query<{ total: string; snaps: string; hist: string; streams: string }>(
      `SELECT count(*)::text AS total,
              count(*) FILTER (WHERE snapshot_available)::text AS snaps,
              count(*) FILTER (WHERE history_available)::text AS hist,
              count(*) FILTER (WHERE stream_coverage = 'verified')::text AS streams
       FROM market_instruments m
       JOIN market_provider_mappings p ON p.market_id = m.market_id AND p.provider = 'delta' AND p.enabled = true
       WHERE m.in_catalogue = true AND m.region = $1 AND m.quote_currency = $2`,
      [region, quote],
    ),
    pool.query<{ reported_total: number | null; status: string; finished_at: Date | null }>(
      `SELECT reported_total, status, finished_at FROM market_catalogue_runs
       WHERE provider = 'delta' AND region = $1 AND quote_currency = $2
       ORDER BY id DESC LIMIT 1`,
      [region, quote],
    ),
  ]);
  const c = countsRes.rows[0];
  const run = runRes.rows[0];
  const memVerified = liveFeed.metrics().subscribedCryptoCount;
  return {
    provider: "delta",
    region,
    quote,
    reportedTotal: run?.reported_total ?? null,
    discoveredCount: Number(c?.total ?? 0),
    snapshotCount: Number(c?.snaps ?? 0),
    historyCount: Number(c?.hist ?? 0),
    streamVerifiedCount: Math.max(Number(c?.streams ?? 0), memVerified),
    lastRefreshAt: run?.finished_at ? run.finished_at.getTime() : null,
    lastRunStatus: run?.status ?? null,
  };
}

/** Single-flight refresh of the Delta Exchange crypto catalogue (USD default). */
export async function refreshCryptoCatalogue(opts: { quote?: string; region?: string } = {}): Promise<CatalogueCoverageStats> {
  if (g.__nmCatalogueRefresh) return g.__nmCatalogueRefresh;
  const task = (async () => {
    const pool = getPool();
    const quote = (opts.quote || "USD").trim().toUpperCase();
    const region = (opts.region || "US").trim().toUpperCase();
    const res = await fetchDeltaCryptoCatalogue({ quote, region });
    if (!pool) return getCatalogueCoverage(null, "delta", region, quote);
    return publishDeltaCatalogue(pool, res);
  })().finally(() => {
    if (g.__nmCatalogueRefresh === task) g.__nmCatalogueRefresh = null;
  });
  g.__nmCatalogueRefresh = task;
  return task;
}

/** Start background catalogue refresh (non-blocking). */
export function startCatalogueSync(): boolean {
  if ((process.env.MARKET_CATALOGUE_SYNC || "").trim().toLowerCase() === "off") return false;
  if (!getPool() || g.__nmCatalogueTimer) return false;

  const ensureAndSync = async () => {
    try {
      const pool = getPool();
      if (!pool) return;
      await ensureBaselineCatalogue(pool);
      const cov = await getCatalogueCoverage(pool, "delta", "US", "USD");
      const stale = !cov.lastRefreshAt || Date.now() - cov.lastRefreshAt > CATALOGUE_REFRESH_MS || cov.discoveredCount <= COINS.length;
      if (stale) await refreshCryptoCatalogue({ quote: "USD", region: "US" });
    } catch (err) {
      console.warn("[market] catalogue refresh failed:", (err as Error).message);
    }
  };

  void ensureAndSync();
  g.__nmCatalogueTimer = setInterval(() => void ensureAndSync(), CATALOGUE_REFRESH_MS);
  return true;
}

/** Mark history or stream availability observed for a market in Postgres (best-effort). */
export async function recordMarketObservation(
  marketId: string,
  update: { historyAvailable?: boolean; streamCoverage?: StreamCoverage; snapshot?: NormalizedQuote },
): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  try {
    await pool.query(
      `UPDATE market_instruments SET
         history_available = COALESCE($2, history_available),
         stream_coverage = COALESCE($3, stream_coverage),
         snapshot_available = CASE WHEN $4::jsonb IS NOT NULL THEN true ELSE snapshot_available END,
         last_snapshot = COALESCE($4::jsonb, last_snapshot),
         snapshot_at = CASE WHEN $4::jsonb IS NOT NULL THEN now() ELSE snapshot_at END,
         updated_at = now()
       WHERE market_id = $1`,
      [
        marketId,
        update.historyAvailable ?? null,
        update.streamCoverage ?? null,
        update.snapshot ? JSON.stringify(update.snapshot) : null,
      ],
    );
  } catch {
    /* non-fatal telemetry update */
  }
}

/**
 * Resolve any canonical ID or alias (e.g. "CRYPTO:BTCUSD", "BTCUSD", "btc", legacy "CRYPTO:BTC-USD",
 * "BINANCE:BTCUSDT", "OANDA:XAUUSD") to its Delta Exchange (or OANDA metal) MarketIdentity.
 */
export async function resolveMarket(rawId: string): Promise<ResolvedMarket | null> {
  const clean = decodeURIComponent(rawId || "").trim().toUpperCase();
  if (!clean) return null;

  const pool = getPool();
  if (pool) {
    try {
      await ensureBaselineCatalogue(pool);
      let targetId: string | null = null;

      const exact = await pool.query<{ market_id: string }>(
        "SELECT market_id FROM market_instruments WHERE market_id = $1 AND market_id NOT LIKE 'BINANCE:%' LIMIT 1",
        [clean],
      );
      if (exact.rows[0]) {
        targetId = exact.rows[0].market_id;
      } else {
        const aliasRes = await pool.query<{ market_id: string }>(
          "SELECT market_id FROM market_aliases WHERE alias = $1 LIMIT 1",
          [clean],
        );
        if (aliasRes.rows[0]) {
          targetId = aliasRes.rows[0].market_id;
        } else {
          const shortRes = await pool.query<{ market_id: string }>(
            `SELECT market_id FROM market_instruments
             WHERE base_symbol = $1 AND in_catalogue = true AND market_id NOT LIKE 'BINANCE:%'
             ORDER BY rank ASC NULLS LAST, market_cap DESC NULLS LAST
             LIMIT 1`,
            [clean],
          );
          targetId = shortRes.rows[0]?.market_id ?? null;
        }
      }

      if (targetId) {
        const { rows } = await pool.query<DbMarketRow>(
          `SELECT m.market_id, m.asset_id, m.base_symbol, m.quote_currency, m.name, m.category,
                  m.region, m.asset_class, m.tick_size, m.icon_url, m.market_cap, m.rank,
                  m.in_catalogue, m.snapshot_available, m.history_available, m.stream_coverage,
                  m.last_snapshot, m.snapshot_at,
                  p.provider, p.source_symbol, p.venue, p.venue_name
           FROM market_instruments m
           JOIN market_provider_mappings p ON p.market_id = m.market_id AND p.enabled = true
           WHERE m.market_id = $1
           ORDER BY p.priority ASC
           LIMIT 1`,
          [targetId],
        );
        const row = rows[0];
        if (row) {
          const identity = rowToIdentity(row);
          const snap = parseSnapshot(
            row.last_snapshot,
            {
              marketId: row.market_id,
              base: row.base_symbol,
              quote: row.quote_currency,
              provider: row.provider ?? "delta",
              sourceSymbol: row.source_symbol ?? row.market_id,
            },
            row.snapshot_at,
          );
          return {
            identity,
            activeProvider: row.provider,
            sourceSymbol: row.source_symbol,
            venue: row.venue ?? "CRYPTO",
            venueName: row.venue_name ?? "Crypto",
            lastSnapshot: snap,
            alternatives: [],
          };
        }
      }
    } catch (err) {
      console.warn("[market] resolveMarket DB lookup failed, falling back:", (err as Error).message);
    }
  }

  const staticInst = instrumentById(clean);
  if (staticInst) {
    const id: MarketIdentity = {
      marketId: staticInst.id,
      assetId: staticInst.short,
      base: staticInst.short,
      quote: staticInst.quote,
      name: staticInst.name,
      category: staticInst.assetClass === "METAL" ? "Metals" : COINS.find((c) => c.symbol === staticInst.short)?.category ?? null,
      region: "GLOBAL",
      provider: staticInst.source,
      sourceSymbol: staticInst.sourceSymbol,
      venue: staticInst.venue,
      venueName: staticInst.venueName,
      assetClass: staticInst.assetClass,
      tickSize: staticInst.tickSize,
      iconUrl: staticInst.assetClass === "CRYPTO" ? `/coins/${staticInst.short.toLowerCase()}.svg` : null,
      inCatalogue: true,
      snapshotAvailable: true,
      historyAvailable: true,
      streamCoverage: "unknown",
    };
    return {
      identity: id,
      activeProvider: staticInst.source,
      sourceSymbol: staticInst.sourceSymbol,
      venue: staticInst.venue,
      venueName: staticInst.venueName,
      lastSnapshot: null,
      alternatives: [],
    };
  }

  const stripped = clean.includes(":") ? clean.split(":")[1] : clean;
  if (clean.startsWith("CRYPTO:") || clean.startsWith("DELTA:") || /^[A-Z0-9]{2,15}-[A-Z]{2,5}$/.test(stripped) || stripped.endsWith("USDT") || stripped.endsWith("USD")) {
    const sourceSymbol = toDeltaSymbol(clean);
    const quote = sourceSymbol.endsWith("_INR") ? "INR" : "USD";
    const base = sourceSymbol.replace(/_INR$|USD$/, "") || sourceSymbol;
    const coin = COINS.find((c) => c.symbol === base);
    const marketId = `CRYPTO:${sourceSymbol}`;
    return {
      identity: {
        marketId,
        assetId: base,
        base,
        quote,
        name: coin?.name ?? base,
        category: coin?.category ?? null,
        region: "US",
        provider: "delta",
        sourceSymbol,
        venue: "CRYPTO",
        venueName: "Crypto",
        assetClass: "CRYPTO",
        tickSize: 0.01,
        iconUrl: coin?.icon ?? null,
        inCatalogue: true,
        snapshotAvailable: true,
        historyAvailable: true,
        streamCoverage: "unknown",
      },
      activeProvider: "delta",
      sourceSymbol,
      venue: "CRYPTO",
      venueName: "Crypto",
      lastSnapshot: null,
      alternatives: [],
    };
  }

  const coin = COINS.find((c) => c.symbol === clean || c.pair === clean);
  if (coin) return resolveMarket(coin.chartId);
  return null;
}

export interface CatalogueQueryOptions {
  userId?: number;
  provider?: CryptoProviderId;
  q?: string;
  page?: number;
  pageSize?: number;
  filter?: string;
  sort?: string;
  dir?: "asc" | "desc";
  quote?: string;
  region?: string;
}

export async function queryMarketCatalogue(opts: CatalogueQueryOptions = {}): Promise<MarketCataloguePage> {
  const quote = (opts.quote || "USD").trim().toUpperCase();
  const region = (opts.region || "US").trim().toUpperCase();
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.min(100, Math.max(5, Math.floor(opts.pageSize ?? 25)));
  const q = (opts.q || "").trim();
  const filter = (opts.filter || "all").trim();
  const sort = (opts.sort || "rank").trim();
  const dir: "asc" | "desc" = opts.dir === "asc" || opts.dir === "desc" ? opts.dir : sort === "rank" || sort === "name" ? "asc" : "desc";

  const pool = getPool();
  const [watchlist, trades] =
    pool && opts.userId ? await Promise.all([listWatchlist(pool, opts.userId), listTrades(pool, opts.userId)]) : [[], []];

  const watchedSet = new Set<string>(watchlist.map((w) => w.toUpperCase()));
  const heldSet = new Set<string>(computePositions(trades).filter((p) => p.qty > 0).map((p) => p.symbol.toUpperCase()));

  if (pool) {
    await ensureBaselineCatalogue(pool);
    const cov = await getCatalogueCoverage(pool, "delta", region, quote);
    if (cov.discoveredCount <= COINS.length) {
      try {
        await refreshCryptoCatalogue({ quote, region });
      } catch (err) {
        console.warn("[market] initial catalogue refresh failed:", (err as Error).message);
      }
    }

    const where: string[] = [
      "m.in_catalogue = true",
      "p.enabled = true",
      "p.provider = 'delta'",
      "m.region = $1",
      "m.quote_currency = $2",
    ];
    const params: unknown[] = [region, quote];
    let idx = 3;

    if (q) {
      where.push(`(m.base_symbol ILIKE $${idx} OR m.name ILIKE $${idx} OR m.market_id ILIKE $${idx} OR p.source_symbol ILIKE $${idx})`);
      params.push(`%${q}%`);
      idx += 1;
    }

    if (filter === "watched") {
      const watchArr = Array.from(watchedSet);
      if (!watchArr.length) {
        return {
          rows: [],
          total: 0,
          page,
          pageSize,
          totalPages: 1,
          coverage: await getCatalogueCoverage(pool, "delta", region, quote),
          pricesLoaded: true,
        };
      }
      where.push(
        `(m.market_id = ANY($${idx}::text[]) OR p.source_symbol = ANY($${idx}::text[]) OR (m.base_symbol || 'USDT') = ANY($${idx}::text[]))`,
      );
      params.push(watchArr);
      idx += 1;
    } else if (filter === "held") {
      const heldArr = Array.from(heldSet);
      if (!heldArr.length) {
        return {
          rows: [],
          total: 0,
          page,
          pageSize,
          totalPages: 1,
          coverage: await getCatalogueCoverage(pool, "delta", region, quote),
          pricesLoaded: true,
        };
      }
      where.push(`((m.base_symbol || 'USDT') = ANY($${idx}::text[]) OR p.source_symbol = ANY($${idx}::text[]) OR m.market_id = ANY($${idx}::text[]))`);
      params.push(heldArr);
      idx += 1;
    } else if (filter === "streamable") {
      where.push(`m.stream_coverage = 'verified'`);
    } else if (filter !== "all") {
      where.push(`m.category = $${idx++}`);
      params.push(filter);
    }

    const sortDir = dir === "asc" ? "ASC" : "DESC";
    const orderExpr =
      sort === "name"
        ? `m.name ${sortDir}`
        : sort === "price"
          ? `((m.last_snapshot->>'price')::double precision) ${sortDir} NULLS LAST`
          : sort === "change"
            ? `((m.last_snapshot->>'changePct')::double precision) ${sortDir} NULLS LAST`
            : sort === "volume"
              ? `((m.last_snapshot->>'volume24h')::double precision) ${sortDir} NULLS LAST`
              : sort === "marketCap"
                ? `m.market_cap ${sortDir} NULLS LAST`
                : `m.rank ${sortDir} NULLS LAST, m.market_cap DESC NULLS LAST`;

    const whereSql = where.join(" AND ");
    const countRes = await pool.query<{ total: string }>(
      `SELECT count(*)::text AS total
       FROM market_instruments m
       JOIN market_provider_mappings p ON p.market_id = m.market_id
       WHERE ${whereSql}`,
      params,
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;

    const listRes = await pool.query<DbMarketRow>(
      `SELECT m.market_id, m.asset_id, m.base_symbol, m.quote_currency, m.name, m.category,
              m.region, m.asset_class, m.tick_size, m.icon_url, m.market_cap, m.rank,
              m.in_catalogue, m.snapshot_available, m.history_available, m.stream_coverage,
              m.last_snapshot, m.snapshot_at,
              p.provider, p.source_symbol, p.venue, p.venue_name
       FROM market_instruments m
       JOIN market_provider_mappings p ON p.market_id = m.market_id
       WHERE ${whereSql}
       ORDER BY ${orderExpr}, m.market_id ASC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, pageSize, offset],
    );

    const rows = await hydrateVisibleSnapshots(pool, listRes.rows, watchedSet, heldSet);
    const updatedCov = await getCatalogueCoverage(pool, "delta", region, quote);
    return {
      rows,
      total,
      page: safePage,
      pageSize,
      totalPages,
      coverage: updatedCov,
      pricesLoaded: rows.some((r) => r.price !== null),
    };
  }

  const fallbackCoins = COINS.map((c, i): MarketCatalogueRow => ({
    marketId: c.chartId,
    assetId: c.symbol,
    base: c.symbol,
    quote: "USD",
    name: c.name,
    category: c.category,
    region: "US",
    provider: "delta",
    sourceSymbol: c.pair,
    venue: "CRYPTO",
    venueName: "Crypto",
    assetClass: "CRYPTO",
    tickSize: 0.01,
    iconUrl: c.icon,
    inCatalogue: true,
    snapshotAvailable: false,
    historyAvailable: true,
    streamCoverage: "unknown",
    price: null,
    changePct: null,
    high24h: null,
    low24h: null,
    volume24h: null,
    volumeUnit: "USD",
    marketCap: 1_000_000_000 - i,
    upstreamTs: null,
    receiptTs: null,
    availability: "unavailable",
    stale: false,
    held: heldSet.has(c.pair) || heldSet.has(`${c.symbol}USDT`),
    watched: watchedSet.has(c.chartId) || watchedSet.has(c.pair) || watchedSet.has(`${c.symbol}USDT`),
    chartable: true,
  }));
  return {
    rows: fallbackCoins,
    total: fallbackCoins.length,
    page: 1,
    pageSize,
    totalPages: 1,
    coverage: await getCatalogueCoverage(null, "delta", region, quote),
    pricesLoaded: false,
  };
}

async function hydrateVisibleSnapshots(
  pool: Pool,
  dbRows: DbMarketRow[],
  watchedSet: Set<string>,
  heldSet: Set<string>,
): Promise<MarketCatalogueRow[]> {
  const now = Date.now();
  const staleSymbols: string[] = [];
  const rowBySource = new Map<string, DbMarketRow>();

  for (const r of dbRows) {
    const src = r.source_symbol ?? r.market_id;
    rowBySource.set(src, r);
    const live = liveFeed.getLatestTick(r.market_id);
    if (live && now - live.receiptTs < VISIBLE_SNAPSHOT_TTL_MS) continue;
    const snapAt = r.snapshot_at ? r.snapshot_at.getTime() : 0;
    if (!r.last_snapshot || now - snapAt > VISIBLE_SNAPSHOT_TTL_MS) {
      staleSymbols.push(src);
    }
  }

  const freshQuotes = new Map<string, NormalizedQuote>();
  if (staleSymbols.length > 0) {
    try {
      const fetched = (await fetchDeltaQuotes(staleSymbols)).map((q) => ({
        marketId: rowBySource.get(q.sourceSymbol)?.market_id ?? `CRYPTO:${q.sourceSymbol}`,
        base: q.base,
        quote: q.quote,
        provider: "delta" as const,
        sourceSymbol: q.sourceSymbol,
        price: q.price,
        changePct: q.changePct,
        high24h: q.high24h,
        low24h: q.low24h,
        volume24h: q.volume24h,
        volumeUnit: q.volumeUnit,
        upstreamTs: q.upstreamTs,
        receiptTs: q.receiptTs,
        availability: "snapshot" as const,
        stale: false,
      }));
      for (const q of fetched) freshQuotes.set(q.sourceSymbol, q);

      if (fetched.length > 0) {
        const ids = fetched.map((f) => f.marketId);
        const snaps = fetched.map((f) => JSON.stringify(f));
        await pool
          .query(
            `UPDATE market_instruments AS m SET
               snapshot_available = true,
               last_snapshot = t.snap::jsonb,
               snapshot_at = now(),
               updated_at = now()
             FROM unnest($1::text[], $2::text[]) AS t(id, snap)
             WHERE m.market_id = t.id`,
            [ids, snaps],
          )
          .catch(() => undefined);
      }
    } catch {
      /* keep cached snapshot if upstream quote batch fails */
    }
  }

  return dbRows.map((r) => {
    const src = r.source_symbol ?? r.market_id;
    const live = liveFeed.getLatestTick(r.market_id);
    const fresh = freshQuotes.get(src);
    const cached = parseSnapshot(
      r.last_snapshot,
      {
        marketId: r.market_id,
        base: r.base_symbol,
        quote: r.quote_currency,
        provider: "delta",
        sourceSymbol: src,
      },
      r.snapshot_at,
    );

    const best =
      live && (!fresh || live.receiptTs >= fresh.receiptTs)
        ? {
            price: live.price,
            changePct: live.changePct,
            high24h: live.high24h,
            low24h: live.low24h,
            volume24h: live.volume24h,
            upstreamTs: live.upstreamTs,
            receiptTs: live.receiptTs,
            availability: live.availability,
            stale: live.stale,
          }
        : fresh ?? cached;

    const legacyPair = `${r.base_symbol}USDT`;
    return {
      ...rowToIdentity(r, "delta"),
      snapshotAvailable: r.snapshot_available || Boolean(best?.price),
      price: best?.price ?? null,
      changePct: best?.changePct ?? null,
      high24h: best?.high24h ?? null,
      low24h: best?.low24h ?? null,
      volume24h: best?.volume24h ?? null,
      volumeUnit: r.quote_currency,
      marketCap: r.market_cap,
      upstreamTs: best?.upstreamTs ?? null,
      receiptTs: best?.receiptTs ?? null,
      availability: best?.availability ?? "unavailable",
      stale: best?.stale ?? false,
      held: heldSet.has(legacyPair) || heldSet.has(src) || heldSet.has(r.market_id),
      watched: watchedSet.has(r.market_id) || watchedSet.has(src) || watchedSet.has(legacyPair),
      chartable: true,
    };
  });
}
