export type CharacterResult = "win" | "lost" | "guaranteed";

export interface CharacterEntry {
  id: string;
  date: string;
  name: string;
  pulls: number;
  result: CharacterResult;
}

export interface WeaponEntry {
  id: string;
  date: string;
  name: string;
  pulls: number;
}

export interface AppState {
  currency: { astrite: number; lunite: number; radiantTide: number; forgingTide: number };
  // `sequenceLevel` is the Resonance Chain the user already owns for the
  // character they are currently chasing: -1 = not owned at all, 0 = owned
  // with no Sequence Nodes (S0), 1-5 = S1-S5. Only used by the Sequence Node
  // estimates in the Currency tab, never by the pity/50-50 tracking itself.
  character: { pity: number; guaranteed: boolean; sequenceLevel: number; history: CharacterEntry[] };
  weapon: { pity: number; history: WeaponEntry[] };
}

export const STORAGE_KEY = "wuwaPullTracker";

export function defaultState(): AppState {
  return {
    currency: { astrite: 0, lunite: 0, radiantTide: 0, forgingTide: 0 },
    character: { pity: 0, guaranteed: false, sequenceLevel: -1, history: [] },
    weapon: { pity: 0, history: [] },
  };
}

type Loose = Record<string, unknown>;

function asObject(value: unknown): Loose {
  return value !== null && typeof value === "object" ? (value as Loose) : {};
}

// Merges a parsed save (localStorage or an exported file) with the defaults so
// older/partial saves don't crash newer code.
export function normalizeState(parsed: unknown): AppState {
  const base = defaultState();
  const root = asObject(parsed);
  const character = asObject(root.character);
  const weapon = asObject(root.weapon);
  return {
    currency: { ...base.currency, ...asObject(root.currency) } as AppState["currency"],
    character: {
      ...base.character,
      ...character,
      history: (character.history as CharacterEntry[] | undefined) || [],
    } as AppState["character"],
    weapon: {
      ...base.weapon,
      ...weapon,
      history: (weapon.history as WeaponEntry[] | undefined) || [],
    } as AppState["weapon"],
  };
}

export function loadState(storage: Storage = localStorage): AppState {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return defaultState();
  try {
    return normalizeState(JSON.parse(raw));
  } catch (e) {
    console.error("Failed to parse stored state, resetting.", e);
    return defaultState();
  }
}

export function saveState(state: AppState, storage: Storage = localStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function exportState(state: AppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const date = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `wuwa-pull-tracker-${date}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Parses the text of an exported file. Throws on invalid JSON.
export function parseImport(text: string): AppState {
  return normalizeState(JSON.parse(text));
}

export function importState(file: File, onDone: (state: AppState) => void): void {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      onDone(parseImport(String(reader.result)));
    } catch {
      alert("Import failed: file is not valid JSON.");
    }
  };
  reader.readAsText(file);
}
