/**
 * Runs once when a Next.js server starts: on the Node.js runtime, with a database configured,
 * apply its migrations and start recording /go/chart's signals (src/server/signals/recorder.ts).
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL?.trim()) return;
  const { ensureSchema } = await import("./server/db/migrate");
  const { startSignalRecorder } = await import("./server/signals/recorder");
  try {
    await ensureSchema();
  } catch (err) {
    // the site still serves; the recorder retries the migrations on each pass
    console.error("[db] migrations failed:", (err as Error).message);
  }
  startSignalRecorder();
}
