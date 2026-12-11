/** How a whole splits into parts: a segmented bar, and a tile per part with its value and share. */
import type { ReactNode } from "react";
import s from "./parts.module.css";

export interface Slice {
  key: string;
  label: string;
  value: number;
  colour: string;
  icon?: ReactNode;
}

export function shares(slices: Slice[]): number[] {
  const total = slices.reduce((a, x) => a + Math.max(0, x.value), 0);
  return slices.map((x) => (total > 0 ? (Math.max(0, x.value) / total) * 100 : 0));
}

export function AllocationBar({ slices, label = "Allocation" }: { slices: Slice[]; label?: string }) {
  const pct = shares(slices);
  return (
    <div className={s.allocBar} role="img" aria-label={`${label}: ${slices.map((x, i) => `${x.label} ${pct[i].toFixed(1)}%`).join(", ")}`}>
      {slices.map((x, i) => (pct[i] > 0 ? <span key={x.key} style={{ width: `${pct[i]}%`, background: x.colour }} /> : null))}
    </div>
  );
}

export function AllocationTile({ slice, share, value }: { slice: Slice; share: number; value: ReactNode }) {
  return (
    <div className={s.allocTile}>
      <span className={s.allocIcon} style={{ background: `color-mix(in srgb, ${slice.colour} 14%, white)`, color: slice.colour }}>
        {slice.icon ?? <span className={s.allocDot} style={{ background: slice.colour }} />}
      </span>
      <span className={s.allocText}>
        <span className={s.allocTop}>
          <span className={s.allocLabel}>{slice.label}</span>
          <span className={s.allocShare}>{share.toFixed(1)}%</span>
        </span>
        <strong className={s.allocValue}>{value}</strong>
      </span>
    </div>
  );
}

/** Bar plus tiles, with values formatted by `format`. */
export default function Allocation({ slices, format, label }: { slices: Slice[]; format: (v: number) => string; label?: string }) {
  const pct = shares(slices);
  return (
    <div className={s.alloc}>
      <AllocationBar slices={slices} label={label} />
      <div className={s.allocTiles}>
        {slices.map((x, i) => (
          <AllocationTile key={x.key} slice={x} share={pct[i]} value={format(x.value)} />
        ))}
      </div>
    </div>
  );
}
