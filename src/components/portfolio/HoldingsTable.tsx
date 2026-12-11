/** Positions held now: quantity, average cost, price, value, gain and share of the portfolio. */
import ChangePill from "@/components/ui/ChangePill";
import CoinIcon from "@/components/ui/CoinIcon";
import DataTable, { type Column } from "@/components/ui/DataTable";
import { coinByPair } from "@/lib/crypto/coins";
import { formatPct, formatPrice, formatQuantity, formatSignedPrice } from "@/lib/format/numbers";
import type { Position } from "@/lib/portfolio/positions";
import type { Holding } from "@/lib/portfolio/summary";
import s from "./portfolio.module.css";

export function CoinCell({ pair, size = 32 }: { pair: string; size?: number }) {
  const coin = coinByPair(pair);
  return (
    <span className={s.coin}>
      <CoinIcon symbol={coin?.symbol ?? pair} size={size} />
      <span>
        <strong className={s.coinName}>{coin?.name ?? pair}</strong>
        <small className={s.coinSymbol}>{coin?.symbol}</small>
      </span>
    </span>
  );
}

const tone = (v: number | null) => (v === null || v === 0 ? undefined : v > 0 ? s.up : s.down);

const HOLDING_COLUMNS: Column<Holding>[] = [
  { key: "coin", header: "Coin", cell: (h) => <CoinCell pair={h.symbol} /> },
  {
    key: "qty",
    header: "Quantity",
    align: "right",
    hideBelow: "md",
    cell: (h) => (
      <span className={s.num}>
        {formatQuantity(h.quantity)}
        <span className={s.sub}>avg {formatPrice(h.avgCost)}</span>
      </span>
    ),
  },
  {
    key: "price",
    header: "Price",
    align: "right",
    hideBelow: "lg",
    cell: (h) =>
      h.price === null ? (
        "—"
      ) : (
        <span className={s.num}>
          {formatPrice(h.price)}
          <span className={s.sub}>{h.dayChange !== null ? `${formatSignedPrice(h.dayChange)} today` : ""}</span>
        </span>
      ),
  },
  {
    key: "value",
    header: "Value",
    align: "right",
    cell: (h) => (
      <span className={s.num}>
        <strong>{h.value === null ? "—" : formatPrice(h.value, { decimals: 2 })}</strong>
        <span className={s.sub}>cost {formatPrice(h.costBasis, { decimals: 2 })}</span>
      </span>
    ),
  },
  {
    key: "gain",
    header: "Unrealized",
    align: "right",
    cell: (h) =>
      h.unrealized === null ? (
        "—"
      ) : (
        <span className={s.num}>
          <span className={tone(h.unrealized)}>{formatSignedPrice(h.unrealized)}</span>
          <span className={s.sub}>
            <ChangePill value={h.unrealizedPct ?? 0} plain />
          </span>
        </span>
      ),
  },
  {
    key: "realized",
    header: "Realized",
    align: "right",
    hideBelow: "lg",
    cell: (h) => <span className={`${s.num} ${tone(h.realized) ?? ""}`}>{formatSignedPrice(h.realized)}</span>,
  },
  { key: "share", header: "Share", align: "right", hideBelow: "md", cell: (h) => <span className={s.num}>{formatPct(h.share, 1).replace("+", "")}</span> },
];

export default function HoldingsTable({ holdings }: { holdings: Holding[] }) {
  return <DataTable caption="Holdings" columns={HOLDING_COLUMNS} rows={holdings} rowKey={(h) => h.symbol} />;
}

const CLOSED_COLUMNS: Column<Position>[] = [
  { key: "coin", header: "Coin", cell: (p) => <CoinCell pair={p.symbol} size={28} /> },
  { key: "trades", header: "Trades", align: "right", cell: (p) => <span className={s.num}>{p.trades}</span> },
  { key: "bought", header: "Paid", align: "right", hideBelow: "md", cell: (p) => <span className={s.num}>{formatPrice(p.bought, { decimals: 2 })}</span> },
  { key: "sold", header: "Received", align: "right", hideBelow: "md", cell: (p) => <span className={s.num}>{formatPrice(p.sold, { decimals: 2 })}</span> },
  { key: "realized", header: "Realized", align: "right", cell: (p) => <span className={`${s.num} ${tone(p.realized) ?? ""}`}>{formatSignedPrice(p.realized)}</span> },
];

/** Coins bought and since sold out, with what they made. */
export function ClosedTable({ positions }: { positions: Position[] }) {
  return <DataTable caption="Closed positions" columns={CLOSED_COLUMNS} rows={positions} rowKey={(p) => p.symbol} />;
}
