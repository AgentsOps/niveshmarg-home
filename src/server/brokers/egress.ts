/**
 * The IP address exchanges see this server's requests come from, for users to whitelist on their
 * keys. BROKER_EGRESS_IP when set (no lookup is made); otherwise asked once of a public IP-echo
 * service (only this server's own request goes there, nothing about users) and kept for an hour.
 */

import type { Env } from "./http";

let cached: { ip: string | null; at: number } | null = null;
const TTL = 3_600_000;
const ECHO = "https://api.ipify.org?format=json";

export async function egressIp(
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch,
  now = Date.now(),
): Promise<string | null> {
  const fixed = env.BROKER_EGRESS_IP?.trim();
  if (fixed) return fixed;
  if (cached && now - cached.at < TTL) return cached.ip;
  let ip: string | null = null;
  try {
    const res = await fetchImpl(ECHO, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000) });
    const body = (await res.json()) as { ip?: unknown };
    ip = typeof body.ip === "string" && /^[0-9a-fA-F:.]{3,45}$/.test(body.ip) ? body.ip : null;
  } catch {
    ip = null;
  }
  cached = { ip, at: now };
  return ip;
}

/** For tests. */
export function forgetEgressIp(): void {
  cached = null;
}
