import { journalDay } from "@/lib/journal/filters";
import { addDec, divDec, subDec } from "@/server/brokers/numbers";
import { summarizeJournal } from "./stats";
import type { JournalAnalyticsTrade } from "./store";

const DAY_MS = 86_400_000;
export const JOURNAL_RANGES = ["30", "90"] as const;
export type JournalRange = (typeof JOURNAL_RANGES)[number];
export const JOURNAL_BREAKDOWNS = { symbol: "Symbol", direction: "Direction", setup: "Setup" } as const;
export type JournalBreakdown = keyof typeof JOURNAL_BREAKDOWNS;

export function journalAnalyticsWindow(range: JournalRange, now = new Date()) {
  const to = journalDay(now);
  const today = Date.parse(`${to}T00:00:00+05:30`);
  const start = today - (Number(range) - 1) * DAY_MS;
  return { from: journalDay(new Date(start)), to, start, end: today + DAY_MS - 1 };
}

export function journalAnalytics(
  trades: JournalAnalyticsTrade[],
  requestedCurrency: string,
  group: JournalBreakdown,
  { start, end }: ReturnType<typeof journalAnalyticsWindow>,
) {
  const byCurrency = new Map<string, JournalAnalyticsTrade[]>();
  for (const trade of trades) {
    const bucket = byCurrency.get(trade.currency);
    if (bucket) bucket.push(trade);
    else byCurrency.set(trade.currency, [trade]);
  }
  const currencies = [...byCurrency.keys()].sort(
    (a, b) => byCurrency.get(b)!.length - byCurrency.get(a)!.length || a.localeCompare(b),
  );
  const currency = byCurrency.has(requestedCurrency) ? requestedCurrency : currencies[0];
  if (!currency) return null;
  const selected = byCurrency.get(currency)!;
  const { count, net, winRate, factor } = summarizeJournal(selected, currency);

  const grouped = new Map<string | null, { count: number; net: string }>();
  const byCloseTime = new Map<number, string>();
  for (const trade of selected) {
    const key = trade[group];
    const row = grouped.get(key) ?? { count: 0, net: "0" };
    row.count++;
    row.net = addDec(row.net, trade.netPnl);
    grouped.set(key, row);
    const time = trade.closedAt.getTime();
    byCloseTime.set(time, addDec(byCloseTime.get(time) ?? "0", trade.netPnl));
  }

  const closes = [...byCloseTime].sort(([a], [b]) => a - b);
  const points = [{ t: Math.min(start, closes[0][0] - 1), v: 0 }];
  const peaks = [...points];
  let equity = "0";
  let peak = "0";
  let peakAt = start;
  let maximum = "0";
  let peakToTrough: { peakAt: number; troughAt: number } | null = null;
  for (const [time, pnl] of closes) {
    equity = addDec(equity, pnl);
    const change = subDec(equity, peak);
    if (!change.startsWith("-")) {
      peak = equity;
      peakAt = time;
    } else {
      const drop = subDec(peak, equity);
      if (subDec(maximum, drop).startsWith("-")) {
        maximum = drop;
        peakToTrough = { peakAt, troughAt: time };
      }
    }
    points.push({ t: time, v: Number(equity) });
    peaks.push({ t: time, v: Number(peak) });
  }
  if (end > points[points.length - 1].t) {
    points.push({ t: end, v: Number(equity) });
    peaks.push({ t: end, v: Number(peak) });
  }

  const breakdown = [...grouped].map(([key, row]) => ({
    key,
    count: row.count,
    net: Number(row.net),
    average: Number(divDec(row.net, String(row.count))),
  }));
  breakdown.sort((a, b) => b.net - a.net || (a.key ?? "").localeCompare(b.key ?? ""));

  return {
    currencies,
    currency,
    count,
    net,
    winRate,
    factor,
    breakdown,
    points,
    peaks,
    currentDrawdown: Number(subDec(peak, equity)),
    maximumDrawdown: Number(maximum),
    peakToTrough,
  };
}
