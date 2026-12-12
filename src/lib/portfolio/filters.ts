/**
 * The Transactions page's filters as URL parameters (?coin=BTC&side=buy&from=2026-12-01&to=…),
 * shared by the page and the CSV export. Dates are whole days in India time; "to" includes its day.
 */
import { coinByPair, coinBySymbol } from "@/lib/crypto/coins";
import type { Side, Trade } from "./positions";

export interface FilterValues {
  coin: string;
  side: "" | Side;
  from: string;
  to: string;
}

export interface Filter {
  values: FilterValues;
  symbol?: string;
  side?: Side;
  from?: number;
  to?: number;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Midnight at the start of `day` (YYYY-MM-DD) in India time, as epoch ms. */
export function istDayStart(day: string): number | undefined {
  if (!DAY.test(day)) return undefined;
  const t = Date.parse(`${day}T00:00:00+05:30`);
  return Number.isFinite(t) ? t : undefined;
}

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function get(params: Params, key: string): string {
  const v = params instanceof URLSearchParams ? params.get(key) : params[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export function parseFilter(params: Params): Filter {
  const coin = coinBySymbol(get(params, "coin"));
  const sideRaw = get(params, "side");
  const side = sideRaw === "buy" || sideRaw === "sell" ? sideRaw : undefined;
  const from = istDayStart(get(params, "from"));
  const toStart = istDayStart(get(params, "to"));
  return {
    values: {
      coin: coin?.symbol ?? "",
      side: side ?? "",
      from: from !== undefined ? get(params, "from") : "",
      to: toStart !== undefined ? get(params, "to") : "",
    },
    symbol: coin?.pair,
    side,
    from,
    to: toStart !== undefined ? toStart + 86_400_000 : undefined,
  };
}

/** The query string for a filter (empty values left out). */
export function filterQuery(values: FilterValues): string {
  const q = new URLSearchParams(Object.entries(values).filter(([, v]) => v) as [string, string][]);
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** The trades a filter keeps (the same rules as the database query in listTrades). */
export function applyFilter(trades: Trade[], f: Pick<Filter, "symbol" | "side" | "from" | "to">): Trade[] {
  return trades.filter(
    (t) =>
      (!f.symbol || t.symbol === f.symbol || coinByPair(t.symbol)?.pair === f.symbol) &&
      (!f.side || t.side === f.side) &&
      (f.from === undefined || t.executedAt >= f.from) &&
      (f.to === undefined || t.executedAt < f.to),
  );
}
