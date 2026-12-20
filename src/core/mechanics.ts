// Banner mechanics: how logging works and which distribution describes the
// next featured copy. One implementation per MechanicId; banners pick theirs
// in the game definition.
import { fiftyFiftyGuaranteeDistribution, plainDistribution, type Distribution } from "./distribution";
import type { BannerDefinition, BannerState, MechanicId, PullEntry, PullResult } from "./types";

export interface ResultOption {
  value: PullResult;
  label: string;
}

export interface Mechanic {
  // Choices of the "Log" form's result select; null = no select.
  resultOptions: ResultOption[] | null;
  // Whether the banner tracks a "next one is guaranteed" flag.
  hasGuarantee: boolean;
  // Hint next to the "Pulls" field: "(on top of <pullsHint> N)".
  pullsHint: string;
  // Label and CSS class of a logged result in the history table.
  resultLabel(result: PullResult | undefined): string;
  resultClass(result: PullResult | undefined): string;
  // Next featured copy, continuing from the tracked banner state.
  nextCopyDistribution(banner: BannerDefinition, state: BannerState): Distribution;
  // A later copy, starting from a freshly reset banner.
  freshCopyDistribution(banner: BannerDefinition): Distribution;
  // Short note on the state the first copy continues from, if any.
  stateNote(state: BannerState): string | null;
  // Appended to the 90% figure's label in the Currency tab.
  figureNote(state: BannerState): string;
  // Applies a logged item to the banner state (pity included, but not
  // pullsSinceLastLog) and returns the result to store.
  log(state: BannerState, additionalPulls: number, chosenResult: PullResult | undefined): PullResult | undefined;
  // Extra parts of the stats line after "N items logged · avg X pulls".
  extraStats(history: PullEntry[], totalPulls: number): string[];
}

function featuredCount(history: PullEntry[]): number {
  return history.filter((b) => b.result === "win" || b.result === "guaranteed").length;
}

const plain: Mechanic = {
  resultOptions: null,
  hasGuarantee: false,
  pullsHint: "the current pity of",
  resultLabel: () => "",
  resultClass: () => "",
  nextCopyDistribution: (banner, state) => plainDistribution(banner.curve, state.pity),
  freshCopyDistribution: (banner) => plainDistribution(banner.curve, 0),
  stateNote: () => null,
  figureNote: () => "",
  log(state) {
    state.pity = 0;
    return undefined;
  },
  extraStats: () => [],
};

const fiftyFiftyGuarantee: Mechanic = {
  resultOptions: [
    { value: "win", label: "Won" },
    { value: "lost", label: "Lost" },
  ],
  hasGuarantee: true,
  pullsHint: "the current pity of",
  resultLabel: (result) => (result === "win" ? "Won" : result === "lost" ? "Lost" : "Guaranteed"),
  resultClass: (result) => (result === "win" ? "result-win" : result === "lost" ? "result-lost" : "result-guaranteed"),
  nextCopyDistribution: (banner, state) => fiftyFiftyGuaranteeDistribution(banner.curve, state.pity, state.guaranteed),
  freshCopyDistribution: (banner) => fiftyFiftyGuaranteeDistribution(banner.curve, 0, false),
  stateNote: (state) => (state.guaranteed ? "guaranteed" : "50/50 live"),
  figureNote: (state) => (state.guaranteed ? "" : " (incl. 50/50)"),
  log(state, _additionalPulls, chosenResult) {
    // While the guarantee is active the (hidden) result select is ignored.
    const result: PullResult = state.guaranteed ? "guaranteed" : (chosenResult ?? "win");
    state.guaranteed = result === "lost";
    state.pity = 0;
    return result;
  },
  extraStats(history, totalPulls) {
    // A "lost" cycle's pulls aren't wasted — they're the cost of the standard
    // 5-star that triggered the guarantee, so they still count toward getting
    // the next (guaranteed) limited item. Only "win" and "guaranteed" cycles
    // actually land the featured item, so divide *all* pulls by that count
    // rather than only summing the win/guaranteed pulls.
    const parts: string[] = [];
    const limitedCount = featuredCount(history);
    if (limitedCount > 0) parts.push(`avg ${(totalPulls / limitedCount).toFixed(1)} pulls per limited`);

    const decisive = history.filter((b) => b.result === "win" || b.result === "lost");
    if (decisive.length > 0) {
      const wins = decisive.filter((b) => b.result === "win").length;
      parts.push(`50/50 win rate: ${Math.round((wins / decisive.length) * 100)}%`);
    }
    return parts;
  },
};

const featuredCounter: Mechanic = {
  resultOptions: [
    { value: "win", label: "Limited (featured)" },
    { value: "lost", label: "Standard (off-banner)" },
  ],
  hasGuarantee: false,
  pullsHint: "the pulls since your last logged 5★:",
  resultLabel: (result) => (result === "lost" ? "Off-banner" : "Limited"),
  resultClass: (result) => (result === "lost" ? "result-lost" : "result-win"),
  // The curve already is the featured item's own chance per pull, and an
  // off-banner 5-star doesn't touch the counter, so the next featured copy
  // is a plain distribution over that curve.
  nextCopyDistribution: (banner, state) => plainDistribution(banner.curve, state.pity),
  freshCopyDistribution: (banner) => plainDistribution(banner.curve, 0),
  stateNote: () => null,
  figureNote: () => "",
  log(state, additionalPulls, chosenResult) {
    const result: PullResult = chosenResult ?? "win";
    state.pity = result === "lost" ? state.pity + additionalPulls : 0;
    return result;
  },
  extraStats(history, totalPulls) {
    const parts: string[] = [];
    const limitedCount = featuredCount(history);
    if (limitedCount > 0) parts.push(`avg ${(totalPulls / limitedCount).toFixed(1)} pulls per limited`);
    const offBanner = history.length - limitedCount;
    if (offBanner > 0) parts.push(`${offBanner} off-banner`);
    return parts;
  },
};

const MECHANICS: Record<MechanicId, Mechanic> = {
  plain,
  "fifty-fifty-guarantee": fiftyFiftyGuarantee,
  "featured-counter": featuredCounter,
};

export function mechanicOf(banner: BannerDefinition): Mechanic {
  return MECHANICS[banner.mechanic];
}
