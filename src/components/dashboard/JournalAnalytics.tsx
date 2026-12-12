import { money } from "@/components/journal/JournalOverview";
import Link from "@/components/shell/NavigationLink";
import AreaChart from "@/components/ui/AreaChart";
import { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import DataTable, { type Column } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/States";
import StatTile from "@/components/ui/StatTile";
import { journalHref, type JournalFilters } from "@/lib/journal/filters";
import {
  JOURNAL_BREAKDOWNS,
  JOURNAL_RANGES,
  type journalAnalytics,
  type journalAnalyticsWindow,
  type JournalBreakdown,
  type JournalRange,
} from "@/server/journal/analytics";
import s from "./dashboard.module.css";

type Analytics = NonNullable<ReturnType<typeof journalAnalytics>>;
type Selection = { range: JournalRange; currency: string; group: JournalBreakdown };
const IST_DATE = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
const WIN_RATE = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });

function analyticsHref({ range, currency, group }: Selection) {
  const params = new URLSearchParams();
  if (range === "90") params.set("journalRange", range);
  if (currency) params.set("journalCurrency", currency);
  if (group !== "symbol") params.set("journalBy", group);
  const query = params.toString();
  return `/dashboard${query ? `?${query}` : ""}#journal-analytics`;
}

function SelectionLink({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <ButtonLink
      href={href}
      size="sm"
      variant={active ? "secondary" : "ghost"}
      aria-current={active ? "true" : undefined}
      scroll={false}
      prefetch={false}
    >
      {label}
    </ButtonLink>
  );
}

function amount(value: number, currency: string) {
  return money(value, currency, value !== 0 && Math.abs(value) < 0.01 ? undefined : 2);
}

function Breakdowns({ data, filter, selection }: { data: Analytics; filter: JournalFilters; selection: Selection }) {
  const { group } = selection;
  const columns: Column<Analytics["breakdown"][number]>[] = [
    {
      key: "name",
      header: JOURNAL_BREAKDOWNS[group],
      cell: ({ key }) => {
        if (group === "symbol" && key) {
          return (
            <Link href={journalHref(filter, { exactSymbol: key }) + "#trades"} className={s.analyticsSymbol}>
              {key}
            </Link>
          );
        }
        if (group === "direction") return key === "long" ? "Long" : "Short";
        return key || "No setup";
      },
    },
    { key: "count", header: "Trades", align: "right", cell: (row) => row.count },
    { key: "net", header: "Net P&L", align: "right", cell: (row) => amount(row.net, data.currency) },
    { key: "average", header: "Avg. P&L", align: "right", cell: (row) => amount(row.average, data.currency) },
  ];

  return (
    <Card title="Trade breakdown" as="h3" divided>
      <nav aria-label="Group trade breakdown by" className={s.analyticsOptions}>
        {(Object.keys(JOURNAL_BREAKDOWNS) as JournalBreakdown[]).map((key) => (
          <SelectionLink
            key={key}
            href={analyticsHref({ ...selection, group: key })}
            active={group === key}
            label={JOURNAL_BREAKDOWNS[key]}
          />
        ))}
      </nav>
      <DataTable
        key={`${selection.range}/${data.currency}/${group}`}
        columns={columns}
        rows={data.breakdown}
        rowKey={(row) => row.key ?? ""}
        caption={`Closed trades by ${JOURNAL_BREAKDOWNS[group].toLowerCase()} in ${data.currency}`}
      />
    </Card>
  );
}

export default function JournalAnalytics({
  data,
  filter,
  selection,
  window,
}: {
  data: Analytics | null;
  filter: JournalFilters;
  selection: Selection;
  window: ReturnType<typeof journalAnalyticsWindow>;
}) {
  const dates = IST_DATE.formatRange(window.start, window.end);
  const journalLink = journalHref(filter);
  return (
    <section id="journal-analytics" aria-labelledby="journal-analytics-title" className={s.analytics}>
      <header className={s.analyticsHeader}>
        <div>
          <h2 id="journal-analytics-title">Trading analytics</h2>
          <p>{dates} (IST)</p>
        </div>
        <div className={s.analyticsControls}>
          <nav aria-label="Trading analytics date range" className={s.analyticsOptions}>
            {JOURNAL_RANGES.map((range) => (
              <SelectionLink
                key={range}
                href={analyticsHref({ ...selection, range })}
                active={selection.range === range}
                label={`${range}D`}
              />
            ))}
          </nav>
          {data && data.currencies.length > 1 && (
            <nav aria-label="Trading analytics P&L currency" className={s.analyticsOptions}>
              {data.currencies.map((currency) => (
                <SelectionLink
                  key={currency}
                  href={analyticsHref({ ...selection, currency })}
                  active={data.currency === currency}
                  label={currency}
                />
              ))}
            </nav>
          )}
        </div>
      </header>
      {data ? (
        <>
          <div className={s.analyticsGrid}>
            <Card title="Trading drawdown" as="h3" subtitle={`Cumulative P&L from period start · ${data.currency}`}>
              <div className={s.analyticsStats}>
                <StatTile
                  label="Current drawdown"
                  value={data.currentDrawdown ? amount(data.currentDrawdown, data.currency) : "At peak"}
                  tone={data.currentDrawdown ? "down" : undefined}
                />
                <StatTile
                  label="Maximum drawdown"
                  value={amount(data.maximumDrawdown, data.currency)}
                  tone={data.maximumDrawdown ? "down" : undefined}
                  foot={
                    data.peakToTrough && (
                      <span>
                        Peak {IST_DATE.format(data.peakToTrough.peakAt)} · Trough{" "}
                        {IST_DATE.format(data.peakToTrough.troughAt)}
                      </span>
                    )
                  }
                />
              </div>
              <div className={s.chartLegend} data-negative={data.net < 0}>
                <span>Cumulative P&L</span>
                <span>Running peak</span>
              </div>
              <AreaChart
                key={`${selection.range}/${data.currency}`}
                points={data.points}
                reference={data.peaks}
                referenceLabel="Running peak"
                curve="step"
                height={200}
                valueFormat="number"
                timeFormat="datetime"
                label={`Cumulative P&L in ${data.currency} with running peak`}
              />
            </Card>
            <Card
              title="Journal performance"
              as="h3"
              subtitle={`Closed trades after fees · ${data.currency}`}
              actions={
                <ButtonLink href={journalLink} variant="secondary" size="sm">
                  View journal
                </ButtonLink>
              }
            >
              <div className={s.analyticsStats}>
                <StatTile
                  label="Net P&L"
                  value={amount(data.net, data.currency)}
                  tone={data.net > 0 ? "up" : data.net < 0 ? "down" : undefined}
                />
                <StatTile label="Win rate" value={data.winRate === null ? "—" : WIN_RATE.format(data.winRate)} />
                <StatTile
                  label="Profit factor"
                  value={data.factor === null ? "—" : data.factor === Infinity ? "∞" : data.factor.toFixed(2)}
                />
                <StatTile label="Closed trades" value={data.count.toLocaleString("en-IN")} />
              </div>
            </Card>
          </div>
          <Breakdowns data={data} filter={filter} selection={selection} />
        </>
      ) : (
        <Card>
          <EmptyState
            icon="journal"
            title="No closed trades with P&L in this period"
            action={
              <ButtonLink href={journalLink} variant="secondary" size="sm">
                View journal
              </ButtonLink>
            }
          />
        </Card>
      )}
    </section>
  );
}
