"use client";
/**
 * A modal dialog on the native <dialog> element: focus is trapped, Escape and the close button
 * call onClose, and the page behind is inert. Controlled by `open`.
 */
import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "./Button";
import s from "./parts.module.css";

export default function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  actions,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons along the bottom. */
  actions?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    // focus goes back where it was when the dialog closes, or is removed while open
    const before = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      before?.focus?.();
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`${s.dialog} ${wide ? s.dialogWide : ""}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={() => {
        if (open) onClose();
      }}
      onClick={(e) => {
        // a click on the backdrop (the dialog element itself, outside its body) closes it
        if (e.target === ref.current) onClose();
      }}
    >
      {open ? (
        <div className={s.dialogBody}>
          <div className={s.dialogHead}>
            <h2 id={titleId} className={s.dialogTitle}>
              {title}
            </h2>
            <IconButton icon="close" label="Close" size="sm" plain onClick={onClose} />
          </div>
          {description ? (
            <p id={descId} className={s.dialogText}>
              {description}
            </p>
          ) : null}
          {children}
          {actions ? <div className={s.dialogActions}>{actions}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}

/** For dialogs whose content is a form: the Dialog's text style. */
export const dialogTextClass = s.dialogText;
export const dialogActionsClass = s.dialogActions;
