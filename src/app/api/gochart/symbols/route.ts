/**
 * GET /api/gochart/symbols/?q=&type=&limit=: searchable symbols from Delta Exchange crypto
 * catalogue and OANDA metals.
 */
import { NextResponse, type NextRequest } from "next/server";
import { INSTRUMENTS, SEARCH_KIND, type Instrument } from "@/lib/gochart/instruments";
import { requireApiUser } from "@/server/auth/dal";
import { queryMarketCatalogue } from "@/server/market/catalogue";

function score(inst: Instrument, q: string): number {
  if (!q) return 1;
  const fields = [inst.short, inst.symbol, inst.name.toUpperCase(), inst.id];
  if (fields.some((f) => f === q)) return 4;
  if (fields.some((f) => f.startsWith(q))) return 3;
  if (fields.some((f) => f.split(/[\s/:_-]+/).some((w) => w.startsWith(q)))) return 2;
  return fields.some((f) => f.includes(q)) ? 1 : 0;
}

export async function GET(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;

  const params = request.nextUrl.searchParams;
  const rawQ = (params.get("q") || "").trim();
  const q = rawQ.toUpperCase();
  const type = (params.get("type") || "").trim().toLowerCase();
  const limit = Math.min(Math.max(parseInt(params.get("limit") || "", 10) || 50, 1), 200);

  const results: Array<{
    canonical_id: string;
    symbol: string;
    name: string;
    venue: string;
    venue_name: string;
    asset_class: string;
    kind: string;
    tick_size: number | null;
  }> = [];
  const seen = new Set<string>();

  if (!type || type === "crypto") {
    try {
      const cat = await queryMarketCatalogue({
        provider: "delta",
        q: rawQ,
        page: 1,
        pageSize: Math.min(limit, 100),
        sort: "rank",
        dir: "asc",
      });
      for (const r of cat.rows) {
        if (seen.has(r.marketId)) continue;
        seen.add(r.marketId);
        results.push({
          canonical_id: r.marketId,
          symbol: r.sourceSymbol,
          name: `${r.name} (${r.quote})`,
          venue: r.venue,
          venue_name: r.venueName,
          asset_class: r.assetClass,
          kind: "Crypto",
          tick_size: r.tickSize,
        });
      }
    } catch (err) {
      console.warn("[gochart/symbols] catalogue query failed, falling back to static list:", (err as Error).message);
    }
  }

  const staticHits = INSTRUMENTS.map((inst, order) => ({ inst, order, s: score(inst, q) }))
    .filter((r) => r.s > 0 && (!type || SEARCH_KIND[r.inst.assetClass] === type))
    .sort((a, b) => b.s - a.s || a.order - b.order);

  for (const { inst } of staticHits) {
    if (seen.has(inst.id)) continue;
    seen.add(inst.id);
    results.push({
      canonical_id: inst.id,
      symbol: inst.symbol,
      name: inst.name,
      venue: inst.venue,
      venue_name: inst.venueName,
      asset_class: inst.assetClass,
      kind: inst.kind,
      tick_size: inst.tickSize,
    });
  }

  const kinds = Array.from(new Set(["crypto", ...INSTRUMENTS.map((i) => SEARCH_KIND[i.assetClass])]));
  return NextResponse.json({ results: results.slice(0, limit), kinds });
}
