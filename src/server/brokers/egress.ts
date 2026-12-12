/** Direct broker traffic and Delta's optional proxy can have different public addresses. */
import { isIP } from "node:net";
import type { BrokerIps } from "@/lib/brokers/brokers";
import { deltaProxyFetch } from "./deltaProxy";
import type { Env, FetchLike } from "./http";

type Lookup = { ip: string | null; at: number };
let directCache: Lookup | null = null;
let deltaCache: (Lookup & { proxyUrl: string }) | null = null;
const TTL = 3_600_000;

async function lookup(url: string, fetchImpl: FetchLike): Promise<string | null> {
  try {
    const response = await fetchImpl(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000) });
    if (!response.ok) return null;
    const body = (await response.json()) as { ip?: unknown };
    return typeof body.ip === "string" && isIP(body.ip) ? body.ip : null;
  } catch {
    return null;
  }
}

export async function egressIp(env: Env = process.env, fetchImpl: FetchLike = fetch, now = Date.now()): Promise<string | null> {
  const fixed = env.BROKER_EGRESS_IP?.trim();
  if (fixed) return fixed;
  if (directCache && now - directCache.at < TTL) return directCache.ip;
  const ip = await lookup("https://api.ipify.org?format=json", fetchImpl);
  directCache = { ip, at: now };
  return ip;
}

export async function brokerIps(env: Env = process.env): Promise<BrokerIps> {
  const proxyUrl = env.BROKER_DELTA_PROXY_URL?.trim();
  const fetchDelta = deltaProxyFetch(env);
  const direct = egressIp(env);
  if (!proxyUrl || !fetchDelta) {
    const ip = await direct;
    return { direct: ip, delta: ip };
  }
  const now = Date.now();
  const proxied = deltaCache?.proxyUrl === proxyUrl && now - deltaCache.at < TTL
    ? Promise.resolve(deltaCache.ip)
    : lookup("https://api64.ipify.org?format=json", fetchDelta).then((ip) => {
        if (ip) deltaCache = { proxyUrl, ip, at: now };
        return ip;
      });
  const [directIp, deltaIp] = await Promise.all([direct, proxied]);
  return { direct: directIp, delta: deltaIp };
}

/** For tests. */
export function forgetEgressIp(): void {
  directCache = deltaCache = null;
}
