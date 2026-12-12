import { NextResponse, type NextRequest } from "next/server";
import { isTimeframe } from "@/lib/gochart/instruments";
import { requireApiUser } from "@/server/auth/dal";
import { correlationPayload } from "@/server/market/correlation";
import { resolveChartInstrument } from "@/server/market/resolve";
import { errorResponse } from "@/server/market/routeErrors";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/gochart/correlation/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { instrument: inst } = await resolveChartInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  const tf = (request.nextUrl.searchParams.get("tf") || "15m").toLowerCase();
  if (!isTimeframe(tf)) return NextResponse.json({ error: `Unsupported timeframe ${tf}.` }, { status: 400 });
  try {
    return NextResponse.json(await correlationPayload(inst, tf), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Correlation");
  }
}
