/** GET /api/dashboard/transactions?coin=&side=&from=&to=: the user's transactions as a CSV file. */
import type { NextRequest } from "next/server";
import { tradesCsv } from "@/lib/portfolio/csv";
import { parseFilter } from "@/lib/portfolio/filters";
import { authDb, requireApiUser } from "@/server/auth/dal";
import { listTrades } from "@/server/portfolio/store";

export async function GET(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const db = await authDb();
  if (!db) return Response.json({ error: "This server has no database configured." }, { status: 503 });
  const { symbol, side, from, to } = parseFilter(request.nextUrl.searchParams);
  const trades = await listTrades(db, user.id, { symbol, side, from, to });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(tradesCsv(trades), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="transactions-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
