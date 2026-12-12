/**
 * POST /api/gochart/repair/<canonical id>/?tf=1m: "Fix candles". Drops cached pages and reloads from source.
 */
import { NextResponse, type NextRequest } from "next/server";
import { isTimeframe } from "@/lib/gochart/instruments";
import { requireApiUser } from "@/server/auth/dal";
import { SourceUnavailable } from "@/server/market/candles";
import { forgetContext } from "@/server/market/context";
import { DEFAULT_HISTORY_BARS, forgetHistory, getHistory } from "@/server/market/history";
import { resolveChartInstrument } from "@/server/market/resolve";
import { forgetStudies } from "@/server/market/studies";

export async function POST(request: NextRequest, ctx: RouteContext<"/api/gochart/repair/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { instrument: inst } = await resolveChartInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  const tf = (request.nextUrl.searchParams.get("tf") || "1d").toLowerCase();
  if (!isTimeframe(tf)) return NextResponse.json({ error: `Unsupported timeframe ${tf}.` }, { status: 400 });
  forgetHistory(inst, tf);
  forgetStudies(inst);
  forgetContext(inst);
  try {
    const candles = await getHistory(inst, tf, DEFAULT_HISTORY_BARS, null);
    const source = inst.source === "oanda" ? "OANDA" : "Crypto";
    return NextResponse.json({ count: candles.length, message: `Reloaded ${candles.length} ${tf} candles for ${inst.symbol} from ${source}.` });
  } catch (err) {
    const status = err instanceof SourceUnavailable ? err.status : 500;
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status });
  }
}
