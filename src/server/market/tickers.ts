/**
 * 24-hour market data for the ticker tape and portfolio valuation, backed by Delta Exchange.
 */
import { COINS } from "@/lib/crypto/coins";
import type { DataAvailability, MarketProviderId } from "@/lib/market/types";
import { queryMarketCatalogue } from "./catalogue";
import { fetchDeltaCandles, fetchDeltaQuotes } from "./delta";

export interface MarketTicker {
  pair: string;
  price: number;
  /** Change over the last 24 hours, in percent. */
  changePct: number;
  high: number;
  low: number;
  /** Quote volume over 24 hours. */
  volume: number;
  /** Hourly closes over the last 24 hours, oldest first. */
  spark: number[];
  marketId?: string;
  symbol?: string;
  name?: string;
  quote?: string;
  provider?: MarketProviderId;
  sourceSymbol?: string;
  iconUrl?: string | null;
  upstreamTs?: number | null;
  receiptTs?: number;
  availability?: DataAvailability;
  stale?: boolean;
}

const TTL_MS = 60_000;
let cache: { at: number; data: Promise<MarketTicker[]> } | null = null;
let tapeCache: { at: number; data: Promise<MarketTicker[]> } | null = null;

async function loadFromDelta(pairs: string[], now = Date.now()): Promise<MarketTicker[]> {
  const [quotes, sparks] = await Promise.all([
    fetchDeltaQuotes(pairs),
    Promise.all(
      pairs.map((p) =>
        fetchDeltaCandles(p, "1h", 24)
          .then((c) => c.map((x) => x.close))
          .catch(() => [] as number[]),
      ),
    ),
  ]);
  const bySym = new Map(quotes.map((q) => [q.sourceSymbol, q]));
  return pairs.flatMap((p, i) => {
    const q = bySym.get(p);
    if (!q || !(q.price > 0)) return [];
    const coin = COINS.find((c) => c.pair === p);
    return [{
      pair: p,
      marketId: `CRYPTO:${p}`,
      symbol: coin?.symbol ?? q.base,
      name: coin?.name ?? q.base,
      quote: q.quote,
      provider: "delta" as const,
      sourceSymbol: p,
      iconUrl: coin?.icon ?? null,
      price: q.price,
      changePct: q.changePct ?? 0,
      high: q.high24h ?? q.price,
      low: q.low24h ?? q.price,
      volume: q.volume24h ?? 0,
      spark: sparks[i],
      upstreamTs: q.upstreamTs,
      receiptTs: q.receiptTs ?? now,
      availability: "snapshot" as const,
      stale: false,
    }];
  });
}

/** The dashboard coins' Delta Exchange USD tickers, in COINS order (also used by portfolio valuation). */
export function getMarketTickers(now = Date.now()): Promise<MarketTicker[]> {
  if (cache && now - cache.at < TTL_MS) return cache.data;
  const data = loadFromDelta(COINS.map((c) => c.pair), now).catch((err) => {
    console.warn("[market] Delta tickers unavailable:", (err as Error).message);
    cache = null;
    return [];
  });
  cache = { at: now, data };
  return data;
}

/** Top 10 USD crypto markets from Delta Exchange for the TickerTape. */
export function getActiveTickerTape(now = Date.now()): Promise<MarketTicker[]> {
  if (tapeCache && now - tapeCache.at < TTL_MS) return tapeCache.data;
  const data = (async (): Promise<MarketTicker[]> => {
    const page = await queryMarketCatalogue({ provider: "delta", page: 1, pageSize: 15, sort: "rank", dir: "asc" }).catch(() => null);
    const top = (page?.rows ?? []).filter((r) => r.price !== null && r.price > 0).slice(0, 10);
    if (!top.length) return getMarketTickers(now);
    const sparks = await Promise.all(
      top.map((r) =>
        fetchDeltaCandles(r.sourceSymbol, "1h", 24)
          .then((c) => c.map((x) => x.close))
          .catch(() => [] as number[]),
      ),
    );
    return top.map((r, i): MarketTicker => ({
      pair: r.marketId,
      marketId: r.marketId,
      symbol: r.base,
      name: r.name,
      quote: r.quote,
      provider: "delta",
      sourceSymbol: r.sourceSymbol,
      iconUrl: r.iconUrl,
      price: r.price!,
      changePct: r.changePct ?? 0,
      high: r.high24h ?? r.price!,
      low: r.low24h ?? r.price!,
      volume: r.volume24h ?? 0,
      spark: sparks[i],
      upstreamTs: r.upstreamTs,
      receiptTs: r.receiptTs ?? now,
      availability: r.availability,
      stale: r.stale,
    }));
  })().catch((err) => {
    console.warn("[market] ticker tape unavailable:", (err as Error).message);
    if (tapeCache?.data === data) tapeCache = null;
    return [];
  });
  tapeCache = { at: now, data };
  return data;
}

const WEEK_TTL_MS = 10 * 60_000;
let weekCache: { at: number; data: Promise<Record<string, number[]>> } | null = null;

/** Each dashboard coin's 4-hour closes over the last 7 days from Delta Exchange, oldest first. */
export function getWeekSparks(now = Date.now()): Promise<Record<string, number[]>> {
  if (weekCache && now - weekCache.at < WEEK_TTL_MS) return weekCache.data;
  const data = Promise.all(
    COINS.map((c) =>
      fetchDeltaCandles(c.pair, "4h", 42)
        .then((rows) => rows.map((x) => x.close))
        .catch(() => [] as number[]),
    ),
  ).then((all) => {
    if (all.every((a) => !a.length)) weekCache = null;
    return Object.fromEntries(COINS.map((c, i) => [c.pair, all[i]]));
  });
  weekCache = { at: now, data };
  return data;
}
