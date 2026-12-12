/** The latest sync runs across every user's connections, for /admin/brokers. */
import Badge from "@/components/ui/Badge";
import DataTable, { type Column } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/States";
import { formatAgo, formatDateTime } from "@/lib/auth/format";
import { BROKERS, isBrokerId } from "@/lib/brokers/brokers";
import type { AdminRun } from "@/server/brokers/syncStore";
import s from "./brokers.module.css";

const NUM = new Intl.NumberFormat("en-IN");

function took(r: AdminRun): string {
  if (!r.finishedAt) return "—";
  const sec = (r.finishedAt.getTime() - r.startedAt.getTime()) / 1000;
  return sec < 60 ? `${sec.toFixed(1)} s` : `${Math.round(sec / 60)} min`;
}

export default function SyncRunsTable({ runs }: { runs: AdminRun[] }) {
  const columns: Column<AdminRun>[] = [
    {
      key: "when",
      header: "Started",
      cell: (r) => (
        <span className={s.nowrap} title={formatDateTime(r.startedAt)}>
          {formatAgo(r.startedAt)}
        </span>
      ),
    },
    {
      key: "who",
      header: "Account",
      cell: (r) => (
        <div className={s.who}>
          <strong>{r.label}</strong>
          <span>
            {r.userName} · {isBrokerId(r.broker) ? BROKERS[r.broker].name : r.broker}
          </span>
        </div>
      ),
    },
    {
      key: "result",
      header: "Result",
      cell: (r) =>
        !r.finishedAt ? (
          <span className={s.syncing}>Running</span>
        ) : r.ok ? (
          <Badge tone="good">{r.more ? "OK, more to fetch" : "OK"}</Badge>
        ) : (
          <>
            <Badge tone="bad">Failed</Badge>
            {r.error ? <span className={s.reason}>{r.error}</span> : null}
          </>
        ),
    },
    { key: "fills", header: "New fills", align: "right", hideBelow: "md", cell: (r) => <span className={s.num}>{NUM.format(r.fillsAdded)}</span> },
    { key: "orders", header: "New orders", align: "right", hideBelow: "lg", cell: (r) => <span className={s.num}>{NUM.format(r.ordersAdded)}</span> },
    { key: "took", header: "Took", align: "right", hideBelow: "md", cell: (r) => <span className={`${s.num} ${s.muted}`}>{took(r)}</span> },
  ];
  return (
    <DataTable
      paginate={false}
      caption="Recent sync runs"
      columns={columns}
      rows={runs}
      rowKey={(r) => `${r.connectionId}-${r.startedAt.getTime()}`}
      empty={<EmptyState icon="refresh" title="No syncs yet">Runs appear here once a connection has synced.</EmptyState>}
    />
  );
}
