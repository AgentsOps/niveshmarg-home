/**
 * Exchange numbers arrive as strings or JSON numbers. They are kept as decimal strings (stored as
 * numeric) so nothing is rounded on the way in; the few sums needed are done exactly.
 */

const DECIMAL = /^-?\d+(\.\d+)?$/;
const ZERO = BigInt(0);
const TEN = BigInt(10);

/** A plain decimal string, or null for anything that isn't a finite number. */
export function dec(v: unknown): string | null {
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return null;
    const s = String(v);
    return /e/i.test(s) ? trim(v.toFixed(18)) : s;
  }
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (DECIMAL.test(s)) return s;
  const n = Number(s);
  return s && Number.isFinite(n) ? dec(n) : null;
}

function trim(s: string): string {
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

function parts(s: string): { units: bigint; scale: number } {
  const neg = s.startsWith("-");
  const [int, frac = ""] = (neg ? s.slice(1) : s).split(".");
  const units = BigInt(int + frac);
  return { units: neg ? -units : units, scale: frac.length };
}

function format(units: bigint, scale: number): string {
  const neg = units < ZERO;
  const digits = (neg ? -units : units).toString().padStart(scale + 1, "0");
  const s = scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits;
  return (neg ? "-" : "") + trim(s);
}

/** a × b, exactly. */
export function mulDec(a: string, b: string): string {
  const x = parts(a);
  const y = parts(b);
  return format(x.units * y.units, x.scale + y.scale);
}

/** a − b, exactly. */
export function subDec(a: string, b: string): string {
  const x = parts(a);
  const y = parts(b);
  const scale = Math.max(x.scale, y.scale);
  return format(x.units * TEN ** BigInt(scale - x.scale) - y.units * TEN ** BigInt(scale - y.scale), scale);
}

export function addDec(a: string, b: string): string {
  return subDec(a, b.startsWith("-") ? b.slice(1) : `-${b}`);
}

/** a ÷ b, rounded to 18 decimal places. */
export function divDec(a: string, b: string): string {
  const x = parts(a);
  const y = parts(b);
  const numerator = x.units * TEN ** BigInt(y.scale + 18);
  const denominator = y.units * TEN ** BigInt(x.scale);
  const magnitude = (n: bigint) => n < ZERO ? -n : n;
  const rounded = (magnitude(numerator) + magnitude(denominator) / BigInt(2)) / magnitude(denominator);
  return format((numerator < ZERO) !== (denominator < ZERO) ? -rounded : rounded, 18);
}

/** |a| */
export function absDec(a: string): string {
  return a.startsWith("-") ? a.slice(1) : a;
}

/**
 * A time from an exchange: an ISO string, or epoch seconds, milliseconds or microseconds (as a
 * number or a numeric string, told apart by size). Null when unreadable.
 */
export function parseTime(v: unknown): Date | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : NaN;
  if (Number.isFinite(n)) {
    const ms = n > 1e14 ? n / 1000 : n > 1e11 ? n : n * 1000;
    return new Date(Math.floor(ms));
  }
  if (typeof v !== "string") return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t) : null;
}

/** "buy" / "sell" from any casing, else null. */
export function side(v: unknown): "buy" | "sell" | null {
  const s = String(v ?? "").toLowerCase();
  return s === "buy" || s === "sell" ? s : null;
}

export function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : null;
}

/** The list in a response: a bare array, or one under data / result / list / rows / items. */
export function listOf(body: unknown): Record<string, unknown>[] {
  if (Array.isArray(body)) return body.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object");
  if (body && typeof body === "object") {
    for (const k of ["result", "data", "list", "rows", "items"]) {
      const v = (body as Record<string, unknown>)[k];
      if (Array.isArray(v) || (v && typeof v === "object")) return listOf(v);
    }
  }
  return [];
}
