/** The Signals page's tables: the signals themselves, and each setup's outcomes. */
import Link from "@/components/shell/NavigationLink";
import Badge, { type Tone } from "@/components/ui/Badge";
import DataTable, { type Column } from "@/components/ui/DataTable";
import { formatPrice } from "@/lib/format/numbers";
import { instrumentName } from "@/lib/signals/digest";
import { SOURCE_LABELS } from "@/lib/signals/filters";
import type { SetupOutcome, SignalListRow } from "@/server/signals/query";
import s from "./signals.module.css";

const DAY = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
const TIME = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false });

const STATUS: Record<string, { label: string; tone: Tone }> = {
  DETECTED: { label: "Detected", tone: "warn" },
  ACTIVE: { label: "Active", tone: "brand" },
  TARGET_HIT: { label: "Target hit", tone: "good" },
  STOPPED: { label: "Stopped", tone: "bad" },
  EXPIRED: { label: "Expired", tone: "neutral" },
};

export function StatusBadge({ status }: { status: string }) {
  const s_ = STATUS[status] ?? { label: status, tone: "neutral" as Tone };
  return <Badge tone={s_.tone}>{s_.label}</Badge>;
}

const price = (v: number | null) => (v === null ? "—" : formatPrice(v));

const SIGNAL_COLUMNS: Column<SignalListRow>[] = [
  {
    key: "at",
    header: "Bar time",
    cell: (r) => (
      <span className={s.num}>
        {DAY.format(r.at)}
        <span className={s.sub}>{TIME.format(r.at)} IST</span>
      </span>
    ),
  },
  {
    key: "inst",
    header: "Chart",
    cell: (r) => (
      <Link href={`/go/chart/${r.canonicalId}`} prefetch={false} className={s.chartLink}>
        <strong>{instrumentName(r.canonicalId)}</strong>
        <span className={s.sub}>
          {r.timeframe}
          {/* the Side column hides on phones */}
          <span className={`${s.narrowOnly} ${r.direction === "LONG" ? s.up : s.down}`}> · {r.direction === "LONG" ? "Long" : "Short"}</span>
        </span>
      </Link>
    ),
  },
  {
    key: "setup",
    header: "Setup",
    cell: (r) => (
      <span className={s.setup}>
        <strong>{r.setup}</strong>
        <span className={s.sub}>{SOURCE_LABELS[r.source] ?? r.source}</span>
        {/* the Status column hides on phones */}
        <span className={`${s.sub} ${s.narrowOnly}`}>
          <StatusBadge status={r.status} />
        </span>
      </span>
    ),
  },
  { key: "dir", header: "Side", hideBelow: "md", cell: (r) => <Badge tone={r.direction === "LONG" ? "good" : "bad"}>{r.direction === "LONG" ? "Long" : "Short"}</Badge> },
  {
    key: "entry",
    header: "Entry",
    align: "right",
    hideBelow: "md",
    cell: (r) => (
      <span className={s.num}>
        {price(r.entry)}
        <span className={s.sub}>stop {price(r.stop)}</span>
      </span>
    ),
  },
  {
    key: "target",
    header: "Target",
    align: "right",
    hideBelow: "lg",
    cell: (r) => (
      <span className={s.num}>
        {price(r.tp1)}
        {r.tp2 !== null ? <span className={s.sub}>then {price(r.tp2)}</span> : null}
      </span>
    ),
  },
  { key: "rr", header: "R:R", align: "right", hideBelow: "lg", cell: (r) => <span className={s.num}>{r.rewardRisk === null ? "—" : r.rewardRisk.toFixed(2)}</span> },
  { key: "status", header: "Status", hideBelow: "md", cell: (r) => <StatusBadge status={r.status} /> },
];

export function SignalsTable({ rows }: { rows: SignalListRow[] }) {
  return <DataTable columns={SIGNAL_COLUMNS} rows={rows} rowKey={(r) => r.id} caption="Signals" paginate={false} />;
}

const OUTCOME_COLUMNS: Column<SetupOutcome>[] = [
  {
    key: "setup",
    header: "Setup",
    cell: (r) => (
      <span className={s.setup}>
        <strong>{r.label}</strong>
        <span className={s.sub}>{SOURCE_LABELS[r.source] ?? r.source}</span>
      </span>
    ),
  },
  { key: "total", header: "Signals", align: "right", cell: (r) => <span className={s.num}>{r.total}</span> },
  { key: "open", header: "Open", align: "right", hideBelow: "md", cell: (r) => <span className={s.num}>{r.open}</span> },
  { key: "hits", header: "Target hit", align: "right", hideBelow: "md", cell: (r) => <span className={`${s.num} ${s.up}`}>{r.hits}</span> },
  { key: "stops", header: "Stopped", align: "right", hideBelow: "md", cell: (r) => <span className={`${s.num} ${s.down}`}>{r.stops}</span> },
  { key: "expired", header: "Expired", align: "right", hideBelow: "lg", cell: (r) => <span className={s.num}>{r.expired}</span> },
  {
    key: "win",
    header: "Win rate",
    align: "right",
    cell: (r) =>
      r.winRate === null ? (
        "—"
      ) : (
        <span className={s.num}>
          {r.winRate.toFixed(0)}%<span className={s.sub}>of {r.hits + r.stops} finished</span>
        </span>
      ),
  },
  { key: "rr", header: "Avg R:R", align: "right", hideBelow: "lg", cell: (r) => <span className={s.num}>{r.avgRewardRisk === null ? "—" : r.avgRewardRisk.toFixed(2)}</span> },
];

export function OutcomesTable({ rows }: { rows: SetupOutcome[] }) {
  return <DataTable columns={OUTCOME_COLUMNS} rows={rows} rowKey={(r) => `${r.source}|${r.setupKey}`} caption="Setup outcomes" />;
}
