/**
 * /dashboard/signals: every signal the chart's studies have recorded, filtered by chart,
 * timeframe, source, status and dates, and how each setup's signals have turned out.
 */
import type { Metadata } from "next";
import { WidgetError } from "@/components/dashboard/WidgetStates";
import s from "@/components/portfolio/portfolio.module.css";
import PageHeader from "@/components/shell/PageHeader";
import { OutcomesTable, SignalsTable } from "@/components/signals/SignalTables";
import t from "@/components/signals/signals.module.css";
import Button, { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { Field, Input, Select } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/States";
import { INSTRUMENTS } from "@/lib/gochart/instruments";
import { PAGE_SIZE, parseSignalFilter, signalQuery, SOURCE_LABELS, SOURCES, STATUS_CHOICES, type SignalFilter } from "@/lib/signals/filters";
import { authDb, requireUser } from "@/server/auth/dal";
import { listSignals, setupOutcomes, type SetupOutcome, type SignalListRow } from "@/server/signals/query";
import { recorderConfig } from "@/server/signals/recorder";

export const metadata: Metadata = {
  title: "Signals",
  robots: { index: false, follow: false },
};

async function load(f: SignalFilter): Promise<{ list: { rows: SignalListRow[]; total: number }; outcomes: SetupOutcome[] } | null> {
  try {
    const db = await authDb();
    if (!db) throw new Error("No database configured.");
    const [list, outcomes] = await Promise.all([listSignals(db, f), setupOutcomes(db, f)]);
    return { list, outcomes };
  } catch (err) {
    console.error("[signals]", err);
    return null;
  }
}

/** Setups shown before "Show all". */
const TOP_SETUPS = 10;

/** A query string with or without setups=all. */
function withSetups(query: string, all: boolean): string {
  if (!all) return query;
  return query ? `${query}&setups=all` : "?setups=all";
}

export default async function SignalsPage({ searchParams }: PageProps<"/dashboard/signals">) {
  await requireUser();
  const params = await searchParams;
  const filter = parseSignalFilter(params);
  const allSetups = params.setups === "all";
  const data = await load(filter);
  const v = filter.values;
  const filtered = Object.values(v).some(Boolean);
  const pages = data ? Math.max(1, Math.ceil(data.list.total / PAGE_SIZE)) : 1;
  const first = (filter.page - 1) * PAGE_SIZE + 1;

  return (
    <>
      <PageHeader
        title="Signals"
        lead="Trade signals the chart's studies (Smart Money Concepts, ICT, chart patterns, price action) have recorded, and how they turned out. Not advice."
        actions={
          <ButtonLink href="/go/chart" variant="secondary" icon="chart" prefetch={false}>
            Open chart
          </ButtonLink>
        }
      />
      <Card>
        <form method="get" className={s.filters} role="search" aria-label="Filter signals">
          <Field label="Chart">
            <Select name="inst" defaultValue={v.inst}>
              <option value="">All charts</option>
              {INSTRUMENTS.map((i) => (
                <option key={i.id} value={i.short}>
                  {i.short}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Timeframe">
            <Select name="tf" defaultValue={v.tf}>
              <option value="">All</option>
              {recorderConfig().timeframes.map((tf) => (
                <option key={tf} value={tf}>
                  {tf}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Source">
            <Select name="source" defaultValue={v.source}>
              <option value="">All sources</option>
              {SOURCES.map((src) => (
                <option key={src} value={src}>
                  {SOURCE_LABELS[src]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select name="status" defaultValue={v.status}>
              <option value="">Any status</option>
              {STATUS_CHOICES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="From">
            <Input name="from" type="date" defaultValue={v.from} />
          </Field>
          <Field label="To">
            <Input name="to" type="date" defaultValue={v.to} />
          </Field>
          <div className={s.filterActions}>
            <Button type="submit" variant="primary">
              Apply
            </Button>
            {filtered ? (
              <ButtonLink href="/dashboard/signals" variant="ghost">
                Clear
              </ButtonLink>
            ) : null}
          </div>
        </form>
      </Card>

      {!data ? (
        <WidgetError title="Signals" />
      ) : (
        <>
          <Card title="Setup outcomes" subtitle={`How each setup's signals${filtered ? " matching these filters (any status)" : ""} have turned out. Win rate counts signals that reached a target or a stop.`} flush>
            {data.outcomes.length ? (
              <>
                <OutcomesTable rows={allSetups ? data.outcomes : data.outcomes.slice(0, TOP_SETUPS)} />
                {data.outcomes.length > TOP_SETUPS ? (
                  <nav className={t.pager} aria-label="Setups">
                    <span>{allSetups ? `All ${data.outcomes.length} setups` : `The ${TOP_SETUPS} setups with the most signals, of ${data.outcomes.length}`}</span>
                    <ButtonLink href={`/dashboard/signals${withSetups(signalQuery(v, filter.page), !allSetups)}`} variant="secondary" size="sm" scroll={false}>
                      {allSetups ? "Show fewer" : `Show all ${data.outcomes.length}`}
                    </ButtonLink>
                  </nav>
                ) : null}
              </>
            ) : (
              <EmptyState icon="signals" title="No signals recorded">
                {filtered ? "Nothing matches these filters." : "Signals appear as the chart's studies find them."}
              </EmptyState>
            )}
          </Card>
          <Card title="Signals" subtitle={data.list.total ? `${data.list.total.toLocaleString("en-IN")} ${data.list.total === 1 ? "signal" : "signals"}, newest first` : undefined} flush>
            {data.list.rows.length ? (
              <>
                <SignalsTable rows={data.list.rows} />
                {pages > 1 ? (
                  <nav className={t.pager} aria-label="Pages">
                    <span>
                      {first}–{first + data.list.rows.length - 1} of {data.list.total.toLocaleString("en-IN")}
                    </span>
                    <span className={t.pagerLinks}>
                      {filter.page > 1 ? (
                        <ButtonLink href={`/dashboard/signals${withSetups(signalQuery(v, filter.page - 1), allSetups)}`} variant="secondary" size="sm" icon="collapse">
                          Newer
                        </ButtonLink>
                      ) : null}
                      {filter.page < pages ? (
                        <ButtonLink href={`/dashboard/signals${withSetups(signalQuery(v, filter.page + 1), allSetups)}`} variant="secondary" size="sm" iconRight="expand">
                          Older
                        </ButtonLink>
                      ) : null}
                    </span>
                  </nav>
                ) : null}
              </>
            ) : (
              <EmptyState icon="search" title={filter.page > 1 ? "No more signals" : "No signals match"}>
                {filtered ? "Try another chart, timeframe, source, status or dates." : "Signals appear as the chart's studies find them."}
              </EmptyState>
            )}
          </Card>
        </>
      )}
    </>
  );
}
