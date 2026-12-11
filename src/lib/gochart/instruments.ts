/**
 * The instruments the GoCharting page offers, and where each one's prices come from.
 *
 * Crypto is Binance spot (USDT-quoted, public market data, no key): the browser streams it
 * straight from Binance and the server reads its klines for history. Gold and silver are OANDA
 * spot (USD-quoted): history and the live stream both go through this app's server, because
 * OANDA needs a token that must never reach the page.
 *
 * Shared by the server (history, symbols, live routes) and the page (datafeed, symbol search):
 * nothing secret belongs here.
 */

export type Source = "binance" | "oanda";
export type AssetClass = "CRYPTO" | "METAL";

export interface Instrument {
  /** Canonical id: VENUE:SYMBOL. */
  id: string;
  /** Short name used in friendly URLs (/go/chart/BTC). */
  short: string;
  symbol: string;
  name: string;
  venue: string;
  venueName: string;
  assetClass: AssetClass;
  kind: string;
  tickSize: number;
  quote: string;
  source: Source;
  /** The symbol as the source spells it (Binance BTCUSDT, OANDA XAU_USD). */
  sourceSymbol: string;
  /** Trades every day (crypto) or Sunday evening to Friday evening only (metals). */
  weekdaysOnly: boolean;
  /**
   * Assumed cost per side, % of price: Binance's taker fee plus slippage for crypto (edge's
   * CRYPTO_TAKER profile), edge's default flat rate for metals. The studies, win rates and the
   * position size calculator all use it.
   */
  feePct: number;
  /**
   * Order size rules for the position size calculator: the quantity step and minimum, and the
   * smallest order value in the quote currency. Binance spot's LOT_SIZE and NOTIONAL filters
   * (exchangeInfo, checked 2026-12-11); OANDA trades whole units of one troy ounce.
   */
  qtyStep: number;
  minQty: number;
  minNotional: number;
  /** What one unit of quantity is ("BTC", "oz"). */
  unit: string;
}

export const INSTRUMENTS: Instrument[] = [
  {
    id: "BINANCE:BTCUSDT",
    short: "BTC",
    symbol: "BTCUSDT",
    name: "Bitcoin / TetherUS",
    venue: "BINANCE",
    venueName: "Binance",
    assetClass: "CRYPTO",
    kind: "Spot",
    tickSize: 0.01,
    quote: "USDT",
    source: "binance",
    sourceSymbol: "BTCUSDT",
    weekdaysOnly: false,
    feePct: 0.07,
    qtyStep: 0.00001,
    minQty: 0.00001,
    minNotional: 5,
    unit: "BTC",
  },
  {
    id: "BINANCE:ETHUSDT",
    short: "ETH",
    symbol: "ETHUSDT",
    name: "Ethereum / TetherUS",
    venue: "BINANCE",
    venueName: "Binance",
    assetClass: "CRYPTO",
    kind: "Spot",
    tickSize: 0.01,
    quote: "USDT",
    source: "binance",
    sourceSymbol: "ETHUSDT",
    weekdaysOnly: false,
    feePct: 0.07,
    qtyStep: 0.0001,
    minQty: 0.0001,
    minNotional: 5,
    unit: "ETH",
  },
  {
    id: "BINANCE:SOLUSDT",
    short: "SOL",
    symbol: "SOLUSDT",
    name: "Solana / TetherUS",
    venue: "BINANCE",
    venueName: "Binance",
    assetClass: "CRYPTO",
    kind: "Spot",
    tickSize: 0.01,
    quote: "USDT",
    source: "binance",
    sourceSymbol: "SOLUSDT",
    weekdaysOnly: false,
    feePct: 0.07,
    qtyStep: 0.001,
    minQty: 0.001,
    minNotional: 5,
    unit: "SOL",
  },
  {
    id: "OANDA:XAUUSD",
    short: "XAU",
    symbol: "XAUUSD",
    name: "Gold Spot / US Dollar",
    venue: "OANDA",
    venueName: "OANDA",
    assetClass: "METAL",
    kind: "Spot",
    tickSize: 0.01,
    quote: "USD",
    source: "oanda",
    sourceSymbol: "XAU_USD",
    weekdaysOnly: true,
    feePct: 0.05,
    qtyStep: 1,
    minQty: 1,
    minNotional: 0,
    unit: "oz",
  },
  {
    id: "OANDA:XAGUSD",
    short: "XAG",
    symbol: "XAGUSD",
    name: "Silver Spot / US Dollar",
    venue: "OANDA",
    venueName: "OANDA",
    assetClass: "METAL",
    kind: "Spot",
    tickSize: 0.001,
    quote: "USD",
    source: "oanda",
    sourceSymbol: "XAG_USD",
    weekdaysOnly: true,
    feePct: 0.05,
    qtyStep: 1,
    minQty: 1,
    minNotional: 0,
    unit: "oz",
  },
];

export const DEFAULT_INSTRUMENT = INSTRUMENTS[0];

const BY_ID = new Map(INSTRUMENTS.map((i) => [i.id, i]));

/** The instrument for a canonical id ("BINANCE:BTCUSDT"), or undefined. */
export function instrumentById(id: string): Instrument | undefined {
  return BY_ID.get(id);
}

/**
 * The instrument a URL segment names: its canonical id, its short name ("btc"), its symbol
 * ("BTCUSDT") or the bare ticker after the venue. Case doesn't matter.
 */
export function findInstrument(text: string): Instrument | undefined {
  const raw = decodeURIComponent(String(text || "")).trim().toUpperCase();
  if (!raw) return undefined;
  return (
    BY_ID.get(raw) ||
    INSTRUMENTS.find((i) => i.short === raw || i.symbol === raw || i.sourceSymbol === raw || i.id.split(":")[1] === raw)
  );
}

/** The chart's timeframes, as the history API takes them. */
export const TIMEFRAMES = ["1m", "5m", "15m", "30m", "1h", "4h", "1d"] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];

/** The same timeframes as GoCharting intervals (it spells days "1D"). */
export const GOCHARTING_INTERVALS = ["1m", "5m", "15m", "30m", "1h", "4h", "1D"];

export function isTimeframe(tf: string): tf is Timeframe {
  return (TIMEFRAMES as readonly string[]).includes(tf);
}

/** A timeframe ("1d", "15m") as a GoCharting interval ("1D"), or "1D" when it isn't one of ours. */
export function toGoChartingInterval(tf: string): string {
  let t = String(tf || "").trim();
  if (/d$/i.test(t)) t = t.slice(0, -1) + "D";
  return GOCHARTING_INTERVALS.includes(t) ? t : "1D";
}

/** The search tab an asset class falls under. */
export const SEARCH_KIND: Record<AssetClass, string> = { CRYPTO: "crypto", METAL: "metals" };
