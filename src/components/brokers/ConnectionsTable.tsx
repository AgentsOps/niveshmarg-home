/** A user's broker connections, or every user's for admins (with the owner and admin actions). */
import Badge, { type Tone } from "@/components/ui/Badge";
import DataTable, { type Column } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/States";
import { formatAgo, formatDateTime } from "@/lib/auth/format";
import { BROKERS, STATUS_LABELS, type ConnectionStatus, type BrokerIps } from "@/lib/brokers/brokers";
import type { AdminConnection, Connection } from "@/server/brokers/store";
import type { SyncSummary } from "@/server/brokers/syncStore";
import AdminConnectionActions from "./AdminConnectionActions";
import ConnectionActions from "./ConnectionActions";
import s from "./brokers.module.css";

const TONES: Record<ConnectionStatus, Tone> = { active: "good", needs_attention: "bad", paused: "neutral", disabled_by_admin: "warn" };

/** Per connection: what the sync has stored and done (empty for a connection never synced). */
export type Summaries = Map<number, SyncSummary>;

const NUM = new Intl.NumberFormat("en-IN");

/** "in 12 min", "in 2 h" */
function formatIn(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  return min < 60 ? `in ${min} min` : `in ${Math.round(min / 60)} h`;
}

export function StatusCell({ conn, summary }: { conn: Connection; summary?: SyncSummary }) {
  const retry = summary && summary.nextInMs > 0 ? ` Next try ${formatIn(summary.nextInMs)}.` : "";
  return (
    <>
      <Badge tone={TONES[conn.status]}>{STATUS_LABELS[conn.status]}</Badge>
      {conn.status !== "active" && conn.statusReason ? <span className={s.reason}>{conn.statusReason}</span> : null}
      {conn.status === "active" && conn.lastError ? (
        <span className={s.reason}>
          Last try failed: {conn.lastError}
          {retry}
        </span>
      ) : null}
    </>
  );
}

function LastSync({ conn, summary, syncOn }: { conn: Connection; summary?: SyncSummary; syncOn: boolean }) {
  if (summary?.running) return <span className={s.syncing}>Syncing…</span>;
  const waiting = syncOn && summary?.due && conn.status === "active";
  if (!conn.lastSyncAt) return <span className={waiting ? s.syncing : s.muted}>{waiting ? "Waiting to sync" : "Not yet"}</span>;
  const run = summary?.lastRun;
  const note = waiting
    ? "Waiting to sync"
    : !run || run.ok === false
      ? null
      : run.more
        ? `${NUM.format(run.fillsAdded)} new fills, more to fetch`
        : run.fillsAdded
          ? `${NUM.format(run.fillsAdded)} new ${run.fillsAdded === 1 ? "fill" : "fills"}`
          : "Up to date";
  return (
    <div className={s.who}>
      <span className={`${s.nowrap} ${s.strong}`} title={formatDateTime(conn.lastSyncAt)}>
        {formatAgo(conn.lastSyncAt)}
      </span>
      {note ? <span>{note}</span> : null}
    </div>
  );
}

const exchange: Column<Connection> = {
  key: "exchange",
  header: "Account",
  cell: (c) => (
    <div className={s.who}>
      <strong>{c.label}</strong>
      {c.label !== BROKERS[c.broker].name && <span>{BROKERS[c.broker].name}</span>}
    </div>
  ),
};
const key: Column<Connection> = { key: "key", header: "Key", hideBelow: "md", cell: (c) => <span className={s.mono}>…{c.keyHint}</span> };
const statusCol = (sum: Summaries): Column<Connection> => ({ key: "status", header: "Status", cell: (c) => <StatusCell conn={c} summary={sum.get(c.id)} /> });
const syncedCol = (sum: Summaries, syncOn: boolean): Column<Connection> => ({
  key: "synced",
  header: "Last sync",
  hideBelow: "md",
  cell: (c) => <LastSync conn={c} summary={sum.get(c.id)} syncOn={syncOn} />,
});
const fillsCol = (sum: Summaries): Column<Connection> => ({
  key: "fills",
  header: "Fills",
  align: "right",
  hideBelow: "lg",
  cell: (c) => <span className={s.num}>{NUM.format(sum.get(c.id)?.fills ?? 0)}</span>,
});
const added: Column<Connection> = {
  key: "added",
  header: "Added",
  hideBelow: "lg",
  cell: (c) => <span className={`${s.muted} ${s.nowrap}`}>{formatDateTime(c.createdAt).replace(/,.*$/, "")}</span>,
};

export default function ConnectionsTable({ connections, ips, summaries, syncOn }: { connections: Connection[]; ips: BrokerIps; summaries: Summaries; syncOn: boolean }) {
  const columns: Column<Connection>[] = [
    exchange,
    key,
    statusCol(summaries),
    syncedCol(summaries, syncOn),
    fillsCol(summaries),
    added,
    {
      key: "actions",
      header: "Actions",
      srHeader: true,
      align: "right",
      width: 56,
      cell: (c) => <ConnectionActions conn={{ id: c.id, broker: c.broker, label: c.label, status: c.status }} ip={c.broker === "delta" ? ips.delta : ips.direct} />,
    },
  ];
  return (
    <DataTable
      caption="Your broker connections"
      columns={columns}
      rows={connections}
      rowKey={(c) => c.id}
      rowClassName={(c) => (c.status === "paused" || c.status === "disabled_by_admin" ? s.dim : undefined)}
      empty={
        <EmptyState icon="link" title="No brokers connected">
          Add an exchange account to bring its trades into your journal automatically.
        </EmptyState>
      }
    />
  );
}

export function AdminConnectionsTable({ connections, summaries, syncOn }: { connections: AdminConnection[]; summaries: Summaries; syncOn: boolean }) {
  const columns: Column<AdminConnection>[] = [
    {
      key: "user",
      header: "User",
      cell: (c) => (
        <div className={s.who}>
          <strong>{c.user.name}</strong>
          <span>{c.user.email}</span>
        </div>
      ),
    },
    exchange as Column<AdminConnection>,
    statusCol(summaries) as Column<AdminConnection>,
    syncedCol(summaries, syncOn) as Column<AdminConnection>,
    fillsCol(summaries) as Column<AdminConnection>,
    added as Column<AdminConnection>,
    {
      key: "actions",
      header: "Actions",
      srHeader: true,
      align: "right",
      width: 56,
      cell: (c) => <AdminConnectionActions conn={{ id: c.id, label: c.label, owner: c.user.name, status: c.status }} />,
    },
  ];
  return (
    <DataTable
      caption="Every broker connection"
      columns={columns}
      rows={connections}
      rowKey={(c) => c.id}
      rowClassName={(c) => (c.status === "disabled_by_admin" ? s.dim : undefined)}
      empty={<EmptyState icon="link" title="No broker connections yet">Users connect exchanges from Account → Brokers.</EmptyState>}
    />
  );
}
