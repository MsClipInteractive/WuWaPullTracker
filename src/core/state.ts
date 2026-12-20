// Versioned per-game state: defaults, normalisation, localStorage and file
// export/import. Each game keeps its own state under its own storage key.
import { STATE_VERSION, type BannerState, type GameDefinition, type GameState, type PullEntry } from "./types";

export function defaultState(game: GameDefinition): GameState {
  return {
    version: STATE_VERSION,
    game: game.id,
    currency: Object.fromEntries(game.currencies.map((c) => [c.key, 0])),
    banners: Object.fromEntries(game.banners.map((b) => [b.id, { pity: 0, guaranteed: false, history: [] }])),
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
  return {
    pity: num(banner.pity, 0),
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

export function exportState(game: GameDefinition, state: GameState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const date = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `${game.exportPrefix}-${date}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Parses the text of an exported file, in the current or a legacy format.
// Throws with a user-readable message if it can't be imported into `game`.
export function parseImport(game: GameDefinition, text: string): GameState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("file is not valid JSON.");
  }
  const root = asObject(parsed);
  if (root.version === undefined && !game.migrateLegacy) {
    throw new Error(`file is not a ${game.name} export.`);
  }
  if (root.version !== undefined && root.game !== game.id) {
    throw new Error(`file is not a ${game.name} export.`);
  }
  if (typeof root.version === "number" && root.version > STATE_VERSION) {
    throw new Error("file was exported by a newer version of this app.");
  }
  return normalizeState(game, parsed);
}

export function importState(game: GameDefinition, file: File, onDone: (state: GameState) => void): void {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      onDone(parseImport(game, String(reader.result)));
    } catch (e) {
      alert(`Import failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  reader.readAsText(file);
}
