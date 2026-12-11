/** A labelled figure: "Today's gain", "Day low". Optional icon, change and footnote. */
import type { ReactNode } from "react";
import ChangePill from "./ChangePill";
import Icon, { type IconName } from "./Icon";
import s from "./ui.module.css";

export default function StatTile({
  label,
  value,
  change,
  icon,
  foot,
  tone,
}: {
  label: ReactNode;
  value: ReactNode;
  change?: number;
  icon?: IconName;
  foot?: ReactNode;
  /** Colours the value: green up, red down. */
  tone?: "up" | "down";
}) {
  return (
    <div className={s.stat}>
      <span className={s.statLabel}>
        {icon ? <Icon name={icon} size={16} /> : null}
        {label}
      </span>
      <span className={s.statValue} style={tone ? { color: `var(--nm-${tone})` } : undefined}>
        {value}
      </span>
      {change !== undefined || foot ? (
        <span className={s.statFoot}>
          {change !== undefined ? <ChangePill value={change} /> : null}
          {foot}
        </span>
      ) : null}
    </div>
  );
}
