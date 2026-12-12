/**
 * /admin/recorder (admins): what the signal recorder in this server is doing (passes, errors,
 * each chart's last recording) and what it has stored.
 */
import type { Metadata } from "next";
import PageHeader from "@/components/shell/PageHeader";
import { RecorderChartsTable, type RecorderChartRow } from "@/components/signals/RecorderTables";
import { StatusBadge } from "@/components/signals/SignalTables";
import Card from "@/components/ui/Card";
import { KeyValue, StatGrid } from "@/components/ui/Layout";
import Notice from "@/components/ui/Notice";
import StatTile from "@/components/ui/StatTile";
import { INSTRUMENTS } from "@/lib/gochart/instruments";
import { instrumentName } from "@/lib/signals/digest";
import { authDb, requireRole } from "@/server/auth/dal";
import { recorderStats, type RecorderStats } from "@/server/signals/digest";
import { recorderStatus } from "@/server/signals/recorder";

export const metadata: Metadata = {
  title: "Recorder",
  robots: { index: false, follow: false },
};

const WHEN = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const when = (t: number | null) => (t === null ? "—" : `${WHEN.format(t)} IST`);

async function stats(): Promise<RecorderStats | null> {
  try {
    const db = await authDb();
    return db ? await recorderStats(db) : null;
  } catch (err) {
    console.error("[recorder]", err);
    return null;
  }
}

export default async function RecorderPage() {
  await requireRole("admin");
  const status = recorderStatus();
  const db = await stats();

  // the scheduled charts, then any others viewers' charts recorded (other timeframes)
  const counts = new Map((db?.byChart ?? []).map((c) => [`${c.canonicalId}|${c.timeframe}`, c]));
  const rows: RecorderChartRow[] = status.charts.map((c) => {
    const key = `${c.canonicalId}|${c.timeframe}`;
    const n = counts.get(key);
    counts.delete(key);
    return { key, instrument: c.instrument, timeframe: c.timeframe, scheduled: true, recordedAt: c.recordedAt, issue: c.issue, signals: n?.n ?? 0, open: n?.open ?? 0, lastNewAt: n?.lastAt ?? null };
  });
  for (const [key, n] of counts) {
    rows.push({ key, instrument: instrumentName(n.canonicalId), timeframe: n.timeframe, scheduled: false, recordedAt: null, issue: "", signals: n.n, open: n.open, lastNewAt: n.lastAt });
  }

  return (
    <>
      <PageHeader title="Recorder" lead="The signal recorder computes each chart's studies once per closed bar and stores their signals, whether or not anyone has the chart open." />
      {!status.config.enabled ? (
        <Notice tone="warn">The recorder is off in this server (SIGNAL_RECORDER=off, or no DATABASE_URL). {status.config.durable ? "Pilot charts use the dedicated recorder." : "Viewer-triggered recording remains available with a database."}</Notice>
      ) : !status.running ? (
        <Notice tone="warn">The recorder is enabled but hasn&apos;t started in this server process. It starts with the server; check the server log for &ldquo;[signals]&rdquo;.</Notice>
      ) : null}
      {status.lastError ? (
        <Notice tone="bad">
          Last error, {when(status.lastError.at)}: {status.lastError.message}
        </Notice>
      ) : null}
      {!db ? <Notice tone="bad">The signals table couldn&apos;t be read.</Notice> : null}

      <StatGrid>
        <StatTile icon="database" label="Recorder" value={status.running ? (status.inPass ? "Recording" : "Running") : "Off"} foot={status.startedAt ? `since ${when(status.startedAt)}` : undefined} />
        <StatTile icon="refresh" label="Last pass" value={status.lastPassAt ? when(status.lastPassAt).replace(" IST", "") : "—"} foot={status.lastPassMs !== null ? `${(status.lastPassMs / 1000).toFixed(1)} s, ${status.lastRecorded ?? 0} signals written, ${status.passes} passes` : undefined} />
        <StatTile icon="signals" label="Signals stored" value={db ? db.total.toLocaleString("en-IN") : "—"} foot={db ? `${db.today.toLocaleString("en-IN")} today` : undefined} />
        <StatTile icon="performance" label="Open signals" value={db ? db.open.toLocaleString("en-IN") : "—"} foot={db?.lastNewAt ? `newest ${when(db.lastNewAt)}` : undefined} />
      </StatGrid>

      <Card title="Charts" subtitle={`${INSTRUMENTS.length} instruments on ${status.config.timeframes.join(", ")}; each is recorded about 20 seconds after its bar closes`} flush>
        <RecorderChartsTable rows={rows} />
      </Card>

      {db?.checkpoints.length ? (
        <Card title="Durable recorder checkpoints" subtitle="Opening time of the next candle to process for each study">
          <KeyValue items={db.checkpoints.map((c) => [
            `${instrumentName(c.canonicalId)} ${c.timeframe} · ${c.source.replaceAll("_", " ")} · ${c.version}`,
            when(c.nextCandle),
          ])} />
        </Card>
      ) : null}

      {db ? (
        <Card title="By status">
          <KeyValue items={db.byStatus.map((r) => [<StatusBadge key={r.status} status={r.status} />, r.n.toLocaleString("en-IN")])} />
        </Card>
      ) : null}
    </>
  );
}
