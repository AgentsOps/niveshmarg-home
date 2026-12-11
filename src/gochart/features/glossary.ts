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
import { EW_PARTS, ICT_PARTS, LEVEL_PARTS, MORE_PATTERN_PARTS, PA_PARTS, SMC_PARTS, WY_PARTS } from './studyParts';
import { EXCHANGE_SESSIONS } from './sessions';
import { learnLink } from './studies';
import { learnForElliott, learnForIct, learnForPatternFamily, learnForPriceAction, learnForWyckoff } from '@/lib/quant/registry';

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
type Part = { key: string; color?: string };
const colorIn = (parts: readonly Part[]) => (key: string) => parts.find((p) => p.key === key)?.color;
const ictColor = colorIn(ICT_PARTS);
const paColor = colorIn(PA_PARTS);
const patternColor = colorIn(MORE_PATTERN_PARTS);
const wyColor = colorIn(WY_PARTS);
const ewColor = colorIn(EW_PARTS);
const link = (path: string | null) => path ?? undefined;
/** An ICT concept: its colour on the chart and its /learn page. */
const ict = (key: string) => ({ color: ictColor(key), learn: link(learnForIct(key)) });
const pa = (key: string) => ({ color: paColor(key), learn: link(learnForPriceAction(key)) });
const pattern = (key: string) => ({ color: patternColor(key), learn: link(learnForPatternFamily(key)) });
const wy = (key: string) => ({ color: wyColor(key), learn: link(learnForWyckoff(key)) });
const ew = (key: string) => ({ color: ewColor(key), learn: link(learnForElliott(key)) });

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
        title: 'ICT concepts',
        terms: [
            { abbr: 'ICT', full: 'Inner Circle Trader', meaning: 'Michael Huddleston’s teaching on liquidity and timing that most of these terms come from.', search: 'inner circle trader ict concepts' },
            { abbr: 'MSS', full: 'Market Structure Shift', meaning: 'Break of the last swing after liquidity is taken, with displacement: a reversal signal.', ...ict('mss') },
            { abbr: 'CISD', full: 'Change in State of Delivery', meaning: 'Close back through the open of the candles that drove the last move: delivery has turned.', ...ict('cisd') },
            { abbr: 'IDM', full: 'Inducement', meaning: 'Minor swing that tempts early entries; its liquidity is taken before the real move.', ...ict('inducement') },
            { abbr: 'IFVG', full: 'Inverse Fair Value Gap', meaning: 'Fair value gap that price closed through; it now works the other way.', ...ict('ifvg') },
            { abbr: 'BPR', full: 'Balanced Price Range', meaning: 'Where a bullish and a bearish fair value gap overlap.', ...ict('bpr') },
            { abbr: 'VI', full: 'Volume Imbalance', meaning: 'Two candles whose bodies leave a gap though their wicks overlap.', ...ict('vi') },
            { abbr: 'EQH', full: 'Equal Highs', meaning: 'Highs at about the same price: buy-side liquidity rests above them.', ...ict('eqh') },
            { abbr: 'EQL', full: 'Equal Lows', meaning: 'Lows at about the same price: sell-side liquidity rests below them.', ...ict('eql') },
            { abbr: 'ERL', full: 'External Range Liquidity', meaning: 'Liquidity beyond the dealing range’s high or low.', ...ict('erl') },
            { abbr: 'IRL', full: 'Internal Range Liquidity', meaning: 'Liquidity inside the range: fair value gaps and minor swings.', ...ict('irl') },
            { abbr: 'OTE', full: 'Optimal Trade Entry', meaning: 'The 62–79% retracement of a swing, where an entry is looked for.', ...ict('ote') },
            { abbr: 'SB', full: 'Silver Bullet', meaning: 'Fair value gap entry inside set one-hour New York windows (03–04, 10–11, 14–15).', search: 'ict silver bullet', ...ict('silver_bullet') },
            { abbr: 'PO3', full: 'Power of Three', meaning: 'The day as accumulation, manipulation and distribution: a false move, then the real one.', search: 'ict power of three', ...ict('po3') },
            { abbr: 'AMD', full: 'Accumulation, Manipulation, Distribution', meaning: 'The three phases of Power of Three.', search: 'amd ict accumulation manipulation distribution', ...ict('po3') },
            { abbr: 'MMBM', full: 'Market Maker Buy Model', meaning: 'Down leg that takes sell-side liquidity, a reversal, then a rally back through the start.', ...ict('mmm') },
            { abbr: 'MMSM', full: 'Market Maker Sell Model', meaning: 'The mirror: up leg into buy-side liquidity, a reversal, then a fall back through the start.', ...ict('mmm') },
        ],
    },
    {
        title: 'Price action & gaps',
        terms: [
            { abbr: 'HH', full: 'Higher High', meaning: 'Swing high above the last one; with higher lows, an uptrend.', ...pa('hhhl') },
            { abbr: 'HL', full: 'Higher Low', meaning: 'Swing low above the last one.', ...pa('hhhl') },
            { abbr: 'LH', full: 'Lower High', meaning: 'Swing high below the last one; with lower lows, a downtrend.', ...pa('hhhl') },
            { abbr: 'LL', full: 'Lower Low', meaning: 'Swing low below the last one.', ...pa('hhhl') },
            { abbr: 'H2 / L2', full: 'High 2 / Low 2 (second entry)', meaning: 'Second push of a pullback against the trend; its failure is the entry.', search: 'h2 l2 second entry price action', ...pa('second_entry') },
            { abbr: 'NR4', full: 'Narrow Range 4', meaning: 'Narrowest bar of the last four: a pause that often comes before a breakout.', ...pa('nr4') },
            { abbr: 'NR7', full: 'Narrow Range 7', meaning: 'Narrowest bar of the last seven.', ...pa('nr7') },
            { abbr: 'VCP', full: 'Volatility Contraction Pattern', meaning: 'Pullbacks that shrink each time before a breakout.', ...pa('vcp') },
            { abbr: 'ORB', full: 'Opening Range Breakout', meaning: 'Break of the first 30 minutes’ range (of the UTC day here, as crypto has no open).', ...pa('orb') },
            { abbr: 'IB', full: 'Initial Balance', meaning: 'Range of the first hour (of the UTC day here); a break of it is a setup.', search: 'initial balance trading', ...pa('ib') },
        ],
    },
    {
        title: 'Chart & harmonic patterns',
        terms: [
            { abbr: 'QM', full: 'Quasimodo', meaning: 'Higher high then a lower low (or the mirror): a reversal entered at the left shoulder.', search: 'quasimodo pattern trading', ...pattern('quasimodo') },
            { abbr: 'SFP', full: 'Swing Failure Pattern', meaning: 'Price trades past a swing and closes back inside: the stops were taken, the break failed.', ...pattern('sfp') },
            { abbr: 'HTF', full: 'High Tight Flag', meaning: 'Short, shallow flag after a near doubling: a rare, strong continuation.', search: 'high tight flag pattern', ...pattern('high_tight_flag') },
            { abbr: '1-2-3', full: 'One-two-three top / bottom', meaning: 'Extreme, pullback, failed retest; a break of point 2 confirms.', search: '1-2-3 reversal pattern', ...pattern('one_two_three') },
            { abbr: 'XABCD', full: 'Harmonic pattern points', meaning: 'The five turning points of a harmonic pattern; their Fibonacci ratios name it.', search: 'xabcd harmonic pattern', ...pattern('gartley') },
            { abbr: 'AB=CD', full: 'ABCD pattern', meaning: 'Two equal legs with a retracement between them.', search: 'ab=cd pattern', ...pattern('abcd') },
            { abbr: 'PRZ', full: 'Potential Reversal Zone', meaning: 'Where a harmonic pattern’s ratios meet at D: the area to watch for the turn.', search: 'prz harmonic pattern' },
        ],
    },
    {
        title: 'Wyckoff',
        terms: [
            { abbr: 'PS', full: 'Preliminary Support', meaning: 'First buying that slows a fall, before the selling climax.', ...wy('ps') },
            { abbr: 'PSY', full: 'Preliminary Supply', meaning: 'First selling that slows a rise, before the buying climax.', ...wy('ps') },
            { abbr: 'SC', full: 'Selling Climax', meaning: 'Panic selling on wide bars and heavy volume that ends a fall.', ...wy('climax') },
            { abbr: 'BC', full: 'Buying Climax', meaning: 'Euphoric buying on wide bars and heavy volume that ends a rise.', ...wy('climax') },
            { abbr: 'AR', full: 'Automatic Rally / Reaction', meaning: 'The bounce after a climax; with it, it marks the trading range.', ...wy('ar') },
            { abbr: 'ST', full: 'Secondary Test', meaning: 'Return to the climax on less volume, testing that supply or demand is spent.', ...wy('st') },
            { abbr: 'UT', full: 'Upthrust', meaning: 'Push above the range’s top that fails back inside.', ...wy('upthrust') },
            { abbr: 'UTAD', full: 'Upthrust After Distribution', meaning: 'Late upthrust that traps buyers before the markdown.', ...wy('utad') },
            { abbr: 'SOS', full: 'Sign of Strength', meaning: 'Rally on rising volume across the range: demand in control.', ...wy('sos') },
            { abbr: 'SOW', full: 'Sign of Weakness', meaning: 'Fall on rising volume across the range: supply in control.', ...wy('sos') },
            { abbr: 'LPS', full: 'Last Point of Support', meaning: 'Shallow pullback on light volume after a sign of strength.', ...wy('lps') },
            { abbr: 'LPSY', full: 'Last Point of Supply', meaning: 'Weak rally on light volume after a sign of weakness.', ...wy('lps') },
            { abbr: 'JAC', full: 'Jump Across the Creek', meaning: 'Break above the range’s resistance (the creek).', ...wy('jac') },
            { abbr: 'BUC', full: 'Back-Up to the Creek', meaning: 'Pullback to the broken resistance, now support.', ...wy('buc') },
        ],
    },
    {
        title: 'Elliott wave',
        terms: [
            { abbr: '1–5', full: 'Impulse waves', meaning: 'Five waves of a move: 1, 3 and 5 with the trend, 2 and 4 against it.', search: 'elliott wave impulse', ...ew('impulse') },
            { abbr: 'ABC', full: 'Corrective waves', meaning: 'Three-wave move against the trend.', search: 'elliott wave abc correction', ...ew('abc') },
            { abbr: 'WXY', full: 'Double three', meaning: 'Two corrections joined by a connecting wave X.', search: 'elliott wave wxy double three', ...ew('double_three') },
            { abbr: 'WXYXZ', full: 'Triple three', meaning: 'Three corrections joined by two X waves.', search: 'elliott wave wxyxz triple three', ...ew('triple_three') },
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
        title: 'Market info & calendar',
        terms: [
            { abbr: 'MTF', full: 'Multi-Timeframe', meaning: 'Reading the trend on several intervals at once, as Market info does.', search: 'multi timeframe analysis' },
            { abbr: 'OI', full: 'Open Interest', meaning: 'Futures contracts still open; rising with price, new money is joining the move.' },
            { abbr: 'L/S', full: 'Long / Short ratio', meaning: 'Futures accounts long against accounts short.', search: 'long short ratio crypto' },
            { abbr: 'Funding', full: 'Funding rate', meaning: 'Paid between perpetual futures longs and shorts every 8 hours; positive, longs pay.', search: 'funding rate crypto perpetual' },
            { abbr: 'FOMC', full: 'Federal Open Market Committee', meaning: 'The US Fed’s rate-setting meeting: decision, statement and press conference.' },
            { abbr: 'CPI', full: 'Consumer Price Index', meaning: 'Inflation in prices consumers pay; core leaves out food and energy.' },
            { abbr: 'PPI', full: 'Producer Price Index', meaning: 'Inflation in prices producers receive.' },
            { abbr: 'NFP', full: 'Non-Farm Payrolls', meaning: 'US jobs added last month, usually out on the first Friday.' },
            { abbr: 'PMI', full: 'Purchasing Managers’ Index', meaning: 'Business survey: above 50 the sector is growing, below 50 shrinking.' },
            { abbr: 'GDP', full: 'Gross Domestic Product', meaning: 'Value of everything an economy produced in the period.' },
            { abbr: 'm/m · y/y', full: 'Month on month · year on year', meaning: 'Change against the month before, or the same month a year earlier (q/q: the quarter).', search: 'mom yoy meaning economic data' },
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
