/**
 * The ICT detectors (src/lib/quant/ict.ts, Phase C1). There is no edge output to match, so as
 * docs/plans/gochart-trader-tools.md §7 says: hand-built candles where a concept clearly forms
 * (and near-misses that must not fire), then the recorded candles for causality (cutting the data
 * never changes a past detection or trade), no crashes and the time budget.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Bar } from "@/lib/quant/core";
import { buildIctPayload, detectIct, ICT_KEYS, ICT_TRADES, nyTime, type IctEvent, type IctKey } from "@/lib/quant/ict";

const candles = (key: string): Bar[] => JSON.parse(readFileSync(join(__dirname, "fixtures", `candles_${key}.json`), "utf8"));

/** Bars walking a price path: each step from one waypoint to the next over `per` bars. */
function walk(points: number[], per = 6, start = 1_796_000_000, step = 900, wick = 0.2): Bar[] {
  const bars: Bar[] = [];
  let t = start;
  for (let k = 1; k < points.length; k++) {
    const a = points[k - 1];
    const b = points[k];
    for (let j = 1; j <= per; j++) {
      const o = a + ((b - a) * (j - 1)) / per;
      const c = a + ((b - a) * j) / per;
      bars.push({ time: t, open: o, high: Math.max(o, c) + wick, low: Math.min(o, c) - wick, close: c, volume: 1 });
      t += step;
    }
  }
  return bars;
}

const bar = (time: number, open: number, high: number, low: number, close: number): Bar => ({ time, open, high, low, close, volume: 1 });
const of = (events: IctEvent[], key: IctKey) => events.filter((e) => e.key === key);

/** A flat range wobbling ±0.5 around 100 (ATR about 1). */
function flat(count: number, start = 1_796_000_000, step = 900): Bar[] {
  return Array.from({ length: count }, (_, i) => {
    const c = 100 + (i % 2 ? 0.3 : -0.3);
    return bar(start + i * step, 100, 100.5, 99.5, c);
  });
}

describe("ICT detectors on hand-built candles", () => {
  it("finds a market structure shift: lower highs, then a displacement candle through the last one", () => {
    // a downtrend of lower highs and lows (bearish structure), then two big up candles
    const down = walk([120, 110, 116, 104, 110, 98, 104, 92, 97], 6);
    const t = down[down.length - 1].time + 900;
    const last = down[down.length - 1].close;
    const bars = [...down, bar(t, last, last + 9.5, last - 0.2, last + 9.3), bar(t + 900, last + 9.3, last + 12, last + 9, last + 11.8)];
    for (let i = 0; i < 8; i++) {
      const p = last + 11.8 + (i % 2 ? 0.4 : -0.4);
      bars.push(bar(t + 900 * (2 + i), p, p + 0.3, p - 0.3, p));
    }
    const { events } = detectIct(bars, "15m");
    expect(of(events, "displacement").some((e) => e.side === "bull")).toBe(true);
    const mss = of(events, "mss");
    expect(mss.length).toBeGreaterThan(0);
    expect(mss[mss.length - 1].side).toBe("bull");
    // without the displacement (a slow climb through the same high) there is a CHoCH but no MSS
    const slow = [...down, ...walk([last, last + 12], 12, t).slice(0)];
    expect(of(detectIct(slow, "15m").events, "mss")).toEqual([]);
  });

  it("fades a turtle soup: a first trade above the 20-bar high that closes back inside", () => {
    const base = flat(30);
    base[15] = bar(base[15].time, 100, 101.5, 99.5, 101.2); // the 20-bar high (a breakout close), 15 bars before the probe
    const t = base[base.length - 1].time + 900;
    const fail = [...base, bar(t, 100.1, 102.2, 99.9, 100.4)];
    const { events, trades } = detectIct(fail, "15m");
    const ts = of(events, "turtle");
    expect(ts).toHaveLength(1);
    expect(ts[0]).toMatchObject({ side: "bear", top: 101.5, index: 30 });
    const tr = trades.find((x) => x.key === "turtle")!;
    expect(tr.side).toBe("bear");
    expect(tr.stop).toBeGreaterThan(102.2);
    expect(tr.target).toBeCloseTo(tr.entry - 2 * (tr.stop - tr.entry), 9);
    // near-miss: it closes above the old high (a breakout, not a failure)
    const breakout = [...base, bar(t, 100.1, 102.2, 99.9, 101.9)];
    expect(of(detectIct(breakout, "15m").events, "turtle")).toEqual([]);
  });

  it("marks equal highs only when nothing traded above them in between", () => {
    const eq = walk([100, 110, 104, 110.03, 103, 106], 6);
    const highs = of(detectIct(eq, "15m").events, "eqh");
    expect(highs).toHaveLength(1);
    expect(highs[0].top).toBeCloseTo(110.23, 6); // the higher of the two highs (wick 0.2)
    // a higher high in between: not equal highs
    const broken = walk([100, 110, 104, 113, 104, 110.03, 103, 106], 6);
    expect(of(detectIct(broken, "15m").events, "eqh").filter((e) => Math.abs(e.top - 110.23) < 0.1)).toEqual([]);
  });

  it("finds a volume imbalance between two up candles whose bodies don't touch", () => {
    const bars = flat(20);
    const t = bars[bars.length - 1].time + 900;
    bars.push(bar(t, 100, 101.2, 99.9, 101), bar(t + 900, 101.3, 102.2, 100.9, 102));
    const vi = of(detectIct(bars, "15m").events, "vi");
    expect(vi).toHaveLength(1);
    expect(vi[0]).toMatchObject({ side: "bull", top: 101.3, bottom: 101 });
    // the second candle's wick doesn't reach the first: a true gap, not an imbalance
    const gap = flat(20);
    gap.push(bar(t, 100, 101.2, 99.9, 101), bar(t + 900, 101.5, 102.2, 101.4, 102));
    expect(of(detectIct(gap, "15m").events, "vi")).toEqual([]);
  });

  it("finds a change in state of delivery after down candles into a low", () => {
    const bars = flat(25);
    let t = bars[bars.length - 1].time + 900;
    for (const [o, c] of [[100, 99], [99, 98], [98, 97]]) {
      bars.push(bar(t, o, o + 0.1, c - 0.1, c));
      t += 900;
    }
    bars.push(bar(t, 97, 98.5, 96.9, 98.4)); // still below the first down candle's open (100)
    bars.push(bar(t + 900, 98.4, 100.6, 98.3, 100.5)); // closes above it
    const ev = of(detectIct(bars, "15m").events, "cisd");
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ side: "bull", top: 100, index: bars.length - 1 });
  });

  it("inverts a fair value gap closed through and trades its retest", () => {
    const bars = flat(20);
    let t = bars[bars.length - 1].time + 900;
    const add = (o: number, h: number, l: number, c: number) => {
      bars.push(bar(t, o, h, l, c));
      t += 900;
    };
    add(100, 100.6, 99.8, 100.5); // candle 1: high 100.6
    add(100.5, 103, 100.4, 102.8); // candle 2: the gap's displacement
    add(102.8, 103.4, 101.6, 103.2); // candle 3: low 101.6 → gap 100.6–101.6
    add(103.2, 103.3, 101.8, 102); // drifting back
    add(102, 102.1, 99.5, 99.8); // closes below the gap: inverted (resistance now)
    add(99.8, 101, 99.6, 100.3); // retest: wicks into the gap, closes below it → short
    add(100.3, 100.4, 99, 99.2);
    const { events, trades } = detectIct(bars, "15m");
    const inv = of(events, "ifvg");
    expect(inv).toHaveLength(1);
    expect(inv[0]).toMatchObject({ side: "bear", top: 101.6, bottom: 100.6 });
    const tr = trades.find((x) => x.key === "ifvg")!;
    expect(tr).toMatchObject({ side: "bear", entry: 100.3, signal_index: bars.length - 2 });
  });

  it("fades a Judas swing that runs the Asian high at the London open", () => {
    // 5m bars from 19:00 New York (00:00 UTC in winter) on 2026-12-08 to 03:00
    const start = Date.UTC(2026, 11, 9, 0, 0, 0) / 1000;
    expect(nyTime(start)).toEqual({ day: "2026-12-08", hour: 19 });
    const bars: Bar[] = [];
    for (let i = 0; i < 96; i++) {
      const t = start + i * 300;
      const { hour } = nyTime(t);
      if (hour < 2 || hour >= 19) bars.push(bar(t, 100, 100.6, 99.4, 100 + (i % 2 ? 0.2 : -0.2))); // Asia: 99.4–100.6
      else if (hour === 2 && bars[bars.length - 1].close < 100.5 && !bars.some((b) => b.high > 101)) bars.push(bar(t, 100.1, 101.4, 100, 101.2)); // the run
      else bars.push(bar(t, 101.2, 101.3, 99.6, 99.8)); // back below the high and the 02:00 open
    }
    const { events, trades } = detectIct(bars, "5m");
    const j = of(events, "judas");
    expect(j).toHaveLength(1);
    expect(j[0]).toMatchObject({ side: "bear", top: 100.6 });
    expect(trades.find((x) => x.key === "judas")?.side).toBe("bear");
    // daily bars: no sessions, no Judas
    expect(of(detectIct(bars, "1d").events, "judas")).toEqual([]);
  });
});

describe("ICT detectors on recorded candles", () => {
  const sets = ["BTCUSDT_15m", "ETHUSDT_1h", "SOLUSDT_5m", "BTCUSDT_1d"];
  // irl / erl describe the range now (a snapshot), so they are left out of causality
  const snapshot = new Set<IctKey>(["irl", "erl"]);
  const detection = (e: IctEvent) => {
    const rest: Partial<IctEvent> = { ...e };
    delete rest.end_index; // status, read from later bars
    return JSON.stringify(rest);
  };

  for (const set of sets) {
    it(`never changes a past detection or trade when bars are added (${set})`, () => {
      const bars = candles(set);
      const tf = set.split("_")[1];
      const full = detectIct(bars, tf);
      for (const cut of [400, 777, 1100].filter((k) => k < bars.length)) {
        const part = detectIct(bars.slice(0, cut), tf);
        const a = part.events.filter((e) => !snapshot.has(e.key)).map(detection).sort();
        const b = full.events.filter((e) => !snapshot.has(e.key) && e.index < cut).map(detection).sort();
        expect(a, `${set} cut ${cut}`).toEqual(b);
        expect(part.trades).toEqual(full.trades.filter((tr) => tr.signal_index < cut));
      }
    });
  }

  it("builds the payload in time, with signals and a win rate for each trading concept", () => {
    const bars = candles("BTCUSDT_15m");
    const t0 = performance.now();
    const p = buildIctPayload(bars, "15m", "BINANCE:BTCUSDT");
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(Object.keys(p.counts).sort()).toEqual([...ICT_KEYS].sort());
    expect(Object.keys(p.win_rates).sort()).toEqual(ICT_KEYS.filter((k) => ICT_TRADES.has(k)).map((k) => `ICT:${k}`).sort());
    expect(p.events.length).toBeGreaterThan(20);
    for (const e of p.events) {
      expect(e.top).toBeGreaterThanOrEqual(e.bottom);
      expect(e.to_time === null || e.to_time >= e.from_time).toBe(true);
    }
    for (const s of p.signals) {
      expect(s.source).toBe("SMC");
      expect(ICT_TRADES.has(s.ict_key)).toBe(true);
      const long = s.action === "BUY";
      expect(long ? s.stop_loss < s.entry_price && s.tp1 > s.entry_price : s.stop_loss > s.entry_price && s.tp1 < s.entry_price).toBe(true);
    }
    // every concept fires somewhere in the recorded sets (volume imbalances need a market that gaps)
    const seen = new Set<string>();
    for (const set of ["BTCUSDT_15m", "ETHUSDT_1h", "SOLUSDT_5m", "BTCUSDT_1d", "ETHUSDT_4h", "BTCUSDT_1m"]) {
      for (const e of detectIct(candles(set), set.split("_")[1]).events) seen.add(e.key);
    }
    expect(ICT_KEYS.filter((k) => !seen.has(k))).toEqual(["vi"]);
  });

  it("copes with too few bars", () => {
    expect(detectIct([], "15m")).toEqual({ events: [], trades: [] });
    expect(buildIctPayload(flat(5), "15m", "X").events).toEqual([]);
  });
});
