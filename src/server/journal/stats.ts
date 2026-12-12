import { journalDay } from "@/lib/journal/filters";
import { COMBINED_CURRENCY, CURRENCIES } from "@/lib/journal/trades";
import { addDec, subDec } from "@/server/brokers/numbers";
import type { ClosedResult } from "./store";

export function summarizeJournal(results: ClosedResult[], requested: string) {
  const counts = new Map<string, number>();
  for (const trade of results) counts.set(trade.currency, (counts.get(trade.currency) ?? 0) + 1);
  const ranked = [...counts.keys()].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a.localeCompare(b));
  const options = [...new Set([...CURRENCIES, ...ranked, COMBINED_CURRENCY])];
  const currency = options.includes(requested) ? requested : (ranked[0] ?? "USDT");
  const matched = results.filter((trade) =>
    currency === COMBINED_CURRENCY
      ? trade.currency === "USD" || trade.currency === "USDT"
      : trade.currency === currency,
  );
  const days = new Map<string, string>();
  const points: { t: number; v: number }[] = [];
  let sum = "0";
  let gains = "0";
  let losses = "0";
  let wins = 0;
  let losing = 0;
  let best = -Infinity;
  let worst = Infinity;

  if (matched.length) points.push({ t: matched[0].closedAt.getTime() - 1, v: 0 });
  for (const trade of matched) {
    const value = Number(trade.netPnl);
    const day = journalDay(trade.closedAt);
    sum = addDec(sum, trade.netPnl);
    days.set(day, addDec(days.get(day) ?? "0", trade.netPnl));
    const point = { t: trade.closedAt.getTime(), v: Number(sum) };
    if (points.at(-1)?.t === point.t) points[points.length - 1] = point;
    else points.push(point);
    best = Math.max(best, value);
    worst = Math.min(worst, value);
    if (value > 0) {
      wins++;
      gains = addDec(gains, trade.netPnl);
    } else if (value < 0) {
      losing++;
      losses = subDec(losses, trade.netPnl);
    }
  }

  return {
    currency,
    options,
    days,
    points,
    count: matched.length,
    net: Number(sum),
    winRate: matched.length ? wins / matched.length : null,
    factor: losing ? Number(gains) / Number(losses) : wins ? Infinity : null,
    expectancy: matched.length ? Number(sum) / matched.length : null,
    averageWin: wins ? Number(gains) / wins : null,
    averageLoss: losing ? -Number(losses) / losing : null,
    best: matched.length ? best : null,
    worst: matched.length ? worst : null,
  };
}
