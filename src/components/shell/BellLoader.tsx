/** Loads the signals bell's feed for the signed-in user (streamed in by the app layout). */
import { IconButton } from "@/components/ui/Button";
import { authDb } from "@/server/auth/dal";
import { signalFeed, type SignalFeed } from "@/server/signals/digest";
import NotificationBell from "./NotificationBell";

async function load(userId: number): Promise<SignalFeed | null> {
  try {
    const db = await authDb();
    return db ? await signalFeed(db, userId) : null;
  } catch (err) {
    console.warn("[bell] signals unavailable:", (err as Error).message);
    return null;
  }
}

export default async function BellLoader({ userId }: { userId: number }) {
  return <NotificationBell feed={await load(userId)} />;
}

export function BellFallback() {
  return <IconButton icon="bell" label="Signals" plain disabled />;
}
