import type { NextConfig } from "next";
import { SECURITY_HEADERS } from "./src/lib/security/headers";

const nextConfig: NextConfig = {
  serverExternalPackages: ["undici", "ws"],
  // No X-Powered-By: Next.js
  poweredByHeader: false,
  // nosniff, referrer, framing, permissions, COOP and HSTS on every response; the signed-in
  // pages' CSP comes from src/proxy.ts
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  // Self-contained server bundle in .next/standalone for deployment.
  output: "standalone",
  // Enables forbidden() and src/app/forbidden.tsx (the 403 page).
  experimental: { authInterrupts: true },
  // The previous site's feature URLs are shared links; send them to the closest new page.
  async redirects() {
    const moved: Record<string, string> = {
      "backtesting-strategy": "/backtesting",
      "paper-trading": "/live",
      "stock-screener": "/research",
      "stock-analysis": "/research",
      "stock-chat": "/research",
      "ai-score": "/research",
      swarm: "/research",
      "institutional-flow": "/research",
      workspace: "/charts",
    };
    return [
      ...Object.entries(moved).map(([slug, destination]) => ({
        source: `/features/${slug}`,
        destination,
        permanent: true,
      })),
      { source: "/stream", destination: "/live-stream", permanent: false },
      { source: "/watch", destination: "/live-stream", permanent: false },
      { source: "/features/:path*", destination: "/", permanent: true },
      // GoCharting's SDK asks for IBM Plex Mono relative to the page URL (/go/chart/<id> has no
      // trailing slash, so /go/chart/ibm-plex-mono/…), which nothing serves: it gets the same
      // weight of JetBrains Mono instead (as on niveshmarg-edge)
      ...Object.entries({ "400": "Regular", "500": "Medium", "600": "SemiBold" }).flatMap(([weight, name]) =>
        ["woff2", "ttf"].flatMap((ext) =>
          ["/go/chart", "/go/chart/:id"].map((base) => ({
            source: `${base}/ibm-plex-mono/IBMPlexMono-${weight}.${ext}`,
            destination: `/fonts/jetbrains-mono/JetBrainsMono-${name}.ttf`,
            permanent: true,
          })),
        ),
      ),
    ];
  },
};

export default nextConfig;
