/** An inline message: info, success, warning or error. Errors are announced (role="alert"). */
import type { ReactNode } from "react";
import Icon from "./Icon";
import s from "./ui.module.css";

export default function Notice({ tone = "info", children }: { tone?: "info" | "good" | "warn" | "bad"; children: ReactNode }) {
  return (
    <p className={`${s.notice} ${s[`notice-${tone}`]}`} role={tone === "bad" ? "alert" : "status"}>
      <Icon name={tone === "bad" || tone === "warn" ? "alert" : "info"} size={16} />
      <span>{children}</span>
    </p>
  );
}
