// Shared namespace for all modules in this app.
window.App = window.App || {};

// Gacha math constants, shared by every module. Single source of truth so the
// pity numbers only ever need changing here.
//   PULL_COST       - Astrite / Lunite spent per convene.
//   SOFT_PITY_START - first pull (counting from the last 5-star) whose 5-star
//                     rate is raised above the 0.8% base.
//   HARD_PITY       - pull at which the community soft-pity curve reaches 100%.
//                     Kuro Games only guarantees a 5-star "within 80 convenes"
//                     in-game; the large-sample community data resolves to 100%
//                     one pull earlier, at 79, which is what this app uses.
window.App.constants = Object.freeze({
  PULL_COST: 160,
  SOFT_PITY_START: 66,
  HARD_PITY: 79,
});

(function () {
  const STORAGE_KEY = "wuwaPullTracker";

  function defaultState() {
    return {
      currency: { astrite: 0, lunite: 0, radiantTide: 0, forgingTide: 0 },
      character: { pity: 0, guaranteed: false, history: [] },
      weapon: { pity: 0, history: [] },
    };
  }

  function loadState() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    try {
      const parsed = JSON.parse(raw);
      // Merge with defaults so older/partial saves don't crash newer code.
      const base = defaultState();
      return {
        currency: { ...base.currency, ...(parsed.currency || {}) },
        character: { ...base.character, ...(parsed.character || {}), history: (parsed.character && parsed.character.history) || [] },
        weapon: { ...base.weapon, ...(parsed.weapon || {}), history: (parsed.weapon && parsed.weapon.history) || [] },
      };
    } catch (e) {
      console.error("Failed to parse stored state, resetting.", e);
      return defaultState();
    }
  }

  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function exportState(state) {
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

  function importState(file, onDone) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const base = defaultState();
        const merged = {
          currency: { ...base.currency, ...(parsed.currency || {}) },
          character: { ...base.character, ...(parsed.character || {}), history: (parsed.character && parsed.character.history) || [] },
          weapon: { ...base.weapon, ...(parsed.weapon || {}), history: (parsed.weapon && parsed.weapon.history) || [] },
        };
        onDone(merged);
      } catch (e) {
        alert("Import failed: file is not valid JSON.");
      }
    };
    reader.readAsText(file);
  }

  window.App.state = { defaultState, loadState, saveState, exportState, importState };
})();
