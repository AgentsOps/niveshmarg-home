/**
 * A modal dialog in GoCharting's style for the page's panels: centred over a dimmed page, half
 * the window wide and 60% of its height (full width on a narrow window), with a titled header
 * and a close button, a scrolling body and an optional footer. Escape, the close button and a
 * click on the backdrop close it; focus moves into it and back where it was.
 * It lives inside the panels' `.gcx-root`, so it follows GoCharting's light/dark theme.
 */
import { h, icon, type Child } from './dom';
import { ICONS } from './icons';

export interface ModalOptions {
    title: string;
    body: Child;
    footer?: Child;
    /** Accessible description of what the dialog shows. */
    label?: string;
    /** A fixed width in px, its height then fitting the content, instead of the default (half the window, 60% of its height). */
    width?: number;
    /** Called once when the dialog closes, however it closes. */
    onClose?: () => void;
}

export interface Modal {
    el: HTMLElement;
    close(): void;
}

let current: Modal | null = null;

/** Open a modal (closing any open one). */
export function openModal(opts: ModalOptions): Modal {
    current?.close();
    const returnTo = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    const closeBtn = h('button', { class: 'gcx-icon-btn', type: 'button', title: 'Close', 'aria-label': 'Close', onClick: () => modal.close() }, icon(ICONS.close, 16));
    const dialog = h('div', { class: 'gcx-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.label || opts.title, tabindex: '-1', style: opts.width ? { width: `${opts.width}px`, minWidth: '0', height: 'auto' } : undefined },
        h('header', { class: 'gcx-modal-head' }, h('h3', { class: 'gcx-modal-title' }, opts.title), closeBtn),
        h('div', { class: 'gcx-modal-body' }, opts.body),
        opts.footer ? h('footer', { class: 'gcx-modal-foot' }, opts.footer) : null);
    const backdrop = h('div', { class: 'gcx-modal-backdrop' }, dialog);
    backdrop.addEventListener('mousedown', (e) => {
        if (e.target === backdrop) modal.close();
    });
    // Escape closes the dialog only (not the docked panel behind it); keys stay out of GoCharting
    backdrop.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            modal.close();
        } else if (e.key === 'Tab') {
            const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'));
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        }
        e.stopPropagation();
    });

    const modal: Modal = {
        el: backdrop,
        close() {
            if (!backdrop.isConnected) return;
            backdrop.remove();
            if (current === modal) current = null;
            try {
                opts.onClose?.();
            } catch (err) {
                console.error('GoCharting modal onClose failed:', err);
            }
            try {
                returnTo?.focus?.();
            } catch {
                /* the opener is gone */
            }
        },
    };
    const host = document.querySelector('.gcx-root') || document.body;
    host.appendChild(backdrop);
    current = modal;
    closeBtn.focus();
    return modal;
}

/** Close the open modal, if any. */
export function closeModal(): void {
    current?.close();
}

/**
 * Ask a yes/no question in the panels' own modal (never the browser's confirm dialog): resolves true
 * on Confirm, false on Cancel, Escape, the close button or a click outside.
 */
export function confirmModal(title: string, body: string, confirmLabel = 'Confirm'): Promise<boolean> {
    return new Promise((resolve) => {
        let answer = false;
        const cancel = h('button', { class: 'gcx-btn', type: 'button', onClick: () => modal.close() }, 'Cancel');
        const ok = h('button', {
            class: 'gcx-btn is-primary', type: 'button',
            onClick: () => {
                answer = true;
                modal.close();
            },
        }, confirmLabel);
        const modal = openModal({
            title,
            label: title,
            width: 420,
            body: h('p', { class: 'gcx-confirm-text' }, body),
            footer: h('div', { class: 'gcx-confirm-actions' }, cancel, ok),
            onClose: () => resolve(answer),
        });
        ok.focus();
    });
}

