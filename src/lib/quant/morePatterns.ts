/**
 * The chart patterns Phase C2 added (classical.ts, harmonics.ts) as the chart draws and trades
 * them: items in chartPatterns.ts's shape (so drawPatterns draws them unchanged), signals in its
 * signal shape (source PATTERN, so Live signals, win rates and alerts treat them alike) and each
 * pattern's trade outcomes for the backtested win rates (winRates.ts).
 */
import { CLASSICAL_DETECTORS, adamEveHits } from "./classical";
import { atr as atrSeries, pyFixed, pyRound, type Bar } from "./core";
import { resolveChronologicalOutcome, signalLevelsChecked, type PatternOptions } from "./chartPatterns";
import { HARMONIC_DETECTORS } from "./harmonics";
import { runDetectors, type Hit } from "./patternScan";

type Names = (side: "bull" | "bear", shape: string) => string;

export interface MorePattern {
  key: string;
  /** The drawer's row and the win rate's label */
  label: string;
  group: "Reversals" | "Continuations" | "Broadening and diamonds" | "Harmonics";
  name: Names;
  /** False: drawn only (Adam and Eve name the shape of a double top that trades as one) */
  trades: boolean;
}

const pair = (bull: string, bear: string): Names => (side) => (side === "bull" ? bull : bear);
const ae = (s: string) => s.split("_").map((w) => (w === "ADAM" ? "Adam" : "Eve")).join(" & ");
const ascDesc = (shape: string) => (shape === "ASCENDING" ? "Ascending" : "Descending");
const harmonic = (name: string): Names => (side) => `${side === "bull" ? "Bullish" : "Bearish"} ${name}`;

export const MORE_PATTERNS: MorePattern[] = [
  { key: "rounding", label: "Rounding top / bottom", group: "Reversals", trades: true, name: pair("Rounding bottom", "Rounding top") },
  { key: "v_reversal", label: "V reversal", group: "Reversals", trades: true, name: pair("V bottom", "Inverted V top") },
  { key: "island", label: "Island reversal", group: "Reversals", trades: true, name: pair("Island bottom", "Island top") },
  { key: "adam_eve", label: "Adam & Eve doubles", group: "Reversals", trades: false, name: (side, shape) => `${ae(shape)} double ${side === "bull" ? "bottom" : "top"}` },
  { key: "bump_run", label: "Bump and run", group: "Reversals", trades: true, name: pair("Bump & run bottom", "Bump & run top") },
  { key: "quasimodo", label: "Quasimodo", group: "Reversals", trades: true, name: pair("Bullish quasimodo", "Bearish quasimodo") },
  { key: "one_two_three", label: "1-2-3 reversal", group: "Reversals", trades: true, name: pair("1-2-3 bottom", "1-2-3 top") },
  { key: "sfp", label: "Swing failure", group: "Reversals", trades: true, name: pair("Bullish swing failure", "Bearish swing failure") },
  { key: "complex_hs", label: "Complex head & shoulders", group: "Reversals", trades: true, name: pair("Complex inverse H&S", "Complex H&S top") },
  { key: "high_tight_flag", label: "High tight flag", group: "Continuations", trades: true, name: pair("High tight flag", "High tight flag") },
  { key: "channel_continuation", label: "Channel continuation", group: "Continuations", trades: true, name: pair("Ascending channel continuation", "Descending channel continuation") },
  { key: "measured_move", label: "Measured move", group: "Continuations", trades: true, name: pair("Measured move up", "Measured move down") },
  { key: "staircase", label: "Staircase", group: "Continuations", trades: true, name: pair("Bullish staircase", "Bearish staircase") },
  { key: "pipe", label: "Pipe", group: "Continuations", trades: true, name: pair("Pipe bottom", "Pipe top") },
  {
    key: "broadening", label: "Broadening / megaphone", group: "Broadening and diamonds", trades: true,
    name: (side, shape) => (shape === "REVERSAL" ? (side === "bull" ? "Broadening bottom" : "Broadening top") : `Broadening formation ${side === "bull" ? "breakout" : "breakdown"}`),
  },
  {
    key: "broadening_wedge", label: "Broadening wedges", group: "Broadening and diamonds", trades: true,
    name: (side, shape) => `${ascDesc(shape)} broadening wedge ${side === "bull" ? "breakout" : "breakdown"}`,
  },
  {
    key: "right_angled", label: "Right-angled broadening", group: "Broadening and diamonds", trades: true,
    name: (side, shape) => `Right-angled ${ascDesc(shape).toLowerCase()} broadening ${side === "bull" ? "breakout" : "breakdown"}`,
  },
  {
    key: "diamond", label: "Diamonds", group: "Broadening and diamonds", trades: true,
    name: (side, shape) => (shape === "REVERSAL" ? (side === "bull" ? "Diamond bottom" : "Diamond top") : `Diamond ${side === "bull" ? "breakout" : "breakdown"}`),
  },
  { key: "abcd", label: "AB=CD", group: "Harmonics", trades: true, name: harmonic("AB=CD") },
  { key: "alt_abcd", label: "Alternate AB=CD", group: "Harmonics", trades: true, name: harmonic("alternate AB=CD") },
  { key: "gartley", label: "Gartley", group: "Harmonics", trades: true, name: harmonic("Gartley") },
  { key: "bat", label: "Bat", group: "Harmonics", trades: true, name: harmonic("Bat") },
  { key: "alt_bat", label: "Alternate bat", group: "Harmonics", trades: true, name: harmonic("alternate Bat") },
  { key: "butterfly", label: "Butterfly", group: "Harmonics", trades: true, name: harmonic("Butterfly") },
  { key: "crab", label: "Crab", group: "Harmonics", trades: true, name: harmonic("Crab") },
  { key: "deep_crab", label: "Deep crab", group: "Harmonics", trades: true, name: harmonic("deep Crab") },
  { key: "shark", label: "Shark", group: "Harmonics", trades: true, name: harmonic("Shark") },
  { key: "cypher", label: "Cypher", group: "Harmonics", trades: true, name: harmonic("Cypher") },
  { key: "five_zero", label: "5-0", group: "Harmonics", trades: true, name: harmonic("5-0") },
  { key: "three_drives", label: "Three drives", group: "Harmonics", trades: true, name: harmonic("Three Drives") },
];

export const MORE_PATTERN_KEYS = MORE_PATTERNS.map((p) => p.key);
export const MORE_PATTERN_LABELS: Record<string, string> = Object.fromEntries(MORE_PATTERNS.map((p) => [p.key, p.label]));
const BY_KEY = new Map(MORE_PATTERNS.map((p) => [p.key, p]));
const DETECTORS = [...CLASSICAL_DETECTORS, ...HARMONIC_DETECTORS];

const SIGNAL_LOOKBACK_BARS = 120;
const MAX_SIGNALS = 8;

/** Every hit of the chosen patterns (all when null), oldest first. */
export function detectMorePatterns(bars: Bar[], keys: string[] | null = null, swingLength = 5): Hit[] {
  const want = new Set(keys && keys.length ? keys.filter((k) => BY_KEY.has(k)) : MORE_PATTERN_KEYS);
  const hits = runDetectors(bars, DETECTORS.filter((d) => want.has(d.key)), swingLength);
  if (want.has("adam_eve")) hits.push(...adamEveHits(bars, swingLength));
  return hits.sort((a, b) => a.bar - b.bar || a.pattern.localeCompare(b.pattern));
}

export const morePatternName = (key: string, side: "bull" | "bear", shape: string) => BY_KEY.get(key)?.name(side, shape) ?? key;

/** The hits as chart items (chartPatterns.ts patternItems' shape, with `bar`), newest first. */
export function morePatternItems(bars: Bar[], keys: string[] | null = null, swingLength = 5): Record<string, any>[] {
  const n = bars.length;
  const at = (i: number) => (i >= 0 && i < n && Number.isFinite(bars[i].time) ? bars[i].time : null);
  const point = (i: number, price: number) => {
    const t = at(Math.trunc(i));
    return t !== null && Number.isFinite(price) ? { time: t, price: pyRound(price, 6) } : null;
  };
  return detectMorePatterns(bars, keys, swingLength)
    .map((e) => ({
      pattern: e.pattern, side: e.side, kind: "breakout", name: morePatternName(e.pattern, e.side, e.shape), shape: e.shape,
      quality: e.quality, time: at(e.bar), bar: e.bar, level: pyRound(e.level, 6), stop: pyRound(e.stop, 6), target: pyRound(e.target, 6),
      points: e.anchors.map(([i, v]) => point(i, v)).filter(Boolean),
      breakout_line: e.breakout_line ? [point(e.breakout_line[0], e.breakout_line[1]), point(e.breakout_line[2], e.breakout_line[3])].filter(Boolean) : [],
      lines: e.lines.map(([a, pa, b, pb]) => [point(a, pa), point(b, pb)].filter(Boolean)),
    }))
    .sort((a, b) => b.bar - a.bar);
}

/** How each trading pattern of the frame went, target or stop first (a bar touching both is a stop). */
export function morePatternOutcomes(bars: Bar[], costPct: number, maxCostR: number | null): { pattern: string; outcome: string | null }[] {
  const closes = bars.map((b) => b.close);
  const atr = atrSeries(bars.map((b) => b.high), bars.map((b) => b.low), closes, 14);
  const out: { pattern: string; outcome: string | null }[] = [];
  for (const e of detectMorePatterns(bars)) {
    if (!BY_KEY.get(e.pattern)?.trades) continue;
    const bull = e.side === "bull";
    const [levels] = signalLevelsChecked(bull, closes[e.bar], e.stop, e.target, atr[e.bar], costPct, maxCostR);
    if (levels === null) continue;
    out.push({ pattern: e.pattern, outcome: resolveChronologicalOutcome(bars, e.bar, bull, levels[1], levels[2]) });
  }
  return out;
}

/**
 * The chart payload of the C2 patterns: items newest first (at most `maxItems`), and signals for
 * the trading ones of the last 120 bars (at most 8, active first), shaped like
 * buildPatternOverlayPayload's.
 */
export function buildMorePatternsPayload(bars: Bar[], keys: string[] | null, opts: PatternOptions): Record<string, any> {
  const chosen = keys && keys.length ? keys.filter((k) => BY_KEY.has(k)) : MORE_PATTERN_KEYS;
  const n = bars.length;
  const items = morePatternItems(bars, chosen, opts.swingLength ?? 5);
  const signals: Record<string, any>[] = [];
  const skipped: Record<string, any>[] = [];
  if (n > 0) {
    const closes = bars.map((b) => b.close);
    const atr = atrSeries(bars.map((b) => b.high), bars.map((b) => b.low), closes, 14);
    for (const it of items) {
      const barsAgo = n - 1 - it.bar;
      if (opts.latestSignalsOnly ? barsAgo !== 0 : barsAgo > SIGNAL_LOOKBACK_BARS) break;
      if (!BY_KEY.get(it.pattern)?.trades) continue;
      const bull = it.side === "bull";
      const [levels, reason, costR] = signalLevelsChecked(bull, closes[it.bar], it.stop, it.target, atr[it.bar], opts.costPct, opts.maxCostR ?? null);
      const action = bull ? "BUY" : "SELL";
      const direction = bull ? "LONG" : "SHORT";
      if (levels === null) {
        skipped.push({
          id: `skip_${it.pattern}_${it.side}_${it.time}`, pattern: it.name, pattern_key: it.pattern, kind: it.kind, action, direction,
          quality: pyRound(it.quality, 1), bars_ago: barsAgo, time: it.time, signal_time: it.time, close: pyRound(closes[it.bar], 2),
          breakout_level: pyRound(it.level, 2), stop_loss: pyRound(it.stop, 2), tp1: pyRound(it.target, 2),
          cost_r: costR !== null ? pyRound(costR, 2) : null, reason, source: "PATTERN",
        });
        continue;
      }
      const [entry, stop, target] = levels;
      const outcome = resolveChronologicalOutcome(bars, it.bar, bull, stop, target, opts.intrabar);
      const status = outcome === "TARGET_HIT" || outcome === "STOPPED" ? outcome : barsAgo <= 15 ? "ACTIVE" : "DETECTED";
      const risk = Math.abs(entry - stop);
      const reward = Math.abs(target - entry);
      const rr = risk > 0 ? reward / risk : 0;
      const sign = bull ? 1 : -1;
      const how = it.pattern === "quasimodo" || BY_KEY.get(it.pattern)?.group === "Harmonics" ? "completed at" : "broke";
      signals.push({
        id: `pat_${it.pattern}_${it.side}_${it.time}`, symbol: opts.canonicalId ?? "", action, direction,
        signal_price: pyRound(entry, 2), entry_price: pyRound(entry, 2), price: pyRound(entry, 2), breakout_level: pyRound(it.level, 2),
        stop_loss: pyRound(stop, 2), tp1: pyRound(target, 2), tp2: pyRound(entry + sign * reward * 1.5, 2), risk_reward: `1:${pyFixed(rr, 1)}`,
        quality: pyRound(it.quality, 1), confidence_score: pyRound(it.quality, 1), confluence_score: pyRound(it.quality, 1), score_max: 100,
        confluence_count: 1, stacked_patterns: [it.pattern], confluences: [], relative_volume: null, pattern: it.name, pattern_key: it.pattern,
        kind: it.kind, bars_ago: barsAgo, time: it.time, signal_time: it.time, primary_reason: `${it.name} ${how} ${pyFixed(it.level, 2)}`,
        reasoning: [
          `${it.name} ${how} ${pyFixed(it.level, 2)}; the bar closed at ${pyFixed(entry, 2)}`,
          `Stop loss: ${pyFixed(stop, 2)}, Target: ${pyFixed(target, 2)} (R:R 1:${pyFixed(rr, 1)})`,
          `Pattern quality: ${pyFixed(it.quality, 0)}%`,
        ],
        status, source: "PATTERN",
      });
    }
  }
  if (opts.latestSignalsOnly) return { signals };
  return {
    patterns: items.slice(0, opts.maxItems ?? 60).map((it) => {
      const rest = { ...it };
      delete rest.bar;
      return rest;
    }),
    detected: items.length,
    kinds: chosen,
    signals: rankSignals(signals).slice(0, MAX_SIGNALS),
    skipped: skipped.slice(0, 15),
  };
}

/** Active first, then newest, then highest score (buildPatternOverlayPayload's order). */
function rankSignals(signals: Record<string, any>[]): Record<string, any>[] {
  return signals
    .map((s, i) => [s, i] as const)
    .sort((a, b) => {
      const ka = a[0].status === "ACTIVE" ? 0 : 1;
      const kb = b[0].status === "ACTIVE" ? 0 : 1;
      return ka - kb || Math.trunc(b[0].signal_time || 0) - Math.trunc(a[0].signal_time || 0) || Number(b[0].confidence_score || 0) - Number(a[0].confidence_score || 0) || a[1] - b[1];
    })
    .map(([s]) => s);
}

/** The classic patterns' payload with the C2 patterns' merged in: items newest first, signals ranked. */
export function mergePatternPayloads(classic: Record<string, any>, more: Record<string, any>): Record<string, any> {
  const patterns = [...(classic.patterns || []), ...(more.patterns || [])].sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
  const signals = rankSignals([...(classic.signals || []), ...(more.signals || [])]).slice(0, 20);
  return {
    ...classic,
    patterns,
    detected: (classic.detected || 0) + (more.detected || 0),
    kinds: [...(classic.kinds || []), ...(more.kinds || [])],
    signals,
    latest_signal: signals[0] ?? null,
    skipped: [...(classic.skipped || []), ...(more.skipped || [])].sort((a, b) => (b.signal_time || 0) - (a.signal_time || 0)).slice(0, 15),
  };
}
