// Entry point: owns the single in-memory state and is the only place that
// saves it. Every mutation goes through persistAndRender(), which saves and
// re-renders all tabs, because they all read from the same state.
import "../css/styles.css";
import * as character from "./character";
import * as currency from "./currency";
import { byId } from "./dom";
import * as sequence from "./sequence";
import * as stateModule from "./state";
import type { CharacterResult } from "./state";
import * as weapon from "./weapon";

let state = stateModule.loadState();

function persistAndRender(): void {
  stateModule.saveState(state);
  character.render(state);
  weapon.render(state);
  currency.render(state);
  sequence.render(state);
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

// "Add pulls" form shared by both banners.
function initAddPullsForm(formId: string, inputId: string, addPulls: (amount: number) => void): void {
  byId(formId).addEventListener("submit", (e) => {
    e.preventDefault();
    const input = byId<HTMLInputElement>(inputId);
    const amount = Number(input.value);
    if (amount > 0) {
      addPulls(amount);
      persistAndRender();
    }
    input.value = "";
  });
}

// Delete buttons inside a history table, via event delegation.
function initDeleteButtons(tbodyId: string, question: string, remove: (id: string) => void): void {
  byId(tbodyId).addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("button[data-action='delete']");
    if (!btn) return;
    if (!confirm(question)) return;
    remove(btn.dataset.id ?? "");
    persistAndRender();
  });
}

function initCharacter(): void {
  initAddPullsForm("character-add-pulls-form", "character-add-pulls-input", (amount) => character.addPulls(state, amount));

  byId("character-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const nameInput = byId<HTMLInputElement>("character-name-input");
    const pullsInput = byId<HTMLInputElement>("character-pulls-input");
    const resultSelect = byId<HTMLSelectElement>("character-result-select");
    const name = nameInput.value.trim();
    const additionalPulls = Number(pullsInput.value);
    if (!name || additionalPulls < 0 || state.character.pity + additionalPulls <= 0) return;
    character.addCharacter(state, name, additionalPulls, resultSelect.value as CharacterResult);
    persistAndRender();
    nameInput.value = "";
    pullsInput.value = "";
  });

  initDeleteButtons("character-table-body", "Delete this character entry?", (id) => character.deleteCharacter(state, id));
}

function initWeapon(): void {
  initAddPullsForm("weapon-add-pulls-form", "weapon-add-pulls-input", (amount) => weapon.addPulls(state, amount));

  byId("weapon-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const nameInput = byId<HTMLInputElement>("weapon-name-input");
    const pullsInput = byId<HTMLInputElement>("weapon-pulls-input");
    const name = nameInput.value.trim();
    const additionalPulls = Number(pullsInput.value);
    if (!name || additionalPulls < 0 || state.weapon.pity + additionalPulls <= 0) return;
    weapon.addWeapon(state, name, additionalPulls);
    persistAndRender();
    nameInput.value = "";
    pullsInput.value = "";
  });

  initDeleteButtons("weapon-table-body", "Delete this weapon entry?", (id) => weapon.deleteWeapon(state, id));
}

function initCurrency(): void {
  currency.syncInputs(state);
  currency.INPUT_IDS.forEach((id) => {
    byId(id).addEventListener("input", () => {
      currency.readInputsInto(state);
      persistAndRender();
    });
  });
}

function initSequence(): void {
  sequence.syncInputs(state);
  byId("sequence-owned-select").addEventListener("change", () => {
    sequence.readInputsInto(state);
    persistAndRender();
  });
}

function initExportImport(): void {
  byId("export-btn").addEventListener("click", () => {
    stateModule.exportState(state);
  });

  const importFile = byId<HTMLInputElement>("import-file");
  byId("import-btn").addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", () => {
    const file = importFile.files?.[0];
    if (!file) return;
    if (!confirm("Import will overwrite all current data. Continue?")) {
      importFile.value = "";
      return;
    }
    stateModule.importState(file, (imported) => {
      state = imported;
      currency.syncInputs(state);
      sequence.syncInputs(state);
      persistAndRender();
    });
    importFile.value = "";
  });
}

initTabs();
initCharacter();
initWeapon();
initCurrency();
initSequence();
initExportImport();
persistAndRender();
