/**
 * The background sync: runs in the server process (started by src/instrumentation.ts) and every
 * 30 seconds syncs the broker connections that are due, two at a time. "Sync now" makes a
 * connection due and wakes it at once.
 *
 * Settings: BROKER_KEY_SECRET (unset: off), BROKER_SYNC=off to turn it off, BROKER_SYNC_INTERVAL
 * and BROKER_BACKFILL_DAYS (src/server/brokers/sync.ts).
 */
import { ensureSchema } from "../db/migrate";
import { getPool } from "../db/pool";
import { refreshPendingJournals } from "../journal/rebuild";
import { brokerKey } from "./crypto";
import type { Env } from "./http";
import { syncConnection, syncSettings, type SyncSettings } from "./sync";
import { closeStaleRuns, dueConnections } from "./syncStore";

const TICK_MS = 30_000;
const CONCURRENCY = 2;

export interface SchedulerConfig {
  enabled: boolean;
  /** Why it is off, for the admin page. */
  reason: string | null;
  settings: SyncSettings;
}

export function schedulerConfig(env: Env = process.env): SchedulerConfig {
  const settings = syncSettings(env);
  if (!env.DATABASE_URL?.trim()) return { enabled: false, reason: "No database is configured.", settings };
  if (!brokerKey(env)) return { enabled: false, reason: "BROKER_KEY_SECRET is not set.", settings };
  if (["off", "false", "0", "no"].includes(String(env.BROKER_SYNC ?? "").trim().toLowerCase())) return { enabled: false, reason: "BROKER_SYNC is off.", settings };
  return { enabled: true, reason: null, settings };
}

interface State {
  cfg: SchedulerConfig;
  timer: ReturnType<typeof setInterval> | null;
  running: boolean;
  again: boolean;
  startedAt: number;
  passes: number;
  lastPassAt: number | null;
  synced: number;
  lastError: { at: number; message: string } | null;
}
const g = globalThis as unknown as { __nmBrokerSync?: State };

async function pass(state: State, cfg: SchedulerConfig): Promise<void> {
  if (state.running) {
    state.again = true;
    return;
  }
  state.running = true;
  const pool = getPool();
  const key = brokerKey();
  try {
    if (!pool || !key) return;
    await ensureSchema();
    await closeStaleRuns(pool);
    do {
      state.again = false;
      const ids = await dueConnections(pool, CONCURRENCY);
      const results = await Promise.allSettled(ids.map((id) => syncConnection(pool, id, { key, settings: cfg.settings })));
      for (const [i, r] of results.entries()) {
        if (r.status === "rejected") {
          state.lastError = { at: Date.now(), message: `connection ${ids[i]}: ${(r.reason as Error)?.message ?? r.reason}` };
          console.error("[brokers] sync failed:", state.lastError.message);
        } else if (r.value) {
          state.synced++;
          if (r.value.fills || r.value.orders) console.log(`[brokers] connection ${ids[i]}: ${r.value.fills} new fills, ${r.value.orders} new orders`);
        }
      }
      // two were due: there may be more waiting
      if (ids.length === CONCURRENCY) state.again = true;
    } while (state.again);
    await refreshPendingJournals(pool);
  } catch (err) {
    state.lastError = { at: Date.now(), message: (err as Error).message };
    console.error("[brokers] sync pass failed:", (err as Error).message);
  } finally {
    state.running = false;
    state.passes++;
    state.lastPassAt = Date.now();
  }
}

/** Start the sync (once per process; kept on globalThis, shared by every bundle); a no-op when it is off. */
export function startBrokerSync(cfg = schedulerConfig()): boolean {
  if (!cfg.enabled || !getPool() || g.__nmBrokerSync) return false;
  const state: State = (g.__nmBrokerSync = { cfg, timer: null, running: false, again: false, startedAt: Date.now(), passes: 0, lastPassAt: null, synced: 0, lastError: null });
  void pass(state, cfg);
  state.timer = setInterval(() => void pass(state, cfg), TICK_MS);
  state.timer.unref?.();
  console.log(`[brokers] syncing every ${Math.round(cfg.settings.intervalMs / 60_000)} min`);
  return true;
}

/** Sync whatever is due now (after "Sync now"); a no-op when the sync isn't running. */
export function kickBrokerSync(): void {
  const state = g.__nmBrokerSync;
  if (state) void pass(state, state.cfg);
}

export interface SchedulerStatus {
  enabled: boolean;
  reason: string | null;
  intervalMs: number;
  running: boolean;
  startedAt: number | null;
  passes: number;
  lastPassAt: number | null;
  synced: number;
  lastError: { at: number; message: string } | null;
}

export function brokerSyncStatus(env: Env = process.env): SchedulerStatus {
  const state = g.__nmBrokerSync;
  const cfg = state?.cfg ?? schedulerConfig(env);
  return {
    enabled: Boolean(state),
    reason: state ? null : (cfg.reason ?? "Not started yet."),
    intervalMs: cfg.settings.intervalMs,
    running: Boolean(state?.running),
    startedAt: state?.startedAt ?? null,
    passes: state?.passes ?? 0,
    lastPassAt: state?.lastPassAt ?? null,
    synced: state?.synced ?? 0,
    lastError: state?.lastError ?? null,
  };
}

/** Whether the sync runs in this process (so the Brokers page knows to wait for it). */
export function brokerSyncRunning(): boolean {
  return Boolean(g.__nmBrokerSync);
}
