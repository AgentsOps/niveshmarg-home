/**
 * The sidebar's sections and links. Only pages that exist are listed; each phase of
 * docs/plans/crypto-dashboard-auth.md adds its own (Portfolio, Transactions, Watchlist …).
 */
import type { IconName } from "@/components/ui/Icon";

export interface NavLink {
  href: string;
  label: string;
  icon: IconName;
  /** Also active on paths below this one. */
  prefix?: boolean;
  external?: boolean;
}

export interface NavSection {
  title: string;
  links: NavLink[];
  adminOnly?: boolean;
}

export const NAV: NavSection[] = [
  {
    title: "Main",
    links: [
      { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
      { href: "/dashboard/portfolio", label: "Portfolio", icon: "portfolio" },
      { href: "/dashboard/watchlist", label: "Watchlist", icon: "watchlist" },
      { href: "/dashboard/performance", label: "Performance", icon: "performance" },
      { href: "/dashboard/transactions", label: "Transactions", icon: "transactions" },
      { href: "/dashboard/journal", label: "Trading journal", icon: "transactions", prefix: true },
    ],
  },
  {
    title: "Explore",
    links: [
      { href: "/dashboard/markets", label: "Markets", icon: "markets" },
      { href: "/dashboard/signals", label: "Signals", icon: "signals" },
      { href: "/go/chart", label: "Chart", icon: "chart", external: true },
    ],
  },
  {
    title: "Admin",
    adminOnly: true,
    links: [
      { href: "/admin/users", label: "Users", icon: "users", prefix: true },
      { href: "/admin/brokers", label: "Brokers", icon: "link" },
      { href: "/admin/recorder", label: "Recorder", icon: "database" },
      { href: "/admin/ui", label: "Components", icon: "components", prefix: true },
    ],
  },
];

export function isActive(link: NavLink, pathname: string): boolean {
  return pathname === link.href || Boolean(link.prefix && pathname.startsWith(`${link.href}/`));
}

/** Cookie remembering a collapsed sidebar, read on the server so the first paint is right. */
export const SIDEBAR_COOKIE = "nm_sidebar";
