/** The user's buys and sells, newest first, each with an edit / delete menu. */
import Badge from "@/components/ui/Badge";
import DataTable, { type Column } from "@/components/ui/DataTable";
import { formatPrice, formatQuantity } from "@/lib/format/numbers";
import type { Trade } from "@/lib/portfolio/positions";
import { CoinCell } from "./HoldingsTable";
import { TransactionActions } from "./TransactionButtons";
import s from "./portfolio.module.css";

const TZ = "Asia/Kolkata";
const DAY = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
const TIME = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });

/** What changed hands: quantity × price, plus the fee on a buy, less it on a sell. */
export function tradeTotal(t: Trade): number {
  const gross = Number(t.quantity) * t.price;
  return t.side === "buy" ? gross + t.fee : gross - t.fee;
}

export default function TransactionsTable({ rows, trades, prices }: { rows: Trade[]; trades: Trade[]; prices: Record<string, number> }) {
  const columns: Column<Trade>[] = [
    {
      key: "date",
      header: "Date",
      cell: (t) => (
        <span className={s.num}>
          {DAY.format(t.executedAt)}
          <span className={s.sub}>{TIME.format(t.executedAt)} IST</span>
          {/* the Type column hides on phones; the side shows here instead */}
          <span className={s.narrowOnly}>
            <Badge tone={t.side === "buy" ? "good" : "bad"}>{t.side}</Badge>
          </span>
        </span>
      ),
    },
    { key: "coin", header: "Coin", cell: (t) => <CoinCell pair={t.symbol} size={28} /> },
    { key: "side", header: "Type", hideBelow: "md", cell: (t) => <Badge tone={t.side === "buy" ? "good" : "bad"}>{t.side}</Badge> },
    { key: "qty", header: "Quantity", align: "right", cell: (t) => <span className={s.num}>{formatQuantity(t.quantity)}</span> },
    { key: "price", header: "Price", align: "right", hideBelow: "md", cell: (t) => <span className={s.num}>{formatPrice(t.price)}</span> },
    { key: "fee", header: "Fee", align: "right", hideBelow: "lg", cell: (t) => <span className={s.num}>{t.fee ? formatPrice(t.fee, { decimals: 2 }) : "—"}</span> },
    { key: "total", header: "Total", align: "right", hideBelow: "md", cell: (t) => <strong className={s.num}>{formatPrice(tradeTotal(t), { decimals: 2 })}</strong> },
    {
      key: "note",
      header: "Note",
      hideBelow: "lg",
      cell: (t) =>
        t.note ? (
          <span className={s.note} title={t.note}>
            {t.note}
          </span>
        ) : null,
    },
    { key: "actions", header: "Actions", srHeader: true, align: "right", width: 56, cell: (t) => <TransactionActions trade={t} trades={trades} prices={prices} /> },
  ];
  return <DataTable caption="Transactions" columns={columns} rows={rows} rowKey={(t) => t.id} />;
}
