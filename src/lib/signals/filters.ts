/**
 * The Signals page's filters as URL parameters (?inst=BTC&tf=15m&source=SMC&status=open&from=…&to=…&page=2).
 * Dates are whole days in India time on the signal's bar time; "to" includes its day.
 */
import { INSTRUMENTS, TIMEFRAMES } from "@/lib/gochart/instruments";
import { parsePageSize, TABLE_PAGE_SIZE, type TablePageSize } from "@/lib/pagination";
import { istDayStart } from "@/lib/portfolio/filters";

export const SOURCES = ["SMC", "ICT", "PATTERN", "PRICE_ACTION"] as const;
export const SOURCE_LABELS: Record<string, string> = { SMC: "Smart Money Concepts", ICT: "ICT", PATTERN: "Chart pattern", PRICE_ACTION: "Price action" };

/** Status choices: "open" stands for both not-yet-closed statuses. */
export const STATUS_CHOICES = [
  { value: "open", label: "Open", statuses: ["DETECTED", "ACTIVE"] },
  { value: "TARGET_HIT", label: "Target hit", statuses: ["TARGET_HIT"] },
  { value: "STOPPED", label: "Stopped", statuses: ["STOPPED"] },
  { value: "EXPIRED", label: "Expired", statuses: ["EXPIRED"] },
] as const;

export interface SignalFilterValues {
  inst: string;
  tf: string;
  source: string;
  status: string;
  from: string;
  to: string;
}

export interface SignalFilter {
  values: SignalFilterValues;
  canonicalId?: string;
  timeframe?: string;
  source?: string;
  statuses?: string[];
  /** Epoch ms, inclusive. */
  from?: number;
  /** Epoch ms, exclusive. */
  to?: number;
  /** 1-based. */
  page: number;
  size: TablePageSize;
}

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function get(params: Params, key: string): string {
  const v = params instanceof URLSearchParams ? params.get(key) : params[key];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export function parseSignalFilter(params: Params): SignalFilter {
  const inst = INSTRUMENTS.find((i) => i.short === get(params, "inst").toUpperCase());
  const tfRaw = get(params, "tf");
  const tf = (TIMEFRAMES as readonly string[]).includes(tfRaw) ? tfRaw : "";
  const sourceRaw = get(params, "source").toUpperCase();
  const source = (SOURCES as readonly string[]).includes(sourceRaw) ? sourceRaw : "";
  const status = STATUS_CHOICES.find((c) => c.value === get(params, "status"));
  const from = istDayStart(get(params, "from"));
  const toStart = istDayStart(get(params, "to"));
  const page = Math.max(1, Math.min(10_000, Math.floor(Number(get(params, "page")) || 1)));
  return {
    values: {
      inst: inst?.short ?? "",
      tf,
      source,
      status: status?.value ?? "",
      from: from !== undefined ? get(params, "from") : "",
      to: toStart !== undefined ? get(params, "to") : "",
    },
    canonicalId: inst?.id,
    timeframe: tf || undefined,
    source: source || undefined,
    statuses: status ? [...status.statuses] : undefined,
    from,
    to: toStart !== undefined ? toStart + 86_400_000 : undefined,
    page,
    size: parsePageSize(get(params, "size")),
  };
}

/** The filter as a query string ("" when empty, else starting with "?"), with an optional page. */
export function signalQuery(values: SignalFilterValues, page = 1, size: TablePageSize = TABLE_PAGE_SIZE): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) if (v) q.set(k, v);
  if (size !== TABLE_PAGE_SIZE) q.set("size", String(size));
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `?${s}` : "";
}
