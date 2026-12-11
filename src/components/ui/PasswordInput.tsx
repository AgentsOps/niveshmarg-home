"use client";
/** A password input with a show / hide button. */
import { useState, type InputHTMLAttributes } from "react";
import { IconButton } from "./Button";
import s from "./ui.module.css";

export default function PasswordInput({ className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <span className={s.passwordWrap}>
      <input className={`${s.input} ${className ?? ""}`} type={shown ? "text" : "password"} {...rest} />
      <IconButton
        className={s.passwordToggle}
        icon={shown ? "eyeOff" : "eye"}
        label={shown ? "Hide password" : "Show password"}
        size="sm"
        plain
        onClick={() => setShown((v) => !v)}
      />
    </span>
  );
}
