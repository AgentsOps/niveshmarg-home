/**
 * Glossary: the short forms this page writes on the chart and in its panels (PDH, BSL, FVG, SL,
 * R:R …), each with its full form, a one-line meaning and a link to a Google search for more
 * ("<term> full form in trading"); a term with its own /learn page links there too (book icon).
 * Terms drawn on the chart carry the colour they are drawn in.
 * A filter box narrows the list by short form, full form or meaning. Static content only.
 */
import { fill, h, icon } from '../ui/dom';
import { ICONS } from '../ui/icons';
import type { Panel, PanelHead } from '../ui/shell';
import { LEVEL_PARTS, SMC_PARTS } from './studyParts';
import { EXCHANGE_SESSIONS } from './sessions';
import { learnLink } from './studies';

const SMC_LEARN = '/learn/smart-money-concepts/';

export interface Term {
    abbr: string;
    full: string;
    meaning: string;
    /** The colour it is drawn in on the chart, if it is drawn. */
    color?: string;
    /** Google search text when "<abbr> full form in trading" would not find it. */
    search?: string;
    /** Its /learn page, when it has one. */
    learn?: string;
}

export interface TermGroup {
    title: string;
    terms: Term[];
}

const levelColor = (key: string) => LEVEL_PARTS.find((p) => p.key === key)?.color;
const smcColor = (key: string) => SMC_PARTS.find((p) => p.key === key)?.color;
const exchangeColor = (key: string) => EXCHANGE_SESSIONS.find((s) => s.key === key)?.color;

export const GLOSSARY: TermGroup[] = [
    {
        title: 'Key levels',
        terms: [
            { abbr: 'PMH', full: 'Prior Month High', meaning: 'Highest price of last calendar month.', color: levelColor('month') },
            { abbr: 'PML', full: 'Prior Month Low', meaning: 'Lowest price of last calendar month.', color: levelColor('month') },
            { abbr: 'PWH', full: 'Prior Week High', meaning: 'Highest price of last week (Monday to Sunday).', color: levelColor('week') },
            { abbr: 'PWL', full: 'Prior Week Low', meaning: 'Lowest price of last week.', color: levelColor('week') },
            { abbr: 'PDH', full: 'Prior Day High', meaning: 'Highest price of the last trading day.', color: levelColor('day') },
            { abbr: 'PDL', full: 'Prior Day Low', meaning: 'Lowest price of the last trading day.', color: levelColor('day') },
            { abbr: 'PSH', full: 'Prior Session High', meaning: 'Highest price of the last closed session (NSE day, or Asia / London / New York for crypto).', color: levelColor('session') },
            { abbr: 'PSL', full: 'Prior Session Low', meaning: 'Lowest price of the last closed session.', color: levelColor('session') },
            { abbr: 'Swept', full: 'Level swept', meaning: 'Price has traded through the level since; drawn dotted.', search: 'liquidity sweep in trading', learn: `${SMC_LEARN}liquidity-sweep` },
        ],
    },
    {
        title: 'Smart Money Concepts',
        terms: [
            { abbr: 'SMC', full: 'Smart Money Concepts', meaning: 'Reading price through institutional order flow: zones, structure and liquidity.', learn: '/learn/smart-money-concepts' },
            { abbr: 'OB', full: 'Order Block', meaning: 'Last opposite candle before a strong move; a zone price often revisits.', color: smcColor('ob'), learn: `${SMC_LEARN}order-block` },
            { abbr: 'FVG', full: 'Fair Value Gap', meaning: 'Three-candle gap where price moved too fast to trade both ways.', color: smcColor('fvg'), learn: `${SMC_LEARN}fair-value-gap` },
            { abbr: 'BOS', full: 'Break of Structure', meaning: 'Close beyond a swing in the trend’s direction: the trend continues.', color: smcColor('structure'), learn: `${SMC_LEARN}break-of-structure` },
            { abbr: 'CHoCH', full: 'Change of Character', meaning: 'First break against the trend: a possible reversal.', color: smcColor('structure'), learn: `${SMC_LEARN}change-of-character` },
            { abbr: 'BSL', full: 'Buy-Side Liquidity', meaning: 'Stops resting above swing highs; a sweep takes them out.', color: smcColor('liquidity'), learn: `${SMC_LEARN}liquidity` },
            { abbr: 'SSL', full: 'Sell-Side Liquidity', meaning: 'Stops resting below swing lows.', color: smcColor('liquidity'), learn: `${SMC_LEARN}liquidity` },
            { abbr: 'EQ', full: 'Equilibrium', meaning: 'Middle of the dealing range: above it premium, below it discount.', color: smcColor('range'), learn: `${SMC_LEARN}premium-and-discount` },
        ],
    },
    {
        title: 'Exchange sessions',
        terms: [
            { abbr: 'ASX', full: 'Australian Securities Exchange', meaning: 'Sydney session, 10:00–16:00 Sydney time.', color: exchangeColor('sydney') },
            { abbr: 'TSE', full: 'Tokyo Stock Exchange', meaning: 'Tokyo session, 09:00–15:30 Tokyo time.', color: exchangeColor('tokyo'), search: 'tokyo stock exchange trading hours' },
            { abbr: 'NSE', full: 'National Stock Exchange of India', meaning: 'India session, 09:15–15:30 IST.', color: exchangeColor('india') },
            { abbr: 'LSE', full: 'London Stock Exchange', meaning: 'London session, 08:00–16:30 London time (moves with UK summer time).', color: exchangeColor('london') },
            { abbr: 'NYSE', full: 'New York Stock Exchange', meaning: 'New York session, 09:30–16:00 New York time (moves with US daylight saving).', color: exchangeColor('newyork') },
            { abbr: 'IST', full: 'Indian Standard Time', meaning: 'UTC+5:30, the time each session is also shown in.' },
        ],
    },
    {
        title: 'Trade & risk',
        terms: [
            { abbr: 'SL', full: 'Stop Loss', meaning: 'Price where a losing trade is closed.' },
            { abbr: 'TP', full: 'Take Profit', meaning: 'Price where a winning trade is closed; TP1, TP2 are staged targets.' },
            { abbr: 'R', full: 'Risk multiple', meaning: 'Profit or loss in units of the amount risked: +2R made twice the risk.', search: 'R multiple in trading' },
            { abbr: 'R:R', full: 'Risk to Reward ratio', meaning: 'Distance to target divided by distance to stop.' },
            { abbr: 'P&L', full: 'Profit and Loss', meaning: 'Money made or lost on a trade or position.' },
        ],
    },
    {
        title: 'Indicators & patterns',
        terms: [
            { abbr: 'ATR', full: 'Average True Range', meaning: 'Average bar range; used to size stops and targets.' },
            { abbr: 'EMA', full: 'Exponential Moving Average', meaning: 'Average weighted toward recent prices.' },
            { abbr: 'SMA', full: 'Simple Moving Average', meaning: 'Plain average of the last N closes.' },
            { abbr: 'RSI', full: 'Relative Strength Index', meaning: 'Momentum from 0 to 100; above 70 overbought, below 30 oversold.' },
            { abbr: 'MACD', full: 'Moving Average Convergence Divergence', meaning: 'Gap between two EMAs and its signal line.' },
            { abbr: 'VWAP', full: 'Volume Weighted Average Price', meaning: 'Average price of the session, weighted by volume.' },
            { abbr: 'ADX', full: 'Average Directional Index', meaning: 'Trend strength, not direction; above 25 is trending.' },
            { abbr: 'H&S', full: 'Head and Shoulders', meaning: 'Three-peak reversal pattern; its neckline is the breakout line.', learn: '/learn/chart-patterns/head-and-shoulders' },
        ],
    },
];

/** https://www.google.com/search?q=fvg+full+form+in+trading (or the term's own `search` text). */
export function googleUrl(abbr: string, search?: string): string {
    const q = (search || `${abbr} full form in trading`).toLowerCase();
    return `https://www.google.com/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}`;
}

/** Groups with only the terms matching `query` (short form, full form or meaning); empty groups dropped. */
export function filterGlossary(query: string, groups: TermGroup[] = GLOSSARY): TermGroup[] {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups
        .map((g) => ({ ...g, terms: g.terms.filter((t) => [t.abbr, t.full, t.meaning].some((s) => s.toLowerCase().includes(q))) }))
        .filter((g) => g.terms.length);
}

export class GlossaryPanel implements Panel {
    id = 'glossary';
    title = 'Glossary';
    icon = 'glossary';
    private list = h('div', { style: { marginTop: '14px' } });

    mount(body: HTMLElement, head: PanelHead): void {
        const count = GLOSSARY.reduce((n, g) => n + g.terms.length, 0);
        head.setSub(`${count} terms`);
        const input = h('input', { class: 'gcx-input', type: 'search', placeholder: 'Filter: PDH, liquidity, stop…', 'aria-label': 'Filter the glossary' }) as HTMLInputElement;
        input.addEventListener('input', () => this.render(input.value));
        fill(body, input, this.list);
        this.render('');
    }

    private render(query: string): void {
        const groups = filterGlossary(query);
        if (!groups.length) {
            fill(this.list, h('div', { class: 'gcx-empty' }, 'No term matches.'));
            return;
        }
        fill(this.list, groups.map((g) => h('section', null,
            h('div', { class: 'gcx-label' }, g.title),
            g.terms.map((t) => h('div', { class: 'gcx-term' },
                h('span', { class: 'gcx-term-abbr', style: t.color ? { color: t.color, borderColor: t.color } : null }, t.abbr),
                h('div', { class: 'gcx-grow' },
                    h('div', { class: 'gcx-term-full' }, t.full),
                    h('div', { class: 'gcx-item-sub' }, t.meaning)),
                t.learn ? learnLink(t.learn, t.full) : null,
                h('a', {
                    class: 'gcx-icon-btn', href: googleUrl(t.abbr, t.search), target: '_blank', rel: 'noopener noreferrer',
                    title: `Search “${t.search || `${t.abbr} full form in trading`}” on Google`, 'aria-label': `Search ${t.abbr} on Google`,
                }, icon(ICONS.external, 15)))))));
    }
}
