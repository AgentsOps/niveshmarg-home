/** How many chart signals were recorded today, and the setup that did best over the last week. */
import { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { SOURCE_LABELS } from "@/lib/signals/filters";
import type { SignalsToday } from "@/server/signals/digest";
import s from "./dashboard.module.css";


export default function SignalsTodayCard({ data }: { data: SignalsToday }) {
  const { today, open, best } = data;
  return (
    <Card
      title="Signals today"
      subtitle="From the chart's studies, since midnight IST"
      actions={
        <ButtonLink href="/dashboard/signals" size="sm" variant="secondary" icon="signals">
          All signals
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
            {SOURCE_LABELS[best.source] ?? best.source} · {best.winRate.toFixed(0)}% of {best.hits + best.stops} reached the target
          </div>
        ) : (
          <div className={s.best}>No setup has enough finished signals this week to rank yet.</div>
        )}
      </div>
    </Card>
  );
}
