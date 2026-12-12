import Link from "@/components/shell/NavigationLink";
import { BROKERS, BROKER_IDS } from "@/lib/brokers/brokers";
import { formatPrice } from "@/lib/format/numbers";
import { JOURNAL_PATH, journalHref, type JournalFilters } from "@/lib/journal/filters";
import { TABLE_PAGE_SIZE } from "@/lib/pagination";
import { COMBINED_CURRENCY } from "@/lib/journal/trades";
import Button, { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import AreaChart from "@/components/ui/AreaChart";
import { Field, Input, Select } from "@/components/ui/Field";
import { Grid, StatGrid } from "@/components/ui/Layout";
import StatTile from "@/components/ui/StatTile";
import type { summarizeJournal } from "@/server/journal/stats";
import s from "./journal.module.css";

const MONTH = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function currencyName(code: string) {
  return code === COMBINED_CURRENCY ? "USD + USDT" : code;
}

export function money(value: string | number | null, code: string | null, decimals?: number) {
  if (value === null) return "—";
  return `${formatPrice(Number(value), { currency: false, decimals })}${code ? " " + currencyName(code) : ""}`;
}

export function JournalFilterForm({ filter, currencies }: { filter: JournalFilters; currencies: string[] }) {
  return (
    <form action={JOURNAL_PATH} className={s.filter}>
      {filter.size !== TABLE_PAGE_SIZE && <input type="hidden" name="size" value={filter.size} />}
      {filter.month && <input type="hidden" name="month" value={filter.month} />}
      <Field label="Stats currency">
        <Select name="currency" defaultValue={filter.currency}>
          {currencies.map((code) => (
            <option key={code} value={code}>
              {currencyName(code)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Exchange">
        <Select name="exchange" defaultValue={filter.exchange}>
          <option value="">All sources</option>
          {BROKER_IDS.map((id) => (
            <option value={id} key={id}>
              {BROKERS[id].name}
            </option>
          ))}
          <option value="manual">Manual</option>
        </Select>
      </Field>
      <Field label="Symbol">
        <Input name="symbol" defaultValue={filter.symbol} placeholder="BTC" maxLength={100} />
      </Field>
      <Field label="Direction">
        <Select name="direction" defaultValue={filter.direction}>
          <option value="">Any direction</option>
          <option value="long">Long</option>
          <option value="short">Short</option>
        </Select>
      </Field>
      <Field label="Status">
        <Select name="status" defaultValue={filter.status}>
          <option value="">Any status</option>
          <option value="open">Open</option>
          <option value="closed">Closed</option>
          <option value="orphaned">Archived</option>
        </Select>
      </Field>
      <Field label="Setup">
        <Input name="setup" defaultValue={filter.setup} maxLength={100} />
      </Field>
      <Field label="Tag">
        <Input name="tag" defaultValue={filter.tag} maxLength={100} />
      </Field>
      <Field label="From (IST)">
        <Input type="date" name="from" defaultValue={filter.from} />
      </Field>
      <Field label="To (IST)">
        <Input type="date" name="to" defaultValue={filter.to} />
      </Field>
      <div className={s.filterActions}>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
        <ButtonLink href={JOURNAL_PATH} variant="ghost">
          Reset
        </ButtonLink>
      </div>
    </form>
  );
}

type Stats = ReturnType<typeof summarizeJournal>;

function Calendar({ stats, month, filter }: { stats: Stats; month: string; filter: JournalFilters }) {
  const first = new Date(month + "-01T00:00:00Z");
  const year = first.getUTCFullYear();
  const index = first.getUTCMonth();
  const days = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;
  const prev = new Date(Date.UTC(year, index - 1, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(year, index + 1, 1)).toISOString().slice(0, 7);
  return (
    <Card
      title="P&L calendar"
      subtitle={MONTH.format(first)}
      actions={
        <div className={s.pager}>
          <ButtonLink
            href={journalHref(filter, { month: prev, day: "", page: 1 })}
            variant="secondary"
            size="sm"
            icon="collapse"
            aria-label="Previous month"
          />
          <ButtonLink
            href={journalHref(filter, { month: next, day: "", page: 1 })}
            variant="secondary"
            size="sm"
            icon="expand"
            aria-label="Next month"
          />
        </div>
      }
    >
      <div className={s.calendar}>
        {WEEK.map((day) => (
          <span key={day} className={s.weekday}>
            {day}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`pad-${i}`} aria-hidden="true" />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = i + 1;
          const date = `${month}-${String(day).padStart(2, "0")}`;
          const value = stats.days.get(date);
          if (value === undefined)
            return (
              <span key={day} className={s.day}>
                {day}
              </span>
            );
          const amount = money(value, null, 2);
          return (
            <Link
              key={day}
              href={journalHref(filter, { day: date, month, page: 1 }) + "#trades"}
              className={s.day}
              data-tone={Number(value) > 0 ? "win" : Number(value) < 0 ? "loss" : "flat"}
              aria-current={filter.day === date ? "date" : undefined}
              aria-label={`${date}, ${money(value, stats.currency, 2)}`}
            >
              <span>{day}</span>
              <strong title={amount}>{amount}</strong>
            </Link>
          );
        })}
      </div>
    </Card>
  );
}

export function JournalOverview({ stats, month, filter }: { stats: Stats; month: string; filter: JournalFilters }) {
  const amount = (value: number | null) => money(value, stats.currency, 2);
  return (
    <>
      <StatGrid>
        <StatTile
          label="Net P&L"
          value={amount(stats.count ? stats.net : null)}
          foot={`${stats.count} priced closed ${stats.count === 1 ? "trade" : "trades"}`}
          tone={stats.net ? (stats.net > 0 ? "up" : "down") : undefined}
        />
        <StatTile
          label="Win rate"
          value={
            stats.winRate === null
              ? "—"
              : stats.winRate.toLocaleString("en-IN", { style: "percent", maximumFractionDigits: 1 })
          }
          foot={`Average win ${amount(stats.averageWin)}`}
        />
        <StatTile
          label="Profit factor"
          value={stats.factor === null ? "—" : stats.factor === Infinity ? "∞" : stats.factor.toFixed(2)}
          foot={`Average loss ${amount(stats.averageLoss)}`}
        />
        <StatTile
          label="Expectancy"
          value={amount(stats.expectancy)}
          foot={`Best ${amount(stats.best)} · Worst ${amount(stats.worst)}`}
        />
      </StatGrid>
      <Grid min={330}>
        <Card title="Equity curve" subtitle={`Cumulative net P&L · ${currencyName(stats.currency)}`}>
          <AreaChart
            points={stats.points}
            height={255}
            curve="step"
            valueFormat="number"
            timeFormat="date"
            label="Journal equity curve"
          />
        </Card>
        <Calendar stats={stats} month={month} filter={filter} />
      </Grid>
    </>
  );
}
