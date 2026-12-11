/**
 * Exchange sessions: when the world's main stock exchanges trade, as TradingView's Trading
 * Sessions study marks them. Each exchange's hours are kept in its own time zone, so daylight
 * saving moves London and New York (and Sydney) on the chart by itself. Weekdays only; exchange
 * holidays are not known here and are not skipped.
 *
 * Pure time maths and the session boxes read off the chart's own bars: a box runs from a
 * session's open to its close, from the highest high to the lowest low of the bars inside it.
 * The Studies panel (features/studies.ts) draws them.
 */
import type { Bar } from '../datafeed';

export interface ExchangeSession {
    key: string;
    /** The name written on the chart. */
    label: string;
    exchange: string;
    /** IANA time zone the hours are in. */
    zone: string;
    /** "HH:MM" local, both on the same day. */
    open: string;
    close: string;
    color: string;
    /** Drawn until switched off. */
    on: boolean;
}

export const EXCHANGE_SESSIONS: readonly ExchangeSession[] = [
    { key: 'sydney', label: 'Sydney', exchange: 'ASX', zone: 'Australia/Sydney', open: '10:00', close: '16:00', color: '#0ea5e9', on: false },
    { key: 'tokyo', label: 'Tokyo', exchange: 'TSE', zone: 'Asia/Tokyo', open: '09:00', close: '15:30', color: '#ec4899', on: true },
    { key: 'india', label: 'India', exchange: 'NSE', zone: 'Asia/Kolkata', open: '09:15', close: '15:30', color: '#f97316', on: true },
    { key: 'london', label: 'London', exchange: 'LSE', zone: 'Europe/London', open: '08:00', close: '16:30', color: '#6366f1', on: true },
    { key: 'newyork', label: 'New York', exchange: 'NYSE', zone: 'America/New_York', open: '09:30', close: '16:00', color: '#22c55e', on: true },
];

/** Boxes are drawn on intervals up to this (a 4h bar is most of a session). */
export const MAX_SESSION_STEP = 3600;
export const MIN_SESSION_DAYS = 1;
export const MAX_SESSION_DAYS = 30;
export const DEFAULT_SESSION_DAYS = 10;

const DAY = 86400;
const formatters = new Map<string, Intl.DateTimeFormat>();

function partsIn(zone: string, sec: number): Record<string, number> {
    let f = formatters.get(zone);
    if (!f) {
        f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
        formatters.set(zone, f);
    }
    const out: Record<string, number> = {};
    for (const p of f.formatToParts(new Date(sec * 1000))) {
        if (p.type !== 'literal') out[p.type] = Number(p.value);
    }
    if (out.hour === 24) out.hour = 0;
    return out;
}

/** `zone`'s offset from UTC at `sec` (epoch seconds), in seconds (IST: 19800). */
export function zoneOffset(zone: string, sec: number): number {
    const p = partsIn(zone, Math.floor(sec));
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / 1000;
    return asUtc - Math.floor(sec);
}

/** Epoch seconds of a local wall-clock time in `zone` (`month` 1–12). */
export function localToUtc(zone: string, year: number, month: number, day: number, hour: number, minute: number): number {
    const wall = Date.UTC(year, month - 1, day, hour, minute) / 1000;
    const first = wall - zoneOffset(zone, wall);
    const second = wall - zoneOffset(zone, first);
    return second;
}

function hhmm(text: string): [number, number] {
    const [h, m] = text.split(':').map(Number);
    return [h || 0, m || 0];
}

export interface SessionWindow {
    key: string;
    open: number;
    close: number;
}

/** Every weekday window of `s` (epoch seconds) that overlaps `from`–`to`, oldest first. */
export function sessionWindows(s: ExchangeSession, from: number, to: number): SessionWindow[] {
    const start = partsIn(s.zone, from - DAY);
    const [oh, om] = hhmm(s.open);
    const [ch, cm] = hhmm(s.close);
    const out: SessionWindow[] = [];
    for (let i = 0; i < 400; i += 1) {
        const date = new Date(Date.UTC(start.year, start.month - 1, start.day + i));
        const [y, m, d] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
        const open = localToUtc(s.zone, y, m, d, oh, om);
        if (open > to) break;
        const weekday = date.getUTCDay();
        if (weekday === 0 || weekday === 6) continue;
        const close = localToUtc(s.zone, y, m, d, ch, cm);
        if (close > from) out.push({ key: s.key, open, close });
    }
    return out;
}

export interface SessionBox extends SessionWindow {
    label: string;
    color: string;
    high: number;
    low: number;
    /** Still trading at the last bar. */
    live: boolean;
}

/**
 * The session boxes of the exchanges switched on in `parts`, the last `days` sessions of each
 * that have bars, from the chart's `bars` (times in ms). A bar belongs to a session when any of
 * it falls inside (a 1h bar from 09:00 counts for a 09:30 open). Exchanges in `skip` are left
 * out. Nothing on intervals above MAX_SESSION_STEP.
 */
export function sessionBoxes(bars: Bar[], parts: Record<string, boolean>, days = DEFAULT_SESSION_DAYS, skip: string[] = []): SessionBox[] {
    if (!Array.isArray(bars) || !bars.length) return [];
    const times = bars.map((b) => Math.floor(b.time / 1000));
    const step = barStep(times);
    if (step > MAX_SESSION_STEP) return [];
    const count = Math.min(MAX_SESSION_DAYS, Math.max(MIN_SESSION_DAYS, Math.round(days) || DEFAULT_SESSION_DAYS));
    const last = times[times.length - 1];
    // Enough calendar days for `count` weekdays with bars (weekends, a gap or two)
    const from = Math.max(times[0], last - (Math.ceil(count * 1.5) + 4) * DAY);
    const out: SessionBox[] = [];
    for (const s of EXCHANGE_SESSIONS) {
        if (parts[s.key] === false || skip.includes(s.key)) continue;
        const boxes: SessionBox[] = [];
        for (const w of sessionWindows(s, from, last + step)) {
            let i = firstIndexAfter(times, w.open - step); // first bar ending after the open
            let high = -Infinity;
            let low = Infinity;
            for (; i < times.length && times[i] < w.close; i += 1) {
                const b = bars[i];
                if (Number.isFinite(b.high) && b.high > high) high = b.high;
                if (Number.isFinite(b.low) && b.low < low) low = b.low;
            }
            if (high === -Infinity || low === Infinity) continue;
            boxes.push({ ...w, label: s.label, color: s.color, high, low, live: w.close > last + step });
        }
        out.push(...boxes.slice(-count));
    }
    return out;
}

/** The chart's bar interval in seconds (smallest gap between the last bars). */
function barStep(times: number[]): number {
    let step = Infinity;
    for (let i = Math.max(1, times.length - 50); i < times.length; i += 1) {
        const gap = times[i] - times[i - 1];
        if (gap > 0 && gap < step) step = gap;
    }
    return Number.isFinite(step) ? step : DAY;
}

/** Index of the first time strictly after `t`. */
function firstIndexAfter(times: number[], t: number): number {
    let lo = 0;
    let hi = times.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (times[mid] > t) hi = mid;
        else lo = mid + 1;
    }
    return lo;
}

/**
 * The exchange whose hours are the chart's own: an NSE / BSE chart has bars only in India's
 * session, so its box would only repeat each day's range. Null for 24×7 markets.
 */
export function ownSession(canonicalId: string): string | null {
    const venue = String(canonicalId || '').split(':')[0].toUpperCase();
    return venue === 'NSE' || venue === 'BSE' ? 'india' : null;
}

const IST_CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function duration(sec: number): string {
    const mins = Math.max(0, Math.round(sec / 60));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
    return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

export interface SessionClock {
    /** The current or next session's hours in IST, "13:30–22:00 IST". */
    ist: string;
    open: boolean;
    /** "open · closes in 2h 05m" or "opens in 5h 20m". */
    state: string;
}

/** Where `s` stands at `now` (epoch seconds): open or not, and its hours in IST today. */
export function sessionClock(s: ExchangeSession, now: number): SessionClock {
    const windows = sessionWindows(s, now, now + 8 * DAY);
    const w = windows.find((x) => x.close > now);
    if (!w) return { ist: '', open: false, state: '' };
    const ist = `${IST_CLOCK.format(new Date(w.open * 1000))}–${IST_CLOCK.format(new Date(w.close * 1000))} IST`;
    const open = w.open <= now;
    return { ist, open, state: open ? `open · closes in ${duration(w.close - now)}` : `opens in ${duration(w.open - now)}` };
}
