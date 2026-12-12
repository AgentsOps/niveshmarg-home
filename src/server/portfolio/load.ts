/** What the portfolio pages need: the user's trades, live Delta Exchange prices and summary. */
import "server-only";
import { computePositions, type Trade } from "@/lib/portfolio/positions";
import { summarize, type Quote, type Summary } from "@/lib/portfolio/summary";
import { authDb } from "@/server/auth/dal";
import { getMarketTickers } from "@/server/market/tickers";
import { listTrades } from "./store";

export interface PortfolioData {
  trades: Trade[];
  prices: Record<string, number>;
  quotes: Record<string, Quote>;
  summary: Summary;
  pricesLoaded: boolean;
}

const DAY = 86_400_000;

export async function loadPortfolio(userId: number, now = Date.now()): Promise<PortfolioData> {
  const db = await authDb();
  if (!db) throw new Error("No database configured.");
  const [trades, tickers] = await Promise.all([listTrades(db, userId), getMarketTickers()]);
  const quotes = new Map<string, Quote>();
  const prices: Record<string, number> = {};
  for (const t of tickers) {
    const q = { price: t.price, changePct: t.changePct };
    quotes.set(t.pair, q);
    prices[t.pair] = t.price;
    // Also index legacy *USDT / *-USD / CRYPTO:* keys so existing saved transactions value seamlessly
    if (t.symbol) {
      for (const alias of [`${t.symbol}USDT`, `${t.symbol}-USD`, `CRYPTO:${t.pair}`]) {
        quotes.set(alias, q);
        prices[alias] = t.price;
      }
    }
  }
  return {
    trades,
    prices,
    quotes: Object.fromEntries(quotes),
    summary: summarize(
      computePositions(trades),
      quotes,
      trades.filter((t) => t.executedAt > now - DAY),
    ),
    pricesLoaded: tickers.length > 0,
  };
}
