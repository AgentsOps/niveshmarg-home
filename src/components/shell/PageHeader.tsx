/** The top of a page: an eyebrow line, the title, a lead, and actions on the right. */
import type { ReactNode } from "react";
import s from "./shell.module.css";

export default function PageHeader({ eyebrow, title, lead, actions }: { eyebrow?: ReactNode; title: ReactNode; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={s.pageHeader}>
      <div style={{ minWidth: 0 }}>
        {eyebrow ? <p className={s.eyebrow}>{eyebrow}</p> : null}
        <h1 className={s.pageTitle}>{title}</h1>
        {lead ? <p className={s.pageLead}>{lead}</p> : null}
      </div>
      {actions ? <div className={s.pageActions}>{actions}</div> : null}
    </div>
  );
}
