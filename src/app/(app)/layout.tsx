/**
 * The signed-in app (dashboard, account, admin): sidebar, ticker tape and page, on the design
 * tokens. Each page still checks the session itself (requireUser / requireRole): a layout doesn't
 * re-render on every navigation, so it can't be the gate.
 */
import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import AppShell from "@/components/shell/AppShell";
import { SIDEBAR_COOKIE } from "@/components/shell/nav";
import BellLoader, { BellFallback } from "@/components/shell/BellLoader";
import TickerTapeLoader, { TickerTapeFallback } from "@/components/shell/TickerTapeLoader";
import { getUser } from "@/server/auth/dal";
import "@/components/ui/tokens.css";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getUser();
  // Signed out, or a password still to change: the page redirects; nothing of the app shows
  if (!user || user.mustChangePassword) return children;
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  return (
    <AppShell
      user={{ name: user.name, email: user.email, role: user.role }}
      collapsed={collapsed}
      ticker={
        <Suspense fallback={<TickerTapeFallback />}>
          <TickerTapeLoader />
        </Suspense>
      }
      bell={
        <Suspense fallback={<BellFallback />}>
          <BellLoader userId={user.id} />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
