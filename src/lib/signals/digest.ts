/** Small pure helpers for the dashboard's signal widgets (the bell, "Signals today"). */

/** Start of the IST day containing `now` (ms). */
export function istDayStart(now: number): number {
  const IST = 5.5 * 3_600_000;
  return Math.floor((now + IST) / 86_400_000) * 86_400_000 - IST;
}

/** How a chart instrument reads in a list: CRYPTO:BTC-USD → BTC, OANDA:XAUUSD → XAUUSD. */
export function instrumentName(canonicalId: string): string {
  const [, sym = canonicalId] = canonicalId.split(":");
  if (sym.endsWith("-USD")) return sym.slice(0, -4);
  return sym.endsWith("USDT") ? sym.slice(0, -4) : sym;
}

export interface SetupStats {
  source: string;
  setupKey: string;
  label: string;
  hits: number;
  stops: number;
}

export interface BestSetup extends SetupStats {
  /** Targets hit as a share of signals that reached a target or a stop, in percent. */
  winRate: number;
}

/**
 * The setup with the best win rate among those with at least `minClosed` signals that reached a
 * target or a stop. Ties go to the one with more signals. Null when none has enough.
 */
export function pickBestSetup(stats: SetupStats[], minClosed = 3): BestSetup | null {
  let best: BestSetup | null = null;
  for (const s of stats) {
    const closed = s.hits + s.stops;
    if (closed < minClosed) continue;
    const winRate = (s.hits / closed) * 100;
    if (!best || winRate > best.winRate || (winRate === best.winRate && closed > best.hits + best.stops)) best = { ...s, winRate };
  }
  return best;
}
