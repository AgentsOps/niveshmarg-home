/** Layout helpers: a responsive grid of cards, a list of rows, and label / value pairs. */
import type { CSSProperties, ReactNode } from "react";
import s from "./ui.module.css";

/** Columns that wrap: as many as fit at `min` pixels wide each. */
export function Grid({ min = 320, gap, children }: { min?: number; gap?: number; children: ReactNode }) {
  return (
    <div className={s.grid} style={{ "--grid-min": `${min}px`, gap } as CSSProperties}>
      {children}
    </div>
  );
}

/** A row of stat tiles: four across, two by two when narrower, one per row on a phone. */
export function StatGrid({ children }: { children: ReactNode }) {
  return (
    <div className={s.statWrap}>
      <div className={s.statGrid}>{children}</div>
    </div>
  );
}

/** Rows divided by rules, edge to edge inside a flush Card. */
export function List({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul className={s.list} aria-label={label}>
      {children}
    </ul>
  );
}

export function ListItem({ children, aside, tone }: { children: ReactNode; aside?: ReactNode; tone?: "bad" }) {
  return (
    <li className={s.listItem}>
      <span className={s.listMain} style={tone === "bad" ? { color: "var(--nm-down)" } : undefined}>
        {children}
      </span>
      {aside ? <span className={s.listAside}>{aside}</span> : null}
    </li>
  );
}

/** A secondary line under a list item's title. */
export function Muted({ children }: { children: ReactNode }) {
  return <span className={s.muted}>{children}</span>;
}

export function KeyValue({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className={s.kv}>
      {items.map(([k, v], i) => (
        <div key={i} className={s.kvRow}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A vertical stack with a gap, items aligned to the start. */
export function Stack({ gap = 14, children, align = "start" }: { gap?: number; children: ReactNode; align?: "start" | "stretch" }) {
  return <div style={{ display: "grid", gap, justifyItems: align }}>{children}</div>;
}
