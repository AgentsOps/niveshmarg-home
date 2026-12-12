/**
 * GET /api/gochart/levels/<canonical id>
 * Prior month, week, day and session highs and lows (edge's /api/chart/levels/), the same on
 * every interval, in UTC.
 */
import { NextResponse, type NextRequest } from "next/server";
import { resolveChartInstrument } from "@/server/market/resolve";
import { errorResponse } from "@/server/market/routeErrors";
import { levelsPayload } from "@/server/market/studies";
import { requireApiUser } from "@/server/auth/dal";

export async function GET(_request: NextRequest, ctx: RouteContext<"/api/gochart/levels/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { instrument: inst } = await resolveChartInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  try {
    return NextResponse.json(await levelsPayload(inst), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Key levels");
  }
}
