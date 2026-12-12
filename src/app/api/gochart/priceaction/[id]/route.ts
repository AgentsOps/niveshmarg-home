/**
 * GET /api/gochart/priceaction/<canonical id>?tf=15m
 * Price action setups and gaps for the chart (src/lib/quant/priceAction.ts, Phase C3): what the
 * Price action & gaps drawer draws, the counts in its window, the latest trades as signals and
 * each setup's backtested win rate.
 */
import { NextResponse, type NextRequest } from "next/server";
import { isTimeframe } from "@/lib/gochart/instruments";
import { resolveChartInstrument } from "@/server/market/resolve";
import { errorResponse } from "@/server/market/routeErrors";
import { recordPayloadSignals } from "@/server/signals/store";
import { priceActionPayload } from "@/server/market/studies";
import { requireApiUser } from "@/server/auth/dal";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/gochart/priceaction/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { instrument: inst } = await resolveChartInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  const tf = (request.nextUrl.searchParams.get("tf") || "15m").toLowerCase();
  if (!isTimeframe(tf)) return NextResponse.json({ error: `Unsupported timeframe ${tf}.` }, { status: 400 });
  try {
    const payload = await priceActionPayload(inst, tf);
    recordPayloadSignals(payload, inst.id, tf); // in the background; no-op without a database
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Price action");
  }
}
