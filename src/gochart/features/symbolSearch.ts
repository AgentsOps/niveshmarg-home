/**
 * Symbol search for the GoCharting page: a popup in GoCharting's style, centred over a dimmed
 * page, with a search box, tabs by asset class (All, Stocks, ETFs, Indices, Crypto: only those
 * the app has instruments for; here Crypto and Metals), one row per instrument (marks, symbol, name,
 * venue) and a key hint row. Results come from /api/gochart/symbols (best match first). With an empty box it
 * lists the symbols picked lately, the chart workspace's watchlists (this browser's) and the
 * top instruments of the tab (the API without text). A pick switches the chart with setSymbol and keeps the
 * interval; the hub then moves the panels and the URL.
 *
 * GoCharting's own search box (top left) and the legend's symbol button open this popup
 * instead of GoCharting's plain dropdown, and so does typing a letter or digit on the chart,
 * or Ctrl / ⌘ + K.
 */
import type { ChartHub } from '../hub';
import { fill, h, icon } from '../ui/dom';
import { ICONS } from '../ui/icons';

export interface SearchRow {
    canonicalId: string;
    symbol: string;
    name: string;
    venue: string;
    venueName: string;
    assetClass: string;
    kind: string;
    tickSize: number | null;
}

export interface SearchTab {
    key: string;
    label: string;
}

/** Every tab the API can filter by ('' is All), in order. */
export const SEARCH_TABS: SearchTab[] = [
    { key: '', label: 'All' },
    { key: 'stocks', label: 'Stocks' },
    { key: 'etf', label: 'ETFs' },
    { key: 'index', label: 'Indices' },
    { key: 'crypto', label: 'Crypto' },
    { key: 'metals', label: 'Metals' },
    { key: 'futures', label: 'Futures' },
    { key: 'options', label: 'Options' },
];
const DEFAULT_KINDS = ['crypto', 'metals'];
const TAB_OF_CLASS: Record<string, string> = { EQUITY: 'stocks', ETF: 'etf', INDEX: 'index', CRYPTO: 'crypto', METAL: 'metals', FUTURES: 'futures', OPTIONS: 'options' };

export const RECENT_KEY = 'gcx.symbolSearch.recent';
/** Where edge's chart workspace keeps this browser's watchlists (read the same way here). */
export const WATCHLIST_KEY = 'chart.watchlists';
export const MAX_WATCHLIST = 20;
export const MAX_RECENT = 8;
export const SEARCH_LIMIT = 50;
const DEBOUNCE_MS = 150;

/** All, then the tabs that have instruments (`kinds` from the API; Crypto and Metals until it answers). */
export function visibleTabs(kinds?: string[] | null): SearchTab[] {
    const keep = new Set(kinds && kinds.length ? kinds : DEFAULT_KINDS);
    return SEARCH_TABS.filter((t) => !t.key || keep.has(t.key));
}

/** Whether a row belongs in a tab ('' is All). */
export function inTab(row: SearchRow, tabKey: string): boolean {
    return !tabKey || TAB_OF_CLASS[String(row.assetClass || '').toUpperCase()] === tabKey;
}

/** The asset class a canonical id's suffix tells ("-INDEX", "-CRYPTO"), else '' (an -EQ may be an ETF). */
function classFromId(canonicalId: string): string {
    const suffix = canonicalId.split('-').pop()?.toUpperCase() || '';
    return suffix === 'INDEX' || suffix === 'CRYPTO' ? suffix : '';
}

/**
 * The instruments of the chart workspace's watchlists (its saved {watchlists: [{items}]}), every
 * list in order, without repeats, at most MAX_WATCHLIST.
 */
export function watchlistRows(saved: unknown): SearchRow[] {
    const lists = (saved as any)?.watchlists;
    if (!Array.isArray(lists)) return [];
    const seen = new Set<string>();
    const rows: SearchRow[] = [];
    for (const list of lists) {
        for (const row of parseRows(Array.isArray(list?.items) ? list.items : [])) {
            if (seen.has(row.canonicalId) || rows.length >= MAX_WATCHLIST) continue;
            seen.add(row.canonicalId);
            rows.push(row);
        }
    }
    return rows;
}

export interface SearchSection {
    label: string;
    /** Index of the section's first row in the flat list. */
    start: number;
}

/** Recent, Watchlist and Top instruments as one list (a row only once, only the tab's) and where each starts. */
export function defaultRows(tabKey: string, groups: [string, SearchRow[]][]): { rows: SearchRow[]; sections: SearchSection[] } {
    const seen = new Set<string>();
    const rows: SearchRow[] = [];
    const sections: SearchSection[] = [];
    for (const [label, list] of groups) {
        const start = rows.length;
        for (const row of list) {
            if (!inTab(row, tabKey) || seen.has(row.canonicalId)) continue;
            seen.add(row.canonicalId);
            rows.push(row);
        }
        if (rows.length > start) sections.push({ label, start });
    }
    return { rows, sections };
}

/** The API's results (or saved recents) as rows; anything without a canonical id is dropped. */
export function parseRows(results: unknown): SearchRow[] {
    if (!Array.isArray(results)) return [];
    const rows: SearchRow[] = [];
    for (const r of results as any[]) {
        const canonicalId = String(r?.canonical_id ?? r?.canonicalId ?? '').trim();
        if (!canonicalId) continue;
        const tick = Number(r?.tick_size ?? r?.tickSize);
        rows.push({
            canonicalId,
            symbol: String(r?.symbol || canonicalId.split(':').pop() || ''),
            name: String(r?.name || ''),
            venue: String(r?.venue || canonicalId.split(':')[0] || ''),
            venueName: String(r?.venue_name ?? r?.venueName ?? r?.venue ?? ''),
            assetClass: String(r?.asset_class ?? r?.assetClass ?? '') || classFromId(canonicalId),
            kind: String(r?.kind || ''),
            tickSize: Number.isFinite(tick) && tick > 0 ? tick : null,
        });
    }
    return rows;
}

/** The recent list with `row` first, without a repeat, at most MAX_RECENT long. */
export function withRecent(list: SearchRow[], row: SearchRow): SearchRow[] {
    return [row, ...list.filter((r) => r.canonicalId !== row.canonicalId)].slice(0, MAX_RECENT);
}

/** The next index in a list of `count`, wrapping round; -1 when the list is empty. */
export function moveIndex(index: number, delta: number, count: number): number {
    if (count <= 0) return -1;
    if (index < 0) return delta < 0 ? count - 1 : 0;
    return (((index + delta) % count) + count) % count;
}

export type SearchAction = 'down' | 'up' | 'next-tab' | 'prev-tab' | 'select' | 'close' | null;

/** What a key does inside the popup (the hint row lists them). */
export function searchKeyAction(key: string): SearchAction {
    switch (key) {
        case 'ArrowDown':
            return 'down';
        case 'ArrowUp':
            return 'up';
        case 'ArrowRight':
            return 'next-tab';
        case 'ArrowLeft':
            return 'prev-tab';
        case 'Enter':
            return 'select';
        case 'Escape':
            return 'close';
        default:
            return null;
    }
}

function isEditable(target: any): boolean {
    if (!target) return false;
    const tag = String(target.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.isContentEditable);
}

/**
 * The text a key pressed on the page starts a search with: the letter or digit typed on the
 * chart, '' for Ctrl / ⌘ + K, null for anything else (a modifier, a field in focus, other keys).
 */
export function opensOnKey(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; target?: any }): string | null {
    if (isEditable(e.target)) return null;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key).toLowerCase() === 'k') return '';
    if (e.ctrlKey || e.metaKey || e.altKey) return null;
    return /^[a-z0-9]$/i.test(String(e.key)) ? String(e.key) : null;
}

/** A row's description: its name (unless it only repeats the symbol) and its kind, unless the name says it already. */
export function rowDescription(row: SearchRow): string {
    const name = row.name && row.name.toUpperCase() !== row.symbol.toUpperCase() ? row.name : '';
    const kind = row.kind && !name.toLowerCase().includes(row.kind.toLowerCase()) ? row.kind : '';
    return [name, kind].filter(Boolean).join(' · ');
}

/** The marks before a row's symbol: an initial on a colour from the symbol, and the market. */
export function marksFor(row: SearchRow): { initial: string; hue: number; region: 'IN' | 'USD' | 'INR' | '' } {
    const symbol = String(row.symbol || row.canonicalId).toUpperCase();
    const initial = (symbol.replace(/^[^A-Z]+/, '')[0] || symbol[0] || '?').toUpperCase();
    let hash = 0;
    for (const ch of symbol) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
    const venue = String(row.venue || '').toUpperCase();
    let region: 'IN' | 'USD' | 'INR' | '' = '';
    if (venue === 'NSE' || venue === 'BSE' || venue === 'MCX') region = 'IN';
    else if (/_?INR$/.test(symbol)) region = 'INR';
    else if (/USDT?$/.test(symbol)) region = 'USD';
    return { initial, hue: hash, region };
}

/** The market mark: India's flag for Indian venues, a ₹ or $ coin for crypto quoted in it. */
function regionMark(region: string): Node | null {
    if (region === 'IN') return h('span', { class: 'gcx-search-flag', title: 'India', 'aria-hidden': 'true' });
    if (region === 'USD' || region === 'INR') return h('span', { class: `gcx-search-coin is-${region.toLowerCase()}`, 'aria-hidden': 'true' }, region === 'USD' ? '$' : '₹');
    return null;
}

interface SearchOptions {
    fetchImpl?: typeof fetch;
    storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
    debounceMs?: number;
    notify?: (message: string, tone: 'up' | 'down' | 'info') => void;
}

export class SymbolSearch {
    tabs: SearchTab[] = visibleTabs();
    tab = 0;
    query = '';
    rows: SearchRow[] = [];
    active = 0;
    status: 'idle' | 'loading' | 'done' | 'error' = 'idle';
    error = '';
    recent: SearchRow[] = [];
    /** Section headings of an empty box's list (none for search results). */
    sections: SearchSection[] = [];
    /** Each tab's top instruments, loaded once per page. */
    top = new Map<string, SearchRow[]>();
    private topLoading = new Set<string>();

    private hub: ChartHub;
    private opts: SearchOptions;
    private el: HTMLElement | null = null;
    private input: HTMLInputElement | null = null;
    private clearBtn: HTMLButtonElement | null = null;
    private tabsEl: HTMLElement | null = null;
    private listEl: HTMLElement | null = null;
    private seq = 0;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private returnTo: HTMLElement | null = null;
    /** Removes the page listeners mountSymbolSearch added. */
    detachers: (() => void)[] = [];

    constructor(hub: ChartHub, opts: SearchOptions = {}) {
        this.hub = hub;
        this.opts = opts;
        this.recent = this.loadRecent();
    }

    get isOpen(): boolean {
        return Boolean(this.el && this.el.isConnected);
    }

    get tabKey(): string {
        return this.tabs[this.tab]?.key || '';
    }

    private get storage(): Pick<Storage, 'getItem' | 'setItem'> | null {
        if (this.opts.storage !== undefined) return this.opts.storage;
        try {
            return typeof localStorage === 'undefined' ? null : localStorage;
        } catch {
            return null;
        }
    }

    private loadRecent(): SearchRow[] {
        try {
            return parseRows(JSON.parse(this.storage?.getItem(RECENT_KEY) || '[]')).slice(0, MAX_RECENT);
        } catch {
            return [];
        }
    }

    private saveRecent(): void {
        try {
            this.storage?.setItem(RECENT_KEY, JSON.stringify(this.recent));
        } catch {
            /* private mode or full: the list lives for this page */
        }
    }

    /** The chart workspace's watchlists, read fresh (they change on /chart/). */
    watchlist(): SearchRow[] {
        try {
            return watchlistRows(JSON.parse(this.storage?.getItem(WATCHLIST_KEY) || 'null'));
        } catch {
            return [];
        }
    }

    /** An empty box: recents, watchlist and the tab's top instruments (loaded when not yet). */
    private showDefaults(keepActive = false): void {
        const key = this.tabKey;
        const { rows, sections } = defaultRows(key, [['Recent', this.recent], ['Watchlist', this.watchlist()], ['Top instruments', this.top.get(key) || []]]);
        this.rows = rows;
        this.sections = sections;
        this.active = rows.length ? (keepActive && this.active >= 0 && this.active < rows.length ? this.active : 0) : -1;
        this.status = this.top.has(key) ? 'done' : 'loading';
        this.render();
        if (!this.top.has(key)) void this.loadTop(key);
    }

    /** The top instruments of a tab (the API without text); shown if the box is still empty on that tab. */
    async loadTop(key: string): Promise<void> {
        if (this.topLoading.has(key)) return;
        this.topLoading.add(key);
        const params = new URLSearchParams({ limit: String(SEARCH_LIMIT) });
        if (key) params.set('type', key);
        try {
            const resp = await this.fetcher(`/api/gochart/symbols?${params}`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
            if (!resp.ok) throw new Error(`Top instruments failed (${resp.status})`);
            const data = await resp.json();
            if (Array.isArray(data?.kinds)) this.setTabs(visibleTabs(data.kinds));
            this.top.set(key, parseRows(data?.results));
        } catch (err: any) {
            console.warn('GoCharting top instruments failed:', err);
            if (this.isOpen && !this.query.trim() && this.tabKey === key) {
                this.status = 'error';
                this.error = String(err?.message || err || 'Top instruments failed');
                this.render();
            }
            return;
        } finally {
            this.topLoading.delete(key);
        }
        if (this.isOpen && !this.query.trim() && this.tabKey === key) this.showDefaults(true);
    }

    private get fetcher(): typeof fetch {
        return this.opts.fetchImpl || ((...args: Parameters<typeof fetch>) => fetch(...args));
    }

    /** Open the popup (focus in the search box), starting with `text` typed. */
    open(text = ''): void {
        if (!this.isOpen) {
            const active = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
            this.returnTo = active && !String(active.className || '').includes('ticker-search') ? active : null;
            this.tab = 0; // every search starts on All
            this.build();
        }
        this.setQuery(text, true);
        this.input?.focus();
    }

    /** Close the popup and remove the page listeners (the page is going away). */
    destroy(): void {
        this.close();
        this.detachers.forEach((off) => off());
        this.detachers = [];
    }

    close(): void {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        this.seq += 1; // an answer still on its way is dropped
        if (!this.el) return;
        this.el.remove();
        this.el = null;
        try {
            this.returnTo?.focus?.();
        } catch {
            /* the opener is gone */
        }
        this.returnTo = null;
    }

    /** The box's text changed: the defaults for an empty box, else search after a pause. */
    setQuery(text: string, now = false): void {
        this.query = String(text || '');
        if (this.input && this.input.value !== this.query) this.input.value = this.query;
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;
        if (!this.query.trim()) {
            this.seq += 1;
            this.error = '';
            this.showDefaults();
            return;
        }
        this.status = 'loading';
        this.render();
        const delay = now ? 0 : this.opts.debounceMs ?? DEBOUNCE_MS;
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.search();
        }, delay);
    }

    /** Ask the API for the box's text in the current tab; an answer overtaken by a newer search is dropped. */
    async search(): Promise<void> {
        const q = this.query.trim();
        if (!q) return;
        const seq = ++this.seq;
        const params = new URLSearchParams({ q, limit: String(SEARCH_LIMIT) });
        if (this.tabKey) params.set('type', this.tabKey);
        try {
            const resp = await this.fetcher(`/api/gochart/symbols?${params}`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
            if (!resp.ok) throw new Error(`Search failed (${resp.status})`);
            const data = await resp.json();
            if (seq !== this.seq) return;
            if (Array.isArray(data?.kinds)) this.setTabs(visibleTabs(data.kinds));
            this.rows = parseRows(data?.results);
            this.sections = [];
            this.active = this.rows.length ? 0 : -1;
            this.status = 'done';
            this.error = '';
        } catch (err: any) {
            if (seq !== this.seq) return;
            console.warn('GoCharting symbol search failed:', err);
            this.rows = [];
            this.sections = [];
            this.active = -1;
            this.status = 'error';
            this.error = String(err?.message || err || 'Search failed');
        }
        this.render();
    }

    /** Swap in the tabs the API reports, keeping the chosen one where it still exists. */
    private setTabs(tabs: SearchTab[]): void {
        const key = this.tabKey;
        if (tabs.map((t) => t.key).join() === this.tabs.map((t) => t.key).join()) return;
        this.tabs = tabs;
        this.tab = Math.max(0, tabs.findIndex((t) => t.key === key));
    }

    /** Move the highlight up or down the list. */
    move(delta: number): void {
        this.active = moveIndex(this.active, delta, this.rows.length);
        this.render();
        const row = this.listEl?.querySelector?.('.gcx-search-row.is-active') as HTMLElement | null;
        row?.scrollIntoView?.({ block: 'nearest' });
    }

    /** Pick tab `index` (wrapping round) and search it again. */
    selectTab(index: number): void {
        const n = this.tabs.length || 1;
        this.tab = ((index % n) + n) % n;
        this.setQuery(this.query, true);
    }

    /** Open the highlighted row (or `index`) on the chart. */
    choose(index = this.active): SearchRow | null {
        const row = this.rows[index];
        if (!row) return null;
        this.recent = withRecent(this.recent, row);
        this.saveRecent();
        this.close();
        if (row.canonicalId === this.hub.canonicalId) return row;
        try {
            this.hub.datafeed.learn({ canonicalId: row.canonicalId, symbol: row.symbol, name: row.name, venue: row.venue, assetClass: row.assetClass, tickSize: row.tickSize });
        } catch (err) {
            console.warn('GoCharting symbol search: datafeed did not take the symbol', err);
        }
        const failed = (err: unknown) => {
            console.error('GoCharting setSymbol failed:', err);
            this.opts.notify?.(`Could not open ${row.symbol}: ${String((err as any)?.message || err)}`, 'down');
        };
        try {
            Promise.resolve(this.hub.chart?.setSymbol?.(row.canonicalId)).then(() => setTimeout(() => this.hub.sync(), 200), failed);
        } catch (err) {
            failed(err);
        }
        return row;
    }

    /**
     * A key pressed on the page while the popup is open but focus is outside it: focus goes back
     * to the search box (a letter then lands in it) and the popup's keys still work.
     */
    keyFromPage(e: KeyboardEvent): void {
        if (!this.el || (this.el.contains?.(e.target as Node))) return; // the popup's own listener has it
        this.input?.focus();
        e.stopPropagation();
        if (!e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && this.handleKey(e.key)) e.preventDefault();
    }

    /** A key pressed in the popup. Returns true when the popup used it. */
    handleKey(key: string): boolean {
        const action = searchKeyAction(key);
        if (action === 'down') this.move(1);
        else if (action === 'up') this.move(-1);
        else if (action === 'next-tab') this.selectTab(this.tab + 1);
        else if (action === 'prev-tab') this.selectTab(this.tab - 1);
        else if (action === 'select') this.choose();
        else if (action === 'close') this.close();
        return action !== null;
    }

    private build(): void {
        const input = h('input', {
            class: 'gcx-search-input', type: 'text', placeholder: 'Search symbol or name', spellcheck: 'false', autocomplete: 'off',
            'aria-label': 'Search symbol or name', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'gcx-search-list',
            onInput: (e: Event) => this.setQuery((e.target as HTMLInputElement).value),
        }) as HTMLInputElement;
        const clearBtn = h('button', {
            class: 'gcx-search-clear', type: 'button', title: 'Clear', 'aria-label': 'Clear search',
            onClick: () => {
                this.setQuery('', true);
                this.input?.focus();
            },
        }, icon(ICONS.close, 12)) as HTMLButtonElement;
        const closeBtn = h('button', { class: 'gcx-icon-btn gcx-search-close', type: 'button', title: 'Close', 'aria-label': 'Close', onClick: () => this.close() }, icon(ICONS.close, 18));
        const tabsEl = h('div', { class: 'gcx-search-tabs', role: 'tablist', 'aria-label': 'Instrument type' });
        const listEl = h('div', { class: 'gcx-search-list', id: 'gcx-search-list', role: 'listbox', 'aria-label': 'Instruments' });
        const kbd = (keys: string, label: string) => h('span', { class: 'gcx-search-hint' }, h('kbd', null, keys), label);
        const dialog = h('div', { class: 'gcx-search', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Symbol search' },
            h('div', { class: 'gcx-search-head' },
                h('label', { class: 'gcx-search-field' }, h('span', { class: 'gcx-search-icon' }, icon(ICONS.search, 18)), input, clearBtn),
                closeBtn),
            tabsEl,
            listEl,
            h('div', { class: 'gcx-search-foot' }, kbd('↑↓', 'Navigate'), kbd('←→', 'Tabs'), kbd('Enter', 'Select'), kbd('Esc', 'Close')));
        // A click anywhere in the popup but the box keeps focus in the box (buttons still click)
        dialog.addEventListener('mousedown', (e: Event) => {
            if (e.target !== input) e.preventDefault();
        });
        const backdrop = h('div', { class: 'gcx-search-backdrop' }, dialog);
        backdrop.addEventListener('mousedown', (e: Event) => {
            if (e.target === backdrop) this.close();
        });
        // Keys stay out of GoCharting (its shortcuts), and Tab stays in the popup
        backdrop.addEventListener('keydown', (e: Event) => {
            const ev = e as KeyboardEvent;
            ev.stopPropagation();
            if (ev.key === 'Tab') {
                ev.preventDefault();
                this.input?.focus();
                return;
            }
            if (ev.shiftKey || ev.altKey || ev.ctrlKey || ev.metaKey) return;
            if (this.handleKey(ev.key)) ev.preventDefault();
        });
        this.el = backdrop;
        this.input = input;
        this.clearBtn = clearBtn;
        this.tabsEl = tabsEl;
        this.listEl = listEl;
        const host = document.querySelector('.gcx-root') || document.body;
        host.appendChild(backdrop);
    }

    private render(): void {
        if (!this.el || !this.tabsEl || !this.listEl) return;
        if (this.clearBtn) this.clearBtn.hidden = !this.query;
        fill(this.tabsEl, this.tabs.map((t, i) => h('button', {
            class: `gcx-search-tab${i === this.tab ? ' is-active' : ''}`, type: 'button', role: 'tab',
            'aria-selected': i === this.tab ? 'true' : 'false',
            onClick: () => {
                this.selectTab(i);
                this.input?.focus();
            },
        }, t.label)));

        const empty = !this.query.trim();
        let body: Node | Node[];
        if (this.rows.length) {
            const heads = new Map(this.sections.map((s) => [s.start, s.label]));
            body = [];
            this.rows.forEach((row, i) => {
                const label = heads.get(i);
                if (label) (body as Node[]).push(h('div', { class: 'gcx-search-section' }, label));
                (body as Node[]).push(this.rowEl(row, i));
            });
            if (empty && this.status === 'loading') body.push(h('div', { class: 'gcx-search-note' }, 'Loading top instruments…'));
            if (empty && this.status === 'error') body.push(h('div', { class: 'gcx-search-note is-error' }, this.error));
        } else if (this.status === 'loading') {
            body = h('div', { class: 'gcx-search-note' }, empty ? 'Loading top instruments…' : 'Searching…');
        } else if (this.status === 'error') {
            body = h('div', { class: 'gcx-search-note is-error' }, this.error);
        } else if (empty) {
            body = h('div', { class: 'gcx-search-note' }, `No ${this.tabKey ? this.tabs[this.tab].label.toLowerCase() : 'instruments'} yet.`);
        } else {
            const where = this.tabKey ? ` in ${this.tabs[this.tab].label}` : '';
            body = h('div', { class: 'gcx-search-note' }, `No instruments match “${this.query.trim()}”${where}.`);
        }
        fill(this.listEl, body);
    }

    private rowEl(row: SearchRow, index: number): HTMLElement {
        const marks = marksFor(row);
        const current = row.canonicalId === this.hub.canonicalId;
        const desc = rowDescription(row);
        return h('div', {
            class: `gcx-search-row${index === this.active ? ' is-active' : ''}${current ? ' is-current' : ''}`,
            role: 'option', 'aria-selected': index === this.active ? 'true' : 'false', title: row.canonicalId,
            onMousemove: () => {
                if (this.active === index) return;
                this.active = index;
                this.listEl?.querySelectorAll?.('.gcx-search-row').forEach((el: Element, i: number) => el.classList.toggle('is-active', i === index));
            },
            onMousedown: (e: Event) => e.preventDefault(), // the box keeps focus
            onClick: () => this.choose(index),
        },
            h('span', { class: 'gcx-search-marks' },
                h('span', { class: 'gcx-search-initial', style: { background: `hsl(${marks.hue} 55% 42%)` }, 'aria-hidden': 'true' }, marks.initial),
                regionMark(marks.region)),
            h('span', { class: 'gcx-search-symbol' }, row.symbol),
            h('span', { class: 'gcx-search-desc' }, desc),
            h('span', { class: 'gcx-search-venue' }, row.venueName || row.venue),
            h('span', { class: 'gcx-search-chip', 'aria-hidden': 'true' }, (row.venue || '?').slice(0, 1).toUpperCase()));
    }
}

/**
 * The page's symbol search: GoCharting's search box and the legend's symbol button open it,
 * and so do a letter or digit typed on the chart and Ctrl / ⌘ + K.
 */
export function mountSymbolSearch(hub: ChartHub, notify?: SearchOptions['notify']): SymbolSearch {
    const search = new SymbolSearch(hub, { notify });
    if (typeof document === 'undefined') return search;
    const listen = (type: string, fn: (e: any) => void) => {
        document.addEventListener(type, fn, true);
        search.detachers.push(() => document.removeEventListener(type, fn, true));
    };
    const sdkBox = (target: any): boolean => Boolean(target?.closest?.('input.ticker-search'));
    const legendSymbol = (target: any): boolean => Boolean(target?.closest?.('.ohlc-symbol-button'));
    const otherDialogOpen = () => Boolean(document.querySelector('.gcx-modal-backdrop'));

    listen('mousedown', (e) => {
        if (!sdkBox(e.target) && !legendSymbol(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
    });
    listen('click', (e) => {
        if (!sdkBox(e.target) && !legendSymbol(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        search.open();
    });
    // Focus reaching GoCharting's box any other way (Tab, the legend button's own handler)
    listen('focusin', (e) => {
        if (!sdkBox(e.target)) return;
        (e.target as HTMLElement).blur();
        if (!search.isOpen) search.open();
    });
    listen('keydown', (e) => {
        if (search.isOpen) {
            search.keyFromPage(e);
            return;
        }
        if (otherDialogOpen()) return;
        const text = opensOnKey(e);
        if (text === null) return;
        e.preventDefault();
        e.stopPropagation();
        search.open(text);
    });
    return search;
}
