// Game-independent gacha probability math: pull-count distributions built on a
// per-pull probability curve, plus the helpers that turn a distribution into
// "pulls needed at X% confidence" or "chance with N pulls". Pure functions with
// no DOM access.

// `dist[k]` = probability that exactly `k` pulls are needed. Index 0 is always
// 0 — an item can never arrive in zero pulls.
export type Distribution = number[];

// Chance that a pull hands out the tracked item, as a function of `n`, the
// pull's number since the counter was last reset (n = pity + 1). Must reach 1
// at `hardPity`.
export interface PityCurve {
  hardPity: number;
  probabilityAt(n: number): number;
}

// Distribution over the number of pulls until the curve hits, starting from
// `startPity` pulls since the last reset. No 50/50 involved.
export function plainDistribution(curve: PityCurve, startPity: number): Distribution {
  const dist: Distribution = [0];
  let missChance = 1;
  for (let n = 1; n <= curve.hardPity; n++) {
    const hitChance = curve.probabilityAt(startPity + n);
    dist.push(missChance * hitChance);
    missChance *= 1 - hitChance;
  }
  return dist;
}

// Worst case for a single featured copy on a "lost 50/50 guarantees the next"
// banner, and an exact bound rather than a safety cap: lose the 50/50 at hard
// pity, then hit hard pity again.
export function maxPullsWithGuarantee(curve: PityCurve): number {
  return curve.hardPity * 2;
}

// Distribution for one featured copy on a banner where every hit is a 50/50:
// winning lands the featured item, losing resets pity to 0 and guarantees that
// the next hit is the featured item. Simulated pull-by-pull as two
// probability-mass tracks: the original "not yet guaranteed" track, and a set
// of "guaranteed" cohorts spawned whenever a 50/50 is lost. A newly spawned
// cohort only starts counting pulls from the NEXT iteration onward (it does
// not get to reuse the same pull that just caused the loss).
export function fiftyFiftyGuaranteeDistribution(curve: PityCurve, startPity: number, isGuaranteed: boolean): Distribution {
  if (isGuaranteed) return plainDistribution(curve, startPity);

  const dist: Distribution = [0];
  let notGuaranteedMass = 1;
  let notGuaranteedPity = startPity;
  let guaranteedCohorts: { mass: number; pity: number }[] = [];

  const maxPulls = maxPullsWithGuarantee(curve);
  for (let n = 1; n <= maxPulls; n++) {
    let hitThisPull = 0;

    // Cohorts that already existed before this pull.
    const nextCohorts: { mass: number; pity: number }[] = [];
    for (const cohort of guaranteedCohorts) {
      const hitChance = curve.probabilityAt(cohort.pity + 1);
      hitThisPull += cohort.mass * hitChance;
      const remaining = cohort.mass * (1 - hitChance);
      if (remaining > 0) nextCohorts.push({ mass: remaining, pity: cohort.pity + 1 });
    }
    guaranteedCohorts = nextCohorts;

    // The not-yet-guaranteed track, for this same pull.
    if (notGuaranteedMass > 0) {
      const hitChance = curve.probabilityAt(notGuaranteedPity + 1);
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

// Average number of pulls per item implied by a distribution; handy to check a
// curve against an officially published "overall rate (incl. guarantees)".
export function expectedPulls(dist: Distribution): number {
  return dist.reduce((sum, p, k) => sum + p * k, 0);
}
