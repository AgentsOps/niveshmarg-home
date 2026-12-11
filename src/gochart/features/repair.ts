/**
 * Fix candles: the chart's header button. The server drops its cached candles of the chart's
 * symbol and interval and reads them from the source again (POST /api/gochart/repair/<id>?tf=:
 * Binance or OANDA), then GoCharting loads them again.
 *
 * GoCharting refetches history only when its interval changes (resetCache, resetData and
 * setSymbol to the same symbol keep the bars it has), so the chart steps to a neighbouring
 * interval and back, waits for the new history page and restores the visible range. The panels
 * then hear 'candles' and recompute their studies.
 *
 * The same reload runs, quietly, when the live socket reconnects: bars that closed while it was
 * down are in the history but not on the chart.
 */
import { enc, postJson } from '../api';
import type { ChartHub } from '../hub';

/** A timeframe ("1d") as a GoCharting interval ("1D"). */
export function toGcInterval(tf: string): string {
    return String(tf || '').replace(/d$/i, 'D');
}

export type Notify = (message: string, tone: 'up' | 'down' | 'info') => void;

const RELOAD_TIMEOUT_MS = 15000;
/** A flapping socket reloads the chart at most this often. */
export const RECONNECT_RELOAD_GAP_MS = 30000;

/** Another of the chart's intervals to step through: the next one, else the previous. */
export function neighbourInterval(intervals: string[], current: string): string | null {
    const list = (intervals || []).map(String);
    const at = list.findIndex((i) => i.toLowerCase() === String(current || '').toLowerCase());
    if (at === -1) return list.find((i) => i.toLowerCase() !== String(current || '').toLowerCase()) || null;
    return list[at + 1] || list[at - 1] || null;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Make GoCharting load the current symbol and interval's history again. Resolves true once the
 * datafeed has served a new newest page, false if the chart could not be stepped or timed out.
 */
export async function reloadChartData(hub: ChartHub, timeoutMs = RELOAD_TIMEOUT_MS): Promise<boolean> {
    const chart = hub.chart;
    if (typeof chart?.setInterval !== 'function') return false;
    const canonicalId = hub.canonicalId;
    const timeframe = hub.timeframe;
    const current = toGcInterval(timeframe);
    const other = neighbourInterval(hub.cfg.intervals, current);
    if (!other) return false;
    const loadsBefore = hub.datafeed.historyLoads(canonicalId, timeframe);
    let range: any = null;
    try {
        range = hub.api()?.getVisibleRange?.() || null;
    } catch {
        range = null;
    }
    return hub.hold(async () => {
        chart.setInterval(other);
        await pause(50);
        chart.setInterval(current);
        const deadline = Date.now() + timeoutMs;
        while (hub.datafeed.historyLoads(canonicalId, timeframe) <= loadsBefore) {
            if (Date.now() > deadline) return false;
            await pause(150);
        }
        await pause(300); // GoCharting draws the page before it takes a range
        if (range && Number.isFinite(range.from) && Number.isFinite(range.to)) {
            try {
                hub.api()?.setVisibleRange?.(range);
            } catch {
                /* the chart keeps its own range */
            }
        }
        return true;
    });
}

export class CandleRepair {
    private hub: ChartHub;
    private notify: Notify;
    private button: HTMLButtonElement | null = null;
    running = false;
    private lastReconnectReload = 0;

    constructor(hub: ChartHub, notify: Notify) {
        this.hub = hub;
        this.notify = notify;
    }

    /** Add "Fix candles" to GoCharting's header once it is built. */
    mount(): void {
        const chart = this.hub.chart;
        if (typeof chart?.createButton !== 'function') return;
        const add = () => {
            try {
                const button = chart.createButton({
                    text: 'Fix candles',
                    title: 'Read this symbol’s candles at the current interval from the source again, then reload them',
                    align: 'right',
                    onClick: () => void this.run(),
                });
                if (button) {
                    button.setAttribute('data-gcx-fix-candles', '');
                    this.button = button;
                }
            } catch (err) {
                console.warn('GoCharting: Fix candles button not added', err);
            }
        };
        try {
            const ready = chart.headerReady?.();
            if (ready && typeof ready.then === 'function') ready.then(add, add);
            else add();
        } catch {
            add();
        }
    }

    /**
     * The live socket of `canonicalId` / `timeframe` reconnected: reload the chart's candles if
     * it still shows them and no reload ran in the last RECONNECT_RELOAD_GAP_MS. Resolves true
     * when it reloaded.
     */
    async reloadAfterReconnect(canonicalId: string, timeframe: string, now = Date.now()): Promise<boolean> {
        if (this.running || canonicalId !== this.hub.canonicalId || timeframe !== this.hub.timeframe) return false;
        if (now - this.lastReconnectReload < RECONNECT_RELOAD_GAP_MS) return false;
        this.lastReconnectReload = now;
        this.running = true;
        try {
            const reloaded = await reloadChartData(this.hub);
            if (reloaded) this.hub.emit('candles', { canonicalId, timeframe, count: null, reconnected: true });
            else console.warn(`GoCharting: candles not reloaded after the live socket reconnected (${canonicalId} ${timeframe})`);
            return reloaded;
        } catch (err) {
            console.warn('GoCharting: reload after reconnect failed', err);
            return false;
        } finally {
            this.running = false;
        }
    }

    private busy(on: boolean): void {
        if (!this.button) return;
        this.button.disabled = on;
        this.button.textContent = on ? 'Fixing candles…' : 'Fix candles';
        this.button.style.opacity = on ? '0.6' : '';
    }

    /** Repair on the server, reload the chart, report what happened. */
    async run(): Promise<void> {
        if (this.running) return;
        const canonicalId = this.hub.canonicalId;
        const timeframe = this.hub.timeframe;
        if (!canonicalId || !timeframe) return;
        this.running = true;
        this.busy(true);
        try {
            const res = await postJson(`/api/gochart/repair/${enc(canonicalId)}?tf=${enc(timeframe)}`, { tf: timeframe });
            const count = Number(res?.count) || 0;
            const reloaded = canonicalId === this.hub.canonicalId && timeframe === this.hub.timeframe ? await reloadChartData(this.hub) : false;
            this.hub.emit('candles', { canonicalId, timeframe, count });
            const message = String(res?.message || `Repaired ${count} candles for ${canonicalId} (${timeframe}).`);
            if (count <= 0) this.notify(message, 'down');
            else this.notify(reloaded ? message : `${message} Reload the page to see them.`, reloaded ? 'up' : 'info');
        } catch (err: any) {
            console.error('Candle repair failed:', err);
            this.notify(`Candle repair failed: ${err?.message || err}`, 'down');
        } finally {
            this.running = false;
            this.busy(false);
        }
    }
}
