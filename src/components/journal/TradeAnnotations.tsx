"use client";

import { startTransition, useActionState } from "react";
import Button from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import Notice from "@/components/ui/Notice";
import { ANNOTATION_LIMITS, MISTAKES } from "@/lib/journal/annotations";
import { saveAnnotationsAction } from "@/server/journal/actions";
import type { TradeDetail } from "@/server/journal/store";
import s from "./journal.module.css";

type Values = Pick<
  TradeDetail,
  "id" | "notes" | "setup" | "tags" | "rating" | "mistakes" | "plannedStop" | "plannedTarget"
>;

export default function TradeAnnotations({ trade }: { trade: Values }) {
  const [state, save, pending] = useActionState(saveAnnotationsAction, {});
  const mistakes = [...new Set([...MISTAKES, ...trade.mistakes])];

  return (
    <form
      action={save}
      className={s.formGrid}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => save(data));
      }}
    >
      <input type="hidden" name="id" value={trade.id} />
      <div className={s.formRow}>
        <Field label="Setup">
          <Input name="setup" defaultValue={trade.setup ?? ""} maxLength={ANNOTATION_LIMITS.setup} />
        </Field>
        <Field label="Rating">
          <Select name="rating" defaultValue={trade.rating ?? ""}>
            <option value="">Unrated</option>
            {[1, 2, 3, 4, 5].map((rating) => (
              <option key={rating} value={rating}>
                {rating} / 5
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Tags" hint="Separate tags with commas.">
        <Input
          name="tags"
          defaultValue={trade.tags.join(", ")}
          maxLength={ANNOTATION_LIMITS.tags * (ANNOTATION_LIMITS.tag + 2)}
        />
      </Field>
      <div className={s.formRow}>
        <Field label="Planned stop">
          <Input
            name="plannedStop"
            inputMode="decimal"
            defaultValue={trade.plannedStop ?? ""}
            maxLength={ANNOTATION_LIMITS.prices}
          />
        </Field>
        <Field label="Planned target">
          <Input
            name="plannedTarget"
            inputMode="decimal"
            defaultValue={trade.plannedTarget ?? ""}
            maxLength={ANNOTATION_LIMITS.prices}
          />
        </Field>
      </div>
      <fieldset className={s.checklist}>
        <legend>Mistakes</legend>
        {mistakes.map((item) => (
          <label key={item}>
            <input type="checkbox" name="mistakes" value={item} defaultChecked={trade.mistakes.includes(item)} />
            {item}
          </label>
        ))}
      </fieldset>
      <Field label="Notes">
        <textarea
          name="notes"
          className={s.notesInput}
          rows={5}
          maxLength={ANNOTATION_LIMITS.notes}
          defaultValue={trade.notes ?? ""}
        />
      </Field>
      {state.error && <Notice tone="bad">{state.error}</Notice>}
      {state.saved && <Notice tone="good">Annotations saved.</Notice>}
      <div>
        <Button type="submit" busy={pending}>
          Save annotations
        </Button>
      </div>
    </form>
  );
}
