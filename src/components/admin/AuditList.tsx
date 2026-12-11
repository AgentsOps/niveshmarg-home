import { auditIsWarning, auditSentence } from "@/lib/auth/auditText";
import { formatDateTime } from "@/lib/auth/format";
import type { AuditEntry } from "@/server/auth/store";
import styles from "@/components/app/app.module.css";

/** The audit log, newest first, one sentence per entry. */
export default function AuditList({ entries }: { entries: AuditEntry[] }) {
  if (!entries.length) return <p className={`${styles.cardBody} ${styles.muted}`}>Nothing yet.</p>;
  return (
    <ul className={styles.list}>
      {entries.map((e) => (
        <li key={e.id}>
          <span style={auditIsWarning(e.action) ? { color: "#a1182b" } : undefined}>{auditSentence(e)}</span>
          <span className={`${styles.muted} ${styles.nowrap}`} title={e.ip ? `From ${e.ip}` : undefined}>
            {formatDateTime(e.at)}
          </span>
        </li>
      ))}
    </ul>
  );
}
