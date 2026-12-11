/**
 * GET /api/gochart/symbols/?q=&type=&limit=: the instruments the chart offers, best match first,
 * in the shape the symbol search reads ({ results, kinds }). With no q: all of the tab's.
 */
import { NextResponse, type NextRequest } from "next/server";
import { INSTRUMENTS, SEARCH_KIND, type Instrument } from "@/lib/gochart/instruments";
import { requireApiUser } from "@/server/auth/dal";

function score(inst: Instrument, q: string): number {
  if (!q) return 1;
  const fields = [inst.short, inst.symbol, inst.name.toUpperCase(), inst.id];
  if (fields.some((f) => f === q)) return 4;
  if (fields.some((f) => f.startsWith(q))) return 3;
  if (fields.some((f) => f.split(/[\s/:]+/).some((w) => w.startsWith(q)))) return 2;
  return fields.some((f) => f.includes(q)) ? 1 : 0;
}

export async function GET(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const params = request.nextUrl.searchParams;
  const q = (params.get("q") || "").trim().toUpperCase();
  const type = (params.get("type") || "").trim().toLowerCase();
  const limit = Math.min(Math.max(parseInt(params.get("limit") || "", 10) || 50, 1), 200);
  const results = INSTRUMENTS.map((inst, order) => ({ inst, order, s: score(inst, q) }))
    .filter((r) => r.s > 0 && (!type || SEARCH_KIND[r.inst.assetClass] === type))
    .sort((a, b) => b.s - a.s || a.order - b.order)
    .slice(0, limit)
    .map(({ inst }) => ({
      canonical_id: inst.id,
      symbol: inst.symbol,
      name: inst.name,
      venue: inst.venue,
      venue_name: inst.venueName,
      asset_class: inst.assetClass,
      kind: inst.kind,
      tick_size: inst.tickSize,
    }));
  const kinds = Array.from(new Set(INSTRUMENTS.map((i) => SEARCH_KIND[i.assetClass])));
  return NextResponse.json({ results, kinds });
}
