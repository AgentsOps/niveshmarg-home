import { formatAgo, formatDateTime } from "@/lib/auth/format";
import type { User } from "@/server/auth/store";
import styles from "@/components/app/app.module.css";
import UserActions from "./UserActions";

/** Every account with its role, status and last sign-in; the ⋯ menu acts on it. */
export default function UsersTable({ users, sessions, selfId }: { users: User[]; sessions: Map<number, number>; selfId: number }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">User</th>
            <th scope="col">Role</th>
            <th scope="col">Status</th>
            <th scope="col">Last sign-in</th>
            <th scope="col">Signed in on</th>
            <th scope="col">Created</th>
            <th scope="col">
              <span className={styles.srOnly}>Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => {
            const count = sessions.get(u.id) ?? 0;
            const self = u.id === selfId;
            return (
              <tr key={u.id} className={u.disabled ? styles.dim : undefined}>
                <td>
                  <div className={styles.who}>
                    <strong>
                      {u.name}
                      {self ? <span className={styles.muted}> (you)</span> : null}
                    </strong>
                    <span>{u.email}</span>
                  </div>
                </td>
                <td>
                  <span className={`${styles.badge} ${u.role === "admin" ? styles.badgeAdmin : ""}`}>{u.role}</span>
                </td>
                <td>
                  <div className={styles.badges}>
                    <span className={`${styles.badge} ${styles.narrowOnly} ${u.role === "admin" ? styles.badgeAdmin : ""}`}>{u.role}</span>
                    {u.disabled ? (
                      <span className={`${styles.badge} ${styles.badgeBad}`}>Disabled</span>
                    ) : (
                      <span className={`${styles.badge} ${styles.badgeGood}`}>Active</span>
                    )}
                    {u.mustChangePassword && !u.disabled ? <span className={`${styles.badge} ${styles.badgeWarn}`}>Temp password</span> : null}
                  </div>
                </td>
                <td className={styles.nowrap} title={u.lastLoginAt ? formatDateTime(u.lastLoginAt) : undefined}>
                  {formatAgo(u.lastLoginAt)}
                </td>
                <td className={styles.muted}>{count === 0 ? "No browsers" : count === 1 ? "1 browser" : `${count} browsers`}</td>
                <td className={`${styles.muted} ${styles.nowrap}`}>{formatDateTime(u.createdAt).replace(/,.*$/, "")}</td>
                <td className={styles.right}>
                  <UserActions user={{ id: u.id, name: u.name, email: u.email, role: u.role, disabled: u.disabled, sessions: count }} self={self} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
