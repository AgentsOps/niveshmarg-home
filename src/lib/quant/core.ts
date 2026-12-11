/**
 * Shared pieces of the study engines (ported from niveshmarg-edge's apps/quant): the bar type,
 * Python's rounding, TA-Lib's ATR, relative volume, and the UTC bar grid of continuous markets.
 *
 * Every instrument here trades around the clock (crypto) or nearly so (metals), so only edge's
 * continuous grid is ported: a bucket starts at `t - t % step` in UTC, weeks included (edge's
 * continuous weekly buckets start on Thursdays, the weekday of the Unix epoch, and so do these).
 */

export interface Bar {
  time: number; // bar start, epoch seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// Python's round() and format(x, '.Nf'): the exact binary value, ties to even ---------------

const f64 = new Float64Array(1);
const u64 = new BigUint64Array(f64.buffer);

/** Is |x| * 10^digits exactly halfway between two integers? (BigInt() calls: the TS target predates 1n literals) */
function isExactTie(x: number, digits: number): boolean {
  const B = BigInt;
  f64[0] = x;
  const bits = u64[0];
  const expBits = Number((bits >> B(52)) & B(0x7ff));
  let mant = bits & B("0xfffffffffffff");
  let exp: number;
  if (expBits === 0) exp = -1074;
  else {
    mant |= B(1) << B(52);
    exp = expBits - 1075;
  }
  if (mant === B(0) || exp >= 0) return false; // an integer: never a tie
  // x * 10^d * 2 = mant * 10^d * 2 / 2^-exp must be an odd integer
  const num = mant * B(10) ** B(digits) * B(2);
  const den = B(1) << B(-exp);
  return num % den === B(0) && (num / den) % B(2) === B(1);
}

/** Python's round(x, digits). */
export function pyRound(x: number, digits = 0): number {
  if (!Number.isFinite(x)) return x;
  if (digits > 20) return x;
  if (isExactTie(x, digits)) {
    const scale = 10 ** digits;
    const lo = Math.floor(Math.abs(x) * scale);
    const even = lo % 2 === 0 ? lo : lo + 1;
    return (Math.sign(x) * even) / scale;
  }
  return Number(x.toFixed(digits));
}

/** Python's f"{x:.{digits}f}". */
export function pyFixed(x: number, digits: number): string {
  if (!Number.isFinite(x)) return x > 0 ? "inf" : x < 0 ? "-inf" : "nan";
  return isExactTie(x, digits) ? pyRound(x, digits).toFixed(digits) : x.toFixed(digits);
}

/** Python's f"{x:g}" for the plain values the engines format (costs, limits). */
export function pyG(x: number): string {
  return String(Number(x.toPrecision(6)));
}

/** str() of a Python float (repr): integers keep a trailing ".0". */
export function pyStr(x: number): string {
  return Number.isInteger(x) ? `${x}.0` : String(x);
}

// Indicators ---------------------------------------------------------------------------------

/** TA-Lib's ATR (Wilder): NaN for the first `period` bars, then the smoothed true range. */
export function atr(high: number[], low: number[], close: number[], period = 14): number[] {
  const n = close.length;
  const out = new Array<number>(n).fill(NaN);
  if (n <= period || period < 1) return out;
  const tr = (i: number) => Math.max(high[i] - low[i], Math.abs(high[i] - close[i - 1]), Math.abs(low[i] - close[i - 1]));
  let sum = 0;
  for (let i = 1; i <= period; i++) sum += tr(i);
  let prev = sum / period;
  out[period] = prev;
  for (let i = period + 1; i < n; i++) {
    prev = (prev * (period - 1) + tr(i)) / period;
    out[i] = prev;
  }
  return out;
}

/** Volume over its average of the previous `period` bars (edge's custom.relative_volume). */
export function relativeVolume(volume: number[], period = 20): number[] {
  const n = volume.length;
  const out = new Array<number>(n).fill(NaN);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (i - 1 >= 0) sum += volume[i - 1];
    if (i - 1 - period >= 0) sum -= volume[i - 1 - period];
    if (i >= period && period > 0) {
      const base = sum / period;
      out[i] = base > 0 ? volume[i] / base : NaN;
    }
  }
  return out;
}

// The continuous bar grid --------------------------------------------------------------------

const UNIT_SECONDS: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400, w: 604800 };

/** Seconds in one bar of `timeframe` (1m, 15m, 4h, 1d, 1w). */
export function timeframeSeconds(timeframe: string): number {
  const m = /^(\d+)\s*([smhdwDWH])$/.exec(String(timeframe).trim());
  if (!m) throw new Error(`Unsupported timeframe '${timeframe}'.`);
  return Number(m[1]) * UNIT_SECONDS[m[2].toLowerCase()];
}

export function isIntraday(timeframe: string): boolean {
  return timeframeSeconds(timeframe) < 86400;
}

/** Start (epoch s) of the `timeframe` bucket holding `t`, on the UTC grid. */
export function bucketStart(t: number, timeframe: string): number {
  const step = timeframeSeconds(timeframe);
  return t - (((t % step) + step) % step);
}

/** Roll bars up into `timeframe` bars, one per bucket that has bars. */
export function resample(bars: Bar[], timeframe: string): Bar[] {
  const sorted = bars.map((b, i) => [b, i] as const).sort((a, b) => a[0].time - b[0].time || a[1] - b[1]);
  const out: Bar[] = [];
  for (const [b] of sorted) {
    const start = bucketStart(b.time, timeframe);
    const last = out[out.length - 1];
    if (last && last.time === start) {
      last.high = Math.max(last.high, b.high);
      last.low = Math.min(last.low, b.low);
      last.close = b.close;
      last.volume += b.volume;
    } else {
      out.push({ time: start, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume });
    }
  }
  return out;
}

/**
 * For each base bar, the index of the latest higher bar that had closed when the base bar
 * started (-1 when none had): edge's resample.align_closed.
 */
export function alignClosed(higherTimes: number[], baseTimes: number[], higherTimeframe: string): number[] {
  return baseTimes.map((t) => {
    const bucket = bucketStart(t, higherTimeframe);
    let lo = 0;
    let hi = higherTimes.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (higherTimes[mid] < bucket) lo = mid + 1;
      else hi = mid;
    }
    return lo - 1;
  });
}

/** Index of the first true in `mask` from `start` (to `end`, exclusive), or -1. */
export function firstTrue(n: number, test: (i: number) => boolean, start = 0, end = n): number {
  for (let i = start; i < end; i++) if (test(i)) return i;
  return -1;
}
