/**
 * Postgres integration tests for Delta Exchange market catalogue, atomic cutover, and legacy aliases.
 * Runs against TEST_DATABASE_URL when set (skipped otherwise).
 */
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { migrate, MIGRATIONS } from "@/server/db/migrate";
import { ensureBaselineCatalogue, publishDeltaCatalogue, resolveMarket } from "@/server/market/catalogue";
import type { DeltaCatalogueResult } from "@/server/market/delta";

const url = process.env.TEST_DATABASE_URL?.trim();
const suite = url ? describe : describe.skip;

let pool: Pool | undefined;
if (url) pool = new Pool({ connectionString: url });

afterAll(async () => {
  await pool?.end();
});

suite("Postgres market catalogue & aliases", () => {
  beforeEach(async () => {
    await pool!.query(
      `DROP TABLE IF EXISTS market_aliases, market_provider_mappings, market_instruments, market_assets, market_catalogue_runs, schema_migrations CASCADE`,
    );
    await migrate(pool!, MIGRATIONS);
    await ensureBaselineCatalogue(pool!);
  });

  it("publishes Delta Exchange catalogue atomically and preserves prior catalogue on drop", async () => {
    const first: DeltaCatalogueResult = {
      provider: "delta",
      region: "US",
      quote: "USD",
      reportedTotal: 2,
      complete: true,
      items: [
        {
          sourceSymbol: "BTCUSD",
          base: "BTC",
          quote: "USD",
          name: "Bitcoin",
          contractType: "perpetual_futures",
          tickSize: 0.5,
          iconUrl: null,
          price: 48000,
          changePct: 2.1,
          high24h: 48500,
          low24h: 47000,
          volume24h: 20e9,
          turnoverUsd: 20e9,
          fundingRate: 0.01,
          oiValueUsd: 500e6,
          sortPriority: 1,
          upstreamTs: Date.now(),
          receiptTs: Date.now(),
          snapshotAvailable: true,
        },
        {
          sourceSymbol: "ETHUSD",
          base: "ETH",
          quote: "USD",
          name: "Ethereum",
          contractType: "perpetual_futures",
          tickSize: 0.05,
          iconUrl: null,
          price: 2500,
          changePct: 1.0,
          high24h: 2550,
          low24h: 2450,
          volume24h: 10e9,
          turnoverUsd: 10e9,
          fundingRate: 0.01,
          oiValueUsd: 200e6,
          sortPriority: 2,
          upstreamTs: Date.now(),
          receiptTs: Date.now(),
          snapshotAvailable: true,
        },
      ],
    };
    const stats = await publishDeltaCatalogue(pool!, first);
    expect(stats.discoveredCount).toBeGreaterThanOrEqual(2);

    await expect(
      publishDeltaCatalogue(pool!, { ...first, reportedTotal: 0, items: [], complete: false }),
    ).rejects.toThrow(/Refused catalogue cutover/);

    const { rows } = await pool!.query<{ cnt: string }>(
      "SELECT count(*)::text AS cnt FROM market_instruments WHERE market_id LIKE 'CRYPTO:%' AND in_catalogue = true",
    );
    expect(Number(rows[0].cnt)).toBeGreaterThanOrEqual(2);
  });

  it("resolves CRYPTO:BTCUSD, short aliases, and legacy identifiers to Delta Exchange", async () => {
    const sample: DeltaCatalogueResult = {
      provider: "delta",
      region: "US",
      quote: "USD",
      reportedTotal: 1,
      complete: true,
      items: [
        {
          sourceSymbol: "BTCUSD",
          base: "BTC",
          quote: "USD",
          name: "Bitcoin",
          contractType: "perpetual_futures",
          tickSize: 0.5,
          iconUrl: null,
          price: 48000,
          changePct: 2.1,
          high24h: 48500,
          low24h: 47000,
          volume24h: 20e9,
          turnoverUsd: 20e9,
          fundingRate: 0.01,
          oiValueUsd: 500e6,
          sortPriority: 1,
          upstreamTs: Date.now(),
          receiptTs: Date.now(),
          snapshotAvailable: true,
        },
      ],
    };
    await publishDeltaCatalogue(pool!, sample);

    const onDelta = await resolveMarket("CRYPTO:BTCUSD");
    expect(onDelta?.activeProvider).toBe("delta");
    expect(onDelta?.sourceSymbol).toBe("BTCUSD");

    const dashLegacy = await resolveMarket("CRYPTO:BTC-USD");
    expect(dashLegacy?.identity.marketId).toBe("CRYPTO:BTCUSD");
    expect(dashLegacy?.activeProvider).toBe("delta");

    const binanceLegacy = await resolveMarket("BINANCE:BTCUSDT");
    expect(binanceLegacy?.identity.marketId).toBe("CRYPTO:BTCUSD");
    expect(binanceLegacy?.activeProvider).toBe("delta");

    expect((await resolveMarket("BTC"))?.identity.marketId).toBe("CRYPTO:BTCUSD");
  });
});
