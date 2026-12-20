// The contract between the game-independent core/UI and one game's data.
// Everything game-specific (numbers, names, curves, texts) lives in a
// GameDefinition under src/games/; the core never mentions a game by name.
import type { PityCurve } from "./distribution";

// How a banner decides whether the tracked (featured) item arrives:
//   "plain"                 - every 5-star hit counts and resets pity (WuWa
//                             weapon banner, every standard banner).
//   "fifty-fifty-guarantee" - every hit is a 50/50; losing resets pity and
//                             guarantees the next hit (WuWa character banner).
//   "featured-counter"      - the counter only resets on the featured item;
//                             off-banner 5-stars are logged but don't reset it.
//                             The curve is the featured item's own chance per
//                             pull (Silver Palace limited banners).
export type MechanicId = "plain" | "fifty-fifty-guarantee" | "featured-counter";

export interface BannerDefinition {
  // Also the prefix of the banner's element ids and its key in GameState.banners.
  id: string;
  // "Character" -> titles read "Character Banner".
  shortName: string;
  // What one logged entry is called: "character", "weapon".
  itemNoun: string;
  mechanic: MechanicId;
  curve: PityCurve;
  // "limited" banners are listed first and summed up in the combined Currency
  // block; "standard" ones get their own section below.
  group: "limited" | "standard";
  // GameState.currency key of the ticket currency this banner uses, if any.
  // Several banners may share one ticket currency.
  ticketKey?: string;
  // Reward for a total number of pulls on this banner (Silver Palace: a 5-star
  // of your choice after 200 Standard Repertoire pulls).
  milestone?: { pulls: number; reward: string };
}

export interface CurrencyDefinition {
  key: string;
  label: string;
  // "pool": the shared pull currency usable on every banner (paid out at
  // GameDefinition.pullCost per pull); "ticket": one pull per unit, only on
  // the banners naming it as their ticketKey.
  role: "pool" | "ticket";
}

// Duplicate-copy upgrade system (WuWa Resonance Chain, Silver Palace Psyche)
// for one banner's featured item.
export interface CopiesDefinition {
  bannerId: string;
  title: string;
  // Plural used in footnotes: "the higher Sequences are arithmetic".
  levelsName: string;
  // Label of the "already owned" select.
  ownedLabel: string;
  // Highest level; reaching it from "not owned" takes max + 1 copies.
  max: number;
  // Short label used in the table ("S0 (character)", "S3").
  targetLabel(level: number): string;
  // Labels of the "already owned" select; index 0 is level -1 (not owned).
  ownedOptionLabel(level: number): string;
  maxedMessage: string;
}

export interface GameDefinition {
  id: string;
  name: string;
  // localStorage key holding this game's state.
  storageKey: string;
  // Export file names: `${exportPrefix}-YYYY-MM-DD.json`.
  exportPrefix: string;
  pullCost: number;
  // Unit the shortfall is quoted in ("Missing 320 Astrite").
  poolUnit: string;
  currencies: CurrencyDefinition[];
  banners: BannerDefinition[];
  copies?: CopiesDefinition;
  texts: {
    // Tooltip on every estimated figure.
    estimateTooltip: string;
    // Footnote under the Currency tab's summary blocks.
    estimateNote: string;
    // Footnote under the copies table.
    copiesEstimateNote: string;
  };
  // Converts a save from before the versioned format, if the game has one.
  migrateLegacy?(raw: Record<string, unknown>): GameState;
}

export type PullResult = "win" | "lost" | "guaranteed";

export interface PullEntry {
  id: string;
  date: string;
  name: string;
  // Total pulls this item took (pity at the time + additional pulls).
  pulls: number;
  // Only on banners with a 50/50.
  result?: PullResult;
}

export interface BannerState {
  // Pulls counted toward the next guaranteed item; what resets it depends on
  // the mechanic.
  pity: number;
  // Pulls since the last logged entry of any kind; becomes that entry's
  // `pulls`. Equals `pity` unless the mechanic keeps pity across entries.
  pullsSinceLastLog: number;
  // Next hit is guaranteed to be the featured item (fifty-fifty-guarantee only).
  guaranteed: boolean;
  history: PullEntry[];
}

export const STATE_VERSION = 2;

export interface GameState {
  version: typeof STATE_VERSION;
  game: string;
  currency: Record<string, number>;
  banners: Record<string, BannerState>;
  // Copies level already owned of the item being chased: -1 = not owned,
  // 0 = owned without upgrades, up to CopiesDefinition.max.
  copiesLevel: number;
}
