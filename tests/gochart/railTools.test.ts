/**
 * The rail's foot: Market info's trend reasons (src/gochart/features/marketInfo.ts), Reset
 * settings (src/gochart/features/resetSettings.ts), and the Glossary's terms.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { setFetcher } from "@/gochart/api";
import { NiveshmargDatafeed, type PageConfig } from "@/gochart/datafeed";
import { MarketData } from "@/gochart/features/data";
import { ChartHub } from "@/gochart/hub";
import { GLOSSARY, filterGlossary } from "@/gochart/features/glossary";
import { trendReasons } from "@/gochart/features/marketInfo";
import { SETTINGS_KEYS, clearSettings } from "@/gochart/features/resetSettings";

describe("shared study requests", () => {
  const cfg: PageConfig = {
    canonicalId: "BINANCE:BTCUSDT", symbol: "BTCUSDT", name: "Bitcoin / TetherUS", venue: "BINANCE", assetClass: "CRYPTO",
    interval: "15m", intervalFromUrl: false, intervals: ["15m", "1h"], session: { continuous: true }, themePref: "auto", tickSize: 0.01, licenseKey: "test",
  };

  afterEach(() => setFetcher(null));

  it("shares a pending request with forced refreshes and keeps a replacement when the previous request fails", async () => {
    const first = Promise.withResolvers<Response>();
    const next = Promise.withResolvers<Response>();
    const fetcher = vi.fn<typeof fetch>().mockReturnValueOnce(first.promise).mockReturnValueOnce(next.promise);
    setFetcher(fetcher);
    const hub = new ChartHub(cfg, null, new NiveshmargDatafeed(cfg));
    const data = new MarketData(hub);

    const pending = data.patterns();
    expect(data.patterns(true)).toBe(pending);
    expect(fetcher).toHaveBeenCalledTimes(1);

    hub.emit("candles");
    const replacement = data.patterns(true);
    first.reject(new Error("obsolete request"));
    await expect(pending).rejects.toThrow("obsolete request");
    expect(data.patterns()).toBe(replacement);
    expect(fetcher).toHaveBeenCalledTimes(2);
    next.resolve(Response.json({ signals: [] }));
    await expect(replacement).resolves.toEqual({ signals: [] });
    data.destroy();
    hub.destroy();
  });
});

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
