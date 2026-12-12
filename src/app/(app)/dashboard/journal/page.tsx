import Pagination from "@/components/ui/Pagination";
import type { Metadata } from "next";
import Link from "@/components/shell/NavigationLink";
import PageHeader from "@/components/shell/PageHeader";
import AddTradeDialog from "@/components/journal/AddTradeDialog";
import { JournalFilterForm, JournalOverview, money } from "@/components/journal/JournalOverview";
import s from "@/components/journal/journal.module.css";
import Badge from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import DataTable, { type Column } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/States";
import { formatDateTime } from "@/lib/auth/format";
import { BROKERS } from "@/lib/brokers/brokers";
import { JOURNAL_PATH, journalDay, journalHref, journalQuery, parseJournalFilters } from "@/lib/journal/filters";
import type { JournalTrade } from "@/lib/journal/trades";
import { authDb, requireUser } from "@/server/auth/dal";
import { refreshPendingJournals } from "@/server/journal/rebuild";
import { summarizeJournal } from "@/server/journal/stats";
import { pageSizeLinks } from "@/lib/pagination";
import { journalResults, journalSymbols, listJournal } from "@/server/journal/store";

export const metadata: Metadata = { title: "Journal", robots: { index: false, follow: false } };

const columns: Column<JournalTrade>[] = [
  {
    key: "trade",
    header: "Trade",
    cell: (row) => (
      <Link href={`${JOURNAL_PATH}/${row.id}`} className={s.tradeLink}>
        {row.symbol}
      </Link>
    ),
  },
  { key: "direction", header: "Direction", cell: (row) => (row.direction === "long" ? "Long" : "Short") },
  {
    key: "exchange",
    header: "Exchange",
    hideBelow: "md",
    cell: (row) => (row.broker ? BROKERS[row.broker].name : "Manual"),
  },
  {
    key: "date",
    header: "Date",
    hideBelow: "lg",
    cell: (row) => (row.closedAt || row.openedAt ? formatDateTime(row.closedAt ?? row.openedAt) : "—"),
  },
  { key: "setup", header: "Setup", hideBelow: "lg", cell: (row) => row.setup ?? "—" },
  {
    key: "status",
    header: "Status",
    cell: (row) => (
      <Badge tone={row.missingEntry ? "warn" : "neutral"}>
        {row.status === "orphaned"
          ? "Archived"
          : row.missingEntry
            ? "Entry unknown"
            : row.status === "open"
              ? "Open"
              : "Closed"}
      </Badge>
    ),
  },
  {
    key: "pnl",
    header: "Net P&L",
    align: "right",
    cell: (row) => (
      <span className={s.pnl} data-tone={Number(row.netPnl) > 0 ? "up" : Number(row.netPnl) < 0 ? "down" : undefined}>
        {row.status === "orphaned" ? "—" : money(row.netPnl, row.currency, 2)}
      </span>
    ),
  },
];

export default async function JournalPage({ searchParams }: PageProps<"/dashboard/journal">) {
  const user = await requireUser();
  const db = await authDb();
  if (!db) throw new Error("No database configured.");
  const parsed = parseJournalFilters({
    ...(await searchParams),
    currency: undefined,
    status: undefined,
    setup: undefined,
    tag: undefined,
  });
  await refreshPendingJournals(db, user.id);
  const [results, symbols] = await Promise.all([journalResults(db, user.id, parsed), journalSymbols(db, user.id)]);
  const stats = summarizeJournal(results, parsed.currency);
  const month = parsed.month || parsed.day.slice(0, 7) || journalDay(new Date()).slice(0, 7);
  const filter = { ...parsed, month };
  const tradeFilter = { ...filter, currency: filter.day ? stats.currency : "" };
  const trades = await listJournal(db, user.id, tradeFilter);
  const hasNext = trades.length > filter.size;
  return (
    <>
      <PageHeader
        title="Journal"
        lead="Review trades from your connected exchanges and record your own."
        actions={<AddTradeDialog />}
      />
      <Card title="Filters">
        <JournalFilterForm key={journalQuery(filter, { page: 1 })} filter={filter} symbols={symbols} />
      </Card>
      <JournalOverview stats={stats} month={month} filter={filter} />
      <Card
        id="trades"
        title="Trades"
        subtitle={filter.day ? `Closed on ${filter.day} (IST)` : undefined}
        flush
        actions={
          <div className={s.pager}>
            {filter.day && (
              <ButtonLink href={journalHref(filter, { day: "", page: 1 }) + "#trades"} variant="ghost" size="sm">
                Clear day
              </ButtonLink>
            )}
            <ButtonLink
              href={`/api/dashboard/journal?${journalQuery(tradeFilter, { page: 1 })}`}
              download
              prefetch={false}
              variant="secondary"
              size="sm"
              icon="download"
            >
              CSV
            </ButtonLink>
          </div>
        }
      >
        <DataTable
          columns={columns}
          rows={trades.slice(0, filter.size)}
          rowKey={(row) => row.id}
          caption="Journal trades"
          paginate={false}
          empty={
            <EmptyState icon="transactions" title="No matching trades">
              Add a manual trade or connect an exchange from Account → Brokers.
            </EmptyState>
          }
        />
        <Pagination
          label="Trade pages"
          page={filter.page}
          size={filter.size}
          sizeLinks={pageSizeLinks((size) => journalHref(filter, { page: 1, size }) + "#trades")}
          previous={filter.page > 1 ? journalHref(filter, { page: filter.page - 1 }) + "#trades" : undefined}
          next={hasNext ? journalHref(filter, { page: filter.page + 1 }) + "#trades" : undefined}
        />
      </Card>
    </>
  );
}
