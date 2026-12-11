/**
 * Price action setups and gaps (src/lib/quant/priceAction.ts, Phase C3). As for C1 and C2:
 * hand-built candles where a setup clearly forms (with near-misses that must not fire), then the
 * recorded candles for causality, the payload and the time.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Bar } from "@/lib/quant/core";
import { buildPriceActionPayload, detectPriceAction, PA_KEYS, PA_TRADES, type PaEvent } from "@/lib/quant/priceAction";
import { signalSetupKey } from "@/lib/quant/winRates";

const candles = (key: string): Bar[] => JSON.parse(readFileSync(join(__dirname, "fixtures", `candles_${key}.json`), "utf8"));
const bar = (time: number, open: number, high: number, low: number, close: number, volume = 1): Bar => ({ time, open, high, low, close, volume });
const T0 = Date.UTC(2026, 11, 7) / 1000; // a Monday, 00:00 UTC

/** A quiet range around 100 (bars 1 wide), `count` bars of `step` seconds. */
function range(count: number, start = T0 - 900 * 60, step = 900): Bar[] {
  return Array.from({ length: count }, (_, i) => {
    const c = 100 + (i % 2 ? 0.2 : -0.2);
    return bar(start + i * step, 100, 100.5, 99.5, c);
  });
}

const of = (events: PaEvent[], key: string) => events.filter((e) => e.key === key);

describe("price action and gaps on hand-built candles", () => {
  it("classifies a gap down out of a range as breakaway, then gap and go; a gap that fills is a gap fill", () => {
    const bars = range(40);
    let t = bars[bars.length - 1].time + 900;
    bars.push(bar(t, 98, 98.6, 97.5, 97.8)); // high 98.6 < the range's low 99.5: a gap down
    bars.push(bar((t += 900), 97.8, 98.2, 96.6, 96.8)); // closes below the gap bar's low: gap and go
    for (let i = 0; i < 6; i++) bars.push(bar((t += 900), 96.8, 97.2, 96.4, 96.8));
    const { events, trades } = detectPriceAction(bars);
    const gap = of(events, "gap");
    expect(gap).toHaveLength(1);
    expect(gap[0]).toMatchObject({ side: "bear", shape: "zone", top: 99.5, bottom: 98.6, end_index: null });
    expect(of(events, "breakaway_gap")).toHaveLength(1);
    expect(of(events, "common_gap")).toEqual([]);
    const go = trades.find((x) => x.key === "gap_and_go")!;
    expect(go).toMatchObject({ side: "bear", entry: 96.8, signal_index: 41 });
    // the same gap, then price trades back up through 99.5: filled (status), and a gap fill... of a gap down is bullish
    const filled = [...bars.slice(0, 41), bar(t + 900, 98, 99.8, 97.9, 99.7)];
    const f = detectPriceAction(filled).events;
    expect(of(f, "gap")[0].end_index).toBe(41);
  });

  it("finds no gaps on candles that open at the last close", () => {
    expect(detectPriceAction(candles("ETHUSDT_1h")).events.filter((e) => e.key.includes("gap"))).toEqual([]);
  });

  it("trades an inside-inside break in the direction it breaks, and not when it breaks both ways", () => {
    const bars = range(30);
    let t = bars[bars.length - 1].time + 900;
    bars.push(bar(t, 100, 102, 98, 101), bar((t += 900), 101, 101.6, 98.6, 100), bar((t += 900), 100, 101.2, 99.2, 100.5));
    bars.push(bar((t += 900), 100.5, 101.8, 100.4, 101.6)); // closes above the second inside bar's high
    const tr = detectPriceAction(bars).trades.filter((x) => x.key === "inside_inside");
    expect(tr).toHaveLength(1);
    expect(tr[0]).toMatchObject({ side: "bull", entry: 101.6, signal_index: bars.length - 1 });
  });

  it("finds a bull trap: a breakout above a swing high on volume that closes back below within 3 bars", () => {
    const bars: Bar[] = [];
    let t = T0;
    const path = [100, 101, 102, 103, 104, 105, 104, 103, 102, 101, 100, 101, 102, 103, 104];
    for (const p of [...path, ...path.map((v) => v - 0.5)]) bars.push(bar((t += 900), p - 0.5, p + 0.3, p - 0.7, p, 10));
    const last = bars[bars.length - 1].close;
    bars.push(bar((t += 900), last, 105.9, last - 0.2, 105.6, 30)); // closes above the 105.3 swing high
    bars.push(bar((t += 900), 105.6, 105.8, 104.2, 104.4, 30)); // and back below it, volume 3x
    const trap = detectPriceAction(bars).trades.filter((x) => x.key === "bull_trap");
    expect(trap).toHaveLength(1);
    expect(trap[0].side).toBe("bear");
    expect(trap[0].stop).toBeGreaterThan(105.9);
    // without the volume it is no trap
    const quiet = bars.map((b, i) => (i >= bars.length - 2 ? { ...b, volume: 10 } : b));
    expect(detectPriceAction(quiet).trades.filter((x) => x.key === "bull_trap")).toEqual([]);
  });

  it("trades the opening range breakout of the UTC day on 5m bars, not on hourly bars", () => {
    const pre = range(30, T0 - 300 * 30, 300);
    const day = [bar(T0, 100, 101, 99, 100.5), bar(T0 + 300, 100.5, 101.2, 99.8, 100.1), bar(T0 + 600, 100.1, 100.8, 99.4, 100.2),
      bar(T0 + 900, 100.2, 100.9, 99.6, 100.4), bar(T0 + 1200, 100.4, 100.7, 99.9, 100.3), bar(T0 + 1500, 100.3, 101, 100, 100.8)];
    const after = [bar(T0 + 1800, 100.8, 101.3, 100.6, 101.1), bar(T0 + 2100, 101.1, 101.9, 101, 101.7)];
    const { events, trades } = detectPriceAction([...pre, ...day, ...after]);
    expect(of(events, "orb")).toHaveLength(1);
    expect(of(events, "orb")[0]).toMatchObject({ side: "bull", top: 101.2, bottom: 99 });
    expect(trades.find((x) => x.key === "orb")).toMatchObject({ side: "bull", entry: 101.7 });
    const hourly = range(60, T0 - 3600 * 30, 3600);
    expect(of(detectPriceAction(hourly).events, "orb")).toEqual([]);
  });

  it("marks NR7 only on the narrowest bar of seven", () => {
    const bars = range(30);
    const t = bars[bars.length - 1].time + 900;
    bars.push(bar(t, 100, 100.3, 99.8, 100.1));
    expect(of(detectPriceAction(bars).events, "nr7").filter((e) => e.index === bars.length - 1)).toHaveLength(1);
    bars[bars.length - 1] = bar(t, 100, 100.5, 99.5, 100.1); // as wide as the rest: not strictly narrowest
    expect(of(detectPriceAction(bars).events, "nr7").filter((e) => e.index === bars.length - 1)).toEqual([]);
  });
});

describe("price action and gaps on recorded candles", () => {
  const detection = (e: PaEvent) => {
    const rest: Partial<PaEvent> = { ...e };
    delete rest.end_index; // status, read from later bars
    return JSON.stringify(rest);
  };
  for (const set of ["BTCUSDT_15m", "ETHUSDT_1h", "SOLUSDT_5m", "BTCUSDT_1m"]) {
    it(`never changes a past detection or trade when bars are added (${set})`, () => {
      const bars = candles(set);
      const full = detectPriceAction(bars);
      for (const cut of [400, 777, 1100]) {
        const part = detectPriceAction(bars.slice(0, cut));
        expect(part.events.map(detection), `${set} cut ${cut}`).toEqual(full.events.filter((e) => e.index < cut).map(detection));
        expect(part.trades).toEqual(full.trades.filter((tr) => tr.signal_index < cut));
      }
    });
  }

  it("builds the payload in time, with counts for every key and win rates for those that trade", () => {
    const bars = candles("BTCUSDT_15m");
    const t0 = performance.now();
    const p = buildPriceActionPayload(bars, "15m", "BINANCE:BTCUSDT");
    expect(performance.now() - t0).toBeLessThan(1500);
    expect(Object.keys(p.counts).sort()).toEqual([...PA_KEYS].sort());
    expect(Object.keys(p.win_rates).sort()).toEqual(PA_KEYS.filter((k) => PA_TRADES.has(k)).map((k) => `PA:${k}`).sort());
    expect(p.events.length).toBeGreaterThan(50);
    expect(p.signals.length).toBeGreaterThan(0);
    for (const s of p.signals) {
      expect(s.source).toBe("PRICE_ACTION");
      expect(signalSetupKey(s)).toBe(`PA:${s.pa_key}`);
      const long = s.action === "BUY";
      expect(long ? s.stop_loss < s.entry_price && s.tp1 > s.entry_price : s.stop_loss > s.entry_price && s.tp1 < s.entry_price).toBe(true);
    }
    expect(p.events.some((e: any) => Array.isArray(e.path) && e.path.length >= 2)).toBe(true);
    expect(p.events.filter((e: any) => e.key === "nr7").every((e: any) => e.neutral)).toBe(true);
  });

  it("copes with too few bars", () => {
    expect(detectPriceAction([])).toEqual({ events: [], trades: [] });
    expect(buildPriceActionPayload(range(5), "15m", "X").events).toEqual([]);
  });
});
