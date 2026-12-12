/**
 * Market info: a drawer behind the info icon at the foot of the rail
 * (docs/plans/gochart-trader-tools.md §5.3–5.4; it was a bar above the chart until the owner moved
 * it here, so the chart keeps its full height).
 *
 * - Trend: the trend on 5m, 15m, 1h, 4h and 1d (/api/gochart/mtf/), one row each with why
 *   (last BOS / CHoCH, the EMAs, premium or discount); a row switches the chart to its interval.
 *   Shared with Live signals (hub.shared.mtf, 'mtf') for their "trend agrees" badge, so it loads
 *   whether or not the drawer is open.
 * - Market (/api/gochart/context/). Crypto: Binance's 24-hour change, high, low and volume live
 *   from its @ticker stream, then the futures funding rate with the time to the next funding,
 *   open interest with its 24-hour change and the long/short account ratio (each left out when
 *   Binance's futures API can't be reached). Metals: the day's change, the live spread and
 *   whether OANDA's market is open. Both: today's range against the 14-day ATR.
 *
 * Reloaded every minute, when the symbol changes and after a bar closes.
 */
import { enc, getJson } from '../api';
import type { ChartHub } from '../hub';
import { binanceStreams } from '../live/binance';
import { fill, fmt, h } from '../ui/dom';
import type { Panel, PanelHead } from '../ui/shell';
import { instrumentById } from '@/lib/gochart/instruments';
import { toGoChartingInterval } from '@/lib/gochart/instruments';

const REFRESH_MS = 60_000;
const ARROW: Record<string, string> = { up: '▲', down: '▼', mixed: '◆' };
const TF_LABEL: Record<string, string> = { '5m': '5m', '15m': '15m', '1h': '1h', '4h': '4h', '1d': '1D' };
const TREND_WORD: Record<string, string> = { up: 'Uptrend', down: 'Downtrend', mixed: 'Mixed' };

const compact = (v: number, digits = 2) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: digits }).format(v);
const signed = (v: number, digits = 2) => `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%`;
const tone = (v: number) => (v >= 0 ? 'gcx-up' : 'gcx-down');

/** "3h 12m" / "12m" until `sec` (epoch seconds). */
export function countdown(sec: number, nowSec = Date.now() / 1000): string {
    const left = Math.max(0, Math.round(sec - nowSec));
    const hrs = Math.floor(left / 3600);
    const mins = Math.floor((left % 3600) / 60);
    return hrs ? `${hrs}h ${mins}m` : `${mins}m`;
}

/** One timeframe's reasons behind its trend: last BOS / CHoCH, the EMAs, the dealing range. */
export function trendReasons(r: any, decimals: number): string[] {
    if (r?.error) return [String(r.error)];
    const parts: string[] = [];
    if (r.trend === 'mixed') parts.push('structure and EMAs disagree');
    if (r.structure) parts.push(`last ${r.structure.type === 'CHOCH' ? 'CHoCH' : 'BOS'} ${r.structure.dir} at ${fmt.price(r.structure.level, decimals)}`);
    if (r.ema) parts.push(r.ema === 'flat' ? 'EMAs 50 / 200 flat' : `price ${r.ema === 'up' ? 'above' : 'below'} EMA 50 ${r.ema === 'up' ? 'above' : 'below'} EMA 200`);
    if (r.zone) parts.push(`${r.zone} of the dealing range`);
    return parts;
}

/** A label and value cell of the market grid. */
const cell = (label: string, value: Node | string, title?: string) =>
    [h('dt', { title }, label), h('dd', { title }, value)];

export class MarketInfoPanel implements Panel {
    id = 'info';
    title = 'Market info';
    icon = 'info';
    bottom = true;
    private hub: ChartHub;
    private head: PanelHead | null = null;
    private trend = h('div', { class: 'gcx-mi-trend', role: 'group', 'aria-label': 'Trend by timeframe' });
    private market = h('dl', { class: 'gcx-kv' });
    private futures = h('dl', { class: 'gcx-kv' });
    private futuresLabel = h('div', { class: 'gcx-label', hidden: true }, 'Binance futures');
    private note = h('div', { class: 'gcx-note', style: { marginTop: '16px' } });
    private spread: number | null = null;
    private mtf: any = null;
    private ctx: any = null;
    private tick: any = null;
    private offTicker: (() => void) | null = null;
    private timers: ReturnType<typeof setInterval>[] = [];
    private started = false;
    private seq = 0;
    private offs: (() => void)[] = [];

    constructor(hub: ChartHub) {
        this.hub = hub;
        this.offs.push(
            hub.on('symbol', (next: any) => {
                if (next && next.symbolChanged === false) {
                    this.renderTrend(); // the interval changed: only the current row moves
                    return;
                }
                this.mtf = null;
                this.ctx = null;
                this.tick = null;
                this.spread = null;
                this.hub.shared.mtf = null;
                this.hub.emit('mtf', null);
                this.render();
                if (this.started) {
                    this.watchTicker();
                    this.load();
                }
            }),
            hub.on('quote', (q: any) => {
                if (q?.canonicalId !== this.hub.canonicalId) return;
                this.spread = Number(q.spread);
                this.renderMarket();
            }),
        );
    }

    /** Start loading: the trend feeds Live signals even while this drawer is closed. */
    start(): void {
        this.started = true;
        this.watchTicker();
        this.load();
        this.timers.push(setInterval(() => document.visibilityState !== 'hidden' && this.load(), REFRESH_MS));
        this.timers.push(setInterval(() => this.renderMarket(), 30_000)); // the funding countdown
    }

    mount(body: HTMLElement, head: PanelHead): void {
        this.head = head;
        fill(body,
            h('div', { class: 'gcx-label', style: { marginTop: '0' } }, 'Trend'),
            this.trend,
            h('div', { class: 'gcx-label' }, 'Market'),
            this.market,
            this.futuresLabel,
            this.futures,
            this.note);
        this.render();
    }

    show(): void {
        this.render();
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
            this.renderMarket();
        });
    }

    private render(): void {
        this.head?.setSub(this.hub.canonicalId.split(':').pop() || '');
        this.renderTrend();
        this.renderMarket();
    }

    private renderTrend(): void {
        if (this.mtf?.error) {
            fill(this.trend, h('div', { class: 'gcx-note is-error' }, `Trend not loaded: ${this.mtf.error}`));
            return;
        }
        const reads: any[] = Array.isArray(this.mtf?.timeframes) ? this.mtf.timeframes : ['5m', '15m', '1h', '4h', '1d'].map((tf) => ({ tf }));
        const current = this.hub.timeframe;
        fill(this.trend, reads.map((r: any) => {
            const loading = r.trend === undefined && !r.error;
            const word = r.error ? 'Not loaded' : loading ? 'Loading…' : TREND_WORD[r.trend] || 'No trend yet';
            const reasons = loading ? [] : trendReasons(r, this.hub.decimals);
            return h('button', {
                type: 'button',
                class: `gcx-mi-row${r.trend ? ` is-${r.trend}` : ''}${r.tf === current ? ' is-current' : ''}`,
                title: `Show the ${TF_LABEL[r.tf] || r.tf} chart`,
                'aria-label': `${TF_LABEL[r.tf] || r.tf}: ${word}${reasons.length ? `, ${reasons.join(', ')}` : ''}. Show this interval.`,
                'aria-current': r.tf === current ? 'true' : undefined,
                onClick: () => this.showInterval(r.tf),
            },
            h('span', { class: 'gcx-mi-tf' }, TF_LABEL[r.tf] || r.tf),
            h('span', { class: 'gcx-mi-arrow', 'aria-hidden': 'true' }, r.trend ? ARROW[r.trend] : '–'),
            h('span', { class: 'gcx-grow' },
                h('span', { class: 'gcx-mi-word' }, word),
                reasons.length ? h('span', { class: 'gcx-item-sub' }, reasons.join(' · ')) : null));
        }));
    }

    private showInterval(tf: string): void {
        try {
            this.hub.chart?.setInterval?.(toGoChartingInterval(tf));
            setTimeout(() => this.hub.sync(), 200);
        } catch (err) {
            console.warn('GoCharting setInterval failed:', err);
        }
    }

    private renderMarket(): void {
        const inst = instrumentById(this.hub.canonicalId);
        const d = this.hub.decimals;
        const c = this.ctx;
        const day = c?.day;
        const cells: Node[] = [];
        if (inst?.source === 'binance') {
            const t = this.tick;
            if (t) {
                const pct = Number(t.P);
                cells.push(
                    ...cell('24h change', h('span', { class: tone(pct) }, signed(pct)), 'Binance spot, last 24 hours'),
                    ...cell('24h volume', `${compact(Number(t.q), 2)} ${inst.quote}`, `${compact(Number(t.v), 2)} ${inst.unit} traded in 24 hours`),
                    ...cell('24h high', fmt.price(Number(t.h), d)),
                    ...cell('24h low', fmt.price(Number(t.l), d)),
                );
            }
        } else if (day && day.change_pct !== null) {
            cells.push(...cell('Day change', h('span', { class: tone(day.change_pct) }, signed(day.change_pct)), 'Change since the prior daily close'));
        }
        if (day && day.range_atr !== null) {
            cells.push(...cell('Range', `${day.range_atr.toFixed(2)}× ATR`, `Today's range ${fmt.price(day.high - day.low, d)} against the 14-day ATR ${fmt.price(day.atr14, d)}`));
        }
        if (this.spread !== null && Number.isFinite(this.spread)) {
            cells.push(...cell('Spread', fmt.price(this.spread, d), 'Best ask minus best bid, live from OANDA'));
        }
        if (c?.session) {
            cells.push(...cell('Market', h('span', { class: `gcx-tag ${c.session.open ? 'is-up' : ''}` }, c.session.open ? 'Open' : 'Closed'),
                c.session.reason || 'OANDA: Sunday 18:00 to Friday 17:00 New York time'));
        }
        fill(this.market, cells.length ? cells : h('div', { class: 'gcx-item-sub', style: { gridColumn: '1 / -1' } }, c === null && !this.tick ? 'Loading…' : 'No market data.'));

        const f = c?.futures;
        const fut: Node[] = [];
        if (f) {
            if (f.funding_rate_pct !== null) {
                fut.push(...cell('Funding', h('span', null, h('span', { class: tone(f.funding_rate_pct) }, `${f.funding_rate_pct.toFixed(4)}%`), f.next_funding_time ? ` · ${countdown(f.next_funding_time)}` : ''),
                    'USDⓈ-M perpetual: last funding rate, paid every 8 hours (positive: longs pay shorts), and the time to the next'));
            }
            if (f.open_interest !== null) {
                fut.push(...cell('Open interest', h('span', null, `${compact(f.open_interest)} ${inst?.unit || ''}`,
                    f.open_interest_change_pct !== null ? h('span', { class: tone(f.open_interest_change_pct) }, ` ${signed(f.open_interest_change_pct, 1)}`) : null),
                    'USDⓈ-M perpetual: open interest, and its change over 24 hours'));
            }
            if (f.long_short_ratio !== null) {
                fut.push(...cell('Long / short', `${f.long_short_ratio.toFixed(2)}${f.long_pct !== null ? ` (${Math.round(f.long_pct)}% long)` : ''}`,
                    'USDⓈ-M perpetual: accounts long against accounts short (last 5 minutes)'));
            }
        }
        this.futuresLabel.hidden = !fut.length;
        fill(this.futures, fut);
        this.note.textContent = c?.futures_error ? `Futures data unavailable: ${c.futures_error}` : '';
        this.note.hidden = !c?.futures_error;
    }

    destroy(): void {
        this.timers.forEach(clearInterval);
        this.offTicker?.();
        this.offs.forEach((off) => off());
    }
}
