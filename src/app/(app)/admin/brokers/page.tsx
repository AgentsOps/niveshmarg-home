/** /admin/brokers: every user's broker connections and their health (admins only). Keys are never shown. */
import type { Metadata } from "next";
import AutoRefresh from "@/components/brokers/AutoRefresh";
import { AdminConnectionsTable } from "@/components/brokers/ConnectionsTable";
import SyncRunsTable from "@/components/brokers/SyncRunsTable";
import PageHeader from "@/components/shell/PageHeader";
import Card from "@/components/ui/Card";
import { StatGrid } from "@/components/ui/Layout";
import Notice from "@/components/ui/Notice";
import Pagination from "@/components/ui/Pagination";
import { TABLE_PAGE_SIZE, pageSizeLinks, parsePage, parsePageSize, type TablePageSize } from "@/lib/pagination";
import StatTile from "@/components/ui/StatTile";
import { formatAgo } from "@/lib/auth/format";
import { BROKER_IDS, BROKERS } from "@/lib/brokers/brokers";
import { authDb, requireRole } from "@/server/auth/dal";
import { brokerKeyProblem } from "@/server/brokers/crypto";
import { brokerSyncStatus } from "@/server/brokers/scheduler";
import { listAllConnections } from "@/server/brokers/store";
import { recentRuns, syncSummaries } from "@/server/brokers/syncStore";

export const metadata: Metadata = {
  title: "Broker connections",
  robots: { index: false, follow: false },
};

export default async function AdminBrokersPage({ searchParams }: PageProps<"/admin/brokers">) {
  await requireRole("admin");
  const db = await authDb();
  if (!db) throw new Error("No database configured.");
  const params = await searchParams;
  const page = parsePage(params.runsPage);
  const size = parsePageSize(params.runsSize);
  const runsHref = (page: number, size: TablePageSize) => {
    const query = new URLSearchParams();
    if (page > 1) query.set("runsPage", String(page));
    if (size !== TABLE_PAGE_SIZE) query.set("runsSize", String(size));
    return `/admin/brokers${query.size ? `?${query}` : ""}#sync-runs`;
  };
  const [connections, summaries, runs] = await Promise.all([
    listAllConnections(db),
    syncSummaries(db, null),
    recentRuns(db, size + 1, (page - 1) * size),
  ]);
  const sync = brokerSyncStatus();
  const running = [...summaries.values()].some((summary) => summary.running);
  const ago = (t: number | null) => (t === null ? "—" : formatAgo(new Date(t)));
  const problem = brokerKeyProblem();
  const attention = connections.filter((c) => c.status === "needs_attention").length;
  const counts = BROKER_IDS.map((id) => [id, connections.filter((c) => c.broker === id).length] as const)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${n} ${BROKERS[id].name}`)
    .join(", ");

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Broker connections"
        lead={
          connections.length
            ? `${connections.length} ${connections.length === 1 ? "connection" : "connections"} (${counts})${attention ? `, ${attention} needing attention` : ""}. Users add and remove their own; you can turn one off.`
            : "Users connect their exchange accounts from Account → Brokers."
        }
      />
      {problem ? (
        <Notice tone="warn">Broker connections are turned off: {problem} See the README&apos;s “Broker connections” section.</Notice>
      ) : !sync.enabled ? (
        <Notice tone="warn">The background sync isn&apos;t running: {sync.reason}</Notice>
      ) : null}
      <StatGrid>
        <StatTile icon="refresh" label="Background sync" value={sync.enabled ? (sync.running ? "Syncing" : "Running") : "Off"} foot={sync.enabled ? `every ${Math.round(sync.intervalMs / 60_000)} min, since ${ago(sync.startedAt).toLowerCase()}` : undefined} />
        <StatTile icon="database" label="Last pass" value={ago(sync.lastPassAt)} foot={sync.enabled ? `${sync.passes} passes, ${sync.synced} syncs since start` : undefined} />
        <StatTile icon="link" label="Needing attention" value={String(attention)} foot={attention ? "keys refused; their owners see it in the bell" : "every key works"} />
      </StatGrid>
      {sync.lastError ? <Notice tone="bad">Last sync error ({ago(sync.lastError.at).toLowerCase()}): {sync.lastError.message}</Notice> : null}
      <Card flush>
        <AdminConnectionsTable connections={connections} summaries={summaries} syncOn={sync.enabled} />
      </Card>
      <Card flush title="Recent sync runs" id="sync-runs">
        <SyncRunsTable runs={runs.slice(0, size)} />
        <Pagination
          label="Sync run pages"
          page={page}
          size={size}
          sizeLinks={pageSizeLinks((size) => runsHref(1, size))}
          previous={page > 1 ? runsHref(page - 1, size) : undefined}
          next={runs.length > size ? runsHref(page + 1, size) : undefined}
        />
      </Card>
      <AutoRefresh active={running} everyMs={5000} />
    </>
  );
}
