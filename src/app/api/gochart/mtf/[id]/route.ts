/**
 * GET /api/gochart/mtf/<canonical id>
 * The trend strip: the trend on 5m, 15m, 1h, 4h and 1d from each one's closed bars
 * (src/server/market/context.ts mtfPayload).
 */
import { NextResponse, type NextRequest } from "next/server";
import { findInstrument } from "@/lib/gochart/instruments";
import { mtfPayload } from "@/server/market/context";
import { errorResponse } from "@/server/market/routeErrors";
import { requireApiUser } from "@/server/auth/dal";

export async function GET(_request: NextRequest, ctx: RouteContext<"/api/gochart/mtf/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const inst = findInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  try {
    return NextResponse.json(await mtfPayload(inst), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Trend strip");
  }
}
