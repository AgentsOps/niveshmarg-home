"use client";
/**
 * The bell: how many chart signals were recorded since the user last looked, and the newest ones
 * in a panel. Opening the panel marks them seen (users.signals_seen_at); the ones that were new
 * stay highlighted until it closes. Broker connections whose key was refused are listed first and
 * counted until they are fixed.
 */
import Link from "@/components/shell/NavigationLink";
import { useEffect, useId, useRef, useState } from "react";
import { IconButton } from "@/components/ui/Button";
import { instrumentName } from "@/lib/signals/digest";
import { markSignalsSeenAction } from "@/server/signals/actions";
import type { BrokerAlert } from "@/server/brokers/syncStore";
import type { SignalFeed } from "@/server/signals/digest";
import s from "./shell.module.css";

const AGO = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function ago(ms: number, now: number): string {
  const min = Math.round((ms - now) / 60_000);
  if (min > -60) return AGO.format(Math.min(min, 0), "minute");
  const h = Math.round(min / 60);
  return h > -24 ? AGO.format(h, "hour") : AGO.format(Math.round(h / 24), "day");
}

export default function NotificationBell({ feed, alerts = [] }: { feed: SignalFeed | null; alerts?: BrokerAlert[] }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<{ now: number; fresh: Set<number> } | null>(null);
  const unseen = feed?.unseen ?? 0;

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(null);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    panel.current?.focus();
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const toggle = () => {
    if (open) return setOpen(null);
    setOpen({ now: Date.now(), fresh: new Set((feed?.latest ?? []).filter((n) => n.unseen).map((n) => n.id)) });
    if (unseen) void markSignalsSeenAction();
  };

  return (
    <div className={s.bellWrap}>
      <IconButton
        ref={button}
        icon="bell"
        label={alerts.length ? `Signals and ${alerts.length} broker ${alerts.length === 1 ? "alert" : "alerts"}` : "Signals"}
        count={unseen + alerts.length || undefined}
        plain
        onClick={toggle}
        aria-expanded={Boolean(open)}
        aria-controls={id}
      />
      {open ? (
        <div ref={panel} id={id} className={s.bellPanel} role="dialog" aria-label="Latest signals" tabIndex={-1}>
          {alerts.length ? (
            <ul className={s.bellList} aria-label="Broker connections needing attention">
              {alerts.map((a) => (
                <li key={a.id}>
                  <Link href="/account/brokers" className={s.bellItem} data-alert onClick={() => setOpen(null)}>
                    <span className={s.bellDir} data-dir="ALERT">
                      !
                    </span>
                    <span className={s.bellText}>
                      <strong>{a.label} needs attention</strong>
                      <small title={a.reason ?? undefined}>{a.reason ?? "Its key was refused. Replace it to carry on syncing."}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          <div className={s.bellHead}>
            <strong>Latest signals</strong>
            <span>{open.fresh.size ? `${open.fresh.size} new` : "All seen"}</span>
          </div>
          {!feed ? (
            <p className={s.bellEmpty}>Signals couldn&apos;t be loaded just now.</p>
          ) : feed.latest.length === 0 ? (
            <p className={s.bellEmpty}>No signals recorded yet. They appear here as the chart&apos;s studies find them.</p>
          ) : (
            <ul className={s.bellList}>
              {feed.latest.map((n) => (
                <li key={n.id}>
                  <Link href={`/go/chart/${n.canonicalId}`} prefetch={false} className={s.bellItem} data-fresh={open.fresh.has(n.id) || undefined} onClick={() => setOpen(null)}>
                    <span className={s.bellDir} data-dir={n.direction}>
                      {n.direction === "LONG" ? "▲" : "▼"}
                    </span>
                    <span className={s.bellText}>
                      <strong>
                        {instrumentName(n.canonicalId)} {n.timeframe} · {n.direction === "LONG" ? "Long" : "Short"}
                      </strong>
                      <small>
                        {n.setup} · {ago(n.seenAt, open.now)}
                      </small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href="/dashboard/signals" className={s.bellAll} onClick={() => setOpen(null)}>
            All signals and how they did
          </Link>
        </div>
      ) : null}
    </div>
  );
}
