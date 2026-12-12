import { ProxyAgent } from "undici";
import { BROKERS, BROKER_IDS, MAX_BROKER_PROXY_URL, type BrokerId } from "@/lib/brokers/brokers";
import type { AdapterContext } from "./adapter";
import { BrokerError, type Env, type FetchLike } from "./http";

const agents = new Map<string, ProxyAgent>();
const MAX_AGENTS = 24;

export function defaultBrokerProxy(broker: BrokerId, env: Env = process.env): string | undefined {
  return env[`BROKER_${broker.toUpperCase()}_PROXY_URL`]?.trim() || undefined;
}

function parseProxy(value: string): URL | null {
  if (value.length > MAX_BROKER_PROXY_URL || /\s/.test(value)) return null;
  try {
    const proxy = new URL(value);
    if (!["http:", "https:"].includes(proxy.protocol) || proxy.pathname !== "/" || proxy.search || proxy.hash)
      return null;
    if ([proxy.username, proxy.password].some((part) => /[\x00-\x1f\x7f]/.test(decodeURIComponent(part)))) return null;
    return proxy;
  } catch {
    return null;
  }
}

/** User-supplied URLs can only connect to an egress host and port the server operator has approved. */
export function validateBrokerProxy(value: string, env: Env = process.env): string | null {
  const proxy = parseProxy(value);
  if (!proxy) return "Enter an HTTP or HTTPS proxy URL with no path, query or fragment.";
  const approved = [
    ...BROKER_IDS.map((id) => defaultBrokerProxy(id, env)),
    ...(env.BROKER_PROXY_ALLOWED_ORIGINS ?? "").split(","),
  ];
  if (!approved.some((entry) => entry && parseProxy(entry.trim())?.origin === proxy.origin)) {
    return "This proxy host and port aren't approved by the server admin.";
  }
  return null;
}

function agentFor(proxy: URL): ProxyAgent {
  const key = proxy.href;
  const existing = agents.get(key);
  if (existing) {
    agents.delete(key);
    agents.set(key, existing);
    return existing;
  }
  const token =
    proxy.username || proxy.password
      ? "Basic " +
        Buffer.from(decodeURIComponent(proxy.username) + ":" + decodeURIComponent(proxy.password)).toString("base64")
      : undefined;
  const agent = new ProxyAgent({ uri: proxy.origin, token });
  agents.set(key, agent);
  if (agents.size > MAX_AGENTS) {
    const oldest = agents.keys().next().value!;
    const idle = agents.get(oldest)!;
    agents.delete(oldest);
    void idle.close().catch(() => {});
  }
  return agent;
}

export function brokerProxyFetch(broker: BrokerId, env: Env = process.env, override?: string): FetchLike | undefined {
  const raw = override ?? defaultBrokerProxy(broker, env);
  if (!raw) return undefined;
  return async (url, init) => {
    const proxy = parseProxy(raw);
    if (!proxy)
      throw new BrokerError(
        "network",
        `The ${BROKERS[broker].name} proxy URL is invalid. Check the broker proxy settings.`,
      );
    if (override && validateBrokerProxy(override, env)) {
      throw new BrokerError("network", "This connection's proxy is no longer approved by the server admin.");
    }
    try {
      const request = { ...init, dispatcher: agentFor(proxy) };
      return await fetch(url, request);
    } catch (error) {
      const cause = (error as { cause?: { statusCode?: number } })?.cause;
      const message =
        cause?.statusCode === 407
          ? "The proxy refused authentication. Check its username and password."
          : `Couldn't reach ${BROKERS[broker].name} through the configured proxy. Check the proxy connection.`;
      throw new BrokerError("network", message);
    }
  };
}

export function brokerFetch(broker: BrokerId, base: string, ctx: AdapterContext): FetchLike | undefined {
  return (
    ctx.fetchImpl ?? (new URL(base).protocol === "https:" ? brokerProxyFetch(broker, ctx.env, ctx.proxyUrl) : undefined)
  );
}
