/** Small formatters for the account pages: dates in IST, and a browser's user agent in words. */

const DATE_TIME = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "11 Dec 2026, 20:26 IST", or "Never". */
export function formatDateTime(date: Date | null | undefined): string {
  if (!date) return "Never";
  return `${DATE_TIME.format(date)} IST`;
}

/** "3 min ago", "5 h ago", "2 days ago"; older than a week, the date. */
export function formatAgo(date: Date | null | undefined, now = new Date()): string {
  if (!date) return "Never";
  const s = Math.max(0, Math.round((now.getTime() - date.getTime()) / 1000));
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) {
    const d = Math.floor(s / 86400);
    return d === 1 ? "Yesterday" : `${d} days ago`;
  }
  return formatDateTime(date);
}

/** "Chrome on macOS", "Safari on iPhone", or "Unknown browser". */
export function describeUserAgent(ua: string | null | undefined): string {
  if (!ua) return "Unknown browser";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : /curl|Wget|python|node|undici|vitest/i.test(ua)
              ? "A script"
              : "Unknown browser";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "macOS"
            : /CrOS/.test(ua)
              ? "ChromeOS"
              : /Linux/.test(ua)
                ? "Linux"
                : "";
  return os ? `${browser} on ${os}` : browser;
}
