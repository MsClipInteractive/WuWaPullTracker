(function () {
  const { state: stateModule, character, weapon, currency, sequence } = window.App;

  let state = stateModule.loadState();

  function persistAndRender() {
    stateModule.saveState(state);
    character.render(state);
    weapon.render(state);
    currency.render(state);
    sequence.render(state);
  }

  function initTabs() {
    const tabButtons = document.querySelectorAll(".tab-btn");
    const panels = document.querySelectorAll(".tab-panel");

    function activateTab(tabName, updateHash) {
      const btn = Array.from(tabButtons).find((b) => b.dataset.tab === tabName);
      if (!btn) return;
      tabButtons.forEach((b) => b.classList.remove("active"));
      panels.forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${tabName}`).classList.add("active");
      if (updateHash) location.hash = tabName;
    }

    tabButtons.forEach((btn) => {
      btn.addEventListener("click", () => activateTab(btn.dataset.tab, true));
    });

    window.addEventListener("hashchange", () => activateTab(location.hash.slice(1), false));

    // Deep-link support: e.g. opening index.html#currency lands directly on that tab.
    activateTab(location.hash.slice(1), false);
  }

  function initCharacter() {
    document.getElementById("character-add-pulls-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("character-add-pulls-input");
      const amount = Number(input.value);
      if (amount > 0) {
        character.addPulls(state, amount);
        persistAndRender();
      }
      input.value = "";
    });

    document.getElementById("character-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const nameInput = document.getElementById("character-name-input");
      const pullsInput = document.getElementById("character-pulls-input");
      const resultSelect = document.getElementById("character-result-select");
      const name = nameInput.value.trim();
      const additionalPulls = Number(pullsInput.value);
      if (!name || additionalPulls < 0 || state.character.pity + additionalPulls <= 0) return;
      character.addCharacter(state, name, additionalPulls, resultSelect.value);
      persistAndRender();
      nameInput.value = "";
      pullsInput.value = "";
    });

    document.getElementById("character-table-body").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action='delete']");
      if (!btn) return;
      if (!confirm("Delete this character entry?")) return;
      character.deleteCharacter(state, btn.dataset.id);
      persistAndRender();
    });
  }

  function initWeapon() {
    document.getElementById("weapon-add-pulls-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("weapon-add-pulls-input");
      const amount = Number(input.value);
      if (amount > 0) {
        weapon.addPulls(state, amount);
        persistAndRender();
      }
      input.value = "";
    });

    document.getElementById("weapon-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const nameInput = document.getElementById("weapon-name-input");
      const pullsInput = document.getElementById("weapon-pulls-input");
      const name = nameInput.value.trim();
      const additionalPulls = Number(pullsInput.value);
      if (!name || additionalPulls < 0 || state.weapon.pity + additionalPulls <= 0) return;
      weapon.addWeapon(state, name, additionalPulls);
      persistAndRender();
      nameInput.value = "";
      pullsInput.value = "";
    });

    document.getElementById("weapon-table-body").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action='delete']");
      if (!btn) return;
      if (!confirm("Delete this weapon entry?")) return;
      weapon.deleteWeapon(state, btn.dataset.id);
      persistAndRender();
    });
  }

  function initCurrency() {
    currency.syncInputs(state);
    ["currency-astrite", "currency-lunite", "currency-radiant-tide", "currency-forging-tide"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => {
        currency.readInputsInto(state);
        persistAndRender();
      });
    });
  }

  function initSequence() {
    sequence.syncInputs(state);
    document.getElementById("sequence-owned-select").addEventListener("change", () => {
      sequence.readInputsInto(state);
      persistAndRender();
    });
  }

  function initExportImport() {
    document.getElementById("export-btn").addEventListener("click", () => {
      stateModule.exportState(state);
    });

    const importBtn = document.getElementById("import-btn");
    const importFile = document.getElementById("import-file");
    importBtn.addEventListener("click", () => importFile.click());
    importFile.addEventListener("change", () => {
      const file = importFile.files[0];
      if (!file) return;
      if (!confirm("Import will overwrite all current data. Continue?")) {
        importFile.value = "";
        return;
      }
      stateModule.importState(file, (merged) => {
        state = merged;
        currency.syncInputs(state);
        sequence.syncInputs(state);
        persistAndRender();
      });
      importFile.value = "";
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTabs();
    initCharacter();
    initWeapon();
    initCurrency();
    initSequence();
    initExportImport();
    persistAndRender();
  });
})();
