"use client";
/**
 * The user's watchlist: each coin's price, 24h change and range, volume and a 7-day line. Coins
 * held are marked. Rows of coins the chart has open it. "Add coin" lists the coins not watched;
 * the × on a row removes it.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Badge from "@/components/ui/Badge";
import Button, { buttonClass, IconButton } from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import Card from "@/components/ui/Card";
import ChangePill from "@/components/ui/ChangePill";
import CoinIcon from "@/components/ui/CoinIcon";
import DataTable, { type Column } from "@/components/ui/DataTable";
import Menu from "@/components/ui/Menu";
import Notice from "@/components/ui/Notice";
import Sparkline from "@/components/ui/Sparkline";
import { EmptyState } from "@/components/ui/States";
import { coinByPair, COINS } from "@/lib/crypto/coins";
import { formatCompact, formatPrice } from "@/lib/format/numbers";
import { unwatchAction, watchAction } from "@/server/watchlist/actions";
import s from "./dashboard.module.css";

export interface WatchRow {
  pair: string;
  /** Null when Binance had no data for it. */
  price: number | null;
  changePct: number | null;
  low: number | null;
  high: number | null;
  volume: number | null;
  /** 4-hour closes over 7 days. */
  week: number[];
  held: boolean;
}

const STARTERS = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];

export default function WatchlistCard({ rows }: { rows: WatchRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
    });

  const watched = new Set(rows.map((r) => r.pair));
  const addable = COINS.filter((c) => !watched.has(c.pair));
  const chartHref = (pair: string) => {
    const id = coinByPair(pair)?.chartId;
    return id ? `/go/chart/${id}` : null;
  };

  const columns: Column<WatchRow>[] = [
    {
      key: "coin",
      header: "Coin",
      cell: (r) => {
        const coin = coinByPair(r.pair);
        const href = chartHref(r.pair);
        const name = (
          <strong>
            {coin?.name ?? r.pair}
            {r.held ? (
              <span className={s.held}>
                <Badge tone="brand">Held</Badge>
              </span>
            ) : null}
          </strong>
        );
        return (
          <span className={s.coin}>
            <CoinIcon symbol={coin?.symbol ?? r.pair} size={32} />
            <span>
              {href ? (
                <Link href={href} prefetch={false} onClick={(e) => e.stopPropagation()} style={{ textDecoration: "none" }}>
                  {name}
                </Link>
              ) : (
                name
              )}
              <small>
                {coin?.symbol} · {coin?.category}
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
      cell: (r) => (
        <span className={s.mono}>
          {r.price === null ? "—" : formatPrice(r.price)}
          <span className={s.sub}>{r.changePct === null ? null : <ChangePill value={r.changePct} plain />}</span>
        </span>
      ),
    },
    {
      key: "range",
      header: "24h range",
      align: "right",
      hideBelow: "lg",
      cell: (r) =>
        r.low === null || r.high === null ? (
          "—"
        ) : (
          <span className={s.mono}>
            {formatPrice(r.high)}
            <span className={s.sub}>{formatPrice(r.low)}</span>
          </span>
        ),
    },
    { key: "volume", header: "24h volume", align: "right", hideBelow: "md", cell: (r) => <span className={s.mono}>{r.volume === null ? "—" : formatCompact(r.volume, { currency: true })}</span> },
    {
      key: "week",
      header: "7 days",
      align: "right",
      hideBelow: "md",
      cell: (r) => (r.week.length > 1 ? <Sparkline values={r.week} width={110} height={34} label={`${coinByPair(r.pair)?.name ?? r.pair}, last 7 days`} /> : "—"),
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
          label={`Remove ${coinByPair(r.pair)?.name ?? r.pair} from the watchlist`}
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
      items={addable.map((c) => ({ label: `${c.name} (${c.symbol})`, onSelect: () => run(() => watchAction([c.pair])) }))}
    >
      <Icon name="plus" size={16} />
      <span aria-hidden="true">Add coin</span>
    </Menu>
  ) : null;

  return (
    <Card title="Watchlist" subtitle={rows.length ? `${rows.length} of ${COINS.length} coins` : "Coins you follow"} actions={rows.length ? addMenu : null} flush={rows.length > 0}>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      {rows.length ? (
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.pair}
          caption="Watchlist"
          onRowClick={(r) => {
            const href = chartHref(r.pair);
            if (href) router.push(href);
          }}
          rowClassName={(r) => (chartHref(r.pair) ? undefined : s.noClick)}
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
          Follow coins here to see their price, 24-hour move and week at a glance.
        </EmptyState>
      )}
    </Card>
  );
}
