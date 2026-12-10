"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import s from "@/components/learn/learn.module.css";

export type SidebarItem = {
  name: string;
  href: string;
  bias: string;
  /** Lower-cased name and aliases. */
  text: string;
};
export type SidebarGroup = { slug: string; name: string; items: SidebarItem[] };

/** Left-hand list of every pattern, grouped by category, with a search box. */
export default function PatternSidebar({ groups, current }: { groups: SidebarGroup[]; current: string }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groups.map((g) => [g.slug, g.items.some((it) => it.href === current)])),
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Bring the current page's link into view inside the list (without scrolling the page).
  useEffect(() => {
    const list = listRef.current;
    const el = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (list && el) list.scrollTop = el.offsetTop - list.clientHeight / 2;
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = groups
    .map((g) => ({ ...g, items: q ? g.items.filter((it) => it.text.includes(q)) : g.items }))
    .filter((g) => g.items.length > 0);
  const total = filtered.reduce((n, g) => n + g.items.length, 0);

  return (
    <nav className={s.sidebar} aria-label="All patterns" data-open={mobileOpen || undefined}>
      <button
        type="button"
        className={s.sideToggle}
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen((o) => !o)}
      >
        All patterns <span aria-hidden>{mobileOpen ? "−" : "+"}</span>
      </button>
      <div className={s.sideBody}>
        <div className={s.sideSearch}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search patterns…"
            aria-label="Search patterns"
          />
        </div>
        <div className={s.sideList} ref={listRef}>
          {filtered.map((g) => {
            const expanded = q ? true : open[g.slug];
            return (
              <div key={g.slug} className={s.sideGroup}>
                <button
                  type="button"
                  className={s.sideHead}
                  aria-expanded={expanded}
                  onClick={() => setOpen((o) => ({ ...o, [g.slug]: !o[g.slug] }))}
                  disabled={Boolean(q)}
                >
                  <span>{g.name}</span>
                  <span className={s.sideCount}>{g.items.length}</span>
                </button>
                {expanded && (
                  <ul>
                    {g.items.map((it) => (
                      <li key={it.href}>
                        <Link
                          href={it.href}
                          className={s.sideLink}
                          aria-current={it.href === current ? "page" : undefined}
                          onClick={() => setMobileOpen(false)}
                        >
                          <i className={s.sideDot} data-bias={it.bias} aria-hidden />
                          {it.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
          {total === 0 && <p className={s.sideEmpty}>No pattern matches “{query}”.</p>}
        </div>
      </div>
    </nav>
  );
}
