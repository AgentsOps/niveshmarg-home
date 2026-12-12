/**
 * GET /api/market/catalogue: searchable, paginated crypto catalogue with coverage metrics.
 * POST /api/market/catalogue: admin-only manual catalogue refresh.
 */
import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/server/auth/dal";
import { queryMarketCatalogue, refreshCryptoCatalogue } from "@/server/market/catalogue";
import { errorResponse } from "@/server/market/routeErrors";

export async function GET(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;

  const p = request.nextUrl.searchParams;
  const q = p.get("q") || "";
  const page = parseInt(p.get("page") || "1", 10) || 1;
  const pageSize = parseInt(p.get("pageSize") || "25", 10) || 25;
  const filter = p.get("filter") || "all";
  const sort = p.get("sort") || "rank";
  const dirRaw = p.get("dir");
  const dir = dirRaw === "asc" || dirRaw === "desc" ? dirRaw : undefined;
  const quote = p.get("quote") || undefined;

  try {
    const result = await queryMarketCatalogue({
      userId: user.id,
      provider: "delta",
      q,
      page,
      pageSize,
      filter,
      sort,
      dir,
      quote,
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Catalogue");
  }
}

export async function POST(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  if (user.role !== "admin") return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  const p = request.nextUrl.searchParams;
  const quote = p.get("quote") || "USD";
  const region = p.get("region") || "US";
  try {
    const coverage = await refreshCryptoCatalogue({ quote, region });
    return NextResponse.json({ coverage }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err, "Catalogue refresh");
  }
}
