window.App = window.App || {};

(function () {
  function genId() {
    return `w-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function addPulls(state, amount) {
    state.weapon.pity += amount;
  }

  function addBanner(state, name, additionalPulls) {
    const totalPulls = state.weapon.pity + additionalPulls;
    state.weapon.banners.unshift({
      id: genId(),
      date: new Date().toISOString().slice(0, 10),
      name,
      pulls: totalPulls,
    });
    state.weapon.pity = 0;
  }

  function deleteBanner(state, id) {
    state.weapon.banners = state.weapon.banners.filter((b) => b.id !== id);
  }

  function renderStats(state) {
    const banners = state.weapon.banners;
    const el = document.getElementById("weapon-stats");
    if (banners.length === 0) {
      el.textContent = "No banners logged yet.";
      return;
    }
    const avgPulls = (banners.reduce((sum, b) => sum + b.pulls, 0) / banners.length).toFixed(1);
    el.textContent = `${banners.length} banner${banners.length === 1 ? "" : "s"} logged · avg ${avgPulls} pulls`;
  }

  function renderTable(state) {
    const tbody = document.getElementById("weapon-table-body");
    tbody.innerHTML = "";
    state.weapon.banners.forEach((b) => {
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
    document.getElementById("weapon-pity-value").textContent = `${state.weapon.pity} / 80`;
    document.getElementById("weapon-pulls-pity-hint").textContent = state.weapon.pity;
  }

  function render(state) {
    renderStatus(state);
    renderStats(state);
    renderTable(state);
  }

  window.App.weapon = { addPulls, addBanner, deleteBanner, render };
})();
