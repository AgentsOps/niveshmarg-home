/**
 * The metals live feed: one OANDA pricing stream for every metal someone is watching, shared by
 * all of the page's viewers (the SSE route subscribes here). Each price becomes a tick carrying
 * the forming 1m bar; a minute rolling over sends that bar closed. The stream reconnects with
 * backoff, and starts and stops with its first and last subscriber (after a short grace, so a
 * page reload doesn't reopen it).
 *
 * Kept on globalThis so a dev-server reload of this module doesn't open a second stream.
 */
import { MinuteBarBuilder, type FeedBar, type FeedTick } from "@/lib/gochart/barBuilder";
import { INSTRUMENTS } from "@/lib/gochart/instruments";
import { SourceUnavailable } from "./candles";
import { oandaConfig, streamOandaPrices, NO_TOKEN_MESSAGE } from "./oanda";

export type HubEvent =
  | { type: "tick"; data: FeedTick; snapshot?: boolean }
  | { type: "bar_closed"; data: FeedBar }
  | { type: "status"; data: { state: "connecting" | "live" | "down"; message?: string } }
  | { type: "reconnected" };

type Listener = (event: HubEvent) => void;

const METALS = INSTRUMENTS.filter((i) => i.source === "oanda");
const STOP_GRACE_MS = 30_000;
const MAX_BACKOFF_MS = 30_000;

class MetalsHub {
  private listeners = new Map<string, Set<Listener>>();
  private builders = new Map<string, MinuteBarBuilder>();
  private abort: AbortController | null = null;
  private running = false;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private closeTimer: ReturnType<typeof setInterval> | null = null;
  private status: { state: "connecting" | "live" | "down"; message?: string } = { state: "connecting" };
  private everLive = false;
  /** Bumped by each run(): a loop left over from an earlier start sees it changed and ends. */
  private gen = 0;

  /** Listen to one metal (canonical id). Returns the unsubscribe function. */
  subscribe(id: string, fn: Listener): () => void {
    if (!this.listeners.has(id)) this.listeners.set(id, new Set());
    this.listeners.get(id)!.add(fn);
    if (this.stopTimer) clearTimeout(this.stopTimer);
    this.stopTimer = null;
    fn({ type: "status", data: this.status });
    const last = this.builders.get(id)?.lastTick;
    if (last) fn({ type: "tick", data: last, snapshot: true });
    if (!this.running) void this.run();
    return () => {
      this.listeners.get(id)?.delete(fn);
      if (this.count() === 0 && !this.stopTimer) this.stopTimer = setTimeout(() => this.stop(), STOP_GRACE_MS);
    };
  }

  private count(): number {
    let n = 0;
    for (const set of this.listeners.values()) n += set.size;
    return n;
  }

  private emit(id: string, event: HubEvent): void {
    for (const fn of Array.from(this.listeners.get(id) || [])) {
      try {
        fn(event);
      } catch (err) {
        console.warn("Metals hub listener failed:", err);
      }
    }
  }

  private emitAll(event: HubEvent): void {
    for (const id of this.listeners.keys()) this.emit(id, event);
  }

  private setStatus(state: "connecting" | "live" | "down", message?: string): void {
    this.status = { state, message };
    this.emitAll({ type: "status", data: this.status });
  }

  private builder(id: string): MinuteBarBuilder {
    let b = this.builders.get(id);
    if (!b) this.builders.set(id, (b = new MinuteBarBuilder()));
    return b;
  }

  private async run(): Promise<void> {
    this.running = true;
    const gen = ++this.gen;
    const alive = () => this.running && gen === this.gen;
    let backoff = 1000;
    // A minute that ends with no new price still closes
    this.closeTimer = setInterval(() => {
      const now = Date.now();
      for (const inst of METALS) {
        const closed = this.builders.get(inst.id)?.closeIfDue(now);
        if (closed) this.emit(inst.id, { type: "bar_closed", data: closed });
      }
    }, 2000);
    while (alive()) {
      if (!oandaConfig()) {
        this.setStatus("down", NO_TOKEN_MESSAGE);
        await this.sleep(MAX_BACKOFF_MS);
        continue;
      }
      this.abort = new AbortController();
      this.setStatus("connecting");
      let gotPrice = false;
      try {
        await streamOandaPrices(
          METALS.map((m) => m.sourceSymbol),
          (p) => {
            if (!alive()) return;
            const inst = METALS.find((m) => m.sourceSymbol === p.instrument);
            if (!inst) return;
            if (!gotPrice) {
              gotPrice = true;
              backoff = 1000;
              this.setStatus("live");
              if (this.everLive) this.emitAll({ type: "reconnected" });
              this.everLive = true;
            }
            const events = this.builder(inst.id).push(p.price, p.timeMs, 1);
            if (!events) return;
            if (events.closed) this.emit(inst.id, { type: "bar_closed", data: events.closed });
            this.emit(inst.id, { type: "tick", data: { ...events.tick, spread: p.spread } });
          },
          this.abort.signal,
        );
        if (alive()) this.setStatus("down", "The OANDA price stream ended; reconnecting.");
      } catch (err) {
        if (!alive()) break;
        const message = err instanceof SourceUnavailable ? err.message : `OANDA price stream failed: ${(err as Error)?.message || err}`;
        console.warn(message);
        this.setStatus("down", message);
      }
      if (!alive()) break;
      await this.sleep(backoff + Math.random() * 500);
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const t = setTimeout(resolve, ms);
      this.abort?.signal.addEventListener("abort", () => {
        clearTimeout(t);
        resolve();
      });
    });
  }

  private stop(): void {
    this.stopTimer = null;
    if (this.count() > 0) return;
    this.running = false;
    this.everLive = false;
    if (this.closeTimer) clearInterval(this.closeTimer);
    this.closeTimer = null;
    this.abort?.abort();
    this.abort = null;
    this.status = { state: "connecting" };
  }
}

const g = globalThis as unknown as { __gochartMetalsHub?: MetalsHub };
export const metalsHub: MetalsHub = g.__gochartMetalsHub || (g.__gochartMetalsHub = new MetalsHub());
