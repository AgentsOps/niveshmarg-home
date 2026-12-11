import Badge from "@/components/ui/Badge";
import DataTable, { type Column } from "@/components/ui/DataTable";
import { formatAgo, formatDateTime } from "@/lib/auth/format";
import type { User } from "@/server/auth/store";
import UserActions from "./UserActions";
import s from "./admin.module.css";

interface Row {
  user: User;
  count: number;
  self: boolean;
}

const roleBadge = (role: User["role"], className?: string) => (
  <Badge tone={role === "admin" ? "brand" : "neutral"} className={className}>
    {role}
  </Badge>
);

const COLUMNS: Column<Row>[] = [
  {
    key: "user",
    header: "User",
    cell: ({ user, self }) => (
      <div className={s.who}>
        <strong>
          {user.name}
          {self ? <span className={s.muted}> (you)</span> : null}
        </strong>
        <span>{user.email}</span>
      </div>
    ),
  },
  { key: "role", header: "Role", hideBelow: "md", cell: ({ user }) => roleBadge(user.role) },
  {
    key: "status",
    header: "Status",
    cell: ({ user }) => (
      <div className={s.badges}>
        {roleBadge(user.role, s.narrowOnly)}
        {user.disabled ? <Badge tone="bad">Disabled</Badge> : <Badge tone="good">Active</Badge>}
        {user.mustChangePassword && !user.disabled ? <Badge tone="warn">Temp password</Badge> : null}
      </div>
    ),
  },
  {
    key: "last",
    header: "Last sign-in",
    hideBelow: "md",
    cell: ({ user }) => (
      <span className={s.nowrap} title={user.lastLoginAt ? formatDateTime(user.lastLoginAt) : undefined}>
        {formatAgo(user.lastLoginAt)}
      </span>
    ),
  },
  {
    key: "browsers",
    header: "Signed in on",
    hideBelow: "lg",
    cell: ({ count }) => <span className={s.muted}>{count === 0 ? "No browsers" : count === 1 ? "1 browser" : `${count} browsers`}</span>,
  },
  {
    key: "created",
    header: "Created",
    hideBelow: "lg",
    cell: ({ user }) => <span className={`${s.muted} ${s.nowrap}`}>{formatDateTime(user.createdAt).replace(/,.*$/, "")}</span>,
  },
  {
    key: "actions",
    header: "Actions",
    srHeader: true,
    align: "right",
    width: 56,
    cell: ({ user, count, self }) => (
      <UserActions user={{ id: user.id, name: user.name, email: user.email, role: user.role, disabled: user.disabled, sessions: count }} self={self} />
    ),
  },
];

/** Every account with its role, status and last sign-in; the ⋯ menu acts on it. */
export default function UsersTable({ users, sessions, selfId }: { users: User[]; sessions: Map<number, number>; selfId: number }) {
  const rows = users.map((user) => ({ user, count: sessions.get(user.id) ?? 0, self: user.id === selfId }));
  return (
    <DataTable
      caption="User accounts"
      columns={COLUMNS}
      rows={rows}
      rowKey={(r) => r.user.id}
      rowClassName={(r) => (r.user.disabled ? s.dim : undefined)}
    />
  );
}
