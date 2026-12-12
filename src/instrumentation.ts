/**
 * Runs once when a Next.js server starts: on the Node.js runtime, with a database configured,
 * apply its migrations, create the first admin when there are no accounts yet
 * (src/server/auth/bootstrap.ts), start recording /go/chart's signals
 * (src/server/signals/recorder.ts) and syncing broker connections (src/server/brokers/scheduler.ts).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { attachWsUpgradeHandler } = await import("./server/live/wsServer");
  attachWsUpgradeHandler();
  if (!process.env.DATABASE_URL?.trim()) return;
  const { ensureSchema } = await import("./server/db/migrate");
  const { startSignalRecorder } = await import("./server/signals/recorder");
  try {
    await ensureSchema();
    const { bootstrapAdmin } = await import("./server/auth/bootstrap");
    const { getPool } = await import("./server/db/pool");
    const pool = getPool();
    if (pool) {
      await bootstrapAdmin(pool);
      const { cleanupAttachments } = await import("./server/journal/attachments");
      await cleanupAttachments(pool);
    }
  } catch (err) {
    // the site still serves; the recorder retries the migrations on each pass
    console.error("[db] start-up failed:", (err as Error).message);
  }
  const { getLiveFeedManager } = await import("./server/live/feedManager");
  getLiveFeedManager();
  startSignalRecorder();
  const { startBrokerSync } = await import("./server/brokers/scheduler");
  startBrokerSync();
  const { startCatalogueSync } = await import("./server/market/catalogue");
  startCatalogueSync();
}
