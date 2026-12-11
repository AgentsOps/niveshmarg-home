/**
 * The frame of the signed-in pages: brand, the sections the user may open (Users for admins only),
 * and who is signed in with Sign out. Phase 3 replaces it with the dashboard's sidebar shell.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import BrandMark from "@/components/BrandMark";
import { logout } from "@/server/auth/actions";
import type { User } from "@/server/auth/store";
import styles from "./app.module.css";

export type FrameSection = "dashboard" | "chart" | "users" | "account";

const SECTIONS: { key: FrameSection; href: string; label: string; admin?: boolean }[] = [
  { key: "dashboard", href: "/dashboard", label: "Dashboard" },
  { key: "chart", href: "/go/chart", label: "Chart" },
  { key: "users", href: "/admin/users", label: "Users", admin: true },
  { key: "account", href: "/account", label: "Account" },
];

export default function AppFrame({ user, active, children }: { user: User; active: FrameSection; children: ReactNode }) {
  return (
    <div className={styles.frame}>
      <header className={styles.bar}>
        <BrandMark />
        <nav className={styles.nav} aria-label="Sections">
          {SECTIONS.filter((s) => !s.admin || user.role === "admin").map((s) => (
            <Link key={s.key} href={s.href} className={styles.navLink} aria-current={s.key === active ? "page" : undefined}>
              {s.label}
            </Link>
          ))}
        </nav>
        <div className={styles.me}>
          <div className={styles.meName}>
            <strong>{user.name}</strong>
            <span>{user.role === "admin" ? "Admin" : "Trader"}</span>
          </div>
          <form action={logout}>
            <button type="submit" className={styles.btnSecondary}>
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}

/** Title and lead at the top of a page, with optional actions on the right. */
export function PageHead({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={styles.pageHead}>
      <div>
        <h1 className={styles.pageTitle}>{title}</h1>
        {lead ? <p className={styles.pageLead}>{lead}</p> : null}
      </div>
      {actions}
    </div>
  );
}

/** A white panel with a title row (and optional actions) above its content. */
export function Card({ title, actions, children, flush }: { title?: string; actions?: ReactNode; children: ReactNode; flush?: boolean }) {
  return (
    <section className={styles.card}>
      {title ? (
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle}>{title}</h2>
          {actions}
        </div>
      ) : null}
      {flush ? children : <div className={styles.cardBody}>{children}</div>}
    </section>
  );
}
