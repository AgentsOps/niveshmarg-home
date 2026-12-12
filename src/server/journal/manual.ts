import { validDay } from "@/lib/journal/filters";
import { CURRENCIES } from "@/lib/journal/trades";
import { parseDecimal } from "@/lib/portfolio/decimal";
import type { Db } from "@/server/auth/store";
import { mulDec, subDec } from "@/server/brokers/numbers";

export const MANUAL_FIELDS = [
  "symbol",
  "direction",
  "openedAt",
  "closedAt",
  "quantity",
  "entryAvg",
  "exitAvg",
  "fees",
  "currency",
] as const;
export type ManualFields = Record<(typeof MANUAL_FIELDS)[number], string>;

function localTime(value: string): Date | null {
  const match = /^([\d-]{10})T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.exec(value);
  if (!match || !validDay(match[1])) return null;
  return new Date(value + "+05:30");
}

export function parseManual(fields: ManualFields) {
  const symbol = fields.symbol.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_./:-]{0,39}$/.test(symbol))
    return { error: "Enter a symbol of up to 40 characters." } as const;
  if (fields.direction !== "long" && fields.direction !== "short") return { error: "Choose Long or Short." } as const;
  const currency = CURRENCIES.find((code) => code === fields.currency);
  if (!currency) return { error: "Choose the trade’s P&L currency." } as const;

  const openedAt = localTime(fields.openedAt);
  const closedAt = localTime(fields.closedAt);
  if (!openedAt || !closedAt || closedAt < openedAt)
    return { error: "Enter valid entry and exit times, with the exit at or after entry." } as const;

  const quantity = parseDecimal(fields.quantity);
  const entry = parseDecimal(fields.entryAvg);
  const exit = parseDecimal(fields.exitAvg);
  if (!quantity || quantity === "0" || !entry || entry === "0" || !exit || exit === "0") {
    return { error: "Quantity, entry price and exit price must be positive decimals." } as const;
  }
  const feeText = fields.fees.trim();
  const feeAmount = parseDecimal(feeText.replace(/^-/, "") || "0");
  if (feeAmount === null || feeText === "-")
    return { error: "Enter a decimal fee. Use a negative value for a rebate." } as const;
  const fees = feeAmount !== "0" && feeText.startsWith("-") ? "-" + feeAmount : feeAmount;
  const gross = mulDec(fields.direction === "long" ? subDec(exit, entry) : subDec(entry, exit), quantity);
  return {
    values: [
      symbol,
      fields.direction,
      openedAt,
      closedAt,
      quantity,
      entry,
      exit,
      fees,
      gross,
      subDec(gross, fees),
      currency,
    ],
  } as const;
}

export async function saveManualTrade(
  db: Db,
  owner: number,
  values: NonNullable<ReturnType<typeof parseManual>["values"]>,
  id: string | null,
) {
  const args = [owner, ...values];
  const {
    rows: [row],
  } = id
    ? await db.query<{ id: string }>(
        `UPDATE journal_trades SET symbol = $2, direction = $3, opened_at = $4, closed_at = $5,
          quantity = $6, closed_quantity = $6, entry_avg = $7, exit_avg = $8, fees = $9,
          gross_pnl = $10, net_pnl = $11, pnl_currency = $12
        WHERE user_id = $1 AND id = $13 AND source = 'manual' RETURNING id`,
        [...args, id],
      )
    : await db.query<{ id: string }>(
        `INSERT INTO journal_trades (user_id, source, symbol, direction, opened_at, closed_at, quantity,
        closed_quantity, open_quantity, entry_avg, exit_avg, fees, gross_pnl, net_pnl, pnl_currency)
       VALUES ($1, 'manual', $2, $3, $4, $5, $6, $6, 0, $7, $8, $9, $10, $11, $12) RETURNING id`,
        args,
      );
  return row?.id ?? null;
}

export async function deleteManualTrade(db: Db, owner: number, id: string): Promise<boolean> {
  const { rowCount } = await db.query(
    "DELETE FROM journal_trades WHERE user_id = $1 AND id = $2 AND source = 'manual'",
    [owner, id],
  );
  return rowCount === 1;
}
