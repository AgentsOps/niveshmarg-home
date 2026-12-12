/** /dashboard/watchlist: the coins the user follows; add and remove them. */
import type { Metadata } from "next";
import WatchlistCard from "@/components/dashboard/WatchlistCard";
import { WidgetError } from "@/components/dashboard/WidgetStates";
import PageHeader from "@/components/shell/PageHeader";
import { ButtonLink } from "@/components/ui/Button";
import Notice from "@/components/ui/Notice";
import { requireUser } from "@/server/auth/dal";
import { loadCoinRows, type CoinRows } from "@/server/market/rows";

export const metadata: Metadata = {
  title: "Watchlist",
  robots: { index: false, follow: false },
};

async function load(userId: number): Promise<CoinRows | null> {
  try {
    return await loadCoinRows(userId);
  } catch (err) {
    console.error("[watchlist]", err);
    return null;
  }
}

export default async function WatchlistPage() {
  const user = await requireUser();
  const data = await load(user.id);
  return (
    <>
      <PageHeader
        title="Watchlist"
        lead="The coins you follow, with their price, 24-hour move and week. Coins you hold are marked."
        actions={
          <ButtonLink href="/dashboard/markets" variant="secondary" icon="markets">
            All markets
          </ButtonLink>
        }
      />
      {!data ? (
        <WidgetError title="Watchlist" />
      ) : (
        <>
          {!data.pricesLoaded ? <Notice tone="warn">Live prices are unavailable right now. Try again in a minute.</Notice> : null}
          <WatchlistCard rows={data.watched} />
        </>
      )}
    </>
  );
}
