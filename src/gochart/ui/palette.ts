/**
 * The colours the GoCharting panels draw on the chart with (levels, alerts, markers). One place,
 * the same values as the chart workspace's tokens (static/css/tokens.css: --tv-blue, --tv-red,
 * --tv-green, --tv-amber, --tv-muted), so a stop or a target looks the same on both charts. The
 * SDK takes colour strings, so they are values here rather than CSS variables.
 */
export const LEVEL = {
    entry: '#2962FF', // --tv-blue
    stop: '#F23645', // --tv-red: loss side
    target: '#089981', // --tv-green: profit side
    alert: '#F59E0B', // --tv-amber
    done: '#8C91A0', // --tv-muted: a hit alert
} as const;
