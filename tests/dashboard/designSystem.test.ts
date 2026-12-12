import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { shares } from "@/components/ui/Allocation";
import { axisTime, formatTime, formatValue, niceTicks, valueRange } from "@/components/ui/AreaChart";
import { avatarColour, initials } from "@/components/ui/Avatar";
import { ICON_NAMES } from "@/components/ui/Icon";
import { sparkPath } from "@/components/ui/Sparkline";
import { isActive, NAV } from "@/components/shell/nav";
import { fromMiniTicker } from "@/components/shell/TickerTape";
import { COINS, coinByPair, coinBySymbol } from "@/lib/crypto/coins";
import { direction, formatCompact, formatPct, formatPrice, priceDecimals } from "@/lib/format/numbers";
import { parseTicker } from "@/server/market/tickers";

describe("number formatting", () => {
  it("keeps about five significant digits in prices", () => {
    expect(priceDecimals(97432.1)).toBe(2);
    expect(priceDecimals(24.81)).toBe(3);
    expect(priceDecimals(3.4)).toBe(4);
    expect(priceDecimals(0.2481)).toBe(4);
    expect(priceDecimals(0.012345)).toBe(5);
    expect(priceDecimals(0.00012345)).toBe(7);
    expect(priceDecimals(1e-12)).toBe(8);
    expect(priceDecimals(0)).toBe(2);
  });

  it("formats prices with $ and thousands separators", () => {
    expect(formatPrice(97432.1)).toBe("$97,432.10");
    expect(formatPrice(0.2481)).toBe("$0.2481");
    expect(formatPrice(-48.1)).toBe("-$48.100");
    expect(formatPrice(-48.1, { decimals: 2 })).toBe("-$48.10");
    expect(formatPrice(1234.5, { currency: false })).toBe("1,234.50");
    expect(formatPrice(Number.NaN)).toBe("—");
  });

  it("signs percentages, and never shows -0.00%", () => {
    expect(formatPct(1.184)).toBe("+1.18%");
    expect(formatPct(-0.84)).toBe("-0.84%");
    expect(formatPct(-0.001)).toBe("0.00%");
    expect(formatPct(0)).toBe("0.00%");
    expect(formatPct(5, 1)).toBe("+5.0%");
  });

  it("compacts large amounts", () => {
    expect(formatCompact(1.24e9)).toBe("$1.24B");
    expect(formatCompact(842.1e6)).toBe("$842M");
    expect(formatCompact(12_345)).toBe("$12.3K");
    expect(formatCompact(950)).toBe("$950");
    expect(formatCompact(-2.5e12, { currency: false })).toBe("-2.50T");
  });

  it("gives a direction", () => {
    expect([direction(2), direction(-1), direction(0)]).toEqual(["up", "down", "flat"]);
  });
});

describe("chart helpers", () => {
  it("picks round axis steps", () => {
    expect(niceTicks(0, 100, 4)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(91_234, 96_870, 4)).toEqual([92_000, 94_000, 96_000]);
    expect(niceTicks(0.21, 0.29, 4)).toEqual([0.22, 0.24, 0.26, 0.28]);
    expect(niceTicks(5, 5)).toEqual([5]);
    expect(niceTicks(Number.NaN, 1)).toEqual([]);
  });

  it("formats values and times (India time)", () => {
    expect(formatValue(1234.5, "price")).toBe("$1,234.50");
    expect(formatValue(2.5e9, "compact")).toBe("$2.50B");
    expect(formatValue(-1.5, "pct")).toBe("-1.50%");
    const t = Date.UTC(2026, 11, 11, 6, 30); // 12:00 IST
    expect(formatTime(t, "time")).toBe("12:00");
    expect(formatTime(t, "date")).toBe("11 Dec");
    expect(formatTime(t, "date", true)).toBe("11 Dec 2026");
  });

  it("scales to the line, taking in a reference only when it is close by", () => {
    // a day's value between 4,320 and 4,480, with money invested far above it: left off the scale
    expect(valueRange([4_320, 4_400, 4_480], [7_244])).toEqual([4_320, 4_480]);
    // a month's value with the invested line running through it: on the scale
    expect(valueRange([3_600, 5_000, 6_870], [5_000, 7_244])).toEqual([3_600, 7_244]);
    // just below the line, within 60% of its range: on the scale
    expect(valueRange([100, 110], [95])).toEqual([95, 110]);
    // a flat line still gets a span to measure "close by" against
    expect(valueRange([50, 50], [50.5])).toEqual([50, 50.5]);
    expect(valueRange([50, 50], [80])).toEqual([50, 50]);
  });

  it("dates the clock times that start a day on the time axis", () => {
    const at = (h: number, m = 0) => Date.UTC(2026, 11, 11, h, m) - 5.5 * 3600e3; // IST clock times on 11 Dec
    const day = [at(8, 26), at(20, 26), at(32, 26)]; // 11 Dec 08:26 to 12 Dec 08:26
    expect(day.map((_, i) => axisTime(day, i, "time"))).toEqual(["11 Dec, 08:26", "20:26", "12 Dec, 08:26"]);
    const hours = [at(9), at(12), at(15)]; // within one day: clock times only
    expect(hours.map((_, i) => axisTime(hours, i, "time"))).toEqual(["09:00", "12:00", "15:00"]);
    expect(axisTime([at(9), at(240)], 0, "date")).toBe("11 Dec");
  });

  it("draws a sparkline within its box", () => {
    const d = sparkPath([1, 3, 2], 100, 20, 2);
    expect(d).toBe("M2.00,18.00L50.00,2.00L98.00,10.00");
    expect(sparkPath([5], 100, 20)).toBe("");
    expect(sparkPath([2, 2], 10, 10, 0)).toBe("M0.00,10.00L10.00,10.00");
  });

  it("splits an allocation into shares, ignoring negatives", () => {
    const slice = (key: string, value: number) => ({ key, label: key, value, colour: "#000" });
    expect(shares([slice("a", 75), slice("b", 25)])).toEqual([75, 25]);
    expect(shares([slice("a", 10), slice("b", -5)])).toEqual([100, 0]);
    expect(shares([slice("a", 0)])).toEqual([0]);
  });
});

describe("avatars and icons", () => {
  it("takes initials from the first and last names", () => {
    expect(initials("Local Admin")).toBe("LA");
    expect(initials("tara")).toBe("T");
    expect(initials("  Ravi  Kumar Shah ")).toBe("RS");
    expect(initials("")).toBe("?");
  });

  it("keeps a person's colour stable", () => {
    expect(avatarColour("Tara Mehta")).toBe(avatarColour("Tara Mehta"));
    expect(avatarColour("x")).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("names every icon the sidebar uses", () => {
    for (const link of NAV.flatMap((s) => s.links)) expect(ICON_NAMES).toContain(link.icon);
  });
});

describe("coins", () => {
  it("lists ten USDT pairs, each with an icon in public/coins", () => {
    expect(COINS).toHaveLength(10);
    expect(new Set(COINS.map((c) => c.symbol)).size).toBe(10);
    for (const c of COINS) {
      expect(c.pair).toBe(`${c.symbol}USDT`);
      expect(existsSync(join(process.cwd(), "public", c.icon)), c.icon).toBe(true);
    }
  });

  it("looks coins up by pair and symbol, any case", () => {
    expect(coinByPair("btcusdt")?.name).toBe("Bitcoin");
    expect(coinBySymbol("eth")?.pair).toBe("ETHUSDT");
    expect(coinBySymbol("NOPE")).toBeUndefined();
  });

  it("only links chart instruments the chart has", () => {
    const registry = readFileSync(join(process.cwd(), "src/lib/gochart/instruments.ts"), "utf8");
    for (const c of COINS.filter((x) => x.chartId)) expect(registry, c.chartId).toContain(c.chartId!);
  });
});

describe("market tickers", () => {
  const raw = { symbol: "BTCUSDT", lastPrice: "97432.10", priceChangePercent: "-1.25", highPrice: "98000", lowPrice: "95000.5", quoteVolume: "1234567890.5" };

  it("parses Binance's 24h ticker", () => {
    expect(parseTicker(raw, [1, 2])).toEqual({ pair: "BTCUSDT", price: 97432.1, changePct: -1.25, high: 98000, low: 95000.5, volume: 1234567890.5, spark: [1, 2] });
  });

  it("drops tickers with missing or zero prices", () => {
    expect(parseTicker({ ...raw, lastPrice: "0" }, [])).toBeNull();
    expect(parseTicker({ ...raw, highPrice: "abc" }, [])).toBeNull();
  });

  it("turns a miniTicker message into price and 24h change", () => {
    expect(fromMiniTicker({ c: "110", o: "100" })).toEqual({ price: 110, changePct: 10 });
    expect(fromMiniTicker({ c: "90", o: "100" })?.changePct).toBeCloseTo(-10);
    expect(fromMiniTicker({ c: "1" })).toBeNull();
    expect(fromMiniTicker(null)).toBeNull();
  });
});

describe("sidebar", () => {
  it("marks the current page, and sections below prefix links", () => {
    const users = NAV.flatMap((s) => s.links).find((l) => l.href === "/admin/users")!;
    const dash = NAV.flatMap((s) => s.links).find((l) => l.href === "/dashboard")!;
    expect(isActive(users, "/admin/users")).toBe(true);
    expect(isActive(users, "/admin/users/7")).toBe(true);
    expect(isActive(users, "/admin/usersx")).toBe(false);
    expect(isActive(dash, "/dashboard/x")).toBe(false);
  });

  it("links only to pages that exist", () => {
    const app = join(process.cwd(), "src/app");
    for (const link of NAV.flatMap((s) => s.links)) {
      const candidates = [join(app, link.href, "page.tsx"), join(app, "(app)", link.href, "page.tsx")];
      expect(candidates.some(existsSync), link.href).toBe(true);
    }
  });
});

describe("chart axis decimals", () => {
  it("shows only the decimals an axis step needs", async () => {
    const { stepDecimals, formatValue } = await import("@/components/ui/AreaChart");
    expect([2000, 1, 0.5, 0.02, 0.025, 2.5].map(stepDecimals)).toEqual([0, 0, 1, 2, 3, 1]);
    expect(formatValue(96000, "price", 0)).toBe("$96,000");
  });
});
