import { List, ListItem } from "@/components/ui/Layout";
import { EmptyState } from "@/components/ui/States";
import { auditIsWarning, auditSentence } from "@/lib/auth/auditText";
import { formatDateTime } from "@/lib/auth/format";
import type { AuditEntry } from "@/server/auth/store";

/** The audit log, newest first, one sentence per entry. */
export default function AuditList({ entries }: { entries: AuditEntry[] }) {
  if (!entries.length) return <EmptyState title="Nothing yet">Sign-ins and account changes appear here.</EmptyState>;
  return (
    <List label="Recent activity">
      {entries.map((e) => (
        <ListItem
          key={e.id}
          tone={auditIsWarning(e.action) ? "bad" : undefined}
          aside={<span title={e.ip ? `From ${e.ip}` : undefined}>{formatDateTime(e.at)}</span>}
        >
          {auditSentence(e)}
        </ListItem>
      ))}
    </List>
  );
}
