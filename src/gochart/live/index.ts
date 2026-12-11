/**
 * The datafeed's live socket for an instrument: Binance straight from the browser for crypto,
 * this app's SSE stream for metals. Both speak the handlers edge's live socket used.
 */
import { instrumentById } from "@/lib/gochart/instruments";
import { binanceStreams, openBinanceFeed, type FeedHandlers, type FeedStatus } from "./binance";
import { openSseFeed } from "./sse";

export type { FeedHandlers, FeedStatus };

export type StatusListener = (canonicalId: string, status: FeedStatus, message?: string) => void;

export function makeOpenSocket(onStatus?: StatusListener) {
  return (canonicalId: string, handlers: FeedHandlers): { disconnect(): void } => {
    const inst = instrumentById(canonicalId);
    if (!inst) {
      console.warn(`No live feed for ${canonicalId}`);
      return { disconnect() {} };
    }
    if (inst.source === "binance") {
      const streams = binanceStreams();
      const off = streams.onStatus((s, message) => onStatus?.(canonicalId, s, message));
      const feed = openBinanceFeed(inst.sourceSymbol, handlers, streams);
      return {
        disconnect() {
          off();
          feed.disconnect();
        },
      };
    }
    return openSseFeed(canonicalId, handlers, (s, message) => onStatus?.(canonicalId, s, message));
  };
}
