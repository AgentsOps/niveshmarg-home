/**
 * What the panels load from the server, shared so two panels never fetch the same thing twice:
 * the SMC and chart-pattern studies of the chart's symbol and interval and its prior-period
 * levels, cached a minute and dropped after each bar the live feed closes (ported from
 * niveshmarg-edge's features/data.ts, without its runner / positions / paper trades polling).
 *
 * After a closed bar (hub 'barClosed') the studies are dropped once, `BAR_CLOSE_REFRESH_MS` later
 * so bursts coalesce and the server has the bar, and 'studiesStale' tells the studies and Live
 * signals panels to reload; a hidden tab does it when shown again.
 */
import { enc, getJson } from '../api';
import type { ChartHub } from '../hub';

const STUDY_TTL_MS = 60_000;
export const BAR_CLOSE_REFRESH_MS = 1_500;

interface CacheEntry {
    at: number;
    pending: boolean;
    promise: Promise<any>;
}

export class MarketData {
    private hub: ChartHub;
    private cache = new Map<string, CacheEntry>();
    private barCloseTimer: ReturnType<typeof setTimeout> | null = null;
    private barClosePending = false;
    private onVisible = () => {
        if (document.visibilityState !== 'hidden' && this.barClosePending) this.studiesChanged();
    };
    /** How long after a closed bar the studies reload (bursts of closed bars coalesce). */
    barCloseDelayMs = BAR_CLOSE_REFRESH_MS;

    constructor(hub: ChartHub) {
        this.hub = hub;
        hub.on('barClosed', () => this.scheduleStudyRefresh());
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
            document.addEventListener('visibilitychange', this.onVisible);
        }
        // Fix candles reloaded the chart: studies are recomputed from the repaired candles
        hub.on('candles', () => this.cache.clear());
        hub.on('symbol', () => this.cache.clear());
    }

    private cached(key: string, url: string, force = false, ttlMs = STUDY_TTL_MS): Promise<any> {
        const hit = this.cache.get(key);
        if (hit && (hit.pending || (!force && Date.now() - hit.at < ttlMs))) return hit.promise;
        const entry = { at: Date.now(), pending: true, promise: getJson(url) };
        this.cache.set(key, entry);
        entry.promise.then(() => {
            entry.pending = false;
            entry.at = Date.now();
        }, () => {
            if (this.cache.get(key) === entry) this.cache.delete(key);
        });
        return entry.promise;
    }

    /** /api/gochart/smc/: zones, structure, liquidity, the current setup and SMC signals. */
    smc(force = false): Promise<any> {
        const { canonicalId, timeframe } = this.hub;
        return this.cached(`smc|${canonicalId}|${timeframe}`, `/api/gochart/smc/${enc(canonicalId)}?tf=${enc(timeframe)}`, force);
    }

    /** /api/gochart/patterns/: detected patterns (all kinds) and their signals and win rates. */
    patterns(force = false): Promise<any> {
        const { canonicalId, timeframe } = this.hub;
        return this.cached(`pat|${canonicalId}|${timeframe}`, `/api/gochart/patterns/${enc(canonicalId)}?tf=${enc(timeframe)}`, force);
    }

    /** /api/gochart/priceaction/: price action setups and gaps, their signals and win rates. */
    priceAction(force = false): Promise<any> {
        const { canonicalId, timeframe } = this.hub;
        return this.cached(`pa|${canonicalId}|${timeframe}`, `/api/gochart/priceaction/${enc(canonicalId)}?tf=${enc(timeframe)}`, force);
    }

    /** /api/gochart/calendar: this week's economic calendar (the server keeps it an hour). */
    calendar(force = false): Promise<any> {
        return this.cached('calendar', '/api/gochart/calendar', force, 10 * 60_000);
    }

    /** /api/gochart/correlation/: the chart's instrument against the other four. */
    correlation(force = false): Promise<any> {
        const { canonicalId, timeframe } = this.hub;
        return this.cached(`corr|${canonicalId}|${timeframe}`, `/api/gochart/correlation/${enc(canonicalId)}?tf=${enc(timeframe)}`, force, 5 * 60_000);
    }

    /** /api/gochart/cycles/: Wyckoff structures and events (context only). */
    cycles(force = false): Promise<any> {
        const { canonicalId, timeframe } = this.hub;
        return this.cached(`cycles|${canonicalId}|${timeframe}`, `/api/gochart/cycles/${enc(canonicalId)}?tf=${enc(timeframe)}`, force);
    }

    /** /api/gochart/levels/: prior month, week, day and session highs and lows (any interval). */
    levels(force = false): Promise<any> {
        const { canonicalId } = this.hub;
        return this.cached(`lvl|${canonicalId}`, `/api/gochart/levels/${enc(canonicalId)}`, force);
    }

    /** A bar closed: reload the studies once, shortly (now if shown, when shown again if hidden). */
    scheduleStudyRefresh(): void {
        if (this.barCloseTimer) clearTimeout(this.barCloseTimer);
        this.barCloseTimer = null;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
            this.barClosePending = true;
            return;
        }
        this.barCloseTimer = setTimeout(() => this.studiesChanged(), this.barCloseDelayMs);
    }

    /** Drop the cached studies and tell the panels to reload them. */
    private studiesChanged(): void {
        this.barCloseTimer = null;
        this.barClosePending = false;
        // Calendar and correlation have their own, slower refresh schedules.
        for (const key of this.cache.keys()) {
            if (key !== 'calendar' && !key.startsWith('corr|')) this.cache.delete(key);
        }
        this.hub.emit('studiesStale');
    }

    destroy(): void {
        if (this.barCloseTimer) clearTimeout(this.barCloseTimer);
        this.barCloseTimer = null;
        if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('visibilitychange', this.onVisible);
        }
    }
}
