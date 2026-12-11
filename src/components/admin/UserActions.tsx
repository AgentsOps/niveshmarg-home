"use client";
/** The ⋯ menu on a row of /admin/users: each item opens a dialog that confirms and runs it. */
import { useState } from "react";
import { changeRoleAction, resetPasswordAction, revokeSessionsAction, setDisabledAction } from "@/server/auth/adminActions";
import ActionDialog from "./ActionDialog";
import Icon from "@/components/ui/Icon";
import Menu from "@/components/ui/Menu";
import btn from "@/components/ui/ui.module.css";

export interface RowUser {
  id: number;
  name: string;
  email: string;
  role: "admin" | "trader";
  disabled: boolean;
  sessions: number;
}

type Kind = "role" | "reset" | "revoke" | "disable" | "enable";

export default function UserActions({ user, self }: { user: RowUser; self: boolean }) {
  const [open, setOpen] = useState<Kind | null>(null);
  const id = String(user.id);
  const toRole = user.role === "admin" ? "trader" : "admin";

  const items: { kind: Kind; label: string; danger?: boolean }[] = self
    ? [{ kind: "revoke", label: "Sign out my other browsers" }]
    : [
        { kind: "role", label: user.role === "admin" ? "Make trader" : "Make admin" },
        { kind: "reset", label: "Reset password" },
        { kind: "revoke", label: "Sign out everywhere" },
        user.disabled ? { kind: "enable", label: "Enable account" } : { kind: "disable", label: "Disable account", danger: true },
      ];

  return (
    <>
      <Menu
        label={`Actions for ${user.email}`}
        className={`${btn.iconBtn} ${btn.iconBtnPlain}`}
        items={items.map((item) => ({ label: item.label, danger: item.danger, onSelect: () => setOpen(item.kind) }))}
      >
        <Icon name="more" size={18} />
      </Menu>

      {open === "role" ? (
        <ActionDialog
          action={changeRoleAction}
          fields={{ userId: id, role: toRole }}
          title={toRole === "admin" ? `Make ${user.name} an admin?` : `Make ${user.name} a trader?`}
          text={
            toRole === "admin"
              ? "Admins can create accounts, change roles, reset passwords and disable accounts, including yours."
              : "They keep the dashboard and chart but lose user management. It applies from their next click."
          }
          confirmLabel={toRole === "admin" ? "Make admin" : "Make trader"}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === "reset" ? (
        <ActionDialog
          action={resetPasswordAction}
          fields={{ userId: id }}
          title={`Reset ${user.name}'s password?`}
          text="They are signed out everywhere and get a new temporary password, which you pass on. They choose their own at next sign-in."
          confirmLabel="Reset password"
          danger
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === "revoke" ? (
        <ActionDialog
          action={revokeSessionsAction}
          fields={{ userId: id }}
          title={self ? "Sign out your other browsers?" : `Sign ${user.name} out everywhere?`}
          text={
            self
              ? "Every browser signed in to your account except this one is signed out."
              : `Every browser signed in as ${user.email} is signed out (${user.sessions} now). Their password stays the same.`
          }
          confirmLabel="Sign out"
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === "disable" ? (
        <ActionDialog
          action={setDisabledAction}
          fields={{ userId: id, disabled: "true" }}
          title={`Disable ${user.name}?`}
          text="They are signed out at once and can't sign in until an admin enables the account. Their data stays."
          confirmLabel="Disable"
          danger
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === "enable" ? (
        <ActionDialog
          action={setDisabledAction}
          fields={{ userId: id, disabled: "false" }}
          title={`Enable ${user.name}?`}
          text="They can sign in again with their current password."
          confirmLabel="Enable"
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}
