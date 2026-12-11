/**
 * Metals live prices from this app's server (/api/gochart/live/<id>, Server-Sent Events), which
 * holds the OANDA stream. EventSource reconnects by itself; an `open` after an error, or the
 * server's `reconnected` event, tells the datafeed to reload bars closed meanwhile.
 */
import type { FeedHandlers, FeedStatus } from "./binance";

export function liveUrl(canonicalId: string): string {
  return `/api/gochart/live/${encodeURIComponent(canonicalId)}`;
}

export function openSseFeed(
  canonicalId: string,
  handlers: FeedHandlers,
  onStatus?: (status: FeedStatus, message?: string) => void,
  makeSource: (url: string) => EventSource = (url) => new EventSource(url),
): { disconnect(): void } {
  const source = makeSource(liveUrl(canonicalId));
  let dropped = false;
  const parse = (ev: MessageEvent) => {
    try {
      return JSON.parse(String(ev.data));
    } catch {
      return null;
    }
  };
  source.addEventListener("open", () => {
    if (dropped) {
      dropped = false;
      handlers.onReconnected();
    }
  });
  source.addEventListener("error", () => {
    dropped = true;
    onStatus?.("connecting");
  });
  source.addEventListener("tick", (ev) => {
    const tick = parse(ev as MessageEvent);
    if (tick) handlers.onTick(tick, { snapshot: Boolean(tick.snapshot) });
  });
  source.addEventListener("bar_closed", (ev) => {
    const bar = parse(ev as MessageEvent);
    if (bar) handlers.onBarClosed(bar);
  });
  source.addEventListener("reconnected", () => handlers.onReconnected());
  source.addEventListener("status", (ev) => {
    const status = parse(ev as MessageEvent);
    if (status?.state) onStatus?.(status.state, status.message);
  });
  return {
    disconnect() {
      source.close();
    },
  };
}
