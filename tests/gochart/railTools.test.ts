/**
 * The rail's foot: Market info's trend reasons (src/gochart/features/marketInfo.ts), Reset
 * settings (src/gochart/features/resetSettings.ts), and the Glossary's terms.
 */
import { describe, expect, it } from "vitest";
import { GLOSSARY, filterGlossary } from "@/gochart/features/glossary";
import { trendReasons } from "@/gochart/features/marketInfo";
import { SETTINGS_KEYS, clearSettings } from "@/gochart/features/resetSettings";

describe("market info", () => {
  it("writes out why a timeframe trends", () => {
    const read = { tf: "1h", trend: "down", structure: { type: "BOS", dir: "down", level: 47182.44 }, ema: "down", zone: "discount" };
    expect(trendReasons(read, 2)).toEqual(["last BOS down at 47,182.44", "price below EMA 50 below EMA 200", "discount of the dealing range"]);
    expect(trendReasons({ tf: "4h", trend: "mixed", structure: { type: "CHOCH", dir: "up", level: 1 }, ema: "flat" }, 0)[0]).toBe("structure and EMAs disagree");
    expect(trendReasons({ tf: "5m", error: "no candles" }, 2)).toEqual(["no candles"]);
  });
});

describe("reset settings", () => {
  it("forgets the settings and keeps the alerts, their log and recent symbols", () => {
    const store = new Map(["gcx.studies", "gcx.calendar", "gcx.sizing", "gcx.alertPrefs", "gcx.panel", "gcx.alerts", "gcx.alertLog", "gcx.symbolSearch.recent"].map((k) => [k, "x"]));
    clearSettings({ removeItem: (k: string) => void store.delete(k) });
    expect([...store.keys()]).toEqual(["gcx.alerts", "gcx.alertLog", "gcx.symbolSearch.recent"]);
    expect(SETTINGS_KEYS).not.toContain("gcx.alerts");
  });
});

describe("glossary", () => {
  const terms = GLOSSARY.flatMap((g) => g.terms);

  it("lists each short form once", () => {
    const abbrs = terms.map((t) => t.abbr);
    expect(abbrs.filter((a, i) => abbrs.indexOf(a) !== i)).toEqual([]);
  });

  it("explains the short forms the newer drawers write on the chart", () => {
    const abbrs = new Set(terms.map((t) => t.abbr));
    for (const a of ["MSS", "IFVG", "OTE", "PO3", "MMBM", "SB", "VI", "HH", "NR7", "VCP", "QM", "SFP", "HTF", "SC", "UTAD", "LPSY", "JAC", "WXY", "OI", "FOMC", "CPI"]) {
      expect(abbrs.has(a), a).toBe(true);
    }
    // drawn terms carry their chart colour
    expect(terms.find((t) => t.abbr === "UTAD")?.color).toMatch(/^#/);
  });

  it("finds terms by their full form", () => {
    expect(filterGlossary("creek").flatMap((g) => g.terms.map((t) => t.abbr))).toEqual(["JAC", "BUC"]);
  });
});
