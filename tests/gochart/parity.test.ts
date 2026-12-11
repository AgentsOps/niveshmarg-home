/**
 * The TypeScript study engines against niveshmarg-edge's Python on the same recorded candles
 * (tests/gochart/fixtures: candles from Binance, reference output from make_fixtures.py).
 * Numbers may differ only in the last bits of floating point; everything else must match.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Bar } from "@/lib/quant/core";
import { levelRows, priorPeriodLevels } from "@/lib/quant/levels";
import { buildPatternOverlayPayload, intrabarFrom } from "@/lib/quant/chartPatterns";
import { buildSmcOverlayPayload } from "@/lib/quant/smc";

const DIR = join(__dirname, "fixtures");
const reference = JSON.parse(readFileSync(join(DIR, "edge_reference.json"), "utf8"));
const candles = (key: string): Bar[] => JSON.parse(readFileSync(join(DIR, `candles_${key}.json`), "utf8"));
const COST = { costPct: 0.07, maxCostR: 0.2 };
const SETS = ["BTCUSDT_15m", "ETHUSDT_1h", "SOLUSDT_5m", "BTCUSDT_1d", "ETHUSDT_4h", "BTCUSDT_1m"];

/** Paths where `got` and `want` differ (floats within 1e-9 relative count as equal). */
export function differences(got: any, want: any, path = "$", out: string[] = []): string[] {
  if (out.length > 20) return out;
  if (typeof want === "number" && typeof got === "number") {
    if (Math.abs(got - want) > 1e-9 * Math.max(1, Math.abs(want))) out.push(`${path}: ${got} != ${want}`);
  } else if (Array.isArray(want)) {
    if (!Array.isArray(got) || got.length !== want.length) out.push(`${path}: length ${Array.isArray(got) ? got.length : typeof got} != ${want.length}`);
    else want.forEach((w, i) => differences(got[i], w, `${path}[${i}]`, out));
  } else if (want && typeof want === "object") {
    if (!got || typeof got !== "object") out.push(`${path}: ${JSON.stringify(got)} != object`);
    else {
      for (const k of new Set([...Object.keys(want), ...Object.keys(got)])) {
        if (!(k in want)) out.push(`${path}.${k}: extra`);
        else if (!(k in got)) out.push(`${path}.${k}: missing`);
        else differences(got[k], want[k], `${path}.${k}`, out);
      }
    }
  } else if (got !== want) {
    out.push(`${path}: ${JSON.stringify(got)} != ${JSON.stringify(want)}`);
  }
  return out;
}

const roundTrip = (x: unknown) => JSON.parse(JSON.stringify(x));

describe("SMC parity with edge", () => {
  for (const key of [...SETS, "BTCUSDT_15m_forming"]) {
    it(key, () => {
      const set = key.replace("_forming", "");
      const tf = set.split("_")[1];
      const want = { ...reference.smc[key] };
      delete want.retracements; // edge-only summary, never shown (see src/lib/quant/smc.ts)
      const got = buildSmcOverlayPayload(candles(set), `BINANCE:${set.split("_")[0]}`, { timeframe: tf, lastBarClosed: !key.endsWith("forming"), displayBars: 150, ...COST });
      expect(differences(roundTrip(got), want)).toEqual([]);
    });
  }
});

describe("key levels parity with edge", () => {
  for (const [label, ref] of Object.entries<any>(reference.levels)) {
    it(label, () => {
      const result = priorPeriodLevels(candles("BTCUSDT_1d"), candles("BTCUSDT_15m"), ref.now);
      expect(differences(roundTrip({ levels: levelRows(result), periods: result.periods, missing: result.missing }), { levels: ref.levels, periods: ref.periods, missing: ref.missing })).toEqual([]);
    });
  }
});

describe("chart pattern parity with edge", () => {
  for (const key of [...SETS, "BTCUSDT_15m_intrabar"]) {
    it(key, () => {
      const set = key.replace("_intrabar", "");
      const bars = candles(set).slice(-500);
      const intrabar = key.endsWith("intrabar") ? intrabarFrom(candles("BTCUSDT_1m")) : null;
      const got = buildPatternOverlayPayload(bars, null, { canonicalId: `BINANCE:${set.split("_")[0]}`, costPct: 0.07, maxCostR: 0.2, intrabar });
      expect(differences(roundTrip(got), reference.patterns[key])).toEqual([]);
    });
  }
});

describe("the comparison itself", () => {
  it("reports changed, missing and extra fields, and lets floating-point noise through", () => {
    const want = reference.patterns.ETHUSDT_1h;
    expect(want.signals.length).toBeGreaterThan(5); // the reference is not empty
    const got = roundTrip(want);
    got.signals[0].stop_loss += 0.01;
    got.signals[1].status = "EXPIRED";
    delete got.signals[2].tp2;
    got.patterns[0].extra = 1;
    got.patterns[1].quality *= 1 + 1e-12;
    expect(differences(got, want)).toEqual([
      "$.patterns[0].extra: extra",
      "$.signals[0].stop_loss: " + got.signals[0].stop_loss + " != " + want.signals[0].stop_loss,
      '$.signals[1].status: "EXPIRED" != "' + want.signals[1].status + '"',
      "$.signals[2].tp2: missing",
    ]);
  });
});
