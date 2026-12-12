/**
 * GET /api/dashboard/price?symbol=BTCUSD&at=<epoch ms>: a coin's price for the transaction dialog,
 * backed by Delta Exchange (live ticker or closest 1m candle close).
 */
import { NextResponse, type NextRequest } from "next/server";
import { coinByPair, toDeltaSymbol } from "@/lib/crypto/coins";
import { requireApiUser } from "@/server/auth/dal";
import { fetchDeltaCandles, fetchDeltaQuotes } from "@/server/market/delta";
import { errorResponse } from "@/server/market/routeErrors";

export async function GET(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const rawSymbol = request.nextUrl.searchParams.get("symbol") ?? "";
  const coin = coinByPair(rawSymbol);
  const deltaSymbol =
    coin?.pair ?? (/^[A-Z0-9:_-]{2,24}$/i.test(rawSymbol.trim()) ? toDeltaSymbol(rawSymbol) : null);
  if (!deltaSymbol) return NextResponse.json({ error: "Unknown coin." }, { status: 400 });

  const now = Date.now();
  const atRaw = request.nextUrl.searchParams.get("at");
  const at = atRaw ? Number(atRaw) : now;
  if (!Number.isFinite(at) || at > now + 5 * 60_000) return NextResponse.json({ error: "Bad time." }, { status: 400 });
  try {
    if (now - at < 2 * 60_000) {
      const [q] = await fetchDeltaQuotes([deltaSymbol]);
      if (!q || !(q.price > 0)) throw new Error("no price");
      return NextResponse.json({ price: q.price, at: q.upstreamTs ?? now, live: true }, { headers: { "Cache-Control": "no-store" } });
    }
    const minute = Math.floor(at / 60_000) * 60;
    const candles = await fetchDeltaCandles(deltaSymbol, "1m", 10, minute + 60);
    const k = candles[candles.length - 1];
    if (!k || k.time < minute - 3600) return NextResponse.json({ error: "No price for that time." }, { status: 404 });
    return NextResponse.json({ price: k.close, at: k.time * 1000, live: false }, { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch (err) {
    return errorResponse(err, "Price");
  }
}
