/**
 * A small element builder for the GoCharting page's panels. Text always goes in as text nodes
 * (never markup), so values from the server or the assistant cannot inject HTML.
 */

export type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, any> | null | undefined;

function append(parent: Node, child: Child): void {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) {
        child.forEach((c) => append(parent, c));
        return;
    }
    parent.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
}

/** `h('button', { class: 'gcx-btn', onClick: fn, title: 'Close' }, 'Close')` */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props, ...children: Child[]): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
        if (value === null || value === undefined || value === false) continue;
        if (key === 'class' || key === 'className') el.className = String(value);
        else if (key === 'text') el.textContent = String(value);
        else if (key === 'style' && typeof value === 'object') Object.assign(el.style, value);
        else if (key === 'dataset' && typeof value === 'object') Object.assign(el.dataset, value);
        else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
        else if (key in el && typeof value !== 'string') (el as any)[key] = value;
        else el.setAttribute(key, value === true ? '' : String(value));
    }
    children.forEach((c) => append(el, c));
    return el;
}

/** Replace an element's children. */
export function fill(el: Element, ...children: Child[]): void {
    while (el.firstChild) el.removeChild(el.firstChild);
    children.forEach((c) => append(el, c));
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** An outline icon from constant path data (24-unit box). */
export function icon(paths: string[], size = 20): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.6');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const d of paths) {
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', d);
        svg.appendChild(path);
    }
    return svg;
}

/** A small line chart (equity curve) drawn as SVG from numbers; no axes. */
export function sparkline(values: number[], width: number, height: number, color: string): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', String(height));
    svg.setAttribute('preserveAspectRatio', 'none');
    if (values.length < 2) return svg;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => `${((i / (values.length - 1)) * width).toFixed(1)},${(height - 2 - ((v - min) / span) * (height - 4)).toFixed(1)}`);
    const line = document.createElementNS(SVG_NS, 'polyline');
    line.setAttribute('points', pts.join(' '));
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', '1.5');
    line.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.appendChild(line);
    return svg;
}

/**
 * A ring filled clockwise from 12 o'clock to `pct` (0–100) in `color` over a faint track, with
 * an optional label in the middle.
 */
export function donut(pct: number, size: number, stroke: number, color: string, label?: string): SVGSVGElement {
    const value = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const filled = (value / 100) * c;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('class', 'gcx-donut');
    const ring = (stroke_: string, dash?: string) => {
        const el = document.createElementNS(SVG_NS, 'circle');
        el.setAttribute('cx', String(size / 2));
        el.setAttribute('cy', String(size / 2));
        el.setAttribute('r', String(r));
        el.setAttribute('fill', 'none');
        el.setAttribute('stroke', stroke_);
        el.setAttribute('stroke-width', String(stroke));
        if (dash) {
            el.setAttribute('stroke-dasharray', dash);
            el.setAttribute('transform', `rotate(-90 ${size / 2} ${size / 2})`);
        }
        svg.appendChild(el);
    };
    ring('var(--gcx-divider)');
    if (filled > 0) ring(color, `${filled.toFixed(2)} ${(c - filled).toFixed(2)}`);
    if (label) {
        const text = document.createElementNS(SVG_NS, 'text');
        text.setAttribute('x', '50%');
        text.setAttribute('y', '50%');
        text.setAttribute('dominant-baseline', 'central');
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('class', 'gcx-donut-label');
        text.textContent = label;
        svg.appendChild(text);
    }
    return svg;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const num = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};

/** Decimal places for prices from the instrument's tick size (2 when unknown). */
export function priceDecimals(tickSize: number | null | undefined): number {
    if (!isNum(tickSize) || tickSize <= 0) return 2;
    return Math.min(6, Math.max(2, Math.ceil(-Math.log10(tickSize) - 1e-9)));
}

export const fmt = {
    price(v: unknown, decimals = 2): string {
        const n = num(v);
        return n === null ? '—' : n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    },
    money(v: unknown, symbol = '', signed = true): string {
        const n = num(v);
        if (n === null) return '—';
        const body = `${symbol}${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        if (!signed) return n < 0 ? `-${body}` : body;
        return n > 0 ? `+${body}` : n < 0 ? `−${body}` : body;
    },
    pct(v: unknown, digits = 1): string {
        const n = num(v);
        return n === null ? '—' : `${n.toFixed(digits)}%`;
    },
    /** Epoch seconds as "26 Nov, 13:05" in the browser's time zone. */
    time(sec: unknown): string {
        const n = num(sec);
        if (n === null) return '—';
        return new Date(n * 1000).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
    },
    qty(v: unknown): string {
        const n = num(v);
        return n === null ? '—' : n.toLocaleString('en-IN', { maximumFractionDigits: 4 });
    },
};

/** "up" / "down" / "" class suffix for a signed number. */
export function tone(v: unknown): string {
    const n = num(v);
    return n === null || n === 0 ? '' : n > 0 ? 'gcx-up' : 'gcx-down';
}
