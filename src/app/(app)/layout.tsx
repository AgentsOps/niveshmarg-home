/**
 * The signed-in app (dashboard, account, admin): sidebar, ticker tape and page, on the design
 * tokens. Each page still checks the session itself (requireUser / requireRole): a layout doesn't
 * re-render on every navigation, so it can't be the gate.
 */
import type { Viewport } from "next";
import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import AppShell from "@/components/shell/AppShell";
import { SIDEBAR_COOKIE } from "@/components/shell/nav";
import BellLoader, { BellFallback } from "@/components/shell/BellLoader";
import TickerTapeLoader, { TickerTapeFallback } from "@/components/shell/TickerTapeLoader";
import { parseTheme, THEME_COOKIE, themeBackground } from "@/lib/theme";
import { getUser } from "@/server/auth/dal";
import "@/components/ui/tokens.css";

/** The browser's theme-color follows the app's theme (both, by the device's setting, for "system"). */
export async function generateViewport(): Promise<Viewport> {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  const bg = themeBackground(theme.skin);
  if (theme.mode !== "system") return { themeColor: bg[theme.mode], colorScheme: theme.mode };
  return {
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: bg.light },
      { media: "(prefers-color-scheme: dark)", color: bg.dark },
    ],
    colorScheme: "light dark",
  };
}

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getUser();
  // Signed out, or a password still to change: the page redirects; nothing of the app shows
  if (!user || user.mustChangePassword) return children;
  const jar = await cookies();
  const collapsed = jar.get(SIDEBAR_COOKIE)?.value === "collapsed";
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  return (
    <AppShell
      user={{ name: user.name, email: user.email, role: user.role }}
      collapsed={collapsed}
      theme={theme}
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
