/**
 * Drawing on GoCharting from the page's panels. Each panel owns a named layer; every shape it
 * creates carries `options.nm = { layer, session }` and is locked, so the layer can be cleared
 * and redrawn, and shapes an earlier page load left in GoCharting's saved layout are removed.
 * Times in are epoch seconds (our APIs); GoCharting takes milliseconds.
 *
 * GoCharting redraws the whole chart synchronously on every createShape / removeEntity (about
 * 10 ms each, more as shapes pile up), so a layer with hundreds of shapes froze the page for
 * seconds. A layer that redraws often (the studies) uses begin() / commit(): the shapes asked
 * for in between are collected, compared with what is on the chart, and only the difference is
 * drawn or removed, in slices that give the page its frames back.
 */
import type { ChartHub } from './hub';

export type Dash = 'Solid' | 'Dashed' | 'Dotted';
export interface LineStyle {
    color: string;
    width?: number;
    dash?: Dash;
    text?: string;
    /** The text's colour when it differs from the line's (an unstroked line that only carries text). */
    textColor?: string;
    /** Where along a line its text sits (default the right end). GoCharting turns it to the line's angle. */
    textAt?: 'Left' | 'Middle' | 'Right';
    /** Which side of the line its text sits on (GoCharting's default: above). */
    textSide?: 'Top' | 'Middle' | 'Bottom';
}
export interface Point {
    time: number; // epoch seconds
    price: number;
}

const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Work done in one go before the page gets a frame back. */
export const SLICE_MS = 12;

type Handle = { remove(): void };
/** What a planned shape left on the chart: a shape id, or a handle (arrows, order lines). */
type Drawn = { id?: string; handle?: Handle };

/**
 * GoCharting's Text shape loads `appearance.src` as an image on mount whatever its type (it only
 * draws it for image text), so a Text without one requests "<page>/undefined" and logs an error.
 * A 1x1 transparent GIF loads without a request and is never drawn.
 */
export const BLANK_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** A Text shape's appearance: ours over the image placeholder GoCharting needs. */
export function textAppearance(appearance: Record<string, unknown>): Record<string, unknown> {
    return { src: BLANK_IMAGE, ...appearance };
}

/** Our tag on a GoCharting shape, if it has one. */
export function shapeTag(api: any, id: string): any {
    try {
        const shape = api.getShapeById(id);
        return shape?.options?.nm || null;
    } catch {
        return null;
    }
}

function shapeIds(api: any): string[] {
    try {
        return (api.getAllShapes() || []).map((s: any) => String(s?.id ?? s)).filter(Boolean);
    } catch {
        return [];
    }
}

/**
 * Remove overlay shapes (tagged with a layer) that this page load did not draw: GoCharting
 * restores its saved layout, our old overlays included. The assistant's drawings (tag
 * `agent`, no layer) are the person's to keep and are left alone.
 */
export function purgeStaleOverlays(hub: ChartHub): number {
    const api = hub.api();
    if (!api) return 0;
    let removed = 0;
    for (const id of shapeIds(api)) {
        const tag = shapeTag(api, id);
        if (tag && tag.layer && tag.session !== hub.session) {
            try {
                api.removeEntity(id);
                removed += 1;
            } catch {
                /* gone already */
            }
        }
    }
    return removed;
}

export interface BracketLevels {
    /** The line's price (an order line dragged to a new limit). */
    price: number;
    stopLoss: number | null;
    takeProfit: number | null;
}

export interface BracketOptions {
    side: 'BUY' | 'SELL';
    text: string;
    quantity: string;
    tooltip?: string;
    stopLoss: number | null;
    takeProfit: number | null;
    /** A drag ended: only the levels that moved are set in `moved`. */
    onMove?: (moved: Partial<BracketLevels>, all: BracketLevels) => void;
    onStopDelete?: () => void;
    onTargetDelete?: () => void;
    onClose?: () => void;
    onCancel?: () => void;
    onReverse?: () => void;
}

/** GoCharting's chart store (config.charts.<id>.objects holds the drawings), or null. */
export function chartStore(): any {
    try {
        const list = (window as any).rootReduxStore?.getState?.()?.chartComponentList;
        const first = list ? list[0] ?? Object.values(list)[0] : null;
        return (first as any)?.store?.dispatch ? (first as any).store : null;
    } catch {
        return null;
    }
}

const level = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

/**
 * Give an adapter's line GoCharting's bracket buttons and our handlers. GoCharting counts a
 * bracket's ticks from `info.stopPrice`, which the adapter leaves at 0 for a position, so it is
 * set to the line's price.
 */
/** Whether a drawing (e.g. an order line's _objectId()) is still in the chart store; null when the store is out of reach. */
export function drawingExists(id: string): boolean | null {
    const store = chartStore();
    if (!store) return null;
    try {
        const charts = store.getState()?.config?.charts || {};
        return Object.values(charts).some((c: any) => Boolean(c?.objects?.[id]));
    } catch {
        return null;
    }
}

/**
 * Get GoCharting to paint order and position lines drawn from code: its trading-line layer
 * repaints on pointer moves, not on ticks, so a line drawn while the pointer is elsewhere stays
 * unpainted until the person moves over the chart. Sends one pointer move and a leave to the
 * chart pane, only when the real pointer is not on the chart (its crosshair isn't moved).
 */
export function nudgeTradingLines(): void {
    try {
        const host = document.getElementById('gochart');
        if (!host || host.matches(':hover')) return;
        const r = host.getBoundingClientRect();
        const pane = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!pane || !host.contains(pane)) return;
        const at = { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
        pane.dispatchEvent(new PointerEvent('pointermove', at));
        pane.dispatchEvent(new MouseEvent('mousemove', at));
        pane.dispatchEvent(new PointerEvent('pointerleave', { ...at, bubbles: false }));
        pane.dispatchEvent(new MouseEvent('mouseleave', { ...at, bubbles: false }));
        pane.dispatchEvent(new MouseEvent('mouseout', at));
    } catch {
        /* painted on the next real pointer move */
    }
}

export function patchBracket(line: any, price: number, opts: BracketOptions): boolean {
    const store = chartStore();
    const id = typeof line?._objectId === 'function' ? line._objectId() : null;
    if (!store || !id) return false;
    try {
        const charts = store.getState()?.config?.charts || {};
        const chartId = Object.keys(charts).find((key) => charts[key]?.objects?.[id]);
        if (!chartId) return false;
        const drawing = charts[chartId].objects[id];
        const sl = level(opts.stopLoss) ?? 0;
        const tp = level(opts.takeProfit) ?? 0;
        let last: BracketLevels = { price, stopLoss: level(sl), takeProfit: level(tp) };
        const prior = drawing.options?.info || {};
        const size = Math.abs(Number(prior.size) || Number(opts.quantity) || 1);
        const info = {
            ...prior,
            // a position's side is read from the sign of its size
            ...(drawing.options?.type === 'position' ? { size: opts.side === 'BUY' ? size : -size } : {}),
            side: opts.side === 'BUY' ? 'buy' : 'sell',
            stopPrice: price,
            stopLoss: sl,
            takeProfit: tp,
            showStopLossButton: true,
            showTakeProfitButton: true,
        };
        const callback = (_info: any, shape: any) => {
            const now: BracketLevels = { price: level(shape?.y) ?? last.price, stopLoss: level(shape?.stopLoss), takeProfit: level(shape?.takeProfit) };
            const moved: Partial<BracketLevels> = {};
            if (now.price !== last.price) moved.price = now.price;
            if (now.stopLoss !== last.stopLoss) moved.stopLoss = now.stopLoss;
            if (now.takeProfit !== last.takeProfit) moved.takeProfit = now.takeProfit;
            last = now;
            if (Object.keys(moved).length) opts.onMove?.(moved, now);
        };
        const run = (fn?: () => void) => () => {
            try {
                fn?.();
            } catch (err) {
                console.error('GoCharting bracket handler failed', err);
            }
        };
        store.dispatch({
            type: 'UPDATE_DRAWING',
            payload: {
                chartId,
                drawing: {
                    ...drawing,
                    shape: { ...(drawing.shape || {}), y: price, stopLoss: sl, takeProfit: tp },
                    options: {
                        ...drawing.options,
                        info,
                        callback,
                        onSLDelete: run(opts.onStopDelete),
                        onTPDelete: run(opts.onTargetDelete),
                        ...(opts.onClose ? { onClosePosition: run(opts.onClose) } : {}),
                        ...(opts.onCancel ? { onDelete: run(opts.onCancel) } : {}),
                        ...(opts.onReverse ? { onReversePosition: run(opts.onReverse) } : {}),
                    },
                },
            },
        });
        return true;
    } catch (err) {
        console.warn('GoCharting: SL / TP buttons not added to the line', err);
        return false;
    }
}

export class OverlayLayer {
    private hub: ChartHub;
    readonly name: string;
    private ids: string[] = [];
    private handles: Handle[] = [];
    /** Shapes drawn by commit(), by what was asked for. */
    private keyed = new Map<string, Drawn>();
    /** Between begin() and commit(): what is asked for, not yet drawn. */
    private plan: Map<string, () => Drawn | null> | null = null;

    constructor(hub: ChartHub, name: string) {
        this.hub = hub;
        this.name = name;
    }

    get size(): number {
        return this.ids.length + this.handles.length + this.keyed.size;
    }

    /** Collect the shapes asked for from here on; commit() draws the difference. */
    begin(): void {
        this.plan = new Map();
    }

    /**
     * Make the chart show exactly what was asked for since begin(): shapes no longer wanted are
     * removed, new ones drawn, unchanged ones left alone. Works in SLICE_MS slices; stops (and
     * resolves false) as soon as `stale()` says a newer redraw has started.
     */
    async commit(stale: () => boolean = () => false): Promise<boolean> {
        const plan = this.plan || new Map<string, () => Drawn | null>();
        this.plan = null;
        let sliceStart = Date.now();
        const yieldIfDue = async (): Promise<boolean> => {
            if (Date.now() - sliceStart < SLICE_MS) return !stale();
            await new Promise((resolve) => setTimeout(resolve, 0));
            sliceStart = Date.now();
            return !stale();
        };
        if (stale()) return false;
        for (const [key, drawn] of Array.from(this.keyed)) {
            const alive = this.alive(drawn);
            if (plan.has(key) && alive) continue;
            if (alive) this.removeDrawn(drawn);
            this.keyed.delete(key);
            if (!(await yieldIfDue())) return false;
        }
        for (const [key, draw] of plan) {
            if (this.keyed.has(key)) continue;
            const drawn = draw();
            if (drawn) this.keyed.set(key, drawn);
            if (!(await yieldIfDue())) return false;
        }
        return true;
    }

    /** The id of the last line drawn by position(), order() or bracket(), when it has one. */
    lastHandleId(): string | null {
        try {
            const id = (this.handles.at(-1) as any)?._objectId?.();
            return typeof id === 'string' ? id : null;
        } catch {
            return null;
        }
    }

    /** Still on the chart (the person can delete a shape; GoCharting drops some on a symbol change). */
    private alive(drawn: Drawn): boolean {
        if (!drawn.id) return true;
        try {
            return Boolean(this.hub.api()?.getShapeById(drawn.id));
        } catch {
            return false;
        }
    }

    private removeDrawn(drawn: Drawn): void {
        try {
            if (drawn.id) this.hub.api()?.removeEntity(drawn.id);
            drawn.handle?.remove();
        } catch {
            /* already gone */
        }
    }

    private create(input: Record<string, any>): string | null {
        if (this.plan) {
            const key = JSON.stringify(input);
            this.plan.set(key, () => {
                const id = this.createNow(input, false);
                return id ? { id } : null;
            });
            return key;
        }
        return this.createNow(input, true);
    }

    private createNow(input: Record<string, any>, track: boolean): string | null {
        const api = this.hub.api();
        if (!api) return null;
        try {
            const id = api.createShape({ ...input, visible: true, options: { ...(input.options || {}), nm: { layer: this.name, session: this.hub.session } } });
            if (id && track) this.ids.push(String(id));
            return id ? String(id) : null;
        } catch (err) {
            console.warn(`GoCharting overlay ${this.name}: ${input.name} not drawn`, err);
            return null;
        }
    }

    private appearance(style: LineStyle): Record<string, any> {
        return {
            strokeStyle: style.color,
            lineWidth: style.width ?? 1,
            lineDash: style.dash ?? 'Solid',
            text: style.text ?? '',
            labelStyle: style.textColor ?? style.color,
            fontSize: 11,
            textPosition: style.textAt ?? 'Right',
            ...(style.textSide ? { textYPosition: style.textSide } : {}),
            lock: true,
            measure: false,
            showMidPoint: false,
        };
    }

    /** A segment between two points. */
    line(p1: Point, p2: Point, style: LineStyle): string | null {
        if (![p1.time, p1.price, p2.time, p2.price].every(ok)) return null;
        return this.create({ name: 'Line', shape: { p1: { x: p1.time * 1000, y: p1.price }, p2: { x: p2.time * 1000, y: p2.price } }, appearance: this.appearance(style) });
    }

    /**
     * A path through `points` as one shape (GoCharting's Polyline): far cheaper than a line per
     * leg. GoCharting keeps its points as p1…pN (a `points` array is stored but never drawn).
     */
    polyline(points: Point[], style: LineStyle): string | null {
        const pts = (points || []).filter((p) => p && ok(p.time) && ok(p.price));
        if (pts.length < 2) return null;
        if (pts.length === 2) return this.line(pts[0], pts[1], style);
        const shape = Object.fromEntries(pts.map((p, i) => [`p${i + 1}`, { x: p.time * 1000, y: p.price }]));
        return this.create({ name: 'Polyline', shape, appearance: this.appearance(style) });
    }

    /** A level from `from` to `to` (seconds); without `to`, a ray to the right. */
    level(price: number, from: number, to: number | null, style: LineStyle): string | null {
        if (!ok(price) || !ok(from)) return null;
        if (to !== null && ok(to) && to > from) return this.line({ time: from, price }, { time: to, price }, style);
        return this.create({ name: 'Horizontal Ray', shape: { x: from * 1000, y: price }, appearance: this.appearance(style) });
    }

    /** A full-height vertical line at a time (seconds), its text along it. */
    vline(time: number, style: LineStyle): string | null {
        if (!ok(time)) return null;
        return this.create({ name: 'Vertical Line', shape: { x: time * 1000 }, appearance: this.appearance(style) });
    }

    /** A full-width horizontal line. */
    hline(price: number, style: LineStyle): string | null {
        if (!ok(price)) return null;
        return this.create({ name: 'Horizontal Line', shape: { y: price }, appearance: this.appearance(style) });
    }

    box(p1: Point, p2: Point, fill: string, stroke: string, text = ''): string | null {
        if (![p1.time, p1.price, p2.time, p2.price].every(ok)) return null;
        return this.create({
            name: 'Rectangle',
            shape: { p1: { x: p1.time * 1000, y: p1.price }, p2: { x: p2.time * 1000, y: p2.price } },
            appearance: { fillStyle: fill, strokeStyle: stroke, lineWidth: 1, text, labelStyle: stroke, fontSize: 11, lock: true },
        });
    }

    label(at: Point, text: string, color: string, fontSize = 11): string | null {
        if (!ok(at.time) || !ok(at.price) || !text) return null;
        return this.create({ name: 'Text', shape: { x: at.time * 1000, y: at.price }, appearance: textAppearance({ text, labelStyle: color, fontSize, lock: true }) });
    }

    /** A buy/sell arrow at a bar (GoCharting's execution shape; not saved in the layout). */
    arrow(time: number, price: number, direction: 'buy' | 'sell', text = '', tooltip = ''): void {
        if (!ok(time) || !ok(price)) return;
        const make = (): Handle | null => {
            const api = this.hub.api();
            if (!api) return null;
            try {
                let shape = api.createExecutionShape().setTime(Math.floor(time)).setPrice(price).setDirection(direction);
                if (text) shape = shape.setText(text);
                if (tooltip && typeof shape.setTooltip === 'function') shape = shape.setTooltip(tooltip);
                return shape;
            } catch (err) {
                console.warn(`GoCharting overlay ${this.name}: arrow not drawn`, err);
                return null;
            }
        };
        if (this.plan) {
            this.plan.set(`arrow:${JSON.stringify([time, price, direction, text, tooltip])}`, () => {
                const handle = make();
                return handle ? { handle } : null;
            });
            return;
        }
        const handle = make();
        if (handle) this.handles.push(handle);
    }

    /** A position line (P&L tag on the price axis); `onClose` adds GoCharting's close button. */
    position(price: number, text: string, quantity: string, tooltip = '', onClose?: () => void): void {
        const api = this.hub.api();
        if (!api || !ok(price)) return;
        try {
            let line = api.createPositionLine().setPrice(price).setText(text).setQuantity(quantity);
            if (tooltip) line = line.setTooltip(tooltip);
            if (onClose) line = line.onClose(onClose);
            this.handles.push(line);
        } catch (err) {
            console.warn(`GoCharting overlay ${this.name}: position line not drawn`, err);
        }
    }

    /** A working-order line; `onCancel` adds GoCharting's cancel button. */
    order(price: number, text: string, quantity: string, tooltip = '', onCancel?: () => void): void {
        const api = this.hub.api();
        if (!api || !ok(price)) return;
        try {
            let line = api.createOrderLine().setPrice(price).setText(text).setQuantity(quantity);
            if (tooltip) line = line.setTooltip(tooltip);
            if (onCancel) line = line.onCancel(onCancel);
            this.handles.push(line);
        } catch (err) {
            console.warn(`GoCharting overlay ${this.name}: order line not drawn`, err);
        }
    }

    /**
     * A position (or working-order) line with GoCharting's own SL and TP buttons: drag one off
     * the line to set a stop or target, drag it again to move it, its × to clear it. An order
     * line can also be dragged to move its price. Resolves the adapter's line and patches its
     * drawing in the chart store (the adapter has no setter for brackets); returns false when
     * that store is out of reach, so the caller can draw plain level lines instead.
     */
    bracket(kind: 'position' | 'order', price: number, opts: BracketOptions): boolean {
        const api = this.hub.api();
        if (!api || !ok(price)) return false;
        let line: any;
        try {
            line = (kind === 'position' ? api.createPositionLine() : api.createOrderLine()).setPrice(price).setText(opts.text).setQuantity(opts.quantity);
            if (opts.tooltip) line = line.setTooltip(opts.tooltip);
            if (kind === 'position' && opts.onClose) line = line.onClose(opts.onClose);
            if (kind === 'order' && opts.onCancel) line = line.onCancel(opts.onCancel);
            if (opts.onReverse && typeof line.onReverse === 'function') line = line.onReverse(opts.onReverse);
            this.handles.push(line);
        } catch (err) {
            console.warn(`GoCharting overlay ${this.name}: ${kind} line not drawn`, err);
            return false;
        }
        return patchBracket(line, price, opts);
    }

    /**
     * Are this layer's position / order lines still on the chart? GoCharting drops them while
     * it restores its saved layout just after start, so a redraw that found nothing changed
     * would otherwise leave them gone.
     */
    linesAlive(): boolean {
        const store = chartStore();
        if (!store) return true;
        try {
            const charts = store.getState()?.config?.charts || {};
            return this.handles.every((handle: any) => {
                const id = typeof handle?._objectId === 'function' ? handle._objectId() : null;
                return !id || Object.values(charts).some((chart: any) => chart?.objects?.[id]);
            });
        } catch {
            return true;
        }
    }

    /** Remove everything this layer drew. */
    clear(): void {
        const api = this.hub.api();
        for (const id of this.ids) {
            try {
                api?.removeEntity(id);
            } catch {
                /* removed by the person, or by GoCharting on a symbol change */
            }
        }
        for (const handle of this.handles) {
            try {
                handle.remove();
            } catch {
                /* already gone */
            }
        }
        for (const drawn of this.keyed.values()) this.removeDrawn(drawn);
        this.ids = [];
        this.handles = [];
        this.keyed.clear();
        this.plan = null;
    }
}
