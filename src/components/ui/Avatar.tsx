/** Initials on a colour picked from the name, so each person keeps the same colour. */
import s from "./ui.module.css";

const COLOURS = ["#4f46e5", "#0f7a45", "#b45309", "#0369a1", "#be185d", "#6d28d9", "#334155"];

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function avatarColour(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLOURS[h % COLOURS.length];
}

export default function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <span className={s.avatar} style={{ width: size, height: size, background: avatarColour(name), fontSize: Math.round(size * 0.38) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
