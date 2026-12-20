// Banner mechanics: how logging works and which distribution describes the
// next featured copy. One implementation per MechanicId; banners pick theirs
// in the game definition.
import { fiftyFiftyGuaranteeDistribution, plainDistribution, type Distribution } from "./distribution";
import type { BannerDefinition, BannerState, MechanicId, PullEntry, PullResult } from "./types";

export interface Mechanic {
  // Whether the "Log" form asks for a 50/50 result.
  hasFiftyFifty: boolean;
  // Next featured copy, continuing from the tracked banner state.
  nextCopyDistribution(banner: BannerDefinition, state: BannerState): Distribution;
  // A later copy, starting from a freshly reset banner.
  freshCopyDistribution(banner: BannerDefinition): Distribution;
  // Short note on the state the first copy continues from, if any.
  stateNote(state: BannerState): string | null;
  // Applies a logged item to the banner state and returns the stored result.
  log(state: BannerState, chosenResult: PullResult | undefined): PullResult | undefined;
  // Extra parts of the stats line after "N items logged · avg X pulls".
  extraStats(history: PullEntry[], totalPulls: number): string[];
}

const plain: Mechanic = {
  hasFiftyFifty: false,
  nextCopyDistribution: (banner, state) => plainDistribution(banner.curve, state.pity),
  freshCopyDistribution: (banner) => plainDistribution(banner.curve, 0),
  stateNote: () => null,
  log: () => undefined,
  extraStats: () => [],
};

const fiftyFiftyGuarantee: Mechanic = {
  hasFiftyFifty: true,
  nextCopyDistribution: (banner, state) => fiftyFiftyGuaranteeDistribution(banner.curve, state.pity, state.guaranteed),
  freshCopyDistribution: (banner) => fiftyFiftyGuaranteeDistribution(banner.curve, 0, false),
  stateNote: (state) => (state.guaranteed ? "guaranteed" : "50/50 live"),
  log(state, chosenResult) {
    // While the guarantee is active the (hidden) result select is ignored.
    const result: PullResult = state.guaranteed ? "guaranteed" : (chosenResult ?? "win");
    state.guaranteed = result === "lost";
    return result;
  },
  extraStats(history, totalPulls) {
    // A "lost" cycle's pulls aren't wasted — they're the cost of the standard
    // 5-star that triggered the guarantee, so they still count toward getting
    // the next (guaranteed) limited item. Only "win" and "guaranteed" cycles
    // actually land the featured item, so divide *all* pulls by that count
    // rather than only summing the win/guaranteed pulls.
    const parts: string[] = [];
    const limitedCount = history.filter((b) => b.result === "win" || b.result === "guaranteed").length;
    if (limitedCount > 0) parts.push(`avg ${(totalPulls / limitedCount).toFixed(1)} pulls per limited`);

    const decisive = history.filter((b) => b.result === "win" || b.result === "lost");
    if (decisive.length > 0) {
      const wins = decisive.filter((b) => b.result === "win").length;
      parts.push(`50/50 win rate: ${Math.round((wins / decisive.length) * 100)}%`);
    }
    return parts;
  },
};

const MECHANICS: Record<MechanicId, Mechanic> = {
  plain,
  "fifty-fifty-guarantee": fiftyFiftyGuarantee,
};

export function mechanicOf(banner: BannerDefinition): Mechanic {
  return MECHANICS[banner.mechanic];
}
