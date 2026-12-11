"use client";
/**
 * A modal that confirms one account action, runs it as a Server Action, and shows the outcome
 * (a message, a refusal, or a temporary password) in place.
 */
import { useActionState, type ReactNode } from "react";
import Button from "@/components/ui/Button";
import Dialog, { dialogActionsClass, dialogTextClass } from "@/components/ui/Dialog";
import Notice from "@/components/ui/Notice";
import type { ActionResult } from "@/server/auth/adminActions";
import IssuedPassword from "./IssuedPassword";
import s from "./admin.module.css";

export type AccountAction = (prev: ActionResult, form: FormData) => Promise<ActionResult>;

export default function ActionDialog({
  action,
  fields,
  title,
  text,
  confirmLabel,
  danger,
  onClose,
}: {
  action: AccountAction;
  fields: Record<string, string>;
  title: string;
  text: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onClose: () => void;
}) {
  const [state, run, pending] = useActionState<ActionResult, FormData>(action, {});
  const done = Boolean(state.message || state.issued);

  return (
    <Dialog open onClose={onClose} title={title}>
      <form action={run} className={s.form}>
        {Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        {done ? null : <p className={dialogTextClass}>{text}</p>}
        {state.error ? <Notice tone="bad">{state.error}</Notice> : null}
        {state.message ? <Notice tone="good">{state.message}</Notice> : null}
        {state.issued ? <IssuedPassword email={state.issued.email} password={state.issued.password} /> : null}
        <div className={dialogActionsClass}>
          {done ? (
            <Button onClick={onClose} autoFocus>
              Done
            </Button>
          ) : (
            <>
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant={danger ? "danger" : "primary"} busy={pending}>
                {pending ? "Working…" : confirmLabel}
              </Button>
            </>
          )}
        </div>
      </form>
    </Dialog>
  );
}
