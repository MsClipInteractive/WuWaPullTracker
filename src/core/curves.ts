// Ready-made pity curve shapes for game definitions.
import type { PityCurve } from "./distribution";

// Flat `base` chance until `rampStart - 1`, then rising every pull to `peak` at
// `peakPull`, and 100% at `hardPity`. The ramp follows
//   base + (peak - base) * (step / steps) ^ exponent
// (step 1 at rampStart, step `steps` at peakPull): exponent 1 is a straight
// line, larger values start slower and steepen toward the end. Useful when a
// game publishes only the start and end of its soft-pity ramp plus an overall
// rate: pick the exponent that reproduces that overall rate.
export function rampCurve(options: {
  base: number;
  rampStart: number;
  peakPull: number;
  peak: number;
  hardPity: number;
  exponent: number;
}): PityCurve {
  const { base, rampStart, peakPull, peak, hardPity, exponent } = options;
  const steps = peakPull - rampStart + 1;
  return {
    hardPity,
    probabilityAt(n) {
      if (n >= hardPity) return 1;
      if (n < rampStart) return base;
      const step = Math.min(n - rampStart + 1, steps);
      return base + (peak - base) * (step / steps) ** exponent;
    },
  };
}
