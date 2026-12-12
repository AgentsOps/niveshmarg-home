/**
 * One connection's sync: claim it, read new fills and orders through its exchange's adapter a page
 * at a time (saving each page and the resume point as it goes), then schedule the next sync.
 *
 * Claiming moves next_sync_at 15 minutes ahead in one UPDATE, so another app instance never picks
 * the same connection, and a sync cut short by a restart is simply retried later. Failures:
 * a refused key needs the user (needs_attention, shown in the bell); a rate limit waits as long as
 * the exchange asks; anything else backs off 10 minutes, 30 minutes, then hourly.
 */
import type { BrokerId, ConnectionStatus } from "@/lib/brokers/brokers";
import type { Db } from "@/server/auth/store";
import type { AdapterContext, BrokerAdapter, SyncContext, SyncState } from "./adapter";
import { BudgetSpent } from "./adapter";
import { ADAPTERS } from "./adapters";
import { decryptCredentials, type Credentials } from "./crypto";
import { BrokerError, type Env } from "./http";
import { finishRun, saveFills, saveOrders, saveSyncState, startRun } from "./syncStore";

export interface SyncSettings {
  intervalMs: number;
  backfillDays: number;
}

/** "5m", "90s", "1h" or plain seconds; null when unreadable. */
export function parseDuration(v: string | undefined): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(s|m|h)?\s*$/i.exec(v ?? "");
  if (!m) return null;
  const n = Number(m[1]) * ({ s: 1_000, m: 60_000, h: 3_600_000 }[(m[2] ?? "s").toLowerCase() as "s" | "m" | "h"]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** BROKER_SYNC_INTERVAL (default 5m, between 1 minute and a day) and BROKER_BACKFILL_DAYS (default 90, 1–365). */
export function syncSettings(env: Env = process.env): SyncSettings {
  const interval = parseDuration(env.BROKER_SYNC_INTERVAL) ?? 5 * 60_000;
  const days = Math.round(Number(env.BROKER_BACKFILL_DAYS));
  return {
    intervalMs: Math.min(Math.max(interval, 60_000), 86_400_000),
    backfillDays: Number.isFinite(days) && days >= 1 ? Math.min(days, 365) : 90,
  };
}

export const BACKOFF_MS = [10 * 60_000, 30 * 60_000, 60 * 60_000];
const CLAIM_MS = 15 * 60_000;
/** When a sync stopped at its request budget, the next one comes this soon. */
const MORE_MS = 60_000;

export function backoffMs(failures: number): number {
  return BACKOFF_MS[Math.min(Math.max(failures, 1), BACKOFF_MS.length) - 1];
}

export const KEY_UNREADABLE = "This server can't read the saved key (BROKER_KEY_SECRET was changed). Replace the key to carry on.";

export interface SyncOutcome {
  ok: boolean;
  /** Stopped at its request budget; the next sync, a minute later, carries on. */
  more: boolean;
  fills: number;
  orders: number;
  error: string | null;
  status: ConnectionStatus;
}

export interface SyncDeps {
  /** The key that decrypts API keys (BROKER_KEY_SECRET). */
  key: Buffer;
  settings: SyncSettings;
  adapters?: Record<BrokerId, BrokerAdapter>;
  ctx?: AdapterContext & Pick<SyncContext, "sleep" | "maxRequests">;
}

interface Claimed {
  user_id: string;
  broker: BrokerId;
  sync_state: SyncState | null;
  failures: number;
  secret_enc: Buffer;
}

/** Syncs one connection if it is active and due; null when it isn't (or another instance has it). */
export async function syncConnection(db: Db, id: number, deps: SyncDeps): Promise<SyncOutcome | null> {
  const { rows } = await db.query<Claimed>(
    `UPDATE broker_connections SET next_sync_at = now() + make_interval(secs => $2)
      WHERE id = $1 AND status = 'active' AND next_sync_at <= now()
      RETURNING user_id, broker, sync_state, failures, secret_enc`,
    [id, CLAIM_MS / 1000],
  );
  const claimed = rows[0];
  if (!claimed) return null;
  const conn = { id, userId: Number(claimed.user_id) };

  let creds: Credentials;
  try {
    creds = decryptCredentials(claimed.secret_enc, { userId: conn.userId, broker: claimed.broker }, deps.key);
  } catch {
    await db.query(
      `UPDATE broker_connections SET status = 'needs_attention', status_reason = $2, last_error = $2, last_sync_at = now(), updated_at = now()
        WHERE id = $1 AND status = 'active'`,
      [id, KEY_UNREADABLE],
    );
    return { ok: false, more: false, fills: 0, orders: 0, error: KEY_UNREADABLE, status: "needs_attention" };
  }

  const runId = await startRun(db, id);
  const adapter = (deps.adapters ?? ADAPTERS)[claimed.broker];
  const now = deps.ctx?.now ?? Date.now;
  const ctx: SyncContext = { ...deps.ctx, proxyUrl: creds.proxyUrl, backfillFrom: now() - deps.settings.backfillDays * 86_400_000 };
  let state: SyncState = claimed.sync_state ?? {};
  let fills = 0;
  let orders = 0;
  let more = false;
  let failure: unknown = null;
  try {
    for await (const batch of adapter.sync(creds, state, ctx)) {
      fills += await saveFills(db, conn, batch.fills);
      orders += await saveOrders(db, conn, batch.orders);
      state = batch.state;
      await saveSyncState(db, id, state);
    }
  } catch (err) {
    if (err instanceof BudgetSpent) more = true;
    else failure = err;
  }

  const interval = deps.settings.intervalMs / 1000;
  if (!failure) {
    await db.query(
      `UPDATE broker_connections SET last_sync_at = now(), last_success_at = now(), last_error = NULL, failures = 0, updated_at = now(),
              next_sync_at = now() + make_interval(secs => $2)
        WHERE id = $1 AND status = 'active'`,
      [id, more ? MORE_MS / 1000 : interval],
    );
    await finishRun(db, runId, { ok: true, more, fills, orders });
    return { ok: true, more, fills, orders, error: null, status: "active" };
  }

  const known = failure instanceof BrokerError ? failure : null;
  if (!known) console.error(`[brokers] sync of connection ${id} failed:`, (failure as Error)?.message ?? failure);
  const message = known ? known.message : "The sync failed unexpectedly; it will try again.";
  let status: ConnectionStatus = "active";
  if (known?.needsUser) {
    status = "needs_attention";
    await db.query(
      `UPDATE broker_connections SET status = 'needs_attention', status_reason = $2, last_error = $2, last_sync_at = now(), failures = 0, updated_at = now()
        WHERE id = $1 AND status = 'active'`,
      [id, message],
    );
  } else if (known?.kind === "rate_limit") {
    await db.query(
      `UPDATE broker_connections SET last_error = $2, last_sync_at = now(), updated_at = now(), next_sync_at = now() + make_interval(secs => $3)
        WHERE id = $1 AND status = 'active'`,
      [id, message, Math.max(known.retryAfterMs ?? 0, 60_000) / 1000],
    );
  } else {
    const failures = claimed.failures + 1;
    await db.query(
      `UPDATE broker_connections SET last_error = $2, last_sync_at = now(), failures = $3, updated_at = now(), next_sync_at = now() + make_interval(secs => $4)
        WHERE id = $1 AND status = 'active'`,
      [id, message, failures, backoffMs(failures) / 1000],
    );
  }
  await finishRun(db, runId, { ok: false, fills, orders, error: message });
  return { ok: false, more: false, fills, orders, error: message, status };
}
