"use client";
/**
 * Add or edit a transaction: coin, buy or sell, quantity, price, fee, date and time, note.
 * The price follows the coin and the date (the live price, or that minute's close for a past
 * time) until the user types one. For a sell it shows what was held at that time. The server
 * checks everything again (validate.ts, and no oversell anywhere in the history).
 */
import { useActionState, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Dialog, { dialogActionsClass } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import Notice from "@/components/ui/Notice";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { COINS, coinByPair } from "@/lib/crypto/coins";
import { formatPrice, formatQuantity } from "@/lib/format/numbers";
import { heldAt, type Side, type Trade } from "@/lib/portfolio/positions";
import { NOTE_MAX } from "@/lib/portfolio/validate";
import { saveTradeAction, type TradeResult } from "@/server/portfolio/actions";
import s from "./portfolio.module.css";

const pad = (n: number) => String(n).padStart(2, "0");

/** Epoch ms as a datetime-local value, in the browser's time zone. */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type PriceNote = "live" | "past" | "loading" | "missing" | "typed";

export default function TransactionDialog({
  trades,
  prices,
  editing,
  defaultSymbol,
  onClose,
}: {
  /** The user's trades, for "held at that time". */
  trades: Trade[];
  /** Live prices by pair, from the page. */
  prices: Record<string, number>;
  editing?: Trade;
  defaultSymbol?: string;
  onClose: () => void;
}) {
  const [symbol, setSymbol] = useState(editing?.symbol ?? defaultSymbol ?? COINS[0].pair);
  const [side, setSide] = useState<Side>(editing?.side ?? "buy");
  const [quantity, setQuantity] = useState(editing?.quantity ?? "");
  const [when, setWhen] = useState(() => toLocalInput(editing?.executedAt ?? Date.now()));
  const [price, setPrice] = useState(() => (editing ? String(editing.price) : prices[symbol] ? String(prices[symbol]) : ""));
  const [priceNote, setPriceNote] = useState<PriceNote>(editing ? "typed" : prices[symbol] ? "live" : "missing");
  const [fee, setFee] = useState(editing && editing.fee ? String(editing.fee) : "");
  const asked = useRef(0);
  // the latest time the date field offers (the server allows a few minutes of clock difference)
  const [latest] = useState(() => toLocalInput(Date.now() + 5 * 60_000));

  const [state, run, pending] = useActionState<TradeResult, FormData>(async (prev, form) => {
    // the date and time are the browser's local time; the server gets the instant
    const at = new Date(String(form.get("when") ?? ""));
    form.set("executedAt", Number.isFinite(at.getTime()) ? at.toISOString() : "");
    const result = await saveTradeAction(prev, form);
    if (result.saved) onClose();
    return result;
  }, {});

  /** Price for the coin at that time, unless the user typed one. */
  const follow = async (pair: string, local: string) => {
    if (priceNote === "typed") return;
    const at = new Date(local).getTime();
    if (!Number.isFinite(at)) return;
    const ask = ++asked.current;
    if (Date.now() - at < 120_000 && prices[pair]) {
      setPrice(String(prices[pair]));
      setPriceNote("live");
      return;
    }
    setPriceNote("loading");
    try {
      const resp = await fetch(`/api/dashboard/price?symbol=${pair}&at=${at}`);
      const body = (await resp.json()) as { price?: number; live?: boolean };
      if (ask !== asked.current) return;
      if (resp.ok && body.price) {
        setPrice(String(body.price));
        setPriceNote(body.live ? "live" : "past");
      } else setPriceNote("missing");
    } catch {
      if (ask === asked.current) setPriceNote("missing");
    }
  };

  const at = new Date(when).getTime();
  const held = Number.isFinite(at) ? heldAt(trades, symbol, at, editing?.id) : "0";
  const coin = coinByPair(symbol);
  const q = Number(quantity.replace(/,/g, ""));
  const p = Number(price.replace(/,/g, ""));
  const f = Number(fee.replace(/,/g, "")) || 0;
  const total = q > 0 && p > 0 ? q * p + (side === "buy" ? f : -f) : null;

  return (
    <Dialog open onClose={onClose} title={editing ? "Edit transaction" : "Add transaction"} wide>
      <form action={run} className={s.form}>
        {editing ? <input type="hidden" name="tradeId" value={editing.id} /> : null}
        <input type="hidden" name="side" value={side} />
        <div className={s.formRow}>
          <Field label="Coin">
            <Select
              name="symbol"
              value={symbol}
              onChange={(e) => {
                setSymbol(e.target.value);
                void follow(e.target.value, when);
              }}
            >
              {COINS.map((c) => (
                <option key={c.pair} value={c.pair}>
                  {c.name} ({c.symbol})
                </option>
              ))}
            </Select>
          </Field>
          <div className={s.sideField}>
            <span className={s.label}>
              Type
            </span>
            <SegmentedControl
              label="Buy or sell"
              value={side}
              onChange={setSide}
              options={[
                { value: "buy", label: "Buy" },
                { value: "sell", label: "Sell" },
              ]}
            />
          </div>
        </div>
        <div className={s.formRow}>
          <Field label={`Quantity${coin ? ` (${coin.symbol})` : ""}`} hint={side === "sell" ? `You held ${formatQuantity(held, 18)} ${coin?.symbol ?? ""} then.` : "Up to 18 decimals."}>
            <Input name="quantity" inputMode="decimal" autoComplete="off" required value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="0.00" autoFocus />
          </Field>
          <Field
            label="Price per coin (USD)"
            hint={
              priceNote === "live"
                ? "Live price. Change it to what you paid."
                : priceNote === "past"
                  ? "That minute's close on Binance."
                  : priceNote === "loading"
                    ? "Looking up the price…"
                    : priceNote === "missing"
                      ? "Enter the price."
                      : "As you entered it."
            }
          >
            <Input
              name="price"
              inputMode="decimal"
              autoComplete="off"
              required
              value={price}
              onChange={(e) => {
                setPrice(e.target.value);
                setPriceNote("typed");
              }}
            />
          </Field>
        </div>
        {side === "sell" && Number(held) > 0 ? (
          <div>
            <Button size="sm" variant="ghost" onClick={() => setQuantity(held)}>
              Sell all ({formatQuantity(held)} {coin?.symbol})
            </Button>
          </div>
        ) : null}
        <div className={s.formRow}>
          <Field label="Date and time" hint="Your local time.">
            <Input
              name="when"
              type="datetime-local"
              required
              value={when}
              max={latest}
              onChange={(e) => {
                setWhen(e.target.value);
                void follow(symbol, e.target.value);
              }}
            />
          </Field>
          <Field label="Fee (USD)" hint="Optional.">
            <Input name="fee" inputMode="decimal" autoComplete="off" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="0.00" />
          </Field>
        </div>
        <Field label="Note" hint="Optional.">
          <Input name="note" maxLength={NOTE_MAX} defaultValue={editing?.note ?? ""} autoComplete="off" />
        </Field>
        <p className={s.total} aria-live="polite">
          {total !== null ? (
            <>
              {side === "buy" ? "You pay" : "You receive"} <strong>{formatPrice(total, { decimals: 2 })}</strong>
            </>
          ) : (
            "Enter a quantity and price to see the total."
          )}
        </p>
        {state.error ? <Notice tone="bad">{state.error}</Notice> : null}
        <div className={dialogActionsClass}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant={side === "buy" ? "accent" : "primary"} busy={pending}>
            {pending ? "Saving…" : editing ? "Save changes" : side === "buy" ? "Add buy" : "Add sell"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
