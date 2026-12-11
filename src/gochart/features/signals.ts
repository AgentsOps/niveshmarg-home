/**
 * Live signals: the chart's pattern, SMC and price action signals at its interval (from the same APIs the
 * studies use), with each setup type's win rate backtested on the chart's history, and the levels
 * drawn on the chart on click (for the skipped patterns too), a link to each setup's /learn page,
 * a "trend agrees" badge from the trend strip (how many of 5m–1D trend the signal's way), "Size it"
 * (the position size drawer) and "Alert" (price alerts at its target and stop) buttons,
 * and the Entry arrows switch: a buy / sell arrow at every listed signal's entry, drawn whether or
 * not the panel is open (moved here from the Studies panel in Phase A). Ported from niveshmarg-edge's
 * features/signals.ts without its AI check, runner signals and recorded-signal excursions (no
 * database here).
 */
import type { ChartHub } from '../hub';
import { OverlayLayer } from '../overlay';
import { fill, fmt, h, icon, num } from '../ui/dom';
import { ICONS } from '../ui/icons';
import type { Panel, PanelHead } from '../ui/shell';
import type { MarketData } from './data';
import { learnLink, toggleRow, type StudyStore } from './studies';
import { learnForSignal } from '@/lib/quant/registry';
import { highImpactNear, WARN_WINDOW_SEC, type CalendarEvent } from '@/lib/gochart/calendar';
import { LEVEL } from '../ui/palette';

const REFRESH_MS = 60_000;
const ACTIVE = new Set(['ACTIVE', 'DETECTED', 'TRIGGERED', 'OPEN']);
const TONE_TAG: Record<string, string> = { green: 'is-up', red: 'is-down', orange: 'is-accent', amber: 'is-accent', neutral: '' };
const STATUS_TAG: Record<string, string> = { ACTIVE: 'is-accent', DETECTED: 'is-accent', TARGET_HIT: 'is-up', STOPPED: 'is-down', EXPIRED: '' };

/** Pattern + SMC signals, newest first, one per id. */
export function mergeSignals(patterns: any, smc: any, priceAction: any = null): any[] {
    const seen = new Set<string>();
    const out: any[] = [];
    for (const list of [patterns?.signals, smc?.signals, priceAction?.signals]) {
        for (const sig of Array.isArray(list) ? list : []) {
            const id = String(sig?.id ?? '');
            if (!id || seen.has(id)) continue;
            seen.add(id);
            out.push(sig);
        }
    }
    const t = (s: any) => num(s.signal_time) ?? num(s.time) ?? 0;
    return out.sort((a, b) => t(b) - t(a));
}

export function signalName(sig: any): string {
    if (sig.source === 'SMC') return `SMC · ${sig.setup_label || sig.setup || 'setup'}`;
    if (sig.source === 'PRICE_ACTION') return `Price action · ${sig.setup_label || sig.setup || 'setup'}`;
    return String(sig.pattern || sig.strategy || sig.source || 'Signal');
}

/** Where a signal enters: its entry price; a skipped pattern's is its breakout bar's close. */
export function signalEntry(sig: any): unknown {
    return sig.entry_price ?? sig.price ?? sig.close;
}

export function isLong(sig: any): boolean {
    return sig.action === 'BUY' || sig.direction === 'LONG';
}

/**
 * A buy (up) or sell (down) arrow at each signal's bar and entry price, its setup and levels in
 * the tooltip. Signals without a time or an entry are skipped. Returns how many were drawn.
 */
export function drawSignalArrows(layer: OverlayLayer, signals: any[], decimals = 2): number {
    let drawn = 0;
    const px = (v: unknown) => fmt.price(v, decimals);
    for (const sig of Array.isArray(signals) ? signals : []) {
        const t = num(sig?.signal_time) ?? num(sig?.time);
        const entry = num(sig?.entry_price) ?? num(sig?.price);
        if (t === null || entry === null) continue;
        const long = isLong(sig);
        const tip = `${long ? 'BUY' : 'SELL'} · ${signalName(sig)} · entry ${px(entry)} · SL ${px(sig.stop_loss)} · TP ${px(sig.tp1)}`;
        layer.arrow(t, entry, long ? 'buy' : 'sell', '', tip);
        drawn += 1;
    }
    return drawn;
}

export class SignalsPanel implements Panel {
    id = 'signals';
    title = 'Live signals';
    icon = 'signals';
    private hub: ChartHub;
    private data: MarketData;
    private body: HTMLElement | null = null;
    private head: PanelHead | null = null;
    private list = h('div');
    private status = h('div', { class: 'gcx-muted', style: { fontSize: '12px' } });
    private filter: 'all' | 'active' = 'all';
    private signals: any[] = [];
    private skipped: any[] = [];
    /** This week's economic calendar, for the high-impact event warning (none when it can't load) */
    private calendar: CalendarEvent[] = [];
    private selected: string | null = null;
    private layer: OverlayLayer;
    private arrowLayer: OverlayLayer;
    private arrowStatus = h('div', { class: 'gcx-item-sub' });
    private arrowSeq = 0;
    private loadFailed = false;
    private store: StudyStore;
    /** What the card buttons do (set by the suite). */
    actions: { size?: (sig: any) => void; alert?: (sig: any) => void } = {};
    private timer: ReturnType<typeof setInterval> | null = null;
    private seq = 0;
    private onDot: (tone: 'accent' | null) => void;

    constructor(hub: ChartHub, data: MarketData, store: StudyStore, onDot: (tone: 'accent' | null) => void = () => {}) {
        this.hub = hub;
        this.data = data;
        this.store = store;
        this.layer = new OverlayLayer(hub, 'signal');
        this.arrowLayer = new OverlayLayer(hub, 'signal-arrows');
        this.onDot = onDot;
        hub.on('symbol', () => {
            this.selected = null;
            this.layer.clear();
            this.load();
        });
        hub.on('ready', () => this.load());
        hub.on('studiesStale', () => this.load(false, true)); // a bar closed (features/data.ts)
        hub.on('mtf', () => this.render()); // the trend strip reloaded: the badges change
    }

    mount(body: HTMLElement, head: PanelHead): void {
        this.body = body;
        this.head = head;
        const seg = h('div', { class: 'gcx-seg' },
            ['all', 'active'].map((key) => h('button', {
                type: 'button',
                class: key === this.filter ? 'is-active' : '',
                onClick: (e: Event) => {
                    this.filter = key as 'all' | 'active';
                    seg.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b === e.currentTarget));
                    this.render();
                },
            }, key === 'all' ? 'All' : 'Active')));
        head.setActions(h('button', { class: 'gcx-icon-btn', type: 'button', title: 'Refresh', 'aria-label': 'Refresh signals', onClick: () => this.load(true) }, icon(ICONS.refresh, 16)));
        if (!this.arrowStatus.textContent) this.arrowStatus.textContent = this.store.choices.arrows ? 'Waiting for the chart…' : 'Off';
        fill(body,
            toggleRow('Entry arrows', this.store.choices.arrows, (on) => {
                this.store.choices.arrows = on;
                this.store.save();
                this.drawArrows();
            }, { strong: true, sub: this.arrowStatus }),
            h('div', { class: 'gcx-divider' }),
            h('div', { class: 'gcx-row is-between', style: { marginBottom: '10px' } }, seg, this.status), this.list);
        this.render();
    }

    show(): void {
        this.load();
        if (!this.timer) this.timer = setInterval(() => document.visibilityState !== 'hidden' && this.load(true), REFRESH_MS);
    }

    hide(): void {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    /** Load (or re-read from the shared cache) and render. `quiet`: no loading text. */
    async load(force = false, quiet = false): Promise<void> {
        const seq = ++this.seq;
        if (!quiet) this.status.textContent = 'Loading…';
        const [pat, smc, pa, cal] = await Promise.allSettled([this.data.patterns(force), this.data.smc(force), this.data.priceAction(force), this.data.calendar()]);
        if (seq !== this.seq) return;
        this.calendar = cal.status === 'fulfilled' && Array.isArray(cal.value?.events) ? cal.value.events : [];
        const patterns = pat.status === 'fulfilled' ? pat.value : null;
        const smcData = smc.status === 'fulfilled' ? smc.value : null;
        this.signals = mergeSignals(patterns, smcData, pa.status === 'fulfilled' ? pa.value : null);
        this.skipped = Array.isArray(patterns?.skipped) ? patterns.skipped : [];
        this.hub.shared.signals = this.signals;
        const failed = [pat.status === 'rejected' ? 'patterns' : '', smc.status === 'rejected' ? 'SMC' : '', pa.status === 'rejected' ? 'price action' : ''].filter(Boolean);
        this.status.textContent = failed.length ? `Could not load ${failed.join(' and ')}` : `${this.hub.timeframe} · updated ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
        this.onDot(this.signals.some((s) => s.status === 'ACTIVE' && (num(s.bars_ago) ?? 99) <= 3) ? 'accent' : null);
        this.head?.setSub(String(this.signals.length || ''));
        this.loadFailed = failed.length > 0;
        this.render();
        this.drawArrows();
    }

    /** The entry arrows of the listed signals, or none when switched off. */
    private async drawArrows(): Promise<void> {
        const seq = ++this.arrowSeq;
        const stale = () => seq !== this.arrowSeq;
        this.arrowLayer.begin();
        const n = this.store.choices.arrows ? drawSignalArrows(this.arrowLayer, this.signals, this.hub.decimals) : 0;
        if (!(await this.arrowLayer.commit(stale))) return;
        this.arrowStatus.textContent = this.store.choices.arrows
            ? `${n} signal${n === 1 ? '' : 's'} on the chart${this.loadFailed ? ' · some signals not loaded' : ''}`
            : 'Off';
    }

    private render(): void {
        if (!this.body) return;
        const shown = this.signals.filter((s) => this.filter === 'all' || ACTIVE.has(String(s.status)));
        const skipped = this.filter === 'all' ? this.skipped : [];
        if (!shown.length && !skipped.length) {
            fill(this.list, h('div', { class: 'gcx-empty' }, this.filter === 'active' ? 'No active signals on this chart.' : `No pattern, SMC or price action signals on ${this.hub.timeframe} right now.`));
            return;
        }
        fill(this.list,
            shown.length ? shown.map((s) => this.card(s)) : h('div', { class: 'gcx-note' }, `No trade signals on ${this.hub.timeframe} right now.`),
            skipped.length ? [
                h('div', { class: 'gcx-label' }, `Skipped patterns · ${skipped.length}`),
                h('div', { class: 'gcx-muted', style: { fontSize: '12px', marginBottom: '8px' } },
                    'Found on the chart in the last 120 bars, but they failed the signal rules, so no trade.'),
                skipped.map((s) => this.skippedCard(s)),
            ] : null);
    }

    /**
     * A pattern the signal rules dropped: what it was, the levels it would have traded at (entry
     * at its breakout bar's close, as a signal's), drawn on click, and why there is no trade.
     */
    private skippedCard(sig: any): HTMLElement {
        const d = this.hub.decimals;
        const long = isLong(sig);
        const id = String(sig.id);
        const t = num(sig.signal_time) ?? num(sig.time);
        return h('div', {
            class: `gcx-card is-click is-skipped${this.selected === id ? ' is-active' : ''}`,
            onClick: () => this.select(sig),
        },
            h('div', { class: 'gcx-row is-between' },
                h('div', { class: 'gcx-row', style: { minWidth: '0' } },
                    h('span', { class: 'gcx-tag' }, long ? 'BUY' : 'SELL'),
                    h('span', { style: { fontWeight: '500', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, signalName(sig))),
                h('span', { class: 'gcx-row', style: { gap: '4px' } }, this.learn(sig), h('span', { class: 'gcx-tag' }, 'skipped'))),
            h('div', { class: 'gcx-muted', style: { fontSize: '12px', margin: '4px 0 8px' } },
                t !== null ? fmt.time(t) : '', num(sig.bars_ago) !== null ? ` · ${sig.bars_ago} bars ago` : '',
                num(sig.quality) !== null ? ` · quality ${Math.round(sig.quality)}` : ''),
            h('dl', { class: 'gcx-kv is-3' },
                h('div', null, h('dt', null, 'Entry'), h('dd', null, fmt.price(signalEntry(sig), d))),
                h('div', null, h('dt', null, 'Stop'), h('dd', { class: 'gcx-down' }, fmt.price(sig.stop_loss, d))),
                h('div', null, h('dt', null, 'Target'), h('dd', { class: 'gcx-up' }, fmt.price(sig.tp1, d)))),
            sig.reason ? h('div', { style: { marginTop: '8px', fontSize: '12px', color: 'var(--gcx-text-2)' } }, sig.reason) : null);
    }

    private card(sig: any): HTMLElement {
        const d = this.hub.decimals;
        const long = isLong(sig);
        const wr = sig.win_rate;
        const id = String(sig.id);
        const t = num(sig.signal_time) ?? num(sig.time);
        // Live setups are tinted by side, finished ones (stopped, target hit, expired) grey
        const tint = ACTIVE.has(String(sig.status || 'ACTIVE')) ? (long ? 'is-buy' : 'is-sell') : 'is-idle';
        const card = h('div', { class: `gcx-card is-click ${tint}${this.selected === id ? ' is-active' : ''}`, 'data-tint': tint, onClick: () => this.select(sig) },
            h('div', { class: 'gcx-row is-between' },
                h('div', { class: 'gcx-row', style: { minWidth: '0' } },
                    h('span', { class: `gcx-tag ${long ? 'is-up' : 'is-down'}` }, long ? 'BUY' : 'SELL'),
                    h('span', { style: { fontWeight: '500', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, signalName(sig))),
                h('span', { class: 'gcx-row', style: { gap: '4px' } },
                    this.learn(sig),
                    h('span', { class: `gcx-tag ${STATUS_TAG[sig.status] || ''}` }, String(sig.status || '').replace(/_/g, ' ').toLowerCase()))),
            h('div', { class: 'gcx-muted', style: { fontSize: '12px', margin: '4px 0 8px' } },
                t !== null ? fmt.time(t) : '', num(sig.bars_ago) !== null ? ` · ${sig.bars_ago} bars ago` : '', sig.timeframe ? ` · ${sig.timeframe}` : ''),
            h('dl', { class: 'gcx-kv is-3' },
                h('div', null, h('dt', null, 'Entry'), h('dd', null, fmt.price(sig.entry_price ?? sig.price, d))),
                h('div', null, h('dt', null, 'Stop'), h('dd', { class: 'gcx-down' }, fmt.price(sig.stop_loss, d))),
                h('div', null, h('dt', null, 'Target 1'), h('dd', { class: 'gcx-up' }, fmt.price(sig.tp1, d))),
                h('div', null, h('dt', null, 'Target 2'), h('dd', null, fmt.price(sig.tp2, d))),
                h('div', null, h('dt', null, 'Reward:risk'), h('dd', null, String(sig.risk_reward || '—'))),
                h('div', null, h('dt', null, sig.source === 'SMC' ? 'Confluence' : 'Quality'), h('dd', null,
                    sig.source === 'SMC' && num(sig.confluence_score) !== null ? `${sig.confluence_score}/${sig.confluence_max ?? 6}` : num(sig.quality) !== null ? String(Math.round(sig.quality)) : '—'))),
            wr && wr.decided ? h('div', { class: 'gcx-row', style: { marginTop: '8px', fontSize: '12px' } },
                h('span', { class: `gcx-tag ${TONE_TAG[wr.tone] || ''}` }, `${fmt.pct(wr.win_rate, 0)} win`),
                h('span', { class: 'gcx-muted' }, `${wr.label}: ${wr.wins} of ${wr.decided} decided reached target 1`)) : null,
            sig.primary_reason ? h('div', { style: { marginTop: '8px', fontSize: '12px', color: 'var(--gcx-text-2)' } }, sig.primary_reason) : null,
            this.newsWarning(sig, t),
            this.tools(sig));
        return card;
    }

    /**
     * A warning when a high-impact USD event falls within 30 minutes of the signal, or, while it is
     * still active, within the next 30 minutes (Economic calendar).
     */
    private newsWarning(sig: any, t: number | null): HTMLElement | null {
        if (!this.calendar.length) return null;
        const now = Math.floor(Date.now() / 1000);
        const near = t !== null ? highImpactNear(this.calendar, t) : [];
        const soon = ACTIVE.has(String(sig.status || 'ACTIVE'))
            ? this.calendar.filter((e) => e.impact === 'high' && e.currency === 'USD' && e.time >= now && e.time - now <= WARN_WINDOW_SEC)
            : [];
        const events = [...new Map([...near, ...soon].map((e) => [e.id, e])).values()];
        if (!events.length) return null;
        const byTime = new Map<number, CalendarEvent[]>();
        for (const e of events) byTime.set(e.time, [...(byTime.get(e.time) || []), e]);
        const names = [...byTime].map(([time, group]) => `${group[0].title}${group.length > 1 ? ` +${group.length - 1} more` : ''} (${new Date(time * 1000).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })})`).join(', ');
        return h('div', { class: 'gcx-row', style: { marginTop: '8px', fontSize: '12px', gap: '6px', color: 'var(--gcx-down)' } },
            h('span', { class: 'gcx-tag is-down' }, 'News'),
            h('span', null, `Within 30 minutes of high-impact USD news: ${names}`));
    }

    /** The trend badge and the Size it / Alert buttons under a card. */
    private tools(sig: any): HTMLElement {
        const long = isLong(sig);
        const reads: any[] = Array.isArray(this.hub.shared.mtf?.timeframes) ? this.hub.shared.mtf.timeframes : [];
        const known = reads.filter((r) => r.trend);
        const agree = known.filter((r) => r.trend === (long ? 'up' : 'down')).length;
        const tfs = known.filter((r) => r.trend === (long ? 'up' : 'down')).map((r) => (r.tf === '1d' ? '1D' : r.tf)).join(', ');
        const badge = known.length
            ? h('span', {
                class: `gcx-tag ${agree >= 4 ? 'is-up' : agree <= 1 ? 'is-down' : 'is-accent'}`,
                title: `Timeframes trending the signal's way (trend strip): ${tfs || 'none'}`,
            }, `Trend agrees ${agree}/${reads.length}`)
            : null;
        const button = (label: string, title: string, fn?: (s: any) => void) => fn ? h('button', {
            class: 'gcx-btn is-small', type: 'button', title,
            onClick: (e: Event) => {
                e.stopPropagation();
                fn(sig);
            },
        }, label) : null;
        return h('div', { class: 'gcx-row is-between', style: { marginTop: '10px' } },
            badge || h('span'),
            h('span', { class: 'gcx-row', style: { gap: '4px' } },
                button('Size it', 'Work out the position size for this signal', this.actions.size),
                button('Alert', 'Alert me when the price reaches this signal’s target or stop', this.actions.alert)));
    }

    /** The /learn link of a signal's setup (a click on it opens the page, not the signal). */
    private learn(sig: any): HTMLElement | null {
        const href = learnForSignal(sig);
        if (!href) return null;
        const link = learnLink(href, signalName(sig));
        link.addEventListener('click', (e) => e.stopPropagation());
        return link;
    }

    /** Draw a signal's levels and bring its bar into view (click again to clear). */
    select(sig: any): void {
        const id = String(sig.id);
        this.layer.clear();
        if (this.selected === id) {
            this.selected = null;
            this.render();
            return;
        }
        this.selected = id;
        const t = num(sig.signal_time) ?? num(sig.time);
        const entry = num(signalEntry(sig));
        const skipped = String(sig.id).startsWith('skip_');
        if (t !== null) {
            const d = this.hub.decimals;
            const lbl = (name: string, v: unknown) => `${name} ${fmt.price(v, d)}`;
            const long = isLong(sig);
            if (entry !== null) this.layer.level(entry, t, null, { color: LEVEL.entry, text: lbl('Entry', entry) });
            if (num(sig.stop_loss) !== null) this.layer.level(sig.stop_loss, t, null, { color: LEVEL.stop, dash: 'Dashed', text: lbl('SL', sig.stop_loss) });
            if (num(sig.tp1) !== null) this.layer.level(sig.tp1, t, null, { color: LEVEL.target, dash: 'Dashed', text: lbl(num(sig.tp2) !== null ? 'TP1' : 'TP', sig.tp1) });
            if (num(sig.tp2) !== null) this.layer.level(sig.tp2, t, null, { color: LEVEL.target, dash: 'Dotted', text: lbl('TP2', sig.tp2) });
            if (entry !== null) this.layer.arrow(t, entry, long ? 'buy' : 'sell', skipped ? `${signalName(sig)} (skipped)` : signalName(sig));
            this.reveal(t);
        }
        this.render();
    }

    /** Scroll the chart so `t` (seconds) is in view, keeping the zoom. */
    private reveal(t: number): void {
        const api = this.hub.api();
        try {
            const range = api?.getVisibleRange?.();
            if (!range || (t >= range.from && t <= range.to)) return;
            const half = (range.to - range.from) / 2;
            api.setVisibleRange({ from: t - half * 1.4, to: t + half * 0.6 });
        } catch {
            /* the view stays as it is */
        }
    }

    destroy(): void {
        this.hide();
        this.layer.clear();
        this.arrowLayer.clear();
    }
}
