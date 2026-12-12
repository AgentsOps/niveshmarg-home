/**
 * 24-hour market data for the dashboard's coins from Binance: price, change, range and volume
 * (one /ticker/24hr call for all of them) and an hourly close line for the last day. Cached for a
 * minute and shared by everyone, so page loads don't each call Binance.
 */
import { COINS } from "@/lib/crypto/coins";
import { binanceGet, fetchBinanceKlines } from "./binance";

export interface MarketTicker {
  pair: string;
  price: number;
  /** Change over the last 24 hours, in percent. */
  changePct: number;
  high: number;
  low: number;
  /** Quote (USDT) volume over 24 hours. */
  volume: number;
  /** Hourly closes over the last 24 hours, oldest first. */
  spark: number[];
}

const TTL_MS = 60_000;
let cache: { at: number; data: Promise<MarketTicker[]> } | null = null;

interface Raw24h {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  highPrice: string;
  lowPrice: string;
  quoteVolume: string;
}

export function parseTicker(raw: Raw24h, spark: number[]): MarketTicker | null {
  const t: MarketTicker = {
    pair: raw.symbol,
    price: Number(raw.lastPrice),
    changePct: Number(raw.priceChangePercent),
    high: Number(raw.highPrice),
    low: Number(raw.lowPrice),
    volume: Number(raw.quoteVolume),
    spark,
  };
  return [t.price, t.changePct, t.high, t.low, t.volume].every(Number.isFinite) && t.price > 0 ? t : null;
}

async function load(pairs: string[]): Promise<MarketTicker[]> {
  const raw = (await binanceGet(`/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(pairs))}`)) as Raw24h[];
  const sparks = await Promise.all(
    pairs.map((p) =>
      fetchBinanceKlines(p, "1h", 24)
        .then((c) => c.map((x) => x.close))
        .catch(() => [] as number[]),
    ),
  );
  const byPair = new Map((Array.isArray(raw) ? raw : []).map((r) => [r.symbol, r]));
  return pairs.flatMap((p, i) => {
    const r = byPair.get(p);
    const t = r ? parseTicker(r, sparks[i]) : null;
    return t ? [t] : [];
  });
}

/** The dashboard coins' tickers, in COINS order. Empty when Binance can't be reached. */
export function getMarketTickers(now = Date.now()): Promise<MarketTicker[]> {
  if (cache && now - cache.at < TTL_MS) return cache.data;
  const data = load(COINS.map((c) => c.pair)).catch((err) => {
    console.warn("[market] tickers unavailable:", (err as Error).message);
    cache = null; // try again on the next request
    return [];
  });
  cache = { at: now, data };
  return data;
}

const WEEK_TTL_MS = 10 * 60_000;
let weekCache: { at: number; data: Promise<Record<string, number[]>> } | null = null;

/** Each dashboard coin's 4-hour closes over the last 7 days, oldest first (the watchlist's trend line). */
export function getWeekSparks(now = Date.now()): Promise<Record<string, number[]>> {
  if (weekCache && now - weekCache.at < WEEK_TTL_MS) return weekCache.data;
  const data = Promise.all(
    COINS.map((c) =>
      fetchBinanceKlines(c.pair, "4h", 42)
        .then((rows) => rows.map((x) => x.close))
        .catch(() => [] as number[]),
    ),
  ).then((all) => {
    if (all.every((a) => !a.length)) weekCache = null; // nothing came back: try again next time
    return Object.fromEntries(COINS.map((c, i) => [c.pair, all[i]]));
  });
  weekCache = { at: now, data };
  return data;
}
