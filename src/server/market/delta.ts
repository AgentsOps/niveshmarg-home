/**
 * Delta Exchange India public market-data client (pure Next.js / Node.js, no Python sidecar).
 *
 * Uses keyless public endpoints:
 * - Product catalogue: GET /v2/products (USD perpetual futures & spot)
 * - 24h market tickers: GET /v2/tickers (prices, 24h change, turnover, funding rate, open interest)
 * - Candle history: GET /v2/history/candles (1m, 5m, 15m, 30m, 1h, 4h, 1d, 1w)
 */
import dns from "node:dns";
import { Agent, EnvHttpProxyAgent } from "undici";
import { type Candle, cleanCandles, fetchWithTimeout, SourceUnavailable, timeframeSeconds } from "./candles";

export const DELTA_REST_BASE = "https://api.india.delta.exchange/v2";
export const DELTA_WS_URL = "wss://socket.india.delta.exchange";

const UA = "Mozilla/5.0";
const MAX_CONCURRENT_DELTA = 6;

let inFlightDelta = 0;
const deltaQueue: Array<() => void> = [];
async function withDeltaSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (inFlightDelta >= MAX_CONCURRENT_DELTA) {
    await new Promise<void>((resolve) => deltaQueue.push(resolve));
  }
  inFlightDelta += 1;
  try {
    return await fn();
  } finally {
    inFlightDelta -= 1;
    const next = deltaQueue.shift();
    if (next) next();
  }
}

type LookupFn = (
  hostname: string,
  opts: { family?: number; all?: boolean } | number | undefined,
  cb: (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void,
) => void;

// Alpine/musl getaddrinfo can return EAI_AGAIN on CNAME/AAAA queries; force IPv4 and fall back to c-ares resolve4.
const ipv4Lookup: LookupFn = (hostname, opts, cb) => {
  const options = typeof opts === "function" ? {} : typeof opts === "number" ? { family: opts } : opts || {};
  const callback = typeof opts === "function" ? (opts as unknown as Parameters<LookupFn>[2]) : cb;
  dns.lookup(hostname, { ...options, family: 4 }, (err, address, family) => {
    if (!err) return callback(null, address, family);
    dns.resolve4(hostname, (rErr, addrs) => {
      if (rErr || !addrs?.length) return callback(err, "");
      if (options.all) {
        return callback(null, addrs.map((addr) => ({ address: addr, family: 4 })));
      }
      return callback(null, addrs[0], 4);
    });
  });
};

const gDispatcher = globalThis as unknown as { __nmDeltaDispatcher?: Agent | EnvHttpProxyAgent };
export function deltaDispatcher(): Agent | EnvHttpProxyAgent {
  if (gDispatcher.__nmDeltaDispatcher) return gDispatcher.__nmDeltaDispatcher;
  if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY || process.env.https_proxy || process.env.http_proxy) {
    return (gDispatcher.__nmDeltaDispatcher = new EnvHttpProxyAgent());
  }
  return (gDispatcher.__nmDeltaDispatcher = new Agent({ connect: { lookup: ipv4Lookup as never } }));
}

const RESOLUTIONS: Record<string, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "30m": "30m",
  "1h": "1h",
  "4h": "4h",
  "1d": "1d",
  "1w": "1w",
};

// One Delta /history/candles call returns at most ~2000 bars
const HISTORY_CHUNK_DAYS: Record<string, number> = {
  "1m": 1,
  "5m": 6,
  "15m": 20,
  "30m": 41,
  "1h": 83,
  "4h": 333,
  "1d": 1800,
  "1w": 3650,
};

export interface DeltaCatalogueItem {
  sourceSymbol: string;
  base: string;
  quote: string;
  name: string;
  contractType: string;
  tickSize: number | null;
  iconUrl: string | null;
  price: number | null;
  changePct: number | null;
  high24h: number | null;
  low24h: number | null;
  volume24h: number | null;
  turnoverUsd: number | null;
  fundingRate: number | null;
  oiValueUsd: number | null;
  sortPriority: number;
  upstreamTs: number | null;
  receiptTs: number;
  snapshotAvailable: boolean;
}

export interface DeltaCatalogueResult {
  provider: "delta";
  region: string;
  quote: string;
  reportedTotal: number | null;
  complete: boolean;
  items: DeltaCatalogueItem[];
}

export interface DeltaTickerSnapshot {
  sourceSymbol: string;
  base: string;
  quote: string;
  price: number;
  changePct: number | null;
  high24h: number | null;
  low24h: number | null;
  volume24h: number | null;
  volumeUnit: string;
  fundingRate: number | null;
  oiValueUsd: number | null;
  oiChange6h: number | null;
  bestBid: number | null;
  bestAsk: number | null;
  tickSize: number | null;
  upstreamTs: number | null;
  receiptTs: number;
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const defaultFetcher: Fetcher = (url, init = {}) =>
  fetchWithTimeout(
    url,
    {
      ...init,
      // @ts-expect-error undici dispatcher is supported in Node fetch
      dispatcher: deltaDispatcher(),
    },
    15000,
  );

function finiteNum(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function finitePos(value: unknown): number | null {
  const n = finiteNum(value);
  return n !== null && n > 0 ? n : null;
}

/** Parse a Delta product symbol ("BTCUSD", "BTC_INR") into base and quote. */
export function parseDeltaSymbol(symbol: string, fallbackQuote = "USD"): { base: string; quote: string } {
  const clean = String(symbol || "").trim().toUpperCase();
  if (clean.includes("_")) {
    const [base, quote] = clean.split("_");
    return { base: base || clean, quote: quote || fallbackQuote };
  }
  if (clean.includes("-")) {
    const [base, quote] = clean.split("-");
    return { base: base || clean, quote: quote || fallbackQuote };
  }
  for (const suffix of ["USDT", "USDC", "USD", "INR"]) {
    if (clean.endsWith(suffix) && clean.length > suffix.length) {
      return { base: clean.slice(0, -suffix.length), quote: suffix };
    }
  }
  return { base: clean, quote: fallbackQuote };
}

async function deltaRequest(path: string, fetcher: Fetcher = defaultFetcher): Promise<unknown> {
  return withDeltaSlot(async () => {
    let lastErr = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const resp = await fetcher(`${DELTA_REST_BASE}${path}`, {
          headers: { "User-Agent": UA, Accept: "application/json" },
        });
        if (resp.ok) return await resp.json();
        if ((resp.status === 429 || resp.status >= 500) && attempt < 2) {
          await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
          lastErr = `Delta answered ${resp.status}`;
          continue;
        }
        const body = await resp.text().catch(() => "");
        throw new SourceUnavailable(`Crypto market feed refused the request (${resp.status}): ${body.slice(0, 200)}`, 502);
      } catch (err) {
        if (err instanceof SourceUnavailable) throw err;
        lastErr = (err as Error)?.message || String(err);
        if (attempt < 2) await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
    throw new SourceUnavailable(`Crypto market feed is unreachable (${lastErr}).`, 502);
  });
}

function cleanProductName(rawDesc: string | undefined, base: string, contractType: string): string {
  const desc = String(rawDesc || "").trim();
  if (!desc) return base;
  if (contractType === "perpetual_futures") {
    return desc.replace(/\s+Perpetual.*$/i, "").replace(/\s+Futures$/i, "").trim() || base;
  }
  return desc;
}

/** Normalize one Delta ticker record. */
export function normalizeDeltaTicker(raw: Record<string, unknown>, receiptTs = Date.now()): DeltaTickerSnapshot | null {
  const sourceSymbol = String(raw.symbol || "").trim().toUpperCase();
  if (!sourceSymbol) return null;
  const contractType = String(raw.contract_type || "");
  if (contractType && contractType !== "perpetual_futures" && contractType !== "spot") return null;

  const parsed = parseDeltaSymbol(sourceSymbol);
  const base = String(raw.underlying_asset_symbol || parsed.base || "").trim().toUpperCase();
  const quote = parsed.quote;
  const price = finitePos(raw.close) ?? finitePos(raw.mark_price) ?? finitePos(raw.spot_price);
  if (price === null) return null;

  const open = finitePos(raw.open);
  const rawChange = finiteNum(raw.mark_change_24h) ?? finiteNum(raw.ltp_change_24h);
  const changePct = rawChange !== null ? rawChange : open !== null ? ((price - open) / open) * 100 : null;
  const rawTs = finiteNum(raw.timestamp);
  const upstreamTs = rawTs !== null ? (rawTs > 1e14 ? Math.floor(rawTs / 1000) : Math.floor(rawTs)) : null;
  const quotes = raw.quotes && typeof raw.quotes === "object" ? (raw.quotes as Record<string, unknown>) : {};

  return {
    sourceSymbol,
    base,
    quote,
    price,
    changePct,
    high24h: finitePos(raw.high) ?? finitePos(raw.mark_high_24h),
    low24h: finitePos(raw.low) ?? finitePos(raw.mark_low_24h),
    volume24h: finiteNum(raw.turnover_usd) ?? finiteNum(raw.turnover) ?? finiteNum(raw.volume),
    volumeUnit: quote === "INR" ? "INR" : "USD",
    fundingRate: finiteNum(raw.funding_rate),
    oiValueUsd: finiteNum(raw.oi_value_usd),
    oiChange6h: finiteNum(raw.oi_change_usd_6h),
    bestBid: finitePos(quotes.best_bid),
    bestAsk: finitePos(quotes.best_ask),
    tickSize: finitePos(raw.tick_size),
    upstreamTs,
    receiptTs,
  };
}

/** Fetch all live spot & perpetual tickers in one call. */
export async function fetchDeltaTickers(fetcher: Fetcher = defaultFetcher): Promise<DeltaTickerSnapshot[]> {
  const json = (await deltaRequest("/tickers", fetcher)) as { result?: Array<Record<string, unknown>> };
  const now = Date.now();
  const out: DeltaTickerSnapshot[] = [];
  for (const row of json?.result ?? []) {
    const snap = normalizeDeltaTicker(row, now);
    if (snap) out.push(snap);
  }
  return out;
}

/** Fetch latest ticker snapshots filtered to `sourceSymbols` (or all if small set missing). */
export async function fetchDeltaQuotes(symbols: string[], fetcher: Fetcher = defaultFetcher): Promise<DeltaTickerSnapshot[]> {
  const wanted = new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean));
  if (!wanted.size) return [];
  const all = await fetchDeltaTickers(fetcher);
  return all.filter((t) => wanted.has(t.sourceSymbol));
}

/** Discover all live Delta Exchange crypto markets for `quote` ("USD" perpetuals or "INR" spot). */
export async function fetchDeltaCryptoCatalogue(
  opts: { quote?: string; region?: string; fetcher?: Fetcher } = {},
): Promise<DeltaCatalogueResult> {
  const quote = (opts.quote || "USD").trim().toUpperCase();
  const region = (opts.region || "US").trim().toUpperCase();
  const fetcher = opts.fetcher ?? defaultFetcher;
  const now = Date.now();

  const [prodJson, tickers] = await Promise.all([
    deltaRequest("/products", fetcher) as Promise<{ result?: Array<Record<string, unknown>> }>,
    fetchDeltaTickers(fetcher).catch(() => [] as DeltaTickerSnapshot[]),
  ]);

  const tickerBySym = new Map(tickers.map((t) => [t.sourceSymbol, t]));
  const rawProducts = Array.isArray(prodJson?.result) ? prodJson.result : [];
  const items: DeltaCatalogueItem[] = [];

  for (const p of rawProducts) {
    const state = String(p.state || "").toLowerCase();
    const contractType = String(p.contract_type || "").toLowerCase();
    if (state !== "live") continue;
    if (contractType !== "perpetual_futures" && contractType !== "spot") continue;

    const sourceSymbol = String(p.symbol || "").trim().toUpperCase();
    if (!sourceSymbol) continue;

    const parsed = parseDeltaSymbol(sourceSymbol, quote);
    const quoting = (p.quoting_asset as { symbol?: string } | undefined)?.symbol?.toUpperCase() || parsed.quote;
    if (quoting !== quote) continue;

    const base = (p.underlying_asset as { symbol?: string } | undefined)?.symbol?.toUpperCase() || parsed.base;
    const t = tickerBySym.get(sourceSymbol);
    const sortPriority = finiteNum(p.sort_priority) ?? 999999;

    items.push({
      sourceSymbol,
      base,
      quote,
      name: cleanProductName(p.description as string | undefined, base, contractType),
      contractType,
      tickSize: finitePos(p.tick_size) ?? t?.tickSize ?? null,
      iconUrl: null,
      price: t?.price ?? null,
      changePct: t?.changePct ?? null,
      high24h: t?.high24h ?? null,
      low24h: t?.low24h ?? null,
      volume24h: t?.volume24h ?? null,
      turnoverUsd: t?.volume24h ?? null,
      fundingRate: t?.fundingRate ?? null,
      oiValueUsd: t?.oiValueUsd ?? null,
      sortPriority,
      upstreamTs: t?.upstreamTs ?? null,
      receiptTs: t?.receiptTs ?? now,
      snapshotAvailable: t !== undefined && t.price > 0,
    });
  }

  // Sort by highest 24h turnover first, then Delta's sort_priority, then symbol
  items.sort((a, b) => {
    const turnDiff = (b.turnoverUsd ?? -1) - (a.turnoverUsd ?? -1);
    if (Math.abs(turnDiff) > 1e-6) return turnDiff;
    if (a.sortPriority !== b.sortPriority) return a.sortPriority - b.sortPriority;
    return a.sourceSymbol.localeCompare(b.sourceSymbol);
  });

  return {
    provider: "delta",
    region,
    quote,
    reportedTotal: items.length,
    complete: items.length > 0,
    items,
  };
}

/**
 * Fetch up to `limit` candles for a Delta Exchange symbol at `tf`, oldest first,
 * with `time` in UTC epoch seconds (exclusive `before` when set).
 */
export async function fetchDeltaCandles(
  symbol: string,
  tf: string,
  limit = 1000,
  before: number | null = null,
  fetcher: Fetcher = defaultFetcher,
): Promise<Candle[]> {
  const resolution = RESOLUTIONS[tf];
  if (!resolution) throw new SourceUnavailable(`Unsupported crypto timeframe: ${tf}`, 400);

  const sym = symbol.trim().toUpperCase();
  const targetCount = Math.min(Math.max(Math.floor(limit) || 1000, 1), 5000);
  const step = timeframeSeconds(tf);
  const nowSec = Math.floor(Date.now() / 1000);
  let currEnd = before !== null ? Math.floor(before) - 1 : nowSec;
  const maxPages = Math.min(10, Math.ceil(targetCount / 1500) + 1);
  const chunkDays = HISTORY_CHUNK_DAYS[tf] ?? 30;
  const minSpanSec = Math.max(targetCount * step * 1.25, 3600);
  const targetStart = Math.max(0, currEnd - Math.min(chunkDays * 86400, minSpanSec * maxPages));

  const collected: Candle[] = [];
  for (let page = 0; page < maxPages; page++) {
    const pageStart = Math.max(targetStart, currEnd - chunkDays * 86400);
    if (currEnd <= pageStart) break;
    const qs = new URLSearchParams({
      symbol: sym,
      resolution,
      start: String(pageStart),
      end: String(currEnd),
    });
    const json = (await deltaRequest(`/history/candles?${qs}`, fetcher)) as {
      result?: Array<{ time?: unknown; open?: unknown; high?: unknown; low?: unknown; close?: unknown; volume?: unknown }>;
    };
    const raw = Array.isArray(json?.result) ? json.result : [];
    if (!raw.length) break;

    let minTs = currEnd;
    for (const row of raw) {
      const tRaw = finiteNum(row.time);
      const open = finitePos(row.open);
      const high = finitePos(row.high);
      const low = finitePos(row.low);
      const close = finitePos(row.close);
      if (tRaw === null || open === null || high === null || low === null || close === null) continue;
      const time = Math.floor(tRaw / step) * step;
      if (time < minTs) minTs = time;
      const vol = finiteNum(row.volume);
      collected.push({
        time,
        open,
        high: Math.max(high, open, close),
        low: Math.min(low, open, close),
        close,
        volume: vol !== null && vol >= 0 ? vol : 0,
        complete: time + step <= nowSec,
      });
    }

    if (minTs <= targetStart || collected.length >= targetCount) break;
    currEnd = minTs - 1;
  }

  let candles = cleanCandles(collected);
  if (before !== null) {
    candles = candles.filter((c) => c.time < before);
  }
  return candles.length > targetCount ? candles.slice(-targetCount) : candles;
}
