/**
 * GET /api/gochart/history/<canonical id>/?tf=1m&limit=1000&to=<epoch s, exclusive>
 * The chart's candles from the instrument's source (Binance or OANDA), newest last, times in
 * epoch seconds: { candles, source }. Failures answer { error } with the reason.
 */
import { NextResponse, type NextRequest } from "next/server";
import { findInstrument, isTimeframe } from "@/lib/gochart/instruments";
import { SourceUnavailable } from "@/server/market/candles";
import { DEFAULT_HISTORY_BARS, getHistory } from "@/server/market/history";
import { requireApiUser } from "@/server/auth/dal";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/gochart/history/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const inst = findInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  const q = request.nextUrl.searchParams;
  const tf = (q.get("tf") || "1d").toLowerCase();
  if (!isTimeframe(tf)) return NextResponse.json({ error: `Unsupported timeframe ${tf}.` }, { status: 400 });
  const limit = parseInt(q.get("limit") || "", 10) || DEFAULT_HISTORY_BARS;
  const toRaw = q.get("to");
  const to = toRaw ? parseInt(toRaw, 10) : null;
  if (toRaw && (!Number.isFinite(to) || (to as number) <= 0)) return NextResponse.json({ error: "Bad 'to'." }, { status: 400 });
  try {
    const candles = await getHistory(inst, tf, limit, to);
    return NextResponse.json({ candles, source: inst.source }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const status = err instanceof SourceUnavailable ? err.status : 500;
    const message = err instanceof Error ? err.message : String(err);
    if (!(err instanceof SourceUnavailable)) console.error("History failed:", err);
    return NextResponse.json({ error: message }, { status });
  }
}
