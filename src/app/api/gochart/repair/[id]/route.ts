/**
 * POST /api/gochart/repair/<canonical id>/?tf=1m: "Fix candles". Drops the cached pages of the
 * instrument at that timeframe and reads the newest page from the source again, so the chart's
 * reload gets fresh candles, and drops its cached studies: { count, message }.
 */
import { NextResponse, type NextRequest } from "next/server";
import { findInstrument, isTimeframe } from "@/lib/gochart/instruments";
import { SourceUnavailable } from "@/server/market/candles";
import { DEFAULT_HISTORY_BARS, forgetHistory, getHistory } from "@/server/market/history";
import { forgetContext } from "@/server/market/context";
import { forgetStudies } from "@/server/market/studies";
import { requireApiUser } from "@/server/auth/dal";

export async function POST(request: NextRequest, ctx: RouteContext<"/api/gochart/repair/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const inst = findInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  const tf = (request.nextUrl.searchParams.get("tf") || "1d").toLowerCase();
  if (!isTimeframe(tf)) return NextResponse.json({ error: `Unsupported timeframe ${tf}.` }, { status: 400 });
  forgetHistory(inst, tf);
  forgetStudies(inst);
  forgetContext(inst);
  try {
    const candles = await getHistory(inst, tf, DEFAULT_HISTORY_BARS, null);
    const source = inst.source === "binance" ? "Binance" : "OANDA";
    return NextResponse.json({ count: candles.length, message: `Reloaded ${candles.length} ${tf} candles for ${inst.symbol} from ${source}.` });
  } catch (err) {
    const status = err instanceof SourceUnavailable ? err.status : 500;
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status });
  }
}
