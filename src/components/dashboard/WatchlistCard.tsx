"use client";
/**
 * The user's watchlist: each followed market's price, quote currency, source, 24h change and range,
 * volume and a 7-day line. Subscribes watched pairs to /api/market/stream for live updates.
 */
import Link from "@/components/shell/NavigationLink";
import { useEffect, useMemo, useState, useTransition } from "react";
import Badge from "@/components/ui/Badge";
import Button, { buttonClass, IconButton } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import ChangePill from "@/components/ui/ChangePill";
import CoinIcon from "@/components/ui/CoinIcon";
import DataTable, { type Column } from "@/components/ui/DataTable";
import Icon from "@/components/ui/Icon";
import Menu from "@/components/ui/Menu";
import Notice from "@/components/ui/Notice";
import Sparkline from "@/components/ui/Sparkline";
import { EmptyState } from "@/components/ui/States";
import { coinByPair, COINS } from "@/lib/crypto/coins";
import type { CoinRow } from "@/lib/crypto/rows";
import { formatCompact, formatPrice } from "@/lib/format/numbers";
import type { StreamQuoteEvent } from "@/lib/market/types";
import { unwatchAction, watchAction } from "@/server/watchlist/actions";
import s from "./dashboard.module.css";

export type WatchRow = CoinRow;

const STARTERS = ["CRYPTO:BTCUSD", "CRYPTO:ETHUSD", "CRYPTO:SOLUSD"];

function sourceLabel(provider?: string): string {
  return provider === "oanda" ? "OANDA" : "Crypto";
}

export default function WatchlistCard({ rows }: { rows: WatchRow[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<Record<string, StreamQuoteEvent>>({});

  const streamIds = useMemo(
    () => rows.map((r) => r.marketId ?? (r.pair.includes(":") ? r.pair : `CRYPTO:${r.pair}`)),
    [rows],
  );
  const streamKey = streamIds.join(",");

  useEffect(() => {
    if (!streamIds.length) return;
    const es = new EventSource(`/api/market/stream?ids=${encodeURIComponent(streamKey)}`);
    const onQuotes = (ev: MessageEvent) => {
      try {
        const batch = JSON.parse(String(ev.data)) as StreamQuoteEvent[];
        if (!Array.isArray(batch) || !batch.length) return;
        setLive((prev) => {
          const next = { ...prev };
          for (const item of batch) next[item.marketId] = item;
          return next;
        });
      } catch {
        /* ignore malformed frame */
      }
    };
    es.addEventListener("quotes", onQuotes);
    return () => {
      es.removeEventListener("quotes", onQuotes);
      es.close();
    };
  }, [streamKey, streamIds.length]);

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
    });

  const watched = new Set(rows.flatMap((r) => [r.pair, r.marketId ?? "", `${r.symbol ?? ""}USDT`, `CRYPTO:${r.symbol ?? ""}-USD`]));
  const addable = COINS.filter((c) => !watched.has(`CRYPTO:${c.symbol}-USD`) && !watched.has(c.pair));

  const chartHref = (r: WatchRow) => {
    const id = r.marketId ?? coinByPair(r.pair)?.chartId ?? (r.pair.includes(":") ? r.pair : `CRYPTO:${r.pair}`);
    return `/go/chart/${id}`;
  };

  const columns: Column<WatchRow>[] = [
    {
      key: "coin",
      header: "Coin",
      cell: (r) => {
        const coin = coinByPair(r.pair);
        const sym = r.symbol ?? coin?.symbol ?? r.pair;
        const label = r.name ?? coin?.name ?? r.pair;
        const quote = r.quote ?? "USD";
        const href = chartHref(r);
        const name = (
          <strong>
            {label}
            {r.held ? (
              <span className={s.held}>
                <Badge tone="brand">Held</Badge>
              </span>
            ) : null}
          </strong>
        );
        return (
          <span className={s.coin}>
            <CoinIcon symbol={sym} iconUrl={r.iconUrl} size={32} />
            <span>
              <Link href={href} prefetch={false} onClick={(e) => e.stopPropagation()} style={{ textDecoration: "none" }}>
                {name}
              </Link>
              <small>
                {sym}/{quote} · {sourceLabel(r.provider)}
                {r.category ?? coin?.category ? ` · ${r.category ?? coin?.category}` : ""}
              </small>
            </span>
          </span>
        );
      },
    },
    {
      key: "price",
      header: "Price",
      align: "right",
      cell: (r) => {
        const id = r.marketId ?? (r.pair.includes(":") ? r.pair : `CRYPTO:${r.pair}`);
        const q = live[id];
        const price = q?.price ?? r.price;
        const changePct = q?.changePct ?? r.changePct;
        const quote = r.quote ?? "USD";
        return (
          <span className={s.mono}>
            {price === null ? "—" : `${formatPrice(price)} ${quote}`}
            <span className={s.sub}>{changePct === null ? null : <ChangePill value={changePct} plain />}</span>
          </span>
        );
      },
    },
    {
      key: "range",
      header: "24h range",
      align: "right",
      hideBelow: "lg",
      cell: (r) => {
        const id = r.marketId ?? (r.pair.includes(":") ? r.pair : `CRYPTO:${r.pair}`);
        const q = live[id];
        const high = q?.high24h ?? r.high;
        const low = q?.low24h ?? r.low;
        return low === null || high === null ? (
          "—"
        ) : (
          <span className={s.mono}>
            {formatPrice(high)}
            <span className={s.sub}>{formatPrice(low)}</span>
          </span>
        );
      },
    },
    {
      key: "volume",
      header: "24h volume",
      align: "right",
      hideBelow: "md",
      cell: (r) => {
        const id = r.marketId ?? (r.pair.includes(":") ? r.pair : `CRYPTO:${r.pair}`);
        const vol = live[id]?.volume24h ?? r.volume;
        return <span className={s.mono}>{vol === null ? "—" : formatCompact(vol, { currency: true })}</span>;
      },
    },
    {
      key: "week",
      header: "7 days",
      align: "right",
      hideBelow: "md",
      cell: (r) => (r.week.length > 1 ? <Sparkline values={r.week} width={110} height={34} label={`${r.name ?? coinByPair(r.pair)?.name ?? r.pair}, last 7 days`} /> : "—"),
    },
    {
      key: "remove",
      header: "Remove",
      srHeader: true,
      align: "right",
      width: 48,
      cell: (r) => (
        <IconButton
          icon="close"
          size="sm"
          plain
          label={`Remove ${r.name ?? coinByPair(r.pair)?.name ?? r.pair} from the watchlist`}
          disabled={pending}
          onClick={(e) => {
            e.stopPropagation();
            run(() => unwatchAction(r.pair));
          }}
        />
      ),
    },
  ];

  const addMenu = addable.length ? (
    <Menu
      label="Add a coin to the watchlist"
      className={buttonClass({ variant: "secondary", size: "sm" })}
      items={addable.map((c) => ({ label: `${c.name} (${c.symbol}/USD)`, onSelect: () => run(() => watchAction([`CRYPTO:${c.symbol}-USD`])) }))}
    >
      <Icon name="plus" size={16} />
      <span aria-hidden="true">Add coin</span>
    </Menu>
  ) : null;

  return (
    <Card title="Watchlist" subtitle={rows.length ? `${rows.length} watched · Browse Markets to add any pair` : "Coins you follow"} actions={rows.length ? addMenu : null} flush={rows.length > 0}>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      {rows.length ? (
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.pair}
          caption="Watchlist"
          onRowClick={(r) => {
            window.open(chartHref(r), "_blank", "noopener,noreferrer");
          }}
        />
      ) : (
        <EmptyState
          icon="watchlist"
          title="Nothing on your watchlist"
          action={
            <Button icon="plus" disabled={pending} onClick={() => run(() => watchAction(STARTERS))}>
              Watch Bitcoin, Ethereum and Solana
            </Button>
          }
        >
          Follow pairs from Markets or start with BTC, ETH, and SOL to track live prices and 7-day trends.
        </EmptyState>
      )}
    </Card>
  );
}
