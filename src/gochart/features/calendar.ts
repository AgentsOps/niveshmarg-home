/**
 * Economic calendar (docs/plans/gochart-trader-tools.md §6): this week's events from
 * /api/gochart/calendar (ForexFactory's weekly JSON, kept an hour on the server), filtered by
 * currency and impact, as a list by day with countdowns and as vertical lines on the chart (one
 * per release time; events published together share it).
 *
 * The rail's dot lights when a high-impact USD event is under an hour away. Live signals warns on
 * a signal within 30 minutes of one (src/lib/gochart/calendar.ts highImpactNear). The choices are
 * kept per browser (localStorage).
 */
import type { ChartHub } from '../hub';
import { OverlayLayer } from '../overlay';
import { fill, h } from '../ui/dom';
import type { Panel, PanelHead } from '../ui/shell';
import type { MarketData } from './data';
import { toggleRow } from './studies';
import {
    countdown, matchesFilter, type CalendarEvent, type CurrencyFilter, type ImpactFilter,
} from '@/lib/gochart/calendar';

const STORE_KEY = 'gcx.calendar';
const TICK_MS = 30_000;
const REFRESH_MS = 60_000;
/** The rail's dot: a high-impact USD event this close */
const SOON_SEC = 60 * 60;

export const IMPACT_COLOR: Record<string, string> = { high: '#ef4444', medium: '#f59e0b', low: '#94a3b8', holiday: '#64748b' };
const IMPACT_RANK: Record<string, number> = { high: 0, medium: 1, low: 2, holiday: 3 };

interface Saved {
    currency: CurrencyFilter;
    impact: ImpactFilter;
    markers: boolean;
}

function load(): Saved {
    const base: Saved = { currency: 'usd', impact: 'high', markers: true };
    try {
        const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
        if (s && typeof s === 'object') {
            return {
                currency: ['usd', 'majors', 'all'].includes(s.currency) ? s.currency : base.currency,
                impact: ['high', 'medium', 'all'].includes(s.impact) ? s.impact : base.impact,
                markers: typeof s.markers === 'boolean' ? s.markers : base.markers,
            };
        }
    } catch {
        /* unreadable: defaults */
    }
    return base;
}

const dayText = (sec: number) => new Date(sec * 1000).toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'short' });
const timeText = (sec: number) => new Date(sec * 1000).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

export class CalendarPanel implements Panel {
    id = 'calendar';
    title = 'Economic calendar';
    icon = 'calendar';
    private hub: ChartHub;
    private data: MarketData;
    private saved = load();
    private layer: OverlayLayer;
    private body: HTMLElement | null = null;
    private head: PanelHead | null = null;
    private payload: any = null;
    private error: string | null = null;
    private shown = false;
    private timer: ReturnType<typeof setInterval>;
    private onDot: (on: boolean) => void;
    private seq = 0;
    private nextRefresh = Infinity;
    private destroyed = false;

    constructor(hub: ChartHub, data: MarketData, onDot: (on: boolean) => void = () => {}) {
        this.hub = hub;
        this.data = data;
        this.onDot = onDot;
        this.layer = new OverlayLayer(hub, 'calendar');
        hub.on('ready', () => void this.load());
        hub.on('symbol', () => this.drawMarkers());
        hub.on('candles', () => this.drawMarkers());
        this.timer = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            if (Date.now() >= this.nextRefresh) void this.load();
            this.updateDot();
            if (this.shown) this.render();
        }, TICK_MS);
    }

    /** This week's events, or [] before they load. */
    events(): CalendarEvent[] {
        return Array.isArray(this.payload?.events) ? this.payload.events : [];
    }

    private filtered(): CalendarEvent[] {
        return this.events().filter((e) => matchesFilter(e, this.saved.currency, this.saved.impact));
    }

    private save(): void {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify(this.saved));
        } catch {
            /* private mode: not kept */
        }
    }

    async load(force = false): Promise<void> {
        this.nextRefresh = Date.now() + REFRESH_MS;
        const before = this.payload;
        try {
            const payload = await this.data.calendar(force);
            if (this.destroyed) return;
            this.payload = payload;
            this.error = this.payload?.error && !this.payload?.events?.length ? String(this.payload.error) : null;
        } catch (err: any) {
            if (this.destroyed) return;
            this.error = String(err?.message || err);
        }
        this.updateDot();
        if (this.body) this.render();
        if (this.payload !== before) {
            this.hub.emit('calendar', this.events());
            await this.drawMarkers();
        }
    }

    private updateDot(): void {
        const now = Date.now() / 1000;
        this.onDot(this.events().some((e) => e.impact === 'high' && e.currency === 'USD' && e.time >= now && e.time - now <= SOON_SEC));
    }

    /** The chosen events as vertical lines (or none, when switched off). */
    private async drawMarkers(): Promise<void> {
        const seq = ++this.seq;
        if (this.saved.markers && this.events().length) await this.hub.whenBars();
        if (seq !== this.seq) return;
        this.layer.begin();
        if (this.saved.markers) {
            // one line per release time: events published together share it, the most important named
            const byTime = new Map<number, CalendarEvent[]>();
            for (const e of this.filtered()) byTime.set(e.time, [...(byTime.get(e.time) || []), e]);
            for (const [time, group] of byTime) {
                const top = [...group].sort((x, y) => IMPACT_RANK[x.impact] - IMPACT_RANK[y.impact])[0];
                const text = `${top.currency} ${top.title}${group.length > 1 ? ` +${group.length - 1}` : ''}`;
                this.layer.vline(time, { color: IMPACT_COLOR[top.impact] || IMPACT_COLOR.low, dash: 'Dashed', text, textAt: 'Right' });
            }
        }
        await this.layer.commit(() => seq !== this.seq);
    }

    mount(body: HTMLElement, head: PanelHead): void {
        this.body = body;
        this.head = head;
        this.render();
    }

    show(): void {
        this.shown = true;
        this.render();
        void this.load();
    }

    hide(): void {
        this.shown = false;
    }

    private seg<T extends string>(value: T, options: [T, string][], set: (v: T) => void): HTMLElement {
        return h('div', { class: 'gcx-seg' }, options.map(([v, label]) => h('button', {
            type: 'button', class: v === value ? 'is-active' : '', onClick: () => set(v),
        }, label)));
    }

    private changed(): void {
        this.save();
        this.render();
        void this.drawMarkers();
    }

    private render(): void {
        if (!this.body) return;
        const now = Math.floor(Date.now() / 1000);
        const list = this.filtered();
        const next = list.find((e) => e.time >= now - 60);
        this.head?.setSub(list.length ? `${list.length} this week` : '');
        const byDay = new Map<string, CalendarEvent[]>();
        for (const e of list) byDay.set(dayText(e.time), [...(byDay.get(dayText(e.time)) || []), e]);
        const p = this.payload;
        fill(this.body,
            h('div', { class: 'gcx-row', style: { flexWrap: 'wrap', gap: '8px', marginBottom: '8px' } },
                this.seg(this.saved.currency, [['usd', 'USD'], ['majors', 'Majors'], ['all', 'All']], (v) => {
                    this.saved.currency = v;
                    this.changed();
                }),
                this.seg(this.saved.impact, [['high', 'High'], ['medium', 'High + medium'], ['all', 'All']], (v) => {
                    this.saved.impact = v;
                    this.changed();
                })),
            toggleRow('Mark on the chart', this.saved.markers, (on) => {
                this.saved.markers = on;
                this.changed();
            }, { sub: h('span', null, 'A dashed line at each listed event') }),
            this.error ? h('div', { class: 'gcx-note', style: { marginTop: '8px' } }, `Calendar not loaded: ${this.error}`) : null,
            !this.error && !list.length ? h('div', { class: 'gcx-note', style: { marginTop: '8px' } }, this.payload ? 'No events this week for these choices.' : 'Loading…') : null,
            [...byDay].map(([day, events]) => [
                h('div', { class: 'gcx-muted', style: { fontSize: '11px', margin: '12px 0 4px', textTransform: 'uppercase', letterSpacing: '.04em' } }, day),
                events.map((e) => {
                    const past = e.time < now - 60;
                    return h('div', {
                        class: 'gcx-card', style: { padding: '8px 10px', marginBottom: '6px', opacity: past ? '0.6' : '1', ...(e === next ? { borderColor: 'var(--gcx-accent)' } : {}) },
                    },
                    h('div', { class: 'gcx-row is-between' },
                        h('div', { class: 'gcx-row', style: { minWidth: '0', gap: '6px' } },
                            h('span', { title: `${e.impact} impact`, style: { width: '8px', height: '8px', borderRadius: '50%', flex: 'none', background: IMPACT_COLOR[e.impact] } }),
                            h('span', { class: 'gcx-tag' }, e.currency),
                            h('span', { style: { fontWeight: '500', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: e.title }, e.title)),
                        h('span', { class: 'gcx-muted', style: { fontSize: '12px', whiteSpace: 'nowrap' } }, timeText(e.time))),
                    h('div', { class: 'gcx-row is-between', style: { fontSize: '12px', marginTop: '4px' } },
                        h('span', { class: 'gcx-muted' }, [e.forecast ? `Forecast ${e.forecast}` : '', e.previous ? `Previous ${e.previous}` : ''].filter(Boolean).join(' · ') || ' '),
                        h('span', { class: e === next ? 'gcx-tag is-accent' : 'gcx-muted' }, countdown(e.time, now))));
                }),
            ]),
            h('div', { class: 'gcx-muted', style: { fontSize: '12px', marginTop: '12px' } },
                `This week's events from ${p?.source || 'ForexFactory'}${p?.fetched_at ? `, fetched ${timeText(p.fetched_at)}` : ''}${p?.stale ? ' (the last copy: the feed is not answering)' : ''}. Times are in your time zone. All five instruments are priced in US dollars, so USD events matter to each. Live signals warns on a signal within 30 minutes of a high-impact USD event. The feed is unofficial: check important releases at their source.`));
    }

    destroy(): void {
        this.destroyed = true;
        this.seq += 1;
        clearInterval(this.timer);
        this.layer.clear();
    }
}
