/** The admin Recorder page's per-chart table. */
import Badge from "@/components/ui/Badge";
import DataTable, { type Column } from "@/components/ui/DataTable";
import s from "./signals.module.css";

export interface RecorderChartRow {
  key: string;
  instrument: string;
  timeframe: string;
  /** Recorded on a schedule by this server. */
  scheduled: boolean;
  recordedAt: number | null;
  issue: string;
  signals: number;
  open: number;
  lastNewAt: number | null;
}

const WHEN = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
const when = (t: number | null) => (t === null ? "—" : `${WHEN.format(t)} IST`);

const COLUMNS: Column<RecorderChartRow>[] = [
  {
    key: "chart",
    header: "Chart",
    cell: (r) => (
      <span>
        <strong>{r.instrument}</strong> {r.timeframe}
        {r.scheduled ? null : <span className={s.sub}>viewers only</span>}
      </span>
    ),
  },
  { key: "recorded", header: "Last recorded", cell: (r) => <span className={s.num}>{r.scheduled ? when(r.recordedAt) : "—"}</span> },
  {
    key: "signals",
    header: "Signals",
    align: "right",
    cell: (r) => (
      <span className={s.num}>
        {r.signals.toLocaleString("en-IN")}
        <span className={s.sub}>{r.open} open</span>
      </span>
    ),
  },
  { key: "last", header: "Newest signal", hideBelow: "md", cell: (r) => <span className={s.num}>{when(r.lastNewAt)}</span> },
  { key: "issue", header: "Last pass", hideBelow: "md", cell: (r) => (r.issue ? <span title={r.issue}><Badge tone="warn">{r.issue === "Catching up missed candles" ? "Catching up" : "Incomplete"}</Badge><span className={s.sub}>{r.issue.length > 80 ? `${r.issue.slice(0, 80)}…` : r.issue}</span></span> : r.recordedAt ? <Badge tone="good">OK</Badge> : "—") },
];

export function RecorderChartsTable({ rows }: { rows: RecorderChartRow[] }) {
  return <DataTable columns={COLUMNS} rows={rows} rowKey={(r) => r.key} caption="Charts" />;
}
