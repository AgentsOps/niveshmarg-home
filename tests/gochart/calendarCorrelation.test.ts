/**
 * Phase D: the economic calendar (src/lib/gochart/calendar.ts, src/server/market/calendar.ts) and
 * correlation (src/lib/quant/correlation.ts, src/server/market/correlation.ts).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { countdown, highImpactNear, matchesFilter, parseCalendar } from "@/lib/gochart/calendar";
import { findInstrument } from "@/lib/gochart/instruments";
import type { Bar } from "@/lib/quant/core";
import { matchedReturns, pearson, rollingCorrelation } from "@/lib/quant/correlation";
import { calendarPayload, resetCalendar } from "@/server/market/calendar";
import { correlationPayload } from "@/server/market/correlation";
import { forgetHistory } from "@/server/market/history";

const candles = (key: string): Bar[] => JSON.parse(readFileSync(join(__dirname, "fixtures", `candles_${key}.json`), "utf8"));

const FEED = [
  { title: "Non-Farm Employment Change", country: "USD", date: "2026-12-11T08:30:00-05:00", impact: "High", forecast: "180K", previous: "150K" },
  { title: "German ZEW", country: "EUR", date: "2026-12-09T05:00:00-05:00", impact: "Medium", forecast: "", previous: "1.2" },
  { title: "Bank Holiday", country: "JPY", date: "2026-12-08T00:00:00-05:00", impact: "Holiday", forecast: "", previous: "" },
  { title: "Crude Oil Inventories", country: "USD", date: "2026-12-10T10:30:00-05:00", impact: "Low", forecast: "", previous: "" },
  { title: "no date", country: "USD", date: "soon", impact: "High" },
  null,
];
const NFP = Date.UTC(2026, 11, 11, 13, 30) / 1000;

describe("the economic calendar", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetCalendar();
  });

  it("reads ForexFactory's weekly JSON into events in time order, skipping broken rows", () => {
    const events = parseCalendar(FEED);
    expect(events.map((e) => e.title)).toEqual(["Bank Holiday", "German ZEW", "Crude Oil Inventories", "Non-Farm Employment Change"]);
    expect(events[3]).toEqual({ id: `${NFP}|USD|Non-Farm Employment Change`, title: "Non-Farm Employment Change", currency: "USD", time: NFP, impact: "high", forecast: "180K", previous: "150K" });
    expect(events[0].impact).toBe("holiday");
    expect(parseCalendar({ not: "a list" })).toEqual([]);
  });

  it("filters by currency and impact, and warns on high-impact USD news within 30 minutes", () => {
    const events = parseCalendar(FEED);
    const pick = (c: "usd" | "majors" | "all", i: "high" | "medium" | "all") => events.filter((e) => matchesFilter(e, c, i)).map((e) => e.title);
    expect(pick("usd", "high")).toEqual(["Non-Farm Employment Change"]);
    expect(pick("usd", "all")).toEqual(["Crude Oil Inventories", "Non-Farm Employment Change"]);
    expect(pick("majors", "medium")).toEqual(["German ZEW", "Non-Farm Employment Change"]);
    expect(pick("all", "all")).toHaveLength(4);
    expect(highImpactNear(events, NFP - 29 * 60).map((e) => e.title)).toEqual(["Non-Farm Employment Change"]);
    expect(highImpactNear(events, NFP + 30 * 60)).toHaveLength(1);
    expect(highImpactNear(events, NFP + 31 * 60)).toEqual([]);
  });

  it("writes countdowns", () => {
    expect(countdown(1000, 1000)).toBe("now");
    expect(countdown(1000 + 2 * 3600 + 14 * 60, 1000)).toBe("in 2h 14m");
    expect(countdown(1000 + 3 * 86400 + 4 * 3600, 1000)).toBe("in 3d 4h");
    expect(countdown(1000, 1000 + 12 * 60)).toBe("12m ago");
  });

  it("keeps the feed an hour, and serves the last copy marked stale when a refresh fails", async () => {
    let calls = 0;
    let fail = false;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      return fail ? new Response("busy", { status: 429 }) : new Response(JSON.stringify(FEED), { status: 200 });
    });
    const t0 = Date.UTC(2026, 11, 9);
    const a = await calendarPayload(t0);
    expect(a).toMatchObject({ source: "nfs.faireconomy.media", stale: false, error: null });
    expect(a.events).toHaveLength(4);
    await calendarPayload(t0 + 30 * 60_000);
    expect(calls).toBe(1);
    fail = true;
    const b = await calendarPayload(t0 + 61 * 60_000);
    expect(calls).toBe(2);
    expect(b).toMatchObject({ stale: true, error: "the calendar feed answered 429" });
    expect(b.events).toHaveLength(4);
    await calendarPayload(t0 + 62 * 60_000); // retried only after 5 minutes
    expect(calls).toBe(2);
  });

  it("can be turned off", async () => {
    vi.stubEnv("ECONOMIC_CALENDAR_URL", "");
    const p = await calendarPayload();
    expect(p.events).toEqual([]);
    expect(p.error).toMatch(/turned off/);
  });
});

describe("correlation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const series = (closes: number[], start = 0, step = 86400): Bar[] => closes.map((c, i) => ({ time: start + i * step, open: c, high: c, low: c, close: c, volume: 1 }));

  it("measures 1 for moves together, -1 for opposite moves, and nothing on too few", () => {
    const x = [0.01, -0.02, 0.03, 0.01, -0.01, 0.02, -0.03, 0.01, 0.02, -0.01, 0.015];
    expect(pearson(x, x.map((v) => 2 * v))).toBeCloseTo(1, 10);
    expect(pearson(x, x.map((v) => -v))).toBeCloseTo(-1, 10);
    expect(pearson(x.slice(0, 9), x.slice(0, 9))).toBeNull();
    expect(pearson(x, x.map(() => 0.01))).toBeNull();
    expect(pearson(x, x.map((v) => -v), 10)).toBeCloseTo(-1, 10);
  });

  it("matches bars by period even when one venue opens them an hour later, and skips the other's gaps", () => {
    const a = series([100, 101, 103, 102, 104, 106], 0, 4 * 3600);
    const b = series([50, 51, 52, 53, 54, 55], 3600, 4 * 3600); // opens at 01:00, 05:00, …
    const m = matchedReturns(a, b, 4 * 3600);
    expect(m.x).toHaveLength(5);
    expect(m.times[0]).toBe(4 * 3600);
    // gold closed on two days: the return spans the gap on both
    const crypto = series([100, 110, 121, 133.1, 146.41]);
    const gold = [series([10])[0], ...series([11, 12.1], 3 * 86400)];
    const g = matchedReturns(crypto, gold, 86400);
    expect(g.x.map((v) => Math.round(v * 1e4) / 1e4)).toEqual([0.2859, 0.0953]);
    expect(g.y.map((v) => Math.round(v * 1e4) / 1e4)).toEqual([0.0953, 0.0953]);
  });

  it("rolls the correlation over a window", () => {
    const x = Array.from({ length: 40 }, (_, i) => Math.sin(i));
    const out = rollingCorrelation(x.map((_, i) => i), x, x, 30);
    expect(out).toHaveLength(11);
    expect(out.every((p) => Math.abs(p.value - 1) < 1e-9)).toBe(true);
  });

  it("builds the drawer's rows: daily, rolling and the chart's interval, with the metals' reason", async () => {
    const daily = candles("BTCUSDT_1d");
    const hourly = candles("ETHUSDT_1h");
    // ETH moves with BTC (the same closes scaled); SOL opposite (their inverse)
    const shape = (rows: Bar[], sym: string) => rows.map((b) => {
      const f = (v: number) => (sym === "ETHUSDT" ? v * 0.05 : sym === "SOLUSDT" ? 1e7 / v : v);
      return { ...b, open: f(b.open), high: Math.max(f(b.high), f(b.low)), low: Math.min(f(b.high), f(b.low)), close: f(b.close) };
    });
    vi.stubGlobal("fetch", async (url: string) => {
      const u = new URL(url);
      const sym = u.searchParams.get("symbol")!;
      const tf = u.searchParams.get("interval")!;
      const limit = Number(u.searchParams.get("limit"));
      const rows = shape(tf === "1d" ? daily : hourly, sym).slice(-limit);
      const body = rows.map((b) => [b.time * 1000, String(b.open), String(b.high), String(b.low), String(b.close), String(b.volume), b.time * 1000 + 1, "0", 1, "0", "0", "0"]);
      return new Response(JSON.stringify(body), { status: 200 });
    });
    vi.stubEnv("OANDA_API_TOKEN", "");
    for (const id of ["btc", "eth", "sol"]) forgetHistory(findInstrument(id)!);
    const now = (Math.max(daily[daily.length - 1].time + 86400, hourly[hourly.length - 1].time + 3600) + 60) * 1000;
    const p = await correlationPayload(findInstrument("btc")!, "1h", now);
    const row = (s: string) => p.rows.find((r) => r.short === s)!;
    expect(p.rows.map((r) => r.short)).toEqual(["ETH", "SOL", "XAU", "XAG"]);
    expect(row("ETH")).toMatchObject({ d30: 1, d90: 1, recent: 1, recent_n: 500, error: null });
    expect(row("SOL")).toMatchObject({ d30: -1, d90: -1, recent: -1 });
    expect(row("ETH").rolling).toHaveLength(90);
    expect(row("XAU").error).toMatch(/OANDA/);
    expect(row("XAU").d30).toBeNull();
  });
});
