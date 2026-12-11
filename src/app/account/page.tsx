/** /account: who you are signed in as, your password, and the browsers signed in to your account. */
import type { Metadata } from "next";
import Link from "next/link";
import AppFrame, { Card, PageHead } from "@/components/app/AppFrame";
import SignOutOthers from "@/components/account/SignOutOthers";
import styles from "@/components/app/app.module.css";
import { describeUserAgent, formatAgo, formatDateTime } from "@/lib/auth/format";
import { authDb, getSession, requireUser } from "@/server/auth/dal";
import { listSessions } from "@/server/auth/store";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const user = await requireUser();
  const current = (await getSession())?.sessionId;
  const db = await authDb();
  const sessions = db ? await listSessions(db, user.id) : [];
  return (
    <AppFrame user={user} active="account">
      <PageHead title="Account" lead="Your details are managed by an administrator. Ask one to change your name, email or role." />
      <div className={styles.grid2}>
        <Card title="Profile">
          <dl className={styles.kv}>
            <dt>Name</dt>
            <dd>{user.name}</dd>
            <dt>Email</dt>
            <dd>{user.email}</dd>
            <dt>Role</dt>
            <dd>
              <span className={`${styles.badge} ${user.role === "admin" ? styles.badgeAdmin : ""}`}>{user.role}</span>
            </dd>
            <dt>Member since</dt>
            <dd>{formatDateTime(user.createdAt).replace(/,.*$/, "")}</dd>
            <dt>Last sign-in</dt>
            <dd>{formatDateTime(user.lastLoginAt)}</dd>
          </dl>
        </Card>
        <Card title="Password">
          <div style={{ display: "grid", gap: 14, justifyItems: "start" }}>
            <p className={styles.dialogText}>Changing it signs out every other browser signed in to your account.</p>
            <Link href="/account/password?next=%2Faccount" className={styles.btn}>
              Change password
            </Link>
          </div>
        </Card>
      </div>
      <Card title="Signed-in browsers" flush>
        <ul className={styles.list}>
          {sessions.map((s) => (
            <li key={s.id}>
              <span>
                <strong>{describeUserAgent(s.userAgent)}</strong>
                {s.id === current ? <span className={`${styles.badge} ${styles.badgeGood}`} style={{ marginLeft: 8 }}>This browser</span> : null}
                <br />
                <span className={styles.muted}>
                  {s.ip ? `${s.ip} · ` : ""}signed in {formatDateTime(s.createdAt)}
                </span>
              </span>
              <span className={`${styles.muted} ${styles.nowrap}`}>Active {formatAgo(s.lastSeenAt).toLowerCase()}</span>
            </li>
          ))}
        </ul>
        <div className={styles.cardBody} style={{ borderTop: "1px solid #efeef6" }}>
          <SignOutOthers others={sessions.filter((s) => s.id !== current).length} />
        </div>
      </Card>
    </AppFrame>
  );
}
