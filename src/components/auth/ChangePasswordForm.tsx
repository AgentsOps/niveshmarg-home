"use client";
import { useActionState } from "react";
import { changePassword, type FormState } from "@/server/auth/actions";
import styles from "./auth.module.css";

export default function ChangePasswordForm({ email, next, minLength }: { email: string; next: string | null; minLength: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword, {});
  return (
    <form action={action} className={styles.form}>
      {/* Lets password managers file the new password under the right account */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <label className={styles.field}>
        <span className={styles.label}>Current password</span>
        <input className={styles.input} type="password" name="current" autoComplete="current-password" required autoFocus />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>New password</span>
        <input className={styles.input} type="password" name="password" autoComplete="new-password" minLength={minLength} required />
        <span className={styles.hint}>At least {minLength} characters. A few unrelated words make a good one.</span>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Repeat the new password</span>
        <input className={styles.input} type="password" name="confirm" autoComplete="new-password" minLength={minLength} required />
      </label>
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button className={styles.button} type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
