import { describe, expect, it } from "vitest";
import { HARD_PITY } from "../src/constants";
import {
  MAX_PULLS_PER_COPY,
  chanceAt,
  chanceStatus,
  characterCopyDistribution,
  convolve,
  cumulativeFrom,
  fiveStarProbabilityAtPull,
  fiveStarPullDistribution,
  formatChance,
  pullsForConfidence,
} from "../src/gacha";
import golden from "./fixtures/legacy-golden.json";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// Golden values were captured from the pre-TypeScript js/sequence.js, so these
// tests pin the port to the exact behaviour of the original app.
describe("matches the legacy implementation", () => {
  it("per-pull 5-star probability", () => {
    golden.probability.forEach((expected, n) => {
      expect(fiveStarProbabilityAtPull(n)).toBeCloseTo(expected, 12);
    });
  });

  it("plain (weapon / guaranteed) confidence figures for every pity", () => {
    for (const { pity, p90, p50 } of golden.plain) {
      const cdf = cumulativeFrom(fiveStarPullDistribution(pity));
      expect([pullsForConfidence(cdf, 0.9), pullsForConfidence(cdf, 0.5)], `pity ${pity}`).toEqual([p90, p50]);
    }
  });

  it.each(["open", "guaranteed"] as const)("character confidence figures, 50/50 %s", (track) => {
    for (const { pity, p90, p50, total } of golden.character[track]) {
      const cdf = cumulativeFrom(characterCopyDistribution(pity, track === "guaranteed"));
      expect([pullsForConfidence(cdf, 0.9), pullsForConfidence(cdf, 0.5)], `pity ${pity}`).toEqual([p90, p50]);
      expect(cdf[cdf.length - 1]).toBeCloseTo(total, 12);
    }
  });
});

describe("distribution invariants", () => {
  it("plain distribution sums to 1 and never needs more than hard pity", () => {
    for (let pity = 0; pity < HARD_PITY; pity++) {
      const dist = fiveStarPullDistribution(pity);
      expect(dist[0]).toBe(0);
      expect(sum(dist)).toBeCloseTo(1, 12);
      expect(dist.length - 1).toBe(HARD_PITY);
    }
  });

  it("character copy is exact within 2x hard pity", () => {
    const dist = characterCopyDistribution(0, false);
    expect(dist.length - 1).toBe(MAX_PULLS_PER_COPY);
    expect(sum(dist)).toBeCloseTo(1, 12);
  });

  it("convolving two copies keeps total probability and adds lengths", () => {
    const one = characterCopyDistribution(0, false);
    const two = convolve(one, one);
    expect(two.length).toBe(one.length * 2 - 1);
    expect(sum(two)).toBeCloseTo(1, 12);
  });
});

describe("helpers", () => {
  it("chanceAt clamps to the distribution and treats no pulls as 0%", () => {
    const cdf = cumulativeFrom(fiveStarPullDistribution(0));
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
