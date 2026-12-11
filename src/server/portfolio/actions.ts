"use server";
/**
 * Server Actions for the user's own transactions. The user always comes from the session; the
 * transaction id in a form can only name one of theirs (the store filters by user).
 */
import { refresh } from "next/cache";
import { coinByPair } from "@/lib/crypto/coins";
import { parseTrade } from "@/lib/portfolio/validate";
import { authDb, requireUser } from "@/server/auth/dal";
import { deleteTrade, HoldingsRuleError, saveTrade } from "./store";

export interface TradeResult {
  error?: string;
  message?: string;
  saved?: boolean;
}

const FIELDS = ["symbol", "side", "quantity", "price", "fee", "executedAt", "note"] as const;

function tradeId(form: FormData): number | undefined | null {
  const raw = String(form.get("tradeId") ?? "");
  if (!raw) return undefined;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function saveTradeAction(_prev: TradeResult, form: FormData): Promise<TradeResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return { error: "This server has no database configured." };
  const id = tradeId(form);
  if (id === null) return { error: "That transaction no longer exists." };
  const parsed = parseTrade(Object.fromEntries(FIELDS.map((f) => [f, String(form.get(f) ?? "")])));
  if ("error" in parsed) return { error: parsed.error };
  try {
    const t = await saveTrade(db, user.id, parsed.input, id);
    refresh();
    const coin = coinByPair(t.symbol)?.symbol ?? t.symbol;
    return { saved: true, message: `${id ? "Updated" : "Added"}: ${t.side} ${t.quantity} ${coin}.` };
  } catch (err) {
    if (err instanceof HoldingsRuleError) return { error: err.message };
    throw err;
  }
}

export async function deleteTradeAction(_prev: TradeResult, form: FormData): Promise<TradeResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return { error: "This server has no database configured." };
  const id = tradeId(form);
  if (!id) return { error: "That transaction no longer exists." };
  try {
    await deleteTrade(db, user.id, id);
    refresh();
    return { saved: true, message: "Transaction deleted." };
  } catch (err) {
    if (err instanceof HoldingsRuleError) return { error: err.message };
    throw err;
  }
}
