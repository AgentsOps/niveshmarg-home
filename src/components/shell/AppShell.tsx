"use client";
/**
 * The frame of every signed-in page: the sidebar (collapsible; icons only under 1280px; a drawer
 * under 768px with a bar to open it), the ticker tape, a top bar with search (⌘K) and the signals
 * bell, and the page.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { IconButton } from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import CommandPalette from "./CommandPalette";
import type { ShellUser } from "./types";
import { isActive, NAV, SIDEBAR_COOKIE } from "./nav";
import UserCard from "./UserCard";
import s from "./shell.module.css";

function Brand({ compact }: { compact: boolean }) {
  return (
    <Link href="/dashboard" className={s.brand} aria-label="Niveshmarg Edge, dashboard">
      <span className={s.logo} aria-hidden="true" />
      {compact ? null : (
        <span className={s.brandText}>
          Niveshmarg <span className={s.brandBadge}>EDGE</span>
        </span>
      )}
    </Link>
  );
}

export default function AppShell({
  user,
  collapsed: initialCollapsed,
  ticker,
  bell,
  children,
}: {
  user: ShellUser;
  collapsed: boolean;
  /** The ticker tape (streamed in by the layout). */
  ticker: ReactNode;
  /** The signals bell (streamed in by the layout). */
  bell: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  const [drawerPath, setDrawerPath] = useState(pathname);

  // a navigation closes the drawer (adjusted while rendering, not in an effect)
  if (drawerPath !== pathname) {
    setDrawerPath(pathname);
    setDrawer(false);
  }

  useEffect(() => {
    if (!drawer) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [drawer]);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  };

  const sections = NAV.filter((sec) => !sec.adminOnly || user.role === "admin");

  return (
    <div className={s.shell} data-collapsed={collapsed || undefined} data-drawer={drawer || undefined}>
      <header className={s.mobileBar}>
        <IconButton icon="menu" label="Open menu" plain onClick={() => setDrawer(true)} aria-expanded={drawer} aria-controls="app-sidebar" />
        <Brand compact={false} />
      </header>

      <div className={s.scrim} onClick={() => setDrawer(false)} aria-hidden="true" />

      <aside id="app-sidebar" className={s.sidebar} aria-label="Main">
        <div className={s.sideTop}>
          <Brand compact={collapsed} />
          <IconButton
            className={s.collapseBtn}
            icon={collapsed ? "expand" : "collapse"}
            label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            size="sm"
            plain
            onClick={toggle}
          />
          <IconButton className={s.closeBtn} icon="close" label="Close menu" size="sm" plain onClick={() => setDrawer(false)} />
        </div>

        <nav className={s.nav}>
          {sections.map((sec) => (
            <div key={sec.title} className={s.section}>
              <p className={s.sectionTitle}>{sec.title}</p>
              <ul className={s.links}>
                {sec.links.map((link) => {
                  const on = isActive(link, pathname);
                  return (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className={s.link}
                        aria-current={on ? "page" : undefined}
                        title={link.label}
                        prefetch={link.external ? false : undefined}
                      >
                        <Icon name={link.icon} size={20} />
                        <span className={s.linkText}>{link.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className={s.sideBottom}>
          <UserCard user={user} />
        </div>
      </aside>

      <div className={s.column}>
        {ticker}
        <div className={s.topBar}>
          <CommandPalette role={user.role} />
          <div className={s.topActions}>{bell}</div>
        </div>
        <main className={s.main} id="main">
          {children}
        </main>
      </div>
    </div>
  );
}
