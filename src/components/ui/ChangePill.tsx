/** A change in percent, green with ▲ when up and red with ▼ when down. */
import { direction, formatPct } from "@/lib/format/numbers";
import s from "./ui.module.css";

export default function ChangePill({ value, decimals = 2, plain, label }: { value: number; decimals?: number; plain?: boolean; label?: string }) {
  const dir = direction(Number(value.toFixed(decimals)));
  const words = dir === "up" ? "up" : dir === "down" ? "down" : "unchanged";
  return (
    <span className={`${s.pill} ${s[dir]} ${plain ? s.pillPlain : ""}`} aria-label={`${label ? `${label} ` : ""}${words} ${formatPct(Math.abs(value), decimals).replace("+", "")}`}>
      {dir !== "flat" ? (
        <span className={s.arrow} aria-hidden="true">
          {dir === "up" ? "▲" : "▼"}
        </span>
      ) : null}
      <span aria-hidden="true">{formatPct(value, decimals)}</span>
    </span>
  );
}
