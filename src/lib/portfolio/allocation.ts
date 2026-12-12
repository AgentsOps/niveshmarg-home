/** The holdings' value grouped by coin or by the coin's category, largest first. */
import { coinByPair } from "@/lib/crypto/coins";

export type AllocationBy = "coin" | "category";

export interface AllocationGroup {
  key: string;
  label: string;
  value: number;
  /** The coin's symbol (grouped by coin only), for its icon. */
  symbol?: string;
}

export function groupHoldings(holdings: { symbol: string; value: number | null }[], by: AllocationBy): AllocationGroup[] {
  const out = new Map<string, AllocationGroup>();
  for (const h of holdings) {
    if (h.value === null || h.value <= 0) continue;
    const coin = coinByPair(h.symbol);
    const key = by === "coin" ? h.symbol : (coin?.category ?? "Other");
    const g = out.get(key) ?? { key, label: by === "coin" ? (coin?.name ?? h.symbol) : key, value: 0, symbol: by === "coin" ? (coin?.symbol ?? h.symbol) : undefined };
    g.value += h.value;
    out.set(key, g);
  }
  return [...out.values()].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}
