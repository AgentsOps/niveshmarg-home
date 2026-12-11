/**
 * Win rate of each setup type, backtested on the chart's own history.
 *
 * niveshmarg-edge reads these from the signals it recorded in its database (target 1 reached
 * versus stopped, every instrument and timeframe). There is no database here, so each setup type's
 * rate comes from replaying its setups over the chart's recent bars (decision D2 in
 * docs/plans/gocharting-nextjs-port.md): SMC order-block retests through the SMC engine's trade
 * simulation, chart patterns from their signal levels, target or stop first (a bar that touches
 * both counts as a stop). Entries have edge's shape, so the panels show them as they are, plus the
 * `basis` they were measured on.
 */
import { pyRound, type Bar } from "./core";
import { patternTradeOutcomes } from "./chartPatterns";
import { MORE_PATTERN_LABELS, morePatternOutcomes } from "./morePatterns";
import { smcSetupOutcomes, type SetupParams } from "./smc";

export const SETUP_LABELS: Record<string, string> = {
  OB_RETEST: "Order block retest",
  FVG: "Fair value gap",
  head_shoulders: "Head & shoulders",
  double: "Double top / bottom",
  triple: "Triple top / bottom",
  rectangle: "Rectangle",
  triangle: "Triangle",
  wedge: "Wedge",
  channel: "Channel",
  flag: "Flag",
  cup_handle: "Cup & handle",
  ...MORE_PATTERN_LABELS,
};

export const MIN_SAMPLE = 5; // decided setups before a rate gets a colour
const WIN_RATE_GOOD = 50;
const WIN_RATE_FAIR = 35;

export interface WinRate {
  key: string;
  label: string;
  wins: number;
  losses: number;
  decided: number;
  both_hit: number;
  win_rate: number | null;
  tone: "green" | "orange" | "red" | "neutral";
  basis: string;
}

export const setupLabel = (key: string) => SETUP_LABELS[key] ?? (key ? key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "Unlabelled");

export function winRateTone(winRate: number | null, decided: number): WinRate["tone"] {
  if (winRate === null || decided < MIN_SAMPLE) return "neutral";
  if (winRate > WIN_RATE_GOOD) return "green";
  if (winRate >= WIN_RATE_FAIR) return "orange";
  return "red";
}

export function rateEntry(key: string, wins: number, losses: number, basis: string): WinRate {
  const decided = wins + losses;
  const winRate = decided ? pyRound((100 * wins) / decided, 1) : null;
  const [, part] = key.split(":");
  return { key, label: `${setupLabel(part)}, ${basis}`, wins, losses, decided, both_hit: 0, win_rate: winRate, tone: winRateTone(winRate, decided), basis };
}

/** {"SMC:OB_RETEST": …, "PATTERN:double": …} from replaying the setups of `bars`. */
export function backtestWinRates(bars: Bar[], timeframe: string, smcParams: SetupParams, costPct: number, maxCostR: number | null): Record<string, WinRate> {
  const basis = `backtest of the last ${bars.length} ${timeframe} bars`;
  const tally = new Map<string, [number, number]>();
  const add = (key: string, outcome: string | null, win: string, loss: string) => {
    const t = tally.get(key) || [0, 0];
    if (outcome === win) t[0] += 1;
    else if (outcome === loss) t[1] += 1;
    else return;
    tally.set(key, t);
  };
  for (const { outcome } of smcSetupOutcomes(bars, timeframe, smcParams)) add("SMC:OB_RETEST", outcome, "TP1", "STOP");
  for (const { pattern, outcome } of patternTradeOutcomes(bars, costPct, maxCostR)) add(`PATTERN:${pattern}`, outcome, "TARGET_HIT", "STOPPED");
  for (const { pattern, outcome } of morePatternOutcomes(bars, costPct, maxCostR)) add(`PATTERN:${pattern}`, outcome, "TARGET_HIT", "STOPPED");
  const out: Record<string, WinRate> = {};
  for (const [key, [w, l]] of tally) out[key] = rateEntry(key, w, l, basis);
  return out;
}

/** The key a chart signal's win rate is looked up under (edge's signal_setup_key). */
export function signalSetupKey(signal: Record<string, any>): string | null {
  const source = String(signal.source || "").toUpperCase();
  if (signal.ict_key) return `ICT:${signal.ict_key}`;
  if (signal.pa_key) return `PA:${signal.pa_key}`;
  if (signal.pattern_key || source === "PATTERN") {
    const part = String(signal.pattern_key || signal.setup || "").split(" + ").filter(Boolean)[0];
    return part ? `PATTERN:${part}` : null;
  }
  if (source === "SMC" || signal.setup) return `SMC:${signal.setup === "FVG" ? "FVG" : "OB_RETEST"}`;
  return null;
}

/**
 * Set `win_rate` on the payload's signals (an empty record where the history has none), the SMC
 * setup card's, and `win_rates` by pattern key on a pattern payload. Mutates and returns `payload`.
 */
export function annotateWinRates(payload: Record<string, any>, rates: Record<string, WinRate>, basis: string): Record<string, any> {
  const signals = [...(payload.signals || []), payload.signal, payload.latest_signal].filter((s) => s && typeof s === "object");
  for (const signal of signals) {
    const key = signalSetupKey(signal);
    if (key) signal.win_rate = rates[key] || rateEntry(key, 0, 0, basis);
  }
  if (payload.hud_card && payload.signal?.win_rate) payload.hud_card.win_rate = payload.signal.win_rate;
  if ("patterns" in payload) {
    payload.win_rates = Object.fromEntries(Object.entries(rates).filter(([k]) => k.startsWith("PATTERN:")).map(([k, v]) => [k.split(":")[1], v]));
  }
  return payload;
}
