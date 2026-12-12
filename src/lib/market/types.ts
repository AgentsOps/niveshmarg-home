/**
 * Shared types for the multi-provider crypto & metals market boundary.
 * Used by both server adapters (src/server/market/) and browser views (Markets, Watchlist, TickerTape, GoCharting).
 */

export type MarketProviderId = "delta" | "oanda";
export type CryptoProviderId = "delta";

export type DataAvailability = "live" | "snapshot" | "stale" | "unavailable";

export type StreamCoverage = "unknown" | "verified" | "snapshot_only" | "unavailable";

export interface MarketIdentity {
  /** App-owned stable market ID, e.g. "CRYPTO:BTCUSD", "OANDA:XAUUSD". */
  marketId: string;
  /** Asset symbol, e.g. "BTC", "ETH", "XAU". */
  assetId: string;
  base: string;
  quote: string;
  name: string;
  category: string | null;
  region: string;
  provider: MarketProviderId;
  /** Provider-native symbol, e.g. "BTCUSD", "XAU_USD". */
  sourceSymbol: string;
  venue: string;
  venueName: string;
  assetClass: "CRYPTO" | "METAL";
  tickSize: number | null;
  iconUrl: string | null;
  /** True when the market exists in the latest published catalogue for the active provider. */
  inCatalogue: boolean;
  snapshotAvailable: boolean;
  historyAvailable: boolean;
  streamCoverage: StreamCoverage;
}

export interface NormalizedQuote {
  marketId: string;
  base: string;
  quote: string;
  provider: MarketProviderId;
  sourceSymbol: string;
  price: number | null;
  changePct: number | null;
  high24h: number | null;
  low24h: number | null;
  /** 24-hour volume in the stated volumeUnit (not exchange trade size). */
  volume24h: number | null;
  volumeUnit: string;
  /** Upstream event/quote timestamp in UTC epoch milliseconds, or null when unavailable. */
  upstreamTs: number | null;
  /** Server receipt timestamp in UTC epoch milliseconds. */
  receiptTs: number;
  availability: DataAvailability;
  stale: boolean;
}

export interface MarketCatalogueRow extends MarketIdentity {
  price: number | null;
  changePct: number | null;
  high24h: number | null;
  low24h: number | null;
  volume24h: number | null;
  volumeUnit: string;
  marketCap: number | null;
  upstreamTs: number | null;
  receiptTs: number | null;
  availability: DataAvailability;
  stale: boolean;
  held: boolean;
  watched: boolean;
  /** Whether /go/chart can open this market. */
  chartable: boolean;
}

export interface CatalogueCoverageStats {
  provider: CryptoProviderId;
  region: string;
  quote: string;
  reportedTotal: number | null;
  discoveredCount: number;
  snapshotCount: number;
  historyCount: number;
  streamVerifiedCount: number;
  lastRefreshAt: number | null;
  lastRunStatus: string | null;
}

export interface MarketCataloguePage {
  rows: MarketCatalogueRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  coverage: CatalogueCoverageStats;
  pricesLoaded: boolean;
}

export interface StreamQuoteEvent {
  marketId: string;
  provider: MarketProviderId;
  sourceSymbol: string;
  quote: string;
  price: number;
  changePct: number | null;
  high24h: number | null;
  low24h: number | null;
  volume24h: number | null;
  upstreamTs: number;
  receiptTs: number;
  availability: DataAvailability;
  stale: boolean;
  snapshot?: boolean;
}
