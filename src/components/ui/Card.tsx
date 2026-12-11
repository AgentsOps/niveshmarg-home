/** A white panel: optional header (title, subtitle, actions) above its content. */
import type { ReactNode } from "react";
import s from "./ui.module.css";

export interface CardProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  /** Content goes edge to edge (tables, lists) instead of inside padding. */
  flush?: boolean;
  /** A rule under the header. */
  divided?: boolean;
  className?: string;
  /** Heading level of the title. */
  as?: "h2" | "h3";
  id?: string;
}

export function CardHeader({ title, subtitle, actions, divided, as: H = "h2" }: Pick<CardProps, "title" | "subtitle" | "actions" | "divided" | "as">) {
  return (
    <div className={`${s.cardHead} ${divided ? s.cardHeadRule : ""}`}>
      <div style={{ minWidth: 0 }}>
        {title ? <H className={s.cardTitle}>{title}</H> : null}
        {subtitle ? <p className={s.cardSubtitle}>{subtitle}</p> : null}
      </div>
      {actions ? <div className={s.cardActions}>{actions}</div> : null}
    </div>
  );
}

export default function Card({ title, subtitle, actions, children, flush, divided, className, as, id }: CardProps) {
  const head = title || subtitle || actions;
  return (
    <section className={`${s.card} ${flush ? s.cardClip : ""} ${className ?? ""}`} id={id}>
      {head ? <CardHeader title={title} subtitle={subtitle} actions={actions} divided={divided ?? flush} as={as} /> : null}
      {flush ? children : <div className={s.cardBody}>{children}</div>}
    </section>
  );
}
