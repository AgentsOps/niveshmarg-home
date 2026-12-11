/**
 * Exact coin quantities. Quantities are decimal strings with up to 18 decimals (Postgres
 * numeric(38,18)); adding and subtracting them as BigInt units of 10^-18 keeps "held" exact, so
 * selling 0.1 + 0.2 after buying 0.3 leaves exactly nothing. Prices and money use numbers.
 */
export const DECIMALS = 18;
// BigInt() rather than 0n literals: the project compiles to ES2017
export const ZERO = BigInt(0);
const ONE = BigInt(10) ** BigInt(DECIMALS);

/** "1,234.50" → "1234.5"; null when it isn't a plain non-negative decimal within the limits. */
export function parseDecimal(text: string, maxDecimals = DECIMALS, maxIntDigits = 20): string | null {
  const t = String(text ?? "").trim().replace(/,/g, "");
  const m = /^(\d*)(?:\.(\d*))?$/.exec(t);
  if (!m || (!m[1] && !m[2])) return null;
  const int = m[1].replace(/^0+(?=\d)/, "") || "0";
  const frac = (m[2] ?? "").replace(/0+$/, "");
  if (frac.length > maxDecimals || int.length > maxIntDigits) return null;
  return frac ? `${int}.${frac}` : int;
}

export function toUnits(decimal: string): bigint {
  const [int, frac = ""] = decimal.split(".");
  return BigInt(int || "0") * ONE + BigInt((frac + "0".repeat(DECIMALS)).slice(0, DECIMALS) || "0");
}

export function fromUnits(units: bigint): string {
  const neg = units < ZERO;
  const u = neg ? -units : units;
  const int = (u / ONE).toString();
  const frac = (u % ONE).toString().padStart(DECIMALS, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${int}${frac ? `.${frac}` : ""}`;
}

export function unitsToNumber(units: bigint): number {
  return Number(fromUnits(units));
}
