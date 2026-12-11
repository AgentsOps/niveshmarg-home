/** /admin/users: create accounts and manage them (admins only; traders get the 403 page). */
import type { Metadata } from "next";
import AuditList from "@/components/admin/AuditList";
import CreateUserDialog from "@/components/admin/CreateUserDialog";
import UsersTable from "@/components/admin/UsersTable";
import PageHeader from "@/components/shell/PageHeader";
import Card from "@/components/ui/Card";
import { authDb, requireRole } from "@/server/auth/dal";
import { MIN_PASSWORD_LENGTH } from "@/server/auth/password";
import { listUsers, recentAudit, sessionCounts } from "@/server/auth/store";

export const metadata: Metadata = {
  title: "Users",
  robots: { index: false, follow: false },
};

export default async function UsersPage() {
  const admin = await requireRole("admin");
  const db = await authDb();
  if (!db) throw new Error("No database configured.");
  const [users, sessions, activity] = await Promise.all([listUsers(db), sessionCounts(db), recentAudit(db, 50)]);
  const active = users.filter((u) => !u.disabled);
  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Users"
        lead={`${active.length} active ${active.length === 1 ? "account" : "accounts"}, ${active.filter((u) => u.role === "admin").length} of them admins. Accounts are created here only; there is no sign-up.`}
        actions={<CreateUserDialog minLength={MIN_PASSWORD_LENGTH} />}
      />
      <Card flush>
        <UsersTable users={users} sessions={sessions} selfId={admin.id} />
      </Card>
      <Card title="Recent activity" flush>
        <AuditList entries={activity} />
      </Card>
    </>
  );
}
