/** /go/chart: the last instrument charted in this browser (cookie), else Bitcoin. */
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { goChartingSettings, LAST_CHART_COOKIE } from "@/lib/gochart/config";
import { DEFAULT_INSTRUMENT, instrumentById } from "@/lib/gochart/instruments";
import { requireUser } from "@/server/auth/dal";

export default async function GoChartIndex(props: PageProps<"/go/chart">) {
  if (!goChartingSettings().enabled) notFound();
  await requireUser();
  const last = (await cookies()).get(LAST_CHART_COOKIE)?.value || "";
  const inst = instrumentById(decodeURIComponent(last)) || DEFAULT_INSTRUMENT;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await props.searchParams)) {
    if (typeof value === "string") query.set(key, value);
  }
  const qs = query.toString();
  redirect(`/go/chart/${inst.id}${qs ? `?${qs}` : ""}`);
}
