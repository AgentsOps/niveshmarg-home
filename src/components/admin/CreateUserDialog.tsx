"use client";
/** "Create user": name, email, role and a temporary password (generated when left blank). */
import { useActionState, useRef, useState } from "react";
import { createUserAction, type ActionResult } from "@/server/auth/adminActions";
import styles from "@/components/app/app.module.css";
import IssuedPassword from "./IssuedPassword";

function CreateUserForm({ onDone, minLength }: { onDone: () => void; minLength: number }) {
  const [state, run, pending] = useActionState<ActionResult, FormData>(createUserAction, {});
  if (state.issued) {
    return (
      <div className={styles.dialogBody}>
        <h2 className={styles.dialogTitle}>Account created</h2>
        {state.message ? <p className={styles.success}>{state.message}</p> : null}
        <IssuedPassword email={state.issued.email} password={state.issued.password} />
        <div className={styles.dialogActions}>
          <button type="button" className={styles.btn} onClick={onDone} autoFocus>
            Done
          </button>
        </div>
      </div>
    );
  }
  return (
    <form action={run} className={styles.dialogBody}>
      <h2 className={styles.dialogTitle}>Create user</h2>
      <label className={styles.field}>
        <span className={styles.label}>Name</span>
        <input className={styles.input} name="name" required maxLength={100} autoComplete="off" autoFocus />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Email</span>
        <input className={styles.input} name="email" type="email" required autoComplete="off" spellCheck={false} />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Role</span>
        <select className={styles.select} name="role" defaultValue="trader">
          <option value="trader">Trader: dashboard and chart</option>
          <option value="admin">Admin: also manages accounts</option>
        </select>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Temporary password</span>
        <input className={styles.input} name="password" type="text" minLength={minLength} autoComplete="new-password" spellCheck={false} placeholder="Leave blank to generate one" />
        <span className={styles.hint}>They must replace it with their own when they first sign in.</span>
      </label>
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <div className={styles.dialogActions}>
        <button type="button" className={styles.btnSecondary} onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className={styles.btn} disabled={pending}>
          {pending ? "Creating…" : "Create user"}
        </button>
      </div>
    </form>
  );
}

export default function CreateUserDialog({ minLength }: { minLength: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  // A new key on every opening gives a fresh, empty form
  const [round, setRound] = useState(0);
  const open = () => {
    setRound((r) => r + 1);
    ref.current?.showModal();
  };
  return (
    <>
      <button type="button" className={styles.btn} onClick={open}>
        + Create user
      </button>
      <dialog ref={ref} className={styles.dialog} aria-label="Create user">
        {round > 0 ? <CreateUserForm key={round} minLength={minLength} onDone={() => ref.current?.close()} /> : null}
      </dialog>
    </>
  );
}
