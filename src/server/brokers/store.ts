/**
 * Broker connections in Postgres (migration 005_brokers). Every user-facing read and change is
 * scoped by the owner's id, so one user can never see or touch another's connection; the admin
 * functions are separate and never return credentials.
 */
import type { BrokerId, ConnectionStatus } from "@/lib/brokers/brokers";
import type { Db } from "@/server/auth/store";
import { decryptCredentials, encryptCredentials, keyFingerprint, keyHint, type Credentials } from "./crypto";

export interface Connection {
  id: number;
  userId: number;
  broker: BrokerId;
  label: string;
  keyHint: string;
  status: ConnectionStatus;
  statusReason: string | null;
  lastSyncAt: Date | null;
  lastSuccessAt: Date | null;
  lastError: string | null;
  createdAt: Date;
}

export interface AdminConnection extends Connection {
  user: { id: number; name: string; email: string };
}

export class DuplicateKey extends Error {
  constructor() {
    super("This API key is already connected.");
  }
}

interface Row {
  id: string;
  user_id: string;
  broker: BrokerId;
  label: string;
  key_hint: string;
  status: ConnectionStatus;
  status_reason: string | null;
  last_sync_at: Date | null;
  last_success_at: Date | null;
  last_error: string | null;
  created_at: Date;
}

const COLUMNS = "c.id, c.user_id, c.broker, c.label, c.key_hint, c.status, c.status_reason, c.last_sync_at, c.last_success_at, c.last_error, c.created_at";

function fromRow(r: Row): Connection {
  return {
    id: Number(r.id),
    userId: Number(r.user_id),
    broker: r.broker,
    label: r.label,
    keyHint: r.key_hint,
    status: r.status,
    statusReason: r.status_reason,
    lastSyncAt: r.last_sync_at,
    lastSuccessAt: r.last_success_at,
    lastError: r.last_error,
    createdAt: r.created_at,
  };
}

function isUniqueViolation(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === "23505";
}

export async function listConnections(db: Db, userId: number): Promise<Connection[]> {
  const { rows } = await db.query<Row>(`SELECT ${COLUMNS} FROM broker_connections c WHERE c.user_id = $1 ORDER BY c.created_at`, [userId]);
  return rows.map(fromRow);
}

export async function countConnections(db: Db, userId: number): Promise<number> {
  const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM broker_connections WHERE user_id = $1", [userId]);
  return rows[0]?.n ?? 0;
}

export async function createConnection(
  db: Db,
  input: { userId: number; broker: BrokerId; label: string; creds: Credentials },
  key: Buffer,
): Promise<Connection> {
  try {
    const { rows } = await db.query<Row>(
      `INSERT INTO broker_connections AS c (user_id, broker, label, key_hint, key_fingerprint, secret_enc)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNS}`,
      [input.userId, input.broker, input.label, keyHint(input.creds.apiKey), keyFingerprint(input.creds.apiKey), encryptCredentials(input.creds, input, key)],
    );
    return fromRow(rows[0]);
  } catch (err) {
    if (isUniqueViolation(err)) throw new DuplicateKey();
    throw err;
  }
}

/** Whether this user already connected this key to this exchange (checked before calling it). */
export async function keyConnected(db: Db, userId: number, broker: BrokerId, apiKey: string): Promise<boolean> {
  const { rows } = await db.query("SELECT 1 FROM broker_connections WHERE user_id = $1 AND broker = $2 AND key_fingerprint = $3", [userId, broker, keyFingerprint(apiKey)]);
  return rows.length > 0;
}

/** The owner's connection, or null when it doesn't exist or isn't theirs. */
export async function findConnection(db: Db, userId: number, id: number): Promise<Connection | null> {
  const { rows } = await db.query<Row>(`SELECT ${COLUMNS} FROM broker_connections c WHERE c.id = $1 AND c.user_id = $2`, [id, userId]);
  return rows[0] ? fromRow(rows[0]) : null;
}

/** A new key for the owner's connection; it becomes active again unless an admin disabled it. */
export async function replaceKey(db: Db, userId: number, id: number, creds: Credentials, key: Buffer, previous?: Buffer): Promise<Connection | null> {
  const current = await findConnection(db, userId, id);
  if (!current) return null;
  try {
    const { rows } = await db.query<Row>(
      `UPDATE broker_connections AS c
          SET key_hint = $3, key_fingerprint = $4, secret_enc = $5, last_error = NULL, updated_at = now(), next_sync_at = now(),
              status = CASE WHEN c.status = 'disabled_by_admin' THEN c.status ELSE 'active' END,
              status_reason = CASE WHEN c.status = 'disabled_by_admin' THEN c.status_reason ELSE NULL END
        WHERE c.id = $1 AND c.user_id = $2 AND ($6::bytea IS NULL OR c.secret_enc = $6) RETURNING ${COLUMNS}`,
      [id, userId, keyHint(creds.apiKey), keyFingerprint(creds.apiKey), encryptCredentials(creds, { userId, broker: current.broker }, key), previous ?? null],
    );
    return rows[0] ? fromRow(rows[0]) : null;
  } catch (err) {
    if (isUniqueViolation(err)) throw new DuplicateKey();
    throw err;
  }
}

export async function updateProxy(db: Db, connection: Connection, creds: Credentials, key: Buffer, previous: Buffer): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE broker_connections
        SET secret_enc = $3, last_error = NULL, failures = 0, updated_at = now(), next_sync_at = now(),
            status = CASE WHEN status = 'needs_attention' THEN 'active' ELSE status END,
            status_reason = CASE WHEN status = 'disabled_by_admin' THEN status_reason ELSE NULL END
      WHERE id = $1 AND user_id = $2 AND secret_enc = $4`,
    [connection.id, connection.userId, encryptCredentials(creds, connection, key), previous],
  );
  return rowCount === 1;
}

/** Pauses or resumes the owner's connection; refused (null) when an admin disabled it. */
export async function setPaused(db: Db, userId: number, id: number, paused: boolean): Promise<Connection | null> {
  const { rows } = await db.query<Row>(
    `UPDATE broker_connections AS c SET status = $3, status_reason = NULL, updated_at = now(), next_sync_at = now()
      WHERE c.id = $1 AND c.user_id = $2 AND c.status <> 'disabled_by_admin' RETURNING ${COLUMNS}`,
    [id, userId, paused ? "paused" : "active"],
  );
  return rows[0] ? fromRow(rows[0]) : null;
}

/** Deletes the owner's connection and its encrypted key; returns what was removed. */
export async function removeConnection(db: Db, userId: number, id: number): Promise<Connection | null> {
  const { rows } = await db.query<Row>(`DELETE FROM broker_connections AS c WHERE c.id = $1 AND c.user_id = $2 RETURNING ${COLUMNS}`, [id, userId]);
  return rows[0] ? fromRow(rows[0]) : null;
}

/** The decrypted key of one connection, for the sync and nothing else. */
export async function loadCredentials(db: Db, id: number, key: Buffer, userId?: number): Promise<{ connection: Connection; creds: Credentials; encrypted: Buffer } | null> {
  const { rows } = await db.query<Row & { secret_enc: Buffer }>(`SELECT ${COLUMNS}, c.secret_enc FROM broker_connections c
    WHERE c.id = $1 AND ($2::bigint IS NULL OR c.user_id = $2)`, [id, userId ?? null]);
  if (!rows[0]) return null;
  const connection = fromRow(rows[0]);
  return { connection, encrypted: rows[0].secret_enc, creds: decryptCredentials(rows[0].secret_enc, { userId: connection.userId, broker: connection.broker }, key) };
}

// ---- admin --------------------------------------------------------------------------------

export async function listAllConnections(db: Db): Promise<AdminConnection[]> {
  const { rows } = await db.query<Row & { name: string; email: string }>(
    `SELECT ${COLUMNS}, u.name, u.email FROM broker_connections c JOIN users u ON u.id = c.user_id ORDER BY u.name, c.created_at`,
  );
  return rows.map((r) => ({ ...fromRow(r), user: { id: Number(r.user_id), name: r.name, email: r.email } }));
}

/** An admin turns a connection off (it stops syncing; the owner can't resume it) or back on. */
export async function adminSetDisabled(db: Db, id: number, disabled: boolean): Promise<Connection | null> {
  const { rows } = disabled
    ? await db.query<Row>(
        `UPDATE broker_connections AS c SET status = 'disabled_by_admin', status_reason = 'Turned off by an admin', updated_at = now()
          WHERE c.id = $1 RETURNING ${COLUMNS}`,
        [id],
      )
    : await db.query<Row>(
        `UPDATE broker_connections AS c SET status = 'active', status_reason = NULL, updated_at = now(), next_sync_at = now()
          WHERE c.id = $1 AND c.status = 'disabled_by_admin' RETURNING ${COLUMNS}`,
        [id],
      );
  return rows[0] ? fromRow(rows[0]) : null;
}
