/**
 * The economic calendar (docs/plans/gochart-trader-tools.md §6), shared by the server route and
 * the page: this week's events from ForexFactory's weekly JSON, normalised, and the filters and
 * warnings the Economic calendar drawer and Live signals use.
 *
 * All five instruments are priced in US dollars, so USD events matter to each; other currencies'
 * events are shown by choice.
 */

export type Impact = "high" | "medium" | "low" | "holiday";

export interface CalendarEvent {
  /** time|currency|title */
  id: string;
  title: string;
  /** ISO code: USD, EUR, … */
  currency: string;
  /** Epoch seconds */
  time: number;
  impact: Impact;
  forecast: string;
  previous: string;
}

export type CurrencyFilter = "usd" | "majors" | "all";
export type ImpactFilter = "high" | "medium" | "all";

/** "Majors" for the filter: the currencies whose news moves the dollar, gold and crypto most */
export const MAJOR_CURRENCIES = ["USD", "EUR", "GBP", "JPY", "CNY"];
/** Signals this close to a high-impact USD event get a warning */
export const WARN_WINDOW_SEC = 30 * 60;

const IMPACTS: Record<string, Impact> = { high: "high", medium: "medium", low: "low", holiday: "holiday", "non-economic": "low" };

/** ForexFactory's weekly JSON ({title, country, date, impact, forecast, previous}[]) as events, by time. */
export function parseCalendar(raw: unknown): CalendarEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: CalendarEvent[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const ms = Date.parse(String(r.date ?? ""));
    const title = String(r.title ?? "").trim();
    const currency = String(r.country ?? "").trim().toUpperCase();
    if (!Number.isFinite(ms) || !title || !currency) continue;
    const time = Math.floor(ms / 1000);
    out.push({
      id: `${time}|${currency}|${title}`, title, currency, time,
      impact: IMPACTS[String(r.impact ?? "").toLowerCase()] ?? "low",
      forecast: String(r.forecast ?? ""), previous: String(r.previous ?? ""),
    });
  }
  return out.sort((a, b) => a.time - b.time || a.currency.localeCompare(b.currency) || a.title.localeCompare(b.title));
}

export function matchesFilter(e: CalendarEvent, currency: CurrencyFilter, impact: ImpactFilter): boolean {
  if (currency === "usd" && e.currency !== "USD") return false;
  if (currency === "majors" && !MAJOR_CURRENCIES.includes(e.currency)) return false;
  if (impact === "high" && e.impact !== "high") return false;
  if (impact === "medium" && e.impact !== "high" && e.impact !== "medium") return false;
  return true;
}

/** High-impact USD events within `windowSec` of `time`, either side. */
export function highImpactNear(events: CalendarEvent[], time: number, windowSec = WARN_WINDOW_SEC): CalendarEvent[] {
  return events.filter((e) => e.impact === "high" && e.currency === "USD" && Math.abs(e.time - time) <= windowSec);
}

/** "in 2h 14m", "in 3d 4h", "12m ago", "now" (within a minute). */
export function countdown(eventTime: number, nowSec: number): string {
  const d = eventTime - nowSec;
  const a = Math.abs(d);
  if (a < 60) return "now";
  const days = Math.floor(a / 86400);
  const hours = Math.floor((a % 86400) / 3600);
  const mins = Math.floor((a % 3600) / 60);
  const text = days ? `${days}d ${hours}h` : hours ? `${hours}h ${mins}m` : `${mins}m`;
  return d > 0 ? `in ${text}` : `${text} ago`;
}
