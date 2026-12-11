/**
 * GET /api/gochart/live/<canonical id>/: the metals live feed as Server-Sent Events.
 * Events: `tick` ({ price, volume, timestamp, bar }, plus `snapshot: true` for the last cached
 * price on connect), `bar_closed` (a finished 1m bar), `status` ({ state, message }) and
 * `reconnected` (the OANDA stream came back after a drop). A comment line every 15 s keeps
 * proxies from closing the connection. Crypto doesn't come through here: the page streams it
 * straight from Binance. Needs sign-in; the session is checked again every 2 minutes, and the
 * stream ends with a `status` { state: "signed_out" } once it is no longer valid.
 */
import { type NextRequest } from "next/server";
import { findInstrument } from "@/lib/gochart/instruments";
import { metalsHub, type HubEvent } from "@/server/market/metalsHub";
import { sseFrame } from "@/server/market/sse";
import { requireApiUser, sessionProbe } from "@/server/auth/dal";

const encoder = new TextEncoder();
const SESSION_RECHECK_MS = 120_000;

export async function GET(request: NextRequest, ctx: RouteContext<"/api/gochart/live/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const inst = findInstrument(id);
  if (!inst) return new Response(`No instrument ${id}.`, { status: 404 });
  if (inst.source !== "oanda") return new Response(`${inst.symbol} streams from Binance in the browser, not from this server.`, { status: 400 });

  const stillSignedIn = await sessionProbe();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };
      send("retry: 3000\n\n");
      const unsubscribe = metalsHub.subscribe(inst.id, (event: HubEvent) => {
        if (event.type === "tick") send(sseFrame("tick", event.snapshot ? { ...event.data, snapshot: true } : event.data));
        else if (event.type === "bar_closed") send(sseFrame("bar_closed", event.data));
        else if (event.type === "status") send(sseFrame("status", event.data));
        else send(sseFrame("reconnected", {}));
      });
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
