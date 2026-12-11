/**
 * The position size calculator's arithmetic (docs/plans/gochart-trader-tools.md §5.2), kept apart
 * from the drawer so it can be tested.
 *
 * The quantity is the one that loses the money at risk at the stop, the round-trip cost
 * included (entry and exit each cost `feePct` of their value), rounded down to the instrument's
 * quantity step. Everything is in the quote currency (USDT for crypto, USD for metals).
 */

export interface SizingInput {
  account: number;
  /** "pct": risk `risk` % of the account; "amount": risk `risk` of the quote currency. */
  riskMode: "pct" | "amount";
  risk: number;
  entry: number;
  stop: number;
  target: number | null;
  leverage: number;
}

export interface SizingRules {
  feePct: number;
  qtyStep: number;
  minQty: number;
  minNotional: number;
}

export interface Sizing {
  side: "long" | "short";
  riskAmount: number;
  qty: number;
  notional: number;
  margin: number;
  /** Round trip if the stop is hit. */
  feesAtStop: number;
  lossAtStop: number;
  /** Round trip if the target is hit; null without a target. */
  feesAtTarget: number | null;
  gainAtTarget: number | null;
  /** Reward:risk after costs; null without a target. */
  rewardRisk: number | null;
  /** The exit price that pays back the round-trip cost. */
  breakEven: number;
  warnings: string[];
}

/** Round `x` down to a multiple of `step` (in decimal, so 0.3 / 0.1 stays 3 steps). */
export function floorToStep(x: number, step: number): number {
  if (!(step > 0)) return x;
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const units = Math.floor(x / step + 1e-9);
  return Number((units * step).toFixed(decimals));
}

/** The size for `input`, or the reason there is none. */
export function positionSize(input: SizingInput, rules: SizingRules): Sizing | { error: string } {
  const { account, entry, stop, target } = input;
  if (!(account > 0)) return { error: "Enter the account size." };
  if (!(entry > 0) || !(stop > 0)) return { error: "Enter the entry and stop prices." };
  if (entry === stop) return { error: "The stop must differ from the entry." };
  const long = stop < entry;
  if (target !== null && target > 0 && (long ? target <= entry : target >= entry)) {
    return { error: long ? "For a long (stop below entry) the target must be above the entry." : "For a short (stop above entry) the target must be below the entry." };
  }
  const riskAmount = input.riskMode === "pct" ? (account * input.risk) / 100 : input.risk;
  if (!(riskAmount > 0)) return { error: "Enter the risk." };
  const f = rules.feePct / 100;
  const perUnitAtStop = Math.abs(entry - stop) + (entry + stop) * f;
  const qty = floorToStep(riskAmount / perUnitAtStop, rules.qtyStep);
  const lev = input.leverage > 0 ? input.leverage : 1;
  const notional = qty * entry;
  const feesAtStop = qty * (entry + stop) * f;
  const lossAtStop = qty * Math.abs(entry - stop) + feesAtStop;
  let feesAtTarget: number | null = null;
  let gainAtTarget: number | null = null;
  let rewardRisk: number | null = null;
  if (target !== null && target > 0) {
    feesAtTarget = qty * (entry + target) * f;
    gainAtTarget = qty * Math.abs(target - entry) - feesAtTarget;
    rewardRisk = lossAtStop > 0 ? gainAtTarget / lossAtStop : null;
  }
  const breakEven = long ? (entry * (1 + f)) / (1 - f) : (entry * (1 - f)) / (1 + f);
  const warnings: string[] = [];
  if (qty < rules.minQty) warnings.push(`The risk buys less than the minimum order (${rules.minQty}).`);
  else if (rules.minNotional > 0 && notional < rules.minNotional) warnings.push(`The order is worth less than the minimum order value (${rules.minNotional}).`);
  if (notional / lev > account) warnings.push(`The margin needed (${(notional / lev).toFixed(2)}) is more than the account; raise the leverage or lower the risk.`);
  if (input.riskMode === "pct" && input.risk > 5) warnings.push("Risking more than 5% of the account on one trade.");
  return {
    side: long ? "long" : "short",
    riskAmount,
    qty,
    notional,
    margin: notional / lev,
    feesAtStop,
    lossAtStop,
    feesAtTarget,
    gainAtTarget,
    rewardRisk,
    breakEven,
    warnings,
  };
}
