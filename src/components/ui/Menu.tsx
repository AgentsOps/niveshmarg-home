"use client";
/**
 * A button that opens a list of actions. The list floats above everything (position: fixed), so a
 * scrolling table or the sidebar doesn't clip it, and opens upwards when there's no room below.
 * Closes on a choice, a click elsewhere, Escape, scrolling or resizing. Arrow keys move between
 * items.
 */
import Link from "@/components/shell/NavigationLink";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Icon, { type IconName } from "./Icon";
import s from "./parts.module.css";

export type MenuItem =
  | { label: string; icon?: IconName; danger?: boolean; onSelect: () => void }
  | { label: string; icon?: IconName; href: string }
  | "separator";

interface Place {
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
}

export default function Menu({
  items,
  label,
  children,
  className,
  align = "end",
}: {
  items: MenuItem[];
  /** Accessible name of the button, e.g. "Actions for tara@desk.io". */
  label: string;
  /** What the button shows (an icon, an avatar card…). */
  children: ReactNode;
  className?: string;
  /** Line the menu up with the button's start (left) or end (right) edge. */
  align?: "start" | "end";
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place | null>(null);

  useEffect(() => {
    if (!place) return;
    const close = () => setPlace(null);
    const outside = (e: PointerEvent) => {
      if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    list.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [place]);

  const toggle = () => {
    if (place) return setPlace(null);
    const r = button.current!.getBoundingClientRect();
    const rows = items.filter((i) => i !== "separator").length;
    const roomBelow = window.innerHeight - r.bottom;
    const up = roomBelow < rows * 40 + 24 && r.top > roomBelow;
    const next: Place = up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 };
    if (align === "end") next.right = Math.max(8, window.innerWidth - r.right);
    else next.left = Math.max(8, r.left);
    setPlace(next);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = [...(list.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      setPlace(null);
      button.current?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      all[(at + step + all.length) % all.length]?.focus();
    } else if (e.key === "Tab") {
      setPlace(null);
    }
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(place)}
        aria-controls={place ? id : undefined}
        onClick={toggle}
      >
        {children}
      </button>
      {place ? (
        <div ref={list} id={id} role="menu" aria-label={label} className={s.menuList} style={place} onKeyDown={onKey}>
          {items.map((item, i) =>
            item === "separator" ? (
              <div key={`sep${i}`} className={s.menuSep} role="separator" />
            ) : "href" in item ? (
              <Link key={item.label} href={item.href} role="menuitem" className={s.menuItem} onClick={() => setPlace(null)}>
                {item.icon ? <Icon name={item.icon} size={17} /> : null}
                {item.label}
              </Link>
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                className={`${s.menuItem} ${item.danger ? s.menuItemDanger : ""}`}
                onClick={() => {
                  setPlace(null);
                  item.onSelect();
                }}
              >
                {item.icon ? <Icon name={item.icon} size={17} /> : null}
                {item.label}
              </button>
            ),
          )}
        </div>
      ) : null}
    </>
  );
}
