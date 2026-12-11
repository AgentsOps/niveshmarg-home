"use client";
import { useActionState } from "react";
import Button from "@/components/ui/Button";
import Notice from "@/components/ui/Notice";
import { signOutOthersAction, type ActionResult } from "@/server/auth/adminActions";

/** Signs the account out of every browser but this one. */
export default function SignOutOthers({ others }: { others: number }) {
  const [state, run, pending] = useActionState<ActionResult>(signOutOthersAction, {});
  return (
    <form action={run} style={{ display: "grid", gap: 12, justifyItems: "start" }}>
      {state.message ? <Notice tone="good">{state.message}</Notice> : null}
      {state.error ? <Notice tone="bad">{state.error}</Notice> : null}
      <Button type="submit" variant="secondary" icon="logout" busy={pending} disabled={others === 0}>
        {pending ? "Signing out…" : "Sign out other browsers"}
      </Button>
    </form>
  );
}
