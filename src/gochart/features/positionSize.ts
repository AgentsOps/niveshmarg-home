/**
 * Position size: how much to buy or sell so a trade loses only what you choose to risk at its
 * stop, costs included (docs/plans/gochart-trader-tools.md §5.2; the arithmetic is
 * src/lib/gochart/sizing.ts).
 *
 * Inputs are the account size, the risk (% of the account or an amount), the leverage, and the
 * entry, stop and optional target: typed, filled from the last price, or taken from a signal
 * ("Size it" in Live signals). With "Show on chart" the plan is drawn as a GoCharting order line
 * with its own SL and TP buttons: dragging the line, the stop or the target updates the inputs.
 * The quantity is rounded down to the instrument's order step; fees are the instrument's assumed
 * cost per side. GoCharting drops order lines when it reloads the chart's candles (a reconnect, Fix
 * candles), so the plan is redrawn when it goes missing. Inputs are kept per browser (localStorage); the account and risk for every
 * instrument, the prices per instrument.
 */
import type { ChartHub } from '../hub';
import { drawingExists, nudgeTradingLines, OverlayLayer } from '../overlay';
import { fill, fmt, h } from '../ui/dom';
import { LEVEL } from '../ui/palette';
import type { Panel, PanelHead } from '../ui/shell';
import { toggleRow } from './studies';
import { instrumentById, type Instrument } from '@/lib/gochart/instruments';
import { positionSize, type SizingInput } from '@/lib/gochart/sizing';

const STORE_KEY = 'gcx.sizing';

interface Saved {
    account: number;
    riskMode: 'pct' | 'amount';
    risk: number;
    leverage: number;
    show: boolean;
    prices: Record<string, { entry: number | null; stop: number | null; target: number | null }>;
}

function load(): Saved {
    const base: Saved = { account: 10000, riskMode: 'pct', risk: 1, leverage: 1, show: true, prices: {} };
    try {
        const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
        if (s && typeof s === 'object') {
            return {
                account: Number(s.account) > 0 ? Number(s.account) : base.account,
                riskMode: s.riskMode === 'amount' ? 'amount' : 'pct',
                risk: Number(s.risk) > 0 ? Number(s.risk) : base.risk,
                leverage: Number(s.leverage) >= 1 ? Number(s.leverage) : 1,
                show: typeof s.show === 'boolean' ? s.show : true,
                prices: s.prices && typeof s.prices === 'object' ? s.prices : {},
            };
        }
    } catch {
        /* unreadable: defaults */
    }
    return base;
}

const parse = (v: string): number | null => {
    const n = Number(String(v).replace(/,/g, '').trim());
    return v.trim() !== '' && Number.isFinite(n) ? n : null;
};

export class PositionSizePanel implements Panel {
    id = 'sizing';
    title = 'Position size';
    icon = 'calculator';
    private hub: ChartHub;
    private saved = load();
    private layer: OverlayLayer;
    private body: HTMLElement | null = null;
    private head: PanelHead | null = null;
    private inputs: Record<string, HTMLInputElement> = {};
    private result = h('div');
    private drawTimer: ReturnType<typeof setTimeout> | null = null;
    private watch: ReturnType<typeof setInterval>;
    private settle: ReturnType<typeof setTimeout>[];
    /** The plan's order line in GoCharting's store, while drawn as one. */
    private lineId: string | null = null;
    private drawnAt = 0;
    /** GoCharting can take shapes (the suite's 'ready'). */
    private ready = false;

    constructor(hub: ChartHub) {
        this.hub = hub;
        this.layer = new OverlayLayer(hub, 'sizing');
        hub.on('symbol', (next: any) => {
            if (next && next.symbolChanged === false) return;
            this.layer.clear();
            this.lineId = null;
            if (this.body) this.render();
            else this.drawSoon();
        });
        hub.on('candles', () => this.drawSoon());
        hub.on('ready', () => {
            this.ready = true;
            this.drawSoon();
        });
        this.watch = setInterval(() => {
            if (!this.lineId) return;
            if (drawingExists(this.lineId) === false) this.drawSoon();
            else if (Date.now() - this.drawnAt < 30_000) nudgeTradingLines(); // GoCharting may still be starting
        }, 3000);
        // A plan kept from the last visit. GoCharting keeps settling for several seconds after it
        // starts (restoring its saved layout), and an order line drawn meanwhile can stay in its
        // store without being painted: draw again as it settles (as suite.ts purges overlays).
        this.settle = [1500, 4000, 8000, 14000].map((ms) => setTimeout(() => this.drawSoon(), ms));
    }

    private get inst(): Instrument | undefined {
        return instrumentById(this.hub.canonicalId);
    }

    private prices() {
        return this.saved.prices[this.hub.canonicalId] || { entry: null, stop: null, target: null };
    }

    private save(): void {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify(this.saved));
        } catch {
            /* private mode */
        }
    }

    mount(body: HTMLElement, head: PanelHead): void {
        this.body = body;
        this.head = head;
        this.render();
    }

    show(): void {
        this.update();
    }

    /** Fill the prices from a signal (Live signals' "Size it") and open on it. */
    useSignal(sig: { entry: number | null; stop: number | null; target: number | null }): void {
        this.saved.prices[this.hub.canonicalId] = { entry: sig.entry, stop: sig.stop, target: sig.target };
        this.save();
        if (this.body) this.render();
        else this.drawSoon();
    }

    private field(key: string, label: string, value: number | null, opts: { step?: string; suffix?: Node } = {}): HTMLElement {
        const input = h('input', {
            class: 'gcx-input', type: 'text', inputmode: 'decimal', value: value === null || value === undefined ? '' : String(value),
            'aria-label': label, autocomplete: 'off',
        }) as HTMLInputElement;
        input.addEventListener('input', () => this.update());
        this.inputs[key] = input;
        return h('label', { class: 'gcx-field' }, h('span', null, label), opts.suffix ? h('div', { class: 'gcx-row', style: { gap: '4px' } }, input, opts.suffix) : input);
    }

    private render(): void {
        if (!this.body) return;
        const inst = this.inst;
        const p = this.prices();
        const quote = inst?.quote || '';
        const last = h('button', {
            class: 'gcx-btn', type: 'button', title: 'Use the last price', style: { flex: 'none', padding: '0 8px' },
            onClick: () => {
                const lp = this.hub.lastPrice?.price ?? this.hub.bars().at(-1)?.close;
                if (lp) {
                    this.inputs.entry.value = String(Number(lp.toFixed(this.hub.decimals)));
                    this.update();
                }
            },
        }, 'Last');
        const seg = h('div', { class: 'gcx-seg' }, (['pct', 'amount'] as const).map((mode) => h('button', {
            type: 'button', class: this.saved.riskMode === mode ? 'is-active' : '',
            onClick: () => {
                this.saved.riskMode = mode;
                this.save();
                this.render();
            },
        }, mode === 'pct' ? '% of account' : `Amount (${quote})`)));
        fill(this.body,
            h('div', { class: 'gcx-grid-2' },
                this.field('account', `Account (${quote})`, this.saved.account),
                this.field('leverage', 'Leverage (×)', this.saved.leverage)),
            h('div', { class: 'gcx-row is-between', style: { margin: '10px 0 6px' } }, h('span', { class: 'gcx-muted', style: { fontSize: '12px' } }, 'Risk'), seg),
            this.field('risk', this.saved.riskMode === 'pct' ? 'Risk per trade (%)' : `Risk per trade (${quote})`, this.saved.risk),
            h('div', { class: 'gcx-label' }, `Trade · ${this.hub.canonicalId.split(':')[1] || ''}`),
            this.field('entry', 'Entry', p.entry, { suffix: last }),
            h('div', { class: 'gcx-grid-2', style: { marginTop: '8px' } },
                this.field('stop', 'Stop loss', p.stop),
                this.field('target', 'Target (optional)', p.target)),
            h('div', { style: { marginTop: '8px' } },
                toggleRow('Show on chart', this.saved.show, (on) => {
                    this.saved.show = on;
                    this.save();
                    this.drawSoon();
                }, { sub: 'Drag the line, its SL or its TP to change the plan' })),
            this.result,
            h('div', { class: 'gcx-muted', style: { fontSize: '12px', marginTop: '12px' } },
                inst ? `Costs: ${inst.feePct}% a side (assumed taker fee and slippage). Quantity rounded down to ${inst.qtyStep} ${inst.unit}${inst.minNotional ? `; minimum order ${inst.minNotional} ${quote}` : ''}. Not financial advice.` : ''));
        this.update();
    }

    private read(): SizingInput {
        const v = (k: string) => parse(this.inputs[k]?.value ?? '');
        return {
            account: v('account') ?? 0,
            riskMode: this.saved.riskMode,
            risk: v('risk') ?? 0,
            entry: v('entry') ?? 0,
            stop: v('stop') ?? 0,
            target: v('target'),
            leverage: v('leverage') ?? 1,
        };
    }

    /** Recompute from the inputs, save them and redraw the plan. */
    private update(): void {
        const inst = this.inst;
        if (!this.body || !inst) return;
        const input = this.read();
        if (input.account > 0) this.saved.account = input.account;
        if (input.risk > 0) this.saved.risk = input.risk;
        if (input.leverage >= 1) this.saved.leverage = input.leverage;
        this.saved.prices[this.hub.canonicalId] = { entry: input.entry || null, stop: input.stop || null, target: input.target };
        this.save();
        const out = positionSize(input, inst);
        const d = this.hub.decimals;
        const money = (v: number | null) => (v === null ? '—' : `${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${inst.quote}`);
        if ('error' in out) {
            fill(this.result, h('div', { class: 'gcx-note', style: { marginTop: '12px' } }, out.error));
            this.head?.setSub('');
        } else {
            this.head?.setSub(`${out.side === 'long' ? 'Long' : 'Short'} ${out.qty} ${inst.unit}`);
            fill(this.result, h('div', { class: 'gcx-card', style: { marginTop: '12px' } },
                h('div', { class: 'gcx-row is-between', style: { marginBottom: '8px' } },
                    h('span', { class: `gcx-tag ${out.side === 'long' ? 'is-up' : 'is-down'}` }, out.side === 'long' ? 'BUY' : 'SELL'),
                    h('span', { style: { fontWeight: '600', fontSize: '15px' } }, `${out.qty} ${inst.unit}`)),
                h('dl', { class: 'gcx-kv' },
                    h('div', null, h('dt', null, 'Order value'), h('dd', null, money(out.notional))),
                    h('div', null, h('dt', null, `Margin at ${input.leverage || 1}×`), h('dd', null, money(out.margin))),
                    h('div', null, h('dt', null, 'Loss at stop'), h('dd', { class: 'gcx-down' }, money(out.lossAtStop))),
                    h('div', null, h('dt', null, 'Costs at stop'), h('dd', null, money(out.feesAtStop))),
                    h('div', null, h('dt', null, 'Gain at target'), h('dd', { class: 'gcx-up' }, money(out.gainAtTarget))),
                    h('div', null, h('dt', null, 'Reward:risk'), h('dd', null, out.rewardRisk === null ? '—' : `1:${out.rewardRisk.toFixed(2)} after costs`)),
                    h('div', null, h('dt', null, 'Break-even'), h('dd', null, fmt.price(out.breakEven, d))),
                    h('div', null, h('dt', null, 'Risk budget'), h('dd', null, money(out.riskAmount)))),
                out.warnings.length ? h('div', { style: { marginTop: '8px' } }, out.warnings.map((w) => h('div', { class: 'gcx-note is-error', style: { marginTop: '4px' } }, w))) : null));
        }
        this.drawSoon();
    }

    private drawSoon(): void {
        if (this.drawTimer) clearTimeout(this.drawTimer);
        this.drawTimer = setTimeout(() => this.draw(), 250);
    }

    /** The plan on the chart: an order line with SL / TP brackets (or plain levels). */
    private draw(): void {
        if (!this.ready) return;
        this.layer.clear();
        this.lineId = null;
        const inst = this.inst;
        const p = this.prices();
        if (!this.saved.show || !inst || !p.entry || !p.stop) return;
        const out = positionSize({ ...this.read(), entry: p.entry, stop: p.stop, target: p.target }, inst);
        if ('error' in out) return;
        const d = this.hub.decimals;
        const long = out.side === 'long';
        const drawn = this.layer.bracket('order', p.entry, {
            side: long ? 'BUY' : 'SELL',
            text: `Plan ${long ? 'long' : 'short'} · risk ${out.lossAtStop.toFixed(2)} ${inst.quote}`,
            quantity: String(out.qty),
            tooltip: `Entry ${fmt.price(p.entry, d)} · SL ${fmt.price(p.stop, d)}${p.target ? ` · TP ${fmt.price(p.target, d)}` : ''}`,
            stopLoss: p.stop,
            takeProfit: p.target,
            onMove: (_moved, all) => {
                const set = (key: string, v: number | null) => {
                    if (this.inputs[key]) this.inputs[key].value = v === null ? '' : String(Number(v.toFixed(d)));
                };
                this.saved.prices[this.hub.canonicalId] = { entry: all.price, stop: all.stopLoss ?? p.stop, target: all.takeProfit };
                this.save();
                set('entry', all.price);
                set('stop', all.stopLoss ?? p.stop);
                set('target', all.takeProfit);
                this.update();
            },
            onCancel: () => {
                this.saved.show = false;
                this.save();
                if (this.body) this.render();
                else this.layer.clear();
            },
        });
        if (drawn) {
            this.lineId = this.layer.lastHandleId();
            this.drawnAt = Date.now();
            // the line joins GoCharting's painter a moment after it is created
            [150, 600, 1500].forEach((ms) => setTimeout(nudgeTradingLines, ms));
            return;
        }
        // The chart store is out of reach: plain lines (not draggable)
        const now = Math.floor(Date.now() / 1000);
        this.layer.level(p.entry, now - 86400, null, { color: LEVEL.entry, text: `Plan entry ${fmt.price(p.entry, d)}` });
        this.layer.level(p.stop, now - 86400, null, { color: LEVEL.stop, dash: 'Dashed', text: `Plan SL ${fmt.price(p.stop, d)}` });
        if (p.target) this.layer.level(p.target, now - 86400, null, { color: LEVEL.target, dash: 'Dashed', text: `Plan TP ${fmt.price(p.target, d)}` });
    }

    destroy(): void {
        if (this.drawTimer) clearTimeout(this.drawTimer);
        clearInterval(this.watch);
        this.settle.forEach(clearTimeout);
        this.layer.clear();
    }
}
