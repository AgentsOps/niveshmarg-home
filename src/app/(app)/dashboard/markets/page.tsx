/** /dashboard/markets: searchable, paginated crypto markets backed by Delta Exchange. */
import type { Metadata } from "next";
import { WidgetError } from "@/components/dashboard/WidgetStates";
import MarketsTable from "@/components/markets/MarketsTable";
import PageHeader from "@/components/shell/PageHeader";
import Card from "@/components/ui/Card";
import Notice from "@/components/ui/Notice";
import type { MarketCataloguePage } from "@/lib/market/types";
import { requireUser } from "@/server/auth/dal";
import { queryMarketCatalogue } from "@/server/market/catalogue";

export const metadata: Metadata = {
  title: "Markets",
  robots: { index: false, follow: false },
};

async function load(userId: number): Promise<MarketCataloguePage | null> {
  try {
    return await queryMarketCatalogue({ userId, page: 1, pageSize: 25 });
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
      <PageHeader title="Markets" lead="All USD-quoted crypto pairs. Star any pair to watch it." />
      {!data ? (
        <WidgetError title="Markets" />
      ) : (
        <>
          {!data.pricesLoaded ? <Notice tone="warn">Live snapshots are unavailable right now. Try again in a minute.</Notice> : null}
          <Card title="All markets" subtitle="Visible rows stream live updates; sparklines load per page" flush>
            <MarketsTable initial={data} />
          </Card>
        </>
      )}
    </>
  );
}
