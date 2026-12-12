/**
 * The theme: the cookie's format, and every mode and skin in ui/tokens.css checked for contrast
 * (WCAG AA: 4.5:1 for text, 3:1 for marks and bold labels on fills).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, formatTheme, parseTheme, SKINS, themeBackground } from "@/lib/theme";

const CSS = readFileSync("src/components/ui/tokens.css", "utf8");

/** Each `[data-nm-mode]` block's light-dark() hex pairs, by skin ("" for the base, Indigo). */
function blocks(): Map<string, Record<string, [string, string]>> {
  const out = new Map<string, Record<string, [string, string]>>();
  for (const m of CSS.matchAll(/\[data-nm-mode\](?:\[data-nm-skin="(\w+)"\])?\s*\{([^}]*)\}/g)) {
    const pairs: Record<string, [string, string]> = {};
    for (const d of m[2].matchAll(/--nm-([\w-]+):\s*light-dark\((#[0-9a-f]{6}),\s*(#[0-9a-f]{6})\);/g)) pairs[d[1]] = [d[2], d[3]];
    out.set(m[1] ?? "", pairs);
  }
  return out;
}

/** The light theme's :root values. */
function rootTokens(): Record<string, string> {
  const root = CSS.match(/:root\s*\{([^}]*)\}/)![1];
  return Object.fromEntries([...root.matchAll(/--nm-([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("theme cookie", () => {
  it("round-trips, and falls back to the default on anything unknown", () => {
    expect(parseTheme(formatTheme({ mode: "dark", skin: "teal" }))).toEqual({ mode: "dark", skin: "teal" });
    expect(parseTheme(undefined)).toEqual(DEFAULT_THEME);
    expect(parseTheme("blue.neon")).toEqual(DEFAULT_THEME);
    expect(parseTheme("light.<script>")).toEqual({ mode: "light", skin: DEFAULT_THEME.skin });
    expect(DEFAULT_THEME).toEqual({ mode: "system", skin: "indigo" });
  });

  it("knows each skin's page background", () => {
    const bySkin = blocks();
    for (const skin of SKINS) {
      const bg = (bySkin.get(skin.value) ?? bySkin.get(""))!.bg ?? bySkin.get("")!.bg;
      expect(themeBackground(skin.value)).toEqual({ light: bg[0], dark: bg[1] });
    }
  });
});

describe("tokens.css", () => {
  const bySkin = blocks();
  const base = bySkin.get("")!;

  it("gives every light colour token a dark value, and keeps the light ones the same as :root", () => {
    const root = rootTokens();
    expect(Object.keys(root).length).toBeGreaterThan(25);
    for (const name of Object.keys(root)) {
      expect(base[name], `--nm-${name} has no light-dark() pair`).toBeDefined();
      expect(base[name][0], `--nm-${name} light value differs from :root`).toBe(root[name]);
    }
  });

  it("has a block for every skin but the default, with the picker's swatch colours", () => {
    for (const skin of SKINS) {
      const block = skin.value === "indigo" ? base : bySkin.get(skin.value);
      expect(block, `no [data-nm-skin="${skin.value}"] block`).toBeDefined();
      expect(block!.brand).toEqual([skin.light, skin.dark]);
    }
    expect([...bySkin.keys()].sort()).toEqual(["", ...SKINS.map((s) => s.value).filter((v) => v !== "indigo")].sort());
  });

  for (const skin of SKINS) {
    for (const [mode, side] of [
      ["light", 0],
      ["dark", 1],
    ] as const) {
      it(`reads well in ${skin.label}, ${mode}`, () => {
        const t = (name: string) => ((bySkin.get(skin.value) ?? {})[name] ?? base[name])[side];
        const fails: string[] = [];
        const need = (fg: string, bg: string, min: number) => {
          const r = contrast(t(fg), t(bg));
          if (r < min) fails.push(`${fg} on ${bg}: ${r.toFixed(2)} < ${min}`);
        };
        for (const fg of ["text", "text-2", "text-3"]) for (const bg of ["bg", "surface", "surface-2", "hover"]) need(fg, bg, 4.5);
        for (const [fg, soft] of [
          ["up", "up-soft"],
          ["down", "down-soft"],
          ["warn", "warn-soft"],
          ["brand-strong", "brand-soft"],
        ]) {
          need(fg, soft, 4.5);
          need(fg, "surface", 4.5);
        }
        need("text-inverse", "navy", 4.5); // selected tabs, primary buttons, tooltips
        need("text-inverse", "navy-hover", 4.5);
        need("brand", "surface", 3); // focus, links' underline, swatches
        need("navy", "surface", 3); // a selected tab against the card
        for (const fill of ["up-line", "down-line", "down"]) need("on-solid", fill, 3); // bold labels on fills
        expect(fails).toEqual([]);
      });
    }
  }
});
