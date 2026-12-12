/**
 * GET /api/gochart/cycles/<canonical id>?tf=15m
 * Market cycles for the chart: Wyckoff structures and events (Phase C4) and Elliott wave counts
 * (Phase C5), from src/lib/quant/cycles.ts. Context only: what the Market cycles drawer draws and
 * the counts in its window, no signals.
 */
import { NextResponse, type NextRequest } from "next/server";
import { isTimeframe } from "@/lib/gochart/instruments";
import { resolveChartInstrument } from "@/server/market/resolve";
import { errorResponse } from "@/server/market/routeErrors";
import { cyclesPayload } from "@/server/market/studies";
import { requireApiUser } from "@/server/auth/dal";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/gochart/cycles/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { instrument: inst } = await resolveChartInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  const tf = (request.nextUrl.searchParams.get("tf") || "15m").toLowerCase();
  if (!isTimeframe(tf)) return NextResponse.json({ error: `Unsupported timeframe ${tf}.` }, { status: 400 });
  try {
    return NextResponse.json(await cyclesPayload(inst, tf), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Market cycles");
  }
}
