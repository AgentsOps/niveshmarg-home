/** Loading, empty and error placeholders, so every widget has the same four states. */
import type { CSSProperties, ReactNode } from "react";
import Icon, { type IconName } from "./Icon";
import s from "./ui.module.css";

export function Skeleton({ width = "100%", height = 14, radius, style }: { width?: number | string; height?: number | string; radius?: number; style?: CSSProperties }) {
  return <span className={s.skeleton} style={{ width, height, borderRadius: radius, ...style }} aria-hidden="true" />;
}

/** A few lines of skeleton, with a screen-reader "Loading" note. */
export function SkeletonLines({ lines = 3, label = "Loading" }: { lines?: number; label?: string }) {
  return (
    <div style={{ display: "grid", gap: 10 }} role="status">
      <span className={s.srOnly}>{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} width={`${90 - ((i * 17) % 40)}%`} />
      ))}
    </div>
  );
}

export function EmptyState({ icon = "empty", title, children, action }: { icon?: IconName; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={s.state}>
      <span className={s.stateIcon}>
        <Icon name={icon} size={22} />
      </span>
      <p className={s.stateTitle}>{title}</p>
      {children ? <p className={s.stateText}>{children}</p> : null}
      {action}
    </div>
  );
}

export function ErrorState({ title = "Couldn't load this", children, action }: { title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={s.state} role="alert">
      <span className={`${s.stateIcon} ${s.stateIconBad}`}>
        <Icon name="alert" size={22} />
      </span>
      <p className={s.stateTitle}>{title}</p>
      {children ? <p className={s.stateText}>{children}</p> : null}
      {action}
    </div>
  );
}

/** Visually hidden text for screen readers. */
export function SrOnly({ children }: { children: ReactNode }) {
  return <span className={s.srOnly}>{children}</span>;
}
