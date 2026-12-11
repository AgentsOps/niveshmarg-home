"use client";
import { useActionState } from "react";
import { signOutOthersAction, type ActionResult } from "@/server/auth/adminActions";
import styles from "@/components/app/app.module.css";

/** Signs the account out of every browser but this one. */
export default function SignOutOthers({ others }: { others: number }) {
  const [state, run, pending] = useActionState<ActionResult>(signOutOthersAction, {});
  return (
    <form action={run} style={{ display: "grid", gap: 12, justifyItems: "start" }}>
      {state.message ? (
        <p className={styles.success} role="status">
          {state.message}
        </p>
      ) : null}
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className={styles.btnSecondary} disabled={pending || others === 0}>
        {pending ? "Signing out…" : "Sign out other browsers"}
      </button>
    </form>
  );
}
