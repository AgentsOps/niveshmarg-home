import type { Db } from "@/server/auth/store";
import type { JournalFilters } from "@/lib/journal/filters";
import { COMBINED_CURRENCY, type Direction, type JournalTrade } from "@/lib/journal/trades";

const STATUS = `CASE WHEN t.orphaned OR (t.source = 'broker' AND t.connection_id IS NULL) THEN 'orphaned'
                     WHEN t.closed_at IS NULL THEN 'open' ELSE 'closed' END`;
const TRADE_DATE = "(COALESCE(t.closed_at, t.opened_at) AT TIME ZONE 'Asia/Kolkata')::date";
const COLUMNS = `
  t.id, t.source, t.broker, t.connection_id AS "connectionId", t.symbol, t.base, t.quote, t.market,
  t.direction, t.opened_at AS "openedAt", t.closed_at AS "closedAt", t.quantity,
  t.closed_quantity AS "closedQuantity", t.open_quantity AS "openQuantity", t.entry_avg AS "entryAvg",
  t.exit_avg AS "exitAvg", t.open_entry_avg AS "openEntryAvg", t.fees, t.gross_pnl AS "grossPnl",
  t.net_pnl AS "netPnl", t.pnl_currency AS currency, t.exchange_pnl AS "exchangePnl",
  t.missing_entry AS "missingEntry", t.setup, t.planned_stop AS "plannedStop", (${STATUS}) AS status,
  ARRAY(SELECT g.name FROM journal_trade_tags l JOIN journal_tags g ON g.id = l.tag_id
        WHERE l.trade_id = t.id AND g.user_id = t.user_id ORDER BY g.name) AS tags`;

function where(userId: number, filter: JournalFilters, stats = false) {
  const params: (number | string)[] = [userId];
  const terms = ["t.user_id = $1"];
  const add = (value: string, predicate: (param: string) => string) => {
    if (value) terms.push(predicate(`$${params.push(value)}`));
  };
  add(filter.exchange, (p) => `COALESCE(t.broker, t.source) = ${p}`);
  if (filter.exactSymbol) add(filter.exactSymbol, (p) => `upper(t.symbol) = ${p}`);
  else add(filter.symbol, (p) => `strpos(upper(t.symbol), ${p}) > 0`);
  add(filter.direction, (p) => `t.direction = ${p}`);
  add(filter.status, (p) => `(${STATUS}) = ${p}`);
  add(filter.setup, (p) => `strpos(lower(t.setup), lower(${p})) > 0`);
  add(
    filter.tag,
    (p) => `EXISTS (SELECT 1 FROM journal_trade_tags l JOIN journal_tags g ON g.id = l.tag_id
    WHERE l.trade_id = t.id AND g.user_id = t.user_id AND lower(g.name) = lower(${p}))`,
  );
  add(filter.from, (p) => `${TRADE_DATE} >= ${p}::date`);
  add(filter.to, (p) => `${TRADE_DATE} <= ${p}::date`);
  if (stats) terms.push(`(${STATUS}) = 'closed' AND t.net_pnl IS NOT NULL AND t.pnl_currency IS NOT NULL`);
  if (!stats && filter.day) {
    add(filter.day, (p) => `${TRADE_DATE} = ${p}::date`);
    terms.push(`(${STATUS}) = 'closed' AND t.net_pnl IS NOT NULL`);
    if (filter.currency === COMBINED_CURRENCY) terms.push("t.pnl_currency IN ('USD', 'USDT')");
    else add(filter.currency, (p) => `t.pnl_currency = ${p}`);
  }
  return { clause: terms.join(" AND "), params };
}

export async function listJournal(
  db: Db,
  userId: number,
  filter: JournalFilters,
  exportAll = false,
): Promise<JournalTrade[]> {
  const { clause, params } = where(userId, filter);
  const pagination = exportAll
    ? ""
    : `LIMIT $${params.push(filter.size + 1)} OFFSET $${params.push((filter.page - 1) * filter.size)}`;
  const { rows } = await db.query<JournalTrade>(
    `SELECT ${COLUMNS} FROM journal_trades t WHERE ${clause}
       ORDER BY COALESCE(t.closed_at, t.opened_at) DESC NULLS LAST, t.id DESC ${pagination}`,
    params,
  );
  return rows;
}

export async function journalSymbols(db: Db, userId: number): Promise<string[]> {
  const { rows } = await db.query<{ symbol: string }>(
    "SELECT DISTINCT upper(symbol) AS symbol FROM journal_trades WHERE user_id = $1 AND symbol <> '' ORDER BY symbol",
    [userId],
  );
  return rows.map(({ symbol }) => symbol);
}

export interface ClosedResult {
  closedAt: Date;
  netPnl: string;
  currency: string;
}

export interface JournalAnalyticsTrade extends ClosedResult {
  symbol: string;
  direction: Direction;
  setup: string | null;
}

export async function journalResults(db: Db, userId: number, filter: JournalFilters): Promise<JournalAnalyticsTrade[]> {
  const { clause, params } = where(userId, filter, true);
  const { rows } = await db.query<JournalAnalyticsTrade>(
    `SELECT t.closed_at AS "closedAt", t.net_pnl AS "netPnl", t.pnl_currency AS currency,
            upper(t.symbol) AS symbol, t.direction, t.setup
       FROM journal_trades t WHERE ${clause} ORDER BY t.closed_at, t.id`,
    params,
  );
  return rows;
}

export interface TradeDetail extends JournalTrade {
  notes: string | null;
  rating: number | null;
  mistakes: string[];
  plannedTarget: string | null;
  settle: string | null;
}

export async function findJournalTrade(db: Db, userId: number, id: string): Promise<TradeDetail | null> {
  const {
    rows: [trade],
  } = await db.query<TradeDetail>(
    `SELECT ${COLUMNS}, t.notes, t.rating, t.mistakes, t.planned_target AS "plannedTarget", t.settle
       FROM journal_trades t WHERE t.user_id = $1 AND t.id = $2`,
    [userId, id],
  );
  return trade ?? null;
}

export interface DetailFill {
  id: string;
  side: string;
  quantity: string;
  price: string;
  kind: string;
  executedAt: Date;
}

export interface DetailOrder {
  id: string;
  side: string | null;
  type: string | null;
  status: string | null;
  limit: string | null;
  stop: string | null;
  target: string | null;
  createdAt: Date | null;
}

export async function tradeExecutions(db: Db, userId: number, id: string) {
  const [fills, orders] = await Promise.all([
    db.query<DetailFill>(
      `SELECT f.id, f.side, l.quantity, f.price, f.kind, f.executed_at AS "executedAt"
         FROM journal_trade_fills l JOIN journal_trades t ON t.id = l.trade_id
         JOIN broker_fills f ON f.id = l.fill_id AND f.user_id = t.user_id AND f.connection_id = t.connection_id
        WHERE l.trade_id = $1 AND t.user_id = $2 ORDER BY f.executed_at, f.external_id COLLATE "C"`,
      [id, userId],
    ),
    db.query<DetailOrder>(
      `SELECT DISTINCT o.id, o.side, o.type, o.status, o.limit_price AS "limit", o.stop_price AS stop,
              o.take_profit_price AS target, o.created_at_ex AS "createdAt"
         FROM journal_trade_fills l JOIN journal_trades t ON t.id = l.trade_id
         JOIN broker_fills f ON f.id = l.fill_id AND f.user_id = t.user_id AND f.connection_id = t.connection_id
         JOIN broker_orders o ON o.connection_id = f.connection_id AND o.user_id = f.user_id AND o.external_id = f.order_id
        WHERE l.trade_id = $1 AND t.user_id = $2 ORDER BY "createdAt" NULLS LAST, o.id`,
      [id, userId],
    ),
  ]);
  return { fills: fills.rows, orders: orders.rows };
}
