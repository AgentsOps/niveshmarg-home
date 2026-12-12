import type { NextRequest } from "next/server";
import { journalDay, parseJournalFilters } from "@/lib/journal/filters";
import { csvCell } from "@/lib/portfolio/csv";
import { authDb, requireApiUser } from "@/server/auth/dal";
import { refreshPendingJournals } from "@/server/journal/rebuild";
import { journalResults, listJournal } from "@/server/journal/store";
import { summarizeJournal } from "@/server/journal/stats";

const HEADERS = [
  "Symbol",
  "Source",
  "Direction",
  "Status",
  "Entry (UTC)",
  "Exit (UTC)",
  "Peak quantity",
  "Entry price",
  "Exit price",
  "Fees",
  "Gross P&L",
  "Net P&L",
  "Currency",
  "Exchange P&L",
  "Entry unknown",
  "Setup",
  "Tags",
];

/** Only numeric values from the database take this path, preserving exact precision and minus signs. */
function numeric(value: string | null) {
  return value !== null && /^-?\d+(?:\.\d+)?$/.test(value) ? value : "";
}

export async function GET(request: NextRequest) {
  const user = await requireApiUser();
  if (user instanceof Response) return user;
  const db = await authDb();
  if (!db) return Response.json({ error: "No database configured." }, { status: 503 });
  await refreshPendingJournals(db, user.id);
  const filter = parseJournalFilters(Object.fromEntries(request.nextUrl.searchParams));
  if (filter.day)
    filter.currency = summarizeJournal(await journalResults(db, user.id, filter), filter.currency).currency;
  const trades = await listJournal(db, user.id, filter, true);
  const rows = trades.map((trade) =>
    [
      ...[
        trade.symbol,
        trade.broker ?? trade.source,
        trade.direction,
        trade.status,
        trade.openedAt?.toISOString() ?? null,
        trade.closedAt?.toISOString() ?? null,
      ].map(csvCell),
      ...[trade.quantity, trade.entryAvg, trade.exitAvg, trade.fees, trade.grossPnl, trade.netPnl].map(numeric),
      csvCell(trade.currency),
      numeric(trade.exchangePnl),
      trade.missingEntry ? "Yes" : "No",
      csvCell(trade.setup),
      csvCell(trade.tags.join(", ")),
    ].join(","),
  );
  return new Response("\uFEFF" + [HEADERS.map(csvCell).join(","), ...rows].join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="journal-${journalDay(new Date())}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
