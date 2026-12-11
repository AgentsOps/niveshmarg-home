/**
 * The frame for the page's own panels: a 48px icon rail on the right (GoCharting's left
 * drawing toolbar, mirrored) and one docked panel beside it. The chart container is narrowed
 * to make room, so GoCharting's autosize re-lays itself out; on a narrow window the panel
 * floats over the chart instead. Nothing is added inside GoCharting's own DOM.
 * Panels marked `bottom` sit at the foot of the rail, after it the rail actions: buttons that
 * do something at once and open no panel.
 */
import type { ChartHub } from '../hub';
import { fill, h, icon } from './dom';
import { ICONS } from './icons';

export const RAIL_WIDTH = 48;
export const DOCK_WIDTH = 340;
const DOCK_MIN_CHART = 560; // narrower than this beside the panel: the panel floats instead
const STORE_KEY = 'gcx.panel';

export interface PanelHead {
    setSub(text: string): void;
    setActions(...nodes: Node[]): void;
}

export interface Panel {
    id: string;
    title: string;
    icon: string;
    /** No padding: the panel lays out its own scroll areas (the chat). */
    flush?: boolean;
    /** At the foot of the rail instead of with the tools. */
    bottom?: boolean;
    /** Built once, on first open. */
    mount(body: HTMLElement, head: PanelHead): void;
    show?(): void;
    hide?(): void;
}

/** A rail button that opens no panel: it acts when clicked. */
export interface RailAction {
    id: string;
    title: string;
    icon: string;
    run(): void;
}

export class Shell {
    root: HTMLElement;
    private hub: ChartHub;
    private panels: Panel[];
    private rail: HTMLElement;
    private dock: HTMLElement;
    private title: HTMLElement;
    private sub: HTMLElement;
    private actions: HTMLElement;
    private bodies = new Map<string, HTMLElement>();
    private buttons = new Map<string, HTMLButtonElement>();
    private dots = new Map<string, HTMLElement>();
    private openId: string | null = null;
    private subs = new Map<string, string>();
    private actionNodes = new Map<string, Node[]>();
    private toastEl: HTMLElement | null = null;
    private toastTimer: ReturnType<typeof setTimeout> | null = null;
    private onResize = () => this.layout();

    constructor(hub: ChartHub, panels: Panel[], actions: RailAction[] = []) {
        this.hub = hub;
        this.panels = panels;
        this.rail = h('nav', { class: 'gcx-rail', 'aria-label': 'Niveshmarg tools' });
        this.title = h('h3', { class: 'gcx-dock-title' });
        this.sub = h('span', { class: 'gcx-dock-sub' });
        this.actions = h('div', { class: 'gcx-row', style: { gap: '2px' } });
        const closeBtn = h('button', { class: 'gcx-icon-btn', type: 'button', title: 'Close panel', 'aria-label': 'Close panel', onClick: () => this.close() }, icon(ICONS.close, 16));
        this.dock = h('aside', { class: 'gcx-dock', hidden: true, role: 'complementary' },
            h('header', { class: 'gcx-dock-head' }, this.title, this.sub, this.actions, closeBtn));
        this.root = h('div', { class: 'gcx-root', 'data-gcx-theme': hub.theme }, this.dock, this.rail);

        const top = panels.filter((p) => !p.bottom);
        const foot = panels.filter((p) => p.bottom);
        [...top, ...foot].forEach((panel, i) => {
            if (i === 1 && top.length > 1) this.rail.appendChild(h('div', { class: 'gcx-rail-sep' }));
            if (i === top.length) this.rail.appendChild(h('div', { class: 'gcx-rail-fill' }));
            const dot = h('span', { class: 'gcx-rail-dot', hidden: true });
            const btn = h('button', {
                class: 'gcx-rail-btn',
                type: 'button',
                title: panel.title,
                'aria-label': panel.title,
                'aria-pressed': 'false',
                dataset: { panel: panel.id },
                onClick: () => this.toggle(panel.id),
            }, icon(ICONS[panel.icon] || ICONS.spark, 20), dot);
            this.buttons.set(panel.id, btn);
            this.dots.set(panel.id, dot);
            this.rail.appendChild(btn);
        });
        if (actions.length && !foot.length) this.rail.appendChild(h('div', { class: 'gcx-rail-fill' }));
        for (const action of actions) {
            this.rail.appendChild(h('button', {
                class: 'gcx-rail-btn',
                type: 'button',
                title: action.title,
                'aria-label': action.title,
                dataset: { action: action.id },
                onClick: () => action.run(),
            }, icon(ICONS[action.icon] || ICONS.spark, 20)));
        }

        hub.on('theme', (theme) => this.root.setAttribute('data-gcx-theme', theme));
        window.addEventListener('resize', this.onResize);
        // Typing in a panel (Nimo, the ticket) must not reach GoCharting's keyboard shortcuts,
        // which listen on the document (a letter opens its symbol search)
        for (const type of ['keydown', 'keyup', 'keypress']) {
            this.root.addEventListener(type, (e) => {
                if (type === 'keydown' && (e as KeyboardEvent).key === 'Escape' && this.openId) this.close();
                e.stopPropagation();
            });
        }
    }

    attach(): void {
        document.body.appendChild(this.root);
        this.layout();
        let saved: string | null = null;
        try {
            saved = localStorage.getItem(STORE_KEY);
        } catch {
            saved = null;
        }
        if (saved && this.panels.some((p) => p.id === saved)) this.open(saved);
    }

    private floating(): boolean {
        return window.innerWidth - RAIL_WIDTH - DOCK_WIDTH < DOCK_MIN_CHART;
    }

    /** Narrow the chart for the rail (and the docked panel). */
    layout(): void {
        const chart = document.getElementById('gochart');
        const floating = this.floating();
        this.dock.classList.toggle('is-floating', floating);
        if (chart) chart.style.right = `${RAIL_WIDTH + (this.openId && !floating ? DOCK_WIDTH : 0)}px`;
        // The status line spans the chart's width
        for (const id of ['gochart-status']) {
            const el = document.getElementById(id);
            if (el) el.style.right = `${RAIL_WIDTH + (this.openId && !floating ? DOCK_WIDTH : 0)}px`;
        }
    }

    toggle(id: string): void {
        if (this.openId === id) this.close();
        else this.open(id);
    }

    open(id: string): void {
        const panel = this.panels.find((p) => p.id === id);
        if (!panel) return;
        if (this.openId && this.openId !== id) this.hidePanel(this.openId);
        let body = this.bodies.get(id);
        if (!body) {
            body = h('div', { class: panel.flush ? 'gcx-dock-body is-flush' : 'gcx-dock-body', dataset: { panel: id } });
            this.bodies.set(id, body);
            this.dock.appendChild(body);
            const head: PanelHead = {
                setSub: (text) => {
                    this.subs.set(id, text);
                    if (this.openId === id) this.sub.textContent = text;
                },
                setActions: (...nodes) => {
                    this.actionNodes.set(id, nodes);
                    if (this.openId === id) fill(this.actions, nodes);
                },
            };
            try {
                panel.mount(body, head);
            } catch (err) {
                console.error(`Panel ${id} failed to start`, err);
                fill(body, h('div', { class: 'gcx-note is-error' }, `This panel could not start: ${String((err as any)?.message || err)}`));
            }
        }
        for (const [key, el] of this.bodies) el.hidden = key !== id;
        this.openId = id;
        this.title.textContent = panel.title;
        this.sub.textContent = this.subs.get(id) || '';
        fill(this.actions, this.actionNodes.get(id) || []);
        this.dock.hidden = false;
        for (const [key, btn] of this.buttons) {
            btn.classList.toggle('is-active', key === id);
            btn.setAttribute('aria-pressed', String(key === id));
        }
        try {
            localStorage.setItem(STORE_KEY, id);
        } catch {
            /* private mode */
        }
        this.layout();
        panel.show?.();
    }

    private hidePanel(id: string): void {
        this.panels.find((p) => p.id === id)?.hide?.();
    }

    close(): void {
        if (!this.openId) return;
        this.hidePanel(this.openId);
        this.openId = null;
        this.dock.hidden = true;
        for (const btn of this.buttons.values()) {
            btn.classList.remove('is-active');
            btn.setAttribute('aria-pressed', 'false');
        }
        try {
            localStorage.removeItem(STORE_KEY);
        } catch {
            /* private mode */
        }
        this.layout();
    }

    /** Take the rail and panel off the page (the page is going away). */
    destroy(): void {
        window.removeEventListener('resize', this.onResize);
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.root.remove();
    }

    get current(): string | null {
        return this.openId;
    }

    /** A dot on a rail button: 'accent' | 'up' | 'down', or null to hide it. */
    /** A short message at the bottom of the chart, GoCharting-style; replaces the previous one. */
    toast(message: string, tone: 'up' | 'down' | 'info' = 'info', ms = 6000): void {
        if (this.toastTimer) clearTimeout(this.toastTimer);
        this.toastEl?.remove();
        const el = h('div', { class: `gcx-toast is-${tone}`, role: tone === 'down' ? 'alert' : 'status' },
            h('span', { class: 'gcx-toast-dot' }), h('span', {}, message),
            h('button', { class: 'gcx-icon-btn', type: 'button', title: 'Dismiss', 'aria-label': 'Dismiss', onClick: () => el.remove() }, icon(ICONS.close, 14)));
        // Centred over the chart, not the window, so an open panel doesn't cover it
        const chart = document.getElementById('gochart')?.getBoundingClientRect();
        if (chart && chart.width > 0) el.style.left = `${Math.round(chart.left + chart.width / 2)}px`;
        this.toastEl = el;
        this.root.appendChild(el);
        this.toastTimer = setTimeout(() => el.remove(), ms);
    }

    setDot(id: string, tone: 'accent' | 'up' | 'down' | null): void {
        const dot = this.dots.get(id);
        if (!dot) return;
        dot.hidden = !tone;
        dot.className = `gcx-rail-dot${tone === 'up' ? ' is-up' : tone === 'down' ? ' is-down' : ''}`;
    }
}
