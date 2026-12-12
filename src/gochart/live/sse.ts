/**
 * Live prices from this app's server fallback SSE route (/api/gochart/live/<id>), backed by
 * Delta Exchange live hub (crypto) and OANDA's pricing stream (metals).
 */
export type FeedStatus = "connecting" | "live" | "down";

export interface FeedHandlers {
  onTick(tick: any, opts?: { snapshot?: boolean }): void;
  onBarClosed(bar: any): void;
  onReconnected(): void;
}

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
