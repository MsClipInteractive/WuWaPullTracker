(function () {
  const { state: stateModule, character, weapon, currency } = window.App;

  let state = stateModule.loadState();

  function persistAndRender() {
    stateModule.saveState(state);
    character.render(state);
    weapon.render(state);
    currency.render(state);
  }

  function initTabs() {
    const tabButtons = document.querySelectorAll(".tab-btn");
    const panels = document.querySelectorAll(".tab-panel");
    tabButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        tabButtons.forEach((b) => b.classList.remove("active"));
        panels.forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
      });
    });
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

    document.getElementById("character-banner-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const nameInput = document.getElementById("character-name-input");
      const pullsInput = document.getElementById("character-pulls-input");
      const resultSelect = document.getElementById("character-result-select");
      const name = nameInput.value.trim();
      const additionalPulls = Number(pullsInput.value);
      if (!name || additionalPulls < 0 || state.character.pity + additionalPulls <= 0) return;
      character.addBanner(state, name, additionalPulls, resultSelect.value);
      persistAndRender();
      nameInput.value = "";
      pullsInput.value = "";
    });

    document.getElementById("character-table-body").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action='delete']");
      if (!btn) return;
      if (!confirm("Delete this banner entry?")) return;
      character.deleteBanner(state, btn.dataset.id);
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

    document.getElementById("weapon-banner-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const nameInput = document.getElementById("weapon-name-input");
      const pullsInput = document.getElementById("weapon-pulls-input");
      const name = nameInput.value.trim();
      const additionalPulls = Number(pullsInput.value);
      if (!name || additionalPulls < 0 || state.weapon.pity + additionalPulls <= 0) return;
      weapon.addBanner(state, name, additionalPulls);
      persistAndRender();
      nameInput.value = "";
      pullsInput.value = "";
    });

    document.getElementById("weapon-table-body").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action='delete']");
      if (!btn) return;
      if (!confirm("Delete this banner entry?")) return;
      weapon.deleteBanner(state, btn.dataset.id);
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
    initExportImport();
    persistAndRender();
  });
})();
