import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/server/auth/dal";
import { contextPayload } from "@/server/market/context";
import { resolveChartInstrument } from "@/server/market/resolve";
import { errorResponse } from "@/server/market/routeErrors";

export async function GET(_request: NextRequest, ctx: RouteContext<"/api/gochart/context/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const { instrument: inst } = await resolveChartInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  try {
    return NextResponse.json(await contextPayload(inst), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Market context");
  }
}
