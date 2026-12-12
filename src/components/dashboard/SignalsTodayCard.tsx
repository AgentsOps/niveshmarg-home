/** How many chart signals were recorded today, and the setup that did best over the last week. */
import { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import type { SignalsToday } from "@/server/signals/digest";
import s from "./dashboard.module.css";

const SOURCE: Record<string, string> = { SMC: "Smart Money Concepts", ICT: "ICT", PATTERN: "Chart pattern", PRICE_ACTION: "Price action" };

export default function SignalsTodayCard({ data }: { data: SignalsToday }) {
  const { today, open, best } = data;
  return (
    <Card
      title="Signals today"
      subtitle="From the chart's studies, since midnight IST"
      actions={
        <ButtonLink href="/go/chart" size="sm" variant="secondary" icon="chart" prefetch={false}>
          Chart
        </ButtonLink>
      }
    >
      <div className={s.signals}>
        <div className={s.count}>
          <strong>{today}</strong>
          <span className={s.sub}>{today === 1 ? "new signal" : "new signals"}{today ? `, ${open} still open` : ""}</span>
        </div>
        {best ? (
          <div className={s.best}>
            Best setup this week
            <strong>{best.label}</strong>
            {SOURCE[best.source] ?? best.source} · {best.winRate.toFixed(0)}% of {best.hits + best.stops} reached the target
          </div>
        ) : (
          <div className={s.best}>No setup has enough finished signals this week to rank yet.</div>
        )}
      </div>
    </Card>
  );
}
