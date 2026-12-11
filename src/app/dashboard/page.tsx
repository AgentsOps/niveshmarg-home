/**
 * /dashboard: where sign-in lands. For now the account and links to the chart; the crypto
 * dashboard (docs/plans/crypto-dashboard-auth.md) replaces this page.
 */
import type { Metadata } from "next";
import Link from "next/link";
import AuthCard from "@/components/auth/AuthCard";
import SignOutButton from "@/components/auth/SignOutButton";
import styles from "@/components/auth/auth.module.css";
import { requireUser } from "@/server/auth/dal";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  const user = await requireUser();
  return (
    <AuthCard title={`Welcome back, ${user.name.split(" ")[0]}`}>
      <div className={styles.who}>
        <strong>{user.name}</strong>
        <span>{user.email}</span>
        <span className={styles.role}>{user.role}</span>
      </div>
      <div className={styles.actions}>
        <Link href="/go/chart" className={styles.button}>
          Open chart
        </Link>
        <Link href="/account/password" className={styles.secondary}>
          Change password
        </Link>
        <SignOutButton />
      </div>
    </AuthCard>
  );
}
