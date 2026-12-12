"use client";
/**
 * Every dashboard coin: price, 24h change and range, volume and a 7-day line, sortable and
 * filtered by category. The star adds a coin to the watchlist or takes it off; coins the chart
 * has open it.
 */
import Link from "@/components/shell/NavigationLink";
import { useState, useTransition } from "react";
import s from "@/components/dashboard/dashboard.module.css";
import Badge from "@/components/ui/Badge";
import { IconButton } from "@/components/ui/Button";
import ChangePill from "@/components/ui/ChangePill";
import CoinIcon from "@/components/ui/CoinIcon";
import DataTable, { type Column, type SortState } from "@/components/ui/DataTable";
import Notice from "@/components/ui/Notice";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Sparkline from "@/components/ui/Sparkline";
import { coinByPair, COINS, type CoinCategory } from "@/lib/crypto/coins";
import { sortCoinRows, type CoinRow, type SortKey } from "@/lib/crypto/rows";
import { formatCompact, formatPrice } from "@/lib/format/numbers";
import { unwatchAction, watchAction } from "@/server/watchlist/actions";

type Filter = "all" | "held" | "watched" | CoinCategory;

const nameOf = (pair: string) => coinByPair(pair)?.name ?? pair;

export default function MarketsTable({ rows }: { rows: CoinRow[] }) {
  const [sort, setSort] = useState<SortState>({ key: "volume", dir: "desc" });
  const [filter, setFilter] = useState<Filter>("all");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const categories = [...new Set(COINS.map((c) => c.category))];
  const options: { value: Filter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "watched", label: "Watched" },
    { value: "held", label: "Held" },
    ...categories.map((c) => ({ value: c, label: c })),
  ];

  const shown = sortCoinRows(
    rows.filter((r) => filter === "all" || (filter === "held" ? r.held : filter === "watched" ? r.watched : coinByPair(r.pair)?.category === filter)),
    sort.key as SortKey,
    sort.dir,
    nameOf,
  );

  const onSort = (key: string) => setSort((cur) => (cur.key === key ? { key, dir: cur.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" }));

  const toggle = (r: CoinRow) =>
    start(async () => {
      setError(null);
      const res = r.watched ? await unwatchAction(r.pair) : await watchAction([r.pair]);
      if (res.error) setError(res.error);
    });

  const columns: Column<CoinRow>[] = [
    {
      key: "watch",
      header: "Watch",
      srHeader: true,
      width: 44,
      cell: (r) => (
        <IconButton
          icon="watchlist"
          size="sm"
          plain
          label={r.watched ? `Remove ${nameOf(r.pair)} from the watchlist` : `Add ${nameOf(r.pair)} to the watchlist`}
          aria-pressed={r.watched}
          className={r.watched ? s.starOn : undefined}
          disabled={pending}
          onClick={() => toggle(r)}
        />
      ),
    },
    {
      key: "name",
      header: "Coin",
      sortable: true,
      cell: (r) => {
        const coin = coinByPair(r.pair);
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
              {coin?.chartId ? (
                <Link href={`/go/chart/${coin.chartId}`} prefetch={false} style={{ textDecoration: "none" }} title={`Open the ${coin.name} chart`}>
                  {name}
                </Link>
              ) : (
                name
              )}
              <small>
                {coin?.symbol}
                <span className={s.wideOnly}> · {coin?.category}</span>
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
      sortable: true,
      cell: (r) => (
        <span className={s.mono}>
          {r.price === null ? "—" : formatPrice(r.price)}
          {/* the 24h column hides on phones; the change shows here instead */}
          {r.changePct === null ? null : (
            <span className={`${s.sub} ${s.narrowOnly}`}>
              <ChangePill value={r.changePct} plain />
            </span>
          )}
        </span>
      ),
    },
    { key: "change", header: "24h", align: "right", sortable: true, hideBelow: "md", cell: (r) => (r.changePct === null ? "—" : <ChangePill value={r.changePct} />) },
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
    { key: "volume", header: "24h volume", align: "right", sortable: true, hideBelow: "md", cell: (r) => <span className={s.mono}>{r.volume === null ? "—" : formatCompact(r.volume, { currency: true })}</span> },
    {
      key: "week",
      header: "7 days",
      align: "right",
      hideBelow: "md",
      cell: (r) => (r.week.length > 1 ? <Sparkline values={r.week} width={110} height={34} label={`${nameOf(r.pair)}, last 7 days`} /> : "—"),
    },
  ];

  return (
    <>
      <div className={s.toolbar}>
        <SegmentedControl label="Show" size="sm" options={options} value={filter} onChange={setFilter} />
      </div>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      <DataTable
        columns={columns}
        rows={shown}
        rowKey={(r) => r.pair}
        sort={sort}
        onSort={onSort}
        caption="Markets"
        empty={<p className={s.emptyRow}>No coins here yet.</p>}
      />
    </>
  );
}
