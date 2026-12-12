/** The holdings' value now, today's move and the gain so far; "Add" opens the transaction dialog. */
import { AddTransactionButton } from "@/components/portfolio/TransactionButtons";
import Card from "@/components/ui/Card";
import ChangePill from "@/components/ui/ChangePill";
import type { Trade } from "@/lib/portfolio/positions";
import type { Summary } from "@/lib/portfolio/summary";
import { formatPrice, formatSignedPrice } from "@/lib/format/numbers";
import s from "./dashboard.module.css";

const tone = (v: number) => (v > 0 ? s.up : v < 0 ? s.down : undefined);

export default function BalanceCard({ summary, trades, prices, pricesLoaded }: { summary: Summary; trades: Trade[]; prices: Record<string, number>; pricesLoaded: boolean }) {
  return (
    <Card title="Balance" subtitle="Your holdings at live prices" actions={<AddTransactionButton trades={trades} prices={prices} label="Add" size="sm" />}>
      <div className={s.balance}>
        <span className={s.big}>{pricesLoaded ? formatPrice(summary.balance, { decimals: 2 }) : "—"}</span>
        <span className={s.row}>
          <ChangePill value={summary.dayChangePct} />
          <span>{formatSignedPrice(summary.dayChange)} today</span>
        </span>
        <div className={s.split}>
          <div>
            <span className={s.label}>Unrealized gain</span>
            <span className={`${s.num} ${tone(summary.unrealized) ?? ""}`}>{formatSignedPrice(summary.unrealized)}</span>
          </div>
          <div>
            <span className={s.label}>Total return</span>
            <span className={`${s.num} ${tone(summary.totalReturn) ?? ""}`}>{formatSignedPrice(summary.totalReturn)}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}
