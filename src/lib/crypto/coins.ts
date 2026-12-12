/**
 * The default dashboard crypto coins (Delta Exchange USD pairs). Icons are CC0 (public/coins/SOURCE.md).
 * `coinByPair` also accepts legacy *USDT / *-USD strings from saved portfolio transactions.
 */
export type CoinCategory = "Store of value" | "Smart contracts" | "Exchange" | "Payments" | "Meme" | "Oracle";

export interface Coin {
  /** BTC */
  symbol: string;
  /** BTCUSD, the Delta Exchange USD pair */
  pair: string;
  name: string;
  category: CoinCategory;
  icon: string;
  /** /go/chart instrument id */
  chartId: string;
}

const coin = (symbol: string, name: string, category: CoinCategory): Coin => ({
  symbol,
  pair: `${symbol}USD`,
  name,
  category,
  icon: `/coins/${symbol.toLowerCase()}.svg`,
  chartId: `CRYPTO:${symbol}USD`,
});

export const COINS: Coin[] = [
  coin("BTC", "Bitcoin", "Store of value"),
  coin("ETH", "Ethereum", "Smart contracts"),
  coin("SOL", "Solana", "Smart contracts"),
  coin("BNB", "BNB", "Exchange"),
  coin("XRP", "XRP", "Payments"),
  coin("DOGE", "Dogecoin", "Meme"),
  coin("ADA", "Cardano", "Smart contracts"),
  coin("TRX", "TRON", "Smart contracts"),
  coin("AVAX", "Avalanche", "Smart contracts"),
  coin("LINK", "Chainlink", "Oracle"),
];

/** Map any pair/alias ("BTCUSD", "CRYPTO:BTCUSD", legacy "BTC-USD", "BTCUSDT", "BTC") to its Coin. */
export function coinByPair(pair: string): Coin | undefined {
  const clean = String(pair || "").trim().toUpperCase();
  if (!clean) return undefined;
  const stripped = clean.includes(":") ? clean.split(":")[1] : clean;
  return COINS.find(
    (c) => c.pair === stripped || c.symbol === stripped || `${c.symbol}-USD` === stripped || `${c.symbol}USDT` === stripped,
  );
}

export function coinBySymbol(symbol: string): Coin | undefined {
  return COINS.find((c) => c.symbol === symbol.toUpperCase());
}

/** Normalize a crypto pair/symbol to its Delta source symbol (e.g. "BTC-USD" / "BTCUSDT" -> "BTCUSD"). */
export function toDeltaSymbol(pairOrSymbol: string): string {
  const clean = String(pairOrSymbol || "").trim().toUpperCase();
  const withoutVenue = clean.includes(":") ? clean.split(":")[1] : clean;
  const stripped = withoutVenue.replace(/-(CRYPTO|PERP)$/i, "");
  if (stripped.includes("_")) return stripped; // e.g. BTC_INR
  if (stripped.includes("-")) return stripped.replace(/-USDT?$/i, "USD").replace(/-/g, "");
  if (stripped.endsWith("USDT") && stripped.length > 4) return `${stripped.slice(0, -4)}USD`;
  if (stripped.endsWith("USD") && stripped.length > 3) return stripped;
  return `${stripped}USD`;
}
