/**
 * GET /api/market/health: active crypto market provider, catalogue coverage totals, and LiveFeedManager metrics.
 */
import { NextResponse } from "next/server";
import { requireApiUser } from "@/server/auth/dal";
import { liveFeed } from "@/server/live/feedManager";
import { getPool } from "@/server/db/pool";
import { getCatalogueCoverage } from "@/server/market/catalogue";
import { getCryptoMarketProvider } from "@/server/market/provider";

export async function GET() {
  const user = await requireApiUser();
  if (user instanceof Response) return user;

  const provider = getCryptoMarketProvider();
  const coverage = await getCatalogueCoverage(getPool(), provider);
  return NextResponse.json(
    {
      provider,
      coverage,
      stream: liveFeed.metrics(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
