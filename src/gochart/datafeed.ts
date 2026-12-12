/**
 * GoCharting datafeed backed by this app's own market data (ported from niveshmarg-edge).
 *
 * History comes from /api/gochart/history/<canonical_id> (Binance klines for crypto, OANDA
 * candles for metals) and live bars from live/ (Binance straight from the browser for crypto,
 * this app's SSE stream for metals). GoCharting's demo data feed is never used.
 *
 * Live updates use the SDK's `subscribeBars` path (it applies host bars as given, it does not
 * aggregate them), so the 1m feed is folded into the chart's interval here, the same way the
 * workspace's handleLiveTick does: seeded from the newest history bar, the feed's own 1m bar
 * used as-is on 1m, ticks folded into the forming bar on higher intervals.
 */
import { instrumentById } from '@/lib/gochart/instruments';
import { makeOpenSocket } from './live';
import { handleSignedOut } from './api';

export interface SessionConfig {
    continuous: boolean;
    open?: string; // "09:15"
    close?: string; // "15:30"
    holidays?: Record<string, string>;
}

export interface PageConfig {
    canonicalId: string;
    symbol: string;
    name: string;
    venue: string;
    assetClass: string;
    tickSize: number | null;
    interval: string;
    /** True when ?tf= named the interval (it then wins over the SDK's saved layout). */
    intervalFromUrl: boolean;
    intervals: string[];
    session: SessionConfig;
    themePref: string;
    licenseKey: string;
}

/** A bar as GoCharting takes it: time in epoch milliseconds. */
export interface Bar {
    time: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

/** Instrument fields a symbol needs (the page's own, or a search result's). */
export interface InstrumentInfo {
    canonicalId: string;
    symbol: string;
    name: string;
    venue: string;
    assetClass: string;
    tickSize?: number | null;
}

/** Timeframes the history API serves for this page. */
export const SUPPORTED_TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '4h', '1d'];
export const MAX_HISTORY_BARS = 5000; // the history API's own cap
const DEFAULT_ROWS = 1000;
// The current SDK asks for 200 candles for its initial viewport. Larger requests use the normal path.
const PREFETCH_ROWS = 200;
const PREFETCH_MAX_AGE_MS = 20_000;

const UNIT_SECONDS: Record<string, number> = { m: 60, h: 3600, d: 86400, w: 604800 };
const SCALE_UNITS: Record<string, string> = { minutes: 'm', m: 'm', hours: 'h', h: 'h', days: 'd', d: 'd', D: 'd', weeks: 'w', w: 'w', W: 'w' };

/**
 * A GoCharting resolution ("15m", "1D", "60", { type: "1h" } or { scale: "minutes", units: 5 })
 * as this app's timeframe ("15m", "1d"), or null when the history API doesn't serve it.
 */
export function toTimeframe(resolution: unknown): string | null {
    let raw: string;
    if (resolution && typeof resolution === 'object') {
        const r = resolution as { type?: unknown; scale?: unknown; units?: unknown };
        if (typeof r.type === 'string' && r.type) {
            raw = r.type;
        } else if (typeof r.scale === 'string' && SCALE_UNITS[r.scale]) {
            raw = `${Number(r.units) || 1}${SCALE_UNITS[r.scale]}`;
        } else {
            return null;
        }
    } else {
        raw = String(resolution ?? '');
    }
    raw = raw.trim();
    if (/^\d+$/.test(raw)) {
        // Bare minute counts, as in TradingView-style resolutions ("60" is one hour)
        const minutes = parseInt(raw, 10);
        raw = minutes >= 60 && minutes % 60 === 0 ? `${minutes / 60}h` : `${minutes}m`;
    }
    const match = /^(\d+)\s*([mhdDwW])$/.exec(raw); // lowercase m is minutes; months (M) are not served
    if (!match) return null;
    const tf = `${parseInt(match[1], 10)}${match[2].toLowerCase()}`;
    return SUPPORTED_TIMEFRAMES.includes(tf) ? tf : null;
}

export function timeframeSeconds(tf: string): number {
    const match = /^(\d+)([mhdw])$/.exec(tf);
    return match ? parseInt(match[1], 10) * UNIT_SECONDS[match[2]] : 60;
}

/** Candles from the history API (epoch seconds) as GoCharting bars (epoch ms). */
export function toBars(candles: unknown): Bar[] {
    if (!Array.isArray(candles)) return [];
    const bars: Bar[] = [];
    for (const c of candles) {
        const bar = {
            time: Number(c?.time) * 1000,
            open: Number(c?.open),
            high: Number(c?.high),
            low: Number(c?.low),
            close: Number(c?.close),
            volume: Number(c?.volume ?? 0) || 0,
        };
        if ([bar.time, bar.open, bar.high, bar.low, bar.close].every(Number.isFinite)) bars.push(bar);
    }
    return bars;
}

/** The forming bar a live subscription is updating (time in epoch seconds). */
export interface LiveState {
    bar: { time: number; open: number; high: number; low: number; close: number; volume: number } | null;
    lastTickMs: number;
}

function feedBarSeconds(raw: any) {
    if (!raw || !raw.timestamp) return null;
    const ms = new Date(raw.timestamp).getTime();
    const bar = {
        time: Math.floor(ms / 1000),
        open: Number(raw.open),
        high: Number(raw.high),
        low: Number(raw.low),
        close: Number(raw.close),
        volume: Number(raw.volume ?? 0) || 0,
    };
    return [bar.time, bar.open, bar.high, bar.low, bar.close].every(Number.isFinite) ? bar : null;
}

/**
 * Fold one live tick ({ price, volume, timestamp, bar }) into the subscription's forming bar and
 * return it for GoCharting (epoch ms), or null when it changes nothing (an older tick, a bad
 * price). `snapshot` marks a cached last price whose volume the history already counts.
 */
export function foldLiveTick(state: LiveState, tick: any, stepSeconds: number, snapshot = false): Bar | null {
    if (!tick) return null;
    if (snapshot && tick.stale) return null; // a cached price from a feed that has gone quiet says nothing about now
    const price = parseFloat(tick.price);
    if (!Number.isFinite(price)) return null;
    const volume = snapshot ? 0 : parseFloat(tick.volume || 0) || 0;
    const tickMs = tick.timestamp ? new Date(tick.timestamp).getTime() : NaN;
    if (!Number.isFinite(tickMs) || tickMs < state.lastTickMs) return null;
    state.lastTickMs = tickMs;

    const t = Math.floor(tickMs / 1000);
    const barStart = stepSeconds <= 86400 ? Math.floor(t / stepSeconds) * stepSeconds : (state.bar ? state.bar.time : 0) + Math.floor((t - (state.bar ? state.bar.time : 0)) / stepSeconds) * stepSeconds;
    if (state.bar && barStart < state.bar.time) return null;

    // On 1m the feed sends the bar it is building: its open/high/low are true from before the page loaded
    const feedBar = stepSeconds === 60 ? feedBarSeconds(tick.bar) : null;
    if (feedBar && feedBar.time === barStart) {
        state.bar = feedBar;
    } else if (!state.bar || barStart > state.bar.time) {
        state.bar = { time: barStart, open: price, high: price, low: price, close: price, volume };
    } else {
        state.bar.high = Math.max(state.bar.high, price);
        state.bar.low = Math.min(state.bar.low, price);
        state.bar.close = price;
        state.bar.volume += volume;
    }
    return { ...state.bar, time: state.bar.time * 1000 };
}

/** A 1m bar the feed closed, applied when the chart is on 1m; null otherwise. */
export function foldClosedBar(state: LiveState, raw: any, stepSeconds: number): Bar | null {
    if (stepSeconds !== 60) return null; // higher intervals already saw its ticks
    const bar = feedBarSeconds(raw);
    if (!bar || (state.bar && bar.time < state.bar.time)) return null;
    state.bar = bar;
    return { ...bar, time: bar.time * 1000 };
}

/** Trades around the clock (crypto, and metals Sunday to Friday): no exchange session to cut bars to. */
function isContinuous(info: InstrumentInfo): boolean {
    const known = instrumentById(info.canonicalId);
    if (known) return true;
    return info.venue.toUpperCase() === 'DELTA' || info.assetClass.toUpperCase() === 'CRYPTO';
}

function precisionOf(step: number): number {
    const text = String(step);
    return text.includes('.') ? text.split('.')[1].length : 0;
}

/** The ticker part of a canonical id ("BINANCE:BTCUSDT" -> "BTCUSDT"). */
function tickerOf(canonicalId: string): string {
    const i = canonicalId.indexOf(':');
    return i === -1 ? canonicalId : canonicalId.slice(i + 1);
}

/** GoCharting's symbol object for an instrument. Its source_id carries our canonical id. */
export function buildSymbolInfo(info: InstrumentInfo, session: SessionConfig, intervals: string[]) {
    const continuous = isContinuous(info);
    const known = instrumentById(info.canonicalId);
    const zone = continuous ? 'Etc/UTC' : 'Asia/Kolkata';
    const open = (!continuous && session.open) || '09:15';
    const close = (!continuous && session.close) || '15:30';
    const tick = info.tickSize && info.tickSize > 0 ? info.tickSize : continuous ? 0.01 : 0.05;
    const segment = (info.assetClass || 'EQUITY').toUpperCase();
    const ticker = tickerOf(info.canonicalId);
    const isIndex = segment === 'INDEX';
    return {
        exchange: info.venue,
        segment,
        symbol: ticker,
        name: info.symbol || ticker,
        description: info.name || info.symbol || ticker,
        asset_type: segment,
        source_id: info.canonicalId,
        ticker: info.canonicalId,
        full_name: `${info.venue}:${segment}:${ticker}`,
        type: isIndex ? 'index' : segment === 'CRYPTO' ? 'crypto' : segment === 'METAL' ? 'commodity' : segment === 'EQUITY' ? 'stock' : segment.toLowerCase(),
        tradeable: false, // orders go through the app's own ticket and risk rules, never the chart
        is_index: isIndex,
        is_formula: false,
        delay_seconds: 0,
        data_status: 'streaming',
        contract_size: 1,
        tick_size: tick,
        display_tick_size: tick,
        volume_size_increment: 1,
        max_tick_precision: precisionOf(tick),
        max_volume_precision: 0,
        quote_currency: known ? known.quote : ticker.endsWith('USDT') ? 'USDT' : ticker.includes('-') ? ticker.split('-').pop()! : continuous ? 'USD' : 'INR',
        supports: { footprint: false },
        exchange_info: {
            name: info.venue.toLowerCase(),
            code: info.venue,
            country_cd: continuous ? '' : 'IN',
            zone,
            // Metals: Sunday evening to Friday evening (UTC), so Saturday is the only closed day
            hours: Array.from({ length: 7 }, (_, day) => ({ open: known ? !(known.weekdaysOnly && day === 6) : continuous || (day >= 1 && day <= 5) })),
            valid_intervals: intervals,
        },
        session: continuous ? '24x7' : `${open.replace(':', '')}-${close.replace(':', '')}`,
        timezone: zone,
        has_intraday: true,
        has_daily: true,
        supported_resolutions: intervals,
    };
}

type SymbolInfo = ReturnType<typeof buildSymbolInfo>;


function epochSeconds(value: unknown): number | null {
    if (value instanceof Date) return Math.floor(value.getTime() / 1000);
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n > 1e12 ? Math.floor(n / 1000) : Math.floor(n);
}

function historyRequest(fetcher: typeof fetch, id: string, tf: string, rows: number, before: number | null, signal?: AbortSignal) {
    const params = new URLSearchParams({ tf, limit: String(rows) });
    if (before !== null) params.set('to', String(before));
    return fetcher(`/api/gochart/history/${encodeURIComponent(id)}?${params}`, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        signal,
    });
}

export interface InitialHistory {
    take(id: string, tf: string, rows: number): Promise<Bar[] | null>;
    cancel(): void;
}

/** A single speculative newest page. Only a matching initial SDK request can consume it. */
export function prefetchInitialHistory(
    id: string, resolution: string, { fetchImpl = fetch, onReady }: { fetchImpl?: typeof fetch; onReady?: () => void } = {},
): InitialHistory | null {
    const tf = toTimeframe(resolution);
    if (!tf) return null;
    const controller = new AbortController();
    const stepMs = timeframeSeconds(tf) * 1000;
    const nextBoundary = (Math.floor(Date.now() / stepMs) + 1) * stepMs;
    const request = historyRequest(fetchImpl, id, tf, PREFETCH_ROWS, null, controller.signal)
        .then(async (response) => {
            if (!response.ok) return null;
            const data = await response.json();
            const bars = toBars(data?.candles);
            if (!bars.length || controller.signal.aborted) return null;
            onReady?.();
            return { bars, at: Date.now() };
        })
        .catch(() => null);
    let consumed = false;
    const cancel = () => controller.abort();
    return {
        cancel,
        async take(requestId, requestTf, rows) {
            if (consumed || controller.signal.aborted) return null;
            consumed = true;
            if (requestId !== id || requestTf !== tf || rows > PREFETCH_ROWS || Date.now() >= nextBoundary) {
                cancel();
                return null;
            }
            const page = await request;
            if (!page || controller.signal.aborted || Date.now() >= nextBoundary || Date.now() - page.at >= PREFETCH_MAX_AGE_MS) return null;
            return page.bars.slice(-rows);
        },
    };
}

export interface DatafeedHooks {
    /** A message for the page (no history yet, a failed request), or null to clear it. */
    onNotice?: (message: string | null) => void;
    /** The SDK's initial history request has a non-empty page ready. */
    onInitialHistory?: () => void;
    onInitialHistoryRequest?: () => void;
    initialHistory?: InitialHistory | null;
    /** Opens the live socket; the default is the chart workspace's ChartWebSocket. */
    openSocket?: (canonicalId: string, handlers: { onTick: (t: any, o?: { snapshot?: boolean }) => void; onBarClosed: (b: any) => void; onReconnected: () => void }) => { disconnect(): void };
    fetchImpl?: typeof fetch;
    /** Every live bar the chart is given (the page's panels follow the last price with it). */
    onBar?: (canonicalId: string, timeframe: string, bar: Bar) => void;
    /** The live socket came back after a drop: bars closed meanwhile are only in the history. */
    onReconnected?: (canonicalId: string, timeframe: string) => void;
    /** The feed reached this subscription's candle boundary. */
    onBarClosed?: (canonicalId: string, timeframe: string) => void;
    /** A quoted market's tick carried its spread (OANDA metals): for Market info. */
    onQuote?: (canonicalId: string, spread: number) => void;
}

/** At most this many loaded bars are kept per symbol and timeframe for the page's panels. */
export const MAX_KEPT_BARS = 20000;

export class NiveshmargDatafeed {
    private cfg: PageConfig;
    private hooks: DatafeedHooks;
    private symbols = new Map<string, SymbolInfo>();
    private oldest = new Map<string, number>(); // `${id}|${tf}` -> oldest bar served (epoch s)
    private newest = new Map<string, Bar>(); // `${id}|${tf}` -> newest bar of the last first request
    private sockets = new Map<string, { disconnect(): void }>();
    private loaded = new Map<string, Bar[]>(); // `${id}|${tf}` -> bars served so far, oldest first
    private loads = new Map<string, number>(); // `${id}|${tf}` -> first (newest) history pages served
    private destroyed = false;

    constructor(cfg: PageConfig, hooks: DatafeedHooks = {}) {
        this.cfg = cfg;
        this.hooks = hooks;
        this.remember(buildSymbolInfo(cfg, cfg.session, cfg.intervals));
    }

    /**
     * Our canonical id for a GoCharting symbol. The SDK passes the full object to getBars, but
     * subscribeBars (and its reconnects) get a stripped { exchange, segment, symbol }: those are
     * found by their EXCHANGE:SEGMENT:SYMBOL key, else rebuilt as EXCHANGE:SYMBOL.
     */
    canonicalIdOf(symbolInfo: any): string {
        if (!symbolInfo) return '';
        if (typeof symbolInfo === 'string') return this.symbols.get(symbolInfo)?.source_id || symbolInfo;
        const direct = symbolInfo.source_id || symbolInfo.ticker;
        if (direct) return String(direct);
        const { exchange, segment, symbol } = symbolInfo;
        for (const key of [symbolInfo.full_name, exchange && segment && symbol ? `${exchange}:${segment}:${symbol}` : '', exchange && symbol ? `${exchange}:${symbol}` : '']) {
            const known = key ? this.symbols.get(String(key)) : undefined;
            if (known) return known.source_id;
        }
        return exchange && symbol ? `${exchange}:${symbol}` : '';
    }

    /**
     * Our canonical id for the bare ticker GoCharting's symbolInterval() reports ("BTCUSD-CRYPTO"):
     * `prefer` when it is that ticker, else the first known symbol with it, else null.
     */
    canonicalIdForTicker(ticker: string, prefer = ''): string | null {
        if (!ticker) return null;
        if (ticker.includes(':')) return this.canonicalIdOf(ticker);
        if (prefer && tickerOf(prefer) === ticker) return prefer;
        for (const info of this.symbols.values()) if (info.symbol === ticker) return info.source_id;
        return null;
    }

    /** Make an instrument known (a search pick), so setSymbol resolves it without another lookup. */
    learn(info: InstrumentInfo): void {
        this.remember(buildSymbolInfo(info, this.cfg.session, this.cfg.intervals));
    }

    private remember(info: SymbolInfo): SymbolInfo {
        for (const key of [info.source_id, info.full_name, `${info.exchange}:${info.symbol}`]) this.symbols.set(key, info);
        return info;
    }

    private get fetcher(): typeof fetch {
        return this.hooks.fetchImpl || ((...args: Parameters<typeof fetch>) => fetch(...args));
    }

    onReady(callback: (configuration: Record<string, unknown>) => void): void {
        setTimeout(() => callback({
            supports_search: true,
            supports_group_request: false,
            supports_marks: false,
            supports_timescale_marks: false,
            supports_time: false,
            supported_resolutions: this.cfg.intervals,
        }), 0);
    }

    private async searchInstruments(query: string): Promise<SymbolInfo[]> {
        const resp = await this.fetcher(`/api/gochart/symbols?q=${encodeURIComponent(query)}`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
        handleSignedOut(resp.status);
        if (!resp.ok) throw new Error(`Symbol search failed (${resp.status})`);
        const data = await resp.json();
        const rows: any[] = Array.isArray(data?.results) ? data.results : [];
        return rows.map((r) => this.remember(buildSymbolInfo(
            { canonicalId: String(r.canonical_id), symbol: String(r.symbol || ''), name: String(r.name || ''), venue: String(r.venue || ''), assetClass: String(r.asset_class || ''), tickSize: Number(r.tick_size) > 0 ? Number(r.tick_size) : null },
            this.cfg.session,
            this.cfg.intervals,
        )));
    }

    resolveSymbol(symbolName: string, onResolve: (info: SymbolInfo) => void, onError: (reason: string) => void): void {
        const name = String(symbolName || '').trim();
        const known = this.symbols.get(name);
        if (known) {
            setTimeout(() => onResolve(known), 0);
            return;
        }
        // Not seen yet (typed into the SDK's own search): look it up by its ticker
        const query = name.split(':').pop() || name;
        this.searchInstruments(query)
            .then((found) => {
                const hit = this.symbols.get(name) || found.find((s) => s.symbol === query || s.name === query);
                if (hit) onResolve(hit);
                else onError(`Unknown symbol ${name}`);
            })
            .catch((err) => onError(String(err?.message || err)));
    }

    searchSymbols(userInput: string, _exchange: string, _symbolType: string, onResult: (result: { searchInProgress: boolean; items: SymbolInfo[] }) => void): void {
        const query = String(userInput || '').trim();
        if (!query) {
            onResult({ searchInProgress: false, items: [] });
            return;
        }
        this.searchInstruments(query)
            .then((items) => onResult({ searchInProgress: false, items }))
            .catch((err) => {
                console.warn('GoCharting symbol search failed:', err);
                onResult({ searchInProgress: false, items: [] });
            });
    }

    async getBars(symbolInfo: any, resolution: unknown, periodParams: any): Promise<{ bars: Bar[]; meta: { noData: boolean } }> {
        const canonicalId = this.canonicalIdOf(symbolInfo);
        const tf = toTimeframe(resolution);
        if (!canonicalId || !tf || this.destroyed) return { bars: [], meta: { noData: true } };
        const key = `${canonicalId}|${tf}`;
        const first = periodParams?.firstDataRequest !== false;
        const rows = Math.min(Math.max(parseInt(periodParams?.rows, 10) || DEFAULT_ROWS, 1), MAX_HISTORY_BARS);
        if (first) this.hooks.onInitialHistoryRequest?.();

        let before: number | null = null;
        if (!first) {
            // Older pages: everything before the oldest bar already served (the API's `to` is exclusive)
            before = this.oldest.get(key) ?? epochSeconds(periodParams?.to);
            if (before === null) return { bars: [], meta: { noData: true } };
        }

        let bars = first ? await this.hooks.initialHistory?.take(canonicalId, tf, rows) : null;
        if (this.destroyed) return { bars: [], meta: { noData: true } };
        if (!bars) {
            bars = await this.fetchBars(canonicalId, tf, rows, before, first);
        }
        if (this.destroyed) return { bars: [], meta: { noData: true } };
        if (before !== null) bars = bars.filter((b) => b.time < before! * 1000);

        if (bars.length) {
            this.keep(key, bars, first);
            const oldestSeen = this.oldest.get(key);
            const oldestNow = bars[0].time / 1000;
            this.oldest.set(key, oldestSeen === undefined ? oldestNow : Math.min(oldestSeen, oldestNow));
            // The newest bar of any page (older pages never beat it): the seed for live folding
            const last = bars[bars.length - 1];
            const newest = this.newest.get(key);
            if (!newest || last.time >= newest.time) this.newest.set(key, last);
        }
        if (first) {
            this.loads.set(key, (this.loads.get(key) || 0) + 1);
            if (bars.length) this.hooks.onInitialHistory?.();
            this.hooks.onNotice?.(bars.length ? null : `No ${tf} history for ${canonicalId}.`);
        }
        return { bars, meta: { noData: bars.length === 0 } };
    }

    private async fetchBars(canonicalId: string, tf: string, rows: number, before: number | null, first: boolean): Promise<Bar[]> {
        const resp = await historyRequest(this.fetcher, canonicalId, tf, rows, before);
        if (this.destroyed) return [];
        handleSignedOut(resp.status);
        if (!resp.ok) {
            // The server says why (no OANDA token, the source unreachable): show that
            let reason = '';
            try {
                reason = String((await resp.json())?.error || '');
            } catch {
                reason = '';
            }
            const message = reason || `History request failed (${resp.status}) for ${canonicalId} ${tf}`;
            // A reason from the server (no OANDA token, a source down) is a known state, not a bug
            if (reason) console.warn(message);
            else console.error(message);
            if (first) this.hooks.onNotice?.(message);
            throw new Error(message);
        }
        const data = await resp.json();
        return toBars(data?.candles);
    }

    subscribeBars(symbolInfo: any, resolution: unknown, onRealtime: (bar: Bar) => void, subscriberUID: string, onResetCacheNeeded?: () => void): void {
        const canonicalId = this.canonicalIdOf(symbolInfo);
        const tf = toTimeframe(resolution);
        if (!canonicalId || !tf) return;
        this.unsubscribeBars(subscriberUID);
        const step = timeframeSeconds(tf);
        const key = `${canonicalId}|${tf}`;
        const state: LiveState = { bar: null, lastTickMs: 0 };
        // The SDK subscribes before its history request returns: (re)seed the forming bar from the
        // newest history bar whenever a newer one has arrived, so live ticks extend it, not restart it
        let seeded: Bar | undefined;
        const reseed = () => {
            const newest = this.newest.get(key);
            if (!newest || newest === seeded) return;
            seeded = newest;
            if (!state.bar || newest.time / 1000 >= state.bar.time) state.bar = { ...newest, time: newest.time / 1000 };
        };
        const handlers = {
            onTick: (tick: any, opts?: { snapshot?: boolean }) => {
                reseed();
                if (typeof tick?.spread === 'number' && Number.isFinite(tick.spread)) this.hooks.onQuote?.(canonicalId, tick.spread);
                const bar = foldLiveTick(state, tick, step, Boolean(opts?.snapshot));
                if (bar) this.live(canonicalId, tf, bar, onRealtime);
            },
            onBarClosed: (raw: any) => {
                reseed();
                const bar = foldClosedBar(state, raw, step);
                if (bar) this.live(canonicalId, tf, bar, onRealtime);
                const minuteStart = raw?.timestamp ? new Date(raw.timestamp).getTime() / 1000 : NaN;
                const anchor = state.bar?.time ?? 0;
                if ((minuteStart + 60 - anchor) % step !== 0) return;
                try {
                    this.hooks.onBarClosed?.(canonicalId, tf);
                } catch (err) {
                    console.warn('GoCharting onBarClosed hook failed:', err);
                }
            },
            // Bars missed while the socket was down are only in the history. GoCharting's
            // onResetCacheNeeded keeps the bars it has, so the page reloads the chart (hook).
            onReconnected: () => {
                onResetCacheNeeded?.();
                try {
                    this.hooks.onReconnected?.(canonicalId, tf);
                } catch (err) {
                    console.warn('GoCharting onReconnected hook failed:', err);
                }
            },
        };
        const open = this.hooks.openSocket || makeOpenSocket();
        this.sockets.set(subscriberUID, open(canonicalId, handlers));
    }

    /** A live bar: to the chart, into the kept bars, then to the page's panels. */
    private live(canonicalId: string, tf: string, bar: Bar, onRealtime: (bar: Bar) => void): void {
        onRealtime(bar);
        this.keep(`${canonicalId}|${tf}`, [bar], false);
        try {
            this.hooks.onBar?.(canonicalId, tf, bar);
        } catch (err) {
            console.warn('GoCharting onBar hook failed:', err);
        }
    }

    /** Merge `bars` (sorted) into the kept bars: a first request replaces them unless older. */
    private keep(key: string, bars: Bar[], replace: boolean): void {
        const kept = this.loaded.get(key);
        if (!kept || !kept.length || (replace && bars[bars.length - 1].time >= kept[kept.length - 1].time && bars[0].time <= kept[0].time)) {
            this.loaded.set(key, bars.slice(-MAX_KEPT_BARS));
            return;
        }
        const byTime = new Map<number, Bar>();
        for (const b of kept) byTime.set(b.time, b);
        for (const b of bars) byTime.set(b.time, b);
        const merged = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
        this.loaded.set(key, merged.slice(-MAX_KEPT_BARS));
    }

    /** How many times the chart has loaded its newest history page for a symbol and timeframe. */
    historyLoads(canonicalId: string, timeframe: string): number {
        return this.loads.get(`${canonicalId}|${timeframe}`) || 0;
    }

    /** The bars served (and updated live) for a symbol and timeframe, oldest first. Times in ms. */
    loadedBars(canonicalId: string, timeframe: string): Bar[] {
        return this.loaded.get(`${canonicalId}|${timeframe}`) || [];
    }

    unsubscribeBars(subscriberUID: string): void {
        const socket = this.sockets.get(subscriberUID);
        if (socket) {
            socket.disconnect();
            this.sockets.delete(subscriberUID);
        }
    }

    destroy(): void {
        this.destroyed = true;
        this.hooks.initialHistory?.cancel();
        for (const uid of Array.from(this.sockets.keys())) this.unsubscribeBars(uid);
    }
}
