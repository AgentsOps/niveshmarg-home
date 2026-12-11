"use server";
/**
 * Server Actions for signing in, signing out and changing one's password. Each one checks what it
 * needs itself (Next checks the Origin header on actions, which covers cross-site posts).
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authDb, getSession, requestMeta, requireUser } from "./dal";
import { AFTER_LOGIN, safeNext, sessionCookieName, sessionCookieOptions } from "./cookie";
import { dummyHash, hashPassword, MAX_PASSWORD_LENGTH, passwordProblem, verifyPassword } from "./password";
import {
  audit,
  createSession,
  deleteSession,
  findUserByEmail,
  findUserById,
  isEmail,
  loginAllowed,
  markLoggedIn,
  normalizeEmail,
  purgeSessions,
  revokeUserSessions,
  setPassword,
} from "./store";

export interface FormState {
  error?: string;
  /** Echoed back so a failed sign-in keeps the email typed. */
  email?: string;
}

const NO_DATABASE = "Sign-in isn't available: this server has no database configured.";

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const email = normalizeEmail(String(form.get("email") ?? ""));
  const password = String(form.get("password") ?? "");
  const next = safeNext(String(form.get("next") ?? ""));
  if (!email || !password) return { error: "Enter your email and password.", email };

  const db = await authDb();
  if (!db) return { error: NO_DATABASE, email };
  const meta = await requestMeta();
  const user = isEmail(email) && password.length <= MAX_PASSWORD_LENGTH ? await findUserByEmail(db, email) : null;
  if (!(await loginAllowed(db, email, meta.ip, user?.lastLoginAt ?? null))) {
    return { error: "Too many failed attempts. Wait 15 minutes, then try again.", email };
  }
  // An unknown email still costs one scrypt, so the timing doesn't say which accounts exist
  const ok = await verifyPassword(password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !ok) {
    await audit(db, { action: "login_failed", targetId: user?.id ?? null, ip: meta.ip, detail: { email, reason: user ? "password" : "unknown" } });
    return { error: "Email or password is incorrect.", email };
  }
  if (user.disabled) {
    await audit(db, { action: "login_failed", targetId: user.id, ip: meta.ip, detail: { email, reason: "disabled" } });
    return { error: "This account is disabled. Ask an administrator to enable it.", email };
  }

  await purgeSessions(db);
  const { token, expiresAt } = await createSession(db, user.id, meta);
  await markLoggedIn(db, user.id);
  await audit(db, { action: "login", actorId: user.id, targetId: user.id, ip: meta.ip });
  (await cookies()).set(sessionCookieName(), token, sessionCookieOptions(expiresAt));

  if (user.mustChangePassword) redirect(next ? `/account/password?next=${encodeURIComponent(next)}` : "/account/password");
  redirect(next ?? AFTER_LOGIN);
}

export async function logout(): Promise<void> {
  const session = await getSession();
  const jar = await cookies();
  const name = sessionCookieName();
  const token = jar.get(name)?.value;
  const db = await authDb();
  if (db && token) {
    await deleteSession(db, token);
    if (session) await audit(db, { action: "logout", actorId: session.user.id, targetId: session.user.id, ip: (await requestMeta()).ip });
  }
  // Same attributes as when set: a __Host- cookie is only replaced by a Secure, Path=/ one
  jar.set(name, "", { ...sessionCookieOptions(new Date(0)), maxAge: 0 });
  redirect("/login");
}

export async function changePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser({ allowPasswordChange: true });
  const session = await getSession();
  const current = String(form.get("current") ?? "");
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const next = safeNext(String(form.get("next") ?? ""));

  if (!current || !password) return { error: "Fill in every field." };
  if (password !== confirm) return { error: "The new passwords don't match." };
  const problem = passwordProblem(password, user.email, current);
  if (problem) return { error: problem };

  const db = await authDb();
  if (!db) return { error: NO_DATABASE };
  const full = await findUserById(db, user.id);
  if (!full || !(await verifyPassword(current, full.passwordHash))) return { error: "The current password is incorrect." };

  await setPassword(db, user.id, await hashPassword(password), false);
  // Other browsers signed in as this user are signed out; this one stays
  await revokeUserSessions(db, user.id, session?.sessionId ?? null);
  await audit(db, { action: "password_changed", actorId: user.id, targetId: user.id, ip: (await requestMeta()).ip });
  redirect(next ?? AFTER_LOGIN);
}
