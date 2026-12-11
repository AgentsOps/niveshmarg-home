/**
 * The studies' shared parts (ported from niveshmarg-edge's features/studies.ts; the engines behind
 * the APIs are src/lib/quant): the saved choices, how each study is drawn with GoCharting shapes,
 * and the rows the drawers are built from. The drawers themselves are features/studyDrawers.ts:
 * Smart Money Concepts, Chart patterns, Key levels and Exchange sessions, each with its own rail
 * icon; the entry arrows are switched in Live signals (features/signals.ts).
 * - Smart Money Concepts (/api/gochart/smc/): order blocks, fair value gaps, BOS / CHoCH,
 *   liquidity sweeps, the dealing range's equilibrium and the current setup's levels.
 * - Chart patterns (/api/gochart/patterns/): outlines and breakout lines, each pattern's name
 *   written along its breakout line at the line's angle (drawPatterns). Pattern lines are faded
 *   (Line opacity, 10–100 %, 20 % until changed) so the candles stay readable; the names along
 *   them keep their full colour.
 * - Key levels (/api/gochart/levels/): the prior month, week, day and session highs and lows,
 *   the same on every interval, each a ray from the bar that printed it (drawLevels). Levels
 *   at one price share a line ("PDH · PSH"); one price has traded through since is dotted.
 * - Exchange sessions (features/sessions.ts): Sydney, Tokyo, India, London and New York trading
 *   hours as boxes over each session's range, in each exchange's own time zone (drawSessions).
 * All but exchange sessions are on until switched off; choices are kept per browser (one
 * localStorage entry, as before the split, so saved choices carry over).
 */
import { OverlayLayer, type Dash } from '../overlay';
import { h, icon, num } from '../ui/dom';
import { ICONS } from '../ui/icons';
import { DEFAULT_SESSION_DAYS, EXCHANGE_SESSIONS, MAX_SESSION_DAYS, MIN_SESSION_DAYS, type SessionBox } from './sessions';
import { EW_PARTS, ICT_PARTS, LEVEL_PARTS, MORE_PATTERN_PARTS, PA_PARTS, SMC_PARTS, WY_PARTS } from './studyParts';

const STORE_KEY = 'gcx.studies';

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
    /** The ICT concepts drawn with Smart Money Concepts (studyParts ICT_PARTS) */
    ictParts: Record<string, boolean>;
    patterns: boolean;
    kinds: Record<string, boolean>;
    /** The Price action & gaps drawer, and which of its setups are drawn (studyParts PA_PARTS) */
    priceAction: boolean;
    paParts: Record<string, boolean>;
    /** The Market cycles drawer, and which Wyckoff structures and events and Elliott counts are drawn (studyParts WY_PARTS, EW_PARTS) */
    cycles: boolean;
    cycleParts: Record<string, boolean>;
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

export function clampWidth(v: unknown): number {
    const n = num(v);
    return n === null ? DEFAULT_LEVEL_WIDTH : Math.min(MAX_LEVEL_WIDTH, Math.max(MIN_LEVEL_WIDTH, Math.round(n)));
}

export const MIN_PATTERN_OPACITY = 0.1;
export const DEFAULT_PATTERN_OPACITY = 0.2;

export function clampDays(v: unknown): number {
    const n = num(v);
    return n === null ? DEFAULT_SESSION_DAYS : Math.min(MAX_SESSION_DAYS, Math.max(MIN_SESSION_DAYS, Math.round(n)));
}

export function clampOpacity(v: unknown): number {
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
        ictParts: Object.fromEntries(ICT_PARTS.map((p) => [p.key, p.on])),
        patterns: true,
        kinds: Object.fromEntries([...PATTERN_KINDS.map((k) => [k.key, true]), ...MORE_PATTERN_PARTS.map((p) => [p.key, p.on])]),
        patternOpacity: DEFAULT_PATTERN_OPACITY,
        priceAction: true,
        paParts: Object.fromEntries(PA_PARTS.map((p) => [p.key, p.on])),
        cycles: true,
        cycleParts: Object.fromEntries([...WY_PARTS, ...EW_PARTS].map((p) => [p.key, p.on])),
        arrows: true,
        levels: true,
        levelParts: Object.fromEntries(LEVEL_PARTS.map((p) => [p.key, true])),
        levelWidth: DEFAULT_LEVEL_WIDTH,
        sessions: false, // off until switched on (owner, 2026-12-10)
        sessionParts: Object.fromEntries(EXCHANGE_SESSIONS.map((s) => [s.key, s.on])),
        sessionDays: DEFAULT_SESSION_DAYS,
    };
}

export function loadChoices(): StudyChoices {
    const base = defaultChoices();
    try {
        const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
        if (saved && typeof saved === 'object') {
            return {
                smc: typeof saved.smc === 'boolean' ? saved.smc : base.smc,
                smcParts: { ...base.smcParts, ...(saved.smcParts || {}) },
                ictParts: { ...base.ictParts, ...(saved.ictParts || {}) },
                patterns: typeof saved.patterns === 'boolean' ? saved.patterns : base.patterns,
                kinds: { ...base.kinds, ...(saved.kinds || {}) },
                patternOpacity: num(saved.patternOpacity) === null ? base.patternOpacity : clampOpacity(saved.patternOpacity),
                priceAction: typeof saved.priceAction === 'boolean' ? saved.priceAction : base.priceAction,
                paParts: { ...base.paParts, ...(saved.paParts || {}) },
                cycles: typeof saved.cycles === 'boolean' ? saved.cycles : base.cycles,
                cycleParts: { ...base.cycleParts, ...(saved.cycleParts || {}) },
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

/** The study choices every drawer reads and writes, saved as one entry. */
export class StudyStore {
    choices: StudyChoices = loadChoices();

    save(): void {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify(this.choices));
        } catch {
            /* private mode: the choice lasts this visit */
        }
    }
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
 * Draw the chosen ICT concepts (the SMC payload's `ict.events`): zones as boxes, levels as lines,
 * each named with ↑ / ↓ for its side. A zone still in play runs to the chart's edge. Returns how
 * many were drawn.
 */
export function drawIct(layer: OverlayLayer, ict: any, parts: Record<string, boolean>, lastTime: number | null, stepSec: number): number {
    let drawn = 0;
    const colors: Record<string, string> = Object.fromEntries(ICT_PARTS.map((p) => [p.key, p.color]));
    for (const e of Array.isArray(ict?.events) ? ict.events : []) {
        if (!parts[e.key]) continue;
        const color = colors[e.key] || '#94a3b8';
        const from = num(e.from_time);
        const to = num(e.to_time) ?? (lastTime !== null ? lastTime + stepSec * 8 : null);
        if (from === null || to === null) continue;
        const label = `${e.label} ${e.side === 'bull' ? '↑' : '↓'}`;
        if (e.shape === 'zone') {
            if (layer.box({ time: from, price: e.top }, { time: Math.max(to, from + stepSec), price: e.bottom }, fade(color, e.live ? 0.16 : 0.08), color, label)) drawn += 1;
        } else if (layer.level(e.top, from, Math.max(to, from + stepSec), { color, dash: e.live ? 'Dashed' : 'Dotted', text: label })) {
            drawn += 1;
        }
    }
    return drawn;
}

/**
 * Draw the chosen price action setups and gaps (Phase C3): boxes and lines as drawIct draws ICT
 * concepts (↑ / ↓ for a direction; none for the context marks), plus the swings of three pushes,
 * Wolfe waves, VCPs and trendline breaks as a thin path.
 */
export function drawPriceAction(layer: OverlayLayer, pa: any, parts: Record<string, boolean>, lastTime: number | null, stepSec: number): number {
    return drawEvents(layer, pa, parts, Object.fromEntries(PA_PARTS.map((p) => [p.key, p.color])), lastTime, stepSec);
}

/**
 * Draw the chosen Wyckoff structures (a box over the range, "Distribution?" and so on) and events
 * (a short line at the swing, labelled SC, AR, ST, Spring, UT, SOS, LPS, JAC and so on), and the
 * chosen Elliott counts (a line through their swings, each numbered or lettered, the name at the end).
 */
export function drawCycles(layer: OverlayLayer, cycles: any, parts: Record<string, boolean>, lastTime: number | null, stepSec: number): number {
    return drawEvents(layer, cycles, parts, Object.fromEntries([...WY_PARTS, ...EW_PARTS].map((p) => [p.key, p.color])), lastTime, stepSec);
}

/** A study payload's events (studyEvents.ts) of the chosen keys: zones as boxes, levels as lines. */
function drawEvents(layer: OverlayLayer, payload: any, parts: Record<string, boolean>, colors: Record<string, string>, lastTime: number | null, stepSec: number): number {
    let drawn = 0;
    for (const e of Array.isArray(payload?.events) ? payload.events : []) {
        if (!parts[e.key]) continue;
        const color = colors[e.key] || '#94a3b8';
        const from = num(e.from_time);
        const to = num(e.to_time) ?? (lastTime !== null ? lastTime + stepSec * 8 : null);
        if (from === null || to === null) continue;
        const label = e.neutral ? e.label : `${e.label} ${e.side === 'bull' ? '↑' : '↓'}`;
        if (Array.isArray(e.path) && e.path.length >= 2) {
            layer.polyline(e.path.map((p: any) => ({ time: p.time, price: p.price })), { color: fade(color, 0.6), width: 1 });
            for (const p of e.path) if (p.text) layer.label({ time: p.time, price: p.price }, p.text, color);
        }
        if (e.shape === 'zone') {
            if (layer.box({ time: from, price: e.top }, { time: Math.max(to, from + stepSec), price: e.bottom }, fade(color, e.live ? 0.16 : 0.1), color, label)) drawn += 1;
        } else if (layer.level(e.top, from, Math.max(to, from + stepSec), { color, dash: 'Dashed', text: label })) {
            drawn += 1;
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

export interface ToggleOpts {
    swatch?: string;
    sub?: Node | string | null;
    strong?: boolean;
    /** A /learn page: a book link after the switch, opening it in a new tab. */
    learn?: string | null;
}

/** A switch row; with `learn`, the row and a link to its /learn page side by side. */
export function toggleRow(label: string, on: boolean, onChange: (on: boolean) => void, opts: ToggleOpts = {}): HTMLElement {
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
    if (!opts.learn) return btn;
    return h('div', { class: 'gcx-item-wrap' }, btn, learnLink(opts.learn, label));
}

/** A book icon linking to a /learn page (new tab). */
export function learnLink(href: string, what: string): HTMLAnchorElement {
    return h('a', { class: 'gcx-learn', href, target: '_blank', rel: 'noopener', title: `Learn: ${what}`, 'aria-label': `Learn about ${what} (opens in a new tab)` }, icon(ICONS.glossary, 15));
}

/**
 * A labelled slider over `min`–`max` (the input's own units, shown with `unit`); `onChange`
 * gets `toValue(input)`, at most every 150 ms while dragging.
 */
export function rangeRow(label: string, opts: { min: number; max: number; step: number; value: number; unit: string; toValue: (v: number) => number }, onChange: (v: number) => void): HTMLElement {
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
export function opacityRow(label: string, value: number, onChange: (v: number) => void): HTMLElement {
    return rangeRow(label, { min: MIN_PATTERN_OPACITY * 100, max: 100, step: 5, value: Math.round(value * 100), unit: '%', toValue: (v) => clampOpacity(v / 100) }, onChange);
}

/** A labelled 1–5 px slider for line thickness. */
export function widthRow(label: string, value: number, onChange: (v: number) => void): HTMLElement {
    return rangeRow(label, { min: MIN_LEVEL_WIDTH, max: MAX_LEVEL_WIDTH, step: 1, value: clampWidth(value), unit: ' px', toValue: clampWidth }, onChange);
}

export const TONE_TAG: Record<string, string> = { green: 'is-up', red: 'is-down', orange: 'is-accent', neutral: '' };
