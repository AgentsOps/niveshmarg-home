/** /admin/ui: the design system's pieces in their states (admins only). */
import type { Metadata } from "next";
import Gallery from "@/components/gallery/Gallery";
import PageHeader from "@/components/shell/PageHeader";
import { requireRole } from "@/server/auth/dal";
import { getMarketTickers } from "@/server/market/tickers";

export const metadata: Metadata = {
  title: "Components",
  robots: { index: false, follow: false },
};

export default async function ComponentsPage() {
  await requireRole("admin");
  const tickers = await getMarketTickers();
  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Components"
        lead="Every piece of the dashboard's design system, in its states. Pages are built from these (src/components/ui), so a change here shows everywhere."
      />
      <Gallery tickers={tickers} />
    </>
  );
}
