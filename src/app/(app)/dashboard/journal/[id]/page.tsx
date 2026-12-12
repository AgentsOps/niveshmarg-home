import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ManualTradeForm, { DeleteManualTrade } from "@/components/journal/ManualTradeForm";
import { money } from "@/components/journal/JournalOverview";
import PageHeader from "@/components/shell/PageHeader";
import Badge from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import DataTable, { type Column } from "@/components/ui/DataTable";
import { Grid, KeyValue, Muted } from "@/components/ui/Layout";
import Notice from "@/components/ui/Notice";
import { formatDateTime } from "@/lib/auth/format";
import { BROKERS } from "@/lib/brokers/brokers";
import { formatQuantity } from "@/lib/format/numbers";
import { findInstrument } from "@/lib/gochart/instruments";
import { JOURNAL_PATH, journalId } from "@/lib/journal/filters";
import { authDb, requireUser } from "@/server/auth/dal";
import { refreshPendingJournals } from "@/server/journal/rebuild";
import {
  findJournalTrade,
  tradeExecutions,
  type DetailFill,
  type DetailOrder,
  type TradeDetail,
} from "@/server/journal/store";
import { binanceGet } from "@/server/market/binance";
import { fetchWithTimeout } from "@/server/market/candles";

export const metadata: Metadata = { title: "Journal trade", robots: { index: false, follow: false } };

const quantity = (value: string) => formatQuantity(value, 12);
const price = (value: string | null) => money(value, null);

const fillColumns: Column<DetailFill>[] = [
  { key: "time", header: "Time", cell: (fill) => formatDateTime(fill.executedAt) },
  { key: "side", header: "Side", cell: (fill) => fill.side },
  { key: "qty", header: "Quantity", align: "right", cell: (fill) => quantity(fill.quantity) },
  { key: "price", header: "Price", align: "right", cell: (fill) => price(fill.price) },
  { key: "kind", header: "Type", hideBelow: "md", cell: (fill) => fill.kind },
];

const orderColumns: Column<DetailOrder>[] = [
  { key: "time", header: "Time", cell: (order) => (order.createdAt ? formatDateTime(order.createdAt) : "—") },
  { key: "type", header: "Type", cell: (order) => order.type ?? "—" },
  { key: "status", header: "Status", hideBelow: "md", cell: (order) => order.status ?? "—" },
  { key: "limit", header: "Limit", align: "right", cell: (order) => price(order.limit) },
  { key: "stop", header: "Stop", align: "right", cell: (order) => price(order.stop) },
  { key: "target", header: "Target", align: "right", cell: (order) => price(order.target) },
];

function istInput(date: Date | null) {
  return date ? new Date(date.getTime() + 330 * 60_000).toISOString().slice(0, 19) : "";
}

function duration(trade: TradeDetail): string {
  if (!trade.openedAt || !trade.closedAt) return "—";
  const minutes = Math.floor((+trade.closedAt - +trade.openedAt) / 60_000);
  if (minutes < 1) return "Under 1 min";
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days) return `${days}d ${hours % 24}h`;
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes} min`;
}

async function OpenMark({ pair, trade }: { pair: string; trade: TradeDetail }) {
  const quote = (await binanceGet(`/api/v3/ticker/price?symbol=${encodeURIComponent(pair)}`, (url) =>
    fetchWithTimeout(url, {}, 2000),
  ).catch(() => null)) as { price?: string } | null;
  const last = Number(quote?.price);
  if (!(last > 0) || !Number.isFinite(last)) return null;
  const unrealised =
    (last - Number(trade.openEntryAvg)) * Number(trade.openQuantity) * (trade.direction === "long" ? 1 : -1);
  return (
    <KeyValue
      items={[
        ["Binance spot mark", money(last, "USDT")],
        ["Unrealised P&L at spot mark", money(unrealised, "USDT")],
      ]}
    />
  );
}

export default async function JournalTradePage({ params }: PageProps<"/dashboard/journal/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  if (!journalId(id)) notFound();
  const db = await authDb();
  if (!db) throw new Error("No database configured.");
  await refreshPendingJournals(db, user.id);
  const trade = await findJournalTrade(db, user.id, id);
  if (!trade) notFound();
  const { fills, orders } = await tradeExecutions(db, user.id, id);
  const instrument =
    findInstrument(encodeURIComponent(trade.symbol)) ??
    (trade.base ? findInstrument(encodeURIComponent(trade.base + (trade.quote ?? ""))) : null);
  const markPair =
    trade.currency === "USDT" &&
    instrument?.source === "binance" &&
    instrument.sourceSymbol.endsWith("USDT") &&
    trade.market !== "option" &&
    trade.status === "open" &&
    trade.openEntryAvg !== null
      ? instrument.sourceSymbol
      : null;
  const stop = trade.plannedStop ?? orders.find((order) => order.stop !== null)?.stop ?? null;
  const target = trade.plannedTarget ?? orders.find((order) => order.target !== null)?.target ?? null;
  const riskPerUnit =
    trade.plannedStop === null || trade.entryAvg === null
      ? 0
      : (Number(trade.entryAvg) - Number(trade.plannedStop)) * (trade.direction === "long" ? 1 : -1);
  const initialRisk = riskPerUnit * Number(trade.closedQuantity);
  const r =
    initialRisk > 0 && trade.netPnl !== null && trade.currency === (trade.quote?.toUpperCase() ?? trade.currency)
      ? `${(Number(trade.netPnl) / initialRisk).toFixed(2)}R`
      : "—";
  const exchangeDiff =
    trade.exchangePnl !== null &&
    trade.grossPnl !== null &&
    trade.currency === (trade.settle?.toUpperCase() ?? trade.currency) &&
    Math.abs(Number(trade.exchangePnl) - Number(trade.grossPnl)) >
      Math.max(Math.abs(Number(trade.exchangePnl)) * 0.005, 1e-12);
  const hasAnnotations = trade.notes || trade.setup || trade.tags.length || trade.rating || trade.mistakes.length;
  return (
    <>
      <PageHeader
        title={trade.symbol}
        eyebrow="Trading journal"
        lead={`${trade.direction === "long" ? "Long" : "Short"} · ${trade.broker ? BROKERS[trade.broker].name : "Manual trade"}`}
        actions={
          <>
            <ButtonLink href={JOURNAL_PATH} variant="secondary" icon="collapse">
              Journal
            </ButtonLink>
            {instrument && (
              <ButtonLink href={`/go/chart/${encodeURIComponent(instrument.id)}`} variant="secondary" icon="chart">
                Chart
              </ButtonLink>
            )}
          </>
        }
      />
      {trade.missingEntry && (
        <Notice tone="warn">Opened before available sync history. The entry price and P&L are unknown.</Notice>
      )}
      {trade.status === "orphaned" && <Notice tone="info">This archived trade is excluded from journal stats.</Notice>}
      {exchangeDiff && (
        <Notice tone="warn">
          The exchange-reported realised P&L differs from the calculated gross P&L by more than 0.5%.
        </Notice>
      )}
      <Grid>
        <Card
          title="Trade summary"
          actions={
            <Badge tone="neutral">
              {trade.status === "orphaned" ? "Archived" : trade.status === "open" ? "Open" : "Closed"}
            </Badge>
          }
        >
          <KeyValue
            items={[
              ["Opened", trade.openedAt ? formatDateTime(trade.openedAt) : "—"],
              ["Closed", trade.closedAt ? formatDateTime(trade.closedAt) : "—"],
              ["Duration", duration(trade)],
              [trade.missingEntry ? "Reported exit quantity" : "Peak quantity", quantity(trade.quantity)],
              ...(trade.status === "open" ? [["Open quantity", quantity(trade.openQuantity)] as [string, string]] : []),
              ["Average entry", price(trade.entryAvg)],
              ["Average exit", price(trade.exitAvg)],
            ]}
          />
        </Card>
        <Card title="Profit and loss">
          <KeyValue
            items={[
              ["Fees", money(trade.fees, trade.currency)],
              ["Gross P&L", money(trade.grossPnl, trade.currency)],
              ["Net P&L", money(trade.netPnl, trade.currency)],
              ["Exchange-reported P&L", money(trade.exchangePnl, trade.settle ?? trade.currency)],
              ["Stop", price(stop)],
              ["Target", price(target)],
              ["R-multiple", r],
            ]}
          />
          {trade.fees === null && <Muted>Fees could not be expressed in the trade’s P&L currency.</Muted>}
          {markPair && (
            <Suspense fallback={null}>
              <OpenMark pair={markPair} trade={trade} />
            </Suspense>
          )}
        </Card>
      </Grid>
      {hasAnnotations && (
        <Card title="Annotations">
          <KeyValue
            items={[
              ["Setup", trade.setup ?? "—"],
              ["Tags", trade.tags.join(", ") || "—"],
              ["Rating", trade.rating ?? "—"],
              ["Mistakes", trade.mistakes.join(", ") || "—"],
              ["Notes", trade.notes ?? "—"],
            ]}
          />
        </Card>
      )}
      {trade.source === "broker" ? (
        <>
          <Card title="Fills" flush>
            <DataTable
              columns={fillColumns}
              rows={fills}
              rowKey={(fill) => fill.id}
              caption="Trade fills"
              empty={<Muted>No fills available.</Muted>}
            />
          </Card>
          <Card title="Related orders" flush>
            <DataTable
              columns={orderColumns}
              rows={orders}
              rowKey={(order) => order.id}
              caption="Related broker orders"
              empty={<Muted>No linked orders found.</Muted>}
            />
          </Card>
        </>
      ) : (
        <Card title="Edit manual trade">
          <ManualTradeForm
            id={id}
            initial={{
              symbol: trade.symbol,
              direction: trade.direction,
              openedAt: istInput(trade.openedAt),
              closedAt: istInput(trade.closedAt),
              quantity: trade.quantity,
              entryAvg: trade.entryAvg ?? "",
              exitAvg: trade.exitAvg ?? "",
              fees: trade.fees ?? "0",
              currency: trade.currency ?? "USDT",
            }}
          />
          <DeleteManualTrade id={id} />
        </Card>
      )}
    </>
  );
}
