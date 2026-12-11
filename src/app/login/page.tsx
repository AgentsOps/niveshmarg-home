/** /login: the only way in. There is no sign-up; an admin creates each account. */
import type { Metadata } from "next";
import { redirect, unstable_rethrow } from "next/navigation";
import AuthCard from "@/components/auth/AuthCard";
import LoginForm from "@/components/auth/LoginForm";
import styles from "@/components/auth/auth.module.css";
import { AFTER_LOGIN, safeNext } from "@/server/auth/cookie";
import { authDb, getUser } from "@/server/auth/dal";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

export default async function LoginPage(props: PageProps<"/login">) {
  const raw = (await props.searchParams).next;
  const next = safeNext(typeof raw === "string" ? raw : null);
  let disabledReason: string | undefined;
  try {
    if (!(await authDb())) disabledReason = "Sign-in isn't available: this server has no database configured (DATABASE_URL).";
    else if (await getUser()) redirect(next ?? AFTER_LOGIN);
  } catch (err) {
    unstable_rethrow(err);
    console.error("[auth] database unavailable:", (err as Error).message);
    disabledReason = "Sign-in is unavailable right now: the database can't be reached. Try again shortly.";
  }
  return (
    <AuthCard title="Sign in" lead="Welcome back. Sign in to open your dashboard and charts.">
      <LoginForm next={next} disabledReason={disabledReason} />
      <p className={styles.foot}>Accounts are created by an administrator.</p>
    </AuthCard>
  );
}
