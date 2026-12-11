/** A small uppercase label: roles, statuses, categories. */
import type { ReactNode } from "react";
import s from "./ui.module.css";

export type Tone = "neutral" | "brand" | "good" | "warn" | "bad";

export default function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={`${s.badge} ${tone === "neutral" ? "" : s[`tone-${tone}`]} ${className ?? ""}`}>{children}</span>;
}
