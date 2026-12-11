/**
 * Prior-period highs and lows: the previous month, week, day and trading session (ported from
 * niveshmarg-edge's apps/quant/levels.py, in UTC: every instrument here keeps UTC session days).
 *
 * A week starts on Monday, a month on the 1st. The prior period is always the one just before
 * the current one on the calendar (the prior day: the last session day before today), never an
 * older one standing in for a missing one: a prior period with no candles is reported missing.
 * The prior session is whichever of Asia, London and New York closed last. Each level carries
 * the time of the bar that printed it and whether price has traded through it since its period
 * ended. Bars are the finest available for each day: intraday bars where a day has them, the
 * daily bar otherwise.
 */
import { pyRound, type Bar } from "./core";

export interface SessionWindow {
  name: string;
  start: string; // "HH:MM" UTC
  end: string; // earlier than start: the window ends the next day
}

/** The builder's Session node windows (edge apps/strategies/nodes/smc.py), in UTC. */
export const CRYPTO_SESSIONS: SessionWindow[] = [
  { name: "Asia", start: "00:00", end: "09:00" },
  { name: "London", start: "08:00", end: "16:30" },
  { name: "New York", start: "13:30", end: "21:00" },
];

const PERIODS: [string, string, string][] = [
  ["month", "M", "Prior month"],
  ["week", "W", "Prior week"],
  ["day", "D", "Prior day"],
  ["session", "S", "Prior session"],
];

const DAY = 86400;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type Row = { time: number; high: number; low: number; day: number };

/** UTC day number (days since the epoch) of an epoch-seconds time. */
const dayOf = (t: number) => Math.floor(t / DAY);
const pad = (n: number) => String(n).padStart(2, "0");
const date = (day: number) => new Date(day * DAY * 1000);
const fmtMonth = (day: number) => `${MONTHS[date(day).getUTCMonth()]} ${date(day).getUTCFullYear()}`;
const fmtDayMon = (day: number) => `${pad(date(day).getUTCDate())} ${MONTHS[date(day).getUTCMonth()]}`;
const fmtWeekday = (day: number) => `${WEEKDAYS[date(day).getUTCDay()]} ${fmtDayMon(day)}`;
const monthStart = (day: number) => {
  const d = date(day);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000 / DAY;
};
const prevMonth = (day: number) => monthStart(monthStart(day) - 1);
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

function rowsOf(bars: Bar[] | null | undefined): Row[] {
  return (bars || [])
    .filter((b) => Number.isFinite(b.time) && Number.isFinite(b.high) && Number.isFinite(b.low))
    .map((b) => ({ time: b.time, high: b.high, low: b.low, day: dayOf(b.time) }))
    .sort((a, b) => a.time - b.time);
}

/** Intraday bars, plus the daily bar of every day the intraday bars do not cover. */
function mergeBars(daily: Bar[] | null | undefined, intraday: Bar[] | null | undefined): Row[] {
  const fine = rowsOf(intraday);
  const covered = new Set(fine.map((r) => r.day));
  return [...rowsOf(daily).filter((r) => !covered.has(r.day)), ...fine].sort((a, b) => a.time - b.time);
}

function extremes(rows: Row[], after: Row[]) {
  let hi = rows[0];
  let lo = rows[0];
  for (const r of rows) {
    if (r.high > hi.high) hi = r;
    if (r.low < lo.low) lo = r;
  }
  return {
    high: pyRound(hi.high, 8),
    high_time: hi.time,
    low: pyRound(lo.low, 8),
    low_time: lo.time,
    high_swept: after.some((r) => r.high > hi.high),
    low_swept: after.some((r) => r.low < lo.low),
  };
}

export interface PriorLevels {
  periods: Record<string, any>;
  missing: { period: string; reason: string }[];
}

/**
 * The prior month, week, day and session highs and lows at `nowSec`. `isSessionDay(day)` says
 * which UTC days (days since the epoch) trade, for the prior day and session.
 */
export function priorPeriodLevels(
  daily: Bar[] | null | undefined,
  intraday: Bar[] | null | undefined,
  nowSec: number,
  sessions: SessionWindow[] = CRYPTO_SESSIONS,
  isSessionDay: (day: number) => boolean = () => true,
): PriorLevels {
  const bars = mergeBars(daily, intraday);
  const today = dayOf(nowSec);
  const weekday = (date(today).getUTCDay() + 6) % 7; // Monday 0
  const weekStart = today - weekday;
  let priorDay = today - 1;
  for (let k = 0; k < 31; k++) {
    if (isSessionDay(priorDay)) break;
    priorDay -= 1;
  }
  const spans: [string, number, number, string][] = [
    ["month", prevMonth(today), monthStart(today), fmtMonth(prevMonth(today))],
    ["week", weekStart - 7, weekStart, `week of ${fmtDayMon(weekStart - 7)}`],
    ["day", priorDay, priorDay + 1, fmtWeekday(priorDay)],
  ];

  const periods: Record<string, any> = {};
  const missing: { period: string; reason: string }[] = [];
  for (const [key, first, afterLast, label] of spans) {
    const start = first * DAY;
    const end = afterLast * DAY;
    const rows = bars.filter((r) => r.time >= start && r.time < end);
    if (!rows.length) {
      missing.push({ period: key, reason: `No candles stored for ${label}.` });
      continue;
    }
    periods[key] = { label, start, end, ...extremes(rows, bars.filter((r) => r.time >= end)) };
  }

  // The session that closed last: the latest window, over the last week, ending by now
  let best: [number, number, string, number] | null = null;
  for (let back = 0; back < 8; back++) {
    const day = today - back;
    if (!isSessionDay(day)) continue;
    for (const w of sessions) {
      const s = minutes(w.start);
      const e = minutes(w.end);
      const start = day * DAY + s * 60;
      const end = (e <= s ? day + 1 : day) * DAY + e * 60;
      if (end <= nowSec && (best === null || end > best[1])) best = [start, end, w.name, day];
    }
  }
  if (best === null) {
    missing.push({ period: "session", reason: "No session has closed in the last week." });
  } else {
    const [start, end, name, day] = best;
    const label = sessions.length > 1 ? `${name} · ${fmtWeekday(day)}` : fmtWeekday(day);
    // One session a day: the day's bars are the session's; several: only intraday bars place one
    const rows = sessions.length === 1 ? bars.filter((r) => r.day === day) : rowsOf(intraday).filter((r) => r.time >= start && r.time < end);
    if (!rows.length) {
      missing.push({ period: "session", reason: `No intraday candles stored for the ${label} session.` });
    } else {
      periods.session = { label, session: name, start, end, ...extremes(rows, bars.filter((r) => r.time >= end)) };
    }
  }
  return { periods, missing };
}

/** The periods as one row per line: key (pmh … psl), period, side, short label, name, price, time, swept. */
export function levelRows(result: PriorLevels): Record<string, any>[] {
  const rows: Record<string, any>[] = [];
  for (const [key, letter, name] of PERIODS) {
    const p = result.periods[key];
    if (!p) continue;
    for (const side of ["high", "low"] as const) {
      rows.push({
        key: `p${letter.toLowerCase()}${side[0]}`,
        period: key,
        side,
        label: `P${letter}${side[0].toUpperCase()}`,
        name: `${name} ${side}`,
        period_label: p.label,
        price: p[side],
        time: p[`${side}_time`],
        swept: p[`${side}_swept`],
      });
    }
  }
  return rows;
}
