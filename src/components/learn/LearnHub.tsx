"use client";

import { useState, type ReactNode } from "react";
import s from "@/components/learn/learn.module.css";

export type HubItem = {
  slug: string;
  category: string;
  bias: string;
  /** Lower-cased name, aliases and summary, for search. */
  text: string;
  card: ReactNode;
};

const TYPES: [value: string, label: string][] = [
  ["all", "All"],
  ["chart-patterns", "Chart"],
  ["candlestick-patterns", "Candlestick"],
  ["smart-money-concepts", "SMC"],
  ["harmonic-patterns", "Harmonic"],
  ["wyckoff", "Wyckoff"],
  ["elliott-wave", "Elliott"],
  ["gap-patterns", "Gaps"],
  ["price-action", "Price action"],
];

const BIASES: [value: string, label: string][] = [
  ["all", "Any bias"],
  ["bullish", "Bullish"],
  ["bearish", "Bearish"],
];

/** Search and filters over pattern cards rendered on the server. */
export default function LearnHub({ items }: { items: HubItem[] }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [bias, setBias] = useState("all");

  const q = query.trim().toLowerCase();
  const shown = items.filter(
    (it) =>
      (type === "all" || it.category === type) &&
      // A "both" concept counts as bullish and as bearish.
      (bias === "all" || it.bias === bias || it.bias === "both") &&
      (!q || it.text.includes(q)),
  );

  const chip = (value: string, label: string, current: string, set: (v: string) => void) => (
    <button key={value} type="button" className={s.chip} aria-pressed={current === value} onClick={() => set(value)}>
      {label}
    </button>
  );

  return (
    <>
      <div className={s.search}>
        <span style={{ font: "500 15px/1 'JetBrains Mono',monospace", color: "var(--acc,#4f46e5)" }}>/</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search: double bottom, engulfing, order block…"
          aria-label="Search patterns"
        />
        <span className={s.count} aria-live="polite">
          {shown.length} {shown.length === 1 ? "pattern" : "patterns"}
        </span>
      </div>
      <div className={s.chips}>
        {TYPES.map(([v, l]) => chip(v, l, type, setType))}
        <span className={s.chipGap} aria-hidden />
        {BIASES.map(([v, l]) => chip(v, l, bias, setBias))}
      </div>
      <div className={s.section} style={{ textAlign: "left" }}>
        <div className={s.grid}>
          {shown.map((it) => (
            <div key={`${it.category}/${it.slug}`} style={{ display: "contents" }}>
              {it.card}
            </div>
          ))}
        </div>
        {shown.length === 0 && <div className={s.empty}>No patterns match that search.</div>}
      </div>
    </>
  );
}
