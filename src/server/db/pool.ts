/**
 * The Postgres connection pool, from DATABASE_URL (unset: no database, and the features that use
 * it stay off). One pool per server process, kept on globalThis so dev reloads reuse it.
 *
 * TLS follows the URL: `?sslmode=verify-full` (with `sslrootcert=<file>` for a private CA) for a
 * managed database; none for the Compose database on its private network.
 */
import { Pool } from "pg";

const g = globalThis as unknown as { __nmPool?: Pool | null };

/** DATABASE_URL, or null when it is unset or empty. */
export function databaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  const url = env.DATABASE_URL?.trim();
  return url ? url : null;
}

/** The pool, or null without a database. */
export function getPool(): Pool | null {
  if (g.__nmPool !== undefined) return g.__nmPool;
  const url = databaseUrl();
  if (!url) return (g.__nmPool = null);
  const pool = new Pool({
    connectionString: url,
    max: Math.max(1, Number(process.env.DATABASE_POOL_MAX) || 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    application_name: "niveshmarg-site",
  });
  // An idle client losing its connection (a database restart) must not crash the server
  pool.on("error", (err) => console.error("[db] idle client error:", err.message));
  return (g.__nmPool = pool);
}

/** Close the pool (tests, shutdown). */
export async function closePool(): Promise<void> {
  const pool = g.__nmPool;
  g.__nmPool = undefined;
  await pool?.end();
}
