/**
 * Resolve any chart URL / API instrument parameter (CRYPTO:BTCUSD, OANDA:XAUUSD,
 * short names like "btc", or legacy aliases CRYPTO:BTC-USD / BINANCE:BTCUSDT) through the catalogue.
 */
import { findInstrument, type Instrument } from "@/lib/gochart/instruments";
import { resolveMarket } from "./catalogue";
import { resolvedToInstrument, type ResolvedMarket } from "./provider";

export async function resolveChartInstrument(idOrAlias: string): Promise<{
  instrument: Instrument | null;
  resolved: ResolvedMarket | null;
}> {
  const resolved = await resolveMarket(idOrAlias);
  if (resolved) {
    return {
      instrument: resolvedToInstrument(resolved),
      resolved,
    };
  }
  const fallback = findInstrument(idOrAlias) ?? null;
  return { instrument: fallback, resolved: null };
}
