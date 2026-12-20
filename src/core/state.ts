// Versioned per-game state: defaults, normalisation, localStorage and file
// export/import. Each game keeps its own state under its own storage key.
import { STATE_VERSION, type BannerState, type GameDefinition, type GameState, type PullEntry } from "./types";

export function defaultState(game: GameDefinition): GameState {
  return {
    version: STATE_VERSION,
    game: game.id,
    currency: Object.fromEntries(game.currencies.map((c) => [c.key, 0])),
    banners: Object.fromEntries(game.banners.map((b) => [b.id, { pity: 0, pullsSinceLastLog: 0, guaranteed: false, history: [] }])),
    copiesLevel: -1,
  };
}

type Loose = Record<string, unknown>;

export function asObject(value: unknown): Loose {
  return value !== null && typeof value === "object" ? (value as Loose) : {};
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeBanner(raw: unknown): BannerState {
  const banner = asObject(raw);
  const pity = num(banner.pity, 0);
  return {
    pity,
    // Missing in saves from before the featured-counter mechanic existed,
    // when it always equalled pity.
    pullsSinceLastLog: num(banner.pullsSinceLastLog, pity),
    guaranteed: banner.guaranteed === true,
    history: Array.isArray(banner.history) ? (banner.history as PullEntry[]) : [],
  };
}

// Merges a parsed save against the game's defaults so partial saves, and
// saves from before a currency or banner was added, don't crash newer code.
// Saves without a version go through the game's legacy migration first.
export function normalizeState(game: GameDefinition, parsed: unknown): GameState {
  let root = asObject(parsed);
  if (root.version === undefined && game.migrateLegacy) root = asObject(game.migrateLegacy(root));

  const base = defaultState(game);
  const currency = asObject(root.currency);
  const banners = asObject(root.banners);
  return {
    version: STATE_VERSION,
    game: game.id,
    currency: Object.fromEntries(Object.entries(base.currency).map(([key, zero]) => [key, num(currency[key], zero)])),
    banners: Object.fromEntries(game.banners.map((b) => [b.id, normalizeBanner(banners[b.id])])),
    copiesLevel: num(root.copiesLevel, base.copiesLevel),
  };
}

export function loadState(game: GameDefinition, storage: Storage = localStorage): GameState {
  const raw = storage.getItem(game.storageKey);
  if (!raw) return defaultState(game);
  try {
    return normalizeState(game, JSON.parse(raw));
  } catch (e) {
    console.error("Failed to parse stored state, resetting.", e);
    return defaultState(game);
  }
}

export function saveState(game: GameDefinition, state: GameState, storage: Storage = localStorage): void {
  storage.setItem(game.storageKey, JSON.stringify(state));
}

function downloadJson(data: unknown, fileName: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

// Exports one game: `${exportPrefix}-YYYY-MM-DD.json`.
export function exportState(game: GameDefinition, state: GameState): void {
  downloadJson(state, `${game.exportPrefix}-${today()}.json`);
}

// A backup of every game in one file.
export const BUNDLE_KIND = "gacha-pull-tracker-bundle";
export const BUNDLE_VERSION = 1;
export const BUNDLE_PREFIX = "gacha-pull-tracker-all";

export interface Bundle {
  kind: typeof BUNDLE_KIND;
  bundleVersion: typeof BUNDLE_VERSION;
  games: Record<string, GameState>;
}

export function createBundle(entries: readonly { game: GameDefinition; state: GameState }[]): Bundle {
  return {
    kind: BUNDLE_KIND,
    bundleVersion: BUNDLE_VERSION,
    games: Object.fromEntries(entries.map(({ game, state }) => [game.id, state])),
  };
}

export function exportBundle(entries: readonly { game: GameDefinition; state: GameState }[]): void {
  downloadJson(createBundle(entries), `${BUNDLE_PREFIX}-${today()}.json`);
}

export interface ImportedGame {
  game: GameDefinition;
  state: GameState;
}

function parseGameState(game: GameDefinition, raw: unknown): GameState {
  const root = asObject(raw);
  if (typeof root.version === "number" && root.version > STATE_VERSION) {
    throw new Error(`the ${game.name} data was exported by a newer version of this app.`);
  }
  return normalizeState(game, raw);
}

// Parses the text of an exported file and works out which games it holds:
//   - a bundle of all games (createBundle),
//   - one game's export (versioned, names its game),
//   - a legacy export from before the versioned format, which belongs to the
//     first game with a migrateLegacy() (Wuthering Waves).
// Throws with a user-readable message if nothing in it can be imported.
export function parseImport(text: string, games: readonly GameDefinition[]): ImportedGame[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("file is not valid JSON.");
  }
  const root = asObject(parsed);

  if (root.kind === BUNDLE_KIND) {
    if (typeof root.bundleVersion === "number" && root.bundleVersion > BUNDLE_VERSION) {
      throw new Error("file was exported by a newer version of this app.");
    }
    const contained = asObject(root.games);
    const imported = games.filter((g) => g.id in contained).map((game) => ({ game, state: parseGameState(game, contained[game.id]) }));
    if (imported.length === 0) throw new Error("file contains no data for a known game.");
    return imported;
  }

  if (root.version === undefined) {
    const legacyGame = games.find((g) => g.migrateLegacy);
    if (!legacyGame) throw new Error("file is not a pull tracker export.");
    return [{ game: legacyGame, state: normalizeState(legacyGame, parsed) }];
  }

  const game = games.find((g) => g.id === root.game);
  if (!game) throw new Error("file is not an export of a known game.");
  return [{ game, state: parseGameState(game, parsed) }];
}

export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("could not read the file."));
    reader.readAsText(file);
  });
}

// Which game the page shows; remembered across visits.
const ACTIVE_GAME_KEY = "gachaPullTracker.activeGame";

export function loadActiveGame(games: readonly GameDefinition[], storage: Storage = localStorage): GameDefinition {
  const id = storage.getItem(ACTIVE_GAME_KEY);
  return games.find((g) => g.id === id) ?? games[0]!;
}

export function saveActiveGame(game: GameDefinition, storage: Storage = localStorage): void {
  storage.setItem(ACTIVE_GAME_KEY, game.id);
}
