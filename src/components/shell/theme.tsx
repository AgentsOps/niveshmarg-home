"use client";
/**
 * The theme picker: mode (light, dark, system) and skin. AppShell holds the theme and provides it
 * here; ThemePicker is the controls (also on /account), ThemeMenu the top bar's button that opens
 * them. A change shows at once and is kept in a cookie for the next page load.
 */
import { createContext, useContext, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { IconButton } from "@/components/ui/Button";
import Icon, { type IconName } from "@/components/ui/Icon";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { MODE_LABELS, SKINS, THEME_MODES, type Skin, type Theme, type ThemeMode } from "@/lib/theme";
import s from "./shell.module.css";

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

export const ThemeContext = createContext<ThemeState | null>(null);

export function useTheme(): ThemeState {
  const state = useContext(ThemeContext);
  if (!state) throw new Error("useTheme needs the app shell");
  return state;
}

const MODE_ICONS: Record<ThemeMode, IconName> = { light: "sun", dark: "moon", system: "monitor" };

export function ThemePicker() {
  const { theme, setTheme } = useTheme();
  const swatches = useRef<(HTMLButtonElement | null)[]>([]);
  const labelId = useId();

  const pickSkin = (skin: Skin) => setTheme({ ...theme, skin });
  // the swatches are a radio group: arrow keys move the choice
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + SKINS.length) % SKINS.length;
    pickSkin(SKINS[next].value);
    swatches.current[next]?.focus();
  };

  return (
    <div className={s.themePicker}>
      <div className={s.themeRow}>
        <span className={s.themeLabel}>Mode</span>
        <SegmentedControl
          label="Mode"
          size="sm"
          options={THEME_MODES.map((m) => ({ value: m, label: MODE_LABELS[m] }))}
          value={theme.mode}
          onChange={(mode) => setTheme({ ...theme, mode })}
        />
      </div>
      <div className={s.themeRow}>
        <span className={s.themeLabel} id={labelId}>
          Skin
        </span>
        <div className={s.swatches} role="radiogroup" aria-labelledby={labelId}>
          {SKINS.map((skin, i) => {
            const on = skin.value === theme.skin;
            return (
              <button
                key={skin.value}
                ref={(el) => {
                  swatches.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                className={s.swatch}
                onClick={() => pickSkin(skin.value)}
                onKeyDown={(e) => onKey(e, i)}
                title={skin.label}
              >
                <span className={s.swatchDot} style={{ background: `light-dark(${skin.light}, ${skin.dark})` }} aria-hidden="true">
                  {on ? <Icon name="check" size={14} /> : null}
                </span>
                <span className={s.swatchName}>{skin.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** The top bar's theme button and its panel (floats like Menu; closes on a click elsewhere or Escape). */
export function ThemeMenu() {
  const { theme } = useTheme();
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ top: number; right: number } | null>(null);

  useEffect(() => {
    if (!place) return;
    const close = () => setPlace(null);
    const outside = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) close();
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    panel.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
    };
  }, [place]);

  const toggle = () => {
    if (place) return setPlace(null);
    const r = button.current!.getBoundingClientRect();
    // line up with the button's right edge, but keep the whole panel on screen (316px wide, as in CSS)
    const width = Math.min(316, window.innerWidth - 16);
    setPlace({ top: r.bottom + 6, right: Math.max(8, Math.min(window.innerWidth - r.right, window.innerWidth - width - 8)) });
  };

  return (
    <>
      <IconButton
        ref={button}
        icon={MODE_ICONS[theme.mode]}
        label={`Theme: ${MODE_LABELS[theme.mode]}, ${SKINS.find((k) => k.value === theme.skin)?.label}`}
        aria-haspopup="dialog"
        aria-expanded={Boolean(place)}
        aria-controls={place ? id : undefined}
        onClick={toggle}
      />
      {place ? (
        <div ref={panel} id={id} role="dialog" aria-label="Theme" className={s.themePanel} style={place}>
          <p className={s.themeTitle}>Theme</p>
          <ThemePicker />
        </div>
      ) : null}
    </>
  );
}
