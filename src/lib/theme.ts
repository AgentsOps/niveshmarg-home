/**
 * The signed-in app's theme: a mode (light, dark, or the device's setting) and a skin (the accent
 * colours). Kept in a cookie so the server renders the right one first time, with no flash; the
 * shell puts them on its root as data-nm-mode and data-nm-skin, which ui/tokens.css reads.
 */
export const THEME_COOKIE = "nm_theme";

export const THEME_MODES = ["light", "dark", "system"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const MODE_LABELS: Record<ThemeMode, string> = { light: "Light", dark: "Dark", system: "System" };

export interface SkinInfo {
  value: string;
  label: string;
  /** The accent in light and dark, for the picker's swatches (as in tokens.css). */
  light: string;
  dark: string;
}

export const SKINS = [
  { value: "indigo", label: "Indigo", light: "#4f46e5", dark: "#9a94ff" },
  { value: "teal", label: "Teal", light: "#0f766e", dark: "#2dd4bf" },
  { value: "ocean", label: "Ocean", light: "#0369a1", dark: "#4cc3f5" },
  { value: "sunset", label: "Sunset", light: "#c2410c", dark: "#fb923c" },
  { value: "graphite", label: "Graphite", light: "#3f3f46", dark: "#d4d4d8" },
] as const satisfies readonly SkinInfo[];
export type Skin = (typeof SKINS)[number]["value"];

export interface Theme {
  mode: ThemeMode;
  skin: Skin;
}

export const DEFAULT_THEME: Theme = { mode: "system", skin: "indigo" };

/** Reads the cookie ("dark.teal"); anything unknown falls back to the default. */
export function parseTheme(value: string | undefined | null): Theme {
  const [mode, skin] = (value ?? "").split(".");
  return {
    mode: (THEME_MODES as readonly string[]).includes(mode) ? (mode as ThemeMode) : DEFAULT_THEME.mode,
    skin: SKINS.some((s) => s.value === skin) ? (skin as Skin) : DEFAULT_THEME.skin,
  };
}

export function formatTheme(theme: Theme): string {
  return `${theme.mode}.${theme.skin}`;
}

/** The page background behind the app for each mode, for the browser's theme-color. */
export function themeBackground(skin: Skin): { light: string; dark: string } {
  return skin === "graphite" ? { light: "#f4f4f5", dark: "#0b0b0d" } : { light: "#f4f4f9", dark: "#0d0e1a" };
}
