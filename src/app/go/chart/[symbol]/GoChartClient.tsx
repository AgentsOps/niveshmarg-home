"use client";

/**
 * The chart page's client side: loads GoCharting's SDK script, mounts the chart and the page's
 * panels on #gochart (src/gochart/mount.ts), and takes them down when the page goes away. The
 * page covers the whole viewport, like edge's /go/chart/ page.
 */
import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { prefetchInitialHistory, type InitialHistory } from "@/gochart/datafeed";
import { mountGoChart } from "@/gochart/mount";
import type { SuiteConfig } from "@/gochart/types";
import type { ThemeMode } from "@/lib/theme";

function systemTheme(): "light" | "dark" {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export default function GoChartClient({ config, sdkUrl, mode = "system" }: { config: SuiteConfig; sdkUrl: string; mode?: ThemeMode }) {
  const chartRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<InitialHistory | null>(null);
  const startupMarks = useRef(new Set<string>());
  const [sdkReady, setSdkReady] = useState(false);
  const [sdkFailed, setSdkFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">(mode === "light" ? "light" : "dark");

  const markStartup = useCallback((stage: string) => {
    if (startupMarks.current.has(stage)) return;
    startupMarks.current.add(stage);
    performance.mark(`niveshmarg:chart:${stage}`);
  }, []);

  // The page is a full-screen app: no page scroll behind it
  useEffect(() => {
    markStartup("client-mounted");
    const root = document.documentElement;
    const before = { html: root.style.overflow, body: document.body.style.overflow };
    root.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      root.style.overflow = before.html;
      document.body.style.overflow = before.body;
    };
  }, [markStartup]);

  useEffect(() => {
    if (sdkFailed) return;
    const initialHistory = prefetchInitialHistory(config.canonicalId, config.interval, {
      onReady: () => markStartup("history-prefetch-ready"),
    });
    historyRef.current = initialHistory;
    if (initialHistory) markStartup("history-prefetch-start");
    return () => {
      initialHistory?.cancel();
      historyRef.current = null;
    };
  }, [config.canonicalId, config.interval, markStartup, sdkFailed]);

  useEffect(() => {
    if (!sdkReady || !chartRef.current) return;
    const t = mode === "system" ? systemTheme() : mode;
    setTheme(t);
    return mountGoChart(chartRef.current, config, { onNotice: setNotice, theme: t, onStartup: markStartup, initialHistory: historyRef.current });
  }, [sdkReady, config, mode, markStartup]);

  const shownNotice = sdkFailed ? "The GoCharting SDK could not be loaded. Check the network and GOCHARTING_SDK_URL." : notice;
  const dark = theme === "dark";

  return (
    <div
      data-nm-mode={theme}
      style={{
        position: "fixed",
        inset: 0,
        background: dark ? "rgb(15,15,20)" : "#ffffff",
        color: dark ? "rgba(255,255,255,.9)" : "rgb(21,23,30)",
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      <Script src={sdkUrl} strategy="afterInteractive" onReady={() => {
        markStartup("sdk-script-ready");
        setSdkReady(true);
      }} onError={() => setSdkFailed(true)} />
      <div id="gochart" ref={chartRef} aria-label={`${config.symbol} chart`} style={{ position: "fixed", inset: 0 }} />
      <div
        id="gochart-status"
        role="status"
        hidden={!shownNotice}
        style={{
          position: "fixed",
          inset: 0,
          display: shownNotice ? "flex" : "none",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            maxWidth: 420,
            padding: "14px 18px",
            borderRadius: 8,
            border: `1px solid ${dark ? "rgb(30,34,48)" : "#e5e7eb"}`,
            background: dark ? "rgb(22,24,32)" : "#f7f8fa",
            fontSize: 13,
            lineHeight: 1.5,
            pointerEvents: "auto",
          }}
        >
          {shownNotice}
        </div>
      </div>
    </div>
  );
}
