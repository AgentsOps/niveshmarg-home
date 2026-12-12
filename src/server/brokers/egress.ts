/** Broker defaults can use direct traffic or separate proxies with different public addresses. */
import { isIP } from "node:net";
import type { BrokerId, BrokerIps } from "@/lib/brokers/brokers";
import { brokerProxyFetch, defaultBrokerProxy } from "./proxy";
import type { Env, FetchLike } from "./http";

type Lookup = { ip: string | null; at: number };
let directCache: Lookup | null = null;
const proxyCache = new Map<string, { ip: Promise<string | null>; at: number }>();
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
  const direct = egressIp(env);
  const now = Date.now();
  const outgoing = (broker: BrokerId) => {
    const proxyUrl = defaultBrokerProxy(broker, env);
    const fetchProxy = brokerProxyFetch(broker, env);
    if (!proxyUrl || !fetchProxy) return direct;

    const cached = proxyCache.get(proxyUrl);
    if (cached && now - cached.at < TTL) return cached.ip;
    const ip = lookup("https://api64.ipify.org?format=json", fetchProxy).then((result) => {
      if (!result) proxyCache.delete(proxyUrl);
      return result;
    });
    proxyCache.set(proxyUrl, { ip, at: now });
    return ip;
  };
  const [directIp, delta, shark, coindcx] = await Promise.all([direct, outgoing("delta"), outgoing("shark"), outgoing("coindcx")]);
  return { direct: directIp, delta, shark, coindcx };
}

/** For tests. */
export function forgetEgressIp(): void {
  directCache = null;
  proxyCache.clear();
}
