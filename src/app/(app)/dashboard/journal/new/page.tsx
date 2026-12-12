import type { Metadata } from "next";
import ManualTradeForm from "@/components/journal/ManualTradeForm";
import PageHeader from "@/components/shell/PageHeader";
import Card from "@/components/ui/Card";
import { requireUser } from "@/server/auth/dal";

export const metadata: Metadata = { title: "Add journal trade", robots: { index: false, follow: false } };

export default async function NewTradePage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Add trade" lead="Record a closed trade in your journal." />
      <Card>
        <ManualTradeForm />
      </Card>
    </>
  );
}
