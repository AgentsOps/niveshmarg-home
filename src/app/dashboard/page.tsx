/**
 * /dashboard: where sign-in lands. For now the account and links to the chart; the crypto
 * dashboard (docs/plans/crypto-dashboard-auth.md) replaces this page.
 */
import type { Metadata } from "next";
import Link from "next/link";
import AppFrame, { Card, PageHead } from "@/components/app/AppFrame";
import styles from "@/components/app/app.module.css";
import { requireUser } from "@/server/auth/dal";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  const user = await requireUser();
  return (
    <AppFrame user={user} active="dashboard">
      <PageHead title={`Welcome back, ${user.name.split(" ")[0]}`} lead="The crypto dashboard is on its way. Meanwhile, the chart is ready." />
      <div className={styles.grid2}>
        <Card title="Chart">
          <div style={{ display: "grid", gap: 14, justifyItems: "start" }}>
            <p className={styles.dialogText}>Live BTC, ETH and SOL with Smart Money Concepts, patterns, price action and signals.</p>
            <Link href="/go/chart" className={styles.btn}>
              Open chart
            </Link>
          </div>
        </Card>
        {user.role === "admin" ? (
          <Card title="Users">
            <div style={{ display: "grid", gap: 14, justifyItems: "start" }}>
              <p className={styles.dialogText}>Create accounts for traders and admins, and manage who can sign in.</p>
              <Link href="/admin/users" className={styles.btnSecondary}>
                Manage users
              </Link>
            </div>
          </Card>
        ) : null}
      </div>
    </AppFrame>
  );
}
