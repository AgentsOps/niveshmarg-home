"use client";
import { useState } from "react";
import { dialogTextClass } from "@/components/ui/Dialog";
import s from "./admin.module.css";

/** A temporary password, shown once with a Copy button, for the admin to pass on. */
export default function IssuedPassword({ email, password }: { email: string; password: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <p className={dialogTextClass}>
        Temporary password for <strong>{email}</strong>. It is shown only now: pass it on securely. They choose their own
        when they first sign in.
      </p>
      <div className={s.secret}>
        <code aria-label="Temporary password">{password}</code>
        <button type="button" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
