/**
 * The root layout's two inline scripts, kept here so the signed-in pages' CSP can allow exactly
 * these by hash (src/lib/security/headers.ts). Change one and its hash changes with it.
 */
import { GA_MEASUREMENT_ID } from "./analytics";

/** Hides scroll-reveal elements until the motion engine takes over, so they don't flash in and then fade. */
export const MOTION_PENDING = `if(!matchMedia("(prefers-reduced-motion: reduce)").matches){var d=document.documentElement;d.classList.add("motion-pending");setTimeout(function(){d.classList.remove("motion-pending")},4000)}`;

/** Google Analytics' set-up, run after gtag.js. */
export const GA_INLINE = `
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${GA_MEASUREMENT_ID}', { page_path: window.location.pathname, send_page_view: true });
          `;
