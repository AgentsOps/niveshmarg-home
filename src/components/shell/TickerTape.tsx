"use client";
/**
 * The ticker tape across the top: each coin's price, quote currency, 24-hour change and a 24-hour
 * line. Starts from the server's snapshot, then subscribes to one batched SSE quote stream
 * (/api/market/stream) redrawn at most once a second.
 */
import Link from "@/components/shell/NavigationLink";
import { useEffect, useMemo, useRef, useState } from "react";
import ChangePill from "@/components/ui/ChangePill";
import CoinIcon from "@/components/ui/CoinIcon";
import Sparkline from "@/components/ui/Sparkline";
import { coinByPair } from "@/lib/crypto/coins";
import { formatPrice } from "@/lib/format/numbers";
import type { StreamQuoteEvent } from "@/lib/market/types";
import type { MarketTicker } from "@/server/market/tickers";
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
  const sym = t.symbol ?? coin?.symbol ?? t.pair;
  const label = t.name ?? coin?.name ?? "";
  const quote = t.quote ?? "USDT";
  const price = live?.price ?? t.price;
  const change = live?.changePct ?? t.changePct;
  const spark = t.spark.length > 1 ? [...t.spark.slice(0, -1), price] : t.spark;
  const marketId = t.marketId ?? coin?.chartId ?? (t.pair.includes(":") ? t.pair : `CRYPTO:${t.pair}`);

  const body = (
    <>
      <CoinIcon symbol={sym} iconUrl={t.iconUrl} size={28} />
      <span className={s.tickName}>
        <strong>{sym}/{quote}</strong>
        <span>{label}</span>
      </span>
      <Sparkline values={spark} width={64} height={26} tone={change > 0 ? "up" : change < 0 ? "down" : "flat"} />
      <span className={s.tickPrice}>
        <strong>{formatPrice(price)}</strong>
        <ChangePill value={change} plain label={label || sym} />
      </span>
    </>
  );

  return (
    <Link href={`/go/chart/${marketId}`} className={s.tick} prefetch={false} tabIndex={hidden ? -1 : undefined} aria-hidden={hidden || undefined}>
      {body}
    </Link>
  );
}

export default function TickerTape({ initial }: { initial: MarketTicker[] }) {
  const [live, setLive] = useState<Record<string, Live>>({});
  const pending = useRef<Record<string, Live>>({});

  const ids = useMemo(
    () => initial.map((t) => t.marketId ?? (t.pair.includes(":") ? t.pair : `CRYPTO:${t.pair}`)),
    [initial],
  );
  const idsKey = ids.join(",");

  useEffect(() => {
    if (!ids.length) return;
    const es = new EventSource(`/api/market/stream?ids=${encodeURIComponent(idsKey)}`);
    const onQuotes = (ev: MessageEvent) => {
      try {
        const batch = JSON.parse(String(ev.data)) as StreamQuoteEvent[];
        if (!Array.isArray(batch)) return;
        for (const q of batch) {
          if (q.price > 0) {
            pending.current[q.marketId] = {
              price: q.price,
              changePct: q.changePct ?? 0,
            };
          }
        }
      } catch {
        /* ignore malformed frame */
      }
    };
    es.addEventListener("quotes", onQuotes);
    const flush = setInterval(() => {
      if (!Object.keys(pending.current).length) return;
      const batch = pending.current;
      pending.current = {};
      setLive((prev) => ({ ...prev, ...batch }));
    }, 1000);
    return () => {
      es.removeEventListener("quotes", onQuotes);
      es.close();
      clearInterval(flush);
    };
  }, [idsKey, ids.length]);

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
          {initial.map((t) => {
            const key = t.marketId ?? (t.pair.includes(":") ? t.pair : `CRYPTO:${t.pair}`);
            return <Item key={key} t={t} live={live[key]} />;
          })}
        </div>
        {/* a second copy makes the loop seamless; hidden from screen readers and the tab order */}
        <div className={s.tapeRun} aria-hidden="true">
          {initial.map((t) => {
            const key = t.marketId ?? (t.pair.includes(":") ? t.pair : `CRYPTO:${t.pair}`);
            return <Item key={key} t={t} live={live[key]} hidden />;
          })}
        </div>
      </div>
    </div>
  );
}
