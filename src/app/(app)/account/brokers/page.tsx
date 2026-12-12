/**
 * /account/brokers: the signed-in user's own exchange connections (docs/plans/brokers-journal.md).
 * Keys are checked with the exchange before saving and stored encrypted; only their last 4
 * characters are ever shown.
 */
import type { Metadata } from "next";
import AddBrokerDialog from "@/components/brokers/AddBrokerDialog";
import AutoRefresh from "@/components/brokers/AutoRefresh";
import ConnectionsTable from "@/components/brokers/ConnectionsTable";
import { EgressIp } from "@/components/brokers/KeySteps";
import s from "@/components/brokers/brokers.module.css";
import PageHeader from "@/components/shell/PageHeader";
import Card from "@/components/ui/Card";
import Notice from "@/components/ui/Notice";
import { MAX_CONNECTIONS } from "@/lib/brokers/brokers";
import { authDb, requireUser } from "@/server/auth/dal";
import { brokerKey } from "@/server/brokers/crypto";
import { brokerIps } from "@/server/brokers/egress";
import { brokerSyncRunning } from "@/server/brokers/scheduler";
import { listConnections } from "@/server/brokers/store";
import { syncSummaries } from "@/server/brokers/syncStore";

export const metadata: Metadata = {
  title: "Brokers",
  robots: { index: false, follow: false },
};

export default async function BrokersPage() {
  const user = await requireUser();
  const db = await authDb();
  if (!db) throw new Error("No database configured.");
  const configured = brokerKey() !== null;
  const [connections, summaries, ips] = await Promise.all([listConnections(db, user.id), syncSummaries(db, user.id), configured ? brokerIps() : { direct: null, delta: null, shark: null, coindcx: null }]);
  const full = connections.length >= MAX_CONNECTIONS;
  const syncOn = brokerSyncRunning();
  const busy = syncOn && connections.some((c) => c.status === "active" && (summaries.get(c.id)?.running || summaries.get(c.id)?.due));

  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="Brokers"
        lead="Connect your exchange accounts with an API key. Their trades are read every few minutes for your journal; the app never places orders or moves funds."
        actions={<AddBrokerDialog ips={ips} disabled={!configured || full} />}
      />
      {!configured ? (
        <Notice tone="warn">Broker connections are turned off on this server: an admin needs to set BROKER_KEY_SECRET (see the README).</Notice>
      ) : full ? (
        <Notice tone="info">You have {MAX_CONNECTIONS} connections, the most allowed. Remove one to add another.</Notice>
      ) : !syncOn && connections.length ? (
        <Notice tone="warn">The background sync isn&apos;t running on this server, so nothing new is read from your exchanges. An admin can see why on Admin → Brokers.</Notice>
      ) : null}
      <Card flush>
        <ConnectionsTable connections={connections} ips={ips} summaries={summaries} syncOn={syncOn} />
      </Card>
      <AutoRefresh active={busy} />
      <Card title="Keeping your account safe">
        <ul className={s.points}>
          <li>
            <strong>Use a read-only key.</strong> Give it permission to read data only, with trading and withdrawals off, wherever the exchange lets you
            choose.
          </li>
          <li>Your secret is encrypted on this server and never shown again, to you or to admins. Admins can see that a connection exists and whether it works.</li>
          <li>Removing a connection deletes its key here at once. Delete it on the exchange too when you stop using it.</li>
        </ul>
        {configured ? <EgressIp ip={ips.direct} /> : null}
        {configured && ips.delta !== ips.direct ? <EgressIp ip={ips.delta} label="Outgoing IP for Delta" /> : null}
        {configured && ips.shark !== ips.direct ? <EgressIp ip={ips.shark} label="Outgoing IP for Shark" /> : null}
      </Card>
    </>
  );
}
