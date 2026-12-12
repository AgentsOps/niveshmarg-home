/** /dashboard/performance: the portfolio's returns over time, by coin and realized by month. */
import type { Metadata } from "next";
import PerformanceCard from "@/components/dashboard/PerformanceCard";
import { WidgetError } from "@/components/dashboard/WidgetStates";
import { CoinReturnsTable, MonthlyGains } from "@/components/portfolio/ReturnsTables";
import { AddTransactionButton } from "@/components/portfolio/TransactionButtons";
import PageHeader from "@/components/shell/PageHeader";
import Card from "@/components/ui/Card";
import { StatGrid } from "@/components/ui/Layout";
import StatTile from "@/components/ui/StatTile";
import { EmptyState } from "@/components/ui/States";
import { formatPrice, formatSignedPrice } from "@/lib/format/numbers";
import { realizedByMonth, returnsByCoin } from "@/lib/portfolio/returns";
import { requireUser } from "@/server/auth/dal";
import { loadPortfolio, type PortfolioData } from "@/server/portfolio/load";
import { loadPerformance, type Performance } from "@/server/portfolio/performance";

export const metadata: Metadata = {
  title: "Performance",
  robots: { index: false, follow: false },
};

async function load(userId: number): Promise<(PortfolioData & { curve: Performance | null }) | null> {
  try {
    const p = await loadPortfolio(userId);
    return { ...p, curve: p.trades.length ? await loadPerformance(p.trades, "1M", p.quotes) : null };
  } catch (err) {
    console.error("[performance]", err);
    return null;
  }
}

const tone = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : undefined);

export default async function PerformancePage() {
  const user = await requireUser();
  const data = await load(user.id);
  const header = <PageHeader title="Performance" lead="How your holdings have done: over time, coin by coin, and the gains you've booked each month." />;
  if (!data) {
    return (
      <>
        {header}
        <WidgetError title="Performance" />
      </>
    );
  }
  const { trades, prices, summary, curve } = data;
  if (!curve) {
    return (
      <>
        {header}
        <Card>
          <EmptyState icon="performance" title="Nothing to measure yet" action={<AddTransactionButton trades={trades} prices={prices} label="Add your first transaction" />}>
            Record your buys and sells to see your returns here.
          </EmptyState>
        </Card>
      </>
    );
  }
  const months = realizedByMonth(trades);
  return (
    <>
      {header}
      <StatGrid>
        <StatTile icon="markets" label="Total return" value={formatSignedPrice(summary.totalReturn)} tone={tone(summary.totalReturn)} change={summary.totalReturnPct} foot={`on ${formatPrice(summary.invested, { decimals: 2 })} paid in`} />
        <StatTile icon="performance" label="Unrealized gain" value={formatSignedPrice(summary.unrealized)} tone={tone(summary.unrealized)} change={summary.unrealizedPct} foot="on what you hold" />
        <StatTile icon="transactions" label="Realized gain" value={formatSignedPrice(summary.realized)} tone={tone(summary.realized)} foot="booked by sells" />
        <StatTile icon="portfolio" label="Balance" value={formatPrice(summary.balance, { decimals: 2 })} change={summary.dayChangePct} foot={`${formatSignedPrice(summary.dayChange)} today`} />
      </StatGrid>
      <PerformanceCard initial={curve} balance={summary.balance} dayChange={summary.dayChange} dayChangePct={summary.dayChangePct} invested={summary.costBasis} />
      <Card title="Return by coin" subtitle="Realized plus unrealized, against what you paid in" flush>
        <CoinReturnsTable rows={returnsByCoin(summary)} />
      </Card>
      <Card title="Realized gains by month" subtitle="Booked by sells, at average cost, in India's time">
        {months.length ? (
          <MonthlyGains months={months} />
        ) : (
          <EmptyState icon="transactions" title="No sells yet">
            Gains and losses are booked here when you sell.
          </EmptyState>
        )}
      </Card>
    </>
  );
}
