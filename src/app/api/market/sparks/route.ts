/**
 * GET /api/market/sparks?ids=CRYPTO:BTCUSD,CRYPTO:ETHUSD
 * Lazy-load 7-day sparklines for the currently visible Markets rows (max 30 per request).
 * Cached 10 minutes per (provider, sourceSymbol).
 */
import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser } from "@/server/auth/dal";
import { resolveMarket } from "@/server/market/catalogue";
import { fetchDeltaCandles } from "@/server/market/delta";

const MAX_SPARK_IDS = 30;
const TTL_MS = 10 * 60_000;
const g = globalThis as unknown as { __nmSparks?: Map<string, { at: number; values: Promise<number[]> }> };
const cache = g.__nmSparks || (g.__nmSparks = new Map());

function loadSpark(provider: string, sourceSymbol: string, now = Date.now()): Promise<number[]> {
  const key = `${provider}|${sourceSymbol}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.values;
  const values = (
    provider === "delta"
      ? fetchDeltaCandles(sourceSymbol, "4h", 42).then((rows) => rows.map((r) => r.close))
      : Promise.resolve([])
  ).catch(() => {
    if (cache.get(key)?.values === values) cache.delete(key);
    return [] as number[];
  });
  if (cache.size > 500) cache.clear();
  cache.set(key, { at: now, values });
  return values;
}

export async function GET(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;

  const raw = request.nextUrl.searchParams.get("ids") || "";
  const ids = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, MAX_SPARK_IDS);
  if (!ids.length) return NextResponse.json({ sparks: {} });

  const resolved = await Promise.all(ids.map((id) => resolveMarket(id)));
  const entries = await Promise.all(
    ids.map(async (id, i) => {
      const r = resolved[i];
      if (!r?.activeProvider || !r.sourceSymbol) return [id, [] as number[]] as const;
      return [id, await loadSpark(r.activeProvider, r.sourceSymbol)] as const;
    }),
  );

  return NextResponse.json(
    { sparks: Object.fromEntries(entries) },
    { headers: { "Cache-Control": "private, max-age=60" } },
  );
}
