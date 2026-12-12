"use client";
/**
 * Searchable, paginated Markets table backed by /api/market/catalogue, lazy sparklines
 * (/api/market/sparks), and a single batched SSE quote stream (/api/market/stream) for visible rows.
 */
import Link from "@/components/shell/NavigationLink";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import s from "@/components/dashboard/dashboard.module.css";
import Badge from "@/components/ui/Badge";
import Button, { IconButton } from "@/components/ui/Button";
import ChangePill from "@/components/ui/ChangePill";
import CoinIcon from "@/components/ui/CoinIcon";
import DataTable, { type Column, type SortState } from "@/components/ui/DataTable";
import Notice from "@/components/ui/Notice";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Sparkline from "@/components/ui/Sparkline";
import { formatCompact, formatPrice } from "@/lib/format/numbers";
import type { DataAvailability, MarketCataloguePage, MarketCatalogueRow, StreamQuoteEvent } from "@/lib/market/types";
import { unwatchAction, watchAction } from "@/server/watchlist/actions";

type Filter = "all" | "watched" | "held" | "streamable";

function formatAge(ts: number | null, availability: DataAvailability, now: number): string {
  if (availability === "unavailable") return "Unavailable";
  if (availability === "live") return "Live";
  if (!ts) return availability === "stale" ? "Stale" : "Snapshot";
  const sec = Math.max(0, Math.round((now - ts) / 1000));
  const age = sec < 60 ? `${sec}s` : sec < 3600 ? `${Math.floor(sec / 60)}m` : `${Math.floor(sec / 3600)}h`;
  return `${availability === "stale" ? "Stale" : "Snap"} · ${age} ago`;
}

function sourceLabel(provider: string): string {
  return provider === "oanda" ? "OANDA" : "Crypto";
}

export default function MarketsTable({ initial }: { initial: MarketCataloguePage }) {
  const [data, setData] = useState<MarketCataloguePage>(initial);
  const [sort, setSort] = useState<SortState>({
    key: "rank",
    dir: "asc",
  });
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(initial.page);
  const [loading, setLoading] = useState(false);
  const [sparks, setSparks] = useState<Record<string, number[]>>({});
  const [live, setLive] = useState<Record<string, StreamQuoteEvent>>({});
  const [now, setNow] = useState(() => Date.now());
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const fetchSeq = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);

  const fetchCatalogue = useCallback(async (nextPage: number, nextQ: string, nextFilter: Filter, nextSort: SortState) => {
    const seq = ++fetchSeq.current;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(nextPage),
        pageSize: String(data.pageSize),
        filter: nextFilter,
        sort: nextSort.key,
        dir: nextSort.dir,
      });
      if (nextQ.trim()) qs.set("q", nextQ.trim());
      const res = await fetch(`/api/market/catalogue?${qs.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Catalogue request failed (${res.status})`);
      const next = (await res.json()) as MarketCataloguePage;
      if (fetchSeq.current === seq) {
        setData(next);
        setError(null);
      }
    } catch (err) {
      if (fetchSeq.current === seq) setError((err as Error).message);
    } finally {
      if (fetchSeq.current === seq) setLoading(false);
    }
  }, [data.pageSize]);

  const didMount = useRef(false);
  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    void fetchCatalogue(page, debouncedQuery, filter, sort);
  }, [page, debouncedQuery, filter, sort, fetchCatalogue]);

  const visibleIds = useMemo(() => data.rows.map((r) => r.marketId), [data.rows]);
  const visibleIdsKey = visibleIds.join(",");

  // Lazy-load 7-day sparklines only for visible rows
  useEffect(() => {
    if (!visibleIds.length) return;
    const missing = visibleIds.filter((id) => !(id in sparks));
    if (!missing.length) return;
    let cancelled = false;
    fetch(`/api/market/sparks?ids=${encodeURIComponent(missing.join(","))}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { sparks?: Record<string, number[]> } | null) => {
        if (!cancelled && body?.sparks) {
          setSparks((prev) => ({ ...prev, ...body.sparks }));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [visibleIdsKey, visibleIds, sparks]);

  // Single batched SSE stream for currently visible rows
  useEffect(() => {
    if (!visibleIds.length) return;
    const es = new EventSource(`/api/market/stream?ids=${encodeURIComponent(visibleIdsKey)}`);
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
  }, [visibleIdsKey, visibleIds.length]);

  const onSort = (key: string) => {
    setPage(1);
    setSort((cur) => (cur.key === key ? { key, dir: cur.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" || key === "rank" ? "asc" : "desc" }));
  };

  const toggle = (r: MarketCatalogueRow) =>
    start(async () => {
      setError(null);
      const target = r.marketId;
      const res = r.watched ? await unwatchAction(target) : await watchAction([target]);
      if (res.error) {
        setError(res.error);
        return;
      }
      setData((prev) => ({
        ...prev,
        rows: prev.rows.map((row) => (row.marketId === r.marketId ? { ...row, watched: !r.watched } : row)),
      }));
    });

  const options: { value: Filter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "watched", label: "Watched" },
    { value: "held", label: "Held" },
    { value: "streamable", label: "Stream verified" },
  ];

  const columns: Column<MarketCatalogueRow>[] = [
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
          label={r.watched ? `Remove ${r.name} from the watchlist` : `Add ${r.name} to the watchlist`}
          aria-pressed={r.watched}
          className={r.watched ? s.starOn : undefined}
          disabled={pending}
          onClick={() => toggle(r)}
        />
      ),
    },
    {
      key: "name",
      header: "Market",
      sortable: true,
      cell: (r) => {
        const name = (
          <strong>
            {r.name}
            {r.held ? (
              <span className={s.held}>
                <Badge tone="brand">Held</Badge>
              </span>
            ) : null}
          </strong>
        );
        return (
          <span className={s.coin}>
            <CoinIcon symbol={r.base} iconUrl={r.iconUrl} size={32} />
            <span>
              <Link href={`/go/chart/${r.marketId}`} prefetch={false} style={{ textDecoration: "none" }} title={`Open the ${r.name} (${r.quote}) chart`}>
                {name}
              </Link>
              <small>
                {r.base}/{r.quote}
                <span className={s.wideOnly}> · {sourceLabel(r.provider)}{r.category ? ` · ${r.category}` : ""}</span>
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
      cell: (r) => {
        const q = live[r.marketId];
        const price = q?.price ?? r.price;
        const changePct = q?.changePct ?? r.changePct;
        const availability = q?.availability ?? r.availability;
        const ts = q?.upstreamTs ?? q?.receiptTs ?? r.upstreamTs ?? r.receiptTs;
        const ageText = formatAge(ts, availability, now);
        return (
          <span className={s.mono}>
            {price === null ? "—" : `${formatPrice(price)} ${r.quote}`}
            <span className={`${s.sub} ${availability === "live" ? s.availLive : availability === "stale" ? s.availStale : ""}`}>
              {ageText} · {sourceLabel(r.provider)}
            </span>
            {changePct === null ? null : (
              <span className={`${s.sub} ${s.narrowOnly}`}>
                <ChangePill value={changePct} plain />
              </span>
            )}
          </span>
        );
      },
    },
    {
      key: "change",
      header: "24h",
      align: "right",
      sortable: true,
      hideBelow: "md",
      cell: (r) => {
        const changePct = live[r.marketId]?.changePct ?? r.changePct;
        return changePct === null ? "—" : <ChangePill value={changePct} />;
      },
    },
    {
      key: "range",
      header: "24h range",
      align: "right",
      hideBelow: "lg",
      cell: (r) => {
        const q = live[r.marketId];
        const high = q?.high24h ?? r.high24h;
        const low = q?.low24h ?? r.low24h;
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
      sortable: true,
      hideBelow: "md",
      cell: (r) => {
        const vol = live[r.marketId]?.volume24h ?? r.volume24h;
        return (
          <span className={s.mono}>
            {vol === null ? "—" : formatCompact(vol, { currency: r.quote === "USD" || r.quote === "USDT" })}
            {vol !== null ? <span className={s.sub}>{r.volumeUnit}</span> : null}
          </span>
        );
      },
    },
    {
      key: "week",
      header: "7 days",
      align: "right",
      hideBelow: "md",
      cell: (r) => {
        const series = sparks[r.marketId];
        return series && series.length > 1 ? <Sparkline values={series} width={110} height={34} label={`${r.name}, last 7 days`} /> : "—";
      },
    },
  ];

  const cov = data.coverage;
  const startRow = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const endRow = Math.min(data.total, data.page * data.pageSize);

  return (
    <>
      <div className={s.coverageBar}>
        <span>
          Source: <strong>{sourceLabel(cov.provider)}</strong> ({cov.quote}) · Discovered{" "}
          <strong>{cov.discoveredCount.toLocaleString()}</strong>
          {cov.reportedTotal ? ` of ${cov.reportedTotal.toLocaleString()}` : ""} pairs · Snapshots:{" "}
          <strong>{cov.snapshotCount.toLocaleString()}</strong> · Stream verified:{" "}
          <strong>{cov.streamVerifiedCount.toLocaleString()}</strong>
        </span>
        {loading ? <span>Updating…</span> : null}
      </div>
      <div className={s.toolbar}>
        <SegmentedControl
          label="Show"
          size="sm"
          options={options}
          value={filter}
          onChange={(v) => {
            setPage(1);
            setFilter(v);
          }}
        />
        <div className={s.searchWrap}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search symbol or name (e.g. BTC, SOL, PEPE)…"
            aria-label="Search crypto markets"
            className={s.searchInput}
          />
        </div>
      </div>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      <DataTable
        columns={columns}
        rows={data.rows}
        rowKey={(r) => r.marketId}
        sort={sort}
        onSort={onSort}
        caption="Markets"
        empty={<p className={s.emptyRow}>{debouncedQuery ? `No markets matching “${debouncedQuery}”.` : "No markets here yet."}</p>}
      />
      <div className={s.pagination}>
        <span>
          Showing {startRow.toLocaleString()}–{endRow.toLocaleString()} of {data.total.toLocaleString()} markets (page {data.page} of{" "}
          {data.totalPages.toLocaleString()})
        </span>
        <div className={s.pageBtns}>
          <Button
            variant="secondary"
            size="sm"
            disabled={loading || data.page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={loading || data.page >= data.totalPages}
            onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
          >
            Next
          </Button>
        </div>
      </div>
    </>
  );
}
