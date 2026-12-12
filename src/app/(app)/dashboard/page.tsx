/**
 * /dashboard: where sign-in lands. The portfolio's performance and the watchlist beside the
 * balance, allocation and today's signals. Each widget loads on its own (Suspense), with a
 * skeleton meanwhile and an error card with "Try again" if its data couldn't be loaded.
 */
import type { Metadata } from "next";
import { cache, Suspense } from "react";
import AllocationCard from "@/components/dashboard/AllocationCard";
import BalanceCard from "@/components/dashboard/BalanceCard";
import PerformanceCard from "@/components/dashboard/PerformanceCard";
import SignalsTodayCard from "@/components/dashboard/SignalsTodayCard";
import WatchlistCard, { type WatchRow } from "@/components/dashboard/WatchlistCard";
import { WidgetError, WidgetSkeleton } from "@/components/dashboard/WidgetStates";
import s from "@/components/dashboard/dashboard.module.css";
import { AddTransactionButton } from "@/components/portfolio/TransactionButtons";
import PageHeader from "@/components/shell/PageHeader";
import { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { authDb, requireUser } from "@/server/auth/dal";
import { getMarketTickers, getWeekSparks } from "@/server/market/tickers";
import { loadPortfolio } from "@/server/portfolio/load";
import { loadPerformance } from "@/server/portfolio/performance";
import { signalsToday } from "@/server/signals/digest";
import { listWatchlist } from "@/server/watchlist/store";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

function greeting(now = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(now));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

// one load of the user's portfolio per request, shared by the widgets that need it
const portfolio = cache((userId: number) => loadPortfolio(userId));

/** The widget's data, or null (logged) when it couldn't be loaded. */
async function settle<T>(widget: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (err) {
    console.error(`[dashboard] ${widget}:`, err);
    return null;
  }
}

async function db() {
  const pool = await authDb();
  if (!pool) throw new Error("No database configured.");
  return pool;
}

async function Performance({ userId }: { userId: number }) {
  const data = await settle("performance", async () => {
    const p = await portfolio(userId);
    return { ...p, initial: p.trades.length ? await loadPerformance(p.trades, "1D", p.quotes) : null };
  });
  if (!data) return <WidgetError title="Portfolio performance" />;
  const { trades, prices, summary, initial } = data;
  if (!initial) {
    return (
      <Card title="Portfolio performance">
        <EmptyState icon="performance" title="No transactions yet" action={<AddTransactionButton trades={trades} prices={prices} label="Add your first transaction" />}>
          Record a buy to see your portfolio&apos;s value over time, beside what you paid.
        </EmptyState>
      </Card>
    );
  }
  return <PerformanceCard initial={initial} balance={summary.balance} dayChange={summary.dayChange} dayChangePct={summary.dayChangePct} invested={summary.costBasis} />;
}

async function Balance({ userId }: { userId: number }) {
  const data = await settle("balance", () => portfolio(userId));
  if (!data) return <WidgetError title="Balance" />;
  return <BalanceCard summary={data.summary} trades={data.trades} prices={data.prices} pricesLoaded={data.pricesLoaded} />;
}

async function Allocation({ userId }: { userId: number }) {
  const data = await settle("allocation", () => portfolio(userId));
  if (!data) return <WidgetError title="Allocation" />;
  return <AllocationCard holdings={data.summary.open.map((h) => ({ symbol: h.symbol, value: h.value }))} />;
}

async function Watchlist({ userId }: { userId: number }) {
  const rows = await settle("watchlist", async () => {
    const [pairs, tickers, weeks, { summary }] = await Promise.all([db().then((d) => listWatchlist(d, userId)), getMarketTickers(), getWeekSparks(), portfolio(userId)]);
    const byPair = new Map(tickers.map((t) => [t.pair, t]));
    const held = new Set(summary.open.map((h) => h.symbol));
    return pairs.map((pair): WatchRow => {
      const t = byPair.get(pair);
      return { pair, price: t?.price ?? null, changePct: t?.changePct ?? null, low: t?.low ?? null, high: t?.high ?? null, volume: t?.volume ?? null, week: weeks[pair] ?? [], held: held.has(pair) };
    });
  });
  if (!rows) return <WidgetError title="Watchlist" />;
  return <WatchlistCard rows={rows} />;
}

async function Signals() {
  const data = await settle("signals", async () => signalsToday(await db()));
  if (!data) return <WidgetError title="Signals today" />;
  return <SignalsTodayCard data={data} />;
}

export default async function DashboardPage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader
        eyebrow={greeting()}
        title={`Welcome back, ${user.name.split(" ")[0]}`}
        lead="Your portfolio at live Binance prices, the coins you watch and today's chart signals."
        actions={
          <ButtonLink href="/go/chart" icon="chart" variant="secondary" prefetch={false}>
            Open chart
          </ButtonLink>
        }
      />
      <div className={s.grid}>
        <div className={s.col}>
          <Suspense fallback={<WidgetSkeleton title="Portfolio performance" lines={8} />}>
            <Performance userId={user.id} />
          </Suspense>
          <Suspense fallback={<WidgetSkeleton title="Watchlist" lines={5} />}>
            <Watchlist userId={user.id} />
          </Suspense>
        </div>
        <div className={s.col}>
          <Suspense fallback={<WidgetSkeleton title="Balance" lines={3} />}>
            <Balance userId={user.id} />
          </Suspense>
          <Suspense fallback={<WidgetSkeleton title="Allocation" lines={3} />}>
            <Allocation userId={user.id} />
          </Suspense>
          <Suspense fallback={<WidgetSkeleton title="Signals today" lines={3} />}>
            <Signals />
          </Suspense>
        </div>
      </div>
    </>
  );
}
