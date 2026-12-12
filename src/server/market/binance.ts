/**
 * Binance spot klines for the history API (public market data, no key).
 *
 * data-api.binance.vision is Binance's market-data-only host; api.binance.com is tried when it
 * fails (it is geo-blocked in some regions, this server's included). The host that answered last
 * is tried first next time. A request returns at most 1000 klines, so longer asks page backwards.
 */
import { type Candle, cleanCandles, fetchWithTimeout, SourceUnavailable } from "./candles";

export const BINANCE_REST_HOSTS = ["https://data-api.binance.vision", "https://api.binance.com"];
export const BINANCE_PAGE_LIMIT = 1000;

let preferredHost = 0;

/** A Binance kline row ([openTime, open, high, low, close, volume, ...]) as a candle. */
export function klineToCandle(row: unknown): Candle | null {
  if (!Array.isArray(row) || row.length < 6) return null;
  const candle = {
    time: Math.floor(Number(row[0]) / 1000),
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[5]),
  };
  return [candle.time, candle.open, candle.high, candle.low, candle.close].every(Number.isFinite) ? candle : null;
}

type Fetcher = (url: string) => Promise<Response>;

/** GET a Binance REST path (e.g. "/api/v3/ticker/24hr?…"), trying each host in turn. */
export function binanceGet(path: string, fetcher: Fetcher = (url) => fetchWithTimeout(url)): Promise<unknown> {
  return getJson(path, fetcher);
}

async function getJson(path: string, fetcher: Fetcher): Promise<unknown> {
  let lastError = "";
  for (let n = 0; n < BINANCE_REST_HOSTS.length; n++) {
    const i = (preferredHost + n) % BINANCE_REST_HOSTS.length;
    const host = BINANCE_REST_HOSTS[i];
    try {
      const resp = await fetcher(`${host}${path}`);
      if (resp.ok) {
        preferredHost = i;
        return await resp.json();
      }
      const body = await resp.text().catch(() => "");
      // 4xx other than a regional block (451/403) is our request's fault: another host won't help
      if (resp.status >= 400 && resp.status < 500 && resp.status !== 403 && resp.status !== 451 && resp.status !== 429) {
        throw new SourceUnavailable(`Binance refused the request (${resp.status}): ${body.slice(0, 200)}`, 502);
      }
      lastError = `${host} answered ${resp.status}`;
    } catch (err) {
      if (err instanceof SourceUnavailable) throw err;
      lastError = `${host}: ${(err as Error)?.message || err}`;
    }
  }
  throw new SourceUnavailable(`Binance market data is unreachable (${lastError}).`, 502);
}

/**
 * Up to `limit` klines of `symbol` at `interval`, newest last. With `before` (epoch seconds,
 * exclusive) only klines that opened before it.
 */
export async function fetchBinanceKlines(
  symbol: string,
  interval: string,
  limit: number,
  before: number | null = null,
  fetcher: Fetcher = (url) => fetchWithTimeout(url),
): Promise<Candle[]> {
  const out: Candle[] = [];
  let endTime = before !== null ? before * 1000 - 1 : null;
  while (out.length < limit) {
    const want = Math.min(BINANCE_PAGE_LIMIT, limit - out.length);
    const params = new URLSearchParams({ symbol, interval, limit: String(want) });
    if (endTime !== null) params.set("endTime", String(endTime));
    const requestedAt = Date.now();
    const rows = await getJson(`/api/v3/klines?${params}`, fetcher);
    const page: Candle[] = [];
    for (const row of Array.isArray(rows) ? rows : []) {
      const candle = klineToCandle(row);
      if (!candle) continue;
      // A cached snapshot fetched before the close stays provisional after the clock advances.
      const closeAt = Number(row[6]);
      if (Number.isFinite(closeAt) && closeAt >= requestedAt) candle.complete = false;
      page.push(candle);
    }
    if (!page.length) break;
    out.unshift(...page);
    if (page.length < want) break; // the start of the market's history
    endTime = page[0].time * 1000 - 1;
  }
  const clean = cleanCandles(out);
  return before !== null ? clean.filter((c) => c.time < before) : clean;
}
