/** /admin/brokers: every user's broker connections and their health (admins only). Keys are never shown. */
import type { Metadata } from "next";
import { AdminConnectionsTable } from "@/components/brokers/ConnectionsTable";
import PageHeader from "@/components/shell/PageHeader";
import Card from "@/components/ui/Card";
import Notice from "@/components/ui/Notice";
import { BROKER_IDS, BROKERS } from "@/lib/brokers/brokers";
import { authDb, requireRole } from "@/server/auth/dal";
import { brokerKeyProblem } from "@/server/brokers/crypto";
import { listAllConnections } from "@/server/brokers/store";

export const metadata: Metadata = {
  title: "Broker connections",
  robots: { index: false, follow: false },
};

export default async function AdminBrokersPage() {
  await requireRole("admin");
  const db = await authDb();
  if (!db) throw new Error("No database configured.");
  const connections = await listAllConnections(db);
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
      {problem ? <Notice tone="warn">Broker connections are turned off: {problem} See the README&apos;s “Broker connections” section.</Notice> : null}
      <Card flush>
        <AdminConnectionsTable connections={connections} />
      </Card>
    </>
  );
}
