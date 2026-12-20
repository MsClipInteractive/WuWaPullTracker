import { describe, expect, it } from "vitest";
import { chanceStatus, formatChance } from "../src/core/confidence";
import {
  chanceAt,
  convolve,
  cumulativeFrom,
  expectedPulls,
  fiftyFiftyGuaranteeDistribution,
  maxPullsWithGuarantee,
  plainDistribution,
  pullsForConfidence,
  type PityCurve,
} from "../src/core/distribution";
import { HARD_PITY, fiveStarCurve, fiveStarProbabilityAtPull } from "../src/games/wuwa";
import golden from "./fixtures/legacy-golden.json";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// Golden values were captured from the original pre-TypeScript js/sequence.js,
// so these tests pin the generic core plus the WuWa curve to the exact
// behaviour of the original app.
describe("WuWa curve matches the legacy implementation", () => {
  it("per-pull 5-star probability", () => {
    golden.probability.forEach((expected, n) => {
      expect(fiveStarProbabilityAtPull(n)).toBeCloseTo(expected, 12);
    });
  });

  it("plain (weapon / guaranteed) confidence figures for every pity", () => {
    for (const { pity, p90, p50 } of golden.plain) {
      const cdf = cumulativeFrom(plainDistribution(fiveStarCurve, pity));
      expect([pullsForConfidence(cdf, 0.9), pullsForConfidence(cdf, 0.5)], `pity ${pity}`).toEqual([p90, p50]);
    }
  });

  it.each(["open", "guaranteed"] as const)("50/50 confidence figures, %s", (track) => {
    for (const { pity, p90, p50, total } of golden.character[track]) {
      const cdf = cumulativeFrom(fiftyFiftyGuaranteeDistribution(fiveStarCurve, pity, track === "guaranteed"));
      expect([pullsForConfidence(cdf, 0.9), pullsForConfidence(cdf, 0.5)], `pity ${pity}`).toEqual([p90, p50]);
      expect(cdf[cdf.length - 1]).toBeCloseTo(total, 12);
    }
  });
});

describe("distribution invariants", () => {
  // A flat 10% curve with hard pity at 20, to check the core independently of WuWa.
  const flat: PityCurve = { hardPity: 20, probabilityAt: (n) => (n >= 20 ? 1 : 0.1) };

  it.each([
    ["WuWa", fiveStarCurve],
    ["flat", flat],
  ] as const)("plain distribution sums to 1 and stops at hard pity (%s)", (_, curve) => {
    for (let pity = 0; pity < curve.hardPity; pity++) {
      const dist = plainDistribution(curve, pity);
      expect(dist[0]).toBe(0);
      expect(sum(dist)).toBeCloseTo(1, 12);
      expect(dist.length - 1).toBe(curve.hardPity);
    }
  });

  it("50/50 copy is exact within 2x hard pity", () => {
    const dist = fiftyFiftyGuaranteeDistribution(fiveStarCurve, 0, false);
    expect(dist.length - 1).toBe(maxPullsWithGuarantee(fiveStarCurve));
    expect(maxPullsWithGuarantee(fiveStarCurve)).toBe(HARD_PITY * 2);
    expect(sum(dist)).toBeCloseTo(1, 12);
  });

  it("convolving two copies keeps total probability and adds lengths", () => {
    const one = fiftyFiftyGuaranteeDistribution(fiveStarCurve, 0, false);
    const two = convolve(one, one);
    expect(two.length).toBe(one.length * 2 - 1);
    expect(sum(two)).toBeCloseTo(1, 12);
    expect(expectedPulls(two)).toBeCloseTo(2 * expectedPulls(one), 9);
  });

  it("expectedPulls of a flat geometric curve", () => {
    // Without a cap a 10% rate averages 10 pulls; the cap at 20 shortens it.
    const capped = expectedPulls(plainDistribution(flat, 0));
    expect(capped).toBeCloseTo((1 - 0.9 ** 20) / 0.1, 9);
  });
});

describe("helpers", () => {
  it("chanceAt clamps to the distribution and treats no pulls as 0%", () => {
    const cdf = cumulativeFrom(plainDistribution(fiveStarCurve, 0));
    expect(chanceAt(cdf, 0)).toBe(0);
    expect(chanceAt(cdf, 10_000)).toBeCloseTo(1, 12);
  });

  it("formatChance rounds and marks the extremes", () => {
    expect(formatChance(0)).toBe("0%");
    expect(formatChance(0.004)).toBe("&lt;1%");
    expect(formatChance(0.414)).toBe("41%");
    expect(formatChance(0.995)).toBe("&gt;99%");
    expect(formatChance(1)).toBe("100%");
  });

  it("chanceStatus uses the two confidence tiers as thresholds", () => {
    expect(chanceStatus(0.9).className).toBe("summary-ok");
    expect(chanceStatus(0.5).className).toBe("summary-warn");
    expect(chanceStatus(0.49).className).toBe("summary-bad");
  });
});
