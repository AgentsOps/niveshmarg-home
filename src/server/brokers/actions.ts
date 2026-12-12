"use server";
/**
 * Server Actions for /account/brokers (any signed-in user, their own connections only) and
 * /admin/brokers (admins). A key is checked with the exchange before it is saved; each check is
 * audited, and a user may make KEY_CHECKS_PER_HOUR of them an hour.
 */
import { refresh } from "next/cache";
import { BROKERS, isBrokerId, MAX_CONNECTIONS, type BrokerId } from "@/lib/brokers/brokers";
import { authDb, requestMeta, requireRole, requireUser } from "@/server/auth/dal";
import { audit } from "@/server/auth/store";
import { ADAPTERS } from "./adapters";
import { brokerKey, type Credentials } from "./crypto";
import { BrokerError } from "./http";
import { brokerSyncRunning, kickBrokerSync } from "./scheduler";
import { queueSync } from "./syncStore";
import {
  adminSetDisabled,
  countConnections,
  createConnection,
  DuplicateKey,
  findConnection,
  KEY_CHECKS_PER_HOUR,
  keyConnected,
  recentKeyChecks,
  removeConnection,
  replaceKey,
  setPaused,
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

/** Asks the exchange whether the key can read history; a refusal is audited and explained. */
async function check(broker: BrokerId, creds: Credentials, userId: number, ip: string | null, label: string): Promise<BrokerActionResult | null> {
  const db = await authDb();
  try {
    await ADAPTERS[broker].verify(creds);
    return null;
  } catch (err) {
    const kind = err instanceof BrokerError ? err.kind : "error";
    if (db) await audit(db, { action: "broker_key_rejected", actorId: userId, targetId: userId, ip, detail: { broker, label, kind } });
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

  if ((await countConnections(db, user.id)) >= MAX_CONNECTIONS) return { error: `You can connect up to ${MAX_CONNECTIONS} accounts. Remove one first.` };
  if (await keyConnected(db, user.id, broker, creds.apiKey)) return { error: "This API key is already connected." };
  if ((await recentKeyChecks(db, user.id)) >= KEY_CHECKS_PER_HOUR) return { error: "Too many keys checked in the last hour. Try again later." };

  const { ip } = await requestMeta();
  const refused = await check(broker, creds, user.id, ip, label);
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
  if ((await recentKeyChecks(db, user.id)) >= KEY_CHECKS_PER_HOUR) return { error: "Too many keys checked in the last hour. Try again later." };

  const { ip } = await requestMeta();
  const refused = await check(conn.broker, creds, user.id, ip, conn.label);
  if (refused) return refused;
  try {
    await replaceKey(db, user.id, conn.id, creds, key);
  } catch (err) {
    if (err instanceof DuplicateKey) return { error: "This API key is already connected." };
    throw err;
  }
  await audit(db, { action: "broker_key_replaced", actorId: user.id, targetId: user.id, ip, detail: { broker: conn.broker, label: conn.label, connection: conn.id } });
  kickBrokerSync(); // sync it now rather than at the next 30-second pass
  refresh();
  return { message: `Saved the new key for ${conn.label}.` };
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
