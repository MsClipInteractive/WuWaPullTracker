// Shared gacha probability math: the per-pull 5-star curve, the pull-count
// distributions built on it, and the helpers that turn a distribution into
// "pulls needed at X% confidence" or "chance with N pulls". Pure functions with
// no DOM access, so everything here is unit-tested directly.
import { HARD_PITY, PRIMARY_CONFIDENCE, SECONDARY_CONFIDENCE, SOFT_PITY_START } from "./constants";

// `dist[k]` = probability that exactly `k` pulls are needed. Index 0 is always
// 0 — a 5-star can never arrive in zero pulls.
export type Distribution = number[];

// Worst case for a single rate-up copy, and an exact bound rather than a
// safety cap: hard pity forces a 5-star at HARD_PITY, so the longest possible
// run is losing the 50/50 at hard pity and then hitting hard pity again.
export const MAX_PULLS_PER_COPY = HARD_PITY * 2;

export const APPROX_TITLE = `Estimated from a community large-sample analysis of player convenes (soft-pity ramp pity ${SOFT_PITY_START}–${HARD_PITY}) — Kuro Games has not published the exact curve.`;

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

// Distribution over the number of pulls needed for the next 5-star, starting
// from `startPity` pulls since the last one. No 50/50 involved, so this covers
// the weapon banner and an already-guaranteed character banner.
export function fiveStarPullDistribution(startPity: number): Distribution {
  const dist: Distribution = [0];
  let missChance = 1;
  for (let n = 1; n <= HARD_PITY; n++) {
    const hitChance = fiveStarProbabilityAtPull(startPity + n);
    dist.push(missChance * hitChance);
    missChance *= 1 - hitChance;
  }
  return dist;
}

// Same, but for one copy of the *rate-up* character, layering the 50/50 on top
// of the plain hit probability. Each 5-star hit is 50% the rate-up (success)
// or 50% a loss, which resets pity to 0 and makes every subsequent 5-star
// guaranteed to be the rate-up. Simulated pull-by-pull as two probability-mass
// tracks: the original "not yet guaranteed" track, and a set of "guaranteed"
// cohorts spawned whenever a 50/50 is lost. A newly spawned cohort only starts
// counting pulls from the NEXT iteration onward (it does not get to reuse the
// same pull that just caused the loss).
export function characterCopyDistribution(startPity: number, isGuaranteed: boolean): Distribution {
  if (isGuaranteed) return fiveStarPullDistribution(startPity);

  const dist: Distribution = [0];
  let notGuaranteedMass = 1;
  let notGuaranteedPity = startPity;
  let guaranteedCohorts: { mass: number; pity: number }[] = [];

  for (let n = 1; n <= MAX_PULLS_PER_COPY; n++) {
    let hitThisPull = 0;

    // Cohorts that already existed before this pull.
    const nextCohorts: { mass: number; pity: number }[] = [];
    for (const cohort of guaranteedCohorts) {
      const hitChance = fiveStarProbabilityAtPull(cohort.pity + 1);
      hitThisPull += cohort.mass * hitChance;
      const remaining = cohort.mass * (1 - hitChance);
      if (remaining > 0) nextCohorts.push({ mass: remaining, pity: cohort.pity + 1 });
    }
    guaranteedCohorts = nextCohorts;

    // The not-yet-guaranteed track, for this same pull.
    if (notGuaranteedMass > 0) {
      const hitChance = fiveStarProbabilityAtPull(notGuaranteedPity + 1);
      hitThisPull += notGuaranteedMass * hitChance * 0.5;
      const lost = notGuaranteedMass * hitChance * 0.5;
      if (lost > 0) guaranteedCohorts.push({ mass: lost, pity: 0 });
      notGuaranteedMass *= 1 - hitChance;
      notGuaranteedPity += 1;
    }

    dist.push(hitThisPull);
  }

  return dist;
}

// Pull counts of two copies pulled back to back add up, so the distribution
// for both is the convolution of the two single-copy distributions.
export function convolve(a: Distribution, b: Distribution): Distribution {
  const result: Distribution = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    const ai = a[i]!;
    if (ai === 0) continue;
    for (let j = 0; j < b.length; j++) {
      result[i + j]! += ai * b[j]!;
    }
  }
  return result;
}

// `cdf[k]` = probability of being done within `k` pulls.
export function cumulativeFrom(dist: Distribution): number[] {
  const cdf: number[] = [];
  let total = 0;
  for (const p of dist) {
    total += p;
    cdf.push(total);
  }
  return cdf;
}

// Smallest pull count whose cumulative probability reaches `confidence`.
export function pullsForConfidence(cdf: number[], confidence: number): number {
  for (let n = 0; n < cdf.length; n++) {
    if (cdf[n]! >= confidence) return n;
  }
  return cdf.length - 1;
}

export function chanceAt(cdf: number[], availablePulls: number): number {
  if (availablePulls <= 0) return 0;
  return cdf[Math.min(availablePulls, cdf.length - 1)]!;
}

// Smallest pull count for which the chance of the next 5-star reaches
// `confidence`. Used for the weapon banner (no 50/50) and for an
// already-guaranteed character banner.
export function pullsForPlainConfidence(startPity: number, confidence: number): number {
  return pullsForConfidence(cumulativeFrom(fiveStarPullDistribution(startPity)), confidence);
}

// Same, but for one copy of the rate-up character, which has to get through
// the 50/50 first.
export function pullsForCharacterConfidence(startPity: number, isGuaranteed: boolean, confidence: number): number {
  return pullsForConfidence(cumulativeFrom(characterCopyDistribution(startPity, isGuaranteed)), confidence);
}

// Returns HTML entities, as the result is inserted into innerHTML.
export function formatChance(chance: number): string {
  const percent = chance * 100;
  if (percent > 0 && percent < 1) return "&lt;1%";
  if (percent > 99 && percent < 100) return "&gt;99%";
  return `${Math.round(percent)}%`;
}

// The two confidence tiers the rest of the app quotes its figures at double as
// the colour thresholds here, so "41%" reads as "below the 50% figure" without
// having to compare the columns by hand.
export function chanceStatus(chance: number): { icon: string; className: string } {
  if (chance >= PRIMARY_CONFIDENCE) return { icon: "✅", className: "summary-ok" };
  if (chance >= SECONDARY_CONFIDENCE) return { icon: "⚠️", className: "summary-warn" };
  return { icon: "❌", className: "summary-bad" };
}
