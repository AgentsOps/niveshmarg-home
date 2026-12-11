/**
 * The trader bar: a 32px row above the chart (docs/plans/gochart-trader-tools.md §5.3–5.4).
 *
 * - Left, the trend strip: the trend on 5m, 15m, 1h, 4h and 1d (/api/gochart/mtf/), each a
 *   chip that switches the chart to its interval; the tooltip says why (last BOS / CHoCH, the
 *   EMAs, premium or discount). Shared with Live signals (hub.shared.mtf, 'mtf') for their
 *   "trend agrees" badge.
 * - Right, the market context (/api/gochart/context/). Crypto: Binance's 24-hour change, high,
 *   low and volume live from its @ticker stream, then the futures funding rate with the time to
 *   the next funding, open interest with its 24-hour change and the long/short account ratio
 *   (each hidden when Binance's futures API can't be reached). Metals: the day's change, today's
 *   range against the 14-day ATR, the live spread and whether OANDA's market is open.
 *
 * Reloaded every minute, when the symbol changes and after a bar closes. The chart is moved
 * down by the bar's height while it is mounted.
 */
import { enc, getJson } from '../api';
import type { ChartHub } from '../hub';
import { binanceStreams } from '../live/binance';
import { fill, fmt, h } from '../ui/dom';
import { instrumentById } from '@/lib/gochart/instruments';
import { toGoChartingInterval } from '@/lib/gochart/instruments';

export const BAR_HEIGHT = 32;
const REFRESH_MS = 60_000;
const ARROW: Record<string, string> = { up: '▲', down: '▼', mixed: '◆' };
const TF_LABEL: Record<string, string> = { '5m': '5m', '15m': '15m', '1h': '1h', '4h': '4h', '1d': '1D' };

const compact = (v: number, digits = 2) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: digits }).format(v);
const signed = (v: number, digits = 2) => `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`;

/** "3h 12m" / "12m" until `sec` (epoch seconds). */
export function countdown(sec: number, nowSec = Date.now() / 1000): string {
    const left = Math.max(0, Math.round(sec - nowSec));
    const hrs = Math.floor(left / 3600);
    const mins = Math.floor((left % 3600) / 60);
    return hrs ? `${hrs}h ${mins}m` : `${mins}m`;
}

/** One timeframe's chip tooltip: the reasons behind its arrow. */
export function trendTitle(r: any, decimals: number): string {
    if (r?.error) return `${TF_LABEL[r.tf] || r.tf}: ${r.error}`;
    const parts = [`${TF_LABEL[r.tf] || r.tf}: ${r.trend === 'up' ? 'uptrend' : r.trend === 'down' ? 'downtrend' : r.trend === 'mixed' ? 'mixed (structure and EMAs disagree)' : 'no trend yet'}`];
    if (r.structure) parts.push(`last ${r.structure.type === 'CHOCH' ? 'CHoCH' : 'BOS'} ${r.structure.dir} at ${fmt.price(r.structure.level, decimals)}`);
    if (r.ema) parts.push(r.ema === 'flat' ? 'EMAs 50 / 200 flat' : `price ${r.ema === 'up' ? 'above' : 'below'} EMA 50 ${r.ema === 'up' ? 'above' : 'below'} EMA 200`);
    if (r.zone) parts.push(`${r.zone} of the dealing range`);
    return parts.join(' · ');
}

export class TraderBar {
    private hub: ChartHub;
    root: HTMLElement;
    private strip = h('div', { class: 'gcx-tb-strip', role: 'group', 'aria-label': 'Trend by timeframe' });
    private ticker = h('div', { class: 'gcx-tb-group' });
    private context = h('div', { class: 'gcx-tb-group' });
    private spread = h('span', { class: 'gcx-tb-item', hidden: true });
    private mtf: any = null;
    private ctx: any = null;
    private tick: any = null;
    private offTicker: (() => void) | null = null;
    private timers: ReturnType<typeof setInterval>[] = [];
    private seq = 0;
    private offs: (() => void)[] = [];

    constructor(hub: ChartHub) {
        this.hub = hub;
        this.root = h('div', { id: 'gcx-traderbar', class: 'gcx-traderbar', role: 'region', 'aria-label': 'Trend and market context' },
            this.strip, h('div', { class: 'gcx-grow' }), this.ticker, this.spread, this.context);
        this.offs.push(
            hub.on('symbol', (next: any) => {
                if (next && next.symbolChanged === false) {
                    this.renderStrip(); // the interval changed: only the current chip moves
                    return;
                }
                this.mtf = null;
                this.ctx = null;
                this.tick = null;
                this.hub.shared.mtf = null;
                this.hub.emit('mtf', null);
                this.spread.hidden = true;
                this.render();
                this.watchTicker();
                this.load();
            }),
            hub.on('studiesStale', () => this.load()),
            hub.on('quote', (q: any) => {
                if (q?.canonicalId !== this.hub.canonicalId) return;
                this.spread.hidden = false;
                this.spread.textContent = `Spread ${fmt.price(q.spread, this.hub.decimals)}`;
                this.spread.title = 'Best ask minus best bid, live from OANDA';
            }),
        );
    }

    /** Put the bar above the chart (inside the panels' root, for their theme). */
    mount(parent: HTMLElement): void {
        parent.appendChild(this.root);
        const chart = document.getElementById('gochart');
        if (chart) chart.style.top = `${BAR_HEIGHT}px`;
        this.render();
        this.watchTicker();
        this.load();
        this.timers.push(setInterval(() => document.visibilityState !== 'hidden' && this.load(), REFRESH_MS));
        this.timers.push(setInterval(() => this.renderContext(), 30_000)); // the funding countdown
    }

    private async load(): Promise<void> {
        const seq = ++this.seq;
        const id = this.hub.canonicalId;
        const [mtf, ctx] = await Promise.allSettled([getJson(`/api/gochart/mtf/${enc(id)}`), getJson(`/api/gochart/context/${enc(id)}`)]);
        if (seq !== this.seq || id !== this.hub.canonicalId) return;
        this.mtf = mtf.status === 'fulfilled' ? mtf.value : { error: (mtf.reason as any)?.message || 'not loaded' };
        this.ctx = ctx.status === 'fulfilled' ? ctx.value : null;
        this.hub.shared.mtf = mtf.status === 'fulfilled' ? mtf.value : null;
        this.hub.emit('mtf', this.hub.shared.mtf);
        this.render();
    }

    /** Crypto: Binance's 24-hour ticker, live. */
    private watchTicker(): void {
        this.offTicker?.();
        this.offTicker = null;
        const inst = instrumentById(this.hub.canonicalId);
        if (inst?.source !== 'binance') return;
        this.offTicker = binanceStreams().subscribe(`${inst.sourceSymbol.toLowerCase()}@ticker`, (data) => {
            this.tick = data;
            this.renderTicker();
        });
    }

    private render(): void {
        this.renderStrip();
        this.renderTicker();
        this.renderContext();
    }

    private renderStrip(): void {
        const reads: any[] = Array.isArray(this.mtf?.timeframes) ? this.mtf.timeframes : [];
        if (this.mtf?.error) {
            fill(this.strip, h('span', { class: 'gcx-tb-item gcx-muted', title: this.mtf.error }, 'Trend: not loaded'));
            return;
        }
        const current = this.hub.timeframe;
        fill(this.strip,
            h('span', { class: 'gcx-tb-label' }, 'Trend'),
            (reads.length ? reads : ['5m', '15m', '1h', '4h', '1d'].map((tf) => ({ tf }))).map((r: any) => h('button', {
                type: 'button',
                class: `gcx-tb-chip${r.trend ? ` is-${r.trend}` : ''}${r.tf === current ? ' is-current' : ''}`,
                title: r.trend !== undefined ? `${trendTitle(r, this.hub.decimals)}. Click to show ${TF_LABEL[r.tf]}.` : 'Loading…',
                'aria-label': `${TF_LABEL[r.tf]} ${r.trend || 'loading'}`,
                onClick: () => this.showInterval(r.tf),
            }, TF_LABEL[r.tf] || r.tf, h('span', { class: 'gcx-tb-arrow', 'aria-hidden': 'true' }, r.trend ? ARROW[r.trend] : r.trend === null ? '–' : '…'))));
    }

    private showInterval(tf: string): void {
        try {
            this.hub.chart?.setInterval?.(toGoChartingInterval(tf));
            setTimeout(() => this.hub.sync(), 200);
        } catch (err) {
            console.warn('GoCharting setInterval failed:', err);
        }
    }

    private renderTicker(): void {
        const t = this.tick;
        const inst = instrumentById(this.hub.canonicalId);
        if (!t || inst?.source !== 'binance') {
            fill(this.ticker);
            return;
        }
        const pct = Number(t.P);
        const d = this.hub.decimals;
        fill(this.ticker,
            h('span', { class: 'gcx-tb-item', title: 'Binance spot, last 24 hours' },
                h('span', { class: 'gcx-tb-label' }, '24h'),
                h('b', { class: pct >= 0 ? 'gcx-up' : 'gcx-down' }, signed(pct)),
                h('span', { class: 'gcx-tb-opt' }, ` H ${fmt.price(Number(t.h), d)} L ${fmt.price(Number(t.l), d)}`)),
            h('span', { class: 'gcx-tb-item gcx-tb-opt', title: `24-hour volume: ${compact(Number(t.v), 2)} ${inst.unit}` },
                h('span', { class: 'gcx-tb-label' }, 'Vol'), `${compact(Number(t.q), 2)} ${inst.quote}`));
    }

    private renderContext(): void {
        const c = this.ctx;
        if (!c) {
            fill(this.context);
            return;
        }
        const items: Node[] = [];
        const day = c.day;
        const inst = instrumentById(this.hub.canonicalId);
        if (inst?.source !== 'binance' && day && day.change_pct !== null) {
            items.push(h('span', { class: 'gcx-tb-item', title: 'Change since the prior daily close' },
                h('span', { class: 'gcx-tb-label' }, 'Day'), h('b', { class: day.change_pct >= 0 ? 'gcx-up' : 'gcx-down' }, signed(day.change_pct))));
        }
        if (day && day.range_atr !== null) {
            items.push(h('span', { class: 'gcx-tb-item gcx-tb-opt', title: `Today's range ${fmt.price(day.high - day.low, this.hub.decimals)} against the 14-day ATR ${fmt.price(day.atr14, this.hub.decimals)}` },
                h('span', { class: 'gcx-tb-label' }, 'Range'), `${day.range_atr.toFixed(2)}× ATR`));
        }
        const f = c.futures;
        if (f) {
            if (f.funding_rate_pct !== null) {
                items.push(h('span', { class: 'gcx-tb-item', title: 'Binance USDⓈ-M perpetual: last funding rate, paid every 8 hours (positive: longs pay shorts)' },
                    h('span', { class: 'gcx-tb-label' }, 'Funding'),
                    h('b', { class: f.funding_rate_pct >= 0 ? 'gcx-up' : 'gcx-down' }, `${f.funding_rate_pct.toFixed(4)}%`),
                    f.next_funding_time ? ` · ${countdown(f.next_funding_time)}` : ''));
            }
            if (f.open_interest !== null) {
                items.push(h('span', { class: 'gcx-tb-item', title: 'Binance USDⓈ-M perpetual: open interest, and its change over 24 hours' },
                    h('span', { class: 'gcx-tb-label' }, 'OI'), `${compact(f.open_interest)} ${inst?.unit || ''}`,
                    f.open_interest_change_pct !== null ? h('b', { class: f.open_interest_change_pct >= 0 ? 'gcx-up' : 'gcx-down' }, ` ${signed(f.open_interest_change_pct, 1)}`) : null));
            }
            if (f.long_short_ratio !== null) {
                items.push(h('span', { class: 'gcx-tb-item gcx-tb-opt', title: 'Binance USDⓈ-M perpetual: accounts long against accounts short (last 5 minutes)' },
                    h('span', { class: 'gcx-tb-label' }, 'L/S'), f.long_short_ratio.toFixed(2), f.long_pct !== null ? ` (${Math.round(f.long_pct)}% long)` : ''));
            }
        } else if (c.futures_error) {
            items.push(h('span', { class: 'gcx-tb-item gcx-muted gcx-tb-opt2', title: c.futures_error }, 'Futures data unavailable'));
        }
        if (c.session) {
            items.push(h('span', { class: `gcx-tb-item`, title: c.session.reason || 'OANDA: Sunday 18:00 to Friday 17:00 New York time' },
                h('span', { class: `gcx-tag ${c.session.open ? 'is-up' : ''}` }, c.session.open ? 'Market open' : 'Market closed')));
        }
        fill(this.context, items);
    }

    destroy(): void {
        this.timers.forEach(clearInterval);
        this.offTicker?.();
        this.offs.forEach((off) => off());
        this.root.remove();
        const chart = document.getElementById('gochart');
        if (chart) chart.style.top = '0px';
    }
}
