/**
 * /dashboard: where sign-in lands. For now the account and links to the chart; the crypto
 * dashboard widgets (docs/plans/crypto-dashboard-auth.md, phase 5) replace this page.
 */
import type { Metadata } from "next";
import PageHeader from "@/components/shell/PageHeader";
import { ButtonLink } from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { dialogTextClass } from "@/components/ui/Dialog";
import { Grid, Stack } from "@/components/ui/Layout";
import { requireUser } from "@/server/auth/dal";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

function greeting(now = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(now));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export default async function DashboardPage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader
        eyebrow={`${greeting()}, ${user.name.split(" ")[0]}`}
        title="Dashboard"
        lead="Your portfolio and watchlist are on their way. Meanwhile, prices run along the top and the chart is ready."
      />
      <Grid>
        <Card title="Chart" subtitle="Live BTC, ETH and SOL">
          <Stack>
            <p className={dialogTextClass}>Smart Money Concepts, patterns, price action and signals on live Binance data.</p>
            <ButtonLink href="/go/chart" icon="chart" prefetch={false}>
              Open chart
            </ButtonLink>
          </Stack>
        </Card>
        {user.role === "admin" ? (
          <Card title="Users" subtitle="Admins only">
            <Stack>
              <p className={dialogTextClass}>Create accounts for traders and admins, and manage who can sign in.</p>
              <ButtonLink href="/admin/users" variant="secondary" icon="users">
                Manage users
              </ButtonLink>
            </Stack>
          </Card>
        ) : null}
      </Grid>
    </>
  );
}
