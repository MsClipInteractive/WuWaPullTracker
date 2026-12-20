// Entry point: builds the page for the active game, owns its single in-memory
// state and is the only place that saves it. Every mutation goes through
// persistAndRender(), which saves and re-renders all tabs, because they all
// read from the same state.
import "../css/styles.css";
import { addPulls, deleteEntry, logItem } from "./core/banner";
import * as stateModule from "./core/state";
import type { BannerDefinition, GameDefinition, PullResult } from "./core/types";
import { GAMES } from "./games";
import * as banners from "./ui/banners";
import * as copies from "./ui/copies";
import * as currency from "./ui/currency";
import { byId } from "./ui/dom";

const game: GameDefinition = stateModule.loadActiveGame(GAMES);
let state = stateModule.loadState(game);

function persistAndRender(): void {
  stateModule.saveState(game, state);
  banners.render(game, state);
  currency.render(game, state);
  copies.render(game, state);
}

function initTabs(): void {
  const tabButtons = Array.from(document.querySelectorAll<HTMLElement>(".tab-btn"));
  const panels = document.querySelectorAll(".tab-panel");

  function activateTab(tabName: string, updateHash: boolean): void {
    const btn = tabButtons.find((b) => b.dataset.tab === tabName);
    if (!btn) return;
    tabButtons.forEach((b) => b.classList.remove("active"));
    panels.forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    byId(`tab-${tabName}`).classList.add("active");
    if (updateHash) location.hash = tabName;
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab ?? "", true));
  });

  window.addEventListener("hashchange", () => activateTab(location.hash.slice(1), false));

  // Deep-link support: e.g. opening index.html#currency lands directly on that tab.
  activateTab(location.hash.slice(1), false);
}

function initBanner(banner: BannerDefinition): void {
  const id = banner.id;
  const bannerState = () => state.banners[id]!;

  byId(`${id}-add-pulls-form`).addEventListener("submit", (e) => {
    e.preventDefault();
    const input = byId<HTMLInputElement>(`${id}-add-pulls-input`);
    const amount = Number(input.value);
    if (amount > 0) {
      addPulls(bannerState(), amount);
      persistAndRender();
    }
    input.value = "";
  });

  byId(`${id}-form`).addEventListener("submit", (e) => {
    e.preventDefault();
    const nameInput = byId<HTMLInputElement>(`${id}-name-input`);
    const pullsInput = byId<HTMLInputElement>(`${id}-pulls-input`);
    const resultSelect = document.getElementById(`${id}-result-select`) as HTMLSelectElement | null;
    const name = nameInput.value.trim();
    const additionalPulls = Number(pullsInput.value);
    if (!name || additionalPulls < 0 || bannerState().pity + additionalPulls <= 0) return;
    logItem(banner, bannerState(), name, additionalPulls, resultSelect?.value as PullResult | undefined);
    persistAndRender();
    nameInput.value = "";
    pullsInput.value = "";
    // Back to the first (featured) result, so an off-banner choice isn't
    // carried over to the next entry by accident.
    if (resultSelect) resultSelect.selectedIndex = 0;
  });

  // Delete buttons inside the history table, via event delegation.
  byId(`${id}-table-body`).addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("button[data-action='delete']");
    if (!btn) return;
    if (!confirm(`Delete this ${banner.itemNoun} entry?`)) return;
    deleteEntry(bannerState(), btn.dataset.id ?? "");
    persistAndRender();
  });
}

function initCurrency(): void {
  currency.syncInputs(game, state);
  game.currencies.forEach((c) => {
    byId(currency.inputId(c.key)).addEventListener("input", () => {
      currency.readInputsInto(game, state);
      persistAndRender();
    });
  });
}

function initCopies(): void {
  if (!game.copies) return;
  copies.syncInputs(game, state);
  byId("copies-owned-select").addEventListener("change", () => {
    copies.readInputsInto(game, state);
    persistAndRender();
  });
}

function initExportImport(): void {
  byId("export-btn").title = `${game.name} only`;
  byId("export-btn").addEventListener("click", () => {
    stateModule.exportState(game, state);
  });

  // Every game in one file: the active one from memory, the others from storage.
  byId("export-all-btn").addEventListener("click", () => {
    stateModule.exportBundle(GAMES.map((g) => ({ game: g, state: g === game ? state : stateModule.loadState(g) })));
  });

  // Accepts a single game's export (any game, including the legacy WuWa
  // format) or an all-games bundle, and overwrites exactly the games in it.
  const importFile = byId<HTMLInputElement>("import-file");
  byId("import-btn").addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", async () => {
    const file = importFile.files?.[0];
    importFile.value = "";
    if (!file) return;

    let imported: stateModule.ImportedGame[];
    try {
      imported = stateModule.parseImport(await stateModule.readFileText(file), GAMES);
    } catch (e) {
      alert(`Import failed: ${e instanceof Error ? e.message : String(e)}`);
      return;
    }

    const names = imported.map((i) => i.game.name).join(" and ");
    if (!confirm(`Import will overwrite all current ${names} data. Continue?`)) return;

    for (const { game: target, state: targetState } of imported) {
      if (target === game) {
        state = targetState;
      } else {
        stateModule.saveState(target, targetState);
      }
    }
    if (imported.some((i) => i.game === game)) {
      currency.syncInputs(game, state);
      copies.syncInputs(game, state);
      persistAndRender();
    } else {
      alert(`Imported ${names} data. Switch to ${names} in the header to see it.`);
    }
  });
}

// Switching games reloads the page: every game builds its own markup and
// state, so starting fresh is simpler than tearing the old one down.
function initGameSelect(): void {
  const select = byId<HTMLSelectElement>("game-select");
  select.innerHTML = GAMES.map((g) => `<option value="${g.id}">${g.name}</option>`).join("");
  select.value = game.id;
  select.addEventListener("change", () => {
    const next = GAMES.find((g) => g.id === select.value);
    if (!next) return;
    stateModule.saveActiveGame(next);
    location.reload();
  });
}

function mountGame(): void {
  const title = `${game.name} Pull Tracker`;
  document.title = title;
  byId("app-title").textContent = title;
  banners.mount(game);
  currency.mount(game);
  copies.mount(game);
}

mountGame();
initGameSelect();
initTabs();
game.banners.forEach(initBanner);
initCurrency();
initCopies();
initExportImport();
persistAndRender();
