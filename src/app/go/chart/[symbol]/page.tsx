/**
 * /go/chart/<instrument>: the full-viewport GoCharting chart (ported from niveshmarg-edge's
 * /go/chart/<canonical_id>/). Accepts the canonical id (BINANCE:BTCUSDT) or a short name (btc,
 * xau), which redirects to the canonical URL. ?tf= picks the interval (it wins over the SDK's
 * saved layout). Signed-in users only.
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { goChartingSettings } from "@/lib/gochart/config";
import { findInstrument, GOCHARTING_INTERVALS, toGoChartingInterval } from "@/lib/gochart/instruments";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { loadStudyDefaults } from "@/server/chartSettings";
import { authDb, requireUser } from "@/server/auth/dal";
import type { SuiteConfig } from "@/gochart/types";
import GoChartClient from "./GoChartClient";

export async function generateMetadata(props: PageProps<"/go/chart/[symbol]">): Promise<Metadata> {
  const { symbol } = await props.params;
  const inst = findInstrument(symbol);
  return { title: { absolute: `${inst ? inst.symbol : "Chart"} · GoCharting — Niveshmarg Edge` }, robots: { index: false, follow: false } };
}

export default async function GoChartPage(props: PageProps<"/go/chart/[symbol]">) {
  const settings = goChartingSettings();
  if (!settings.enabled) notFound();
  const user = await requireUser();
  const { symbol } = await props.params;
  const searchParams = await props.searchParams;
  const inst = findInstrument(symbol);
  if (!inst) notFound();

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
  // the app's theme mode (set in the dashboard); "system" follows the device, as before
  const { mode } = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return <GoChartClient config={config} sdkUrl={settings.sdkUrl} mode={mode} />;
}
