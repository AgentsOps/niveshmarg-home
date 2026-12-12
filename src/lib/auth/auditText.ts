/** One audit-log entry as a sentence for the "Recent activity" list. */

export interface AuditPerson {
  id: number;
  name: string;
  email: string;
}

export interface AuditLike {
  action: string;
  actor: AuditPerson | null;
  target: AuditPerson | null;
  detail: Record<string, unknown>;
}

const REASONS: Record<string, string> = { password: "wrong password", unknown: "no such account", disabled: "account disabled" };

function plural(n: unknown, one: string, many: string): string {
  const count = Number(n) || 0;
  return `${count} ${count === 1 ? one : many}`;
}

const BROKER_NAMES: Record<string, string> = { delta: "Delta Exchange India", shark: "Shark Exchange", coindcx: "CoinDCX" };

/** "Delta Exchange India (Main account)" from an entry's detail. */
function broker(detail: Record<string, unknown>, fallback = "a broker connection"): string {
  const name = BROKER_NAMES[String(detail.broker)];
  if (!name) return fallback;
  return detail.label ? `${name} (${String(detail.label)})` : name;
}

export function auditSentence(e: AuditLike): string {
  const actor = e.actor?.name || e.actor?.email || "Someone";
  const target = e.target?.email || "a deleted account";
  const self = e.actor && e.target && e.actor.id === e.target.id;
  switch (e.action) {
    case "login":
      return `${actor} signed in`;
    case "logout":
      return `${actor} signed out`;
    case "login_failed":
      return `Failed sign-in for ${String(e.detail.email ?? target)} (${REASONS[String(e.detail.reason)] ?? "refused"})`;
    case "password_changed":
      return `${actor} changed their password`;
    case "user_created":
      return e.detail.via === "bootstrap"
        ? `First admin ${target} created from the server settings`
        : `${actor} created ${target} as ${String(e.detail.role ?? "a user")}`;
    case "role_changed":
      return `${actor} changed ${target} from ${String(e.detail.from)} to ${String(e.detail.to)}`;
    case "user_disabled":
      return `${actor} disabled ${target}`;
    case "user_enabled":
      return `${actor} enabled ${target}`;
    case "password_reset":
      return `${actor} reset the password of ${target}`;
    case "sessions_revoked":
      return self
        ? `${actor} signed out ${plural(e.detail.sessions, "other browser", "other browsers")}`
        : `${actor} signed ${target} out of ${plural(e.detail.sessions, "browser", "browsers")}`;
    case "broker_connected":
      return `${actor} connected ${broker(e.detail)}`;
    case "broker_key_replaced":
      return `${actor} replaced the key of ${broker(e.detail)}`;
    case "broker_key_rejected":
      return `${broker(e.detail, "An exchange")} rejected a key from ${actor}${e.detail.kind ? ` (${String(e.detail.kind)})` : ""}`;
    case "broker_removed":
      return `${actor} removed ${broker(e.detail)}`;
    case "broker_disabled":
      return `${actor} turned off ${target}'s ${broker(e.detail)}`;
    case "broker_enabled":
      return `${actor} turned on ${target}'s ${broker(e.detail)}`;
    default:
      return `${actor}: ${e.action.replace(/_/g, " ")}${e.target ? ` (${target})` : ""}`;
  }
}

/** Whether an entry is worth a second look (shown in red). */
export function auditIsWarning(action: string): boolean {
  return action === "login_failed" || action === "user_disabled" || action === "broker_key_rejected" || action === "broker_disabled";
}
