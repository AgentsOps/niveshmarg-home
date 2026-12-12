import { BROKER_IDS } from "@/lib/brokers/brokers";
import { parsePageSize, TABLE_PAGE_SIZE } from "@/lib/pagination";

type Params = Record<string, string | string[] | undefined>;
const IST_DAY = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const JOURNAL_PATH = "/dashboard/journal";

export function journalDay(date: Date): string {
  return IST_DAY.format(date);
}

export function validDay(day: string): boolean {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === day;
}

export function parseJournalFilters(params: Params) {
  const read = (key: string) => (typeof params[key] === "string" ? params[key].trim().slice(0, 100) : "");
  const date = (key: string) => (validDay(read(key)) ? read(key) : "");
  const exchange = read("exchange");
  const direction = read("direction");
  const status = read("status");
  const month = read("month");
  const currency = read("currency");
  const page = read("page");
  return {
    exchange: exchange === "manual" || BROKER_IDS.some((broker) => broker === exchange) ? exchange : "",
    symbol: read("symbol").toUpperCase(),
    exactSymbol: read("exactSymbol").toUpperCase(),
    direction: direction === "long" || direction === "short" ? direction : "",
    status: status === "open" || status === "closed" || status === "orphaned" ? status : "",
    setup: read("setup"),
    tag: read("tag"),
    from: date("from"),
    to: date("to"),
    day: date("day"),
    month: /^\d{4}-\d{2}$/.test(month) && validDay(month + "-01") ? month : "",
    currency: /^[A-Z0-9+_-]{1,24}$/.test(currency) ? currency : "",
    size: parsePageSize(read("size")),
    page: /^\d{1,5}$/.test(page) ? Math.max(1, Number(page)) : 1,
  };
}

export type JournalFilters = ReturnType<typeof parseJournalFilters>;

export function journalQuery(filters: JournalFilters, overrides: Partial<JournalFilters> = {}): string {
  const params = Object.entries({ ...filters, ...overrides }).filter(
    ([key, value]) => value && !(key === "page" && value === 1) && !(key === "size" && value === TABLE_PAGE_SIZE),
  );
  return new URLSearchParams(params.map(([key, value]) => [key, String(value)])).toString();
}

export function journalHref(filters: JournalFilters, overrides: Partial<JournalFilters> = {}): string {
  const qs = journalQuery(filters, overrides);
  return qs ? JOURNAL_PATH + "?" + qs : JOURNAL_PATH;
}

export function journalId(raw: unknown): raw is string {
  return typeof raw === "string" && /^[1-9]\d{0,18}$/.test(raw) && BigInt(raw) <= BigInt("9223372036854775807");
}
