/** Form fields: a label with hint and error around an Input, Select or PasswordInput. */
import { type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import s from "./ui.module.css";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className={s.field}>
      <span className={s.label}>{label}</span>
      {children}
      {error ? <span className={s.fieldError}>{error}</span> : hint ? <span className={s.hint}>{hint}</span> : null}
    </label>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${s.input} ${className ?? ""}`} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`${s.input} ${s.select} ${className ?? ""}`} {...rest}>
      {children}
    </select>
  );
}

