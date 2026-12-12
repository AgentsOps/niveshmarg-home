/**
 * Reset settings: the rail's reset button (no drawer). After a confirmation it forgets the page's
 * saved settings and reloads, so every drawer starts from its defaults: what each study drawer
 * draws, the calendar's filters and markers, the position size inputs, the alert sound and the
 * open drawer. The alerts themselves, their log and the recent symbols are kept, as are
 * GoCharting's own chart settings.
 */
import { confirmModal } from '../ui/modal';

/** The localStorage keys that hold settings (not the user's alerts or history). */
export const SETTINGS_KEYS = ['gcx.studies', 'gcx.calendar', 'gcx.sizing', 'gcx.alertPrefs', 'gcx.panel'];

/** Forget the saved settings. */
export function clearSettings(storage: Pick<Storage, 'removeItem'> = localStorage): void {
    for (const key of SETTINGS_KEYS) {
        try {
            storage.removeItem(key);
        } catch {
            /* private mode: nothing was saved */
        }
    }
}

/** Ask, then reset and reload. */
export async function confirmReset(): Promise<void> {
    const yes = await confirmModal('Reset settings',
        'Put every drawer back to its defaults and reload the page? Study drawers will use your saved chart defaults. This also resets the calendar filters, position size, the alert sound and the open drawer. Your alerts, recent symbols and GoCharting’s own chart settings stay.',
        'Reset');
    if (!yes) return;
    clearSettings();
    location.reload();
}
