/**
 * The first admin. There is no sign-up, so on start, when the users table is empty and both
 * ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD are set, that admin is created and must
 * choose a new password at first sign-in. Once any account exists the settings are ignored.
 */
import { hashPassword, MIN_PASSWORD_LENGTH } from "./password";
import { audit, countUsers, createUser, isEmail, normalizeEmail, type Db } from "./store";

export type BootstrapResult = "created" | "users-exist" | "not-configured" | "invalid";

export async function bootstrapAdmin(db: Db, env: Record<string, string | undefined> = process.env): Promise<BootstrapResult> {
  const email = normalizeEmail(env.ADMIN_BOOTSTRAP_EMAIL || "");
  const password = env.ADMIN_BOOTSTRAP_PASSWORD || "";
  if ((await countUsers(db)) > 0) {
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
