import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultChoices, normalizeStudyChoices } from "@/gochart/features/studyChoices";
import { StudyStore } from "@/gochart/features/studies";

afterEach(() => vi.unstubAllGlobals());

describe("chart study defaults", () => {
  it("fills in missing controls, clamps ranges, and retains known boolean choices", () => {
    const choices = normalizeStudyChoices({
      smc: false,
      smcParts: { ob: false, extra: true, fvg: "off" },
      levelWidth: 99,
      patternOpacity: 0,
      sessionDays: "invalid",
    });
    expect(choices.smc).toBe(false);
    expect(choices.smcParts).toEqual({ ...defaultChoices().smcParts, ob: false });
    expect(choices.levelWidth).toBe(5);
    expect(choices.patternOpacity).toBe(0.1);
    expect(choices.sessionDays).toBe(defaultChoices().sessionDays);
  });

  it("honours legacy choices until account defaults are saved and loads edits for the current revision", () => {
    const storage = new Map([["gcx.studies", JSON.stringify({ levels: false })]]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    expect(new StudyStore().choices.levels).toBe(false);

    const defaults = { choices: { ...defaultChoices(), sessions: true }, revision: "saved-defaults" };
    const store = new StudyStore(defaults);
    expect(store.choices.levels).toBe(true);
    expect(store.choices.sessions).toBe(true);
    store.choices = { ...store.choices, levels: false };
    store.save();
    expect(new StudyStore(defaults).choices.levels).toBe(false);
    expect(new StudyStore({ ...defaults, revision: "new-defaults" }).choices.levels).toBe(true);
    expect(new StudyStore().choices.levels).toBe(true);
  });
});
