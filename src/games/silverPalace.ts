// Silver Palace: numbers, names and curves.
//
// Source: the in-game rate details and "A Letter from Silver Studio"
// (silverpalace.elementagames.com, 2026-12-19). Officially published per
// banner: the base rate, the pull the soft-pity ramp starts at (66), the rate
// on the last pull before the guarantee, the guarantee itself and the overall
// rate including guarantees. Silver Studio does not publish the shape of the
// ramp in between, so each curve below uses rampCurve() with the exponent
// that reproduces the published overall rate (checked in the tests). Treat
// the pull estimates as approximations.
import { rampCurve } from "../core/curves";
import type { GameDefinition } from "../core/types";

export const PULL_COST = 160;
export const RAMP_START = 66;

// Limited-Time Repertoire: the limited character's own chance. 0.4% (the
// other 0.4% of the 0.8% 5-star base is a standard character, which doesn't
// reset the counter), rising from pull 66 to 30% on pull 99, guaranteed at
// 100. Official overall rate for the limited character: 1.4%.
export const limitedCharacterCurve = rampCurve({ base: 0.004, rampStart: RAMP_START, peakPull: 99, peak: 0.3, hardPity: 100, exponent: 1.84 });
export const LIMITED_CHARACTER_OVERALL_RATE = 0.014;

// Limited-Time Monologue: the limited Motive's own chance. 0.4%, rising from
// pull 66 to 14.4% on pull 79, guaranteed at 80. Official overall rate: 1.5%.
export const limitedMotiveCurve = rampCurve({ base: 0.004, rampStart: RAMP_START, peakPull: 79, peak: 0.144, hardPity: 80, exponent: 1.91 });
export const LIMITED_MOTIVE_OVERALL_RATE = 0.015;

// Standard Repertoire and Standard Monologue: any 5-star. 0.8%, rising from
// pull 66 to 35.8% on pull 79, guaranteed at 80. Official overall rate: 1.8%.
export const standardCurve = rampCurve({ base: 0.008, rampStart: RAMP_START, peakPull: 79, peak: 0.358, hardPity: 80, exponent: 1.22 });
export const STANDARD_OVERALL_RATE = 0.018;

export const silverPalace: GameDefinition = {
  id: "silver-palace",
  name: "Silver Palace",
  storageKey: "silverPalacePullTracker",
  exportPrefix: "silver-palace-pull-tracker",
  pullCost: PULL_COST,
  poolUnit: "Reactor Crystal",
  currencies: [
    { key: "reactorCrystal", label: "Reactor Crystal", role: "pool" },
    { key: "philosophersStone", label: "Philosopher's Stone", role: "pool" },
    { key: "judgementShot", label: "Judgement Shot", role: "ticket" },
    { key: "deductionShot", label: "Deduction Shot", role: "ticket" },
    { key: "simulationShot", label: "Simulation Shot", role: "ticket" },
  ],
  banners: [
    { id: "character", shortName: "Limited Character", itemNoun: "character", group: "limited", mechanic: "featured-counter", curve: limitedCharacterCurve, ticketKey: "judgementShot" },
    { id: "motive", shortName: "Limited Motive", itemNoun: "Motive", group: "limited", mechanic: "featured-counter", curve: limitedMotiveCurve, ticketKey: "deductionShot" },
    {
      id: "standardCharacter",
      shortName: "Standard Character",
      itemNoun: "character",
      group: "standard",
      mechanic: "plain",
      curve: standardCurve,
      ticketKey: "simulationShot",
      milestone: { pulls: 200, reward: "a 5★ character of your choice" },
    },
    { id: "standardMotive", shortName: "Standard Motive", itemNoun: "Motive", group: "standard", mechanic: "plain", curve: standardCurve, ticketKey: "simulationShot" },
  ],
  copies: {
    bannerId: "character",
    title: "Psyche",
    levelsName: "Psyche levels",
    ownedLabel: "Psyche you already own",
    max: 6,
    targetLabel: (level) => (level === 0 ? "Character" : `Psyche ${level}`),
    ownedOptionLabel: (level) => (level === -1 ? "Character not owned yet" : level === 0 ? "Owned, no Psyche" : `Psyche ${level}`),
    maxedMessage: "Psyche 6 is the highest level — nothing left to pull for.",
  },
  texts: {
    estimateTooltip: `Silver Studio publishes the start (pull ${RAMP_START}) and end of the soft-pity ramp and the overall rate; the shape in between is fitted to that overall rate, not official.`,
    estimateNote: `Both "90% chance" and "50% chance" figures use a soft-pity ramp fitted to Silver Studio's published rates (ramp from pull ${RAMP_START}, overall rate incl. guarantees) — the exact per-pull curve is not published, so treat them as estimates. Off-banner 5★s on the limited banners don't reset the counter and aren't counted toward the limited item.`,
    copiesEstimateNote: "Every figure uses the same fitted soft-pity ramp as the blocks above — an estimate, not a guarantee.",
  },
};
