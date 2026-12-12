import { ProxyAgent } from "undici";
import { BrokerError, type Env, type FetchLike } from "./http";

let configured: { url: string; dispatcher: ProxyAgent } | undefined;

export function deltaProxyFetch(env: Env = process.env): FetchLike | undefined {
  const raw = env.BROKER_DELTA_PROXY_URL?.trim();
  if (!raw) return undefined;

  return async (url, init) => {
    if (configured?.url !== raw) {
      const previous = configured;
      try {
        const proxy = new URL(raw);
        if (!["http:", "https:"].includes(proxy.protocol) || proxy.pathname !== "/" || proxy.search || proxy.hash) {
          throw new Error("Invalid proxy URL");
        }
        const token = proxy.username || proxy.password
          ? "Basic " + Buffer.from(decodeURIComponent(proxy.username) + ":" + decodeURIComponent(proxy.password)).toString("base64")
          : undefined;
        configured = { url: raw, dispatcher: new ProxyAgent({ uri: proxy.origin, token }) };
      } catch {
        throw new BrokerError("network", "The Delta proxy URL is invalid. Ask the server admin to check BROKER_DELTA_PROXY_URL.");
      }
      if (previous) void previous.dispatcher.close().catch(() => {});
    }
    const request = { ...init, dispatcher: configured.dispatcher };
    try {
      return await fetch(url, request);
    } catch {
      throw new BrokerError("network", "Couldn't reach Delta through the configured proxy. Ask the server admin to check the proxy connection.");
    }
  };
}
