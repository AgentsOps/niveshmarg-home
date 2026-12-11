/**
 * The GoCharting SDK the page loads, as on niveshmarg-edge: GoCharting's public demo build and
 * demo key (published in its SDK docs, https://gocharting.com/sdk/docs) until a licensed build
 * is set with GOCHARTING_SDK_URL / GOCHARTING_LICENSE_KEY. GOCHARTING_ENABLED=false turns the
 * page off (404). Server-only: read from the environment at request time.
 */
export const GOCHARTING_DEMO_SDK_URL = "https://gocharting.com/sdk/library/demo-550e8400-e29b-41d4-a716-446655440000/index.umd.js";
export const GOCHARTING_DEMO_LICENSE_KEY = "demo-550e8400-e29b-41d4-a716-446655440000";

export function goChartingSettings(env: Record<string, string | undefined> = process.env) {
  return {
    enabled: !["false", "0"].includes((env.GOCHARTING_ENABLED || "true").trim().toLowerCase()),
    sdkUrl: (env.GOCHARTING_SDK_URL || "").trim() || GOCHARTING_DEMO_SDK_URL,
    licenseKey: (env.GOCHARTING_LICENSE_KEY || "").trim() || GOCHARTING_DEMO_LICENSE_KEY,
  };
}

/** The cookie the page sets with the last charted instrument (/go/chart reopens it). */
export const LAST_CHART_COOKIE = "gochart_last";
