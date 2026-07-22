// Shared namespace for all modules in this app.
window.App = window.App || {};

(function () {
  const STORAGE_KEY = "wuwaPullTracker";

  function defaultState() {
    return {
      currency: { astrite: 0, lunite: 0, radiantTide: 0, forgingTide: 0 },
      character: { pity: 0, guaranteed: false, banners: [] },
      weapon: { pity: 0, banners: [] },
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
        character: { ...base.character, ...(parsed.character || {}), banners: (parsed.character && parsed.character.banners) || [] },
        weapon: { ...base.weapon, ...(parsed.weapon || {}), banners: (parsed.weapon && parsed.weapon.banners) || [] },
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
          character: { ...base.character, ...(parsed.character || {}), banners: (parsed.character && parsed.character.banners) || [] },
          weapon: { ...base.weapon, ...(parsed.weapon || {}), banners: (parsed.weapon && parsed.weapon.banners) || [] },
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
