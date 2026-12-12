export const MISTAKES = [
  "Chased entry",
  "Entered without confirmation",
  "Oversized position",
  "Moved stop",
  "Exited early",
  "Broke trading plan",
] as const;

export const ANNOTATION_LIMITS = { notes: 5000, setup: 80, tags: 12, tag: 40, prices: 60 };

export const SCREENSHOT_LIMIT = 6;
export const SCREENSHOT_BYTES = 5 * 1024 * 1024;
export const SCREENSHOT_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ScreenshotType = (typeof SCREENSHOT_TYPES)[number];
