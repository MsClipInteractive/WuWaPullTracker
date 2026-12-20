// Gacha math constants, shared by every module. Single source of truth so the
// pity numbers only ever need changing here.
//   PULL_COST       - Astrite / Lunite spent per convene.
//   SOFT_PITY_START - first pull (counting from the last 5-star) whose 5-star
//                     rate is raised above the 0.8% base.
//   HARD_PITY       - pull at which the community soft-pity curve reaches 100%.
//                     Kuro Games only guarantees a 5-star "within 80 convenes"
//                     in-game; the large-sample community data resolves to 100%
//                     one pull earlier, at 79, which is what this app uses.
//   PRIMARY_CONFIDENCE   - main confidence tier every "pulls needed" figure is
//                     quoted at. Hard pity is almost never actually reached, so
//                     a 90% estimate is more useful than the guaranteed number.
//   SECONDARY_CONFIDENCE - the more typical "coin flip" case shown next to it.
export const PULL_COST = 160;
export const SOFT_PITY_START = 66;
export const HARD_PITY = 79;
export const PRIMARY_CONFIDENCE = 0.9;
export const SECONDARY_CONFIDENCE = 0.5;
