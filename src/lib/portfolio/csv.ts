/** Transactions as CSV, for the export on the Transactions page. */
import { coinByPair } from "@/lib/crypto/coins";
import type { Trade } from "./positions";

/** Quotes a cell; a text cell starting with = + - @ gets a ' so a spreadsheet can't run it as a formula. */
export function csvCell(value: string | number | null): string {
  if (value === null) return "";
  let s = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const CSV_HEADER = ["Date (UTC)", "Coin", "Pair", "Side", "Quantity", "Price (USD)", "Fee (USD)", "Total (USD)", "Note"];

export function tradesCsv(trades: Trade[]): string {
  const rows = trades.map((t) => {
    const gross = Number(t.quantity) * t.price;
    const total = t.side === "buy" ? gross + t.fee : gross - t.fee;
    return [new Date(t.executedAt).toISOString(), coinByPair(t.symbol)?.symbol ?? t.symbol, t.symbol, t.side, t.quantity, t.price, t.fee, Number(total.toFixed(8)), t.note];
  });
  // \r\n and a BOM so Excel reads it as UTF-8 rows
  return "﻿" + [CSV_HEADER, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
