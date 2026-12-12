/** Loads the bell's feed for the signed-in user: new signals, and broker connections needing them (streamed in by the app layout). */
import { IconButton } from "@/components/ui/Button";
import { authDb } from "@/server/auth/dal";
import { brokerAlerts, type BrokerAlert } from "@/server/brokers/syncStore";
import { signalFeed, type SignalFeed } from "@/server/signals/digest";
import NotificationBell from "./NotificationBell";

async function load(userId: number): Promise<{ feed: SignalFeed | null; alerts: BrokerAlert[] }> {
  const db = await authDb().catch(() => null);
  if (!db) return { feed: null, alerts: [] };
  const [feed, alerts] = await Promise.all([
    signalFeed(db, userId).catch((err: Error) => {
      console.warn("[bell] signals unavailable:", err.message);
      return null;
    }),
    brokerAlerts(db, userId).catch(() => []),
  ]);
  return { feed, alerts };
}

export default async function BellLoader({ userId }: { userId: number }) {
  const { feed, alerts } = await load(userId);
  return <NotificationBell feed={feed} alerts={alerts} />;
}

export function BellFallback() {
  return <IconButton icon="bell" label="Signals" plain disabled />;
}
