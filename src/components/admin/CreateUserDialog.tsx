"use client";
/** "Create user": name, email, role and a temporary password (generated when left blank). */
import { useActionState, useState } from "react";
import Button from "@/components/ui/Button";
import Dialog, { dialogActionsClass } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import Notice from "@/components/ui/Notice";
import { createUserAction, type ActionResult } from "@/server/auth/adminActions";
import IssuedPassword from "./IssuedPassword";
import s from "./admin.module.css";

function CreateUser({ onDone, minLength }: { onDone: () => void; minLength: number }) {
  const [state, run, pending] = useActionState<ActionResult, FormData>(createUserAction, {});
  if (state.issued) {
    return (
      <Dialog open onClose={onDone} title="Account created">
        {state.message ? <Notice tone="good">{state.message}</Notice> : null}
        <IssuedPassword email={state.issued.email} password={state.issued.password} />
        <div className={dialogActionsClass}>
          <Button onClick={onDone} autoFocus>
            Done
          </Button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog open onClose={onDone} title="Create user">
      <form action={run} className={s.form}>
        <Field label="Name">
          <Input name="name" required maxLength={100} autoComplete="off" autoFocus />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" required autoComplete="off" spellCheck={false} />
        </Field>
        <Field label="Role">
          <Select name="role" defaultValue="trader">
            <option value="trader">Trader: dashboard and chart</option>
            <option value="admin">Admin: also manages accounts</option>
          </Select>
        </Field>
        <Field label="Temporary password" hint="They must replace it with their own when they first sign in.">
          <Input name="password" type="text" minLength={minLength} autoComplete="new-password" spellCheck={false} placeholder="Leave blank to generate one" />
        </Field>
        {state.error ? <Notice tone="bad">{state.error}</Notice> : null}
        <div className={dialogActionsClass}>
          <Button variant="secondary" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" busy={pending}>
            {pending ? "Creating…" : "Create user"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function CreateUserDialog({ minLength }: { minLength: number }) {
  // A new key on every opening gives a fresh, empty form
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        icon="plus"
        onClick={() => {
          setRound((r) => r + 1);
          setOpen(true);
        }}
      >
        Create user
      </Button>
      {open ? <CreateUser key={round} minLength={minLength} onDone={() => setOpen(false)} /> : null}
    </>
  );
}
