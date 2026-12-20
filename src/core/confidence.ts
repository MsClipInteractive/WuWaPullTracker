// The two confidence tiers every "pulls needed" figure is quoted at, for every
// game. Hard pity is almost never actually reached, so a 90% estimate is more
// useful than the guaranteed number; 50% is the typical "coin flip" case.
export const PRIMARY_CONFIDENCE = 0.9;
export const SECONDARY_CONFIDENCE = 0.5;

// Returns HTML entities, as the result is inserted into innerHTML.
export function formatChance(chance: number): string {
  const percent = chance * 100;
  if (percent > 0 && percent < 1) return "&lt;1%";
  if (percent > 99 && percent < 100) return "&gt;99%";
  return `${Math.round(percent)}%`;
}

// The two confidence tiers double as the colour thresholds here, so "41%"
// reads as "below the 50% figure" without having to compare columns by hand.
export function chanceStatus(chance: number): { icon: string; className: string } {
  if (chance >= PRIMARY_CONFIDENCE) return { icon: "✅", className: "summary-ok" };
  if (chance >= SECONDARY_CONFIDENCE) return { icon: "⚠️", className: "summary-warn" };
  return { icon: "❌", className: "summary-bad" };
}
