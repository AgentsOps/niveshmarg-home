/** Buttons and button-looking links, in one set of variants and sizes. */
import Link from "@/components/shell/NavigationLink";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode, Ref } from "react";
import Icon, { type IconName } from "./Icon";
import s from "./ui.module.css";

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger";

interface Look {
  variant?: ButtonVariant;
  size?: "sm" | "md";
  icon?: IconName;
  iconRight?: IconName;
}

/** The classes of a button look, for an element that can't be a Button (e.g. a Menu's trigger). */
export function buttonClass(look: Pick<Look, "variant" | "size">, extra?: string): string {
  return classes(look, extra);
}

function classes({ variant = "primary", size = "md" }: Look, extra?: string): string {
  return [s.btn, s[variant], size === "sm" ? s.sm : "", extra ?? ""].join(" ");
}

function Inner({ icon, iconRight, size, children }: Look & { children: ReactNode }) {
  const px = size === "sm" ? 16 : 18;
  return (
    <>
      {icon ? <Icon name={icon} size={px} /> : null}
      {children}
      {iconRight ? <Icon name={iconRight} size={px} /> : null}
    </>
  );
}

export default function Button({
  variant,
  size,
  icon,
  iconRight,
  busy,
  className,
  children,
  type = "button",
  ...rest
}: Look & { busy?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} type={type} className={classes({ variant, size }, className)} data-busy={busy || undefined} disabled={rest.disabled || busy}>
      <Inner icon={icon} iconRight={iconRight} size={size}>
        {children}
      </Inner>
    </button>
  );
}

export function ButtonLink({ variant, size, icon, iconRight, className, children, ...rest }: Look & ComponentProps<typeof Link>) {
  return (
    <Link className={classes({ variant, size }, className)} {...rest}>
      <Inner icon={icon} iconRight={iconRight} size={size}>
        {children}
      </Inner>
    </Link>
  );
}

/** A round icon-only button. `label` is required: it is the button's accessible name. */
export function IconButton({
  icon,
  label,
  size = "md",
  plain,
  count,
  className,
  type = "button",
  ...rest
}: { icon: IconName; label: string; size?: "sm" | "md"; plain?: boolean; count?: number; ref?: Ref<HTMLButtonElement> } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      aria-label={count ? `${label} (${count})` : label}
      title={label}
      className={[s.iconBtn, plain ? s.iconBtnPlain : "", size === "sm" ? s.iconBtnSm : "", className ?? ""].join(" ")}
      {...rest}
    >
      <Icon name={icon} size={size === "sm" ? 16 : 18} />
      {count ? <span className={s.dot}>{count > 99 ? "99+" : count}</span> : null}
    </button>
  );
}
