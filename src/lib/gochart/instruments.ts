/**
 * Core instruments for GoCharting & the signal recorder.
 *
 * Crypto pairs come from Delta Exchange (USD-quoted): history from Delta v2 candles API
 * and live ticks from Delta's public WebSocket via this app's server `/ws/live/` hub.
 * Gold and silver are OANDA spot (USD-quoted).
 */

export type Source = "delta" | "oanda";
export type AssetClass = "CRYPTO" | "METAL";

export interface Instrument {
  /** Canonical id: VENUE:SYMBOL (e.g. CRYPTO:BTCUSD, OANDA:XAUUSD). */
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
  /** The symbol as the source spells it (Delta BTCUSD, OANDA XAU_USD). */
  sourceSymbol: string;
  /** Trades every day (crypto) or Sunday evening to Friday evening only (metals). */
  weekdaysOnly: boolean;
  /** Assumed cost per side, % of price. */
  feePct: number;
  qtyStep: number;
  minQty: number;
  minNotional: number;
  unit: string;
}

export const INSTRUMENTS: Instrument[] = [
  {
    id: "CRYPTO:BTCUSD",
    short: "BTC",
    symbol: "BTCUSD",
    name: "Bitcoin / US Dollar",
    venue: "CRYPTO",
    venueName: "Crypto",
    assetClass: "CRYPTO",
    kind: "Crypto",
    tickSize: 0.5,
    quote: "USD",
    source: "delta",
    sourceSymbol: "BTCUSD",
    weekdaysOnly: false,
    feePct: 0.07,
    qtyStep: 0.00001,
    minQty: 0.00001,
    minNotional: 5,
    unit: "BTC",
  },
  {
    id: "CRYPTO:ETHUSD",
    short: "ETH",
    symbol: "ETHUSD",
    name: "Ethereum / US Dollar",
    venue: "CRYPTO",
    venueName: "Crypto",
    assetClass: "CRYPTO",
    kind: "Crypto",
    tickSize: 0.05,
    quote: "USD",
    source: "delta",
    sourceSymbol: "ETHUSD",
    weekdaysOnly: false,
    feePct: 0.07,
    qtyStep: 0.001,
    minQty: 0.001,
    minNotional: 5,
    unit: "ETH",
  },
  {
    id: "CRYPTO:SOLUSD",
    short: "SOL",
    symbol: "SOLUSD",
    name: "Solana / US Dollar",
    venue: "CRYPTO",
    venueName: "Crypto",
    assetClass: "CRYPTO",
    kind: "Crypto",
    tickSize: 0.01,
    quote: "USD",
    source: "delta",
    sourceSymbol: "SOLUSD",
    weekdaysOnly: false,
    feePct: 0.07,
    qtyStep: 0.01,
    minQty: 0.01,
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
    feePct: 0.07,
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
    feePct: 0.07,
    qtyStep: 1,
    minQty: 1,
    minNotional: 0,
    unit: "oz",
  },
];

export const DEFAULT_INSTRUMENT = INSTRUMENTS[0];

const BY_ID = new Map(INSTRUMENTS.map((i) => [i.id, i]));

/** The instrument for a canonical id ("CRYPTO:BTCUSD"), or undefined. */
export function instrumentById(id: string): Instrument | undefined {
  return BY_ID.get(id);
}

/**
 * The instrument a URL segment names: its canonical id, short name ("btc"), source symbol
 * ("BTCUSD"), or legacy identifier ("CRYPTO:BTC-USD", "BINANCE:BTCUSDT", "DELTA:BTCUSD-CRYPTO").
 */
export function findInstrument(text: string): Instrument | undefined {
  const raw = decodeURIComponent(String(text || "")).trim().toUpperCase();
  if (!raw) return undefined;
  const direct =
    BY_ID.get(raw) ||
    INSTRUMENTS.find((i) => i.short === raw || i.symbol === raw || i.sourceSymbol === raw || i.id.split(":")[1] === raw);
  if (direct) return direct;
  const withoutVenue = raw.includes(":") ? raw.split(":")[1] : raw;
  const stripped = withoutVenue.replace(/-(CRYPTO|PERP)$/i, "").replace(/-USDT?$/i, "USD").replace(/-/g, "");
  const byNormalized = INSTRUMENTS.find((i) => i.symbol === stripped || i.sourceSymbol === stripped);
  if (byNormalized) return byNormalized;
  if (stripped.endsWith("USDT") && stripped.length > 4) {
    const base = stripped.slice(0, -4);
    return INSTRUMENTS.find((i) => i.short === base);
  }
  return undefined;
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
