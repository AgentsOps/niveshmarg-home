/**
 * Correlation (docs/plans/gochart-trader-tools.md §6): the chart's instrument against the other
 * four, from /api/gochart/correlation (src/server/market/correlation.ts). For each: the 30- and
 * 90-day correlation of daily returns, a small line of the 30-day correlation over the last 90
 * days, and the correlation of the last 500 returns at the chart's interval. Clicking a row switches
 * the chart to that instrument (as the symbol search does). Loaded while the drawer is open, and again on a symbol or interval
 * change.
 */
import type { ChartHub } from '../hub';
import { fill, h } from '../ui/dom';
import type { Panel, PanelHead } from '../ui/shell';
import type { MarketData } from './data';
import { instrumentById } from '@/lib/gochart/instruments';

const SVG = 'http://www.w3.org/2000/svg';

/** "Strong", "moderate", "weak" or "none", with its direction. */
export function describe(r: number | null): string {
    if (r === null) return '—';
    const a = Math.abs(r);
    const strength = a >= 0.7 ? 'strong' : a >= 0.4 ? 'moderate' : a >= 0.2 ? 'weak' : 'little';
    return strength === 'little' ? 'little relation' : `${strength} ${r > 0 ? 'positive' : 'negative'}`;
}

function cell(r: number | null): HTMLElement {
    const color = r === null ? 'var(--gcx-text-2)' : r >= 0 ? 'var(--gcx-up)' : 'var(--gcx-down)';
    return h('span', { style: { color, fontWeight: '600', fontVariantNumeric: 'tabular-nums' }, title: describe(r) }, r === null ? '—' : r.toFixed(2));
}

/** The rolling correlation as a small line between -1 and 1, the zero line dashed. */
function sparkline(points: { time: number; value: number }[]): Element {
    const w = 120;
    const ht = 28;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('width', String(w));
    svg.setAttribute('height', String(ht));
    svg.setAttribute('viewBox', `0 0 ${w} ${ht}`);
    const y = (v: number) => ((1 - v) / 2) * (ht - 2) + 1;
    const zero = document.createElementNS(SVG, 'line');
    Object.entries({ x1: '0', x2: String(w), y1: String(y(0)), y2: String(y(0)), stroke: 'currentColor', 'stroke-opacity': '0.25', 'stroke-dasharray': '2 2' }).forEach(([k, v]) => zero.setAttribute(k, v));
    svg.appendChild(zero);
    if (points.length >= 2) {
        const path = document.createElementNS(SVG, 'polyline');
        path.setAttribute('points', points.map((p, i) => `${((i / (points.length - 1)) * w).toFixed(1)},${y(p.value).toFixed(1)}`).join(' '));
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', points[points.length - 1].value >= 0 ? 'var(--gcx-up)' : 'var(--gcx-down)');
        path.setAttribute('stroke-width', '1.5');
        svg.appendChild(path);
    }
    return svg;
}

export class CorrelationPanel implements Panel {
    id = 'correlation';
    title = 'Correlation';
    icon = 'correlation';
    private hub: ChartHub;
    private data: MarketData;
    private body: HTMLElement | null = null;
    private head: PanelHead | null = null;
    private shown = false;
    private seq = 0;

    constructor(hub: ChartHub, data: MarketData) {
        this.hub = hub;
        this.data = data;
        hub.on('symbol', () => {
            if (this.shown) void this.load();
        });
    }

    mount(body: HTMLElement, head: PanelHead): void {
        this.body = body;
        this.head = head;
    }

    show(): void {
        this.shown = true;
        void this.load();
    }

    hide(): void {
        this.shown = false;
    }

    async load(force = false): Promise<void> {
        const seq = ++this.seq;
        const { canonicalId, timeframe } = this.hub;
        this.head?.setSub(timeframe);
        if (this.body && !this.body.childNodes.length) fill(this.body, h('div', { class: 'gcx-note' }, 'Loading…'));
        try {
            const p = await this.data.correlation(force);
            if (seq !== this.seq || !this.body) return;
            this.render(p, canonicalId, timeframe);
        } catch (err: any) {
            if (seq !== this.seq || !this.body) return;
            fill(this.body, h('div', { class: 'gcx-note' }, `Correlation not loaded: ${err?.message || err}`));
        }
    }

    /** Switch the chart to another instrument. */
    private open(canonicalId: string): void {
        const inst = instrumentById(canonicalId);
        if (!inst || canonicalId === this.hub.canonicalId) return;
        try {
            this.hub.datafeed.learn({ canonicalId, symbol: inst.symbol, name: inst.name, venue: inst.venue, assetClass: inst.assetClass, tickSize: inst.tickSize });
        } catch (err) {
            console.warn('Correlation: datafeed did not take the symbol', err);
        }
        Promise.resolve(this.hub.chart?.setSymbol?.(canonicalId))
            .then(() => setTimeout(() => this.hub.sync(), 200))
            .catch((err) => console.error('GoCharting setSymbol failed:', err));
    }

    private render(p: any, canonicalId: string, timeframe: string): void {
        if (!this.body) return;
        const me = canonicalId.split(':').pop() || canonicalId;
        const rows: any[] = Array.isArray(p?.rows) ? p.rows : [];
        const th = (text: string, title = '') => h('th', { style: { textAlign: 'right', fontWeight: '500', fontSize: '11px', padding: '4px 6px' }, title }, text);
        fill(this.body,
            h('div', { class: 'gcx-muted', style: { fontSize: '12px', marginBottom: '8px' } }, `${me} against the others. 1 moves together, −1 opposite, 0 unrelated.`),
            h('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: '13px' } },
                h('thead', null, h('tr', null,
                    h('th', { style: { textAlign: 'left', fontWeight: '500', fontSize: '11px', padding: '4px 6px' } }, ''),
                    th('30D', 'Daily returns, last 30 days'), th('90D', 'Daily returns, last 90 days'), th(timeframe, `The last 500 ${timeframe} returns`))),
                h('tbody', null, rows.map((r) => [
                    h('tr', {
                        class: 'is-click', style: { cursor: 'pointer', borderTop: '1px solid var(--gcx-btn-border)' }, title: `Open ${r.short}'s chart`,
                        onClick: () => this.open(r.canonical_id),
                    },
                    h('td', { style: { padding: '8px 6px 2px' } }, h('div', { style: { fontWeight: '600' } }, r.short), h('div', { class: 'gcx-muted', style: { fontSize: '11px' } }, r.name)),
                    h('td', { style: { textAlign: 'right', padding: '8px 6px 2px' } }, cell(r.d30)),
                    h('td', { style: { textAlign: 'right', padding: '8px 6px 2px' } }, cell(r.d90)),
                    h('td', { style: { textAlign: 'right', padding: '8px 6px 2px' }, title: r.recent_n ? `${r.recent_n} matched returns` : '' }, cell(r.recent))),
                    h('tr', null, h('td', { colSpan: 4, style: { padding: '0 6px 8px' } },
                        r.error
                            ? h('div', { class: 'gcx-muted', style: { fontSize: '12px' } }, r.error)
                            : h('div', { class: 'gcx-row', style: { gap: '8px', fontSize: '11px' } }, sparkline(r.rolling || []),
                                h('span', { class: 'gcx-muted' }, `30-day, last 90 days · ${describe(r.d30)}`)))),
                ]))),
            h('div', { class: 'gcx-muted', style: { fontSize: '12px', marginTop: '12px' } },
                'Pearson correlation of log returns from closed candles, matched by period. Gold and silver do not trade at the weekend, so crypto’s Friday-to-Monday move counts as one return, as theirs does. Correlation shifts over time and says nothing about which moves first.'));
    }
}
