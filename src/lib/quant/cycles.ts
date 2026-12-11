/**
 * The Market cycles drawer's payload (Phases C4 and C5): Wyckoff structures and events
 * (wyckoff.ts) and Elliott counts (elliott.ts) from closed bars, through studyEvents.ts's
 * buildStudyPayload. Context only: no signals and no win rates.
 *
 * Wyckoff marks carry no arrow (their names say the side). An Elliott count carries its swings
 * as `path`, each point with its wave number or letter, and an arrow for the trend it belongs to.
 */
import type { Bar } from "./core";
import { detectElliott, EW_KEYS, EW_LABELS, EW_MARKS, type EwKey } from "./elliott";
import { roundPx } from "./smc";
import { buildStudyPayload, type StudyConfig } from "./studyEvents";
import { detectWyckoff, WY_KEYS, WY_LABELS, type WyKey } from "./wyckoff";

export type CycleKey = WyKey | EwKey;
export const CYCLE_KEYS: readonly CycleKey[] = [...WY_KEYS, ...EW_KEYS];
export const CYCLES_DISPLAY_BARS = 300;
const WYCKOFF = new Set<string>(WY_KEYS);

const CYCLES_STUDY: StudyConfig<CycleKey> = {
  keys: CYCLE_KEYS, trades: new Set<CycleKey>(), labels: { ...WY_LABELS, ...EW_LABELS }, prefix: "CYCLE",
  signal: (tr) => ({ setup: tr.key.toUpperCase(), source: "CYCLES" }),
};

export function buildCyclesPayload(bars: Bar[], timeframe: string, canonicalId: string, opts: { lastBarClosed?: boolean; displayBars?: number } = {}): Record<string, any> {
  const closed = opts.lastBarClosed === false ? bars.slice(0, -1) : bars;
  const wy = detectWyckoff(closed).events;
  const ew = detectElliott(closed).events;
  const payload = buildStudyPayload<CycleKey>(closed, timeframe, canonicalId, { events: [...wy, ...ew], trades: [] }, opts.displayBars ?? CYCLES_DISPLAY_BARS, CYCLES_STUDY);
  const at = (i: number) => closed[Math.min(Math.max(i, 0), closed.length - 1)].time;
  const paths = new Map(ew.map((e) => [`${e.key}|${at(e.index)}|${e.side}`, e]));
  for (const ev of payload.events) {
    ev.neutral = WYCKOFF.has(ev.key);
    const count = paths.get(`${ev.key}|${ev.time}|${ev.side}`);
    if (count) ev.path = count.path.map(([i, p], k) => ({ time: at(i), price: roundPx(p), text: EW_MARKS[count.key][k] || "" }));
  }
  return payload;
}
