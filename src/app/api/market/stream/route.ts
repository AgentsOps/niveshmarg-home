/**
 * GET /api/market/stream?ids=CRYPTO:BTCUSD,CRYPTO:ETHUSD
 * Authenticated batched SSE quote stream backed by Delta Exchange LiveFeedManager.
 */
import type { NextRequest } from "next/server";
import type { StreamQuoteEvent } from "@/lib/market/types";
import { requireApiUser, sessionProbe } from "@/server/auth/dal";
import { liveFeed } from "@/server/live/feedManager";
import { resolveMarket } from "@/server/market/catalogue";
import { sseFrame } from "@/server/market/sse";

const MAX_STREAM_IDS = 100;
const FLUSH_MS = 500;
const SESSION_RECHECK_MS = 120_000;
const encoder = new TextEncoder();

export async function GET(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;

  const raw = request.nextUrl.searchParams.get("ids") || "";
  const ids = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, MAX_STREAM_IDS);
  if (!ids.length) return new Response("Missing ids parameter.", { status: 400 });

  const resolved = (await Promise.all(ids.map((id) => resolveMarket(id)))).filter(
    (r): r is NonNullable<typeof r> => Boolean(r && r.activeProvider === "delta" && r.sourceSymbol),
  );
  if (!resolved.length) return new Response("No streamable markets resolved.", { status: 404 });

  const stillSignedIn = await sessionProbe();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const pending = new Map<string, StreamQuoteEvent>();
      const unsubs: Array<() => void> = [];

      const enqueueText = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };

      enqueueText("retry: 3000\n\n");

      for (const r of resolved) {
        const src = r.sourceSymbol!;
        const marketId = r.identity.marketId;
        const quote = r.identity.quote;
        const warm = liveFeed.getLatestTick(marketId);
        if (warm) {
          enqueueText(
            sseFrame("quotes", [
              {
                marketId,
                provider: "delta",
                sourceSymbol: src,
                quote,
                price: warm.price,
                changePct: warm.changePct,
                high24h: warm.high24h,
                low24h: warm.low24h,
                volume24h: warm.volume24h,
                upstreamTs: warm.upstreamTs ?? warm.receiptTs,
                receiptTs: warm.receiptTs,
                availability: warm.availability,
                stale: warm.stale,
                snapshot: true,
              } satisfies StreamQuoteEvent,
            ]),
          );
        }
        const off = liveFeed.subscribe(marketId, (ev) => {
          if (closed) return;
          if (ev.type === "tick") {
            const payload: StreamQuoteEvent = {
              marketId,
              provider: "delta",
              sourceSymbol: src,
              quote,
              price: ev.data.price,
              changePct: ev.data.changePct,
              high24h: ev.data.high24h,
              low24h: ev.data.low24h,
              volume24h: ev.data.volume24h,
              upstreamTs: ev.data.upstreamTs ?? ev.data.receiptTs,
              receiptTs: ev.data.receiptTs,
              availability: ev.data.availability,
              stale: ev.data.stale,
              snapshot: ev.snapshot,
            };
            if (ev.snapshot) {
              enqueueText(sseFrame("quotes", [payload]));
            } else {
              pending.set(marketId, payload);
            }
          }
        });
        unsubs.push(off);
      }

      const flushTimer = setInterval(() => {
        if (closed || !pending.size) return;
        const batch = Array.from(pending.values());
        pending.clear();
        enqueueText(sseFrame("quotes", batch));
      }, FLUSH_MS);

      const keepAlive = setInterval(() => enqueueText(": keep-alive\n\n"), 15_000);
      const recheck = setInterval(() => {
        void stillSignedIn().then((ok) => {
          if (ok || closed) return;
          enqueueText(sseFrame("status", { state: "signed_out", message: "Signed out: sign in again to keep streaming." }));
          cleanup();
        });
      }, SESSION_RECHECK_MS);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(flushTimer);
        clearInterval(keepAlive);
        clearInterval(recheck);
        unsubs.forEach((off) => off());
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
