/** The Performance page's tables: each coin's return, and realized gains month by month. */
import Badge from "@/components/ui/Badge";
import DataTable, { type Column } from "@/components/ui/DataTable";
import { formatPct, formatPrice, formatSignedPrice } from "@/lib/format/numbers";
import type { CoinReturn, MonthGain } from "@/lib/portfolio/returns";
import { CoinCell } from "./HoldingsTable";
import s from "./portfolio.module.css";

const tone = (v: number | null) => (v === null || v === 0 ? undefined : v > 0 ? s.up : s.down);
const signed = (v: number | null) => (v === null ? "—" : formatSignedPrice(v));

const COIN_COLUMNS: Column<CoinReturn>[] = [
  { key: "coin", header: "Coin", cell: (r) => <CoinCell pair={r.symbol} /> },
  { key: "status", header: "Status", hideBelow: "md", cell: (r) => (r.open ? <Badge tone="brand">Held</Badge> : <Badge>Sold</Badge>) },
  { key: "bought", header: "Paid in", align: "right", hideBelow: "lg", cell: (r) => <span className={s.num}>{formatPrice(r.bought, { decimals: 2 })}</span> },
  { key: "realized", header: "Realized", align: "right", hideBelow: "md", cell: (r) => <span className={`${s.num} ${tone(r.realized) ?? ""}`}>{signed(r.realized)}</span> },
  { key: "unrealized", header: "Unrealized", align: "right", hideBelow: "md", cell: (r) => <span className={`${s.num} ${tone(r.unrealized) ?? ""}`}>{signed(r.unrealized)}</span> },
  {
    key: "total",
    header: "Total return",
    align: "right",
    cell: (r) => (
      <span className={`${s.num} ${tone(r.total) ?? ""}`}>
        {signed(r.total)}
        <span className={s.sub}>{r.pct === null ? "" : formatPct(r.pct)}</span>
      </span>
    ),
  },
];

export function CoinReturnsTable({ rows }: { rows: CoinReturn[] }) {
  return <DataTable columns={COIN_COLUMNS} rows={rows} rowKey={(r) => r.symbol} caption="Return by coin" />;
}

const MONTH = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

/** One row per month with a bar scaled to the largest month, green for gains and red for losses. */
export function MonthlyGains({ months }: { months: MonthGain[] }) {
  const max = Math.max(1e-9, ...months.map((m) => Math.abs(m.realized)));
  return (
    <ul className={s.months}>
      {months.map((m) => (
        <li key={m.month} className={s.month}>
          <span className={s.monthName}>
            {MONTH.format(new Date(`${m.month}-01T00:00:00Z`))}
            <small>
              {m.sells} {m.sells === 1 ? "sell" : "sells"}
            </small>
          </span>
          <span className={s.monthBar} aria-hidden="true">
            <span className={m.realized >= 0 ? s.barUp : s.barDown} style={{ width: `${(Math.abs(m.realized) / max) * 100}%` }} />
          </span>
          <span className={`${s.num} ${tone(m.realized) ?? ""}`}>{formatSignedPrice(m.realized)}</span>
        </li>
      ))}
    </ul>
  );
}
