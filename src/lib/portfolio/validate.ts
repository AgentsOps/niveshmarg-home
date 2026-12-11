/** Checks a transaction typed into the dialog. Runs on the server (authoritative) and the client. */
import { coinByPair } from "@/lib/crypto/coins";
import { parseDecimal } from "./decimal";
import type { Side } from "./positions";

export interface TradeInput {
  symbol: string;
  side: Side;
  quantity: string;
  price: string;
  fee: string;
  executedAt: number;
  note: string | null;
}

export const NOTE_MAX = 200;
/** Bitcoin's first block: nothing on the list traded before it. */
export const EARLIEST = Date.UTC(2009, 0, 3);
/** A trade may be a few minutes "in the future" to allow for a clock that runs fast. */
export const FUTURE_SLACK_MS = 5 * 60_000;
const MAX_AMOUNT = 1e12;

export function parseTrade(fields: Record<string, string | undefined>, now = Date.now()): { input: TradeInput } | { error: string } {
  const symbol = String(fields.symbol ?? "").toUpperCase();
  if (!coinByPair(symbol)) return { error: "Choose a coin from the list." };
  const side = fields.side;
  if (side !== "buy" && side !== "sell") return { error: "Choose buy or sell." };

  const quantity = parseDecimal(fields.quantity ?? "");
  if (!quantity || Number(quantity) <= 0) return { error: "Enter a quantity above zero, with up to 18 decimals." };
  if (Number(quantity) > MAX_AMOUNT) return { error: "That quantity is too large." };
  const price = parseDecimal(fields.price ?? "");
  if (!price || Number(price) <= 0) return { error: "Enter a price above zero, in US dollars per coin." };
  if (Number(price) > MAX_AMOUNT) return { error: "That price is too large." };
  const fee = (fields.fee ?? "").trim() === "" ? "0" : parseDecimal(fields.fee ?? "");
  if (fee === null) return { error: "Enter the fee in US dollars, or leave it empty." };
  if (Number(fee) > MAX_AMOUNT) return { error: "That fee is too large." };

  const executedAt = Date.parse(fields.executedAt ?? "");
  if (!Number.isFinite(executedAt)) return { error: "Enter the date and time of the trade." };
  if (executedAt > now + FUTURE_SLACK_MS) return { error: "The date can't be in the future." };
  if (executedAt < EARLIEST) return { error: "The date is too early." };

  const note = (fields.note ?? "").trim();
  if (note.length > NOTE_MAX) return { error: `Keep the note to ${NOTE_MAX} characters.` };
  return { input: { symbol, side, quantity, price, fee, executedAt, note: note || null } };
}
