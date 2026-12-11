/**
 * The study drawers, one rail icon each (docs/plans/gochart-trader-tools.md, Phase A): Smart
 * Money Concepts, Chart patterns, Key levels and Exchange sessions. Until 2026-12-11 they were the
 * sections of one Studies panel; the drawing, the saved choices and the rows are still shared
 * (features/studies.ts), so a choice saved before the split carries over.
 *
 * Each drawer draws its own layer and redraws on its own: switching one study never redraws the
 * others. A drawer's study stays on the chart with its drawer closed (drawn from the saved
 * choices once the chart has its candles), is redrawn when the symbol or interval changes, after
 * Fix candles, after each bar the live feed closes ('studiesStale', features/data.ts) and every
 * minute. The rail shows a dot on the icon of each study that is on.
 */
import type { ChartHub } from '../hub';
import { OverlayLayer } from '../overlay';
import { fill, fmt, h, num } from '../ui/dom';
import type { Panel, PanelHead } from '../ui/shell';
import type { MarketData } from './data';
import { learnForIct, learnForPatternFamily, learnForElliott, learnForPriceAction, learnForSmcPart, learnForWyckoff } from '@/lib/quant/registry';
import {
    EXCHANGE_SESSIONS, MAX_SESSION_DAYS, MAX_SESSION_STEP, MIN_SESSION_DAYS, ownSession, sessionBoxes, sessionClock,
} from './sessions';
import {
    PATTERN_KINDS, TONE_TAG, clampDays, drawCycles, drawIct, drawLevels, drawPatterns, drawPriceAction, drawSessions, drawSmc, opacityRow, rangeRow, toggleRow, widthRow,
    type StudyChoices, type StudyStore,
} from './studies';
import { ICT_GROUPS, ICT_PARTS, LEVEL_PARTS, MORE_PATTERN_GROUPS, MORE_PATTERN_PARTS, EW_GROUPS, EW_PARTS, PA_GROUPS, PA_PARTS, SMC_PARTS, WY_GROUPS, WY_PARTS } from './studyParts';

const REFRESH_MS = 60_000;

type Bars = { time: number }[];

/** What every study drawer shares: its layer, the hub events it redraws on, its status line. */
abstract class StudyDrawer implements Panel {
    abstract id: string;
    abstract title: string;
    abstract icon: string;
    protected hub: ChartHub;
    protected data: MarketData;
    protected store: StudyStore;
    protected layer: OverlayLayer;
    protected body: HTMLElement | null = null;
    protected head: PanelHead | null = null;
    protected status = h('div', { class: 'gcx-item-sub' });
    private onActive: (on: boolean) => void;
    private timer: ReturnType<typeof setInterval> | null = null;
    private seq = 0;

    constructor(hub: ChartHub, data: MarketData, store: StudyStore, layerName: string, onActive: (on: boolean) => void) {
        this.hub = hub;
        this.data = data;
        this.store = store;
        this.layer = new OverlayLayer(hub, layerName);
        this.onActive = onActive;
        hub.on('symbol', () => this.redraw());
        hub.on('candles', () => {
            if (this.isOn()) this.redraw(true);
        });
        hub.on('ready', () => {
            if (this.isOn()) this.redraw();
        });
        hub.on('studiesStale', () => {
            if (this.isOn()) this.redraw();
        });
        this.timer = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            if (this.isOn()) this.redraw(true);
            else this.tick();
        }, REFRESH_MS);
        // The rail's dot for a study saved as on, before the chart is ready
        queueMicrotask(() => this.onActive(this.isOn()));
    }

    protected get choices(): StudyChoices {
        return this.store.choices;
    }

    /** Whether this drawer's study is switched on. */
    abstract isOn(): boolean;
    protected abstract setOnValue(on: boolean): void;
    /** The drawer's contents (built again after a master switch). */
    protected abstract render(): void;
    /** Fetch and draw (or clear, when off); `stale()` says a newer redraw has started. */
    protected abstract draw(bars: Bars, force: boolean, stale: () => boolean): Promise<void>;
    /** Every minute while the study is off (the sessions' open / closed clock). */
    protected tick(): void {}

    /** Turn the study on or off (its master switch). */
    setOn(on: boolean): Promise<void> {
        this.setOnValue(on);
        this.save();
        if (this.body) this.render();
        return this.redraw();
    }

    /** Save the choices and redraw this study. */
    protected changed(): void {
        this.save();
        this.redraw();
    }

    private save(): void {
        this.store.save();
        this.onActive(this.isOn());
    }

    /** The status line before the first redraw: "Off", or a wait note. */
    protected initialStatus(): void {
        if (!this.status.textContent) this.status.textContent = this.isOn() ? 'Waiting for the chart…' : 'Off';
    }

    mount(body: HTMLElement, head: PanelHead): void {
        this.body = body;
        this.head = head;
        this.render();
    }

    async redraw(force = false): Promise<void> {
        const seq = ++this.seq;
        const bars = this.isOn() ? await this.hub.whenBars() : this.hub.bars();
        if (seq !== this.seq) return;
        this.head?.setSub(this.hub.timeframe);
        await this.draw(bars, force, () => seq !== this.seq);
        if (seq === this.seq) this.onActive(this.isOn());
    }

    /** Removes what is drawn (a slice at a time); false when a newer redraw started. */
    protected async clearLayer(stale: () => boolean): Promise<boolean> {
        this.layer.begin();
        return this.layer.commit(stale);
    }

    destroy(): void {
        if (this.timer) clearInterval(this.timer);
        this.layer.clear();
    }
}

function lastTimeAndStep(bars: Bars): [number | null, number] {
    const lastTime = bars.length ? Math.floor(bars[bars.length - 1].time / 1000) : null;
    const step = Math.max(60, (bars.length > 1 ? (bars[bars.length - 1].time - bars[bars.length - 2].time) / 1000 : 0) || 900);
    return [lastTime, step];
}

function note(text: string): HTMLElement {
    return h('div', { class: 'gcx-muted', style: { fontSize: '12px', marginTop: '12px' } }, text);
}

// ---------------------------------------------------------------- Smart Money Concepts

export class SmcDrawer extends StudyDrawer {
    id = 'smc';
    title = 'Smart Money Concepts';
    icon = 'smc';
    private trackBox = h('div');
    /** Each ICT concept's line under its switch: its count on the chart and win rate. */
    private ictSubs = new Map<string, HTMLElement>();
    private ict: any = null;

    constructor(hub: ChartHub, data: MarketData, store: StudyStore, onActive: (on: boolean) => void = () => {}) {
        super(hub, data, store, 'smc', onActive);
    }

    /** "4 on the chart · wins 39% of 61 (backtest)" for one ICT concept. */
    private ictSub(key: string): string {
        if (!this.ict) return '';
        const n = Number(this.ict.counts?.[key] ?? 0);
        const parts = [n ? `${n} in the last ${Math.min(150, this.ict.bars || 150)} bars` : 'none in the last 150 bars'];
        const wr = this.ict.win_rates?.[`ICT:${key}`];
        if (wr && wr.decided) parts.push(`target first ${Math.round(wr.win_rate)}% of ${wr.decided}`);
        return parts.join(' · ');
    }

    private renderIctSubs(): void {
        for (const [key, el] of this.ictSubs) el.textContent = this.ictSub(key);
    }

    isOn(): boolean {
        return this.choices.smc;
    }

    protected setOnValue(on: boolean): void {
        this.choices.smc = on;
    }

    protected render(): void {
        if (!this.body) return;
        const c = this.choices;
        this.initialStatus();
        fill(this.body,
            toggleRow('Smart Money Concepts', c.smc, (on) => this.setOn(on), { strong: true, sub: this.status, learn: '/learn/smart-money-concepts' }),
            h('div', { class: 'gcx-list', style: { paddingLeft: '8px' } },
                SMC_PARTS.map((p) => toggleRow(p.label, c.smcParts[p.key] !== false, (on) => {
                    c.smcParts[p.key] = on;
                    this.changed();
                }, { swatch: p.color, learn: learnForSmcPart(p.key) }))),
            this.trackBox,
            h('div', { class: 'gcx-label', style: { marginTop: '14px' } }, 'ICT concepts'),
            ICT_GROUPS.map((group) => [
                h('div', { class: 'gcx-muted', style: { fontSize: '11px', margin: '8px 0 2px 8px', textTransform: 'uppercase', letterSpacing: '.04em' } }, group),
                h('div', { class: 'gcx-list', style: { paddingLeft: '8px' } },
                    ICT_PARTS.filter((p) => p.group === group).map((p) => {
                        const sub = h('span', null, this.ictSub(p.key));
                        this.ictSubs.set(p.key, sub);
                        return toggleRow(p.label, c.ictParts[p.key] === true, (on) => {
                            c.ictParts[p.key] = on;
                            this.changed();
                        }, { swatch: p.color, sub, learn: learnForIct(p.key) });
                    })),
            ]),
            note('Computed on this app’s server from the chart’s candles at its interval. The track record replays the SMC setups on the chart’s history. ICT win rates: target (2R, or the setup’s own) before stop, backtested on the chart’s history before costs. Market maker models, Power of Three and inducement are rule-of-thumb readings, marked “possible”. Session concepts use New York time and need intraday bars (Judas up to 30m, Silver Bullet up to 15m, Power of Three up to 1h).'));
        this.head?.setSub(this.hub.timeframe);
    }

    private renderTrack(record: any): void {
        if (!record || !record.trades) {
            fill(this.trackBox);
            return;
        }
        fill(this.trackBox, h('div', { class: 'gcx-card', style: { marginTop: '8px' } },
            h('div', { class: 'gcx-row is-between', style: { marginBottom: '8px' } },
                h('span', { style: { fontWeight: '500' } }, 'SMC setups on this chart'),
                h('span', { class: 'gcx-muted', style: { fontSize: '11px' } }, `${record.bars} bars · ${record.basis || ''}`)),
            h('dl', { class: 'gcx-kv is-3' },
                h('div', null, h('dt', null, 'Trades'), h('dd', null, String(record.trades))),
                h('div', null, h('dt', null, 'Win rate'), h('dd', null, fmt.pct(record.win_rate))),
                h('div', null, h('dt', null, 'Expectancy'), h('dd', { class: (record.expectancy_r ?? 0) >= 0 ? 'gcx-up' : 'gcx-down' }, `${num(record.expectancy_r)?.toFixed(2) ?? '—'}R`)),
                h('div', null, h('dt', null, 'Profit factor'), h('dd', null, num(record.profit_factor)?.toFixed(2) ?? '—')),
                h('div', null, h('dt', null, 'Total'), h('dd', { class: (record.total_r ?? 0) >= 0 ? 'gcx-up' : 'gcx-down' }, `${num(record.total_r)?.toFixed(1) ?? '—'}R`)),
                h('div', null, h('dt', null, 'Max DD'), h('dd', null, `${num(record.max_drawdown_r)?.toFixed(1) ?? '—'}R`)))));
    }

    protected async draw(bars: Bars, force: boolean, stale: () => boolean): Promise<void> {
        if (!this.choices.smc) {
            if (!(await this.clearLayer(stale))) return;
            this.status.textContent = 'Off';
            this.renderTrack(null);
            return;
        }
        const [lastTime, step] = lastTimeAndStep(bars);
        this.status.textContent = 'Loading…';
        try {
            const smc = await this.data.smc(force);
            if (stale()) return;
            this.layer.begin();
            const n = drawSmc(this.layer, smc, this.choices.smcParts, lastTime, step) + drawIct(this.layer, smc?.ict, this.choices.ictParts, lastTime, step);
            if (!(await this.layer.commit(stale))) return;
            this.status.textContent = `${n} item${n === 1 ? '' : 's'} on the chart${smc?.message ? ` · ${smc.message}` : ''}`;
            this.renderTrack(smc?.track_record);
            this.ict = smc?.ict ?? null;
            this.renderIctSubs();
        } catch (err: any) {
            if (stale()) return;
            this.layer.clear();
            this.status.textContent = `Not loaded: ${err?.message || err}`;
        }
    }
}

// ---------------------------------------------------------------- Chart patterns

export class PatternsDrawer extends StudyDrawer {
    id = 'patterns';
    title = 'Chart patterns';
    icon = 'patterns';
    private kindsBox = h('div', { class: 'gcx-list', style: { paddingLeft: '8px' } });
    private winRates: Record<string, any> = {};
    /** Patterns of each kind in the payload (the newest 60 of each engine) */
    private counts: Record<string, number> = {};

    constructor(hub: ChartHub, data: MarketData, store: StudyStore, onActive: (on: boolean) => void = () => {}) {
        super(hub, data, store, 'patterns', onActive);
    }

    isOn(): boolean {
        return this.choices.patterns;
    }

    protected setOnValue(on: boolean): void {
        this.choices.patterns = on;
    }

    protected render(): void {
        if (!this.body) return;
        const c = this.choices;
        this.initialStatus();
        this.renderKinds();
        fill(this.body,
            h('div', { class: 'gcx-label' }, 'Classical'),
            toggleRow('Chart patterns', c.patterns, (on) => this.setOn(on), { strong: true, sub: this.status, learn: '/learn/chart-patterns' }),
            opacityRow('Line opacity', c.patternOpacity, (v) => {
                if (v === c.patternOpacity) return;
                c.patternOpacity = v;
                this.changed();
            }),
            this.kindsBox,
            note('Win rates are backtested on the chart’s last 1500 bars: a pattern counts as a win when it reached target 1 before its stop. Pick a signal in Live signals to see its levels. Harmonics trade the first down (or up) candle inside the reversal zone their ratios give; Adam & Eve name the shape of the double tops and bottoms above and trade as those. Island reversals need a market that gaps, so they show on metals, not 24/7 crypto.'));
        this.head?.setSub(this.hub.timeframe);
    }

    private renderKinds(): void {
        const c = this.choices;
        const row = (key: string, label: string, on: boolean) => {
            const wr = this.winRates[key];
            const n = this.counts[key] ?? 0;
            const sub = wr && wr.decided
                ? h('span', null, h('span', { class: `gcx-tag ${TONE_TAG[wr.tone] || ''}` }, `${fmt.pct(wr.win_rate, 0)} win`), ` ${wr.wins}/${wr.decided} in backtest${n ? ` · ${n} on the chart` : ''}`)
                : n ? h('span', null, `${n} on the chart`) : null;
            return toggleRow(label, on, (v) => {
                c.kinds[key] = v;
                this.changed();
            }, { sub, learn: learnForPatternFamily(key) });
        };
        const group = (name: string) => h('div', { class: 'gcx-muted', style: { fontSize: '11px', margin: '8px 0 2px', textTransform: 'uppercase', letterSpacing: '.04em' } }, name);
        fill(this.kindsBox,
            group('Classic'),
            PATTERN_KINDS.map((k) => row(k.key, k.label, c.kinds[k.key] !== false)),
            MORE_PATTERN_GROUPS.map((g) => [
                group(g),
                MORE_PATTERN_PARTS.filter((p) => p.group === g).map((p) => row(p.key, p.label, c.kinds[p.key] ?? p.on)),
            ]));
    }

    protected async draw(_bars: Bars, force: boolean, stale: () => boolean): Promise<void> {
        if (!this.choices.patterns) {
            if (!(await this.clearLayer(stale))) return;
            this.status.textContent = 'Off';
            return;
        }
        this.status.textContent = 'Loading…';
        try {
            const pat = await this.data.patterns(force);
            if (stale()) return;
            this.layer.begin();
            const n = drawPatterns(this.layer, pat, this.choices.kinds, this.choices.patternOpacity);
            if (!(await this.layer.commit(stale))) return;
            this.winRates = pat?.win_rates || {};
            this.counts = {};
            for (const p of Array.isArray(pat?.patterns) ? pat.patterns : []) this.counts[p.pattern] = (this.counts[p.pattern] ?? 0) + 1;
            this.renderKinds();
            const detected = num(pat?.detected) ?? (pat?.patterns || []).length;
            this.status.textContent = `${n} of ${detected} detected on the last ${pat?.bars ?? '—'} bars`;
        } catch (err: any) {
            if (stale()) return;
            this.layer.clear();
            this.status.textContent = `Not loaded: ${err?.message || err}`;
        }
    }
}

// ---------------------------------------------------------------- Key levels

// ---------------------------------------------------------------- Price action & gaps

/**
 * Price action setups and gaps (Phase C3, /api/gochart/priceaction/): a switch per setup in five
 * groups, each with its count on the chart and, for those that trade, its backtested win rate.
 * Their trades are listed in Live signals.
 */
export class PriceActionDrawer extends StudyDrawer {
    id = 'priceaction';
    title = 'Price action & gaps';
    icon = 'priceaction';
    private subs = new Map<string, HTMLElement>();
    private pa: any = null;

    constructor(hub: ChartHub, data: MarketData, store: StudyStore, onActive: (on: boolean) => void = () => {}) {
        super(hub, data, store, 'priceaction', onActive);
    }

    isOn(): boolean {
        return this.choices.priceAction;
    }

    protected setOnValue(on: boolean): void {
        this.choices.priceAction = on;
    }

    /** "3 in the last 150 bars · target first 41% of 32" for one setup. */
    private sub(key: string): string {
        if (!this.pa) return '';
        const n = Number(this.pa.counts?.[key] ?? 0);
        const window = Math.min(150, this.pa.bars || 150);
        const parts = [n ? `${n} in the last ${window} bars` : `none in the last ${window} bars`];
        const wr = this.pa.win_rates?.[`PA:${key}`];
        if (wr && wr.decided) parts.push(`target first ${Math.round(wr.win_rate)}% of ${wr.decided}`);
        return parts.join(' · ');
    }

    private renderSubs(): void {
        for (const [key, el] of this.subs) el.textContent = this.sub(key);
    }

    protected render(): void {
        if (!this.body) return;
        const c = this.choices;
        this.initialStatus();
        fill(this.body,
            toggleRow('Price action & gaps', c.priceAction, (on) => this.setOn(on), { strong: true, sub: this.status, learn: '/learn/price-action' }),
            PA_GROUPS.map((group) => [
                h('div', { class: 'gcx-muted', style: { fontSize: '11px', margin: '8px 0 2px 8px', textTransform: 'uppercase', letterSpacing: '.04em' } }, group),
                h('div', { class: 'gcx-list', style: { paddingLeft: '8px' } },
                    PA_PARTS.filter((p) => p.group === group).map((p) => {
                        const sub = h('span', null, this.sub(p.key));
                        this.subs.set(p.key, sub);
                        return toggleRow(p.label, c.paParts[p.key] === true, (on) => {
                            c.paParts[p.key] = on;
                            this.changed();
                        }, { swatch: p.color, sub, learn: learnForPriceAction(p.key) });
                    })),
            ]),
            note('Computed on this app’s server from the chart’s closed candles at its interval. Win rates: target (2R, or the setup’s own) before stop, backtested on the chart’s last 1500 bars before costs. Gaps need a market that gaps (gold and silver over the weekend and the daily break): Binance opens each candle at the last close, so crypto shows almost none. Opening range (first 30 minutes) and initial balance (first hour) use the UTC day and need intraday bars. Bull and bear traps are edge’s failed-breakout rule: a breakout that closes back inside within 1–3 bars on 1.2 times the average volume.'));
        this.head?.setSub(this.hub.timeframe);
    }

    protected async draw(bars: Bars, force: boolean, stale: () => boolean): Promise<void> {
        if (!this.choices.priceAction) {
            if (!(await this.clearLayer(stale))) return;
            this.status.textContent = 'Off';
            return;
        }
        const [lastTime, step] = lastTimeAndStep(bars);
        this.status.textContent = 'Loading…';
        try {
            const pa = await this.data.priceAction(force);
            if (stale()) return;
            this.layer.begin();
            const n = drawPriceAction(this.layer, pa, this.choices.paParts, lastTime, step);
            if (!(await this.layer.commit(stale))) return;
            this.status.textContent = `${n} item${n === 1 ? '' : 's'} on the chart${pa?.message ? ` · ${pa.message}` : ''}`;
            this.pa = pa;
            this.renderSubs();
        } catch (err: any) {
            if (stale()) return;
            this.layer.clear();
            this.status.textContent = `Not loaded: ${err?.message || err}`;
        }
    }
}

// ---------------------------------------------------------------- Market cycles

/**
 * Market cycles (/api/gochart/cycles/): Wyckoff structures and events (Phase C4) and Elliott wave
 * counts (C5), a switch for each with its count on the chart. Context only: no signals.
 */
export class CyclesDrawer extends StudyDrawer {
    id = 'cycles';
    title = 'Market cycles';
    icon = 'cycles';
    private subs = new Map<string, HTMLElement>();
    private payload: any = null;

    constructor(hub: ChartHub, data: MarketData, store: StudyStore, onActive: (on: boolean) => void = () => {}) {
        super(hub, data, store, 'cycles', onActive);
    }

    isOn(): boolean {
        return this.choices.cycles;
    }

    protected setOnValue(on: boolean): void {
        this.choices.cycles = on;
    }

    private sub(key: string): string {
        if (!this.payload) return '';
        const n = Number(this.payload.counts?.[key] ?? 0);
        const window = Math.min(300, this.payload.bars || 300);
        return n ? `${n} in the last ${window} bars` : `none in the last ${window} bars`;
    }

    private renderSubs(): void {
        for (const [key, el] of this.subs) el.textContent = this.sub(key);
    }

    protected render(): void {
        if (!this.body) return;
        const c = this.choices;
        this.initialStatus();
        fill(this.body,
            toggleRow('Wyckoff & Elliott', c.cycles, (on) => this.setOn(on), { strong: true, sub: this.status }),
            [...WY_GROUPS, ...EW_GROUPS].map((group) => [
                h('div', { class: 'gcx-muted', style: { fontSize: '11px', margin: '8px 0 2px 8px', textTransform: 'uppercase', letterSpacing: '.04em' } }, group),
                h('div', { class: 'gcx-list', style: { paddingLeft: '8px' } },
                    [...WY_PARTS, ...EW_PARTS].filter((p) => p.group === group).map((p) => {
                        const sub = h('span', null, this.sub(p.key));
                        this.subs.set(p.key, sub);
                        return toggleRow(p.label, c.cycleParts[p.key] === true, (on) => {
                            c.cycleParts[p.key] = on;
                            this.changed();
                        }, { swatch: p.color, sub, learn: learnForWyckoff(p.key) ?? learnForElliott(p.key) });
                    })),
            ]),
            note('Computed on this app’s server from the chart’s closed candles at its interval. Wyckoff readings are rule-of-thumb, so each range is marked “possible”; context only, with no signals. A range starts with a climax (a new 50-bar extreme on a wide bar and twice the average volume after a run of 5 ATR) and the automatic rally or reaction after it; it is named when it breaks, with the tests, springs and upthrusts seen inside it. Volume on gold and silver is OANDA’s tick count, a proxy for traded size. Elliott counts are rule-checked on the chart’s 5-bar swings (wave 2 never beyond the start, wave 3 never the shortest, wave 4 clear of wave 1 except in diagonals) and drawn through their swings when the last one is confirmed; ↑ / ↓ is the trend the count belongs to. Several counts can fit the same swings: each is one possible reading.'));
        this.head?.setSub(this.hub.timeframe);
    }

    protected async draw(bars: Bars, force: boolean, stale: () => boolean): Promise<void> {
        if (!this.choices.cycles) {
            if (!(await this.clearLayer(stale))) return;
            this.status.textContent = 'Off';
            return;
        }
        const [lastTime, step] = lastTimeAndStep(bars);
        this.status.textContent = 'Loading…';
        try {
            const payload = await this.data.cycles(force);
            if (stale()) return;
            this.layer.begin();
            const n = drawCycles(this.layer, payload, this.choices.cycleParts, lastTime, step);
            if (!(await this.layer.commit(stale))) return;
            this.status.textContent = `${n} item${n === 1 ? '' : 's'} on the chart${payload?.message ? ` · ${payload.message}` : ''}`;
            this.payload = payload;
            this.renderSubs();
        } catch (err: any) {
            if (stale()) return;
            this.layer.clear();
            this.status.textContent = `Not loaded: ${err?.message || err}`;
        }
    }
}

export class LevelsDrawer extends StudyDrawer {
    id = 'levels';
    title = 'Key levels';
    icon = 'levels';
    private subs: Record<string, HTMLElement> = Object.fromEntries(LEVEL_PARTS.map((p) => [p.key, h('span')]));

    constructor(hub: ChartHub, data: MarketData, store: StudyStore, onActive: (on: boolean) => void = () => {}) {
        super(hub, data, store, 'key-levels', onActive);
    }

    isOn(): boolean {
        return this.choices.levels;
    }

    protected setOnValue(on: boolean): void {
        this.choices.levels = on;
    }

    protected render(): void {
        if (!this.body) return;
        const c = this.choices;
        this.initialStatus();
        fill(this.body,
            toggleRow('Prior period highs / lows', c.levels, (on) => this.setOn(on), { strong: true, sub: this.status }),
            widthRow('Line thickness', c.levelWidth, (v) => {
                if (v === c.levelWidth) return;
                c.levelWidth = v;
                this.changed();
            }),
            h('div', { class: 'gcx-list', style: { paddingLeft: '8px' } },
                LEVEL_PARTS.map((p) => toggleRow(p.label, c.levelParts[p.key] !== false, (on) => {
                    c.levelParts[p.key] = on;
                    this.changed();
                }, { swatch: p.color, sub: this.subs[p.key] }))),
            note('From daily and intraday candles, the same on every interval. A dotted level has been traded through since its period ended.'));
        this.head?.setSub(this.hub.timeframe);
    }

    /** Each period's high and low (or why it has none) under its switch. */
    private renderSubs(data: any): void {
        const px = (v: unknown) => fmt.price(v, this.hub.decimals);
        for (const p of LEVEL_PARTS) {
            const box = this.subs[p.key];
            const period = data?.periods?.[p.key];
            const gap = (Array.isArray(data?.missing) ? data.missing : []).find((m: any) => m.period === p.key);
            if (period) {
                const mark = (side: 'high' | 'low') => `${px(period[side])}${period[`${side}_swept`] ? ' (swept)' : ''}`;
                fill(box, `H ${mark('high')} · L ${mark('low')} · ${period.label}`);
            } else {
                fill(box, gap ? String(gap.reason) : '');
            }
        }
    }

    protected async draw(_bars: Bars, force: boolean, stale: () => boolean): Promise<void> {
        const c = this.choices;
        if (!c.levels) {
            if (!(await this.clearLayer(stale))) return;
            this.renderSubs(null);
            this.status.textContent = 'Off';
            return;
        }
        this.status.textContent = 'Loading…';
        try {
            const lv = await this.data.levels(force);
            if (stale()) return;
            this.layer.begin();
            const n = drawLevels(this.layer, lv, c.levelParts, this.hub.decimals, c.levelWidth);
            if (!(await this.layer.commit(stale))) return;
            this.renderSubs(lv);
            const gaps = (Array.isArray(lv?.missing) ? lv.missing : []).filter((m: any) => c.levelParts[m.period] !== false).length;
            this.status.textContent = `${n} line${n === 1 ? '' : 's'} on the chart${gaps ? ` · ${gaps} period${gaps === 1 ? '' : 's'} without candles` : ''}`;
        } catch (err: any) {
            if (stale()) return;
            this.layer.clear();
            this.renderSubs(null);
            this.status.textContent = `Not loaded: ${err?.message || err}`;
        }
    }
}

// ---------------------------------------------------------------- Exchange sessions

export class SessionsDrawer extends StudyDrawer {
    id = 'sessions';
    title = 'Exchange sessions';
    icon = 'sessions';
    private subs: Record<string, HTMLElement> = Object.fromEntries(EXCHANGE_SESSIONS.map((s) => [s.key, h('span')]));

    constructor(hub: ChartHub, data: MarketData, store: StudyStore, onActive: (on: boolean) => void = () => {}) {
        super(hub, data, store, 'sessions', onActive);
    }

    isOn(): boolean {
        return this.choices.sessions;
    }

    protected setOnValue(on: boolean): void {
        this.choices.sessions = on;
    }

    protected tick(): void {
        this.renderSubs();
    }

    protected render(): void {
        if (!this.body) return;
        const c = this.choices;
        this.initialStatus();
        this.renderSubs();
        fill(this.body,
            toggleRow('Exchange sessions', c.sessions, (on) => this.setOn(on), { strong: true, sub: this.status }),
            rangeRow('Sessions shown', { min: MIN_SESSION_DAYS, max: MAX_SESSION_DAYS, step: 1, value: c.sessionDays, unit: ' days', toValue: clampDays }, (v) => {
                if (v === c.sessionDays) return;
                c.sessionDays = v;
                this.changed();
            }),
            h('div', { class: 'gcx-list', style: { paddingLeft: '8px' } },
                EXCHANGE_SESSIONS.map((s) => toggleRow(s.label, c.sessionParts[s.key] !== false, (on) => {
                    c.sessionParts[s.key] = on;
                    this.changed();
                }, { swatch: s.color, sub: this.subs[s.key] }))),
            note('Each exchange’s regular weekday hours in its own time zone, daylight saving included; exchange holidays are not skipped. Boxes show on intervals up to 1 hour.'));
        this.head?.setSub(this.hub.timeframe);
    }

    /** Each exchange's hours (local and IST) and whether it is open now, under its switch. */
    private renderSubs(): void {
        const now = Math.floor(Date.now() / 1000);
        const own = ownSession(this.hub.canonicalId);
        for (const s of EXCHANGE_SESSIONS) {
            const clock = sessionClock(s, now);
            const city = s.zone.split('/').pop()!.replace(/_/g, ' ');
            fill(this.subs[s.key],
                h('span', { class: `gcx-tag ${clock.open ? 'is-up' : ''}` }, clock.open ? 'Open' : 'Closed'),
                ` ${s.exchange} ${s.zone === 'Asia/Kolkata' ? clock.ist : `${s.open}–${s.close} ${city} · ${clock.ist}`}${clock.state ? ` · ${clock.state.replace(/^open · /, '')}` : ''}`,
                own === s.key ? ' · this chart’s own hours, not boxed' : '');
        }
    }

    protected async draw(bars: Bars, _force: boolean, stale: () => boolean): Promise<void> {
        this.renderSubs();
        const c = this.choices;
        if (!c.sessions) {
            if (!(await this.clearLayer(stale))) return;
            this.status.textContent = 'Off';
            return;
        }
        const own = ownSession(this.hub.canonicalId);
        const boxes = sessionBoxes(bars as any, c.sessionParts, c.sessionDays, own ? [own] : []);
        this.layer.begin();
        const n = drawSessions(this.layer, boxes);
        if (!(await this.layer.commit(stale))) return;
        const stepSec = bars.length > 1 ? (bars[bars.length - 1].time - bars[bars.length - 2].time) / 1000 : 0;
        this.status.textContent = stepSec > MAX_SESSION_STEP
            ? `Shown on intervals up to 1 hour (this chart: ${this.hub.timeframe})`
            : `${n} session${n === 1 ? '' : 's'} on the chart`;
    }
}
