/** A small trend line, green when it ends above where it started and red when below. */
export function sparkPath(values: number[], width: number, height: number, pad = 2): string {
  const v = values.filter(Number.isFinite);
  if (v.length < 2) return "";
  const min = Math.min(...v);
  const max = Math.max(...v);
  const span = max - min || 1;
  const step = (width - pad * 2) / (v.length - 1);
  return v
    .map((y, i) => `${i ? "L" : "M"}${(pad + i * step).toFixed(2)},${(pad + (height - pad * 2) * (1 - (y - min) / span)).toFixed(2)}`)
    .join("");
}

export default function Sparkline({
  values,
  width = 96,
  height = 32,
  tone,
  fill = true,
  label,
}: {
  values: number[];
  width?: number;
  height?: number;
  /** Overrides the colour chosen from the direction. */
  tone?: "up" | "down" | "flat";
  fill?: boolean;
  /** Accessible description; without one the line is decorative. */
  label?: string;
}) {
  const d = sparkPath(values, width, height);
  // A stable gradient id from the line itself (no hook, so this works on the server too)
  let h = 0;
  for (let i = 0; i < d.length; i += 7) h = (h * 31 + d.charCodeAt(i)) >>> 0;
  const id = h.toString(36);
  const dir = tone ?? (values.length > 1 ? (values[values.length - 1] > values[0] ? "up" : values[values.length - 1] < values[0] ? "down" : "flat") : "flat");
  const colour = dir === "up" ? "var(--nm-up-line)" : dir === "down" ? "var(--nm-down-line)" : "var(--nm-text-3)";
  if (!d) return <svg width={width} height={height} aria-hidden="true" />;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {fill ? (
        <>
          <defs>
            <linearGradient id={`sg${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={colour} stopOpacity="0.22" />
              <stop offset="1" stopColor={colour} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${d}L${width - 2},${height}L2,${height}Z`} fill={`url(#sg${id})`} />
        </>
      ) : null}
      <path d={d} fill="none" stroke={colour} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
