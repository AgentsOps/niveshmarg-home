/**
 * The GoCharting page's own tools, mounted beside the chart once GoCharting is ready (ported from
 * niveshmarg-edge's suite.ts): the right rail with its panels (Live signals; one drawer each for
 * Smart Money Concepts, Chart patterns, Market cycles, Price action & gaps, Key levels and
 * Exchange sessions; Economic calendar; Correlation; Alerts; Position size; the Glossary; at its
 * foot Market info, with the trend and market context, and Reset settings), Fix candles in
 * GoCharting's header, and the symbol search popup that GoCharting's own search box opens. They share the chart state through ChartHub and draw only
 * through GoCharting's public API.
 *
 * Left out on purpose (owner's call, 2026-12-11): Ask Nimo, the AI check, the strategy runner,
 * paper trading (Trade, Positions, header Sell / Buy) and backtest results.
 */
import type { NiveshmargDatafeed } from './datafeed';
import { AlertEngine, AlertsPanel } from './features/alerts';
import { CalendarPanel } from './features/calendar';
import { CorrelationPanel } from './features/correlation';
import { MarketData } from './features/data';
import { GlossaryPanel } from './features/glossary';
import { MarketInfoPanel } from './features/marketInfo';
import { PositionSizePanel } from './features/positionSize';
import { CandleRepair } from './features/repair';
import { confirmReset } from './features/resetSettings';
import { SignalsPanel } from './features/signals';
import { StudyStore } from './features/studies';
import { CyclesDrawer, LevelsDrawer, PatternsDrawer, PriceActionDrawer, SessionsDrawer, SmcDrawer } from './features/studyDrawers';
import { mountSymbolSearch, type SymbolSearch } from './features/symbolSearch';
import { ChartHub } from './hub';
import { purgeStaleOverlays } from './overlay';
import type { SuiteConfig } from './types';
import { Shell } from './ui/shell';
import { injectStyles } from './ui/styles';

export interface Suite {
    hub: ChartHub;
    shell: Shell;
    data: MarketData;
    alerts: AlertEngine;
    repair: CandleRepair;
    search: SymbolSearch;
    panels: {
        signals: SignalsPanel; smc: SmcDrawer; patterns: PatternsDrawer; cycles: CyclesDrawer; priceAction: PriceActionDrawer; levels: LevelsDrawer; sessions: SessionsDrawer;
        calendar: CalendarPanel; correlation: CorrelationPanel; alerts: AlertsPanel; sizing: PositionSizePanel; glossary: GlossaryPanel; info: MarketInfoPanel;
    };
    destroy(): void;
}

/** /go/chart/<id>?…: the same query on another instrument's path. */
export function pathFor(canonicalId: string, search: string): string {
    const params = new URLSearchParams(search);
    params.delete('markers');
    const query = params.toString();
    return `/go/chart/${canonicalId}${query ? `?${query}` : ''}`;
}

export const PAGE_TITLE_SUFFIX = 'GoCharting — Niveshmarg Edge';

export function mountSuite(cfg: SuiteConfig, chart: any, datafeed: NiveshmargDatafeed, onDataReady?: () => void): Suite {
    injectStyles();
    const hub = new ChartHub(cfg, chart, datafeed);
    const data = new MarketData(hub);
    let shell: Shell | null = null;
    const store = new StudyStore(cfg.studyDefaults);
    const dot = (id: string) => (on: boolean) => shell?.setDot(id, on ? 'accent' : null);
    const notify = (message: string, tone: 'up' | 'down' | 'info') => shell?.toast(message, tone);
    const alerts = new AlertEngine(hub, notify);
    const panels = {
        signals: new SignalsPanel(hub, data, store, (tone) => shell?.setDot('signals', tone)),
        smc: new SmcDrawer(hub, data, store, dot('smc')),
        patterns: new PatternsDrawer(hub, data, store, dot('patterns')),
        cycles: new CyclesDrawer(hub, data, store, dot('cycles')),
        priceAction: new PriceActionDrawer(hub, data, store, dot('priceaction')),
        levels: new LevelsDrawer(hub, data, store, dot('levels')),
        sessions: new SessionsDrawer(hub, data, store, dot('sessions')),
        calendar: new CalendarPanel(hub, data, dot('calendar')),
        correlation: new CorrelationPanel(hub, data),
        alerts: new AlertsPanel(hub, data, alerts, dot('alerts')),
        sizing: new PositionSizePanel(hub),
        glossary: new GlossaryPanel(),
        info: new MarketInfoPanel(hub),
    };
    shell = new Shell(hub, [
        panels.signals, panels.smc, panels.patterns, panels.cycles, panels.priceAction, panels.levels, panels.sessions, panels.calendar, panels.correlation, panels.alerts, panels.sizing, panels.glossary, panels.info,
    ], [{ id: 'reset', title: 'Reset settings', icon: 'reset', run: () => void confirmReset() }]);
    shell.attach();
    hub.on('toast', (t: any) => t?.message && notify(String(t.message), t.tone || 'info'));
    // Live signals' card buttons
    const levelsOf = (sig: any) => ({
        entry: Number(sig.entry_price ?? sig.price) || null,
        stop: Number(sig.stop_loss) || null,
        target: Number(sig.tp1) || null,
    });
    panels.signals.actions = {
        size: (sig) => {
            panels.sizing.useSignal(levelsOf(sig));
            shell?.open('sizing');
        },
        alert: (sig) => {
            const { stop, target } = levelsOf(sig);
            const name = sig.source === 'SMC' || sig.source === 'PRICE_ACTION' ? String(sig.setup_label || sig.setup || 'setup') : String(sig.pattern || 'signal');
            const set = [
                target ? alerts.addPrice(hub.canonicalId, target, { note: `${name} target` }) : null,
                stop ? alerts.addPrice(hub.canonicalId, stop, { note: `${name} stop` }) : null,
            ].filter(Boolean).length;
            notify(set ? `Alerts set at the ${name} target and stop. See Alerts.` : 'This signal has no target or stop to alert on.', 'info');
        },
    };
    const repair = new CandleRepair(hub, notify);
    repair.mount();
    const search = mountSymbolSearch(hub, notify);
    hub.start();

    // GoCharting restores its saved layout (our earlier overlays included) for a few seconds
    // after start: remove the stale ones as it settles
    const timers = [0, 1500, 3500, 6000].map((ms) => setTimeout(() => purgeStaleOverlays(hub), ms));

    let readyFired = false;
    let destroyed = false;
    const ready = () => {
        if (readyFired || destroyed) return;
        readyFired = true;
        hub.sync();
        hub.emit('ready');
        panels.info.start();
    };
    try {
        hub.api()?.dataReady?.(() => {
            onDataReady?.();
            setTimeout(ready, 300);
        });
    } catch {
        /* older SDK builds */
    }
    hub.whenBars(15000).then(() => setTimeout(ready, 800));

    // The URL follows the chart's symbol, so a reload or a shared link opens what is shown
    hub.on('symbol', ({ canonicalId, symbolChanged }) => {
        if (!symbolChanged || typeof history === 'undefined') return;
        try {
            history.replaceState(history.state, '', pathFor(canonicalId, location.search));
            document.title = `${canonicalId.split(':').pop()} · ${PAGE_TITLE_SUFFIX}`;
            document.cookie = `gochart_last=${encodeURIComponent(canonicalId)}; path=/; max-age=31536000; samesite=lax`;
        } catch {
            /* the URL stays */
        }
    });

    return {
        hub,
        shell,
        data,
        alerts,
        repair,
        search,
        panels,
        destroy() {
            destroyed = true;
            timers.forEach(clearTimeout);
            search.destroy();
            panels.signals.destroy();
            panels.smc.destroy();
            panels.patterns.destroy();
            panels.cycles.destroy();
            panels.priceAction.destroy();
            panels.levels.destroy();
            panels.calendar.destroy();
            panels.sessions.destroy();
            panels.sizing.destroy();
            alerts.destroy();
            panels.info.destroy();
            data.destroy();
            shell?.destroy();
            hub.destroy();
        },
    };
}
