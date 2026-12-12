/**
 * OANDA v20 spot prices for gold and silver (XAU_USD, XAG_USD): candles for the history API and
 * the pricing stream behind the metals live feed.
 *
 * Needs OANDA_API_TOKEN (a free practice account's token works). OANDA_ENV picks the host:
 * "practice" (default) or "live". OANDA_ACCOUNT_ID is optional: without it the first account the
 * token can see is used for the pricing stream. The token never leaves this server.
 */
import { type Candle, cleanCandles, fetchWithTimeout, SourceUnavailable } from "./candles";

export const OANDA_MAX_COUNT = 5000;

const GRANULARITY: Record<string, string> = { "1m": "M1", "5m": "M5", "15m": "M15", "30m": "M30", "1h": "H1", "4h": "H4", "1d": "D" };

export function oandaGranularity(tf: string): string | null {
  return GRANULARITY[tf] || null;
}

export interface OandaConfig {
  token: string;
  restHost: string;
  streamHost: string;
  accountId: string;
}

export function oandaConfig(env: Record<string, string | undefined> = process.env): OandaConfig | null {
  const token = (env.OANDA_API_TOKEN || "").trim();
  if (!token) return null;
  const live = (env.OANDA_ENV || "practice").trim().toLowerCase() === "live";
  return {
    token,
    restHost: live ? "https://api-fxtrade.oanda.com" : "https://api-fxpractice.oanda.com",
    streamHost: live ? "https://stream-fxtrade.oanda.com" : "https://stream-fxpractice.oanda.com",
    accountId: (env.OANDA_ACCOUNT_ID || "").trim(),
  };
}

export const NO_TOKEN_MESSAGE =
  "Gold and silver prices come from OANDA, and no OANDA API token is set on the server (OANDA_API_TOKEN).";

function requireConfig(): OandaConfig {
  const cfg = oandaConfig();
  if (!cfg) throw new SourceUnavailable(NO_TOKEN_MESSAGE, 503);
  return cfg;
}

function headers(cfg: OandaConfig): Record<string, string> {
  return { Authorization: `Bearer ${cfg.token}`, "Accept-Datetime-Format": "UNIX", Accept: "application/json" };
}

/** One OANDA candle ({ time: "1796972400.000000000", mid: { o, h, l, c }, volume }) as ours. */
export function oandaToCandle(row: unknown): Candle | null {
  const r = row as { time?: unknown; mid?: { o?: unknown; h?: unknown; l?: unknown; c?: unknown }; volume?: unknown; complete?: unknown } | null;
  if (!r || !r.mid) return null;
  const candle: Candle = {
    time: Math.floor(Number(r.time)),
    open: Number(r.mid.o),
    high: Number(r.mid.h),
    low: Number(r.mid.l),
    close: Number(r.mid.c),
    volume: Number(r.volume) || 0, // OANDA's volume is the number of price changes (tick volume)
  };
  if (typeof r.complete === "boolean") candle.complete = r.complete;
  return [candle.time, candle.open, candle.high, candle.low, candle.close].every(Number.isFinite) ? candle : null;
}

async function oandaError(resp: Response): Promise<SourceUnavailable> {
  let message = "";
  try {
    message = String(((await resp.json()) as { errorMessage?: string })?.errorMessage || "");
  } catch {
    message = "";
  }
  if (resp.status === 401) return new SourceUnavailable(`OANDA rejected the API token (401). ${message}`.trim(), 503);
  return new SourceUnavailable(`OANDA answered ${resp.status}. ${message}`.trim(), 502);
}

/** Up to `limit` candles of an OANDA instrument, newest last (the forming one included). */
export async function fetchOandaCandles(instrument: string, tf: string, limit: number, before: number | null = null): Promise<Candle[]> {
  const cfg = requireConfig();
  const granularity = oandaGranularity(tf);
  if (!granularity) throw new SourceUnavailable(`OANDA has no ${tf} candles.`, 400);
  const params = new URLSearchParams({
    price: "M",
    granularity,
    count: String(Math.min(Math.max(limit, 1), OANDA_MAX_COUNT)),
    // Days and 4h bars start at 00:00 UTC, as Binance's do
    dailyAlignment: "0",
    alignmentTimezone: "Etc/UTC",
  });
  if (before !== null) params.set("to", String(before));
  let resp: Response;
  try {
    resp = await fetchWithTimeout(`${cfg.restHost}/v3/instruments/${instrument}/candles?${params}`, { headers: headers(cfg) });
  } catch (err) {
    throw new SourceUnavailable(`OANDA is unreachable (${(err as Error)?.message || err}).`, 502);
  }
  if (!resp.ok) throw await oandaError(resp);
  const data = (await resp.json()) as { candles?: unknown[] };
  const candles = cleanCandles((data.candles || []).map(oandaToCandle).filter((c): c is Candle => c !== null));
  return before !== null ? candles.filter((c) => c.time < before) : candles;
}

let accountPromise: Promise<string> | null = null;

/** The account the pricing stream runs under: OANDA_ACCOUNT_ID, else the token's first account. */
export function oandaAccountId(cfg: OandaConfig): Promise<string> {
  if (cfg.accountId) return Promise.resolve(cfg.accountId);
  if (!accountPromise) {
    accountPromise = (async () => {
      const resp = await fetchWithTimeout(`${cfg.restHost}/v3/accounts`, { headers: headers(cfg) });
      if (!resp.ok) throw await oandaError(resp);
      const data = (await resp.json()) as { accounts?: { id?: string }[] };
      const id = data.accounts?.[0]?.id;
      if (!id) throw new SourceUnavailable("The OANDA token has no account to stream prices under.", 503);
      return id;
    })().catch((err) => {
      accountPromise = null; // try again next time
      throw err;
    });
  }
  return accountPromise;
}

export interface OandaPrice {
  instrument: string;
  /** Mid of the best bid and ask. */
  price: number;
  /** Best ask minus best bid. */
  spread: number;
  timeMs: number;
}

/** One line of the pricing stream as a mid price, or null (heartbeats, untradeable quotes). */
export function parsePriceLine(line: string): OandaPrice | null {
  let msg: { type?: string; instrument?: string; time?: unknown; bids?: { price?: unknown }[]; asks?: { price?: unknown }[] };
  try {
    msg = JSON.parse(line);
  } catch {
    return null;
  }
  if (msg?.type !== "PRICE" || !msg.instrument) return null;
  const bid = Number(msg.bids?.[0]?.price);
  const ask = Number(msg.asks?.[0]?.price);
  const timeMs = Math.round(Number(msg.time) * 1000);
  if (!Number.isFinite(bid) || !Number.isFinite(ask) || !Number.isFinite(timeMs)) return null;
  return { instrument: msg.instrument, price: (bid + ask) / 2, spread: ask - bid, timeMs };
}

/**
 * Open the pricing stream for `instruments` and call `onPrice` for each quote until `signal`
 * aborts or the stream ends (it then resolves). Throws when it can't open.
 */
export async function streamOandaPrices(instruments: string[], onPrice: (p: OandaPrice) => void, signal: AbortSignal): Promise<void> {
  const cfg = requireConfig();
  const account = await oandaAccountId(cfg);
  const params = new URLSearchParams({ instruments: instruments.join(","), snapshot: "true" });
  const resp = await fetch(`${cfg.streamHost}/v3/accounts/${account}/pricing/stream?${params}`, {
    headers: headers(cfg),
    signal,
    cache: "no-store",
  });
  if (!resp.ok || !resp.body) throw await oandaError(resp);
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  // OANDA sends a heartbeat every 5 s: 20 s of silence means the stream is dead
  let lastData = Date.now();
  const watchdog = setInterval(() => {
    if (Date.now() - lastData > 20000) reader.cancel().catch(() => undefined);
  }, 5000);
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      lastData = Date.now();
      buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        const price = parsePriceLine(line);
        if (price) onPrice(price);
      }
    }
  } finally {
    clearInterval(watchdog);
  }
}
