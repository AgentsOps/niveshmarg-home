/**
 * GET /api/gochart/history/<canonical id>/?tf=1m&limit=1000&to=<epoch s, exclusive>
 * The chart's candles from the instrument's source (Delta Exchange or OANDA), newest last,
 * times in UTC epoch seconds: { candles, source }.
 */
import { NextResponse, type NextRequest } from "next/server";
import { isTimeframe } from "@/lib/gochart/instruments";
import { requireApiUser } from "@/server/auth/dal";
import { SourceUnavailable } from "@/server/market/candles";
import { recordMarketObservation } from "@/server/market/catalogue";
import { DEFAULT_HISTORY_BARS, getHistory } from "@/server/market/history";
import { resolveChartInstrument } from "@/server/market/resolve";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/gochart/history/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { instrument: inst, resolved } = await resolveChartInstrument(id);
  if (!inst) {
    if (resolved) {
      return NextResponse.json(
        {
          error: `${resolved.identity.name} (${resolved.identity.quote}) is unavailable on the selected provider.`,
          lastSnapshot: resolved.lastSnapshot,
          alternatives: resolved.alternatives,
        },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  }
  const q = request.nextUrl.searchParams;
  const tf = (q.get("tf") || "1d").toLowerCase();
  if (!isTimeframe(tf)) return NextResponse.json({ error: `Unsupported timeframe ${tf}.` }, { status: 400 });
  const limit = parseInt(q.get("limit") || "", 10) || DEFAULT_HISTORY_BARS;
  const toRaw = q.get("to");
  const to = toRaw ? parseInt(toRaw, 10) : null;
  if (toRaw && (!Number.isFinite(to) || (to as number) <= 0)) return NextResponse.json({ error: "Bad 'to'." }, { status: 400 });
  try {
    const candles = await getHistory(inst, tf, limit, to);
    if (candles.length > 0 && inst.source === "delta") {
      void recordMarketObservation(inst.id, { historyAvailable: true });
    }
    return NextResponse.json({ candles, source: inst.source }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const status = err instanceof SourceUnavailable ? err.status : 500;
    const message = err instanceof Error ? err.message : String(err);
    if (!(err instanceof SourceUnavailable)) console.error("History failed:", err);
    return NextResponse.json({ error: message }, { status });
  }
}
