/**
 * Live chart datafeed transport: same-origin WebSocket (`/ws/live/<canonical_id>/`)
 * via ChartWebSocket (ported from niveshmarg-edge), used uniformly for crypto and metals.
 */
import { openChartWsFeed } from "./chartWs";
import type { FeedHandlers, FeedStatus } from "./sse";

export type { FeedHandlers, FeedStatus };

export type StatusListener = (canonicalId: string, status: FeedStatus, message?: string) => void;

export function makeOpenSocket(onStatus?: StatusListener) {
  return (canonicalId: string, handlers: FeedHandlers): { disconnect(): void } =>
    openChartWsFeed(canonicalId, handlers, (status, message) => onStatus?.(canonicalId, status, message));
}
