/** /dashboard/portfolio: the user's positions, worked out from their transactions at live prices. */
import type { Metadata } from "next";
import { AddTransactionButton } from "@/components/portfolio/TransactionButtons";
import HoldingsTable, { ClosedTable } from "@/components/portfolio/HoldingsTable";
import PageHeader from "@/components/shell/PageHeader";
import Allocation from "@/components/ui/Allocation";
import { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import CoinIcon from "@/components/ui/CoinIcon";
import { StatGrid } from "@/components/ui/Layout";
import Notice from "@/components/ui/Notice";
import { EmptyState } from "@/components/ui/States";
import StatTile from "@/components/ui/StatTile";
import { coinByPair } from "@/lib/crypto/coins";
import { formatPrice, formatSignedPrice } from "@/lib/format/numbers";
import { requireUser } from "@/server/auth/dal";
import { loadPortfolio } from "@/server/portfolio/load";

export const metadata: Metadata = {
  title: "Portfolio",
  robots: { index: false, follow: false },
};

const SERIES = [1, 2, 3, 4, 5, 6, 7].map((n) => `var(--nm-series-${n})`);

export default async function PortfolioPage() {
  const user = await requireUser();
  const { trades, prices, summary, pricesLoaded } = await loadPortfolio(user.id);
  const add = <AddTransactionButton trades={trades} prices={prices} />;
  const tone = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : undefined);

  if (!trades.length) {
    return (
      <>
        <PageHeader title="Portfolio" lead="Your crypto holdings, worked out from the buys and sells you record." />
        <Card>
          <EmptyState icon="portfolio" title="No holdings yet" action={add}>
            Add a buy to start tracking what you hold, what it&apos;s worth now and how much you&apos;ve made.
          </EmptyState>
        </Card>
      </>
    );
  }

  // the seven series colours, then grey for the rest
  const slices = summary.open
    .filter((h) => h.value !== null)
    .map((h, i) => {
      const coin = coinByPair(h.symbol);
      return { key: h.symbol, label: coin?.name ?? h.symbol, value: h.value ?? 0, colour: SERIES[Math.min(i, SERIES.length - 1)], icon: <CoinIcon symbol={coin?.symbol ?? h.symbol} size={22} /> };
    });

  return (
    <>
      <PageHeader
        title="Portfolio"
        lead="Values use live Binance prices. Gains are at average cost, fees included."
        actions={
          <>
            <ButtonLink href="/dashboard/transactions" variant="secondary" icon="transactions">
              Transactions
            </ButtonLink>
            {add}
          </>
        }
      />
      {!pricesLoaded ? <Notice tone="warn">Live prices are unavailable right now, so values are missing. Try again in a minute.</Notice> : null}
      {pricesLoaded && !summary.complete ? <Notice tone="warn">Some coins have no live price; they are left out of the balance.</Notice> : null}
      <StatGrid>
        <StatTile icon="portfolio" label="Balance" value={formatPrice(summary.balance, { decimals: 2 })} change={summary.dayChangePct} foot={`${formatSignedPrice(summary.dayChange)} today`} />
        <StatTile icon="performance" label="Unrealized gain" value={formatSignedPrice(summary.unrealized)} tone={tone(summary.unrealized)} change={summary.unrealizedPct} foot={`on ${formatPrice(summary.costBasis, { decimals: 2 })} cost`} />
        <StatTile icon="transactions" label="Realized gain" value={formatSignedPrice(summary.realized)} tone={tone(summary.realized)} foot="from sells" />
        <StatTile icon="markets" label="Total return" value={formatSignedPrice(summary.totalReturn)} tone={tone(summary.totalReturn)} change={summary.totalReturnPct} foot={`on ${formatPrice(summary.invested, { decimals: 2 })} paid in`} />
      </StatGrid>
      {summary.open.length ? (
        <Card title="Holdings" subtitle={`${summary.open.length} ${summary.open.length === 1 ? "coin" : "coins"}`} flush>
          <HoldingsTable holdings={summary.open} />
        </Card>
      ) : (
        <Card>
          <EmptyState icon="portfolio" title="Nothing held right now">
            You&apos;ve sold everything you bought. Closed positions are below.
          </EmptyState>
        </Card>
      )}
      {slices.length ? (
        <Card title="Allocation" subtitle="By value">
          <Allocation slices={slices} format={(v) => formatPrice(v, { decimals: 2 })} label="Portfolio allocation" />
        </Card>
      ) : null}
      {summary.closed.length ? (
        <Card title="Closed positions" subtitle="Coins you've sold out of" flush>
          <ClosedTable positions={summary.closed} />
        </Card>
      ) : null}
    </>
  );
}
