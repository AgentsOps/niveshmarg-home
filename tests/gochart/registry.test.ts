/**
 * The pattern registry against docs/trading_pattern_catalogue.md: every entry but the candlestick
 * patterns has exactly one row, every /learn link points at a real page, and every engine named
 * as a detector exists.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CATEGORIES, patternPath, PATTERNS } from "@/content/learn/index";
import { GLOSSARY } from "@/gochart/features/glossary";
import { PATTERN_KEYS } from "@/lib/quant/chartPatterns";
import { MORE_PATTERN_KEYS } from "@/lib/quant/morePatterns";
import { allLearnLinks, CATALOGUE, learnForElliott, learnForIct, learnForPattern, learnForPatternFamily, learnForPriceAction, learnForSignal, learnForWyckoff } from "@/lib/quant/registry";
import { EW_PARTS, ICT_PARTS, MORE_PATTERN_PARTS, PA_PARTS, SMC_PARTS, WY_PARTS } from "@/gochart/features/studyParts";
import { ICT_KEYS } from "@/lib/quant/ict";
import { PA_KEYS } from "@/lib/quant/priceAction";
import { WY_KEYS } from "@/lib/quant/wyckoff";
import { EW_KEYS } from "@/lib/quant/elliott";

/** The catalogue's numbered entries by section, candlestick sections left out. */
function catalogue(): Map<string, string[]> {
  const text = readFileSync(join(__dirname, "../../docs/trading_pattern_catalogue.md"), "utf8");
  const sections = new Map<string, string[]>();
  let current: string | null = null;
  for (const line of text.split("\n")) {
    const heading = /^## (.+)$/.exec(line);
    if (heading) {
      const name = heading[1].trim();
      current = /^(Candlestick|Summary|Implementation)/.test(name) ? null : name;
      if (current) sections.set(current, []);
      continue;
    }
    const entry = /^\d+\.\s+(.+?)\s*$/.exec(line);
    if (current && entry) sections.get(current)!.push(entry[1]);
  }
  return sections;
}

describe("the pattern registry", () => {
  const sections = catalogue();

  it("has one row for each catalogue entry, in the catalogue's sections", () => {
    const want = [...sections].flatMap(([section, names]) => names.map((name) => `${section} | ${name}`));
    const got = CATALOGUE.map((e) => `${e.section} | ${e.name}`);
    expect(got.filter((k) => !want.includes(k))).toEqual([]); // no row the catalogue lacks
    expect(want.filter((k) => !got.includes(k))).toEqual([]); // no entry without a row
    expect(new Set(got).size).toBe(got.length);
    expect(want.length).toBe(201);
  });

  it("links only to /learn pages that exist", () => {
    const pages = new Set(PATTERNS.map(patternPath));
    expect(allLearnLinks().filter((p) => !pages.has(p))).toEqual([]);
    // The glossary's links and the drawers' category links (studyDrawers.ts)
    for (const c of CATEGORIES) pages.add(`/learn/${c.slug}`);
    const glossary = GLOSSARY.flatMap((g) => g.terms.map((t) => t.learn).filter((l): l is string => Boolean(l)));
    expect(glossary.length).toBeGreaterThan(5);
    expect([...glossary, "/learn/smart-money-concepts", "/learn/chart-patterns"].filter((p) => !pages.has(p))).toEqual([]);
  });

  it("names only detectors the engines have, and a phase for everything else", () => {
    const known = new Set([...PATTERN_KEYS.map((k) => `pattern:${k}`), ...MORE_PATTERN_KEYS.map((k) => `pattern:${k}`), ...SMC_PARTS.map((p) => `smc:${p.key}`), ...ICT_KEYS.map((k) => `ict:${k}`), ...PA_KEYS.map((k) => `pa:${k}`), ...WY_KEYS.map((k) => `wy:${k}`), ...EW_KEYS.map((k) => `ew:${k}`)]);
    for (const e of CATALOGUE) {
      if (e.detector) {
        expect(known.has(e.detector), `${e.name}: ${e.detector}`).toBe(true);
        expect(e.phase).toBeNull();
      } else {
        expect(e.phase, e.name).not.toBeNull();
      }
    }
    const names = new Set(CATALOGUE.map((e) => e.name));
    for (const e of CATALOGUE) if (e.aliasOf) expect(names.has(e.aliasOf), `${e.name} → ${e.aliasOf}`).toBe(true);
  });

  it("counts what the chart detects today", () => {
    const detected = CATALOGUE.filter((e) => e.detector).length;
    // Phases C1–C5: every entry has a detector
    expect(detected).toBe(CATALOGUE.length);
    expect(CATALOGUE.filter((e) => e.detector === null).map((e) => e.name)).toEqual([]);
  });

  it("gives every ICT detector a switch and a catalogue entry", () => {
    expect(ICT_PARTS.map((p) => p.key).sort()).toEqual([...ICT_KEYS].sort());
    for (const key of ICT_KEYS) expect(learnForIct(key), key).toMatch(/^\/learn\/smart-money-concepts\//);
    expect(learnForSignal({ source: "SMC", ict_key: "ote", setup: "OTE" })).toBe("/learn/smart-money-concepts/optimal-trade-entry");
  });

  it("gives every C2 pattern a drawer switch and a /learn page", () => {
    expect(MORE_PATTERN_PARTS.map((p) => p.key)).toEqual(MORE_PATTERN_KEYS);
    for (const key of MORE_PATTERN_KEYS) {
      expect(learnForPatternFamily(key), key).toMatch(/^\/learn\/(chart|harmonic)-patterns\//);
      expect(CATALOGUE.filter((e) => e.detector === `pattern:${key}`).length, key).toBeGreaterThan(0);
    }
    expect(learnForSignal({ source: "PATTERN", pattern_key: "gartley", action: "BUY" })).toBe("/learn/harmonic-patterns/gartley");
    expect(learnForSignal({ source: "PATTERN", pattern_key: "rounding", action: "BUY" })).toBe("/learn/chart-patterns/rounding-bottom");
  });

  it("gives every price action detector a switch, a catalogue entry and a /learn page", () => {
    expect(PA_PARTS.map((p) => p.key).sort()).toEqual([...PA_KEYS].sort());
    for (const key of PA_KEYS) expect(learnForPriceAction(key), key).toMatch(/^\/learn\//);
    expect(learnForSignal({ source: "PRICE_ACTION", pa_key: "darvas", setup: "DARVAS" })).toBe("/learn/price-action/darvas-box");
  });

  it("gives every Wyckoff detector a switch, a catalogue entry and a /learn page", () => {
    expect(WY_PARTS.map((p) => p.key).sort()).toEqual([...WY_KEYS].sort());
    for (const key of WY_KEYS) expect(learnForWyckoff(key), key).toMatch(/^\/learn\/wyckoff\//);
  });

  it("gives every Elliott count a switch, a catalogue entry and a /learn page", () => {
    expect(EW_PARTS.map((p) => p.key).sort()).toEqual([...EW_KEYS].sort());
    for (const key of EW_KEYS) expect(learnForElliott(key), key).toMatch(/^\/learn\/elliott-wave\//);
  });

  it("finds the page for what the engines draw", () => {
    expect(learnForPattern("head_shoulders", "bull")).toBe("/learn/chart-patterns/inverse-head-and-shoulders");
    expect(learnForPattern("triangle", "bull", "Ascending triangle breakout")).toBe("/learn/chart-patterns/ascending-triangle");
    expect(learnForPattern("nope", "bull")).toBeNull();
    expect(learnForSignal({ source: "SMC", setup: "FVG" })).toBe("/learn/smart-money-concepts/fair-value-gap");
    expect(learnForSignal({ source: "PATTERN", pattern_key: "double", action: "SELL" })).toBe("/learn/chart-patterns/double-top");
  });
});
