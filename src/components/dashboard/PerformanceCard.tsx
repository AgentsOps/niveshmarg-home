"use client";
/**
 * The portfolio's value over a range, with the money still invested as a dashed line and the
 * user's buys (green) and sells (red) as bars. The first range comes from the server; others are
 * fetched from /api/dashboard/performance when picked, and kept for the visit.
 */
import { useRef, useState, type ReactNode } from "react";
import Button from "@/components/ui/Button";
import AreaChart, { type TimeFormat } from "@/components/ui/AreaChart";
import Card from "@/components/ui/Card";
import ChangePill from "@/components/ui/ChangePill";
import { StatGrid } from "@/components/ui/Layout";
import SegmentedControl from "@/components/ui/SegmentedControl";
import StatTile from "@/components/ui/StatTile";
import { ErrorState } from "@/components/ui/States";
import { RANGE_KEYS, type Performance, type RangeKey } from "@/lib/portfolio/curve";
import { formatPrice, formatSignedPrice } from "@/lib/format/numbers";
import s from "./dashboard.module.css";

const RANGE_WORDS: Record<RangeKey, string> = {
  "1D": "over the last day",
  "1W": "over the last week",
  "1M": "over the last month",
  "3M": "over the last 3 months",
  "1Y": "over the last year",
  ALL: "since your first trade",
};

const TIME_FORMAT: Record<RangeKey, TimeFormat> = { "1D": "time", "1W": "datetime", "1M": "datetime", "3M": "date", "1Y": "date", ALL: "date" };

export default function PerformanceCard({
  initial,
  balance,
  dayChange,
  dayChangePct,
  invested,
  action,
}: {
  initial: Performance;
  balance: number;
  dayChange: number;
  dayChangePct: number;
  /** What the holdings cost (cost basis now). */
  invested: number;
  /** Header button(s), e.g. "Open chart". */
  action?: ReactNode;
}) {
  const [range, setRange] = useState<RangeKey>(initial.range);
  const [data, setData] = useState<Partial<Record<RangeKey, Performance>>>({ [initial.range]: initial });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef<RangeKey>(initial.range);

  const load = async (next: RangeKey) => {
    asked.current = next;
    setRange(next);
    setError(null);
    if (data[next]) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/dashboard/performance?range=${next}`, { cache: "no-store" });
      if (!res.ok) throw new Error(res.status === 401 ? "Your session has ended. Sign in again." : "Couldn't load the chart.");
      const perf = (await res.json()) as Performance;
      setData((d) => ({ ...d, [next]: perf }));
    } catch (err) {
      if (asked.current === next) setError((err as Error).message);
    } finally {
      if (asked.current === next) setBusy(false);
    }
  };

  // while a range loads, the last one stays on screen under a veil
  const shown = data[range] ?? data[initial.range]!;
  const gainTone = shown.gain > 0 ? "up" : shown.gain < 0 ? "down" : undefined;

  return (
    <Card title="Portfolio performance" subtitle="Value of your holdings; the dashed line is what they cost" actions={action}>
      <div className={s.perfHead}>
        <div className={s.perfValue}>
          <span className={s.big}>{formatPrice(balance, { decimals: 2 })}</span>
          <span className={s.row}>
            {shown.gainPct !== null ? <ChangePill value={shown.gainPct} /> : null}
            <span className={gainTone ? s[gainTone] : undefined}>{formatSignedPrice(shown.gain)}</span>
            <span>{RANGE_WORDS[shown.range]}</span>
          </span>
        </div>
        <SegmentedControl label="Range" options={RANGE_KEYS.map((k) => ({ value: k, label: k }))} value={range} onChange={load} size="sm" />
      </div>

      {error ? (
        <ErrorState
          action={
            <Button variant="secondary" icon="refresh" onClick={() => load(range)}>
              Try again
            </Button>
          }
        >
          {error}
        </ErrorState>
      ) : (
        <div className={s.chartBox} aria-busy={busy || undefined}>
          <AreaChart
            points={shown.points}
            reference={shown.invested}
            referenceLabel="Invested"
            bars={shown.bars}
            height={300}
            timeFormat={TIME_FORMAT[shown.range]}
            label="Portfolio value"
          />
          {busy ? <div className={s.chartBusy}>Loading {range}…</div> : null}
        </div>
      )}
      {!shown.complete ? <p className={s.sub}>Some coins&apos; prices couldn&apos;t be loaded for this range; they hold at their last known price.</p> : null}

      <div className={s.stats}>
        <StatGrid>
          <StatTile label="Today's gain" value={formatSignedPrice(dayChange)} tone={dayChange > 0 ? "up" : dayChange < 0 ? "down" : undefined} change={dayChangePct} />
          <StatTile label={`${shown.range} low`} value={shown.low === null ? "—" : formatPrice(shown.low, { decimals: 2 })} />
          <StatTile label={`${shown.range} high`} value={shown.high === null ? "—" : formatPrice(shown.high, { decimals: 2 })} />
          <StatTile label="Invested" value={formatPrice(invested, { decimals: 2 })} foot="cost of what you hold" />
        </StatGrid>
      </div>
    </Card>
  );
}
