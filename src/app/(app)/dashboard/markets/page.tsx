/** /dashboard/markets: every coin the dashboard covers, live from Binance. */
import type { Metadata } from "next";
import { WidgetError } from "@/components/dashboard/WidgetStates";
import MarketsTable from "@/components/markets/MarketsTable";
import PageHeader from "@/components/shell/PageHeader";
import Card from "@/components/ui/Card";
import Notice from "@/components/ui/Notice";
import { COINS } from "@/lib/crypto/coins";
import { requireUser } from "@/server/auth/dal";
import { loadCoinRows, type CoinRows } from "@/server/market/rows";

export const metadata: Metadata = {
  title: "Markets",
  robots: { index: false, follow: false },
};

async function load(userId: number): Promise<CoinRows | null> {
  try {
    return await loadCoinRows(userId);
  } catch (err) {
    console.error("[markets]", err);
    return null;
  }
}

export default async function MarketsPage() {
  const user = await requireUser();
  const data = await load(user.id);
  return (
    <>
      <PageHeader title="Markets" lead={`The ${COINS.length} coins the dashboard covers, from Binance spot (USDT pairs). Star a coin to watch it.`} />
      {!data ? (
        <WidgetError title="Markets" />
      ) : (
        <>
          {!data.pricesLoaded ? <Notice tone="warn">Live prices are unavailable right now. Try again in a minute.</Notice> : null}
          <Card title="All coins" subtitle="Prices refresh every minute" flush>
            <MarketsTable rows={data.all} />
          </Card>
        </>
      )}
    </>
  );
}
