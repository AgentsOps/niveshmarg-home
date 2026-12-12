"use client";
/** The signed-in user at the foot of the sidebar; opens Account, Brokers, Change password and Sign out. */
import Avatar from "@/components/ui/Avatar";
import Icon from "@/components/ui/Icon";
import Menu from "@/components/ui/Menu";
import { logout } from "@/server/auth/actions";
import type { ShellUser } from "./types";
import s from "./shell.module.css";

export default function UserCard({ user }: { user: ShellUser }) {
  return (
    <Menu
      label={`Account menu for ${user.name}`}
      className={s.userCard}
      align="start"
      items={[
        { label: "Account", icon: "account", href: "/account" },
        { label: "Brokers", icon: "link", href: "/account/brokers" },
        { label: "Change password", icon: "eye", href: "/account/password?next=%2Faccount" },
        ...(user.role === "admin" ? [{ label: "Components", icon: "components" as const, href: "/admin/ui" }] : []),
        "separator",
        { label: "Sign out", icon: "logout", onSelect: () => void logout() },
      ]}
    >
      <Avatar name={user.name} size={36} />
      <span className={s.userText}>
        <strong>{user.name}</strong>
        <span>{user.email}</span>
      </span>
      <Icon name="more" size={18} className={s.userMore} />
    </Menu>
  );
}
