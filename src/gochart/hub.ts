/**
 * The GoCharting page's shared state for its panels: which symbol and interval the chart shows,
 * GoCharting's light/dark theme, the last live price, and what the panels have loaded (the live
 * signals). Panels talk through events.
 */
import { toTimeframe, timeframeSeconds, type Bar, type NiveshmargDatafeed } from './datafeed';
import { instrumentById } from '@/lib/gochart/instruments';
import type { SuiteConfig } from './types';
import { priceDecimals } from './ui/dom';

export type Theme = 'light' | 'dark';
export interface LastPrice {
    price: number;
    timeMs: number;
    live: boolean;
}

type Listener = (payload?: any) => void;

/** Relative luminance of a CSS colour (#rgb, #rrggbb or rgb()), or null. */
export function luminance(color: unknown): number | null {
    const text = String(color || '').trim();
    let rgb: number[] | null = null;
    const hex = text.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
        const h = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
        rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    } else {
        const m = text.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
        if (m) rgb = [m[1], m[2], m[3]].map(Number);
    }
    if (!rgb || rgb.some((v) => !Number.isFinite(v))) return null;
    return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
}

export class ChartHub {
    cfg: SuiteConfig;
    chart: any;
    datafeed: NiveshmargDatafeed;
    /** A random id for this page load: overlays drawn by an earlier load are recognised by it. */
    session = Math.random().toString(36).slice(2, 10);
    theme: Theme;
    lastPrice: LastPrice | null = null;
    /** Loaded by the panels and shared between them. */
    shared: { signals: any[]; mtf: any | null } = { signals: [], mtf: null };

    private listeners = new Map<string, Set<Listener>>();
    private current = { canonicalId: '', timeframe: '' };
    private timers: ReturnType<typeof setInterval>[] = [];
    private unsubs: (() => void)[] = [];
    private holds = 0;

    constructor(cfg: SuiteConfig, chart: any, datafeed: NiveshmargDatafeed) {
        this.cfg = cfg;
        this.chart = chart;
        this.datafeed = datafeed;
        this.theme = this.readTheme();
        this.current = { canonicalId: cfg.canonicalId, timeframe: toTimeframe(cfg.interval) || '1d' };
    }

    on(event: string, fn: Listener): () => void {
        if (!this.listeners.has(event)) this.listeners.set(event, new Set());
        this.listeners.get(event)!.add(fn);
        return () => this.listeners.get(event)?.delete(fn);
    }

    emit(event: string, payload?: any): void {
        for (const fn of Array.from(this.listeners.get(event) || [])) {
            try {
                fn(payload);
            } catch (err) {
                console.error(`GoCharting panel listener for ${event} failed:`, err);
            }
        }
    }

    /** The GoCharting chart API (activeChart()), or null before it is ready. */
    api(): any {
        try {
            return this.chart?.activeChart?.() || null;
        } catch {
            return null;
        }
    }

    get canonicalId(): string {
        return this.current.canonicalId;
    }

    get timeframe(): string {
        return this.current.timeframe;
    }

    get decimals(): number {
        return priceDecimals(instrumentById(this.canonicalId)?.tickSize ?? (this.canonicalId === this.cfg.canonicalId ? this.cfg.tickSize : null));
    }

    feature(key: string): boolean {
        return this.cfg.features ? this.cfg.features[key] !== false : true;
    }

    /** The bars the chart has loaded for its current symbol and interval (times in ms). */
    bars(): Bar[] {
        return this.datafeed.loadedBars(this.canonicalId, this.timeframe);
    }

    /** The loaded bars, waiting (up to `timeoutMs`) for the first page after a symbol or interval change. */
    async whenBars(timeoutMs = 8000): Promise<Bar[]> {
        const deadline = Date.now() + timeoutMs;
        let bars = this.bars();
        while (!bars.length && Date.now() < deadline) {
            await new Promise((resolve) => setTimeout(resolve, 150));
            bars = this.bars();
        }
        return bars;
    }

    /** The bar nearest `sec` (epoch seconds) among the loaded ones, or null. */
    barAt(sec: number): Bar | null {
        const bars = this.bars();
        if (!bars.length) return null;
        const ms = sec * 1000;
        let lo = 0;
        let hi = bars.length - 1;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (bars[mid].time < ms) lo = mid + 1;
            else hi = mid;
        }
        const best = lo > 0 && Math.abs(bars[lo - 1].time - ms) < Math.abs(bars[lo].time - ms) ? bars[lo - 1] : bars[lo];
        return Math.abs(best.time - ms) <= timeframeSeconds(this.timeframe) * 1000 ? best : null;
    }

    /** The last price: the newest live tick, else the newest loaded bar's close. */
    latestPrice(): { price: number; time: number; source: string; live: boolean } | null {
        const bars = this.bars();
        const last = bars.length ? bars[bars.length - 1] : null;
        if (this.lastPrice && (!last || this.lastPrice.timeMs >= last.time)) {
            return { price: this.lastPrice.price, time: Math.floor(this.lastPrice.timeMs / 1000), source: 'last tick', live: this.lastPrice.live };
        }
        return last ? { price: last.close, time: Math.floor(last.time / 1000), source: 'last loaded bar close', live: false } : null;
    }

    /** A quoted market's spread from its live ticks ('quote'). */
    onQuote(canonicalId: string, spread: number): void {
        if (canonicalId === this.canonicalId) this.emit('quote', { canonicalId, spread });
    }

    /** Live bars from the datafeed: the last price for this symbol. */
    onLiveBar(canonicalId: string, _timeframe: string, bar: Bar): void {
        if (canonicalId !== this.canonicalId) return;
        this.lastPrice = { price: bar.close, timeMs: Date.now(), live: true };
        this.emit('price', this.lastPrice);
    }

    /** The live feed closed a bar of this symbol: panels recompute what depends on closed bars. */
    onBarClosed(canonicalId: string, timeframe: string): void {
        if (canonicalId !== this.canonicalId || timeframe !== this.timeframe) return;
        this.emit('barClosed', { canonicalId, timeframe });
    }

    private readTheme(): Theme {
        const store = (globalThis as any).rootReduxStore;
        const lum = luminance(store?.getState?.()?.themeColor);
        if (lum !== null) return lum < 0.5 ? 'dark' : 'light';
        return typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    }

    private readSymbol(): { canonicalId: string; timeframe: string } {
        let info: any = null;
        try {
            info = this.chart?.symbolInterval?.();
        } catch {
            info = null;
        }
        const canonicalId = info?.symbol ? this.datafeed.canonicalIdForTicker(String(info.symbol), this.current.canonicalId) : '';
        const timeframe = toTimeframe(info?.interval) || '';
        return { canonicalId: canonicalId || this.current.canonicalId, timeframe: timeframe || this.current.timeframe };
    }

    /**
     * Run `fn` with symbol tracking paused: a passing interval change it makes (Fix candles
     * steps through a neighbouring interval to reload) is not announced to the panels.
     */
    async hold<T>(fn: () => Promise<T>): Promise<T> {
        this.holds += 1;
        try {
            return await fn();
        } finally {
            this.holds -= 1;
        }
    }

    /** Re-read symbol, interval and theme; emits 'symbol' / 'theme' on a change. */
    sync(): void {
        if (this.holds > 0) return;
        const next = this.readSymbol();
        if (next.canonicalId !== this.current.canonicalId || next.timeframe !== this.current.timeframe) {
            const symbolChanged = next.canonicalId !== this.current.canonicalId;
            this.current = next;
            if (symbolChanged) this.lastPrice = null;
            this.emit('symbol', { ...next, symbolChanged });
        }
        const theme = this.readTheme();
        if (theme !== this.theme) {
            this.theme = theme;
            this.emit('theme', theme);
        }
    }

    /** Follow GoCharting: its events where it has them, and a light poll as a fallback. */
    start(): void {
        const api = this.api();
        const sync = () => setTimeout(() => this.sync(), 0);
        for (const sub of ['onSymbolChanged', 'onIntervalChanged', 'onDataLoaded']) {
            try {
                const off = api?.[sub]?.()?.subscribe?.(sync);
                if (typeof off === 'function') this.unsubs.push(off);
            } catch {
                /* older SDK builds: the poll covers it */
            }
        }
        const store = (globalThis as any).rootReduxStore;
        if (store && typeof store.subscribe === 'function') {
            const off = store.subscribe(() => {
                const theme = this.readTheme();
                if (theme !== this.theme) {
                    this.theme = theme;
                    this.emit('theme', theme);
                }
            });
            if (typeof off === 'function') this.unsubs.push(off);
        }
        this.timers.push(setInterval(() => this.sync(), 1000));
        this.sync();
    }

    destroy(): void {
        this.timers.forEach(clearInterval);
        this.unsubs.forEach((off) => {
            try {
                off();
            } catch {
                /* already gone */
            }
        });
        this.listeners.clear();
    }
}
