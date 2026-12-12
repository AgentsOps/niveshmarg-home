/** A user's broker connections, or every user's for admins (with the owner and admin actions). */
import Badge, { type Tone } from "@/components/ui/Badge";
import DataTable, { type Column } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/States";
import { formatAgo, formatDateTime } from "@/lib/auth/format";
import { BROKERS, STATUS_LABELS, type ConnectionStatus } from "@/lib/brokers/brokers";
import type { AdminConnection, Connection } from "@/server/brokers/store";
import AdminConnectionActions from "./AdminConnectionActions";
import ConnectionActions from "./ConnectionActions";
import s from "./brokers.module.css";

const TONES: Record<ConnectionStatus, Tone> = { active: "good", needs_attention: "bad", paused: "neutral", disabled_by_admin: "warn" };

export function StatusCell({ conn }: { conn: Connection }) {
  return (
    <>
      <Badge tone={TONES[conn.status]}>{STATUS_LABELS[conn.status]}</Badge>
      {conn.status !== "active" && conn.statusReason ? <span className={s.reason}>{conn.statusReason}</span> : null}
      {conn.status === "active" && conn.lastError ? <span className={s.reason}>Last try: {conn.lastError}</span> : null}
    </>
  );
}

function LastSync({ conn }: { conn: Connection }) {
  if (!conn.lastSyncAt) return <span className={s.muted}>Not yet</span>;
  return (
    <span className={s.nowrap} title={formatDateTime(conn.lastSyncAt)}>
      {formatAgo(conn.lastSyncAt)}
    </span>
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
const status: Column<Connection> = { key: "status", header: "Status", cell: (c) => <StatusCell conn={c} /> };
const synced: Column<Connection> = { key: "synced", header: "Last sync", hideBelow: "md", cell: (c) => <LastSync conn={c} /> };
const added: Column<Connection> = {
  key: "added",
  header: "Added",
  hideBelow: "lg",
  cell: (c) => <span className={`${s.muted} ${s.nowrap}`}>{formatDateTime(c.createdAt).replace(/,.*$/, "")}</span>,
};

export default function ConnectionsTable({ connections, ip }: { connections: Connection[]; ip: string | null }) {
  const columns: Column<Connection>[] = [
    exchange,
    key,
    status,
    synced,
    added,
    {
      key: "actions",
      header: "Actions",
      srHeader: true,
      align: "right",
      width: 56,
      cell: (c) => <ConnectionActions conn={{ id: c.id, broker: c.broker, label: c.label, status: c.status }} ip={ip} />,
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

export function AdminConnectionsTable({ connections }: { connections: AdminConnection[] }) {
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
    status as Column<AdminConnection>,
    synced as Column<AdminConnection>,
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
