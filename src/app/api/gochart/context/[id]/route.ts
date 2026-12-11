/**
 * GET /api/gochart/context/<canonical id>
 * Market info's market context (features/marketInfo.ts): today's range against the ATR for every instrument, futures
 * funding, open interest and long/short ratio for crypto, market hours for metals
 * (src/server/market/context.ts contextPayload).
 */
import { NextResponse, type NextRequest } from "next/server";
import { findInstrument } from "@/lib/gochart/instruments";
import { contextPayload } from "@/server/market/context";
import { errorResponse } from "@/server/market/routeErrors";
import { requireApiUser } from "@/server/auth/dal";

export async function GET(_request: NextRequest, ctx: RouteContext<"/api/gochart/context/[id]">) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const inst = findInstrument(id);
  if (!inst) return NextResponse.json({ error: `No instrument ${id}.` }, { status: 404 });
  try {
    return NextResponse.json(await contextPayload(inst), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Market context");
  }
}
