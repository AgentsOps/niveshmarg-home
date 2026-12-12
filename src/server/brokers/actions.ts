"use server";
/**
 * Server Actions for /account/brokers (any signed-in user, their own connections only) and
 * /admin/brokers (admins). A key is checked with the exchange before it is saved; each check is
 * audited. Trade history is synced in the background after a connection is saved.
 */
import { refresh } from "next/cache";
import { BROKERS, isBrokerId, MAX_CONNECTIONS, type BrokerId } from "@/lib/brokers/brokers";
import { authDb, requestMeta, requireRole, requireUser } from "@/server/auth/dal";
import { audit, type Db } from "@/server/auth/store";
import { ADAPTERS } from "./adapters";
import { brokerKey, type Credentials } from "./crypto";
import { BrokerError } from "./http";
import { validateBrokerProxy } from "./proxy";
import { brokerSyncRunning, kickBrokerSync } from "./scheduler";
import { queueSync } from "./syncStore";
import {
  adminSetDisabled,
  countConnections,
  createConnection,
  DuplicateKey,
  findConnection,
  keyConnected,
  loadCredentials,
  removeConnection,
  replaceKey,
  setPaused,
  updateProxy,
} from "./store";

export interface BrokerActionResult {
  error?: string;
  message?: string;
}

const NO_DATABASE: BrokerActionResult = { error: "This server has no database configured." };
const NO_KEY: BrokerActionResult = { error: "Broker connections are turned off on this server (BROKER_KEY_SECRET isn't set). Ask an admin." };

function idFrom(form: FormData): number | null {
  const id = Number(form.get("connectionId"));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** The key and secret from the form, or why they can't be right. */
function credsFrom(form: FormData): Credentials | string {
  const apiKey = String(form.get("apiKey") ?? "").trim();
  const apiSecret = String(form.get("apiSecret") ?? "").trim();
  if (!apiKey || !apiSecret) return "Enter both the API key and the API secret.";
  if (apiKey.length < 8 || apiKey.length > 256 || apiSecret.length < 8 || apiSecret.length > 512) return "That doesn't look like an API key and secret. Copy them again from the exchange.";
  if (/\s/.test(apiKey) || /\s/.test(apiSecret)) return "The key and secret can't contain spaces. Copy them again from the exchange.";
  return { apiKey, apiSecret };
}

/** Makes one read-only authentication request and records a refusal. */
async function check(db: Db, broker: BrokerId, creds: Credentials, userId: number, ip: string | null, label: string): Promise<BrokerActionResult | null> {
  try {
    await ADAPTERS[broker].verify(creds, { proxyUrl: creds.proxyUrl });
    return null;
  } catch (err) {
    const kind = err instanceof BrokerError ? err.kind : "error";
    await audit(db, { action: "broker_key_rejected", actorId: userId, targetId: userId, ip, detail: { broker, label, kind } });
    if (err instanceof BrokerError) return { error: err.message };
    console.error(`[brokers] checking a ${broker} key failed:`, err instanceof Error ? err.message : err);
    return { error: `Couldn't check the key with ${BROKERS[broker].name}. Try again in a minute.` };
  }
}

export async function addBrokerAction(_prev: BrokerActionResult, form: FormData): Promise<BrokerActionResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return NO_DATABASE;
  const key = brokerKey();
  if (!key) return NO_KEY;

  const broker = form.get("broker");
  if (!isBrokerId(broker)) return { error: "Choose an exchange." };
  const label = String(form.get("label") ?? "").trim() || BROKERS[broker].name;
  if (label.length > 60) return { error: "Keep the label to 60 characters." };
  const creds = credsFrom(form);
  if (typeof creds === "string") return { error: creds };
  const proxyUrl = String(form.get("proxyUrl") ?? "").trim();
  if (proxyUrl) {
    const error = validateBrokerProxy(proxyUrl);
    if (error) return { error };
    creds.proxyUrl = proxyUrl;
  }

  if ((await countConnections(db, user.id)) >= MAX_CONNECTIONS) return { error: `You can connect up to ${MAX_CONNECTIONS} accounts. Remove one first.` };
  if (await keyConnected(db, user.id, broker, creds.apiKey)) return { error: "This API key is already connected." };

  const { ip } = await requestMeta();
  const refused = await check(db, broker, creds, user.id, ip, label);
  if (refused) return refused;
  try {
    const conn = await createConnection(db, { userId: user.id, broker, label, creds }, key);
    await audit(db, { action: "broker_connected", actorId: user.id, targetId: user.id, ip, detail: { broker, label, connection: conn.id } });
  } catch (err) {
    if (err instanceof DuplicateKey) return { error: err.message };
    throw err;
  }
  kickBrokerSync(); // sync it now rather than at the next 30-second pass
  refresh();
  return { message: `Connected ${BROKERS[broker].name}. Its trades will sync in the background.` };
}

export async function replaceKeyAction(_prev: BrokerActionResult, form: FormData): Promise<BrokerActionResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return NO_DATABASE;
  const key = brokerKey();
  if (!key) return NO_KEY;
  const id = idFrom(form);
  const conn = id ? await findConnection(db, user.id, id) : null;
  if (!conn) return { error: "That connection no longer exists." };
  const creds = credsFrom(form);
  if (typeof creds === "string") return { error: creds };
  // If encryption keys were lost, replacing the broker key can still recover the connection.
  const old = await loadCredentials(db, conn.id, key, user.id).catch(() => null);
  creds.proxyUrl = old?.creds.proxyUrl;

  const { ip } = await requestMeta();
  const refused = await check(db, conn.broker, creds, user.id, ip, conn.label);
  if (refused) return refused;
  try {
    const saved = await replaceKey(db, user.id, conn.id, creds, key, old?.encrypted);
    if (!saved) return { error: "The connection changed while you were editing it. Reopen the form and try again." };
  } catch (err) {
    if (err instanceof DuplicateKey) return { error: "This API key is already connected." };
    throw err;
  }
  await audit(db, { action: "broker_key_replaced", actorId: user.id, targetId: user.id, ip, detail: { broker: conn.broker, label: conn.label, connection: conn.id } });
  kickBrokerSync(); // sync it now rather than at the next 30-second pass
  refresh();
  return { message: `Saved the new key for ${conn.label}.` };
}

export async function changeBrokerProxyAction(_prev: BrokerActionResult, form: FormData): Promise<BrokerActionResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return NO_DATABASE;
  const key = brokerKey();
  if (!key) return NO_KEY;
  const id = idFrom(form);
  if (!id) return { error: "That connection no longer exists." };
  const proxyUrl = String(form.get("proxyUrl") ?? "").trim();
  if (proxyUrl) {
    const error = validateBrokerProxy(proxyUrl);
    if (error) return { error };
  }
  const old = await loadCredentials(db, id, key, user.id).catch(() => null);
  if (!old) return { error: "The connection or its saved key is unavailable. Replace the key if it can no longer be read." };
  const { connection } = old;
  const { ip } = await requestMeta();
  const creds = { ...old.creds, proxyUrl: proxyUrl || undefined };
  const refused = await check(db, connection.broker, creds, user.id, ip, connection.label);
  if (refused) return refused;
  if (!(await updateProxy(db, connection, creds, key, old.encrypted))) {
    return { error: "The connection changed while you were editing it. Reopen the form and try again." };
  }
  await audit(db, { action: "broker_proxy_changed", actorId: user.id, targetId: user.id, ip, detail: { broker: connection.broker, connection: connection.id, custom: Boolean(proxyUrl) } });
  kickBrokerSync();
  refresh();
  return { message: proxyUrl ? "Saved the connection's proxy." : "This connection now uses the server's default route." };
}

export async function setPausedAction(_prev: BrokerActionResult, form: FormData): Promise<BrokerActionResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return NO_DATABASE;
  const id = idFrom(form);
  const paused = form.get("paused") === "true";
  const conn = id ? await setPaused(db, user.id, id, paused) : null;
  if (!conn) return { error: "That connection can't be changed: it was removed or an admin turned it off." };
  kickBrokerSync(); // sync it now rather than at the next 30-second pass
  refresh();
  return { message: paused ? `Paused ${conn.label}. Nothing syncs until you resume it.` : `Resumed ${conn.label}.` };
}

export async function syncNowAction(_prev: BrokerActionResult, form: FormData): Promise<BrokerActionResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return NO_DATABASE;
  if (!brokerSyncRunning()) return { error: "The background sync isn't running on this server; ask an admin to check Admin → Brokers." };
  const id = idFrom(form);
  const { result, label } = id ? await queueSync(db, user.id, id) : { result: "missing" as const, label: null };
  switch (result) {
    case "missing":
      return { error: "That connection no longer exists." };
    case "inactive":
      return { error: `${label} isn't syncing: resume it, or replace its key if it needs attention.` };
    case "running":
      return { message: `${label} is already syncing.` };
    case "recent":
      return { message: `${label} synced moments ago.` };
  }
  kickBrokerSync();
  refresh();
  return { message: `Syncing ${label} now.` };
}

export async function removeBrokerAction(_prev: BrokerActionResult, form: FormData): Promise<BrokerActionResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return NO_DATABASE;
  const id = idFrom(form);
  const conn = id ? await removeConnection(db, user.id, id) : null;
  if (!conn) return { error: "That connection no longer exists." };
  await audit(db, { action: "broker_removed", actorId: user.id, targetId: user.id, ip: (await requestMeta()).ip, detail: { broker: conn.broker, label: conn.label, connection: conn.id } });
  refresh();
  return { message: `Removed ${conn.label} and deleted its key from this server.` };
}

export async function adminSetBrokerDisabledAction(_prev: BrokerActionResult, form: FormData): Promise<BrokerActionResult> {
  const admin = await requireRole("admin");
  const db = await authDb();
  if (!db) return NO_DATABASE;
  const id = idFrom(form);
  const disabled = form.get("disabled") === "true";
  const conn = id ? await adminSetDisabled(db, id, disabled) : null;
  if (!conn) return { error: "That connection no longer exists, or is already in that state." };
  await audit(db, {
    action: disabled ? "broker_disabled" : "broker_enabled",
    actorId: admin.id,
    targetId: conn.userId,
    ip: (await requestMeta()).ip,
    detail: { broker: conn.broker, label: conn.label, connection: conn.id },
  });
  kickBrokerSync(); // sync it now rather than at the next 30-second pass
  refresh();
  return { message: disabled ? `Turned off ${conn.label}. It won't sync until an admin turns it back on.` : `Turned ${conn.label} back on.` };
}
