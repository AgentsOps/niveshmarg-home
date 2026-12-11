/**
 * The study engines' parts the parity fixtures don't reach: Python's rounding, metals' session
 * days, intrabar settling of a bar that touched both levels, the backtested win rates, and the
 * server's study service (caching, the two-pass 1m fetch, failures).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findInstrument } from "@/lib/gochart/instruments";
import { pyFixed, pyRound, type Bar } from "@/lib/quant/core";
import { resolveChronologicalOutcome } from "@/lib/quant/chartPatterns";
import { priorPeriodLevels } from "@/lib/quant/levels";
import { annotateWinRates, backtestWinRates, rateEntry, signalSetupKey, winRateTone } from "@/lib/quant/winRates";
import { DEFAULT_SETUP_PARAMS } from "@/lib/quant/smc";
import { forgetHistory } from "@/server/market/history";
import { costPctFor, forgetStudies, isSessionDay, levelsPayload, patternsPayload, smcPayload } from "@/server/market/studies";

const candles = (key: string): Bar[] => JSON.parse(readFileSync(join(__dirname, "fixtures", `candles_${key}.json`), "utf8"));
const bar = (time: number, open: number, high: number, low: number, close: number): Bar => ({ time, open, high, low, close, volume: 1 });

describe("Python rounding", () => {
  it("rounds exact ties to even and everything else to the nearest, as Python does", () => {
    expect([pyRound(2.5), pyRound(3.5), pyRound(-2.5), pyRound(0.125, 2), pyRound(0.375, 2)]).toEqual([2, 4, -2, 0.12, 0.38]);
    // Not ties in binary: 2.675 is stored just below, 1.005 just below
    expect([pyRound(2.675, 2), pyRound(1.005, 2), pyRound(46523.375, 2)]).toEqual([2.67, 1, 46523.38]);
    expect([pyFixed(0.125, 2), pyFixed(2.5, 0), pyFixed(1.45, 1), pyFixed(-0.001, 2)]).toEqual(["0.12", "2", "1.4", "-0.00"]);
  });
});

describe("key levels on weekday markets", () => {
  it("takes Friday as Monday's prior day when weekends don't trade", () => {
    const xau = findInstrument("xau")!;
    const monday = Date.UTC(2026, 11, 7, 12) / 1000;
    const daily = [4, 5, 6].map((d) => bar(Date.UTC(2026, 11, d) / 1000, 10, 10 + d, 10 - d, 10));
    const result = priorPeriodLevels(daily, null, monday, undefined, isSessionDay(xau));
    expect(result.periods.day).toMatchObject({ label: "Fri 04 Dec", high: 14, low: 6 });
    // Crypto trades every day: Sunday is its prior day
    expect(priorPeriodLevels(daily, null, monday).periods.day).toMatchObject({ label: "Sun 06 Dec", high: 16 });
  });
});

describe("resolveChronologicalOutcome", () => {
  const bars = [bar(0, 100, 101, 99, 100), bar(900, 100, 106, 94, 100), bar(1800, 100, 100, 100, 100)];

  it("counts a bar that touched both levels as a stop without 1m bars", () => {
    expect(resolveChronologicalOutcome(bars, 0, true, 95, 105)).toBe("STOPPED");
  });

  it("settles it from the bar's 1m bars when they are known, and only asks for that bar", () => {
    const asked: [number, number][] = [];
    const minutes = [bar(900, 100, 105.5, 99, 105), bar(960, 105, 105, 94, 95)];
    const outcome = resolveChronologicalOutcome(bars, 0, true, 95, 105, (t0, t1) => (asked.push([t0, t1]), minutes));
    expect(outcome).toBe("TARGET_HIT");
    expect(asked).toEqual([[900, 1800]]);
  });

  it("is open while neither level has been reached", () => {
    expect(resolveChronologicalOutcome(bars, 0, true, 90, 110)).toBeNull();
  });
});

describe("backtested win rates", () => {
  it("colours a rate only from five decided setups", () => {
    expect([winRateTone(60, 4), winRateTone(60, 5), winRateTone(40, 9), winRateTone(20, 9), winRateTone(null, 0)]).toEqual(["neutral", "green", "orange", "red", "neutral"]);
    expect(rateEntry("PATTERN:flag", 2, 1, "backtest")).toMatchObject({ label: "Flag, backtest", decided: 3, win_rate: 66.7, tone: "neutral" });
  });

  it("looks up a signal under its setup type, as edge does", () => {
    expect(signalSetupKey({ source: "PATTERN", pattern_key: "double" })).toBe("PATTERN:double");
    expect(signalSetupKey({ source: "SMC", setup: "CHoCH" })).toBe("SMC:OB_RETEST");
    expect(signalSetupKey({ source: "SMC", setup: "FVG" })).toBe("SMC:FVG");
    expect(signalSetupKey({})).toBeNull();
  });

  it("tallies target-first and stop-first setups from the chart's history and marks every signal", () => {
    const bars = candles("ETHUSDT_1h");
    const rates = backtestWinRates(bars, "1h", { ...DEFAULT_SETUP_PARAMS, cost_pct: 0.07 }, 0.07, 0.2);
    expect(Object.keys(rates).length).toBeGreaterThan(3);
    for (const r of Object.values(rates)) {
      expect(r.decided).toBe(r.wins + r.losses);
      expect(r.basis).toBe("backtest of the last 1500 1h bars");
    }
    const payload = annotateWinRates({ patterns: [], signals: [{ source: "PATTERN", pattern_key: "flag" }, { source: "PATTERN", pattern_key: "cup_handle" }] }, rates, "b");
    expect(payload.signals[0].win_rate).toBe(rates["PATTERN:flag"]);
    expect(payload.signals[1].win_rate).toMatchObject({ decided: rates["PATTERN:cup_handle"]?.decided ?? 0 });
    expect(Object.keys(payload.win_rates).every((k) => !k.includes(":"))).toBe(true);
  });
});

describe("the study service", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Serves the recorded candles as Binance klines, newest last, counting requests by interval. */
  function stubBinance(sets: Record<string, Bar[]>) {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      const u = new URL(url);
      const tf = u.searchParams.get("interval")!;
      calls.push(tf);
      const limit = Number(u.searchParams.get("limit"));
      const end = u.searchParams.get("endTime");
      let rows = sets[tf] || [];
      if (end) rows = rows.filter((b) => b.time * 1000 <= Number(end));
      rows = rows.slice(-limit);
      const body = rows.map((b) => [b.time * 1000, String(b.open), String(b.high), String(b.low), String(b.close), String(b.volume), b.time * 1000 + 1, "0", 1, "0", "0", "0"]);
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    return calls;
  }

  it("builds the SMC payload with the chart's timeframe and win rates, once per frame", async () => {
    const eth = findInstrument("eth")!;
    forgetHistory(eth);
    forgetStudies(eth);
    const bars = candles("ETHUSDT_4h");
    stubBinance({ "4h": bars });
    const now = (bars[bars.length - 1].time + 4 * 3600) * 1000; // the last bar has closed
    const a = await smcPayload(eth, "4h", now);
    expect(a.timeframe).toBe("4h");
    expect(a.signal?.timeframe).toBe("4h");
    expect(a.signals.every((s: any) => s.win_rate && s.win_rate.basis.includes("4h"))).toBe(true);
    const b = await smcPayload(eth, "4h", now);
    expect(b).toEqual(a);
    expect(b).not.toBe(a); // each caller gets its own copy
  });

  it("fetches 1m bars only for the pattern bars that touched both levels", async () => {
    const btc = findInstrument("btc")!;
    forgetHistory(btc);
    forgetStudies(btc);
    const calls = stubBinance({ "15m": candles("BTCUSDT_15m"), "1m": candles("BTCUSDT_1m") });
    const out = await patternsPayload(btc, "15m", null);
    expect(out.bars).toBe(500);
    expect(out.detected).toBeGreaterThan(0);
    expect(out.win_rates).toBeTypeOf("object");
    expect(calls.filter((tf) => tf === "1m").length).toBeLessThanOrEqual(12);
    expect(costPctFor(btc)).toBe(0.07);
  });

  it("reports the source's reason when there are no candles at all", async () => {
    const xau = findInstrument("xau")!;
    vi.stubEnv("OANDA_API_TOKEN", "");
    await expect(levelsPayload(xau)).rejects.toThrow("OANDA");
    vi.unstubAllEnvs();
  });
});
