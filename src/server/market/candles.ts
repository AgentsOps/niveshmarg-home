/** Candles as the history API serves them: time is the bar's open in epoch seconds (UTC). */
export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /** Whether this snapshot was already complete when fetched, if known. */
  complete?: boolean;
}

/** A source can't serve this instrument right now (no token, unreachable): say why, plainly. */
export class SourceUnavailable extends Error {
  status: number;
  constructor(message: string, status = 503) {
    super(message);
    this.name = "SourceUnavailable";
    this.status = status;
  }
}

/** Seconds in a timeframe ("15m" → 900). */
export function timeframeSeconds(tf: string): number {
  const m = /^(\d+)([mhdw])$/.exec(tf);
  if (!m) return 60;
  const unit: Record<string, number> = { m: 60, h: 3600, d: 86400, w: 604800 };
  return parseInt(m[1], 10) * unit[m[2]];
}

/** Sorted by time, one candle per time (the later copy wins), only finite prices. */
export function cleanCandles(rows: Candle[]): Candle[] {
  const byTime = new Map<number, Candle>();
  for (const c of rows) {
    if (![c.time, c.open, c.high, c.low, c.close].every(Number.isFinite)) continue;
    byTime.set(c.time, { ...c, volume: Number.isFinite(c.volume) ? c.volume : 0 });
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

/** fetch with a timeout; network errors and timeouts come back as thrown errors. */
export async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}
