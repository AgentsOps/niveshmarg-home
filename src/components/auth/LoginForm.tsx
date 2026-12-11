"use client";
import { useActionState } from "react";
import { login, type FormState } from "@/server/auth/actions";
import styles from "./auth.module.css";

export default function LoginForm({ next, disabledReason }: { next: string | null; disabledReason?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});
  return (
    <form action={action} className={styles.form} noValidate>
      {disabledReason ? <p className={styles.notice}>{disabledReason}</p> : null}
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <label className={styles.field}>
        <span className={styles.label}>Email</span>
        <input
          className={styles.input}
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={state.email}
          autoFocus
        />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Password</span>
        <input className={styles.input} type="password" name="password" autoComplete="current-password" required />
      </label>
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button className={styles.button} type="submit" disabled={pending || Boolean(disabledReason)}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
