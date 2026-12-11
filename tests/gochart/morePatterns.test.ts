/**
 * The chart patterns of Phase C2 (src/lib/quant/classical.ts, harmonics.ts, morePatterns.ts).
 * There is no edge output to match, so as docs/plans/gochart-trader-tools.md §7 says: hand-built
 * candles where a pattern clearly forms (with near-misses that must not fire), then the recorded
 * candles for causality (cutting the data never changes a past hit), the payload and the time.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { detectChartPatternEvents } from "@/lib/quant/chartPatterns";
import type { Bar } from "@/lib/quant/core";
import { buildMorePatternsPayload, detectMorePatterns, mergePatternPayloads, MORE_PATTERN_KEYS, morePatternOutcomes } from "@/lib/quant/morePatterns";
import { HARMONIC_KEYS } from "@/lib/quant/harmonics";
import { quadFit } from "@/lib/quant/classical";

const candles = (key: string): Bar[] => JSON.parse(readFileSync(join(__dirname, "fixtures", `candles_${key}.json`), "utf8"));
const bar = (time: number, open: number, high: number, low: number, close: number): Bar => ({ time, open, high, low, close, volume: 1 });

/** Bars walking a price path, `per` bars from each waypoint to the next. */
function walk(points: number[], per = 6, start = 1_796_000_000, step = 900, wick = 0.2): Bar[] {
  const bars: Bar[] = [];
  let t = start;
  for (let k = 1; k < points.length; k++) {
    const [a, b] = [points[k - 1], points[k]];
    for (let j = 1; j <= per; j++) {
      const o = a + ((b - a) * (j - 1)) / per;
      const c = a + ((b - a) * j) / per;
      bars.push(bar(t, o, Math.max(o, c) + wick, Math.min(o, c) - wick, c));
      t += step;
    }
  }
  return bars;
}

const hits = (bars: Bar[], key: string) => detectMorePatterns(bars, [key]);

describe("C2 patterns on hand-built candles", () => {
  it("finds a bullish Gartley at its 78.6% zone, and not when B retraces too little", () => {
    // X 100, A 130, B at 61.8% of XA, C at 61.8% of AB, then down into the zone and back up
    const B = 130 - 0.618 * 30;
    const C = B + 0.618 * (130 - B);
    const g = hits(walk([120, 100, 130, B, C, 106, 118]), "gartley");
    expect(g).toHaveLength(1);
    const [hit] = g;
    expect(hit.side).toBe("bull");
    // pivots carry the 0.2 wicks: X 99.8, A 130.2. The zone is 75–82% of XA below A
    expect(hit.level).toBeCloseTo(130.2 - 0.75 * 30.4, 6); // its near edge
    expect(hit.stop).toBeCloseTo(130.2 - 0.82 * 30.4, 6); // its far edge (D, 105.8, is inside it)
    expect(hit.target).toBeCloseTo(105.8 + 0.618 * (130.2 - 105.8), 1);
    expect(hit.anchors.map(([, p]) => p)).toEqual([99.8, 130.2, B - 0.2, C + 0.2, 105.8].map((v) => expect.closeTo(v, 6)));
    // B at 45% of XA is no Gartley (a Bat's B, whose zone is lower)
    const B2 = 130 - 0.45 * 30;
    expect(hits(walk([120, 100, 130, B2, B2 + 0.618 * (130 - B2), 106, 118]), "gartley")).toEqual([]);
  });

  it("sells a quasimodo on the rally back to the first high, and not when that rally closes above it", () => {
    const qm = hits(walk([90, 110, 100, 115, 95, 109.9, 100]), "quasimodo");
    expect(qm).toHaveLength(1);
    expect(qm[0]).toMatchObject({ side: "bear", level: 110.2, stop: 115.2, target: 94.8 });
    expect(hits(walk([90, 110, 100, 115, 95, 112, 100]), "quasimodo")).toEqual([]);
  });

  it("finds a swing failure only when the bar closes back below the swing high, low in its range", () => {
    const base = walk([100, 110, 102, 108, 104]);
    const t = base[base.length - 1].time + 900;
    const failed = hits([...base, bar(t, 104, 111, 103.8, 104.6)], "sfp");
    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatchObject({ side: "bear", level: 110.2, stop: 111 });
    expect(hits([...base, bar(t, 104, 111, 103.8, 110.5)], "sfp")).toEqual([]); // closed above: a breakout
    expect(hits([...base, bar(t, 104, 111, 103.8, 108)], "sfp")).toEqual([]); // closed high in its range
  });

  it("finds an island top between two gaps, and not when the second gap doesn't clear it", () => {
    const run = walk([90, 100], 30);
    const t = run[run.length - 1].time + 900;
    const island = [bar(t, 102.5, 104, 102, 103), bar(t + 900, 103, 104.5, 102.4, 103.5), bar(t + 1800, 103.5, 104.2, 102.2, 102.6)];
    const ok = hits([...run, ...island, bar(t + 2700, 100.8, 101, 99, 99.4)], "island");
    expect(ok).toHaveLength(1);
    expect(ok[0]).toMatchObject({ side: "bear", level: 102, stop: 104.5, target: 99.5 });
    expect(hits([...run, ...island, bar(t + 2700, 101.5, 102.1, 99, 99.4)], "island")).toEqual([]);
  });

  it("finds a rounding top on a dome, and not on a V of the same size", () => {
    const pre = walk([85, 98, 95]);
    let t = pre[pre.length - 1].time + 900;
    const mid = (x: number) => 95 + 12 * Math.sin((Math.PI * x) / 40);
    const dome: Bar[] = [];
    for (let x = 1; x <= 40; x++, t += 900) {
      const [o, c] = [mid(x - 1), mid(x)];
      dome.push(bar(t, o, Math.max(o, c) + 0.3, Math.min(o, c) - 0.3, c));
    }
    const after = walk([95, 98, 90], 6, t);
    const top = hits([...pre, ...dome, ...after], "rounding");
    expect(top).toHaveLength(1);
    expect(top[0].side).toBe("bear");
    expect(top[0].level).toBeLessThan(95);
    const v = walk([85, 98, 95, 107, 95, 98, 90], 20);
    expect(hits(v, "rounding")).toEqual([]);
  });

  it("finds a diamond top that widens then narrows, breaking its lower right side", () => {
    const d = hits(walk([85, 104, 98, 110, 92, 105, 97, 101, 85]), "diamond");
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ side: "bear", shape: "REVERSAL", stop: 105.2 });
    // no narrowing: the last high is a new high
    expect(hits(walk([85, 104, 98, 110, 92, 112, 97, 101, 85]), "diamond")).toEqual([]);
  });

  it("finds a bearish staircase of even steps and sells the break of the last low", () => {
    // the last leg falls slowly: the last high is confirmed 5 bars after it, before the break
    const steps = walk([100, 120, 110, 116, 106, 112, 102, 108]);
    const s = hits([...steps, ...walk([108, 95], 12, steps[steps.length - 1].time + 900)], "staircase");
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ side: "bear", level: 101.8, stop: 108.2 });
    // a step ten times the others is no staircase
    const uneven = walk([100, 160, 110, 116, 106, 112, 102, 108]);
    expect(hits([...uneven, ...walk([108, 95], 12, uneven[uneven.length - 1].time + 900)], "staircase")).toEqual([]);
  });

  it("fits a parabola exactly", () => {
    const xs = [0, 0.25, 0.5, 0.75, 1];
    const [a, b, c, r2] = quadFit(xs, xs.map((x) => -2 * x * x + 3 * x + 1))!;
    expect([a, b, c, r2].map((v) => Math.round(v * 1e9) / 1e9)).toEqual([-2, 3, 1, 1]);
  });
});

describe("C2 patterns on recorded candles", () => {
  const sets = ["BTCUSDT_15m", "ETHUSDT_1h", "SOLUSDT_5m", "BTCUSDT_1m"];
  for (const set of sets) {
    it(`never changes a past hit when bars are added (${set})`, () => {
      const bars = candles(set);
      const full = detectMorePatterns(bars);
      for (const cut of [400, 777, 1100]) {
        const part = detectMorePatterns(bars.slice(0, cut));
        expect(part, `${set} cut ${cut}`).toEqual(full.filter((h) => h.bar < cut));
      }
    });
  }

  it("names Adam and Eve on the double tops and bottoms the classic engine trades", () => {
    const bars = candles("BTCUSDT_15m");
    const ae = detectMorePatterns(bars, ["adam_eve"]);
    const doubles = detectChartPatternEvents(bars, "double");
    expect(ae.length).toBeGreaterThan(2);
    for (const h of ae) {
      expect(h.shape).toMatch(/^(ADAM|EVE)_(ADAM|EVE)$/);
      expect(doubles[h.side].some((e) => e.kind === "breakout" && e.bar === h.bar && e.level === h.level)).toBe(true);
    }
    // they trade as the doubles, so they have no outcomes of their own
    expect(morePatternOutcomes(bars, 0.07, 0.2).some((o) => o.pattern === "adam_eve")).toBe(false);
  });

  it("builds the payload in time, shaped like the classic one, and merges with it", () => {
    const bars = candles("BTCUSDT_15m");
    const t0 = performance.now();
    const p = buildMorePatternsPayload(bars, null, { canonicalId: "BINANCE:BTCUSDT", costPct: 0.07, maxCostR: 0.2 });
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(p.kinds).toEqual(MORE_PATTERN_KEYS);
    expect(p.patterns.length).toBeGreaterThan(10);
    expect(p.signals.length).toBeLessThanOrEqual(8);
    for (const it of p.patterns) {
      expect(MORE_PATTERN_KEYS).toContain(it.pattern);
      expect(it.points.length).toBeGreaterThanOrEqual(2);
      expect(typeof it.name).toBe("string");
    }
    for (const s of p.signals) {
      expect(s.source).toBe("PATTERN");
      expect(s.pattern_key).not.toBe("adam_eve");
      const long = s.action === "BUY";
      expect(long ? s.stop_loss < s.entry_price && s.tp1 > s.entry_price : s.stop_loss > s.entry_price && s.tp1 < s.entry_price).toBe(true);
    }
    const merged = mergePatternPayloads({ patterns: [{ pattern: "double", time: 1 }], detected: 1, kinds: ["double"], signals: [], skipped: [] }, p);
    expect(merged.detected).toBe(p.detected + 1);
    expect(merged.patterns[merged.patterns.length - 1].pattern).toBe("double");
    expect(merged.latest_signal).toBe(merged.signals[0] ?? null);
  });

  it("sees most patterns somewhere in the recorded sets", () => {
    const seen = new Set<string>();
    for (const set of ["BTCUSDT_15m", "ETHUSDT_1h", "SOLUSDT_5m", "BTCUSDT_1d", "ETHUSDT_4h", "BTCUSDT_1m"]) {
      for (const h of detectMorePatterns(candles(set))) seen.add(h.pattern);
    }
    // islands need gaps (24/7 crypto has none); Bats and Crabs are rare by design
    expect(MORE_PATTERN_KEYS.filter((k) => !seen.has(k))).toEqual(["island", "bat", "alt_bat", "crab"]);
    expect(HARMONIC_KEYS.filter((k) => seen.has(k)).length).toBeGreaterThanOrEqual(8);
  });

  it("copes with too few bars", () => {
    expect(detectMorePatterns([])).toEqual([]);
    expect(buildMorePatternsPayload(walk([100, 101]), null, { costPct: 0.07 }).patterns).toEqual([]);
  });
});
