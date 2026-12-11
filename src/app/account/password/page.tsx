/** /account/password: change the password; required after an admin sets a temporary one. */
import type { Metadata } from "next";
import AuthCard from "@/components/auth/AuthCard";
import ChangePasswordForm from "@/components/auth/ChangePasswordForm";
import SignOutButton from "@/components/auth/SignOutButton";
import styles from "@/components/auth/auth.module.css";
import { safeNext } from "@/server/auth/cookie";
import { requireUser } from "@/server/auth/dal";
import { MIN_PASSWORD_LENGTH } from "@/server/auth/password";

export const metadata: Metadata = {
  title: "Change password",
  robots: { index: false, follow: false },
};

export default async function ChangePasswordPage(props: PageProps<"/account/password">) {
  const user = await requireUser({ allowPasswordChange: true });
  const raw = (await props.searchParams).next;
  const next = safeNext(typeof raw === "string" ? raw : null);
  return (
    <AuthCard
      title={user.mustChangePassword ? "Choose a new password" : "Change password"}
      lead={
        user.mustChangePassword
          ? "Your account has a temporary password. Choose your own to continue."
          : "Other browsers signed in to your account will be signed out."
      }
    >
      <ChangePasswordForm email={user.email} next={next} minLength={MIN_PASSWORD_LENGTH} />
      <div className={styles.foot}>
        <SignOutButton />
      </div>
    </AuthCard>
  );
}
