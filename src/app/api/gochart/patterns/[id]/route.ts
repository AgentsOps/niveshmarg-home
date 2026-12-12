/**
 * GET /api/gochart/patterns/<canonical id>?tf=1d&patterns=double,triangle
 * Completed chart patterns on the chart's bars (edge's /api/chart/patterns/): pivots, breakout
 * lines and levels, the breakout / retest signals of the last 120 bars and the patterns the signal
 * rules skipped, with each pattern's backtested win rate.
 */
import { NextResponse, type NextRequest } from "next/server";
import { isTimeframe } from "@/lib/gochart/instruments";
import { PATTERN_KEYS } from "@/lib/quant/chartPatterns";
import { MORE_PATTERN_KEYS } from "@/lib/quant/morePatterns";
import { resolveChartInstrument } from "@/server/market/resolve";
import { errorResponse } from "@/server/market/routeErrors";
import { recordPayloadSignals } from "@/server/signals/store";
import { patternsPayload } from "@/server/market/studies";
import { requireApiUser } from "@/server/auth/dal";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/gochart/patterns/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { instrument: inst } = await resolveChartInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  const q = request.nextUrl.searchParams;
  const tf = (q.get("tf") || "1d").toLowerCase();
  if (!isTimeframe(tf)) return NextResponse.json({ error: `Unsupported timeframe ${tf}.` }, { status: 400 });
  const kinds = (q.get("patterns") || "").split(",").map((k) => k.trim()).filter(Boolean);
  const known = [...PATTERN_KEYS, ...MORE_PATTERN_KEYS];
  const unknown = kinds.filter((k) => !known.includes(k));
  if (unknown.length) {
    return NextResponse.json({ error: `Unknown pattern(s): ${unknown.join(", ")}. Choose from ${known.join(", ")}.` }, { status: 400 });
  }
  try {
    const payload = await patternsPayload(inst, tf, kinds.length ? kinds : null);
    recordPayloadSignals(payload, inst.id, tf); // in the background; no-op without a database
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Chart patterns");
  }
}
