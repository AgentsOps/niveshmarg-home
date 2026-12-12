/**
 * GET /api/gochart/live/<canonical id>/: fallback SSE live feed backed by LiveFeedManager
 * (primary browser transport is `/ws/live/<canonical id>/` WebSocket).
 */
import type { NextRequest } from "next/server";
import { requireApiUser, sessionProbe } from "@/server/auth/dal";
import { liveFeed, type LiveFeedEvent } from "@/server/live/feedManager";
import { recordMarketObservation } from "@/server/market/catalogue";
import { metalsHub, type HubEvent } from "@/server/market/metalsHub";
import { resolveChartInstrument } from "@/server/market/resolve";
import { sseFrame } from "@/server/market/sse";

const encoder = new TextEncoder();
const SESSION_RECHECK_MS = 120_000;

export async function GET(request: NextRequest, ctx: RouteContext<"/api/gochart/live/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { instrument: inst } = await resolveChartInstrument(id);
  if (!inst) return new Response(`No instrument ${id}.`, { status: 404 });

  const stillSignedIn = await sessionProbe();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let recordedStream = false;
      const send = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };
      send("retry: 3000\n\n");

      let unsubscribe: () => void;
      if (inst.source === "oanda") {
        unsubscribe = metalsHub.subscribe(inst.id, (event: HubEvent) => {
          if (event.type === "tick") send(sseFrame("tick", event.snapshot ? { ...event.data, snapshot: true } : event.data));
          else if (event.type === "bar_closed") send(sseFrame("bar_closed", event.data));
          else if (event.type === "status") send(sseFrame("status", event.data));
          else send(sseFrame("reconnected", {}));
        });
      } else {
        unsubscribe = liveFeed.subscribe(inst.id, (event: LiveFeedEvent) => {
          if (event.type === "tick") {
            if (!recordedStream && event.data.availability === "live") {
              recordedStream = true;
              void recordMarketObservation(inst.id, { streamCoverage: "verified" });
            }
            send(sseFrame("tick", event.snapshot ? { ...event.data, snapshot: true } : event.data));
          } else if (event.type === "bar_closed") {
            send(sseFrame("bar_closed", event.data));
          } else {
            send(sseFrame("reconnected", {}));
          }
        });
      }

      const keepAlive = setInterval(() => send(": keep-alive\n\n"), 15000);
      const recheck = setInterval(() => {
        void stillSignedIn().then((ok) => {
          if (ok || closed) return;
          send(sseFrame("status", { state: "signed_out", message: "Signed out: sign in again to keep streaming." }));
          cleanup();
        });
      }, SESSION_RECHECK_MS);
      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(keepAlive);
        clearInterval(recheck);
        unsubscribe();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      request.signal.addEventListener("abort", () => cleanup());
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
