/**
 * This week's economic calendar for the Economic calendar drawer (src/lib/gochart/calendar.ts),
 * from ForexFactory's weekly JSON, kept an hour. The feed is unofficial and states no terms of
 * use: ECONOMIC_CALENDAR_URL points it elsewhere, and set empty it turns the calendar off.
 * When a refresh fails, the last copy is served marked stale.
 */
import { parseCalendar, type CalendarEvent } from "@/lib/gochart/calendar";
import { fetchWithTimeout } from "./candles";

export const DEFAULT_CALENDAR_URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";
const TTL_MS = 60 * 60_000;
/** After a failed refresh, try again this much later (the feed rate-limits) */
const RETRY_MS = 5 * 60_000;

export interface CalendarPayload {
  events: CalendarEvent[];
  source: string | null;
  fetched_at: number | null;
  stale: boolean;
  error: string | null;
}

interface State {
  at: number;
  events: CalendarEvent[] | null;
  fetchedAt: number | null;
  error: string | null;
  pending: Promise<void> | null;
}
const g = globalThis as unknown as { __gochartCalendar?: State };
const state: State = g.__gochartCalendar || (g.__gochartCalendar = { at: 0, events: null, fetchedAt: null, error: null, pending: null });

export function calendarUrl(): string | null {
  const v = process.env.ECONOMIC_CALENDAR_URL;
  if (v === undefined) return DEFAULT_CALENDAR_URL;
  return v.trim() || null;
}

async function refresh(url: string, now: number): Promise<void> {
  try {
    const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, 10_000);
    if (!res.ok) throw new Error(`the calendar feed answered ${res.status}`);
    const events = parseCalendar(await res.json());
    if (!events.length) throw new Error("the calendar feed returned no events");
    Object.assign(state, { at: now, events, fetchedAt: Math.floor(now / 1000), error: null });
  } catch (err) {
    // keep the last copy; try again after RETRY_MS
    Object.assign(state, { at: now - TTL_MS + RETRY_MS, error: err instanceof Error ? err.message : String(err) });
  }
}

export async function calendarPayload(now = Date.now()): Promise<CalendarPayload> {
  const url = calendarUrl();
  if (!url) return { events: [], source: null, fetched_at: null, stale: false, error: "The economic calendar is turned off (ECONOMIC_CALENDAR_URL is empty)." };
  if (now - state.at >= TTL_MS) {
    state.pending ||= refresh(url, now).finally(() => {
      state.pending = null;
    });
    await state.pending;
  }
  return {
    events: state.events ?? [],
    source: new URL(url).hostname,
    fetched_at: state.fetchedAt,
    stale: state.error !== null && state.events !== null,
    error: state.error,
  };
}

/** Forget the cached calendar (tests). */
export function resetCalendar(): void {
  Object.assign(state, { at: 0, events: null, fetchedAt: null, error: null, pending: null });
}
