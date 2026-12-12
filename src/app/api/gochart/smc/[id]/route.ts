/**
 * GET /api/gochart/smc/<canonical id>?tf=15m
 * Smart Money Concepts for the chart (edge's /api/chart/smc/): order blocks, fair value gaps,
 * structure breaks, liquidity sweeps, the dealing range, the current setup and the recent SMC
 * signals, each with its setup type's backtested win rate.
 */
import { NextResponse, type NextRequest } from "next/server";
import { isTimeframe } from "@/lib/gochart/instruments";
import { resolveChartInstrument } from "@/server/market/resolve";
import { errorResponse } from "@/server/market/routeErrors";
import { recordPayloadSignals } from "@/server/signals/store";
import { smcPayload } from "@/server/market/studies";
import { requireApiUser } from "@/server/auth/dal";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/gochart/smc/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { instrument: inst } = await resolveChartInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  const tf = (request.nextUrl.searchParams.get("tf") || "15m").toLowerCase();
  if (!isTimeframe(tf)) return NextResponse.json({ error: `Unsupported timeframe ${tf}.` }, { status: 400 });
  try {
    const payload = await smcPayload(inst, tf);
    recordPayloadSignals(payload, inst.id, tf); // in the background; no-op without a database
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "SMC");
  }
}
