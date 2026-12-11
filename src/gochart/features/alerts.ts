/**
 * Alerts (docs/plans/gochart-trader-tools.md §5.1): price, signal and pattern alerts for all five
 * instruments, checked in this browser while any /go/chart tab is open.
 *
 * - Price: fires when the price crosses a level (up through it for a level above the price when
 *   the alert was set, down through it for one below). The level can be typed, the last price,
 *   a key level or an SMC zone edge of the chart, or a signal's target and stop (Live signals'
 *   "Alert"). Once, or every time (at most once a minute).
 * - Signal: a new pattern, SMC or price action signal on an instrument and interval.
 * - Pattern: a chart pattern detected on an instrument and interval (with or without a trade).
 *
 * Prices come from Binance's stream for crypto (the tab's one connection) and from this app's
 * live route for metals; signals and patterns from the study APIs, checked every minute. An alert
 * shows a toast, plays a short sound (switchable) and, once allowed, a browser notification
 * (tagged, so two open tabs show one). Alerts and the last 30 fired are kept per browser
 * (localStorage) and follow edits made in another tab. Alerts with every tab closed need a server
 * and push delivery: later, not now.
 */
import { enc, getJson } from '../api';
import type { ChartHub } from '../hub';
import { binanceStreams } from '../live/binance';
import { liveUrl } from '../live/sse';
import { fill, fmt, h, icon } from '../ui/dom';
import { ICONS } from '../ui/icons';
import type { Panel, PanelHead } from '../ui/shell';
import type { MarketData } from './data';
import { mergeSignals, signalName } from './signals';
import { PATTERN_KINDS, toggleRow } from './studies';
import { INSTRUMENTS, instrumentById } from '@/lib/gochart/instruments';

const STORE_KEY = 'gcx.alerts';
const LOG_KEY = 'gcx.alertLog';
const PREFS_KEY = 'gcx.alertPrefs';
const POLL_MS = 60_000;
const REPEAT_GAP_MS = 60_000;
const LOG_SIZE = 30;
export const ALERT_TIMEFRAMES = ['5m', '15m', '30m', '1h', '4h', '1d'];

interface Base {
    id: string;
    symbol: string;
    active: boolean;
    created: number; // epoch ms
}
export interface PriceAlert extends Base {
    kind: 'price';
    op: 'above' | 'below';
    price: number;
    note: string;
    repeat: boolean;
    firedAt?: number;
}
export interface SignalAlert extends Base {
    kind: 'signal';
    tf: string;
    family: 'all' | 'patterns' | 'smc' | 'priceaction';
    /** Signals at or before this time (epoch s) are not new. */
    since: number;
}
export interface PatternAlert extends Base {
    kind: 'pattern';
    tf: string;
    pattern: string; // a PATTERN_KINDS key, or 'all'
    since: number;
}
export type Alert = PriceAlert | SignalAlert | PatternAlert;

export interface FiredAlert {
    at: number; // epoch ms
    alertId: string;
    symbol: string;
    title: string;
    body: string;
}

const short = (symbol: string) => instrumentById(symbol)?.short || symbol.split(':')[1] || symbol;

/** Whether a move from `prev` to `price` crosses the alert's level its way. */
export function crosses(alert: Pick<PriceAlert, 'op' | 'price'>, prev: number | undefined, price: number): boolean {
    if (prev === undefined || !Number.isFinite(prev) || !Number.isFinite(price)) return false;
    return alert.op === 'above' ? prev < alert.price && price >= alert.price : prev > alert.price && price <= alert.price;
}

/** The new signals an alert hasn't seen yet (newer than `since`, of its family). */
export function newSignals(alert: SignalAlert, signals: any[]): any[] {
    return signals.filter((s) => {
        const t = Number(s.signal_time ?? s.time);
        if (!(t > alert.since)) return false;
        if (alert.family === 'smc') return s.source === 'SMC';
        if (alert.family === 'priceaction') return s.source === 'PRICE_ACTION';
        if (alert.family === 'patterns') return s.source !== 'SMC' && s.source !== 'PRICE_ACTION';
        return true;
    });
}

/** The new pattern detections an alert hasn't seen yet. */
export function newPatterns(alert: PatternAlert, patterns: any[]): any[] {
    return patterns.filter((p) => Number(p.time) > alert.since && (alert.pattern === 'all' || p.pattern === alert.pattern));
}

/** "BTC crosses above 46,500.00" and the like. */
export function describe(alert: Alert, decimals = 2): string {
    if (alert.kind === 'price') return `${short(alert.symbol)} crosses ${alert.op} ${fmt.price(alert.price, decimals)}${alert.note ? ` · ${alert.note}` : ''}`;
    if (alert.kind === 'signal') return `New ${alert.family === 'smc' ? 'SMC ' : alert.family === 'patterns' ? 'pattern ' : alert.family === 'priceaction' ? 'price action ' : ''}signal on ${short(alert.symbol)} ${alert.tf}`;
    const kind = PATTERN_KINDS.find((k) => k.key === alert.pattern)?.label;
    return `${kind || 'Any chart pattern'} on ${short(alert.symbol)} ${alert.tf}`;
}

function readJson<T>(key: string, fallback: T): T {
    try {
        const v = JSON.parse(localStorage.getItem(key) || 'null');
        return v ?? fallback;
    } catch {
        return fallback;
    }
}

function writeJson(key: string, value: unknown): void {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        /* private mode: kept this visit */
    }
}

/** The alerts and their checks; runs whether or not the drawer is open. */
export class AlertEngine {
    alerts: Alert[] = readJson<Alert[]>(STORE_KEY, []).filter((a) => a && a.id && a.kind);
    log: FiredAlert[] = readJson<FiredAlert[]>(LOG_KEY, []);
    prefs: { sound: boolean } = { sound: true, ...readJson(PREFS_KEY, {}) };
    private hub: ChartHub;
    private notify: (message: string, tone: 'up' | 'down' | 'info') => void;
    private last = new Map<string, number>();
    private watchers = new Map<string, () => void>();
    private timer: ReturnType<typeof setInterval> | null = null;
    private listeners = new Set<() => void>();
    private audio: AudioContext | null = null;
    private onStorage = (e: StorageEvent) => {
        if (e.key === STORE_KEY) this.alerts = readJson<Alert[]>(STORE_KEY, []);
        else if (e.key === LOG_KEY) this.log = readJson<FiredAlert[]>(LOG_KEY, []);
        else return;
        this.refresh();
        this.changed();
    };

    constructor(hub: ChartHub, notify: (message: string, tone: 'up' | 'down' | 'info') => void) {
        this.hub = hub;
        this.notify = notify;
        window.addEventListener('storage', this.onStorage);
        this.refresh();
        this.timer = setInterval(() => this.poll(), POLL_MS);
        setTimeout(() => this.poll(), 5000);
    }

    /** Called after any change, for the drawer. */
    onChange(fn: () => void): () => void {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    }

    private changed(): void {
        this.listeners.forEach((fn) => fn());
    }

    private save(): void {
        writeJson(STORE_KEY, this.alerts);
        this.refresh();
        this.changed();
    }

    lastPrice(symbol: string): number | undefined {
        if (symbol === this.hub.canonicalId && this.hub.lastPrice) return this.hub.lastPrice.price;
        return this.last.get(symbol);
    }

    /** A price alert at `price`: up through it if it is above the last price, else down through it. */
    addPrice(symbol: string, price: number, opts: { note?: string; repeat?: boolean } = {}): PriceAlert | null {
        if (!(price > 0)) return null;
        const last = this.lastPrice(symbol) ?? (symbol === this.hub.canonicalId ? this.hub.bars().at(-1)?.close : undefined);
        const op: PriceAlert['op'] = last !== undefined && price < last ? 'below' : 'above';
        const alert: PriceAlert = { id: uid(), kind: 'price', symbol, op, price, note: opts.note || '', repeat: Boolean(opts.repeat), active: true, created: Date.now() };
        this.alerts.unshift(alert);
        this.save();
        this.unlockAudio();
        return alert;
    }

    addSignal(symbol: string, tf: string, family: SignalAlert['family']): void {
        this.alerts.unshift({ id: uid(), kind: 'signal', symbol, tf, family, since: Math.floor(Date.now() / 1000), active: true, created: Date.now() });
        this.save();
        this.unlockAudio();
        this.poll();
    }

    addPattern(symbol: string, tf: string, pattern: string): void {
        this.alerts.unshift({ id: uid(), kind: 'pattern', symbol, tf, pattern, since: Math.floor(Date.now() / 1000), active: true, created: Date.now() });
        this.save();
        this.unlockAudio();
        this.poll();
    }

    setActive(id: string, active: boolean): void {
        const a = this.alerts.find((x) => x.id === id);
        if (!a) return;
        a.active = active;
        // A re-armed signal or pattern alert only looks at what comes next
        if (active && a.kind !== 'price') a.since = Math.floor(Date.now() / 1000);
        this.save();
    }

    remove(id: string): void {
        this.alerts = this.alerts.filter((a) => a.id !== id);
        this.save();
    }

    clearLog(): void {
        this.log = [];
        writeJson(LOG_KEY, this.log);
        this.changed();
    }

    setSound(on: boolean): void {
        this.prefs.sound = on;
        writeJson(PREFS_KEY, this.prefs);
        if (on) this.unlockAudio();
    }

    /** Watch the price of every instrument an active price alert is on. */
    refresh(): void {
        const wanted = new Set(this.alerts.filter((a) => a.active && a.kind === 'price').map((a) => a.symbol));
        for (const [symbol, off] of this.watchers) {
            if (!wanted.has(symbol)) {
                off();
                this.watchers.delete(symbol);
            }
        }
        for (const symbol of wanted) {
            if (this.watchers.has(symbol)) continue;
            const inst = instrumentById(symbol);
            if (!inst) continue;
            if (inst.source === 'binance') {
                this.watchers.set(symbol, binanceStreams().subscribe(`${inst.sourceSymbol.toLowerCase()}@aggTrade`, (d) => this.onPrice(symbol, Number(d?.p))));
            } else if (typeof EventSource !== 'undefined') {
                const source = new EventSource(liveUrl(symbol));
                source.addEventListener('tick', (ev) => {
                    try {
                        this.onPrice(symbol, Number(JSON.parse(String((ev as MessageEvent).data)).price));
                    } catch {
                        /* not a tick */
                    }
                });
                this.watchers.set(symbol, () => source.close());
            }
        }
    }

    /** A price for `symbol`: fire the price alerts it crossed. */
    onPrice(symbol: string, price: number): void {
        if (!Number.isFinite(price) || price <= 0) return;
        const prev = this.last.get(symbol);
        this.last.set(symbol, price);
        let dirty = false;
        const now = Date.now();
        const d = instrumentById(symbol)?.tickSize ? decimalsFor(instrumentById(symbol)!.tickSize) : 2;
        for (const a of this.alerts) {
            if (a.kind !== 'price' || !a.active || a.symbol !== symbol || !crosses(a, prev, price)) continue;
            if (a.repeat && a.firedAt && now - a.firedAt < REPEAT_GAP_MS) continue;
            a.firedAt = now;
            if (!a.repeat) a.active = false;
            dirty = true;
            this.fire(a, `${short(symbol)} crossed ${a.op} ${fmt.price(a.price, d)}`, `Last ${fmt.price(price, d)}${a.note ? ` · ${a.note}` : ''}`);
        }
        if (dirty) this.save();
    }

    /** Check the signal and pattern alerts (every minute, and when one is added). */
    async poll(): Promise<void> {
        const groups = new Map<string, (SignalAlert | PatternAlert)[]>();
        for (const a of this.alerts) {
            if (!a.active || a.kind === 'price') continue;
            const key = `${a.symbol}|${a.tf}`;
            groups.set(key, [...(groups.get(key) || []), a]);
        }
        let dirty = false;
        for (const [key, list] of groups) {
            const [symbol, tf] = key.split('|');
            const needSmc = list.some((a) => a.kind === 'signal' && (a.family === 'all' || a.family === 'smc'));
            const needPa = list.some((a) => a.kind === 'signal' && (a.family === 'all' || a.family === 'priceaction'));
            const [pat, smc, pa] = await Promise.allSettled([
                getJson(`/api/gochart/patterns/${enc(symbol)}?tf=${enc(tf)}`),
                needSmc ? getJson(`/api/gochart/smc/${enc(symbol)}?tf=${enc(tf)}`) : Promise.resolve(null),
                needPa ? getJson(`/api/gochart/priceaction/${enc(symbol)}?tf=${enc(tf)}`) : Promise.resolve(null),
            ]);
            const p = pat.status === 'fulfilled' ? pat.value : null;
            const s = smc.status === 'fulfilled' ? smc.value : null;
            const signals = mergeSignals(p, s, pa.status === 'fulfilled' ? pa.value : null);
            for (const a of list) {
                const found = a.kind === 'signal' ? newSignals(a, signals) : newPatterns(a, Array.isArray(p?.patterns) ? p.patterns : []);
                if (!found.length) continue;
                for (const item of found.slice(0, 3)) {
                    const long = item.action === 'BUY' || item.direction === 'LONG' || item.side === 'bull';
                    const title = a.kind === 'signal' ? `${short(symbol)} ${tf}: ${long ? 'BUY' : 'SELL'} ${signalName(item)}` : `${short(symbol)} ${tf}: ${item.name || item.pattern}`;
                    const d = decimalsFor(instrumentById(symbol)?.tickSize || 0.01);
                    const body = a.kind === 'signal'
                        ? `Entry ${fmt.price(item.entry_price ?? item.price, d)} · SL ${fmt.price(item.stop_loss, d)} · TP ${fmt.price(item.tp1, d)}`
                        : `${item.kind === 'retest' ? 'Retest' : 'Breakout'} at ${fmt.price(item.level, d)}`;
                    this.fire(a, title, body);
                }
                a.since = Math.max(a.since, ...found.map((x) => Number(x.signal_time ?? x.time) || 0));
                dirty = true;
            }
        }
        if (dirty) this.save();
    }

    private fire(alert: Alert, title: string, body: string): void {
        const entry: FiredAlert = { at: Date.now(), alertId: alert.id, symbol: alert.symbol, title, body };
        this.log = [entry, ...this.log].slice(0, LOG_SIZE);
        writeJson(LOG_KEY, this.log);
        this.notify(`${title} · ${body}`, 'info');
        if (this.prefs.sound) this.beep();
        try {
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                new Notification(title, { body, tag: `gcx-${alert.id}-${Math.floor(entry.at / 60000)}`, icon: '/logo.png' });
            }
        } catch {
            /* notifications not allowed here */
        }
        this.changed();
    }

    /** Create the sound context on a click (browsers start audio only after one). */
    unlockAudio(): void {
        try {
            if (!this.audio && typeof AudioContext !== 'undefined') this.audio = new AudioContext();
            if (this.audio?.state === 'suspended') void this.audio.resume();
        } catch {
            this.audio = null;
        }
    }

    /** Two short tones. */
    private beep(): void {
        const ctx = this.audio;
        if (!ctx || ctx.state !== 'running') return;
        [880, 1320].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
            gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + i * 0.18 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.16);
            osc.connect(gain).connect(ctx.destination);
            osc.start(ctx.currentTime + i * 0.18);
            osc.stop(ctx.currentTime + i * 0.18 + 0.17);
        });
    }

    destroy(): void {
        if (this.timer) clearInterval(this.timer);
        window.removeEventListener('storage', this.onStorage);
        for (const off of this.watchers.values()) off();
        this.watchers.clear();
        void this.audio?.close?.();
    }
}

function uid(): string {
    return `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function decimalsFor(tick: number): number {
    return Math.max(0, Math.min(8, Math.round(-Math.log10(tick))));
}

const KIND_LABEL = { price: 'Price', signal: 'Signal', pattern: 'Pattern' } as const;

export class AlertsPanel implements Panel {
    id = 'alerts';
    title = 'Alerts';
    icon = 'bell';
    private hub: ChartHub;
    private data: MarketData;
    private engine: AlertEngine;
    private body: HTMLElement | null = null;
    private head: PanelHead | null = null;
    private kind: 'price' | 'signal' | 'pattern' = 'price';
    private form = h('div');
    private list = h('div', { class: 'gcx-list' });
    private logBox = h('div');
    private perm = h('div');

    constructor(hub: ChartHub, data: MarketData, engine: AlertEngine, onDot: (on: boolean) => void = () => {}) {
        this.hub = hub;
        this.data = data;
        this.engine = engine;
        const dot = () => onDot(engine.alerts.some((a) => a.active));
        engine.onChange(() => {
            dot();
            this.renderList();
            this.renderLog();
        });
        queueMicrotask(dot);
        hub.on('symbol', (next: any) => {
            if (next?.symbolChanged !== false && this.body) this.renderForm();
        });
    }

    mount(body: HTMLElement, head: PanelHead): void {
        this.body = body;
        this.head = head;
        fill(body,
            this.perm,
            h('div', { class: 'gcx-label' }, 'New alert'),
            this.form,
            h('div', { class: 'gcx-label' }, 'Your alerts'),
            this.list,
            this.logBox,
            h('div', { class: 'gcx-muted', style: { fontSize: '12px', marginTop: '12px' } },
                'Alerts are checked in this browser while a chart tab is open, for all five instruments (signals and patterns every minute). Economic event alerts come with the calendar.'));
        this.renderPerm();
        this.renderForm();
        this.renderList();
        this.renderLog();
    }

    private renderPerm(): void {
        const supported = typeof Notification !== 'undefined';
        const state = supported ? Notification.permission : 'unsupported';
        fill(this.perm,
            toggleRow('Sound', this.engine.prefs.sound, (on) => this.engine.setSound(on), { sub: 'Two short tones when an alert fires' }),
            state === 'granted'
                ? h('div', { class: 'gcx-note is-ok', style: { marginTop: '6px' } }, 'Browser notifications are on.')
                : state === 'denied'
                    ? h('div', { class: 'gcx-note', style: { marginTop: '6px' } }, 'Browser notifications are blocked for this site; alerts still show on the page. Allow them in the browser’s site settings.')
                    : state === 'unsupported'
                        ? h('div', { class: 'gcx-note', style: { marginTop: '6px' } }, 'This browser has no notifications; alerts show on the page.')
                        : h('div', { class: 'gcx-row is-between gcx-note', style: { marginTop: '6px' } }, 'Get alerts in other tabs too',
                            h('button', {
                                class: 'gcx-btn', type: 'button',
                                onClick: async () => {
                                    this.engine.unlockAudio();
                                    try {
                                        await Notification.requestPermission();
                                    } finally {
                                        this.renderPerm();
                                    }
                                },
                            }, 'Turn on notifications')));
    }

    private symbolSelect(): HTMLSelectElement {
        return h('select', { class: 'gcx-select', 'aria-label': 'Instrument' },
            INSTRUMENTS.map((i) => h('option', { value: i.id, selected: i.id === this.hub.canonicalId }, `${i.short} · ${i.name}`))) as HTMLSelectElement;
    }

    private tfSelect(): HTMLSelectElement {
        const current = this.hub.timeframe;
        return h('select', { class: 'gcx-select', 'aria-label': 'Interval' },
            ALERT_TIMEFRAMES.map((tf) => h('option', { value: tf, selected: tf === current }, tf === '1d' ? '1D' : tf))) as HTMLSelectElement;
    }

    private renderForm(): void {
        const seg = h('div', { class: 'gcx-seg', style: { marginBottom: '8px' } }, (['price', 'signal', 'pattern'] as const).map((k) => h('button', {
            type: 'button', class: this.kind === k ? 'is-active' : '',
            onClick: () => {
                this.kind = k;
                this.renderForm();
            },
        }, KIND_LABEL[k])));
        const symbol = this.symbolSelect();
        if (this.kind === 'price') {
            const price = h('input', { class: 'gcx-input', type: 'text', inputmode: 'decimal', placeholder: 'Price', 'aria-label': 'Alert price' }) as HTMLInputElement;
            const note = h('input', { class: 'gcx-input', type: 'text', placeholder: 'Note (optional)', 'aria-label': 'Alert note', maxlength: '80' }) as HTMLInputElement;
            const picks = h('select', { class: 'gcx-select', 'aria-label': 'Pick a level' }, h('option', { value: '' }, 'Pick a key level or zone…')) as HTMLSelectElement;
            let repeat = false;
            const fillPicks = async () => {
                fill(picks, h('option', { value: '' }, symbol.value === this.hub.canonicalId ? 'Pick a key level or zone…' : 'Levels: open this instrument’s chart'));
                if (symbol.value !== this.hub.canonicalId) return;
                const d = this.hub.decimals;
                const [lv, smc] = await Promise.allSettled([this.data.levels(), this.data.smc()]);
                const found: { price: number; text: string }[] = [];
                if (lv.status === 'fulfilled') {
                    for (const r of lv.value?.levels || []) if (r.price > 0) found.push({ price: r.price, text: `${r.label} ${fmt.price(r.price, d)} · ${r.period_label}` });
                }
                if (smc.status === 'fulfilled') {
                    for (const b of smc.value?.boxes || []) {
                        if (!(b.top > 0 && b.bottom > 0)) continue;
                        found.push({ price: b.top, text: `${b.label} top ${fmt.price(b.top, d)}` }, { price: b.bottom, text: `${b.label} bottom ${fmt.price(b.bottom, d)}` });
                    }
                }
                // nearest to the price first, each marked above or below it
                const last = this.engine.lastPrice(this.hub.canonicalId) ?? this.hub.bars().at(-1)?.close ?? 0;
                found.sort((a, b) => Math.abs(a.price - last) - Math.abs(b.price - last));
                for (const f of found) picks.appendChild(h('option', { value: String(f.price) }, `${f.price >= last ? '↑' : '↓'} ${f.text}`));
            };
            picks.addEventListener('change', () => {
                if (picks.value) price.value = picks.value;
            });
            symbol.addEventListener('change', () => void fillPicks());
            void fillPicks();
            const last = h('button', {
                class: 'gcx-btn', type: 'button', style: { flex: 'none', padding: '0 8px' }, title: 'Use the last price',
                onClick: () => {
                    const p = this.engine.lastPrice(symbol.value) ?? (symbol.value === this.hub.canonicalId ? this.hub.bars().at(-1)?.close : undefined);
                    if (p) price.value = String(p);
                },
            }, 'Last');
            fill(this.form, seg,
                h('label', { class: 'gcx-field' }, h('span', null, 'Instrument'), symbol),
                h('label', { class: 'gcx-field', style: { marginTop: '8px' } }, h('span', null, 'Price'), h('div', { class: 'gcx-row', style: { gap: '4px' } }, price, last)),
                h('div', { style: { marginTop: '6px' } }, picks),
                h('div', { style: { marginTop: '6px' } }, note),
                toggleRow('Every time', false, (on) => (repeat = on), { sub: 'Off: fires once, then switches itself off' }),
                h('button', {
                    class: 'gcx-btn is-primary', type: 'button', style: { width: '100%', marginTop: '6px' },
                    onClick: () => {
                        const value = Number(price.value.replace(/,/g, ''));
                        if (!(value > 0)) {
                            price.focus();
                            this.notify('Enter the alert price.');
                            return;
                        }
                        const a = this.engine.addPrice(symbol.value, value, { note: note.value.trim(), repeat });
                        if (a) this.notify(`Alert set: ${describe(a, decimalsFor(instrumentById(a.symbol)?.tickSize || 0.01))}`);
                        price.value = '';
                        note.value = '';
                    },
                }, 'Add price alert'));
            return;
        }
        const tf = this.tfSelect();
        const which = this.kind === 'signal'
            ? h('select', { class: 'gcx-select', 'aria-label': 'Signals' },
                h('option', { value: 'all' }, 'Any signal'), h('option', { value: 'patterns' }, 'Chart pattern signals'), h('option', { value: 'smc' }, 'SMC signals'), h('option', { value: 'priceaction' }, 'Price action signals')) as HTMLSelectElement
            : h('select', { class: 'gcx-select', 'aria-label': 'Pattern' },
                h('option', { value: 'all' }, 'Any chart pattern'), PATTERN_KINDS.map((k) => h('option', { value: k.key }, k.label))) as HTMLSelectElement;
        fill(this.form, seg,
            h('div', { class: 'gcx-grid-2' },
                h('label', { class: 'gcx-field' }, h('span', null, 'Instrument'), symbol),
                h('label', { class: 'gcx-field' }, h('span', null, 'Interval'), tf)),
            h('label', { class: 'gcx-field', style: { marginTop: '8px' } }, h('span', null, this.kind === 'signal' ? 'Signals' : 'Pattern'), which),
            h('button', {
                class: 'gcx-btn is-primary', type: 'button', style: { width: '100%', marginTop: '10px' },
                onClick: () => {
                    if (this.kind === 'signal') this.engine.addSignal(symbol.value, tf.value, which.value as SignalAlert['family']);
                    else this.engine.addPattern(symbol.value, tf.value, which.value);
                    this.notify(`Alert set: ${describe(this.engine.alerts[0])}`);
                },
            }, this.kind === 'signal' ? 'Add signal alert' : 'Add pattern alert'));
    }

    private notify(message: string): void {
        this.hub.emit('toast', { message, tone: 'info' });
    }

    private renderList(): void {
        if (!this.body) return;
        const alerts = this.engine.alerts;
        this.head?.setSub(alerts.length ? `${alerts.filter((a) => a.active).length} on` : '');
        if (!alerts.length) {
            fill(this.list, h('div', { class: 'gcx-empty' }, 'No alerts yet.'));
            return;
        }
        fill(this.list, alerts.map((a) => {
            const d = decimalsFor(instrumentById(a.symbol)?.tickSize || 0.01);
            const status = a.active ? (a.kind === 'price' && a.firedAt ? `fired ${new Date(a.firedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })}, still on` : 'on')
                : a.kind === 'price' && a.firedAt ? `fired ${new Date(a.firedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })}` : 'off';
            return h('div', { class: 'gcx-item-wrap' },
                toggleRow(describe(a, d), a.active, (on) => this.engine.setActive(a.id, on), { sub: `${KIND_LABEL[a.kind]} · ${status}${a.kind === 'price' && a.repeat ? ' · every time' : ''}` }),
                h('button', { class: 'gcx-icon-btn', type: 'button', title: 'Delete alert', 'aria-label': `Delete alert: ${describe(a, d)}`, onClick: () => this.engine.remove(a.id) }, icon(ICONS.trash, 15)));
        }));
    }

    private renderLog(): void {
        if (!this.body) return;
        const log = this.engine.log;
        if (!log.length) {
            fill(this.logBox);
            return;
        }
        fill(this.logBox,
            h('div', { class: 'gcx-row is-between' }, h('div', { class: 'gcx-label' }, 'Fired'),
                h('button', { class: 'gcx-link-btn', type: 'button', onClick: () => this.engine.clearLog() }, 'Clear')),
            h('div', { class: 'gcx-list' }, log.slice(0, 10).map((e) => h('div', { class: 'gcx-card', style: { padding: '8px 10px' } },
                h('div', { style: { fontWeight: '500', fontSize: '12px' } }, e.title),
                h('div', { class: 'gcx-item-sub' }, `${new Date(e.at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })} · ${e.body}`)))));
    }
}
