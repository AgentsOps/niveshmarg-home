"use client";
/**
 * A ⋯ button with a menu that floats above everything (position: fixed), so a scrolling table
 * doesn't clip it. Closes on a choice, a click elsewhere, Escape, scrolling or resizing.
 */
import { useEffect, useId, useRef, useState } from "react";
import styles from "@/components/app/app.module.css";

export interface RowMenuItem {
  label: string;
  danger?: boolean;
  onSelect: () => void;
}

export default function RowMenu({ label, items }: { label: string; items: RowMenuItem[] }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);

  useEffect(() => {
    if (!at) return;
    const close = () => setAt(null);
    const outside = (e: PointerEvent) => {
      if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    list.current?.querySelector("button")?.focus();
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [at]);

  const toggle = () => {
    if (at) return setAt(null);
    const r = button.current!.getBoundingClientRect();
    setAt({ top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) });
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={styles.btnGhost}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(at)}
        aria-controls={at ? id : undefined}
        onClick={toggle}
      >
        ⋯
      </button>
      {at ? (
        <div ref={list} id={id} role="menu" className={styles.menuList} style={{ position: "fixed", top: at.top, right: at.right }}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`${styles.menuItem} ${item.danger ? styles.menuItemDanger : ""}`}
              onClick={() => {
                setAt(null);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}
