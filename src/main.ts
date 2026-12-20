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

const game: GameDefinition = GAMES[0]!;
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
  byId("export-btn").addEventListener("click", () => {
    stateModule.exportState(game, state);
  });

  const importFile = byId<HTMLInputElement>("import-file");
  byId("import-btn").addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", () => {
    const file = importFile.files?.[0];
    if (!file) return;
    if (!confirm(`Import will overwrite all current ${game.name} data. Continue?`)) {
      importFile.value = "";
      return;
    }
    stateModule.importState(game, file, (imported) => {
      state = imported;
      currency.syncInputs(game, state);
      copies.syncInputs(game, state);
      persistAndRender();
    });
    importFile.value = "";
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
initTabs();
game.banners.forEach(initBanner);
initCurrency();
initCopies();
initExportImport();
persistAndRender();
