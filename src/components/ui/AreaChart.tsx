"use client";
/**
 * A time series as a filled line, with an optional dashed reference line (e.g. money invested) and
 * bars beneath (volume, or buys and sells). Hover, touch or the arrow keys move a crosshair with
 * a tooltip; the last value is tagged on the right axis. Plain SVG, sized to its container.
 * Formats are named (not functions) so a Server Component can render it directly.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatCompact, formatPct, formatPrice } from "@/lib/format/numbers";
import s from "./chart.module.css";

export interface Point {
  /** Epoch milliseconds. */
  t: number;
  v: number;
}

export interface Bar {
  t: number;
  v: number;
  tone?: "up" | "down" | "neutral";
}

export type ValueFormat = "price" | "compact" | "pct" | "number";
export type TimeFormat = "time" | "date" | "datetime";

const TZ = "Asia/Kolkata";
const TIME = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const DATE = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short" });
const DATE_Y = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });

export function formatValue(v: number, f: ValueFormat, decimals?: number): string {
  if (f === "compact") return formatCompact(v);
  if (f === "pct") return formatPct(v, decimals);
  if (f === "number") return v.toLocaleString("en-US", { maximumFractionDigits: decimals ?? 2 });
  return formatPrice(v, { decimals });
}

/** Decimals an axis step needs: 2000 → 0, 0.02 → 2, 0.025 → 3. */
export function stepDecimals(step: number): number {
  let d = 0;
  while (d < 8 && Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) > 1e-6) d++;
  return d;
}

export function formatTime(t: number, f: TimeFormat, long = false): string {
  if (f === "time") return long ? `${DATE.format(t)}, ${TIME.format(t)}` : TIME.format(t);
  if (f === "date") return long ? DATE_Y.format(t) : DATE.format(t);
  return long ? `${DATE_Y.format(t)}, ${TIME.format(t)}` : DATE.format(t);
}

/**
 * The values the chart's scale covers: the line's own range, plus any reference values within 60%
 * of that range beyond it. A far-off reference is left off the scale (and labelled at the edge).
 */
export function valueRange(values: number[], reference: number[] = []): [number, number] {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || Math.abs(hi) * 0.02 || 1;
  const near = reference.filter((v) => v >= lo - span * 0.6 && v <= hi + span * 0.6);
  return [Math.min(lo, ...near), Math.max(hi, ...near)];
}

/** A time-axis label; clock times carry the date on the first tick and wherever a new day starts. */
export function axisTime(ticks: number[], i: number, f: TimeFormat): string {
  const t = ticks[i];
  if (f !== "time") return formatTime(t, f);
  const day = DATE.format(t);
  const newDay = i === 0 ? day !== DATE.format(ticks[ticks.length - 1]) : day !== DATE.format(ticks[i - 1]);
  return newDay ? `${day}, ${TIME.format(t)}` : TIME.format(t);
}

/** Round axis steps: 1, 2, 2.5, 5 × 10^n, about `count` of them across [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) return [min];
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

const XAXIS = 22; // bottom axis height
const TOP = 12;

export default function AreaChart({
  points,
  reference,
  referenceLabel = "Invested",
  bars,
  height = 280,
  valueFormat = "price",
  timeFormat = "datetime",
  tone,
  label,
  curve = "linear",
}: {
  points: Point[];
  /** A dashed line to compare against (same times as points, or any). */
  reference?: Point[];
  referenceLabel?: string;
  bars?: Bar[];
  height?: number;
  valueFormat?: ValueFormat;
  timeFormat?: TimeFormat;
  /** Colour; by default green when the series ends above its start, red below. */
  tone?: "up" | "down";
  /** What the series is, for screen readers: "Bitcoin price". */
  label: string;
  curve?: "linear" | "step";
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    setWidth(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);

  const data = useMemo(() => points.filter((p) => Number.isFinite(p.v) && Number.isFinite(p.t)), [points]);
  const first = data[0];
  const last = data[data.length - 1];
  const dir = tone ?? (first && last && last.v < first.v ? "down" : "up");
  const colour = dir === "down" ? "var(--nm-down-line)" : "var(--nm-up-line)";

  const geo = useMemo(() => {
    if (data.length < 2 || width < 40) return null;
    const barBand = bars?.length ? Math.round((height - TOP - XAXIS) * 0.2) : 0;
    const t0 = data[0].t;
    const t1 = data[data.length - 1].t;
    // scale to the line itself; the reference joins the scale only when it is close by, so a far-off
    // reference (say, money invested well above today's value) cannot squash the line flat
    const refIn = (reference ?? []).filter((p) => p.t >= t0 && p.t <= t1 && Number.isFinite(p.v));
    let [lo, hi] = valueRange(
      data.map((p) => p.v),
      refIn.map((p) => p.v),
    );
    const ticks = niceTicks(lo, hi, 4);
    const tickDecimals = ticks.length > 1 ? stepDecimals(ticks[1] - ticks[0]) : undefined;
    // the right axis is as wide as its longest label (axis ticks, or the tagged last value)
    const longest = Math.max(...ticks.map((v) => formatValue(v, valueFormat, tickDecimals).length), formatValue(data[data.length - 1].v, valueFormat).length);
    const axis = Math.ceil(longest * 6.6) + 18;
    const plotW = width - axis;
    const plotH = height - TOP - XAXIS - barBand - (barBand ? 6 : 0);
    const pad = (hi - lo || Math.abs(hi) || 1) * 0.08;
    lo -= pad;
    hi += pad;
    const x = (t: number) => (t1 === t0 ? plotW / 2 : ((t - t0) / (t1 - t0)) * plotW);
    const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * plotH;
    const path = (pts: Point[]) =>
      pts
        .map((p, i) => {
          const px = x(p.t).toFixed(2);
          const py = y(p.v).toFixed(2);
          if (!i) return `M${px},${py}`;
          return curve === "step" ? `H${px}V${py}` : `L${px},${py}`;
        })
        .join("");
    const line = path(data);
    const area = `${line}L${x(t1).toFixed(2)},${TOP + plotH}L${x(t0).toFixed(2)},${TOP + plotH}Z`;
    const ref = refIn.length ? path(refIn) : "";
    // where the latest reference value sits when it is off the scale: shown as a label at that edge
    const refLast = refIn[refIn.length - 1];
    const refOff = !refLast ? null : refLast.v > hi ? { side: "above" as const, v: refLast.v } : refLast.v < lo ? { side: "below" as const, v: refLast.v } : null;
    const barMax = Math.max(1e-12, ...(bars ?? []).map((b) => Math.abs(b.v)));
    const barW = Math.max(1, Math.min(10, (plotW / Math.max(1, data.length)) * 0.6));
    const barTop = TOP + plotH + 6;
    const xTickCount = Math.max(2, Math.min(6, Math.floor(plotW / 110)));
    const xTicks = Array.from({ length: xTickCount }, (_, i) => t0 + ((t1 - t0) * i) / (xTickCount - 1));
    return { axis, tickDecimals, plotW, plotH, barBand, barMax, barW, barTop, x, y, line, area, ref, refOff, ticks, xTicks };
  }, [data, reference, bars, width, height, curve, valueFormat]);

  const pick = (clientX: number) => {
    if (!geo || !wrap.current) return;
    const px = clientX - wrap.current.getBoundingClientRect().left;
    if (px < 0 || px > geo.plotW) return setHover(null);
    // nearest point by x
    let best = 0;
    let dist = Infinity;
    for (let i = 0; i < data.length; i++) {
      const d = Math.abs(geo.x(data[i].t) - px);
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
    setHover(best);
  };

  const onKey = (e: KeyboardEvent) => {
    if (!data.length) return;
    const at = hover ?? data.length - 1;
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "Home" ? -at : e.key === "End" ? data.length : 0;
    if (!step) {
      if (e.key === "Escape") setHover(null);
      return;
    }
    e.preventDefault();
    setHover(Math.max(0, Math.min(data.length - 1, at + step)));
  };

  const change = first && last && first.v !== 0 ? ((last.v - first.v) / Math.abs(first.v)) * 100 : null;
  const summary =
    first && last
      ? `${label}: ${formatValue(first.v, valueFormat)} on ${formatTime(first.t, timeFormat, true)} to ${formatValue(last.v, valueFormat)} on ${formatTime(last.t, timeFormat, true)}${change === null ? "" : `, ${formatPct(change)}`}.`
      : `${label}: no data.`;

  const h = hover !== null ? data[hover] : null;
  const refAt = h && reference?.length ? reference.reduce((a, p) => (Math.abs(p.t - h.t) < Math.abs(a.t - h.t) ? p : a), reference[0]) : null;

  return (
    <div
      ref={wrap}
      className={s.wrap}
      style={{ height }}
      tabIndex={0}
      role="group"
      aria-label={summary}
      aria-roledescription="chart"
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
      onPointerMove={(e: PointerEvent) => pick(e.clientX)}
      onPointerDown={(e: PointerEvent) => pick(e.clientX)}
      onPointerLeave={() => setHover(null)}
    >
      {geo ? (
        <svg width={width} height={height} aria-hidden="true" className={s.svg}>
          <defs>
            <linearGradient id={`ag${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={colour} stopOpacity="0.24" />
              <stop offset="1" stopColor={colour} stopOpacity="0" />
            </linearGradient>
            <clipPath id={`ac${gid}`}>
              <rect x={0} y={TOP} width={geo.plotW} height={geo.plotH} />
            </clipPath>
          </defs>

          {/* grid and value axis */}
          {geo.ticks.map((v) => (
            <g key={v}>
              <line x1={0} x2={geo.plotW} y1={geo.y(v)} y2={geo.y(v)} className={s.grid} />
              <text x={geo.plotW + 8} y={geo.y(v)} dy="0.35em" className={s.axis}>
                {formatValue(v, valueFormat, geo.tickDecimals)}
              </text>
            </g>
          ))}
          {/* time axis */}
          {geo.xTicks.map((t, i) => (
            <text
              key={t}
              x={geo.x(t)}
              y={height - 6}
              className={s.axis}
              textAnchor={i === 0 ? "start" : i === geo.xTicks.length - 1 ? "end" : "middle"}
            >
              {axisTime(geo.xTicks, i, timeFormat)}
            </text>
          ))}

          {/* bars */}
          {bars?.map((b) => {
            const bh = Math.max(1, (Math.abs(b.v) / geo.barMax) * geo.barBand);
            return (
              <rect
                key={b.t}
                x={geo.x(b.t) - geo.barW / 2}
                y={geo.barTop + geo.barBand - bh}
                width={geo.barW}
                height={bh}
                rx={1}
                className={b.tone === "up" ? s.barUp : b.tone === "down" ? s.barDown : s.bar}
              />
            );
          })}

          <path d={geo.area} fill={`url(#ag${gid})`} />
          {geo.ref ? <path d={geo.ref} className={s.reference} clipPath={`url(#ac${gid})`} /> : null}
          {geo.refOff ? (
            <text x={6} y={geo.refOff.side === "above" ? TOP + 12 : TOP + geo.plotH - 8} className={s.refEdge}>
              {geo.refOff.side === "above" ? "↑" : "↓"} {referenceLabel} {formatValue(geo.refOff.v, valueFormat)}
            </text>
          ) : null}
          <path d={geo.line} fill="none" stroke={colour} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

          {/* last value tag */}
          {last ? (
            <g>
              <line x1={0} x2={geo.plotW} y1={geo.y(last.v)} y2={geo.y(last.v)} className={s.lastLine} stroke={colour} />
              <rect x={geo.plotW + 2} y={geo.y(last.v) - 10} width={geo.axis - 4} height={20} rx={5} fill={colour} />
              <text x={geo.plotW + geo.axis / 2} y={geo.y(last.v)} dy="0.35em" textAnchor="middle" className={s.tag}>
                {formatValue(last.v, valueFormat)}
              </text>
            </g>
          ) : null}

          {/* crosshair */}
          {h ? (
            <g>
              <line x1={geo.x(h.t)} x2={geo.x(h.t)} y1={TOP} y2={TOP + geo.plotH + (geo.barBand ? geo.barBand + 6 : 0)} className={s.cross} />
              <line x1={0} x2={geo.plotW} y1={geo.y(h.v)} y2={geo.y(h.v)} className={s.cross} />
              <circle cx={geo.x(h.t)} cy={geo.y(h.v)} r={5} fill="var(--nm-surface)" stroke={colour} strokeWidth={2.5} />
              <rect x={geo.plotW + 2} y={geo.y(h.v) - 10} width={geo.axis - 4} height={20} rx={5} className={s.hoverTag} />
              <text x={geo.plotW + geo.axis / 2} y={geo.y(h.v)} dy="0.35em" textAnchor="middle" className={`${s.tag} ${s.hoverTagText}`}>
                {formatValue(h.v, valueFormat)}
              </text>
            </g>
          ) : null}
        </svg>
      ) : null}

      {h && geo ? (
        <div
          className={s.tooltip}
          style={{
            left: Math.min(Math.max(geo.x(h.t), 70), geo.plotW - 70),
            top: Math.max(0, geo.y(h.v) - 64),
          }}
          aria-hidden="true"
        >
          <span className={s.tipTime}>{formatTime(h.t, timeFormat, true)}</span>
          <strong>{formatValue(h.v, valueFormat)}</strong>
          {refAt ? (
            <span className={s.tipRef}>
              {referenceLabel} {formatValue(refAt.v, valueFormat)}
            </span>
          ) : null}
        </div>
      ) : null}

      {!geo && data.length < 2 ? <p className={s.none}>Not enough data to draw.</p> : null}
      <p className={s.srOnly} aria-live="polite">
        {h ? `${formatTime(h.t, timeFormat, true)}: ${formatValue(h.v, valueFormat)}` : ""}
      </p>
    </div>
  );
}
