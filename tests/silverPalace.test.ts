import { describe, expect, it } from "vitest";
import { addPulls, logItem, statsText, totalPulls } from "../src/core/banner";
import { expectedPulls, plainDistribution, type PityCurve } from "../src/core/distribution";
import { BUNDLE_KIND, BUNDLE_VERSION, createBundle, defaultState, parseImport } from "../src/core/state";
import { GAMES } from "../src/games";
import {
  LIMITED_CHARACTER_OVERALL_RATE,
  LIMITED_MOTIVE_OVERALL_RATE,
  STANDARD_OVERALL_RATE,
  limitedCharacterCurve,
  limitedMotiveCurve,
  silverPalace,
  standardCurve,
} from "../src/games/silverPalace";
import { wuwa } from "../src/games/wuwa";
import { renderStandardSummary, renderSummary } from "../src/ui/currency";
import legacyExportText from "./fixtures/legacy-export.json?raw";

const banner = (id: string) => silverPalace.banners.find((b) => b.id === id)!;

// Overall rate incl. guarantees = 1 / average pulls per item.
const overallRate = (curve: PityCurve) => 1 / expectedPulls(plainDistribution(curve, 0));

describe("curves reproduce Silver Studio's published numbers", () => {
  it.each([
    ["limited character", limitedCharacterCurve, 0.004, 99, 0.3, 100, LIMITED_CHARACTER_OVERALL_RATE],
    ["limited Motive", limitedMotiveCurve, 0.004, 79, 0.144, 80, LIMITED_MOTIVE_OVERALL_RATE],
    ["standard", standardCurve, 0.008, 79, 0.358, 80, STANDARD_OVERALL_RATE],
  ] as const)("%s", (_, curve, base, peakPull, peak, hardPity, overall) => {
    expect(curve.probabilityAt(1)).toBe(base);
    expect(curve.probabilityAt(65)).toBe(base);
    expect(curve.probabilityAt(66)).toBeGreaterThan(base);
    expect(curve.probabilityAt(peakPull)).toBeCloseTo(peak, 12);
    expect(curve.probabilityAt(hardPity)).toBe(1);
    expect(curve.hardPity).toBe(hardPity);
    // Published overall rates are given to 0.01 percentage points.
    expect(Math.abs(overallRate(curve) - overall)).toBeLessThan(0.00005);
  });

  it("a straight-line ramp would overshoot the published limited character rate", () => {
    // Documents why the curves are fitted instead of linear.
    const linear: PityCurve = {
      hardPity: 100,
      probabilityAt: (n) => (n >= 100 ? 1 : n < 66 ? 0.004 : 0.004 + (0.3 - 0.004) * ((n - 65) / 34)),
    };
    expect(overallRate(linear)).toBeGreaterThan(0.0145);
  });
});

describe("limited banners: off-banner 5-stars don't reset the counter", () => {
  it("logs an off-banner 5-star without resetting pity, then the featured one resets it", () => {
    const character = banner("character");
    const state = defaultState(silverPalace).banners.character!;
    addPulls(state, 30);
    logItem(character, state, "Rex", 10, "lost");
    expect(state.history[0]).toMatchObject({ name: "Rex", pulls: 40, result: "lost" });
    expect(state.pity).toBe(40);
    expect(state.pullsSinceLastLog).toBe(0);

    addPulls(state, 25);
    logItem(character, state, "Cinderella", 20, "win");
    // The entry holds the pulls since the previous entry; pity kept counting.
    expect(state.history[0]).toMatchObject({ name: "Cinderella", pulls: 45, result: "win" });
    expect(state.pity).toBe(0);
    expect(totalPulls(state)).toBe(85);
    expect(statsText(character, state.history)).toBe("2 characters logged · avg 42.5 pulls · avg 85.0 pulls per limited · 1 off-banner");
  });

  it("the Currency tab shows the limited figures from the current counter", () => {
    const state = defaultState(silverPalace);
    state.banners.character!.pity = 99;
    state.currency.reactorCrystal = 160;
    const html = renderSummary(silverPalace, state);
    expect(html).toContain("90% chance (Pity 99/100):");
    expect(html).toContain("Limited Character + Limited Motive Banner (combined)");
    expect(html).not.toContain("50/50");
  });
});

describe("standard banners", () => {
  it("tracks progress toward the 200-pull selector", () => {
    const standardCharacter = banner("standardCharacter");
    const state = defaultState(silverPalace).banners.standardCharacter!;
    addPulls(state, 70);
    logItem(standardCharacter, state, "Gratia", 5);
    addPulls(state, 30);
    expect(totalPulls(state)).toBe(105);
    expect(standardCharacter.milestone).toEqual({ pulls: 200, reward: "a 5★ character of your choice" });
  });

  it("counts a shared ticket currency once per banner and says so", () => {
    const state = defaultState(silverPalace);
    state.currency.simulationShot = 10;
    const html = renderStandardSummary(silverPalace, state);
    expect(html).toContain("Standard Character Banner");
    expect(html).toContain("Standard Motive Banner");
    expect(html.match(/Available pulls: 10</g)).toHaveLength(2);
    expect(html).toContain("Simulation Shot is shared between the standard banners");
  });
});

describe("import across games and the all-games bundle", () => {
  const wuwaState = parseImport(legacyExportText, GAMES)[0]!.state;
  const spState = defaultState(silverPalace);
  spState.currency.reactorCrystal = 1234;
  spState.banners.character!.pity = 40;

  it("routes a single game's export to that game, whichever game is active", () => {
    expect(parseImport(JSON.stringify(spState), GAMES)).toEqual([{ game: silverPalace, state: spState }]);
    expect(parseImport(legacyExportText, GAMES).map((i) => i.game)).toEqual([wuwa]);
  });

  it("round-trips every game through a bundle", () => {
    const bundle = createBundle([
      { game: wuwa, state: wuwaState },
      { game: silverPalace, state: spState },
    ]);
    expect(Object.keys(bundle.games)).toEqual(["wuwa", "silver-palace"]);
    expect(parseImport(JSON.stringify(bundle), GAMES)).toEqual([
      { game: wuwa, state: wuwaState },
      { game: silverPalace, state: spState },
    ]);
  });

  it("imports only the games a bundle contains and migrates their data", () => {
    // A bundle may hold one game only, and older-format game data inside it is migrated.
    const partial = { kind: BUNDLE_KIND, bundleVersion: BUNDLE_VERSION, games: { "silver-palace": { version: 2, game: "silver-palace", banners: { character: { pity: 7 } } } } };
    const [only, ...rest] = parseImport(JSON.stringify(partial), GAMES);
    expect(rest).toHaveLength(0);
    expect(only!.game).toBe(silverPalace);
    expect(only!.state.banners.character).toEqual({ pity: 7, pullsSinceLastLog: 7, guaranteed: false, history: [] });
    expect(only!.state.banners.motive).toEqual({ pity: 0, pullsSinceLastLog: 0, guaranteed: false, history: [] });
  });

  it("rejects bundles without known games or from a newer version", () => {
    expect(() => parseImport(JSON.stringify({ kind: BUNDLE_KIND, bundleVersion: 1, games: { other: {} } }), GAMES)).toThrow("no data for a known game");
    expect(() => parseImport(JSON.stringify({ kind: BUNDLE_KIND, bundleVersion: BUNDLE_VERSION + 1, games: {} }), GAMES)).toThrow("newer version");
  });
});
