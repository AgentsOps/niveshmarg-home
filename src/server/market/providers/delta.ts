/**
 * Delta Exchange adapter implementing CryptoMarketAdapter.
 * Normalizes Delta Exchange ticker and candle payloads into the shared market contract.
 */
import type { NormalizedQuote } from "@/lib/market/types";
import { fetchDeltaCandles, fetchDeltaQuotes, type DeltaTickerSnapshot } from "../delta";
import type { CryptoMarketAdapter } from "../provider";

export function normalizeDeltaQuote(raw: DeltaTickerSnapshot, marketId = `CRYPTO:${raw.sourceSymbol}`): NormalizedQuote {
  return {
    marketId,
    base: raw.base,
    quote: raw.quote,
    provider: "delta",
    sourceSymbol: raw.sourceSymbol,
    price: raw.price,
    changePct: raw.changePct,
    high24h: raw.high24h,
    low24h: raw.low24h,
    volume24h: raw.volume24h,
    volumeUnit: raw.volumeUnit,
    upstreamTs: raw.upstreamTs,
    receiptTs: raw.receiptTs,
    availability: "snapshot",
    stale: false,
  };
}

export class DeltaMarketAdapter implements CryptoMarketAdapter {
  readonly id = "delta" as const;

  async fetchQuotes(sourceSymbols: string[]): Promise<NormalizedQuote[]> {
    const rows = await fetchDeltaQuotes(sourceSymbols);
    return rows.map((r) => normalizeDeltaQuote(r));
  }

  fetchCandles(sourceSymbol: string, tf: string, limit: number, before: number | null) {
    return fetchDeltaCandles(sourceSymbol, tf, limit, before);
  }
}

export const deltaMarketAdapter = new DeltaMarketAdapter();
