import { describe, expect, it } from "vitest";
import { addPulls, logItem, statsText } from "../src/core/banner";
import { defaultState, loadState, normalizeState, parseImport, saveState } from "../src/core/state";
import { STATE_VERSION, type GameDefinition, type GameState } from "../src/core/types";
import { GAMES } from "../src/games";
import { wuwa } from "../src/games/wuwa";
// Shape of an export made by the original (pre-TypeScript) app.
import legacyExportText from "./fixtures/legacy-export.json?raw";

const character = wuwa.banners.find((b) => b.id === "character")!;
const weapon = wuwa.banners.find((b) => b.id === "weapon")!;

// Imports a file that must hold exactly the WuWa data.
function importWuwa(text: string): GameState {
  const imported = parseImport(text, GAMES);
  expect(imported.map((i) => i.game.id)).toEqual(["wuwa"]);
  return imported[0]!.state;
}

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

describe("legacy migration", () => {
  it("converts a legacy export into the versioned format without losing data", () => {
    const legacy = JSON.parse(legacyExportText);
    const state = importWuwa(legacyExportText);
    expect(state.version).toBe(STATE_VERSION);
    expect(state.game).toBe("wuwa");
    expect(state.currency).toEqual({ ...legacy.currency, lustrousTide: 0 });
    expect(state.copiesLevel).toBe(legacy.character.sequenceLevel);
    expect(state.banners.character).toEqual({
      pity: legacy.character.pity,
      pullsSinceLastLog: legacy.character.pity,
      guaranteed: legacy.character.guaranteed,
      history: legacy.character.history,
    });
    expect(state.banners.weapon).toEqual({
      pity: legacy.weapon.pity,
      pullsSinceLastLog: legacy.weapon.pity,
      guaranteed: false,
      history: legacy.weapon.history,
    });
    // Banners added after the legacy format start empty.
    expect(state.banners.standardCharacter).toEqual({ pity: 0, pullsSinceLastLog: 0, guaranteed: false, history: [] });
  });

  it("migrates legacy data already in localStorage on load", () => {
    const storage = memoryStorage();
    storage.setItem(wuwa.storageKey, legacyExportText);
    expect(loadState(wuwa, storage)).toEqual(importWuwa(legacyExportText));
  });

  it("fills in missing fields of partial legacy saves from the defaults", () => {
    const state = normalizeState(wuwa, { currency: { astrite: 5 }, character: { pity: 3 } });
    expect(state.currency).toEqual({ astrite: 5, lunite: 0, radiantTide: 0, forgingTide: 0, lustrousTide: 0 });
    expect(state.banners.character).toEqual({ pity: 3, pullsSinceLastLog: 3, guaranteed: false, history: [] });
    expect(state.banners.weapon).toEqual({ pity: 0, pullsSinceLastLog: 0, guaranteed: false, history: [] });
    expect(state.copiesLevel).toBe(-1);
  });
});

describe("import / persistence", () => {
  it("re-imports its own export unchanged", () => {
    const state = importWuwa(legacyExportText);
    expect(importWuwa(JSON.stringify(state))).toEqual(state);
  });

  it("rejects invalid JSON, unknown games and newer versions", () => {
    expect(() => parseImport("not json", GAMES)).toThrow("not valid JSON");
    expect(() => parseImport(JSON.stringify({ ...defaultState(wuwa), game: "other" }), GAMES)).toThrow("not an export of a known game");
    expect(() => parseImport(JSON.stringify({ ...defaultState(wuwa), version: STATE_VERSION + 1 }), GAMES)).toThrow("newer version");
  });

  it("v2 saves from before pullsSinceLastLog existed default it to pity", () => {
    const v2 = { version: 2, game: "wuwa", currency: {}, banners: { character: { pity: 12, guaranteed: true, history: [] } }, copiesLevel: -1 };
    expect(normalizeState(wuwa, v2).banners.character).toEqual({ pity: 12, pullsSinceLastLog: 12, guaranteed: true, history: [] });
  });

  it("only accepts unversioned files when some game has a legacy format", () => {
    const noLegacy: GameDefinition = { ...wuwa, id: "new", name: "New Game", migrateLegacy: undefined };
    expect(() => parseImport(legacyExportText, [noLegacy])).toThrow("not a pull tracker export");
  });

  it("round-trips through storage under the game's key", () => {
    const storage = memoryStorage();
    const state = importWuwa(legacyExportText);
    saveState(wuwa, state, storage);
    expect(storage.getItem("wuwaPullTracker")).not.toBeNull();
    expect(loadState(wuwa, storage)).toEqual(state);
  });

  it("falls back to defaults when storage is empty or corrupt", () => {
    const storage = memoryStorage();
    expect(loadState(wuwa, storage)).toEqual(defaultState(wuwa));
    storage.setItem(wuwa.storageKey, "{broken");
    expect(loadState(wuwa, storage)).toEqual(defaultState(wuwa));
  });
});

describe("WuWa character banner (50/50 with guarantee)", () => {
  it("stores pity + additional pulls and resets pity", () => {
    const state = defaultState(wuwa).banners.character!;
    addPulls(state, 40);
    logItem(character, state, "Hsin", 28, "win", "2026-12-20");
    expect(state.history[0]).toMatchObject({ name: "Hsin", pulls: 68, result: "win", date: "2026-12-20" });
    expect(state.history[0]!.id).toMatch(/^c-/);
    expect(state.pity).toBe(0);
    expect(state.guaranteed).toBe(false);
  });

  it("losing the 50/50 forces the next one to be guaranteed", () => {
    const state = defaultState(wuwa).banners.character!;
    logItem(character, state, "Lingyang", 45, "lost");
    expect(state.guaranteed).toBe(true);
    logItem(character, state, "Suisui", 7, "lost"); // select is hidden while guaranteed
    expect(state.history[0]!.result).toBe("guaranteed");
    expect(state.guaranteed).toBe(false);
  });

  it("counts lost cycles toward pulls per limited", () => {
    const { banners } = importWuwa(legacyExportText);
    expect(statsText(character, banners.character!.history)).toBe(
      "3 characters logged · avg 65.7 pulls · avg 98.5 pulls per limited · 50/50 win rate: 50%",
    );
  });
});

describe("WuWa weapon banner (plain)", () => {
  it("stores pity + additional pulls, resets pity and stores no result", () => {
    const state = defaultState(wuwa).banners.weapon!;
    addPulls(state, 60);
    logItem(weapon, state, "Absolute Pulsation", 11, "lost");
    expect(state.history[0]).toMatchObject({ name: "Absolute Pulsation", pulls: 71 });
    expect(state.history[0]).not.toHaveProperty("result");
    expect(state.history[0]!.id).toMatch(/^w-/);
    expect(state.pity).toBe(0);
    expect(state.guaranteed).toBe(false);
  });

  it("stats line", () => {
    const { banners } = importWuwa(legacyExportText);
    expect(statsText(weapon, banners.weapon!.history)).toBe("2 weapons logged · avg 62.5 pulls");
    expect(statsText(weapon, [])).toBe("No weapons logged yet.");
  });
});
