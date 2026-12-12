/**
 * /go/chart/<instrument>: the full-viewport GoCharting chart.
 * Accepts canonical app IDs (CRYPTO:BTC-USD, BINANCE:BTCUSDT, OANDA:XAUUSD) or short names (btc, xau).
 * When the selected provider lacks a market, surfaces the last eligible snapshot and alternative markets.
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { SuiteConfig } from "@/gochart/types";
import { formatPrice } from "@/lib/format/numbers";
import { goChartingSettings } from "@/lib/gochart/config";
import { GOCHARTING_INTERVALS, toGoChartingInterval } from "@/lib/gochart/instruments";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { authDb, requireUser } from "@/server/auth/dal";
import { loadStudyDefaults } from "@/server/chartSettings";
import { resolveChartInstrument } from "@/server/market/resolve";
import GoChartClient from "./GoChartClient";

export async function generateMetadata(props: PageProps<"/go/chart/[symbol]">): Promise<Metadata> {
  const { symbol } = await props.params;
  const { instrument: inst, resolved } = await resolveChartInstrument(symbol);
  const label = inst?.symbol ?? resolved?.identity.base ?? "Chart";
  return { title: { absolute: `${label} · GoCharting — Niveshmarg Edge` }, robots: { index: false, follow: false } };
}

export default async function GoChartPage(props: PageProps<"/go/chart/[symbol]">) {
  const settings = goChartingSettings();
  if (!settings.enabled) notFound();
  const user = await requireUser();
  const { symbol } = await props.params;
  const searchParams = await props.searchParams;
  const { instrument: inst, resolved } = await resolveChartInstrument(symbol);

  if (!inst) {
    if (!resolved) notFound();
    const snap = resolved.lastSnapshot;
    return (
      <main style={{ maxWidth: 640, margin: "64px auto", padding: 24, fontFamily: "Inter, system-ui, sans-serif" }}>
        <h1 style={{ fontSize: 22, marginBottom: 8 }}>
          {resolved.identity.name} ({resolved.identity.base}/{resolved.identity.quote}) is unavailable on this provider
        </h1>
        <p style={{ color: "#64748b", marginBottom: 16 }}>
          The active market provider does not serve <code>{resolved.identity.marketId}</code>.
        </p>
        {snap && snap.price !== null ? (
          <p style={{ marginBottom: 16 }}>
            Last recorded snapshot: <strong>{formatPrice(snap.price)} {snap.volumeUnit}</strong>{" "}
            ({new Date(snap.upstreamTs ?? snap.receiptTs).toUTCString()})
          </p>
        ) : null}
        {resolved.alternatives.length > 0 ? (
          <div style={{ marginTop: 20 }}>
            <h2 style={{ fontSize: 15, marginBottom: 8 }}>Available alternative markets</h2>
            <ul style={{ display: "grid", gap: 8, paddingLeft: 18 }}>
              {resolved.alternatives.map((alt) => (
                <li key={alt.marketId}>
                  <Link href={`/go/chart/${alt.marketId}`}>
                    {alt.name} ({alt.base}/{alt.quote} · {alt.venueName})
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <p style={{ marginTop: 24 }}>
          <Link href="/dashboard/markets">Back to Markets</Link>
        </p>
      </main>
    );
  }

  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (typeof value === "string") query.set(key, value);
  }
  if (decodeURIComponent(symbol) !== inst.id) {
    const qs = query.toString();
    redirect(`/go/chart/${inst.id}${qs ? `?${qs}` : ""}`);
  }

  const tf = typeof searchParams.tf === "string" ? searchParams.tf : "";
  const db = await authDb();
  if (!db) throw new Error("No database configured.");
  const config: SuiteConfig = {
    canonicalId: inst.id,
    symbol: inst.symbol,
    name: inst.name,
    venue: inst.venue,
    assetClass: inst.assetClass,
    tickSize: inst.tickSize,
    interval: toGoChartingInterval(tf || "1d"),
    intervalFromUrl: Boolean(tf),
    intervals: GOCHARTING_INTERVALS,
    session: { continuous: true },
    themePref: "auto",
    licenseKey: settings.licenseKey,
    studyDefaults: await loadStudyDefaults(db, user.id),
  };
  const { mode } = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return <GoChartClient config={config} sdkUrl={settings.sdkUrl} mode={mode} />;
}
