"use client";
/**
 * Search (⌘K / Ctrl+K): jump to a page, or open a coin's chart. Admin pages are listed for admins
 * only. Arrow keys move through the results, Enter opens one, Escape closes.
 */
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, useTransition, type KeyboardEvent } from "react";
import CoinIcon from "@/components/ui/CoinIcon";
import Icon, { type IconName } from "@/components/ui/Icon";
import { COINS } from "@/lib/crypto/coins";
import { isChartHref } from "./NavigationLink";
import { NAV } from "./nav";
import type { ShellUser } from "./types";

type Role = ShellUser["role"];
import s from "./shell.module.css";

export interface PaletteItem {
  id: string;
  group: "Pages" | "Charts";
  label: string;
  href: string;
  /** Extra words it is found by. */
  keywords: string;
  icon?: IconName;
  coin?: string;
}

/** Everything the palette can open for a user of `role`. */
export function paletteItems(role: Role): PaletteItem[] {
  const pages: PaletteItem[] = NAV.filter((sec) => !sec.adminOnly || role === "admin").flatMap((sec) =>
    sec.links.filter((l) => !l.external).map((l) => ({ id: l.href, group: "Pages" as const, label: l.label, href: l.href, keywords: sec.title, icon: l.icon })),
  );
  pages.push({ id: "/account", group: "Pages", label: "Account", href: "/account", keywords: "password profile sign out", icon: "account" });
  pages.push({ id: "/account/brokers", group: "Pages", label: "My brokers", href: "/account/brokers", keywords: "exchange api key delta shark coindcx connect", icon: "link" });
  const charts: PaletteItem[] = COINS.filter((c) => c.chartId).map((c) => ({
    id: c.pair,
    group: "Charts",
    label: `${c.name} chart`,
    href: `/go/chart/${c.chartId}`,
    keywords: `${c.symbol} ${c.pair} ${c.category}`,
    coin: c.symbol,
  }));
  if (role === "admin") pages.push({ id: "/admin/ui", group: "Pages", label: "Components", href: "/admin/ui", keywords: "Admin design system", icon: "components" });
  pages.push({ id: "/dashboard/transactions", group: "Pages", label: "Transactions", href: "/dashboard/transactions", keywords: "Portfolio", icon: "transactions" });
  return [...pages, ...charts];
}

/** Items whose label or keywords contain every word of `query`, case ignored; labels starting with it first. */
export function searchPalette(items: PaletteItem[], query: string): PaletteItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  const hits = items.filter((i) => {
    const text = `${i.label} ${i.keywords}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const q = words.join(" ");
  return hits.sort((a, b) => Number(b.label.toLowerCase().startsWith(q)) - Number(a.label.toLowerCase().startsWith(q)));
}

const noop = () => () => {};

export default function CommandPalette({ role }: { role: Role }) {
  const router = useRouter();
  const [navigating, navigate] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const mac = useSyncExternalStore(
    noop,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );

  const items = useMemo(() => paletteItems(role), [role]);
  const results = useMemo(() => searchPalette(items, query), [items, query]);

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!d || !open) return;
    const before = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    input.current?.focus();
    return () => {
      if (d.open) d.close();
      before?.focus?.();
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    setQuery("");
    setActive(0);
  };

  const go = (item: PaletteItem | undefined) => {
    if (!item) return;
    close();
    if (isChartHref(item.href)) window.open(item.href, "_blank", "noopener,noreferrer");
    else navigate(() => router.push(item.href));
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((a) => (results.length ? (a + step + results.length) % results.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[active]);
    }
  };

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  return (
    <>
      {navigating && <span hidden data-route-pending />}
      <button type="button" className={s.searchBtn} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Icon name="search" size={18} />
        <span className={s.searchText}>Search pages and coins</span>
        <kbd className={s.kbd}>{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      <dialog
        ref={dialog}
        className={s.palette}
        aria-label="Search"
        onClose={() => open && close()}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        {open ? (
          <div className={s.paletteBody}>
            <div className={s.paletteInput}>
              <Icon name="search" size={18} />
              <input
                ref={input}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={results.length ? `${listId}-${active}` : undefined}
                aria-autocomplete="list"
                placeholder="Search pages and coins…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKey}
                autoComplete="off"
                spellCheck={false}
              />
              <kbd className={s.kbd}>Esc</kbd>
            </div>
            <ul id={listId} role="listbox" aria-label="Results" className={s.paletteList}>
              {results.length === 0 ? (
                <li className={s.paletteEmpty} role="presentation">
                  Nothing matches &ldquo;{query}&rdquo;.
                </li>
              ) : (
                results.map((item, i) => (
                  <li
                    key={item.id}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    className={s.paletteItem}
                    onPointerMove={() => setActive(i)}
                    onClick={() => go(item)}
                  >
                    {item.coin ? <CoinIcon symbol={item.coin} size={22} /> : <Icon name={item.icon ?? "dashboard"} size={18} />}
                    <span>{item.label}</span>
                    <small>{item.group === "Charts" ? "Chart" : "Page"}</small>
                  </li>
                ))
              )}
            </ul>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
