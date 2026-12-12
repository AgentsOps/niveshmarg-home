/** A dashboard coin's market figures, as the Markets and Watchlist tables show them. */
export interface CoinRow {
  pair: string;
  /** Null when Binance had no data for it. */
  price: number | null;
  changePct: number | null;
  low: number | null;
  high: number | null;
  /** Quote (USDT) volume over 24 hours. */
  volume: number | null;
  /** 4-hour closes over 7 days, oldest first. */
  week: number[];
  /** The user holds some. */
  held: boolean;
  /** On the user's watchlist. */
  watched: boolean;
}

export type SortKey = "name" | "price" | "change" | "volume";

/** Rows sorted by `key`; coins without the figure go last either way. */
export function sortCoinRows(rows: CoinRow[], key: SortKey, dir: "asc" | "desc", nameOf: (pair: string) => string): CoinRow[] {
  const val = (r: CoinRow): number | string | null => (key === "name" ? nameOf(r.pair) : key === "price" ? r.price : key === "change" ? r.changePct : r.volume);
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (typeof x === "string" ? x.localeCompare(y as string) : x - (y as number)) * sign;
  });
}
