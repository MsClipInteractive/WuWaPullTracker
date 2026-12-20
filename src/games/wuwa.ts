// Wuthering Waves: numbers, names, curve and legacy-save migration.
import type { PityCurve } from "../core/distribution";
import { STATE_VERSION, type GameDefinition, type GameState } from "../core/types";
import { asObject } from "../core/state";

//   SOFT_PITY_START - first pull (counting from the last 5-star) whose 5-star
//                     rate is raised above the 0.8% base.
//   HARD_PITY       - pull at which the community soft-pity curve reaches 100%.
//                     Kuro Games only guarantees a 5-star "within 80 convenes"
//                     in-game; the large-sample community data resolves to 100%
//                     one pull earlier, at 79, which is what this app uses.
export const SOFT_PITY_START = 66;
export const HARD_PITY = 79;
export const PULL_COST = 160;

// Per-pull 5-star probability for a pull that is the `n`-th pull since the
// last 5-star (n = pity + 1). Kuro Games has only ever confirmed two points:
// the 0.8% base rate through pull 65 and an in-game hard guarantee by pull
// 80. The soft-pity ramp below is a community estimate from a large-sample
// analysis of player convenes (wutheringtools.com): a stepped increase of
// +4%/pull across pulls 66–70, +8%/pull across 71–75, and +10%/pull across
// 76–78, reaching 100% at pull 79. Treat it as an approximation, not an
// official rate.
export function fiveStarProbabilityAtPull(n: number): number {
  if (n >= HARD_PITY) return 1;
  if (n < SOFT_PITY_START) return 0.008;
  let p = 0.008;
  for (let pull = SOFT_PITY_START; pull <= n; pull++) {
    if (pull <= 70) p += 0.04;
    else if (pull <= 75) p += 0.08;
    else p += 0.1;
  }
  return Math.min(p, 1);
}

// Every WuWa banner uses this curve. The community data behind it comes from
// the limited banners; the standard banners are assumed to work the same way.
export const fiveStarCurve: PityCurve = { hardPity: HARD_PITY, probabilityAt: fiveStarProbabilityAtPull };

// Converts a save/export from before the versioned format:
// { currency, character: { pity, guaranteed, sequenceLevel, history }, weapon: { pity, history } }
function migrateLegacy(raw: Record<string, unknown>): GameState {
  const character = asObject(raw.character);
  const weapon = asObject(raw.weapon);
  return {
    version: STATE_VERSION,
    game: "wuwa",
    currency: asObject(raw.currency) as Record<string, number>,
    banners: {
      character: { pity: character.pity, pullsSinceLastLog: character.pity, guaranteed: character.guaranteed, history: character.history },
      weapon: { pity: weapon.pity, pullsSinceLastLog: weapon.pity, guaranteed: false, history: weapon.history },
    } as unknown as GameState["banners"],
    copiesLevel: typeof character.sequenceLevel === "number" ? character.sequenceLevel : -1,
  };
}

export const wuwa: GameDefinition = {
  id: "wuwa",
  name: "Wuthering Waves",
  // Kept from the original single-game app so existing browser data loads.
  storageKey: "wuwaPullTracker",
  exportPrefix: "wuwa-pull-tracker",
  pullCost: PULL_COST,
  poolUnit: "Astrite",
  currencies: [
    { key: "astrite", label: "Astrite", role: "pool" },
    { key: "lunite", label: "Lunite", role: "pool" },
    { key: "radiantTide", label: "Radiant Tide", role: "ticket" },
    { key: "forgingTide", label: "Forging Tide", role: "ticket" },
    { key: "lustrousTide", label: "Lustrous Tide", role: "ticket" },
  ],
  banners: [
    { id: "character", shortName: "Character", itemNoun: "character", group: "limited", mechanic: "fifty-fifty-guarantee", curve: fiveStarCurve, ticketKey: "radiantTide" },
    { id: "weapon", shortName: "Weapon", itemNoun: "weapon", group: "limited", mechanic: "plain", curve: fiveStarCurve, ticketKey: "forgingTide" },
    { id: "standardCharacter", shortName: "Standard Character", itemNoun: "character", group: "standard", mechanic: "plain", curve: fiveStarCurve, ticketKey: "lustrousTide" },
    { id: "standardWeapon", shortName: "Standard Weapon", itemNoun: "weapon", group: "standard", mechanic: "plain", curve: fiveStarCurve, ticketKey: "lustrousTide" },
  ],
  copies: {
    bannerId: "character",
    title: "Resonance Chain (Sequence Nodes)",
    levelsName: "Sequences",
    ownedLabel: "Sequence you already own",
    max: 6,
    targetLabel: (level) => (level === 0 ? "S0 (character)" : `S${level}`),
    ownedOptionLabel: (level) => (level === -1 ? "Character not owned yet" : level === 0 ? "S0 — owned, no Sequence Nodes" : `S${level}`),
    maxedMessage: "S6 is the highest Sequence — nothing left to pull for.",
  },
  texts: {
    estimateTooltip: `Estimated from a community large-sample analysis of player convenes (soft-pity ramp pity ${SOFT_PITY_START}–${HARD_PITY}) — Kuro Games has not published the exact curve.`,
    estimateNote: `Both "90% chance" and "50% chance" figures use a community-estimated approximation of the soft-pity ramp (pity ${SOFT_PITY_START}–${HARD_PITY}) since Kuro Games has not published the exact curve — treat them as estimates, not guarantees.`,
    copiesEstimateNote: `Every figure uses the same community-estimated soft-pity curve (pity ${SOFT_PITY_START}–${HARD_PITY}) as the blocks above — an estimate, not a guarantee.`,
  },
  migrateLegacy,
};
