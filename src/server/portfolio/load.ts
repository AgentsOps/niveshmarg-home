/** What the portfolio pages need: the user's trades, live prices and the summary from them. */
import "server-only";
import { computePositions, type Trade } from "@/lib/portfolio/positions";
import { summarize, type Quote, type Summary } from "@/lib/portfolio/summary";
import { authDb } from "@/server/auth/dal";
import { getMarketTickers } from "@/server/market/tickers";
import { listTrades } from "./store";

export interface PortfolioData {
  /** Every trade of the user's, newest first. */
  trades: Trade[];
  /** Live price by pair, for the transaction dialog. */
  prices: Record<string, number>;
  /** Price and 24h change by pair. */
  quotes: Record<string, Quote>;
  summary: Summary;
  /** False when Binance couldn't be reached (values are then missing). */
  pricesLoaded: boolean;
}

const DAY = 86_400_000;

export async function loadPortfolio(userId: number, now = Date.now()): Promise<PortfolioData> {
  const db = await authDb();
  if (!db) throw new Error("No database configured.");
  const [trades, tickers] = await Promise.all([listTrades(db, userId), getMarketTickers()]);
  const quotes = new Map<string, Quote>(tickers.map((t) => [t.pair, { price: t.price, changePct: t.changePct }]));
  return {
    trades,
    prices: Object.fromEntries(tickers.map((t) => [t.pair, t.price])),
    quotes: Object.fromEntries(quotes),
    summary: summarize(
      computePositions(trades),
      quotes,
      trades.filter((t) => t.executedAt > now - DAY),
    ),
    pricesLoaded: tickers.length > 0,
  };
}

