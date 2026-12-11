"use client";
/** "Add transaction", and the ⋯ menu on a transaction (edit, delete). */
import { useActionState, useState } from "react";
import Button, { type ButtonVariant } from "@/components/ui/Button";
import Dialog, { dialogActionsClass } from "@/components/ui/Dialog";
import Icon from "@/components/ui/Icon";
import Menu from "@/components/ui/Menu";
import Notice from "@/components/ui/Notice";
import btn from "@/components/ui/ui.module.css";
import { coinByPair } from "@/lib/crypto/coins";
import { formatQuantity } from "@/lib/format/numbers";
import type { Trade } from "@/lib/portfolio/positions";
import { deleteTradeAction, type TradeResult } from "@/server/portfolio/actions";
import TransactionDialog from "./TransactionDialog";

export function AddTransactionButton({
  trades,
  prices,
  label = "Add transaction",
  variant = "accent",
  size,
}: {
  trades: Trade[];
  prices: Record<string, number>;
  label?: string;
  variant?: ButtonVariant;
  size?: "sm" | "md";
}) {
  // a new key each time gives a fresh form
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        icon="plus"
        variant={variant}
        size={size}
        onClick={() => {
          setRound((r) => r + 1);
          setOpen(true);
        }}
      >
        {label}
      </Button>
      {open ? <TransactionDialog key={round} trades={trades} prices={prices} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function DeleteDialog({ trade, onClose }: { trade: Trade; onClose: () => void }) {
  const [state, run, pending] = useActionState<TradeResult, FormData>(async (prev, form) => {
    const result = await deleteTradeAction(prev, form);
    if (result.saved) onClose();
    return result;
  }, {});
  const coin = coinByPair(trade.symbol)?.symbol ?? trade.symbol;
  return (
    <Dialog
      open
      onClose={onClose}
      title="Delete this transaction?"
      description={`The ${trade.side} of ${formatQuantity(trade.quantity)} ${coin} goes, and your holdings and returns are worked out again without it. This can't be undone.`}
    >
      <form action={run}>
        <input type="hidden" name="tradeId" value={trade.id} />
        {state.error ? <Notice tone="bad">{state.error}</Notice> : null}
        <div className={dialogActionsClass} style={{ marginTop: state.error ? 16 : 0 }}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" busy={pending}>
            {pending ? "Deleting…" : "Delete"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function TransactionActions({ trade, trades, prices }: { trade: Trade; trades: Trade[]; prices: Record<string, number> }) {
  const [open, setOpen] = useState<"edit" | "delete" | null>(null);
  const coin = coinByPair(trade.symbol)?.symbol ?? trade.symbol;
  return (
    <>
      <Menu
        label={`Actions for the ${trade.side} of ${formatQuantity(trade.quantity)} ${coin}`}
        className={`${btn.iconBtn} ${btn.iconBtnPlain}`}
        items={[
          { label: "Edit", icon: "transactions", onSelect: () => setOpen("edit") },
          { label: "Delete", icon: "close", danger: true, onSelect: () => setOpen("delete") },
        ]}
      >
        <Icon name="more" size={18} />
      </Menu>
      {open === "edit" ? <TransactionDialog trades={trades} prices={prices} editing={trade} onClose={() => setOpen(null)} /> : null}
      {open === "delete" ? <DeleteDialog trade={trade} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
