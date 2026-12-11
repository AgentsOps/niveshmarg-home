"use client";
/** Every ui/ piece in its states, for checking the design system in one place (/admin/ui). */
import { useMemo, useState, type ReactNode } from "react";
import Allocation from "@/components/ui/Allocation";
import AreaChart from "@/components/ui/AreaChart";
import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import Button, { IconButton } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import ChangePill from "@/components/ui/ChangePill";
import CoinIcon from "@/components/ui/CoinIcon";
import DataTable, { type Column, type SortState } from "@/components/ui/DataTable";
import Dialog, { dialogActionsClass } from "@/components/ui/Dialog";
import { Field, Input, Select } from "@/components/ui/Field";
import Icon, { ICON_NAMES } from "@/components/ui/Icon";
import { Grid, KeyValue, List, ListItem, Muted } from "@/components/ui/Layout";
import Menu from "@/components/ui/Menu";
import Notice from "@/components/ui/Notice";
import PasswordInput from "@/components/ui/PasswordInput";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Sparkline from "@/components/ui/Sparkline";
import StatTile from "@/components/ui/StatTile";
import { EmptyState, ErrorState, SkeletonLines } from "@/components/ui/States";
import btn from "@/components/ui/ui.module.css";
import { COINS, coinByPair } from "@/lib/crypto/coins";
import { formatCompact, formatPrice } from "@/lib/format/numbers";
import type { MarketTicker } from "@/server/market/tickers";
import { portfolio, volumes, walk } from "./sample";
import s from "./gallery.module.css";

type Range = "1D" | "1W" | "1M" | "3M";
const RANGES = (["1D", "1W", "1M", "3M"] as Range[]).map((value) => ({ value, label: value }));

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className={s.section} aria-labelledby={`g-${title}`}>
      <header>
        <h2 id={`g-${title}`} className={s.title}>
          {title}
        </h2>
        {note ? <p className={s.note}>{note}</p> : null}
      </header>
      {children}
    </section>
  );
}

const TABLE_COLUMNS: Column<MarketTicker>[] = [
  {
    key: "coin",
    header: "Coin",
    sortable: true,
    cell: (t) => {
      const coin = coinByPair(t.pair);
      return (
        <span className={s.coinCell}>
          <CoinIcon symbol={coin?.symbol ?? t.pair} size={28} />
          <span>
            <strong>{coin?.name ?? t.pair}</strong>
            <br />
            <Muted>{coin?.symbol}</Muted>
          </span>
        </span>
      );
    },
  },
  { key: "price", header: "Price", align: "right", sortable: true, cell: (t) => formatPrice(t.price) },
  { key: "change", header: "24h", align: "right", sortable: true, cell: (t) => <ChangePill value={t.changePct} /> },
  { key: "volume", header: "Volume", align: "right", sortable: true, hideBelow: "md", cell: (t) => formatCompact(t.volume) },
  { key: "spark", header: "Last 24h", align: "right", hideBelow: "lg", cell: (t) => <Sparkline values={t.spark} /> },
];

const sortValue = (t: MarketTicker, key: string): number | string =>
  key === "coin" ? (coinByPair(t.pair)?.name ?? t.pair) : key === "price" ? t.price : key === "change" ? t.changePct : t.volume;

export default function Gallery({ tickers }: { tickers: MarketTicker[] }) {
  const [range, setRange] = useState<Range>("1W");
  const [dialog, setDialog] = useState(false);
  const [sort, setSort] = useState<SortState>({ key: "volume", dir: "desc" });
  const [state, setState] = useState<"rows" | "loading" | "empty">("rows");
  const [picked, setPicked] = useState<string | null>(null);

  const price = useMemo(() => {
    const n = { "1D": 96, "1W": 168, "1M": 120, "3M": 90 }[range];
    const step = { "1D": 900_000, "1W": 3_600_000, "1M": 21_600_000, "3M": 86_400_000 }[range];
    return walk(7, n, 92000, 0.012, 0.0002, undefined, step);
  }, [range]);
  const falling = useMemo(() => walk(11, 60, 3400, 0.02, -0.003), []);
  const pf = useMemo(() => portfolio(3), []);

  const rows = useMemo(() => {
    const out = [...tickers];
    out.sort((a, b) => {
      const x = sortValue(a, sort.key);
      const y = sortValue(b, sort.key);
      const c = typeof x === "string" ? x.localeCompare(String(y)) : x - (y as number);
      return sort.dir === "asc" ? c : -c;
    });
    return out;
  }, [tickers, sort]);

  const slices = [
    { key: "btc", label: "Bitcoin", value: 6200, colour: "var(--nm-series-3)", icon: <CoinIcon symbol="BTC" size={22} /> },
    { key: "eth", label: "Ethereum", value: 3100, colour: "var(--nm-series-2)", icon: <CoinIcon symbol="ETH" size={22} /> },
    { key: "sol", label: "Solana", value: 1400, colour: "var(--nm-series-6)", icon: <CoinIcon symbol="SOL" size={22} /> },
    { key: "cash", label: "Cash (USDT)", value: 800, colour: "var(--nm-series-1)" },
  ];

  return (
    <div className={s.gallery}>
      <Section title="Buttons" note="Primary for the main action of a view, accent for buy-like actions, secondary and ghost for the rest.">
        <div className={s.row}>
          <Button>Primary</Button>
          <Button variant="accent" icon="plus">
            Add transaction
          </Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button busy>Working…</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm" variant="secondary" icon="refresh">
            Small
          </Button>
        </div>
        <div className={s.row}>
          <IconButton icon="search" label="Search" />
          <IconButton icon="bell" label="Notifications" count={3} />
          <IconButton icon="more" label="More" plain />
          <IconButton icon="close" label="Close" size="sm" plain />
          <Menu
            label="Example menu"
            className={`${btn.iconBtn}`}
            items={[
              { label: "Open chart", icon: "chart", onSelect: () => setPicked("Open chart") },
              { label: "Add to watchlist", icon: "watchlist", onSelect: () => setPicked("Add to watchlist") },
              "separator",
              { label: "Remove", icon: "close", danger: true, onSelect: () => setPicked("Remove") },
            ]}
          >
            <Icon name="more" size={18} />
          </Menu>
          {picked ? <Muted>Picked: {picked}</Muted> : null}
        </div>
      </Section>

      <Section title="Badges and changes">
        <div className={s.row}>
          <Badge>trader</Badge>
          <Badge tone="brand">admin</Badge>
          <Badge tone="good">Active</Badge>
          <Badge tone="warn">Temp password</Badge>
          <Badge tone="bad">Disabled</Badge>
          <ChangePill value={2.41} />
          <ChangePill value={-0.84} />
          <ChangePill value={0} />
          <ChangePill value={12.5} plain />
        </div>
      </Section>

      <Section title="Stat tiles">
        <Grid min={200} gap={12}>
          <StatTile label="Total balance" value="$11,500.00" change={4.2} foot="vs last week" icon="portfolio" />
          <StatTile label="Today's gain" value="+$212.40" tone="up" icon="performance" />
          <StatTile label="Day low" value="$91,204.10" />
          <StatTile label="Unrealised loss" value="-$48.10" tone="down" foot="ETH, SOL" />
        </Grid>
      </Section>

      <Section title="Area chart" note="Hover, touch or focus and use the arrow keys. The last value is tagged on the right.">
        <Card title="Bitcoin" subtitle="Sample data" actions={<SegmentedControl label="Range" options={RANGES} value={range} onChange={setRange} size="sm" />}>
          <AreaChart label="Bitcoin price, sample" points={price} bars={volumes(5, price)} timeFormat={range === "1D" ? "time" : "datetime"} />
        </Card>
        <Grid>
          <Card title="Portfolio value" subtitle="With the amount invested, dashed">
            <AreaChart label="Portfolio value, sample" points={pf.value} reference={pf.invested} timeFormat="date" height={220} curve="linear" />
          </Card>
          <Card title="Falling series" subtitle="Turns red when it ends below its start">
            <AreaChart label="Ether price, sample" points={falling} height={220} />
          </Card>
        </Grid>
      </Section>

      <Section title="Data table" note="Live tickers from Binance. Click a header to sort; columns hide on narrow screens.">
        <div className={s.row}>
          <SegmentedControl
            label="Table state"
            size="sm"
            value={state}
            onChange={setState}
            options={[
              { value: "rows", label: "Rows" },
              { value: "loading", label: "Loading" },
              { value: "empty", label: "Empty" },
            ]}
          />
        </div>
        <Card flush>
          <DataTable
            caption="Coins"
            columns={TABLE_COLUMNS}
            rows={state === "empty" ? [] : rows}
            rowKey={(t) => t.pair}
            loading={state === "loading" ? 5 : undefined}
            sort={sort}
            onSort={(key) => setSort((p) => ({ key, dir: p.key === key && p.dir === "desc" ? "asc" : "desc" }))}
            empty={<EmptyState title="No coins" icon="watchlist">Nothing matches. Market data may be unavailable.</EmptyState>}
          />
        </Card>
      </Section>

      <Section title="Allocation">
        <Card title="Allocation" subtitle="By value">
          <Allocation slices={slices} format={(v) => formatPrice(v)} label="Portfolio allocation" />
        </Card>
      </Section>

      <Section title="Sparklines, coins and avatars">
        <div className={s.row}>
          <Sparkline values={walk(1, 24, 100, 0.03, 0.004).map((p) => p.v)} label="Rising" />
          <Sparkline values={walk(2, 24, 100, 0.03, -0.004).map((p) => p.v)} label="Falling" />
          <Sparkline values={[1, 1]} />
        </div>
        <div className={s.row}>
          {COINS.map((c) => (
            <span key={c.symbol} title={c.name}>
              <CoinIcon symbol={c.symbol} size={32} />
            </span>
          ))}
          <CoinIcon symbol="XYZ" size={32} />
        </div>
        <div className={s.row}>
          {["Local Admin", "Tara Mehta", "Ravi K", "Ana"].map((n) => (
            <Avatar key={n} name={n} />
          ))}
        </div>
      </Section>

      <Section title="Forms">
        <Card>
          <div className={s.form}>
            <Field label="Coin">
              <Select defaultValue="BTC">
                {COINS.map((c) => (
                  <option key={c.symbol} value={c.symbol}>
                    {c.name} ({c.symbol})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Quantity" hint="Up to 8 decimals.">
              <Input inputMode="decimal" placeholder="0.00" />
            </Field>
            <Field label="Price" error="Enter a price above zero.">
              <Input aria-invalid="true" defaultValue="-1" />
            </Field>
            <Field label="Password">
              <PasswordInput defaultValue="example-only" autoComplete="off" />
            </Field>
          </div>
        </Card>
        <div className={s.stack}>
          <Notice tone="info">Prices are in US dollars (USDT on Binance).</Notice>
          <Notice tone="good">Transaction saved.</Notice>
          <Notice tone="warn">Market data is 2 minutes old.</Notice>
          <Notice tone="bad">Couldn&apos;t save: the quantity is more than you hold.</Notice>
        </div>
      </Section>

      <Section title="Dialog">
        <div className={s.row}>
          <Button variant="secondary" onClick={() => setDialog(true)}>
            Open dialog
          </Button>
        </div>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Delete transaction?" description="Your holdings and performance are recalculated without it. This can't be undone.">
          <div className={dialogActionsClass}>
            <Button variant="secondary" onClick={() => setDialog(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => setDialog(false)}>
              Delete
            </Button>
          </div>
        </Dialog>
      </Section>

      <Section title="Lists and details">
        <Grid>
          <Card title="Signals today" flush>
            <List>
              <ListItem aside="14:05">
                <strong>BTC</strong> broke above the 4h range <Badge tone="good">Long</Badge>
              </ListItem>
              <ListItem aside="11:40">
                <strong>ETH</strong> swept the Asia low <Badge tone="bad">Short</Badge>
              </ListItem>
              <ListItem aside="09:15" tone="bad">
                Feed reconnected after 40 s
              </ListItem>
            </List>
          </Card>
          <Card title="Details">
            <KeyValue
              items={[
                ["Average cost", "$84,210.55"],
                ["Quantity", "0.0731 BTC"],
                ["Realised P&L", <span key="p" style={{ color: "var(--nm-up)" }}>+$120.00</span>],
              ]}
            />
          </Card>
        </Grid>
      </Section>

      <Section title="Loading, empty and error">
        <Grid min={260}>
          <Card title="Loading">
            <SkeletonLines lines={4} />
          </Card>
          <Card title="Empty">
            <EmptyState title="No transactions yet" action={<Button size="sm" icon="plus">Add one</Button>}>
              Add a buy to start tracking your holdings.
            </EmptyState>
          </Card>
          <Card title="Error">
            <ErrorState action={<Button size="sm" variant="secondary" icon="refresh">Try again</Button>}>Binance didn&apos;t answer in time.</ErrorState>
          </Card>
        </Grid>
      </Section>

      <Section title="Icons" note="24×24 line icons in currentColor.">
        <div className={s.icons}>
          {ICON_NAMES.map((name) => (
            <span key={name} className={s.iconCell}>
              <Icon name={name} size={22} />
              <span>{name}</span>
            </span>
          ))}
        </div>
      </Section>
    </div>
  );
}
