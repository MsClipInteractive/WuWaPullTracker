import { describe, expect, it } from "vitest";
import { addCharacter, addPulls as addCharacterPulls, statsText as characterStats } from "../src/character";
import { STORAGE_KEY, defaultState, loadState, normalizeState, parseImport, saveState } from "../src/state";
import { addPulls as addWeaponPulls, addWeapon } from "../src/weapon";

// Shape of an export made by the original (pre-TypeScript) app.
import legacyExportText from "./fixtures/legacy-export.json?raw";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}

describe("import / persistence", () => {
  it("imports a legacy export unchanged", () => {
    const state = parseImport(legacyExportText);
    expect(state).toEqual(JSON.parse(legacyExportText));
  });

  it("fills in missing fields of partial saves from the defaults", () => {
    const state = normalizeState({ currency: { astrite: 5 }, character: { pity: 3 } });
    expect(state.currency).toEqual({ astrite: 5, lunite: 0, radiantTide: 0, forgingTide: 0 });
    expect(state.character).toEqual({ pity: 3, guaranteed: false, sequenceLevel: -1, history: [] });
    expect(state.weapon).toEqual({ pity: 0, history: [] });
  });

  it("rejects invalid JSON on import", () => {
    expect(() => parseImport("not json")).toThrow();
  });

  it("round-trips through storage under the original key", () => {
    const storage = memoryStorage();
    const state = parseImport(legacyExportText);
    saveState(state, storage);
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(loadState(storage)).toEqual(state);
  });

  it("falls back to defaults when storage is empty or corrupt", () => {
    const storage = memoryStorage();
    expect(loadState(storage)).toEqual(defaultState());
    storage.setItem(STORAGE_KEY, "{broken");
    expect(loadState(storage)).toEqual(defaultState());
  });
});

describe("character banner", () => {
  it("stores pity + additional pulls and resets pity", () => {
    const state = defaultState();
    addCharacterPulls(state, 40);
    addCharacter(state, "Hsin", 28, "win", "2026-12-20");
    expect(state.character.history[0]).toMatchObject({ name: "Hsin", pulls: 68, result: "win", date: "2026-12-20" });
    expect(state.character.pity).toBe(0);
    expect(state.character.guaranteed).toBe(false);
  });

  it("losing the 50/50 forces the next one to be guaranteed", () => {
    const state = defaultState();
    addCharacter(state, "Lingyang", 45, "lost");
    expect(state.character.guaranteed).toBe(true);
    addCharacter(state, "Suisui", 7, "lost"); // select is hidden while guaranteed
    expect(state.character.history[0]!.result).toBe("guaranteed");
    expect(state.character.guaranteed).toBe(false);
  });

  it("counts lost cycles toward pulls per limited", () => {
    const { character } = parseImport(legacyExportText);
    expect(characterStats(character.history)).toBe(
      "3 characters logged · avg 65.7 pulls · avg 98.5 pulls per limited · 50/50 win rate: 50%",
    );
  });
});

describe("weapon banner", () => {
  it("stores pity + additional pulls and resets pity", () => {
    const state = defaultState();
    addWeaponPulls(state, 60);
    addWeapon(state, "Absolute Pulsation", 11);
    expect(state.weapon.history[0]).toMatchObject({ name: "Absolute Pulsation", pulls: 71 });
    expect(state.weapon.pity).toBe(0);
  });
});
