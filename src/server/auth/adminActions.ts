"use server";
/**
 * Server Actions for /admin/users and /account. Each checks the caller itself: admins only for
 * managing accounts, any signed-in user for their own sessions. The ids in the form say which
 * account to change; who is changing it always comes from the session.
 */
import { refresh } from "next/cache";
import { authDb, getSession, requestMeta, requireRole, requireUser } from "./dal";
import { generatePassword, hashPassword, passwordProblem } from "./password";
import {
  AccountRuleError,
  audit,
  changeRole,
  createUser,
  EmailTaken,
  isEmail,
  normalizeEmail,
  resetPassword,
  revokeUserSessions,
  ROLES,
  setDisabled,
  type Role,
} from "./store";

export interface ActionResult {
  error?: string;
  message?: string;
  /** A temporary password to show the admin once, with the account it belongs to. */
  issued?: { email: string; password: string };
}

const NO_DATABASE: ActionResult = { error: "This server has no database configured." };

function userIdFrom(form: FormData): number | null {
  const id = Number(form.get("userId"));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Turn the refusals the store raises into a message; anything else is a real error. */
async function guarded(run: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof AccountRuleError || err instanceof EmailTaken) return { error: err.message };
    throw err;
  }
}

export async function createUserAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireRole("admin");
  const name = String(form.get("name") ?? "").trim();
  const email = normalizeEmail(String(form.get("email") ?? ""));
  const role = String(form.get("role") ?? "") as Role;
  const typed = String(form.get("password") ?? "");
  const password = typed || generatePassword();

  if (!name || name.length > 100) return { error: "Enter a name of up to 100 characters." };
  if (!isEmail(email)) return { error: "Enter a valid email address." };
  if (!ROLES.includes(role)) return { error: "Choose a role." };
  const problem = passwordProblem(password, email);
  if (problem) return { error: `Temporary password: ${problem}` };

  const db = await authDb();
  if (!db) return NO_DATABASE;
  return guarded(async () => {
    const user = await createUser(db, { email, name, role, passwordHash: await hashPassword(password), mustChangePassword: true, createdBy: admin.id });
    await audit(db, { action: "user_created", actorId: admin.id, targetId: user.id, ip: (await requestMeta()).ip, detail: { role } });
    refresh();
    return { message: `Created ${user.email} as ${role}.`, issued: { email: user.email, password } };
  });
}

export async function changeRoleAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireRole("admin");
  const userId = userIdFrom(form);
  const role = String(form.get("role") ?? "") as Role;
  if (!userId) return { error: "No account given." };
  const db = await authDb();
  if (!db) return NO_DATABASE;
  return guarded(async () => {
    const user = await changeRole(db, admin.id, userId, role, (await requestMeta()).ip);
    refresh();
    return { message: `${user.email} is now ${role === "admin" ? "an admin" : "a trader"}.` };
  });
}

export async function setDisabledAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireRole("admin");
  const userId = userIdFrom(form);
  const disabled = form.get("disabled") === "true";
  if (!userId) return { error: "No account given." };
  const db = await authDb();
  if (!db) return NO_DATABASE;
  return guarded(async () => {
    const user = await setDisabled(db, admin.id, userId, disabled, (await requestMeta()).ip);
    refresh();
    return { message: disabled ? `Disabled ${user.email} and signed it out everywhere.` : `Enabled ${user.email}.` };
  });
}

export async function resetPasswordAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireRole("admin");
  const userId = userIdFrom(form);
  if (!userId) return { error: "No account given." };
  const db = await authDb();
  if (!db) return NO_DATABASE;
  const password = generatePassword();
  return guarded(async () => {
    const user = await resetPassword(db, admin.id, userId, await hashPassword(password), (await requestMeta()).ip);
    refresh();
    return { message: `${user.email} must choose a new password at next sign-in.`, issued: { email: user.email, password } };
  });
}

/** Sign a user out of every browser. Run on oneself, it keeps this browser signed in. */
export async function revokeSessionsAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const admin = await requireRole("admin");
  const userId = userIdFrom(form);
  if (!userId) return { error: "No account given." };
  const db = await authDb();
  if (!db) return NO_DATABASE;
  const keep = userId === admin.id ? ((await getSession())?.sessionId ?? null) : null;
  const count = await revokeUserSessions(db, userId, keep);
  await audit(db, { action: "sessions_revoked", actorId: admin.id, targetId: userId, ip: (await requestMeta()).ip, detail: { sessions: count } });
  refresh();
  return { message: count === 1 ? "Signed out of 1 browser." : `Signed out of ${count} browsers.` };
}

/** /account: sign out of every other browser, keeping this one. */
export async function signOutOthersAction(): Promise<ActionResult> {
  const user = await requireUser();
  const db = await authDb();
  if (!db) return NO_DATABASE;
  const keep = (await getSession())?.sessionId ?? null;
  const count = await revokeUserSessions(db, user.id, keep);
  await audit(db, { action: "sessions_revoked", actorId: user.id, targetId: user.id, ip: (await requestMeta()).ip, detail: { sessions: count, own: true } });
  refresh();
  return { message: count === 0 ? "No other browsers were signed in." : count === 1 ? "Signed out of 1 other browser." : `Signed out of ${count} other browsers.` };
}
