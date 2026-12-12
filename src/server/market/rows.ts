/**
 * Market figures for the user's watchlist and dashboard, backed by Delta Exchange.
 */
import "server-only";
import { COINS, coinByPair } from "@/lib/crypto/coins";
import type { CoinRow } from "@/lib/crypto/rows";
import { computePositions } from "@/lib/portfolio/positions";
import { authDb } from "@/server/auth/dal";
import { listTrades } from "@/server/portfolio/store";
import { listWatchlist } from "@/server/watchlist/store";
import { resolveMarket } from "./catalogue";
import { fetchDeltaCandles } from "./delta";
import { deltaMarketAdapter } from "./providers/delta";
import { getMarketTickers, getWeekSparks } from "./tickers";

export interface CoinRows {
  all: CoinRow[];
  watched: CoinRow[];
  pricesLoaded: boolean;
}

export async function loadCoinRows(userId: number): Promise<CoinRows> {
  const db = await authDb();
  if (!db) throw new Error("No database configured.");

  const [watchlist, trades, tickers, weeks] = await Promise.all([
    listWatchlist(db, userId),
    listTrades(db, userId),
    getMarketTickers(),
    getWeekSparks(),
  ]);

  const byPair = new Map(tickers.map((t) => [t.pair, t]));
  const held = new Set(computePositions(trades).filter((p) => p.qty > 0).map((p) => p.symbol.toUpperCase()));
  const watching = new Set(watchlist.map((w) => w.toUpperCase()));

  const all = COINS.map((c): CoinRow => {
    const t = byPair.get(c.pair);
    const legacyPair = `${c.symbol}USDT`;
    return {
      pair: c.pair,
      marketId: c.chartId,
      symbol: c.symbol,
      name: c.name,
      category: c.category,
      quote: "USD",
      provider: "delta",
      sourceSymbol: c.pair,
      iconUrl: c.icon,
      price: t?.price ?? null,
      changePct: t?.changePct ?? null,
      low: t?.low ?? null,
      high: t?.high ?? null,
      volume: t?.volume ?? null,
      week: weeks[c.pair] ?? [],
      held: held.has(c.pair) || held.has(legacyPair) || held.has(c.chartId),
      watched: watching.has(c.pair) || watching.has(c.chartId) || watching.has(legacyPair),
      availability: t ? "snapshot" : "unavailable",
    };
  });

  const byKey = new Map<string, CoinRow>();
  for (const r of all) {
    byKey.set(r.pair, r);
    if (r.marketId) byKey.set(r.marketId, r);
    if (r.symbol) byKey.set(`${r.symbol}USDT`, r);
  }

  const extraIds = watchlist.filter((w) => !byKey.has(w.toUpperCase()));
  const resolvedExtras = await Promise.all(extraIds.map((id) => resolveMarket(id)));

  const deltaSyms = resolvedExtras
    .map((r) => (r?.activeProvider === "delta" ? r.sourceSymbol : null))
    .filter((s): s is string => Boolean(s));

  const [deltaQuotes, extraSparks] = await Promise.all([
    deltaSyms.length ? deltaMarketAdapter.fetchQuotes(deltaSyms).catch(() => []) : Promise.resolve([]),
    Promise.all(
      resolvedExtras.map((r) =>
        r?.activeProvider === "delta" && r.sourceSymbol
          ? fetchDeltaCandles(r.sourceSymbol, "4h", 42)
              .then((bars) => bars.map((b) => b.close))
              .catch(() => [] as number[])
          : Promise.resolve([] as number[]),
      ),
    ),
  ]);

  const quoteBySource = new Map(deltaQuotes.map((q) => [q.sourceSymbol, q]));

  const watched: CoinRow[] = [];
  const seenWatched = new Set<string>();
  watchlist.forEach((rawSym) => {
    const legacy = byKey.get(rawSym.toUpperCase());
    if (legacy) {
      if (!seenWatched.has(legacy.marketId ?? legacy.pair)) {
        seenWatched.add(legacy.marketId ?? legacy.pair);
        watched.push(legacy);
      }
      return;
    }
    const extraIdx = extraIds.indexOf(rawSym);
    const res = extraIdx >= 0 ? resolvedExtras[extraIdx] : null;
    if (!res || seenWatched.has(res.identity.marketId)) return;
    seenWatched.add(res.identity.marketId);
    const liveQ = res.sourceSymbol ? quoteBySource.get(res.sourceSymbol) : undefined;
    const snap = liveQ ?? res.lastSnapshot;
    const coin = coinByPair(res.identity.base);
    watched.push({
      pair: res.identity.marketId,
      marketId: res.identity.marketId,
      symbol: res.identity.base,
      name: res.identity.name,
      category: res.identity.category ?? coin?.category ?? null,
      quote: res.identity.quote,
      provider: "delta",
      sourceSymbol: res.sourceSymbol ?? res.identity.sourceSymbol,
      iconUrl: res.identity.iconUrl ?? coin?.icon ?? null,
      price: snap?.price ?? null,
      changePct: snap?.changePct ?? null,
      low: snap?.low24h ?? null,
      high: snap?.high24h ?? null,
      volume: snap?.volume24h ?? null,
      week: extraSparks[extraIdx] ?? [],
      held:
        held.has(res.identity.marketId) ||
        held.has(res.sourceSymbol ?? "") ||
        held.has(`${res.identity.base}-USD`) ||
        held.has(`${res.identity.base}USDT`),
      watched: true,
      availability: snap?.availability ?? "unavailable",
      upstreamTs: snap?.upstreamTs ?? null,
      stale: snap?.stale ?? false,
    });
  });

  return {
    all,
    watched,
    pricesLoaded: tickers.length > 0 || watched.some((w) => w.price !== null),
  };
}
