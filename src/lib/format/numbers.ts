/** Number formatting for prices, changes and large amounts (US dollars; crypto is priced in USDT). */

/** Decimals that keep about five significant digits: 97,432.10 · 3,412.55 · 24.812 · 0.2481 · 0.00012345. */
export function priceDecimals(value: number): number {
  const v = Math.abs(value);
  if (!Number.isFinite(v) || v === 0) return 2;
  if (v >= 100) return 2;
  if (v >= 10) return 3;
  if (v >= 1) return 4;
  return Math.min(8, 3 - Math.floor(Math.log10(v)));
}

/** "$97,432.10", "$0.2481"; without the $ when currency is false. */
export function formatPrice(value: number, opts: { currency?: boolean; decimals?: number } = {}): string {
  if (!Number.isFinite(value)) return "—";
  const d = opts.decimals ?? priceDecimals(value);
  const text = Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const sign = value < 0 ? "-" : "";
  return opts.currency === false ? `${sign}${text}` : `${sign}$${text}`;
}

/** "+1.18%", "-0.84%", "0.00%". */
export function formatPct(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "—";
  const fixed = Math.abs(value).toFixed(decimals);
  if (Number(fixed) === 0) return `${(0).toFixed(decimals)}%`;
  return `${value > 0 ? "+" : "-"}${fixed}%`;
}

/** "$1.24B", "$842.1M", "$12.3K", "$950". */
export function formatCompact(value: number, opts: { currency?: boolean } = {}): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const units: [number, string][] = [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  const [div, unit] = units.find(([d]) => abs >= d) ?? [1, ""];
  const n = abs / div;
  const text = `${div === 1 || n >= 100 ? Math.round(n) : n.toFixed(n >= 10 ? 1 : 2)}${unit}`;
  const sign = value < 0 ? "-" : "";
  return opts.currency === false ? `${sign}${text}` : `${sign}$${text}`;
}

/** Sign of a change as a direction. */
export function direction(value: number): "up" | "down" | "flat" {
  return value > 0 ? "up" : value < 0 ? "down" : "flat";
}

/** A coin quantity: "1,234.5", "0.00012345"; at most `decimals` decimals, trailing zeros dropped. */
export function formatQuantity(value: string | number, decimals = 8): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  if (n !== 0 && Math.abs(n) < 10 ** -decimals) return `${n < 0 ? "-" : ""}<${(10 ** -decimals).toFixed(decimals)}`;
  return n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: decimals });
}

/** A signed dollar amount for gains: "+$212.40", "-$48.10", "$0.00". */
export function formatSignedPrice(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const text = formatPrice(Math.abs(value), { decimals: 2 });
  return Number(Math.abs(value).toFixed(2)) === 0 ? text : `${value > 0 ? "+" : "-"}${text}`;
}
