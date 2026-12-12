/** GET /api/dashboard/performance?range=1W: the signed-in user's portfolio curve for a range. */
import type { NextRequest } from "next/server";
import { isRangeKey } from "@/lib/portfolio/curve";
import { authDb, requireApiUser } from "@/server/auth/dal";
import { getMarketTickers } from "@/server/market/tickers";
import { loadPerformance } from "@/server/portfolio/performance";
import { listTrades } from "@/server/portfolio/store";

export async function GET(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const range = request.nextUrl.searchParams.get("range");
  if (!isRangeKey(range)) return Response.json({ error: "Unknown range." }, { status: 400 });
  const db = await authDb();
  if (!db) return Response.json({ error: "This server has no database configured." }, { status: 503 });
  const [trades, tickers] = await Promise.all([listTrades(db, user.id), getMarketTickers()]);
  const quotes = Object.fromEntries(tickers.map((t) => [t.pair, { price: t.price, changePct: t.changePct }]));
  return Response.json(await loadPerformance(trades, range, quotes), { headers: { "Cache-Control": "no-store" } });
}
