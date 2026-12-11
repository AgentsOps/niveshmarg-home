/**
 * GET /api/dashboard/price?symbol=BTCUSDT&at=<epoch ms>: a coin's price for the transaction
 * dialog: the live price, or for a past time that minute's close (one Binance 1m kline).
 */
import { NextResponse, type NextRequest } from "next/server";
import { coinByPair } from "@/lib/crypto/coins";
import { requireApiUser } from "@/server/auth/dal";
import { binanceGet, fetchBinanceKlines } from "@/server/market/binance";
import { errorResponse } from "@/server/market/routeErrors";

export async function GET(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const coin = coinByPair(request.nextUrl.searchParams.get("symbol") ?? "");
  if (!coin) return NextResponse.json({ error: "Unknown coin." }, { status: 400 });
  const now = Date.now();
  const atRaw = request.nextUrl.searchParams.get("at");
  const at = atRaw ? Number(atRaw) : now;
  if (!Number.isFinite(at) || at > now + 5 * 60_000) return NextResponse.json({ error: "Bad time." }, { status: 400 });
  try {
    if (now - at < 2 * 60_000) {
      const t = (await binanceGet(`/api/v3/ticker/price?symbol=${coin.pair}`)) as { price?: string };
      const price = Number(t?.price);
      if (!(price > 0)) throw new Error("no price");
      return NextResponse.json({ price, at: now, live: true }, { headers: { "Cache-Control": "no-store" } });
    }
    // the 1m kline that contains `at`: the newest one opening before the next minute
    const minute = Math.floor(at / 60_000) * 60;
    const [k] = await fetchBinanceKlines(coin.pair, "1m", 1, minute + 60);
    if (!k || k.time < minute - 3600) return NextResponse.json({ error: "No price for that time." }, { status: 404 });
    return NextResponse.json({ price: k.close, at: k.time * 1000, live: false }, { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch (err) {
    return errorResponse(err, "Price");
  }
}
