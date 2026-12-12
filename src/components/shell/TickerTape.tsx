"use client";
/**
 * The ticker tape across the top: each coin's price, 24-hour change and a 24-hour line. Starts
 * from the server's snapshot, then follows Binance's miniTicker stream (one shared socket per
 * tab), redrawn at most once a second. Scrolls on its own, pauses on hover or focus, and stands
 * still for people who prefer reduced motion.
 */
import Link from "@/components/shell/NavigationLink";
import { useEffect, useRef, useState } from "react";
import ChangePill from "@/components/ui/ChangePill";
import CoinIcon from "@/components/ui/CoinIcon";
import Sparkline from "@/components/ui/Sparkline";
import { coinByPair } from "@/lib/crypto/coins";
import { formatPrice } from "@/lib/format/numbers";
import type { MarketTicker } from "@/server/market/tickers";
import { binanceStreams } from "@/gochart/live/binance";
import s from "./shell.module.css";

interface Live {
  price: number;
  changePct: number;
}

/** A miniTicker message ({ c: close, o: open 24h ago }) as price and change. */
export function fromMiniTicker(data: { c?: string; o?: string } | null | undefined): Live | null {
  const price = Number(data?.c);
  const open = Number(data?.o);
  if (!(price > 0) || !(open > 0)) return null;
  return { price, changePct: ((price - open) / open) * 100 };
}

function Item({ t, live, hidden }: { t: MarketTicker; live?: Live; hidden?: boolean }) {
  const coin = coinByPair(t.pair);
  const price = live?.price ?? t.price;
  const change = live?.changePct ?? t.changePct;
  const spark = t.spark.length > 1 ? [...t.spark.slice(0, -1), price] : t.spark;
  const body = (
    <>
      <CoinIcon symbol={coin?.symbol ?? t.pair} size={28} />
      <span className={s.tickName}>
        <strong>{coin?.symbol ?? t.pair}</strong>
        <span>{coin?.name ?? ""}</span>
      </span>
      <Sparkline values={spark} width={64} height={26} tone={change > 0 ? "up" : change < 0 ? "down" : "flat"} />
      <span className={s.tickPrice}>
        <strong>{formatPrice(price)}</strong>
        <ChangePill value={change} plain label={coin?.name} />
      </span>
    </>
  );
  return coin?.chartId ? (
    <Link href={`/go/chart/${coin.chartId}`} className={s.tick} prefetch={false} tabIndex={hidden ? -1 : undefined} aria-hidden={hidden || undefined}>
      {body}
    </Link>
  ) : (
    <span className={s.tick} aria-hidden={hidden || undefined}>
      {body}
    </span>
  );
}

export default function TickerTape({ initial }: { initial: MarketTicker[] }) {
  const [live, setLive] = useState<Record<string, Live>>({});
  const pending = useRef<Record<string, Live>>({});

  useEffect(() => {
    if (!initial.length) return;
    const streams = binanceStreams();
    const offs = initial.map((t) =>
      streams.subscribe(`${t.pair.toLowerCase()}@miniTicker`, (data) => {
        const v = fromMiniTicker(data);
        if (v) pending.current[t.pair] = v;
      }),
    );
    const flush = setInterval(() => {
      if (!Object.keys(pending.current).length) return;
      const batch = pending.current;
      pending.current = {};
      setLive((prev) => ({ ...prev, ...batch }));
    }, 1000);
    return () => {
      offs.forEach((off) => off());
      clearInterval(flush);
    };
  }, [initial]);

  if (!initial.length) {
    return (
      <div className={s.tape}>
        <p className={s.tapeNote}>Market prices are unavailable right now.</p>
      </div>
    );
  }

  return (
    <div className={s.tape} role="region" aria-label="Crypto prices, last 24 hours">
      <div className={s.tapeTrack}>
        <div className={s.tapeRun}>
          {initial.map((t) => (
            <Item key={t.pair} t={t} live={live[t.pair]} />
          ))}
        </div>
        {/* a second copy makes the loop seamless; hidden from screen readers and the tab order */}
        <div className={s.tapeRun} aria-hidden="true">
          {initial.map((t) => (
            <Item key={t.pair} t={t} live={live[t.pair]} hidden />
          ))}
        </div>
      </div>
    </div>
  );
}
