"use client";
/**
 * A modal that confirms one account action, runs it as a Server Action, and shows the outcome
 * (a message, a refusal, or a temporary password) in place.
 */
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { ActionResult } from "@/server/auth/adminActions";
import styles from "@/components/app/app.module.css";
import IssuedPassword from "./IssuedPassword";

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
  const ref = useRef<HTMLDialogElement>(null);
  const [state, run, pending] = useActionState<ActionResult, FormData>(action, {});
  const done = Boolean(state.message || state.issued);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog ref={ref} className={styles.dialog} onClose={onClose} aria-labelledby="action-title">
      <form action={run} className={styles.dialogBody}>
        <h2 id="action-title" className={styles.dialogTitle}>
          {title}
        </h2>
        {Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        {done ? null : <p className={styles.dialogText}>{text}</p>}
        {state.error ? (
          <p className={styles.error} role="alert">
            {state.error}
          </p>
        ) : null}
        {state.message ? (
          <p className={styles.success} role="status">
            {state.message}
          </p>
        ) : null}
        {state.issued ? <IssuedPassword email={state.issued.email} password={state.issued.password} /> : null}
        <div className={styles.dialogActions}>
          {done ? (
            <button type="button" className={styles.btn} onClick={() => ref.current?.close()} autoFocus>
              Done
            </button>
          ) : (
            <>
              <button type="button" className={styles.btnSecondary} onClick={() => ref.current?.close()}>
                Cancel
              </button>
              <button type="submit" className={danger ? styles.btnDanger : styles.btn} disabled={pending}>
                {pending ? "Working…" : confirmLabel}
              </button>
            </>
          )}
        </div>
      </form>
    </dialog>
  );
}
