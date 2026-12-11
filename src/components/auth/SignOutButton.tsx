import { logout } from "@/server/auth/actions";
import styles from "./auth.module.css";

export default function SignOutButton() {
  return (
    <form action={logout}>
      <button type="submit" className={styles.secondary}>
        Sign out
      </button>
    </form>
  );
}
