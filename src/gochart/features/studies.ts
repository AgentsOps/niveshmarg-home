/**
 * Studies: our own studies GoCharting does not have, drawn with GoCharting shapes (ported from
 * niveshmarg-edge's features/studies.ts; the engines behind the APIs are src/lib/quant).
 * - Smart Money Concepts (/api/gochart/smc/): order blocks, fair value gaps, BOS / CHoCH,
 *   liquidity sweeps, the dealing range's equilibrium and the current setup's levels.
 * - Chart patterns (/api/gochart/patterns/): outlines and breakout lines, each pattern's name
 *   written along its breakout line at the line's angle (drawPatterns), with each family's
 *   win rate, backtested on the chart's history (levels only for a signal picked in Live signals).
 * - Entry arrows: a buy / sell arrow at each pattern and SMC signal's entry (the signals the
 *   Live signals panel lists), whether or not those studies are on.
 * - Key levels (/api/gochart/levels/): the prior month, week, day and session highs and lows,
 *   the same on every interval, each a ray from the bar that printed it (drawLevels). Levels
 *   at one price share a line ("PDH · PSH"); one price has traded through since is dotted.
 * - Exchange sessions (features/sessions.ts): Sydney, Tokyo, India, London and New York trading
 *   hours as boxes over each session's range, in each exchange's own time zone (drawSessions),
 *   as TradingView's Trading Sessions study; read off the chart's bars, intraday intervals only.
 * Pattern lines are faded (Line opacity, 10–100 %, 20 % until changed) so the candles stay
 * readable; the names along them keep their full colour.
 * All but exchange sessions are on until switched off (as the chart workspace's saved layouts usually have them);
 * choices are kept per browser (localStorage) and redrawn when the symbol or interval changes and
 * after each bar the live feed closes ('studiesStale', features/data.ts).
 * A redraw only adds and removes the shapes that changed (OverlayLayer.begin / commit), a slice
 * at a time, so the chart stays responsive with both studies on.
 */
import type { ChartHub } from '../hub';
import { OverlayLayer, type Dash } from '../overlay';
import { fill, fmt, h, num } from '../ui/dom';
import type { Panel, PanelHead } from '../ui/shell';
import type { MarketData } from './data';
import {
    DEFAULT_SESSION_DAYS, EXCHANGE_SESSIONS, MAX_SESSION_DAYS, MAX_SESSION_STEP, MIN_SESSION_DAYS,
    ownSession, sessionBoxes, sessionClock, type SessionBox,
} from './sessions';
import { isLong, mergeSignals, signalName } from './signals';
import { LEVEL_PARTS, SMC_PARTS } from './studyParts';

const STORE_KEY = 'gcx.studies';
const REFRESH_MS = 60_000;

export { SMC_PARTS };

export const PATTERN_KINDS = [
    { key: 'head_shoulders', label: 'Head & shoulders' },
    { key: 'double', label: 'Double top / bottom' },
    { key: 'triple', label: 'Triple top / bottom' },
    { key: 'rectangle', label: 'Rectangle' },
    { key: 'triangle', label: 'Triangles' },
    { key: 'wedge', label: 'Wedges' },
    { key: 'channel', label: 'Channels' },
    { key: 'flag', label: 'Flags & pennants' },
    { key: 'cup_handle', label: 'Cup & handle' },
] as const;

export { LEVEL_PARTS };

export interface StudyChoices {
    smc: boolean;
    smcParts: Record<string, boolean>;
    patterns: boolean;
    kinds: Record<string, boolean>;
    /** Opacity of the pattern lines, 0.1–1 (their names stay opaque) */
    patternOpacity: number;
    arrows: boolean;
    levels: boolean;
    levelParts: Record<string, boolean>;
    /** Line width of the key levels, 1–5 px (3 until changed) */
    levelWidth: number;
    sessions: boolean;
    sessionParts: Record<string, boolean>;
    /** Sessions of each exchange drawn, newest first (10 until changed) */
    sessionDays: number;
}

export const MIN_LEVEL_WIDTH = 1;
export const MAX_LEVEL_WIDTH = 5;
export const DEFAULT_LEVEL_WIDTH = 3;

function clampWidth(v: unknown): number {
    const n = num(v);
    return n === null ? DEFAULT_LEVEL_WIDTH : Math.min(MAX_LEVEL_WIDTH, Math.max(MIN_LEVEL_WIDTH, Math.round(n)));
}

export const MIN_PATTERN_OPACITY = 0.1;
export const DEFAULT_PATTERN_OPACITY = 0.2;

function clampDays(v: unknown): number {
    const n = num(v);
    return n === null ? DEFAULT_SESSION_DAYS : Math.min(MAX_SESSION_DAYS, Math.max(MIN_SESSION_DAYS, Math.round(n)));
}

function clampOpacity(v: unknown): number {
    const n = num(v);
    return n === null ? 1 : Math.min(1, Math.max(MIN_PATTERN_OPACITY, n));
}

/** `#rrggbb` at `alpha` as rgba(); the colour itself at full opacity. */
export function fade(hex: string, alpha: number): string {
    const m = /^#([0-9a-f]{6})$/i.exec(hex);
    if (!m || alpha >= 1) return hex;
    const v = parseInt(m[1], 16);
    return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${Math.round(alpha * 100) / 100})`;
}

export function defaultChoices(): StudyChoices {
    return {
        smc: true,
        smcParts: Object.fromEntries(SMC_PARTS.map((p) => [p.key, p.key !== 'range'])),
        patterns: true,
        kinds: Object.fromEntries(PATTERN_KINDS.map((k) => [k.key, true])),
        patternOpacity: DEFAULT_PATTERN_OPACITY,
        arrows: true,
        levels: true,
        levelParts: Object.fromEntries(LEVEL_PARTS.map((p) => [p.key, true])),
        levelWidth: DEFAULT_LEVEL_WIDTH,
        sessions: false, // off until switched on (owner, 2026-12-10)
        sessionParts: Object.fromEntries(EXCHANGE_SESSIONS.map((s) => [s.key, s.on])),
        sessionDays: DEFAULT_SESSION_DAYS,
    };
}

function loadChoices(): StudyChoices {
    const base = defaultChoices();
    try {
        const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
        if (saved && typeof saved === 'object') {
            return {
                smc: typeof saved.smc === 'boolean' ? saved.smc : base.smc,
                smcParts: { ...base.smcParts, ...(saved.smcParts || {}) },
                patterns: typeof saved.patterns === 'boolean' ? saved.patterns : base.patterns,
                kinds: { ...base.kinds, ...(saved.kinds || {}) },
                patternOpacity: num(saved.patternOpacity) === null ? base.patternOpacity : clampOpacity(saved.patternOpacity),
                arrows: typeof saved.arrows === 'boolean' ? saved.arrows : base.arrows,
                levels: typeof saved.levels === 'boolean' ? saved.levels : base.levels,
                levelParts: { ...base.levelParts, ...(saved.levelParts || {}) },
                levelWidth: num(saved.levelWidth) === null ? base.levelWidth : clampWidth(saved.levelWidth),
                sessions: typeof saved.sessions === 'boolean' ? saved.sessions : base.sessions,
                sessionParts: { ...base.sessionParts, ...(saved.sessionParts || {}) },
                sessionDays: num(saved.sessionDays) === null ? base.sessionDays : clampDays(saved.sessionDays),
            };
        }
    } catch {
        /* unreadable: defaults */
    }
    return base;
}

const DASH: Record<string, Dash> = { dashed: 'Dashed', dotted: 'Dotted', solid: 'Solid' };
const PATTERN_UP = '#089981';
const PATTERN_DOWN = '#F23645';
const PATTERN_LINE = '#2962FF';

/** Draw an SMC payload onto `layer` with the parts chosen. Returns how many items were drawn. */
export function drawSmc(layer: OverlayLayer, data: any, parts: Record<string, boolean>, lastTime: number | null, stepSec: number): number {
    let drawn = 0;
    const end = (t: unknown) => num(t) ?? (lastTime !== null ? lastTime + stepSec * 8 : null);
    for (const box of Array.isArray(data?.boxes) ? data.boxes : []) {
        const part = box.type === 'FVG' ? 'fvg' : 'ob';
        if (!parts[part]) continue;
        const to = end(box.end_time);
        if (to === null) continue;
        if (layer.box({ time: box.start_time, price: box.top }, { time: to, price: box.bottom }, box.bg_color, box.border_color, box.label || '')) drawn += 1;
    }
    for (const ray of Array.isArray(data?.rays) ? data.rays : []) {
        const part = ray.type === 'LIQUIDITY' ? 'liquidity' : 'structure';
        if (!parts[part]) continue;
        if (layer.level(ray.price, ray.start_time, num(ray.end_time), { color: ray.color, dash: DASH[ray.style] || 'Solid', text: ray.label || '' })) drawn += 1;
    }
    if (parts.range && data?.dealing_range && lastTime !== null) {
        const r = data.dealing_range;
        const to = lastTime + stepSec * 8;
        if (layer.level(r.equilibrium, r.start_time, to, { color: '#a855f7', dash: 'Dotted', text: `EQ · ${String(r.zone || '').toLowerCase()}` })) drawn += 1;
        layer.level(r.high, r.start_time, to, { color: 'rgba(168,85,247,.55)', dash: 'Dotted', text: 'Range high' });
        layer.level(r.low, r.start_time, to, { color: 'rgba(168,85,247,.55)', dash: 'Dotted', text: 'Range low' });
    }
    if (parts.setup) {
        const from = num(data?.signal?.signal_time) ?? num(data?.signal?.time);
        for (const line of Array.isArray(data?.lines) ? data.lines : []) {
            const start = from ?? lastTime;
            if (start === null) continue;
            if (layer.level(line.price, start, null, { color: line.color, dash: DASH[line.style] || 'Dashed', text: line.label || '' })) drawn += 1;
        }
        for (const m of Array.isArray(data?.markers) ? data.markers : []) {
            const long = String(m.shape || '').includes('Up') || m.position === 'belowBar';
            const price = num(m.price) ?? num(data?.signal?.entry_price);
            if (price !== null) layer.arrow(m.time, price, long ? 'buy' : 'sell', m.text || '');
        }
    }
    return drawn;
}

/**
 * Draw chart patterns of the chosen families: outline, second line, and the breakout line with
 * the pattern's name written along it, at the line's own angle (GoCharting's inline line text:
 * above a bull breakout's line, below a bear's). A pattern without a breakout line carries its
 * name along its last outline leg. Patterns read off the same line (same side, starting on it: a
 * flag and a channel on one trendline, a breakout and its retest) share one label on the longest
 * of their lines, the best two names and "+N" for the rest, so names never print over each
 * other. Returns how many
 * patterns were drawn. No level / stop / target lines per pattern: they cluttered the chart, and
 * a signal's entry, stop and targets are drawn when it is picked in Live signals.
 * `opacity` (0.1–1) fades every line; the names written along them stay at full colour.
 */
export function drawPatterns(layer: OverlayLayer, data: any, kinds: Record<string, boolean>, opacity = 1): number {
    const alpha = clampOpacity(opacity);
    const outline = fade(PATTERN_LINE, alpha);
    type Named = { bull: boolean; from: any; to: any; stroked: boolean; name: string; quality: number | null };
    const groups: Named[][] = [];
    // `at` lies on the line through the group's first line (the detector extends one trendline
    // from different pivots, so collinear is exact up to rounding)
    const onLine = (g: Named, at: any): boolean => {
        const [t1, p1, t2, p2] = [num(g.from?.time), num(g.from?.price), num(g.to?.time), num(g.to?.price)];
        const [t, pr] = [num(at?.time), num(at?.price)];
        if (t1 === null || p1 === null || t2 === null || p2 === null || t === null || pr === null) return false;
        const tol = Math.abs(pr) * 1e-5;
        if (t === t1) return Math.abs(pr - p1) <= tol;
        if (t2 === t1) return false;
        return Math.abs(p1 + ((p2 - p1) * (t - t1)) / (t2 - t1) - pr) <= tol;
    };
    let drawn = 0;
    for (const p of Array.isArray(data?.patterns) ? data.patterns : []) {
        if (kinds[p.pattern] === false) continue;
        const bull = p.side === 'bull';
        const pts = Array.isArray(p.points) ? p.points : [];
        layer.polyline(pts, { color: outline, width: 2 });
        for (const seg of Array.isArray(p.lines) ? p.lines : []) {
            if (Array.isArray(seg) && seg.length >= 2) layer.line(seg[0], seg[seg.length - 1], { color: outline, width: 1, dash: 'Dashed' });
        }
        drawn += 1;
        const breakout = Array.isArray(p.breakout_line) && p.breakout_line.length >= 2 ? p.breakout_line : null;
        const seg = breakout ? [breakout[0], breakout[breakout.length - 1]] : pts.length >= 2 ? [pts[pts.length - 2], pts[pts.length - 1]] : null;
        if (!seg || num(seg[0]?.time) === null || num(seg[0]?.price) === null) continue;
        const item: Named = { bull, from: seg[0], to: seg[1], stroked: !!breakout, name: String(p.name || ''), quality: num(p.quality) };
        const group = groups.find((g) => g[0].bull === bull && (onLine(g[0], item.from) || onLine(item, g[0].from)));
        if (group) group.push(item);
        else groups.push([item]);
    }
    for (const group of groups) {
        const best = new Map<string, Named>(); // one entry per name: a breakout and its retest
        for (const g of group) {
            const seen = best.get(g.name);
            if (!seen || (g.quality ?? -1) > (seen.quality ?? -1)) best.set(g.name, g);
        }
        const names = Array.from(best.values())
            .sort((a, b) => (b.quality ?? -1) - (a.quality ?? -1))
            .map((g) => `${g.name}${g.quality !== null ? ` · ${Math.round(g.quality)}` : ''}`);
        const bull = group[0].bull;
        const color = bull ? PATTERN_UP : PATTERN_DOWN;
        const stroke = fade(color, alpha);
        const longest = group.reduce((a, b) => (num(b.to?.time) ?? 0) > (num(a.to?.time) ?? 0) ? b : a);
        const text = names.slice(0, 2).join('  /  ') + (names.length > 2 ? `  +${names.length - 2}` : '');
        const label = { text, textAt: 'Middle', textSide: bull ? 'Top' : 'Bottom' } as const;
        for (const g of group) {
            if (g === longest || !g.stroked) continue;
            layer.line(g.from, g.to, { color: stroke, width: 1, dash: 'Dashed' });
        }
        layer.line(longest.from, longest.to, longest.stroked
            ? { color: stroke, textColor: color, width: 1, dash: 'Dashed', ...label }
            : { color: 'rgba(0,0,0,0)', textColor: color, ...label }); // the name alone along the last leg
    }
    return drawn;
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

/**
 * Prior-period highs and lows of the periods chosen, each a ray from the bar that printed it.
 * Levels at the same price (at the chart's decimals) share one line labelled with all their
 * names, in the colour of the longest period. A level price has traded through since its period
 * ended is dotted and faded; a month level is solid, the rest dashed. `width` (1–5 px) is every
 * line's thickness. Returns how many lines.
 */
export function drawLevels(layer: OverlayLayer, data: any, parts: Record<string, boolean>, decimals = 2, width = DEFAULT_LEVEL_WIDTH): number {
    const lineWidth = clampWidth(width);
    const colors: Record<string, string> = Object.fromEntries(LEVEL_PARTS.map((p) => [p.key, p.color]));
    const order = LEVEL_PARTS.map((p) => p.key as string);
    type Row = { period: string; label: string; price: number; time: number; swept: boolean };
    const groups = new Map<string, Row[]>();
    for (const r of Array.isArray(data?.levels) ? data.levels : []) {
        const price = num(r?.price);
        const time = num(r?.time);
        if (price === null || time === null || parts[r.period] === false || !colors[r.period]) continue;
        const key = price.toFixed(Math.max(0, decimals));
        const row: Row = { period: r.period, label: String(r.label || ''), price, time, swept: !!r.swept };
        groups.set(key, [...(groups.get(key) || []), row]);
    }
    let drawn = 0;
    for (const group of groups.values()) {
        group.sort((a, b) => order.indexOf(a.period) - order.indexOf(b.period));
        const lead = group[0];
        const swept = group.every((g) => g.swept);
        const color = colors[lead.period];
        const from = Math.min(...group.map((g) => g.time));
        const text = group.map((g) => g.label).join(' · ');
        if (layer.level(lead.price, from, null, {
            color: swept ? fade(color, 0.5) : color,
            textColor: color,
            width: lineWidth,
            dash: swept ? 'Dotted' : lead.period === 'month' ? 'Solid' : 'Dashed',
            text,
        })) drawn += 1;
    }
    return drawn;
}

/**
 * Exchange session boxes: from each session's open to its close, over the highest high and the
 * lowest low traded in it, faintly filled in the exchange's colour with its name. Returns how many.
 */
export function drawSessions(layer: OverlayLayer, boxes: SessionBox[]): number {
    let drawn = 0;
    for (const b of Array.isArray(boxes) ? boxes : []) {
        if (layer.box({ time: b.open, price: b.high }, { time: b.close, price: b.low }, fade(b.color, 0.08), fade(b.color, 0.6), b.label)) drawn += 1;
    }
    return drawn;
}

function toggleRow(label: string, on: boolean, onChange: (on: boolean) => void, opts: { swatch?: string; sub?: Node | string | null; strong?: boolean } = {}): HTMLButtonElement {
    const knob = h('span', { class: on ? 'gcx-toggle is-on' : 'gcx-toggle' });
    const btn = h('button', { class: 'gcx-item', type: 'button', role: 'switch', 'aria-checked': String(on) },
        opts.swatch ? h('span', { class: 'gcx-swatch', style: { background: opts.swatch } }) : null,
        h('span', { class: 'gcx-grow' }, h('span', { style: opts.strong ? { fontWeight: '500' } : null }, label), opts.sub ? h('div', { class: 'gcx-item-sub' }, opts.sub) : null),
        knob);
    btn.addEventListener('click', () => {
        const next = btn.getAttribute('aria-checked') !== 'true';
        btn.setAttribute('aria-checked', String(next));
        knob.className = next ? 'gcx-toggle is-on' : 'gcx-toggle';
        onChange(next);
    });
    return btn;
}

/**
 * A labelled slider over `min`–`max` (the input's own units, shown with `unit`); `onChange`
 * gets `toValue(input)`, at most every 150 ms while dragging.
 */
function rangeRow(label: string, opts: { min: number; max: number; step: number; value: number; unit: string; toValue: (v: number) => number }, onChange: (v: number) => void): HTMLElement {
    const out = h('span', { class: 'gcx-range-value' }, `${opts.value}${opts.unit}`);
    const input = h('input', {
        class: 'gcx-range', type: 'range', min: String(opts.min), max: String(opts.max), step: String(opts.step),
        value: String(opts.value), 'aria-label': label,
    }) as HTMLInputElement;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const emit = () => {
        if (timer) clearTimeout(timer);
        timer = null;
        onChange(opts.toValue(Number(input.value)));
    };
    input.addEventListener('input', () => {
        out.textContent = `${input.value}${opts.unit}`;
        if (timer) clearTimeout(timer);
        timer = setTimeout(emit, 150);
    });
    input.addEventListener('change', emit);
    return h('label', { class: 'gcx-range-row' }, h('span', { class: 'gcx-grow' }, label), input, out);
}

/** A labelled 10–100 % slider; `onChange` gets 0.1–1. */
function opacityRow(label: string, value: number, onChange: (v: number) => void): HTMLElement {
    return rangeRow(label, { min: MIN_PATTERN_OPACITY * 100, max: 100, step: 5, value: Math.round(value * 100), unit: '%', toValue: (v) => clampOpacity(v / 100) }, onChange);
}

/** A labelled 1–5 px slider for line thickness. */
function widthRow(label: string, value: number, onChange: (v: number) => void): HTMLElement {
    return rangeRow(label, { min: MIN_LEVEL_WIDTH, max: MAX_LEVEL_WIDTH, step: 1, value: clampWidth(value), unit: ' px', toValue: clampWidth }, onChange);
}

const TONE_TAG: Record<string, string> = { green: 'is-up', red: 'is-down', orange: 'is-accent', neutral: '' };

export class StudiesPanel implements Panel {
    id = 'studies';
    title = 'Studies';
    icon = 'studies';
    private hub: ChartHub;
    private data: MarketData;
    private choices: StudyChoices;
    private smcLayer: OverlayLayer;
    private patternLayer: OverlayLayer;
    private arrowLayer: OverlayLayer;
    private levelLayer: OverlayLayer;
    private sessionLayer: OverlayLayer;
    private body: HTMLElement | null = null;
    private head: PanelHead | null = null;
    private smcStatus = h('div', { class: 'gcx-item-sub' });
    private patternStatus = h('div', { class: 'gcx-item-sub' });
    private arrowStatus = h('div', { class: 'gcx-item-sub' });
    private levelStatus = h('div', { class: 'gcx-item-sub' });
    private levelSubs: Record<string, HTMLElement> = Object.fromEntries(LEVEL_PARTS.map((p) => [p.key, h('span')]));
    private sessionStatus = h('div', { class: 'gcx-item-sub' });
    private sessionSubs: Record<string, HTMLElement> = Object.fromEntries(EXCHANGE_SESSIONS.map((s) => [s.key, h('span')]));
    private trackBox = h('div');
    private winRates: Record<string, any> = {};
    private kindsBox = h('div', { class: 'gcx-list' });
    private onActive: (on: boolean) => void;
    private timer: ReturnType<typeof setInterval> | null = null;
    private seq = 0;

    constructor(hub: ChartHub, data: MarketData, onActive: (on: boolean) => void = () => {}) {
        this.hub = hub;
        this.data = data;
        this.choices = loadChoices();
        this.smcLayer = new OverlayLayer(hub, 'smc');
        this.patternLayer = new OverlayLayer(hub, 'patterns');
        this.arrowLayer = new OverlayLayer(hub, 'signal-arrows');
        this.levelLayer = new OverlayLayer(hub, 'key-levels');
        this.sessionLayer = new OverlayLayer(hub, 'sessions');
        this.onActive = onActive;
        hub.on('symbol', () => this.redraw());
        hub.on('candles', () => {
            if (this.active()) this.redraw(true);
        });
        // Studies stay on the chart with the panel closed: drawn from the saved choices once the
        // chart has its candles ('ready')
        hub.on('ready', () => {
            if (this.active()) this.redraw();
        });
        // A bar closed: the shared cache was dropped, so this reloads (one fetch with Live signals)
        hub.on('studiesStale', () => {
            if (this.active()) this.redraw();
        });
        this.timer = setInterval(() => {
            if (document.visibilityState === 'hidden') return;
            if (this.active()) this.redraw(true);
            else this.renderSessionSubs();
        }, REFRESH_MS);
    }

    private active(): boolean {
        return this.choices.smc || this.choices.patterns || this.choices.arrows || this.choices.levels || this.choices.sessions;
    }

    /** Turn a study on or off from outside (Ask Nimo's add_indicator smc). */
    setStudy(which: 'smc' | 'patterns' | 'arrows' | 'levels' | 'sessions', on: boolean): Promise<void> {
        this.choices[which] = on;
        this.save();
        if (this.body) this.render();
        return this.redraw();
    }

    isOn(which: 'smc' | 'patterns' | 'levels' | 'sessions'): boolean {
        return this.choices[which];
    }

    private save(): void {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify(this.choices));
        } catch {
            /* private mode */
        }
        this.onActive(this.active());
    }

    mount(body: HTMLElement, head: PanelHead): void {
        this.body = body;
        this.head = head;
        this.render();
    }

    private render(): void {
        if (!this.body) return;
        const c = this.choices;
        const smcParts = h('div', { class: 'gcx-list', style: { paddingLeft: '8px' } },
            SMC_PARTS.map((p) => toggleRow(p.label, c.smcParts[p.key] !== false, (on) => {
                c.smcParts[p.key] = on;
                this.save();
                this.redraw();
            }, { swatch: p.color })));
        const levelParts = h('div', { class: 'gcx-list', style: { paddingLeft: '8px' } },
            LEVEL_PARTS.map((p) => toggleRow(p.label, c.levelParts[p.key] !== false, (on) => {
                c.levelParts[p.key] = on;
                this.save();
                this.redraw();
            }, { swatch: p.color, sub: this.levelSubs[p.key] })));
        const sessionParts = h('div', { class: 'gcx-list', style: { paddingLeft: '8px' } },
            EXCHANGE_SESSIONS.map((s) => toggleRow(s.label, c.sessionParts[s.key] !== false, (on) => {
                c.sessionParts[s.key] = on;
                this.save();
                this.redraw();
            }, { swatch: s.color, sub: this.sessionSubs[s.key] })));
        this.renderKinds();
        this.renderSessionSubs();
        // Until the first redraw: "Off" for a study that is off, a wait note for one that is on.
        if (!this.smcStatus.textContent) this.smcStatus.textContent = c.smc ? 'Waiting for the chart…' : 'Off';
        if (!this.patternStatus.textContent) this.patternStatus.textContent = c.patterns ? 'Waiting for the chart…' : 'Off';
        if (!this.arrowStatus.textContent) this.arrowStatus.textContent = c.arrows ? 'Waiting for the chart…' : 'Off';
        if (!this.levelStatus.textContent) this.levelStatus.textContent = c.levels ? 'Waiting for the chart…' : 'Off';
        if (!this.sessionStatus.textContent) this.sessionStatus.textContent = c.sessions ? 'Waiting for the chart…' : 'Off';
        fill(this.body,
            h('div', { class: 'gcx-label' }, 'Key levels'),
            toggleRow('Prior period highs / lows', c.levels, (on) => this.setStudy('levels', on), { strong: true, sub: this.levelStatus }),
            widthRow('Line thickness', c.levelWidth, (v) => {
                if (v === c.levelWidth) return;
                c.levelWidth = v;
                this.save();
                this.redraw();
            }),
            levelParts,
            h('div', { class: 'gcx-label' }, 'Exchange sessions'),
            toggleRow('Exchange sessions', c.sessions, (on) => this.setStudy('sessions', on), { strong: true, sub: this.sessionStatus }),
            rangeRow('Sessions shown', { min: MIN_SESSION_DAYS, max: MAX_SESSION_DAYS, step: 1, value: c.sessionDays, unit: ' days', toValue: clampDays }, (v) => {
                if (v === c.sessionDays) return;
                c.sessionDays = v;
                this.save();
                this.redraw();
            }),
            sessionParts,
            h('div', { class: 'gcx-label' }, 'Smart Money Concepts'),
            toggleRow('Smart Money Concepts', c.smc, (on) => this.setStudy('smc', on), { strong: true, sub: this.smcStatus }),
            smcParts,
            this.trackBox,
            h('div', { class: 'gcx-label' }, 'Chart patterns'),
            toggleRow('Chart patterns', c.patterns, (on) => this.setStudy('patterns', on), { strong: true, sub: this.patternStatus }),
            opacityRow('Line opacity', c.patternOpacity, (v) => {
                if (v === c.patternOpacity) return;
                c.patternOpacity = v;
                this.save();
                this.redraw();
            }),
            this.kindsBox,
            h('div', { class: 'gcx-label' }, 'Signals'),
            toggleRow('Entry arrows', c.arrows, (on) => this.setStudy('arrows', on), { strong: true, sub: this.arrowStatus }),
            h('div', { class: 'gcx-divider' }),
            h('div', { class: 'gcx-muted', style: { fontSize: '12px' } },
                'Computed on this app’s server from the chart’s candles at its interval (key levels from daily and intraday candles, the same on every interval; a dotted level has been traded through since). Exchange sessions are each exchange’s regular weekday hours in its own time zone, daylight saving included; exchange holidays are not skipped. GoCharting’s own indicators stay in its Indicators menu.'),
        );
        this.head?.setSub(this.hub.timeframe);
    }

    private renderKinds(): void {
        const c = this.choices;
        fill(this.kindsBox, PATTERN_KINDS.map((k) => {
            const wr = this.winRates[k.key];
            const sub = wr && wr.decided ? h('span', null, h('span', { class: `gcx-tag ${TONE_TAG[wr.tone] || ''}` }, `${fmt.pct(wr.win_rate, 0)} win`), ` ${wr.wins}/${wr.decided} in backtest`) : null;
            return toggleRow(k.label, c.kinds[k.key] !== false, (on) => {
                c.kinds[k.key] = on;
                this.save();
                this.redraw();
            }, { sub });
        }));
        this.kindsBox.style.paddingLeft = '8px';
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

    /** Each exchange's hours (local and IST) and whether it is open now, under its toggle. */
    private renderSessionSubs(): void {
        const now = Math.floor(Date.now() / 1000);
        const own = ownSession(this.hub.canonicalId);
        for (const s of EXCHANGE_SESSIONS) {
            const clock = sessionClock(s, now);
            const city = s.zone.split('/').pop()!.replace(/_/g, ' ');
            fill(this.sessionSubs[s.key],
                h('span', { class: `gcx-tag ${clock.open ? 'is-up' : ''}` }, clock.open ? 'Open' : 'Closed'),
                ` ${s.exchange} ${s.zone === 'Asia/Kolkata' ? clock.ist : `${s.open}–${s.close} ${city} · ${clock.ist}`}${clock.state ? ` · ${clock.state.replace(/^open · /, '')}` : ''}`,
                own === s.key ? ' · this chart’s own hours, not boxed' : '');
        }
    }

    /** Each period's high and low (or why it has none) under its toggle. */
    private renderLevelSubs(data: any): void {
        const px = (v: unknown) => fmt.price(v, this.hub.decimals);
        for (const p of LEVEL_PARTS) {
            const box = this.levelSubs[p.key];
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

    /** Fetch and draw what is switched on; clears what is off. */
    async redraw(force = false): Promise<void> {
        const seq = ++this.seq;
        const bars = this.active() ? await this.hub.whenBars() : this.hub.bars();
        if (seq !== this.seq) return;
        const lastTime = bars.length ? Math.floor(bars[bars.length - 1].time / 1000) : null;
        const step = Math.max(60, (bars.length > 1 ? (bars[bars.length - 1].time - bars[bars.length - 2].time) / 1000 : 0) || 900);
        this.head?.setSub(this.hub.timeframe);

        if (this.choices.levels) {
            this.levelStatus.textContent = 'Loading…';
            try {
                const lv = await this.data.levels(force);
                if (seq !== this.seq) return;
                this.levelLayer.begin();
                const n = drawLevels(this.levelLayer, lv, this.choices.levelParts, this.hub.decimals, this.choices.levelWidth);
                if (!(await this.levelLayer.commit(() => seq !== this.seq))) return;
                this.renderLevelSubs(lv);
                const gaps = (Array.isArray(lv?.missing) ? lv.missing : []).filter((m: any) => this.choices.levelParts[m.period] !== false).length;
                this.levelStatus.textContent = `${n} line${n === 1 ? '' : 's'} on the chart${gaps ? ` · ${gaps} period${gaps === 1 ? '' : 's'} without candles` : ''}`;
            } catch (err: any) {
                if (seq !== this.seq) return;
                this.levelLayer.clear();
                this.renderLevelSubs(null);
                this.levelStatus.textContent = `Not loaded: ${err?.message || err}`;
            }
        } else {
            this.levelLayer.begin();
            if (!(await this.levelLayer.commit(() => seq !== this.seq))) return;
            this.renderLevelSubs(null);
            this.levelStatus.textContent = 'Off';
        }

        this.renderSessionSubs();
        if (this.choices.sessions) {
            const own = ownSession(this.hub.canonicalId);
            const boxes = sessionBoxes(bars, this.choices.sessionParts, this.choices.sessionDays, own ? [own] : []);
            this.sessionLayer.begin();
            const n = drawSessions(this.sessionLayer, boxes);
            if (!(await this.sessionLayer.commit(() => seq !== this.seq))) return;
            const stepSec = bars.length > 1 ? (bars[bars.length - 1].time - bars[bars.length - 2].time) / 1000 : 0;
            this.sessionStatus.textContent = stepSec > MAX_SESSION_STEP
                ? `Shown on intervals up to 1 hour (this chart: ${this.hub.timeframe})`
                : `${n} session${n === 1 ? '' : 's'} on the chart`;
        } else {
            this.sessionLayer.begin();
            if (!(await this.sessionLayer.commit(() => seq !== this.seq))) return;
            this.sessionStatus.textContent = 'Off';
        }

        if (this.choices.smc) {
            this.smcStatus.textContent = 'Loading…';
            try {
                const smc = await this.data.smc(force);
                if (seq !== this.seq) return;
                this.smcLayer.begin();
                const n = drawSmc(this.smcLayer, smc, this.choices.smcParts, lastTime, step);
                if (!(await this.smcLayer.commit(() => seq !== this.seq))) return;
                this.smcStatus.textContent = `${n} item${n === 1 ? '' : 's'} on the chart${smc?.message ? ` · ${smc.message}` : ''}`;
                this.renderTrack(smc?.track_record);
            } catch (err: any) {
                if (seq !== this.seq) return;
                this.smcLayer.clear();
                this.smcStatus.textContent = `Not loaded: ${err?.message || err}`;
            }
        } else {
            this.smcLayer.begin(); // nothing asked for: removes what is drawn, a slice at a time
            if (!(await this.smcLayer.commit(() => seq !== this.seq))) return;
            this.smcStatus.textContent = 'Off';
            this.renderTrack(null);
        }

        if (this.choices.patterns) {
            this.patternStatus.textContent = 'Loading…';
            try {
                const pat = await this.data.patterns(force);
                if (seq !== this.seq) return;
                this.patternLayer.begin();
                const n = drawPatterns(this.patternLayer, pat, this.choices.kinds, this.choices.patternOpacity);
                if (!(await this.patternLayer.commit(() => seq !== this.seq))) return;
                this.winRates = pat?.win_rates || {};
                this.renderKinds();
                const detected = num(pat?.detected) ?? (pat?.patterns || []).length;
                this.patternStatus.textContent = `${n} of ${detected} detected on the last ${pat?.bars ?? '—'} bars`;
            } catch (err: any) {
                if (seq !== this.seq) return;
                this.patternLayer.clear();
                this.patternStatus.textContent = `Not loaded: ${err?.message || err}`;
            }
        } else {
            this.patternLayer.begin();
            if (!(await this.patternLayer.commit(() => seq !== this.seq))) return;
            this.patternStatus.textContent = 'Off';
        }

        if (this.choices.arrows) {
            this.arrowStatus.textContent = 'Loading…';
            // The same pattern and SMC signals the Live signals panel lists (shared cache)
            const [pat, smc] = await Promise.allSettled([this.data.patterns(force), this.data.smc(force)]);
            if (seq !== this.seq) return;
            const signals = mergeSignals(pat.status === 'fulfilled' ? pat.value : null, smc.status === 'fulfilled' ? smc.value : null);
            this.arrowLayer.begin();
            const n = drawSignalArrows(this.arrowLayer, signals, this.hub.decimals);
            if (!(await this.arrowLayer.commit(() => seq !== this.seq))) return;
            const failed = [pat, smc].filter((r) => r.status === 'rejected').length;
            this.arrowStatus.textContent = `${n} signal${n === 1 ? '' : 's'} on the chart${failed ? ' · some signals not loaded' : ''}`;
        } else {
            this.arrowLayer.begin();
            if (!(await this.arrowLayer.commit(() => seq !== this.seq))) return;
            this.arrowStatus.textContent = 'Off';
        }
        this.onActive(this.active());
    }

    destroy(): void {
        if (this.timer) clearInterval(this.timer);
        this.smcLayer.clear();
        this.patternLayer.clear();
        this.arrowLayer.clear();
        this.levelLayer.clear();
        this.sessionLayer.clear();
    }
}
