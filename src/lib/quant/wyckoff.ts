/**
 * Wyckoff structures (Phase C4 of docs/plans/gochart-trader-tools.md): the catalogue's 20 Wyckoff
 * entries, for the Market cycles drawer. Context only: they are drawn, labelled "possible" with
 * the events seen, and give no trades (the plan's rule for subjective patterns).
 *
 * One trading range at a time is followed, on patternScan.ts's causal engine. Written for the
 * top (distribution); the bottom (accumulation) is the same rule on the mirrored chart:
 * - Buying climax (BC): after a rise of 5 ATR in 40 bars, a new 50-bar high on a bar of 1.5 ATR
 *   or more and twice the 20-bar volume (2 ATR without volume). Its high may still rise for 5 bars.
 * - Automatic reaction (AR): the first confirmed swing low 3 ATR or more below the BC within 25
 *   bars. BC and AR are known together, and fix the range: the BC high is its top, the AR low its
 *   bottom (the "ice"; mirrored, the "creek"), 3 to 12 ATR apart. Preliminary supply (PSY): the
 *   last new 20-bar high in the 30 bars before the BC on 1.5 times the volume closing in its
 *   lower half.
 * - Secondary test (ST): a swing high back within a quarter of the range of its top, on less
 *   volume than the BC (a narrower bar without volume). Up to two.
 * - Upthrust (UT): a close above the top that closes back inside within 3 bars; a later one with
 *   a higher high is the upthrust after distribution (UTAD). Mirrored, both are springs. Four
 *   closes above the top, or one half the range above it, end the range upward: a possible
 *   reaccumulation (mirrored, redistribution).
 * - Last point of supply (LPSY): after an upthrust, the first swing high 15% of the range or more
 *   below the top.
 * - The break: the first close below the bottom, after an ST and 5 bars of range, is the break of
 *   the ice (mirrored, the jump across the creek, JAC) and names the range a possible distribution
 *   (accumulation). Without an ST the range is dropped. Sign of weakness (SOW; mirrored, strength):
 *   the next swing low 0.5 ATR or more below the bottom. Back up to the ice (BUC mirrored): the next
 *   swing high from 1.5 ATR below the bottom to a quarter of the range above it.
 *
 * Volume on gold and silver is OANDA's tick count, a proxy for traded size.
 */
import { relativeVolume, type Bar } from "./core";
import { atrAt, fireNow, runDetectors, type Ctx, type Detector, type Hit, type Pending, type Pivot } from "./patternScan";
import { buildStudyPayload, type StudyConfig, type StudyEvent } from "./studyEvents";

export const WY_KEYS = [
  "accumulation", "distribution", "reaccumulation", "redistribution",
  "ps", "climax", "ar", "st", "spring", "upthrust", "utad", "sos", "lps", "jac", "buc",
] as const;
export type WyKey = (typeof WY_KEYS)[number];

export const WY_LABELS: Record<WyKey, string> = {
  accumulation: "Accumulation", distribution: "Distribution", reaccumulation: "Reaccumulation", redistribution: "Redistribution",
  ps: "Preliminary support / supply", climax: "Selling / buying climax", ar: "Automatic rally / reaction", st: "Secondary test",
  spring: "Spring", upthrust: "Upthrust", utad: "Upthrust after distribution", sos: "Sign of strength / weakness",
  lps: "Last point of support / supply", jac: "Jump across the creek / break of the ice", buc: "Back up to the creek / ice",
};

/** Each key's name on the chart and in its note, by side: [short, long]. */
const NAMES: Record<WyKey, { bull: [string, string]; bear: [string, string] }> = {
  accumulation: { bull: ["Accumulation?", "Possible accumulation"], bear: ["", ""] },
  distribution: { bull: ["", ""], bear: ["Distribution?", "Possible distribution"] },
  reaccumulation: { bull: ["Reaccumulation?", "Possible reaccumulation"], bear: ["", ""] },
  redistribution: { bull: ["", ""], bear: ["Redistribution?", "Possible redistribution"] },
  ps: { bull: ["PS", "Preliminary support (PS) · phase A"], bear: ["PSY", "Preliminary supply (PSY) · phase A"] },
  climax: { bull: ["SC", "Selling climax (SC) · phase A"], bear: ["BC", "Buying climax (BC) · phase A"] },
  ar: { bull: ["AR", "Automatic rally (AR) · phase A"], bear: ["AR", "Automatic reaction (AR) · phase A"] },
  st: { bull: ["ST", "Secondary test (ST)"], bear: ["ST", "Secondary test (ST)"] },
  spring: { bull: ["Spring", "Spring · phase C"], bear: ["", ""] },
  upthrust: { bull: ["", ""], bear: ["UT", "Upthrust (UT) · phase B"] },
  utad: { bull: ["", ""], bear: ["UTAD", "Upthrust after distribution (UTAD) · phase C"] },
  sos: { bull: ["SOS", "Sign of strength (SOS) · phase D"], bear: ["SOW", "Sign of weakness (SOW) · phase D"] },
  lps: { bull: ["LPS", "Last point of support (LPS) · phase D"], bear: ["LPSY", "Last point of supply (LPSY) · phase D"] },
  jac: { bull: ["JAC", "Jump across the creek (JAC) · phase D"], bear: ["Ice break", "Break of the ice · phase D"] },
  buc: { bull: ["BUC", "Back up to the creek (BUC) · phase E"], bear: ["Back to ice", "Back up to the ice · phase E"] },
};

const CLIMAX_TREND_ATR = 5;
const CLIMAX_RANGE_ATR = 1.5;
const CLIMAX_RVOL = 2;
const AR_ATR = 3;
const AR_WITHIN = 25;
const MAX_HEIGHT_ATR = 12;
const MAX_RANGE_BARS = 200;
const AFTER_BREAK_BARS = 40;
/** Event marks are drawn this many bars wide */
const MARK_BARS = 6;

interface Range {
  climax: number;
  hiI: number;
  hi: number;
  climaxRange: number;
  climaxVol: number;
  arI: number;
  ar: number;
  st: number;
  ut: { i: number; high: number } | null;
  uts: number;
  lpsy: boolean;
  /** A close above the top: its first bar and highest high since */
  above: { at: number; i: number; high: number } | null;
  broke: number;
  sow: boolean;
  buc: boolean;
}

function wyckoffDetector(bars: Bar[]): Detector {
  const vols = bars.map((b) => b.volume);
  const rvol = vols.some((v) => v > 0) ? relativeVolume(vols, 20) : [];
  let r: Range | null = null;
  const loud = (x: Ctx, i: number, need: number, a: number) => (rvol.length ? Number.isFinite(rvol[i]) && rvol[i] >= need : x.high[i] - x.low[i] >= (need >= CLIMAX_RVOL ? 2 : 1.5) * a);
  const ev = (t: number, pattern: string, level: number, at: number, zone?: [number, number, number], quality = 50): Pending =>
    ({ ...fireNow(t, { id: `${at}|${pattern}`, pattern, shape: pattern, quality, anchors: [[at, level]], lines: [] }, { level, stop: level, target: NaN, ...(zone ? { zone } : {}) }) });
  const hiOf = (x: Ctx, a: number, b: number) => { let v = -Infinity; for (let i = Math.max(0, a); i <= b; i++) v = Math.max(v, x.high[i]); return v; };
  const loOf = (x: Ctx, a: number, b: number) => { let v = Infinity; for (let i = Math.max(0, a); i <= b; i++) v = Math.min(v, x.low[i]); return v; };
  const quality = (g: Range) => Math.min(95, 40 + 15 * Math.min(g.st, 2) + (g.ut ? 15 : 0) + (g.lpsy ? 10 : 0));

  const startAt = (x: Ctx, t: number) => {
    if (t < 51) return;
    const a = atrAt(x, t - 1);
    if (!(a > 0) || !(x.high[t] > hiOf(x, t - 50, t - 1))) return;
    if (!(x.close[t] - loOf(x, t - 40, t) >= CLIMAX_TREND_ATR * a)) return;
    if (!(x.high[t] - x.low[t] >= CLIMAX_RANGE_ATR * a) || !loud(x, t, CLIMAX_RVOL, a)) return;
    r = {
      climax: t, hiI: t, hi: x.high[t], climaxRange: x.high[t] - x.low[t], climaxVol: rvol.length ? rvol[t] : NaN,
      arI: -1, ar: NaN, st: 0, ut: null, uts: 0, lpsy: false, above: null, broke: -1, sow: false, buc: false,
    };
  };

  return {
    key: "wyckoff",
    onPivot: (zz: Pivot[], t, x) => {
      const g = r;
      if (!g) return null;
      const [kind, idx, price] = zz[zz.length - 1];
      const out: Pending[] = [];
      if (g.arI < 0) {
        // the automatic reaction: fixes the range (and with it the climax and the preliminary supply)
        if (kind !== -1 || idx <= g.hiI) return null;
        const a = atrAt(x, g.hiI);
        if (!(g.hi - price >= AR_ATR * a)) return null;
        if (g.hi - price > MAX_HEIGHT_ATR * a) {
          r = null;
          return null;
        }
        g.arI = idx;
        g.ar = price;
        out.push(ev(t, "climax", g.hi, g.hiI), ev(t, "ar", price, idx));
        for (let j = g.climax - 1; j >= Math.max(21, g.climax - 30); j--) {
          const rg = x.high[j] - x.low[j];
          if (x.high[j] > hiOf(x, j - 20, j - 1) && x.high[j] < g.hi && loud(x, j, 1.5, atrAt(x, j - 1)) && x.close[j] - x.low[j] < 0.5 * rg) {
            out.push(ev(t, "ps", x.high[j], j));
            break;
          }
        }
        return out;
      }
      const top = g.hi;
      const bottom = g.ar;
      const height = top - bottom;
      if (g.broke < 0) {
        if (kind !== 1 || idx <= g.arI) return null;
        const quieter = Number.isFinite(g.climaxVol)
          ? Math.max(rvol[idx] ?? 0, rvol[idx - 1] ?? 0, rvol[idx + 1] ?? 0) < g.climaxVol
          : x.high[idx] - x.low[idx] < g.climaxRange;
        if (g.st < 2 && price >= top - 0.25 * height && price <= top + 0.25 * atrAt(x, idx) && quieter) {
          g.st += 1;
          out.push(ev(t, "st", price, idx));
        } else if (g.ut && !g.lpsy && idx > g.ut.i && price < top - 0.15 * height && price > bottom) {
          g.lpsy = true;
          out.push(ev(t, "lps", price, idx));
        }
        return out;
      }
      const a = atrAt(x, g.broke);
      if (kind === -1 && !g.sow && idx >= g.broke && price <= bottom - 0.5 * a) {
        g.sow = true;
        out.push(ev(t, "sos", price, idx));
      } else if (kind === 1 && !g.buc && idx > g.broke && price >= bottom - 1.5 * a && price <= bottom + 0.25 * height) {
        g.buc = true;
        out.push(ev(t, "buc", price, idx));
      }
      return out;
    },

    onBar: (t, _zz, x) => {
      if (t === 0) r = null;
      const g = r;
      if (!g) {
        startAt(x, t);
        return null;
      }
      if (g.arI < 0) {
        // waiting for the automatic reaction; the climax's high may still rise for 5 bars
        if (x.high[t] > g.hi) {
          if (t - g.climax <= 5) [g.hi, g.hiI] = [x.high[t], t];
          else {
            r = null;
            startAt(x, t);
          }
        } else if (t - g.climax > AR_WITHIN) {
          r = null;
        }
        return null;
      }
      const top = g.hi;
      const bottom = g.ar;
      const height = top - bottom;
      const zone: [number, number, number] = [top, bottom, g.hiI];
      if (g.broke >= 0) {
        if (x.close[t] > top || t - g.broke > AFTER_BREAK_BARS) r = null;
        return null;
      }
      if (t - g.climax > MAX_RANGE_BARS) {
        r = null;
        return null;
      }
      // above the top: an upthrust if it closes back inside within 3 bars, else the range ends upward
      if (x.close[t] > top) {
        if (!g.above) g.above = { at: t, i: t, high: x.high[t] };
        else if (x.high[t] > g.above.high) [g.above.i, g.above.high] = [t, x.high[t]];
        if (x.close[t] > top + 0.5 * height || t - g.above.at >= 3) {
          r = null;
          return g.st ? ev(t, "range_flip", top, g.hiI, zone, quality(g)) : null;
        }
        return null;
      }
      const out: Pending[] = [];
      if (g.above) {
        const up = g.above;
        g.above = null;
        const late = g.ut !== null && up.high > g.ut.high;
        g.uts += 1;
        if (!g.ut || late) {
          out.push(ev(t, late ? "utad" : "upthrust", up.high, up.i));
          g.ut = { i: up.i, high: up.high };
        }
      }
      if (x.close[t] < bottom) {
        if (!g.st || t - g.arI < 5) {
          r = null;
          return out;
        }
        g.broke = t;
        out.push(ev(t, "jac", bottom, t), ev(t, "range_break", bottom, g.hiI, zone, quality(g)));
      }
      return out;
    },
  };
}

// ---------------------------------------------------------------- events

export type WyEvent = StudyEvent<WyKey>;

function keyOf(h: Hit): { key: WyKey; side: "bull" | "bear" } {
  const bull = h.side === "bull";
  switch (h.pattern) {
    case "upthrust":
    case "utad":
      return bull ? { key: "spring", side: "bull" } : { key: h.pattern, side: "bear" };
    case "range_break":
      return bull ? { key: "accumulation", side: "bull" } : { key: "distribution", side: "bear" };
    case "range_flip":
      // a range that began with a climax up and left upward is the uptrend resting
      return bull ? { key: "redistribution", side: "bear" } : { key: "reaccumulation", side: "bull" };
    default:
      return { key: h.pattern as WyKey, side: h.side };
  }
}

/** Every Wyckoff event of `bars`, each known at the close of its `index` bar. */
export function detectWyckoff(bars: Bar[]): { events: WyEvent[] } {
  const hits = runDetectors(bars, [wyckoffDetector(bars)]);
  const events: WyEvent[] = [];
  for (const h of hits) {
    const { key, side } = keyOf(h);
    const [short, long] = NAMES[key][side];
    if (h.zone) {
      const [top, bottom, from] = h.zone;
      events.push({ key, side, index: h.bar, from, shape: "zone", top, bottom, label: short, note: long, bars: Math.max(1, h.bar - from + 1), quality: h.quality, end_index: null });
    } else {
      const at = h.anchors[0]?.[0] ?? h.bar;
      events.push({ key, side, index: h.bar, from: Math.max(0, at - 1), shape: "level", top: h.level, bottom: h.level, label: short, note: long, bars: MARK_BARS, end_index: null });
    }
  }
  return { events };
}

// ---------------------------------------------------------------- payload

export const WY_DISPLAY_BARS = 300;

const WY_STUDY: StudyConfig<WyKey> = {
  keys: WY_KEYS, trades: new Set<WyKey>(), labels: WY_LABELS, prefix: "WY",
  signal: (tr) => ({ setup: tr.key.toUpperCase(), wy_key: tr.key, source: "WYCKOFF" }),
};

/**
 * The Market cycles drawer's Wyckoff payload from closed bars (studyEvents.ts buildStudyPayload):
 * events to draw and counts over the last `displayBars`; no signals (context only).
 */
export function buildWyckoffPayload(bars: Bar[], timeframe: string, canonicalId: string, opts: { lastBarClosed?: boolean; displayBars?: number } = {}): Record<string, any> {
  const closed = opts.lastBarClosed === false ? bars.slice(0, -1) : bars;
  const payload = buildStudyPayload(closed, timeframe, canonicalId, { events: detectWyckoff(closed).events, trades: [] }, opts.displayBars ?? WY_DISPLAY_BARS, WY_STUDY);
  for (const ev of payload.events) ev.neutral = true;
  return payload;
}
