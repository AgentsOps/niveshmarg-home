/**
 * The first admin. There is no sign-up, so on start, when the users table is empty and both
 * ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD are set, that admin is created and must
 * choose a new password at first sign-in. Once any account exists the settings are ignored.
 *
 * Recovery, for a lost admin password: with ADMIN_RESET_EMAIL also set, that existing account is
 * made an active admin with ADMIN_BOOTSTRAP_PASSWORD as a temporary password (to be changed at
 * sign-in) and signed out everywhere. Holdings, watchlists and signals are untouched. It happens
 * on every start while the setting is there, so it is removed afterwards.
 */
import { hashPassword, MIN_PASSWORD_LENGTH } from "./password";
import { audit, countUsers, createUser, findUserByEmail, isEmail, normalizeEmail, revokeUserSessions, type Db } from "./store";

export type BootstrapResult = "created" | "reset" | "users-exist" | "not-configured" | "invalid";

export async function bootstrapAdmin(db: Db, env: Record<string, string | undefined> = process.env): Promise<BootstrapResult> {
  const email = normalizeEmail(env.ADMIN_BOOTSTRAP_EMAIL || "");
  const password = env.ADMIN_BOOTSTRAP_PASSWORD || "";
  if ((await countUsers(db)) > 0) {
    const resetEmail = normalizeEmail(env.ADMIN_RESET_EMAIL || "");
    if (resetEmail) return resetAdmin(db, resetEmail, password);
    if (password) console.warn("[auth] accounts exist, so ADMIN_BOOTSTRAP_PASSWORD is ignored: remove it from the environment");
    return "users-exist";
  }
  if (!email && !password) {
    console.warn("[auth] no accounts yet: set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD to create the first admin");
    return "not-configured";
  }
  if (!isEmail(email) || password.length < MIN_PASSWORD_LENGTH) {
    console.error(`[auth] first admin not created: ADMIN_BOOTSTRAP_EMAIL must be an email and ADMIN_BOOTSTRAP_PASSWORD at least ${MIN_PASSWORD_LENGTH} characters`);
    return "invalid";
  }
  // Two instances starting together: the unique email index lets only one insert win
  try {
    const user = await createUser(db, {
      email,
      name: env.ADMIN_BOOTSTRAP_NAME?.trim() || "Administrator",
      role: "admin",
      passwordHash: await hashPassword(password),
      mustChangePassword: true,
      createdBy: null,
    });
    await audit(db, { action: "user_created", targetId: user.id, detail: { role: "admin", via: "bootstrap" } });
  } catch (err) {
    if ((await countUsers(db)) > 0) return "users-exist";
    throw err;
  }
  console.log(`[auth] created the first admin, ${email}. Sign in, choose a new password, then remove ADMIN_BOOTSTRAP_PASSWORD from the environment`);
  return "created";
}

/** ADMIN_RESET_EMAIL: give that account back to its owner as an admin, with a temporary password. */
async function resetAdmin(db: Db, email: string, password: string): Promise<BootstrapResult> {
  if (password.length < MIN_PASSWORD_LENGTH) {
    console.error(`[auth] ADMIN_RESET_EMAIL is set: it needs ADMIN_BOOTSTRAP_PASSWORD, at least ${MIN_PASSWORD_LENGTH} characters`);
    return "invalid";
  }
  const user = await findUserByEmail(db, email);
  if (!user) {
    console.error(`[auth] ADMIN_RESET_EMAIL is set, but there is no account ${email}`);
    return "invalid";
  }
  await db.query(
    "UPDATE users SET role = 'admin', disabled_at = NULL, password_hash = $2, must_change_password = true, updated_at = now() WHERE id = $1",
    [user.id, await hashPassword(password)],
  );
  await revokeUserSessions(db, user.id);
  await audit(db, { action: "password_reset", targetId: user.id, detail: { via: "ADMIN_RESET_EMAIL", role: "admin" } });
  console.warn(`[auth] reset ${email}: an active admin with ADMIN_BOOTSTRAP_PASSWORD as a temporary password. Sign in, then remove ADMIN_RESET_EMAIL and ADMIN_BOOTSTRAP_PASSWORD from the environment`);
  return "reset";
}
