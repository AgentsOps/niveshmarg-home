/**
 * GET /api/gochart/correlation/<canonical id>?tf=15m
 * The chart's instrument against the other four (src/server/market/correlation.ts): 30- and
 * 90-day correlation of daily returns, the rolling 30-day line, and the last 500 returns at the
 * chart's interval.
 */
import { NextResponse, type NextRequest } from "next/server";
import { findInstrument, isTimeframe } from "@/lib/gochart/instruments";
import { correlationPayload } from "@/server/market/correlation";
import { errorResponse } from "@/server/market/routeErrors";
import { requireApiUser } from "@/server/auth/dal";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/gochart/correlation/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const inst = findInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  const tf = (request.nextUrl.searchParams.get("tf") || "15m").toLowerCase();
  if (!isTimeframe(tf)) return NextResponse.json({ error: `Unsupported timeframe ${tf}.` }, { status: 400 });
  try {
    return NextResponse.json(await correlationPayload(inst, tf), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Correlation");
  }
}
