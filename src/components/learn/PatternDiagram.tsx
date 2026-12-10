import type { ReactNode } from "react";
import type { Diagram, Mark, Tone } from "@/content/learn/types";

const W = 720;
const H = 360;
const PAD = { l: 18, r: 84, t: 36, b: 36 };

export const TONES: Record<Tone, string> = {
  bull: "#12a150",
  bear: "#e5484d",
  acc: "#4f46e5",
  muted: "#7c7a9c",
};

const LEVEL: Record<"entry" | "stop" | "target", { color: string; text: string }> = {
  entry: { color: TONES.acc, text: "Entry" },
  stop: { color: TONES.bear, text: "Stop" },
  target: { color: TONES.bull, text: "Target" },
};

const MONO = "'JetBrains Mono',ui-monospace,monospace";

/** Prices every mark touches, so the vertical scale fits annotations as well as candles. */
function markPrices(m: Mark): number[] {
  switch (m.t) {
    case "line":
    case "arrow":
      return [m.from[1], m.to[1]];
    case "zone":
      return [m.y1, m.y2];
    case "label":
      return [m.at[1]];
    case "level":
      return [m.y];
    default:
      return [];
  }
}

/**
 * A marked chart drawn as SVG from data: candles plus necklines, zones, labels, arrows and
 * entry / stop / target levels. `compact` drops text and the level margin, for card thumbnails.
 */
export default function PatternDiagram({ diagram, compact = false }: { diagram: Diagram; compact?: boolean }) {
  const { candles, marks } = diagram;
  const n = candles.length;
  const padR = compact ? 18 : PAD.r;
  const plotW = W - PAD.l - padR;
  const plotH = H - PAD.t - PAD.b;
  const step = plotW / n;

  const prices = [...candles.flatMap(([, h, l]) => [h, l]), ...marks.flatMap(markPrices)];
  let lo = Math.min(...prices);
  let hi = Math.max(...prices);
  const span = hi - lo || 1;
  lo -= span * 0.04;
  hi += span * 0.04;

  const x = (i: number) => PAD.l + (i + 0.5) * step;
  const y = (p: number) => PAD.t + ((hi - p) / (hi - lo)) * plotH;
  const clampX = (v: number) => Math.min(W - padR - 34, Math.max(PAD.l + 34, v));
  const bodyW = Math.max(2, Math.min(18, step * 0.62));

  const text = (
    key: string,
    tx: number,
    ty: number,
    s: string,
    color: string,
    anchor: "start" | "middle" | "end" = "middle",
  ) => (
    <text
      key={key}
      x={tx}
      y={ty}
      textAnchor={anchor}
      fill={color}
      stroke="#fff"
      strokeWidth={4}
      strokeLinejoin="round"
      paintOrder="stroke"
      style={{ font: `600 13px ${MONO}` }}
    >
      {s}
    </text>
  );

  const layers: Record<"under" | "over" | "text", ReactNode[]> = { under: [], over: [], text: [] };

  // Margin pills for trade levels; laid out after the loop so close levels don't overlap.
  const pills: { key: string; y: number; color: string; text: string }[] = [];

  marks.forEach((m, k) => {
    const key = `m${k}`;
    const color = TONES[("tone" in m && m.tone) || "acc"];
    switch (m.t) {
      case "focus":
        layers.under.push(
          <rect
            key={key}
            x={x(m.from) - step / 2}
            y={PAD.t - 18}
            width={(m.to - m.from + 1) * step}
            height={plotH + 36}
            rx={10}
            fill="rgba(99,102,241,.08)"
            stroke="rgba(99,102,241,.25)"
            strokeDasharray="4 4"
          />,
        );
        break;
      case "zone": {
        const top = y(Math.max(m.y1, m.y2));
        const bottom = y(Math.min(m.y1, m.y2));
        layers.under.push(
          <rect
            key={key}
            x={x(m.x1) - step / 2}
            y={top}
            width={(m.x2 - m.x1 + 1) * step}
            height={Math.max(2, bottom - top)}
            fill={color}
            fillOpacity={0.13}
            stroke={color}
            strokeOpacity={0.55}
            strokeWidth={1.2}
          />,
        );
        if (m.label && !compact)
          // Inside the zone, bottom-right: price has usually moved away from there by the end of the chart.
          layers.text.push(text(key + "t", x(m.x2) + step / 2 - 8, bottom - 8, m.label, color, "end"));
        break;
      }
      case "line": {
        layers.over.push(
          <line
            key={key}
            x1={x(m.from[0])}
            y1={y(m.from[1])}
            x2={x(m.to[0])}
            y2={y(m.to[1])}
            stroke={color}
            strokeWidth={2.2}
            strokeDasharray={m.dash ? "7 6" : undefined}
            strokeLinecap="round"
          />,
        );
        if (m.label && !compact) {
          const atStart = m.labelAt === "start";
          const [li, lp] = atStart ? m.from : m.to;
          const dy = m.labelPos === "below" ? 20 : -9;
          layers.text.push(text(key + "t", x(li), y(lp) + dy, m.label, color, atStart ? "start" : "end"));
        }
        break;
      }
      case "arrow": {
        const x1 = x(m.from[0]);
        const y1 = y(m.from[1]);
        const x2 = x(m.to[0]);
        const y2 = y(m.to[1]);
        const a = Math.atan2(y2 - y1, x2 - x1);
        const head = 9;
        const p1 = [x2 - head * Math.cos(a - 0.45), y2 - head * Math.sin(a - 0.45)];
        const p2 = [x2 - head * Math.cos(a + 0.45), y2 - head * Math.sin(a + 0.45)];
        layers.over.push(
          <g key={key}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={2} strokeLinecap="round" />
            <polygon points={`${x2},${y2} ${p1.join(",")} ${p2.join(",")}`} fill={color} />
          </g>,
        );
        if (m.label && !compact)
          layers.text.push(text(key + "t", Math.max(x1, x2) + 8, (y1 + y2) / 2 + 4, m.label, color, "start"));
        break;
      }
      case "level": {
        const lv = LEVEL[m.kind];
        const ly = y(m.y);
        layers.over.push(
          <line
            key={key}
            x1={x(m.from) - step / 2}
            y1={ly}
            x2={W - padR}
            y2={ly}
            stroke={lv.color}
            strokeWidth={1.5}
            strokeDasharray="5 5"
          />,
        );
        if (!compact) pills.push({ key: key + "t", y: ly, color: lv.color, text: m.label ?? lv.text });
        break;
      }
      case "label":
        if (!compact) {
          const above = m.pos !== "below";
          layers.text.push(text(key, clampX(x(m.at[0])), y(m.at[1]) + (above ? -11 : 22), m.text, color));
        }
        break;
    }
  });

  // Push overlapping pills apart (24px apart at least), then back inside the chart if needed.
  pills.sort((a, b) => a.y - b.y);
  for (let i = 1; i < pills.length; i++) pills[i].y = Math.max(pills[i].y, pills[i - 1].y + 24);
  const overflow = pills.length ? pills[pills.length - 1].y - (H - 12) : 0;
  if (overflow > 0) pills.forEach((p) => (p.y -= overflow));
  for (const p of pills)
    layers.text.push(
      <g key={p.key}>
        <rect x={W - padR + 6} y={p.y - 11} width={padR - 10} height={22} rx={11} fill={p.color} />
        <text
          x={W - padR + 6 + (padR - 10) / 2}
          y={p.y + 4.5}
          textAnchor="middle"
          fill="#fff"
          style={{ font: `600 12px ${MONO}` }}
        >
          {p.text}
        </text>
      </g>,
    );

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label={diagram.alt}
      style={{ display: "block", height: "auto" }}
    >
      {[0.2, 0.4, 0.6, 0.8].map((f) => (
        <line
          key={f}
          x1={PAD.l}
          x2={W - padR}
          y1={PAD.t + plotH * f}
          y2={PAD.t + plotH * f}
          stroke="rgba(22,21,59,.06)"
        />
      ))}
      {layers.under}
      {candles.map(([o, h, l, c], i) => {
        const up = c >= o;
        const color = up ? TONES.bull : TONES.bear;
        const top = y(Math.max(o, c));
        const bh = Math.max(1.5, y(Math.min(o, c)) - top);
        return (
          <g key={i}>
            <line x1={x(i)} x2={x(i)} y1={y(h)} y2={y(l)} stroke={color} strokeWidth={Math.max(1, bodyW / 9)} />
            <rect x={x(i) - bodyW / 2} y={top} width={bodyW} height={bh} rx={1.5} fill={color} />
          </g>
        );
      })}
      {layers.over}
      {layers.text}
    </svg>
  );
}
