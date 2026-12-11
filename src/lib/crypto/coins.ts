/**
 * The coins the dashboard covers: ten large Binance USDT pairs. Icons are CC0
 * (public/coins/SOURCE.md). `chartId` is set for those /go/chart can open.
 */
export type CoinCategory = "Store of value" | "Smart contracts" | "Exchange" | "Payments" | "Meme" | "Oracle";

export interface Coin {
  /** BTC */
  symbol: string;
  /** BTCUSDT, the Binance spot pair */
  pair: string;
  name: string;
  category: CoinCategory;
  icon: string;
  /** /go/chart instrument id, when the chart has it */
  chartId?: string;
}

const coin = (symbol: string, name: string, category: CoinCategory, chart = false): Coin => ({
  symbol,
  pair: `${symbol}USDT`,
  name,
  category,
  icon: `/coins/${symbol.toLowerCase()}.svg`,
  chartId: chart ? `BINANCE:${symbol}USDT` : undefined,
});

export const COINS: Coin[] = [
  coin("BTC", "Bitcoin", "Store of value", true),
  coin("ETH", "Ethereum", "Smart contracts", true),
  coin("SOL", "Solana", "Smart contracts", true),
  coin("BNB", "BNB", "Exchange"),
  coin("XRP", "XRP", "Payments"),
  coin("DOGE", "Dogecoin", "Meme"),
  coin("ADA", "Cardano", "Smart contracts"),
  coin("TRX", "TRON", "Smart contracts"),
  coin("AVAX", "Avalanche", "Smart contracts"),
  coin("LINK", "Chainlink", "Oracle"),
];

export function coinByPair(pair: string): Coin | undefined {
  return COINS.find((c) => c.pair === pair.toUpperCase());
}

export function coinBySymbol(symbol: string): Coin | undefined {
  return COINS.find((c) => c.symbol === symbol.toUpperCase());
}
