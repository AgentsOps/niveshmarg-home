"use client";

import { startTransition, useActionState } from "react";
import Button, { ButtonLink } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import Notice from "@/components/ui/Notice";
import { JOURNAL_PATH } from "@/lib/journal/filters";
import { CURRENCIES } from "@/lib/journal/trades";
import { deleteManualAction, saveManualAction } from "@/server/journal/actions";
import type { ManualFields } from "@/server/journal/manual";
import s from "./journal.module.css";

export default function ManualTradeForm({
  id,
  initial,
  onCancel,
}: {
  id?: string;
  initial?: Partial<ManualFields>;
  onCancel?: () => void;
}) {
  const [state, save, pending] = useActionState(saveManualAction, {});
  const fields = state.fields ?? initial;
  return (
    <form
      action={save}
      onSubmit={(event) => {
        // Preserve the user's inputs when the server returns a validation error.
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(() => save(form));
      }}
    >
      {id && <input type="hidden" name="id" value={id} />}
      <div className={s.formGrid}>
        <div className={s.formRow}>
          <Field label="Symbol">
            <Input name="symbol" placeholder="BTCUSDT" defaultValue={fields?.symbol} maxLength={40} required />
          </Field>
          <Field label="Direction">
            <Select name="direction" defaultValue={fields?.direction ?? "long"}>
              <option value="long">Long</option>
              <option value="short">Short</option>
            </Select>
          </Field>
        </div>
        <div className={`${s.formRow} ${s.formDates}`}>
          <Field label="Entry time (IST)">
            <Input name="openedAt" type="datetime-local" step={1} defaultValue={fields?.openedAt} required />
          </Field>
          <Field label="Exit time (IST)">
            <Input name="closedAt" type="datetime-local" step={1} defaultValue={fields?.closedAt} required />
          </Field>
        </div>
        <div className={s.formRow}>
          <Field label="Entry price">
            <Input name="entryAvg" inputMode="decimal" defaultValue={fields?.entryAvg} maxLength={60} required />
          </Field>
          <Field label="Exit price">
            <Input name="exitAvg" inputMode="decimal" defaultValue={fields?.exitAvg} maxLength={60} required />
          </Field>
        </div>
        <div className={`${s.formRow} ${s.formAmounts}`}>
          <Field label="Quantity">
            <Input name="quantity" inputMode="decimal" defaultValue={fields?.quantity} maxLength={60} required />
          </Field>
          <Field label="Fees" hint="Use a negative amount for a rebate.">
            <Input name="fees" inputMode="decimal" defaultValue={fields?.fees ?? "0"} maxLength={60} />
          </Field>
          <Field label="Currency">
            <Select name="currency" defaultValue={fields?.currency ?? "USDT"}>
              {CURRENCIES.map((code) => (
                <option key={code}>{code}</option>
              ))}
            </Select>
          </Field>
        </div>
      </div>
      {state.error && <Notice tone="bad">{state.error}</Notice>}
      <div className={s.actions}>
        <Button type="submit" busy={pending}>
          {id ? "Save changes" : "Add trade"}
        </Button>
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        ) : !id ? (
          <ButtonLink href={JOURNAL_PATH} variant="secondary">
            Cancel
          </ButtonLink>
        ) : null}
      </div>
    </form>
  );
}

export function DeleteManualTrade({ id }: { id: string }) {
  const [state, remove, pending] = useActionState(deleteManualAction, {});
  return (
    <details className={s.delete}>
      <summary>Delete trade</summary>
      <form action={remove}>
        <input type="hidden" name="id" value={id} />
        <p>Permanently delete this manual trade?</p>
        {state.error && <Notice tone="bad">{state.error}</Notice>}
        <Button type="submit" variant="danger" busy={pending}>
          Delete manual trade
        </Button>
      </form>
    </details>
  );
}
