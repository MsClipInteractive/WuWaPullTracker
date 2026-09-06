window.App = window.App || {};

(function () {
  const { HARD_PITY } = window.App.constants;

  function genId() {
    return `w-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function addPulls(state, amount) {
    state.weapon.pity += amount;
  }

  function addWeapon(state, name, additionalPulls) {
    const totalPulls = state.weapon.pity + additionalPulls;
    state.weapon.history.unshift({
      id: genId(),
      date: new Date().toISOString().slice(0, 10),
      name,
      pulls: totalPulls,
    });
    state.weapon.pity = 0;
  }

  function deleteWeapon(state, id) {
    state.weapon.history = state.weapon.history.filter((b) => b.id !== id);
  }

  function renderStats(state) {
    const history = state.weapon.history;
    const el = document.getElementById("weapon-stats");
    if (history.length === 0) {
      el.textContent = "No weapons logged yet.";
      return;
    }
    const avgPulls = (history.reduce((sum, b) => sum + b.pulls, 0) / history.length).toFixed(1);
    el.textContent = `${history.length} weapon${history.length === 1 ? "" : "s"} logged · avg ${avgPulls} pulls`;
  }

  function renderTable(state) {
    const tbody = document.getElementById("weapon-table-body");
    tbody.innerHTML = "";
    state.weapon.history.forEach((b) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${b.name}</td>
        <td>${b.pulls}</td>
        <td class="row-actions">
          <button type="button" data-action="delete" data-id="${b.id}">✕</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderStatus(state) {
    document.getElementById("weapon-pity-value").textContent = `${state.weapon.pity} / ${HARD_PITY}`;
    document.getElementById("weapon-pulls-pity-hint").textContent = state.weapon.pity;
  }

  function render(state) {
    renderStatus(state);
    renderStats(state);
    renderTable(state);
  }

  window.App.weapon = { addPulls, addWeapon, deleteWeapon, render };
})();
