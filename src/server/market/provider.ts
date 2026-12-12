/**
 * Shared provider boundary for crypto market data (Delta Exchange).
 */
import type { Instrument } from "@/lib/gochart/instruments";
import type { CryptoProviderId, MarketIdentity, MarketProviderId, NormalizedQuote } from "@/lib/market/types";
import type { Candle } from "./candles";

export interface CryptoMarketAdapter {
  readonly id: CryptoProviderId;
  fetchQuotes(sourceSymbols: string[]): Promise<NormalizedQuote[]>;
  fetchCandles(sourceSymbol: string, tf: string, limit: number, before: number | null): Promise<Candle[]>;
}

export interface ResolvedMarket {
  identity: MarketIdentity;
  activeProvider: MarketProviderId | null;
  sourceSymbol: string | null;
  venue: string;
  venueName: string;
  lastSnapshot: NormalizedQuote | null;
  alternatives: MarketIdentity[];
}

export function getCryptoMarketProvider(): CryptoProviderId {
  return "delta";
}

/** Convert a resolved market into the Instrument shape shared by GoCharting & signal pipelines. */
export function resolvedToInstrument(resolved: ResolvedMarket): Instrument | null {
  const { identity, activeProvider, sourceSymbol, venue, venueName } = resolved;
  if (!activeProvider || !sourceSymbol) return null;
  const isMetal = identity.assetClass === "METAL";
  return {
    id: identity.marketId,
    short: identity.base,
    symbol: identity.marketId.includes(":") ? identity.marketId.split(":")[1] : sourceSymbol,
    name: identity.name,
    venue,
    venueName,
    assetClass: identity.assetClass,
    kind: isMetal ? "Spot" : "Crypto",
    tickSize: identity.tickSize ?? 0.01,
    quote: identity.quote,
    source: activeProvider,
    sourceSymbol,
    weekdaysOnly: isMetal,
    feePct: isMetal ? 0.05 : 0.07,
    qtyStep: 0.0001,
    minQty: 0.0001,
    minNotional: 5,
    unit: identity.base,
  };
}
