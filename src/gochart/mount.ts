/**
 * Mounts GoCharting's SDK (window.GoChartingSDK, loaded by the page from GOCHARTING_SDK_URL) on
 * this app's own datafeed, then the page's panels once the chart is ready. Ported from edge's
 * src/gocharting/index.ts; GoCharting's trading mode stays off (paper trading isn't part of this
 * app). Returns a function that takes it all down again (React unmount, pagehide).
 */
import { NiveshmargDatafeed, type InitialHistory } from './datafeed';
import { makeOpenSocket } from './live';
import { mountSuite, type Suite } from './suite';
import type { SuiteConfig } from './types';

declare global {
    interface Window {
        GoChartingSDK?: { createChart: (container: string | HTMLElement, options: Record<string, unknown>) => any };
        /** The mounted chart, for the browser console. */
        NMCGoChartingChart?: any;
        /** The page's own panels, for the browser console. */
        NMCGoChartingSuite?: Suite;
    }
}

export interface MountOptions {
    /** Shows a message over the chart (null hides it). */
    onNotice: (message: string | null) => void;
    theme: 'light' | 'dark';
    initialHistory?: InitialHistory | null;
    onStartup?: (stage: 'sdk-create-start' | 'sdk-chart-ready' | 'sdk-history-requested' | 'history-ready' | 'sdk-data-ready' | 'first-live-bar') => void;
}

/** Apply `interval` now and re-apply it while the SDK's layout restore settles (about 3s). */
function keepInterval(instance: any, interval: string): ReturnType<typeof setTimeout>[] {
    const apply = () => {
        try {
            if (instance?.symbolInterval?.()?.interval !== interval) instance?.setInterval?.(interval);
        } catch (err) {
            console.warn('GoCharting setInterval failed:', err);
        }
    };
    return [0, 500, 1500, 3000].map((ms) => setTimeout(apply, ms));
}

export function mountGoChart(container: HTMLElement, cfg: SuiteConfig, opts: MountOptions): () => void {
    const sdk = window.GoChartingSDK;
    if (!sdk || typeof sdk.createChart !== 'function') {
        opts.onNotice('The GoCharting SDK did not load. Check the browser console and GOCHARTING_SDK_URL.');
        return () => {};
    }
    let suite: Suite | null = null;
    let destroyed = false;
    let timers: ReturnType<typeof setTimeout>[] = [];
    // A live feed that can't connect says so once, as a toast (history still shows)
    let warned = '';
    const openSocket = makeOpenSocket((id, status, message) => {
        if (status === 'down' && message && warned !== message) {
            warned = message;
            suite?.shell.toast(message, 'down', 10000);
        } else if (status === 'live') {
            warned = '';
        }
    });
    const datafeed = new NiveshmargDatafeed(cfg, {
        onNotice: opts.onNotice,
        initialHistory: opts.initialHistory,
        onInitialHistoryRequest: () => opts.onStartup?.('sdk-history-requested'),
        onInitialHistory: () => {
            if (!destroyed) opts.onStartup?.('history-ready');
        },
        openSocket,
        onBar: (id, tf, bar) => {
            if (destroyed) return;
            opts.onStartup?.('first-live-bar');
            suite?.hub.onLiveBar(id, tf, bar);
        },
        onReconnected: (id, tf) => suite?.repair.reloadAfterReconnect(id, tf),
        onBarClosed: (id, tf) => suite?.hub.onBarClosed(id, tf),
        onQuote: (id, spread) => suite?.hub.onQuote(id, spread),
    });
    opts.onStartup?.('sdk-create-start');
    const chart = sdk.createChart(container, {
        symbol: cfg.canonicalId,
        interval: cfg.interval,
        datafeed,
        licenseKey: cfg.licenseKey,
        theme: opts.theme,
        autosize: true,
        // The SDK restores the person's saved layout just after onReady, interval included.
        // A ?tf= in the URL wins over it: re-applied for a few seconds while that settles.
        onReady: (instance: any) => {
            if (destroyed) return;
            opts.onStartup?.('sdk-chart-ready');
            if (cfg.intervalFromUrl) timers = keepInterval(instance, cfg.interval);
            // Our panels go beside the chart; a failure there must never take GoCharting down
            try {
                suite = mountSuite(cfg, instance || window.NMCGoChartingChart, datafeed, () => {
                    if (!destroyed) opts.onStartup?.('sdk-data-ready');
                });
                window.NMCGoChartingSuite = suite;
            } catch (err) {
                console.error('Niveshmarg panels failed to start:', err);
            }
        },
        onError: (error: unknown) => {
            console.error('GoCharting error:', error);
            opts.onNotice(`GoCharting could not start: ${String((error as any)?.message || error)}`);
        },
    });
    window.NMCGoChartingChart = chart;

    return () => {
        if (destroyed) return;
        destroyed = true;
        timers.forEach(clearTimeout);
        try {
            suite?.destroy();
            chart?.destroy?.();
        } catch (err) {
            console.warn('GoCharting teardown failed:', err);
        } finally {
            datafeed.destroy();
            if (window.NMCGoChartingChart === chart) delete window.NMCGoChartingChart;
            if (window.NMCGoChartingSuite === suite) delete window.NMCGoChartingSuite;
        }
    };
}
