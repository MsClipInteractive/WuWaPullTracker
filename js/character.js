window.App = window.App || {};

(function () {
  const { HARD_PITY } = window.App.constants;

  function genId() {
    return `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function addPulls(state, amount) {
    state.character.pity += amount;
  }

  function addCharacter(state, name, additionalPulls, result) {
    const finalResult = state.character.guaranteed ? "guaranteed" : result;
    const totalPulls = state.character.pity + additionalPulls;
    state.character.history.unshift({
      id: genId(),
      date: new Date().toISOString().slice(0, 10),
      name,
      pulls: totalPulls,
      result: finalResult,
    });
    state.character.pity = 0;
    state.character.guaranteed = finalResult === "lost";
  }

  function deleteCharacter(state, id) {
    state.character.history = state.character.history.filter((b) => b.id !== id);
  }

  function resultLabel(result) {
    if (result === "win") return "Won";
    if (result === "lost") return "Lost";
    return "Guaranteed";
  }

  function resultClass(result) {
    if (result === "win") return "result-win";
    if (result === "lost") return "result-lost";
    return "result-guaranteed";
  }

  function renderStats(state) {
    const history = state.character.history;
    const el = document.getElementById("character-stats");
    if (history.length === 0) {
      el.textContent = "No characters logged yet.";
      return;
    }
    const totalPulls = history.reduce((sum, b) => sum + b.pulls, 0);
    const avgPulls = (totalPulls / history.length).toFixed(1);

    // A "lost" cycle's pulls aren't wasted — they're the cost of the standard
    // 5-star that triggered the guarantee, so they still count toward getting
    // the next (guaranteed) limited character. Only "win" and "guaranteed"
    // cycles actually land the featured character, so divide *all* pulls by
    // that count rather than only summing the win/guaranteed pulls.
    const limitedCount = history.filter((b) => b.result === "win" || b.result === "guaranteed").length;
    const avgPullsPerLimited = limitedCount > 0 ? (totalPulls / limitedCount).toFixed(1) : null;

    const decisive = history.filter((b) => b.result === "win" || b.result === "lost");
    const wins = decisive.filter((b) => b.result === "win").length;
    const winRate = decisive.length > 0 ? Math.round((wins / decisive.length) * 100) : null;

    const parts = [`${history.length} character${history.length === 1 ? "" : "s"} logged`, `avg ${avgPulls} pulls`];
    if (avgPullsPerLimited !== null) parts.push(`avg ${avgPullsPerLimited} pulls per limited`);
    if (winRate !== null) parts.push(`50/50 win rate: ${winRate}%`);
    el.textContent = parts.join(" · ");
  }

  function renderTable(state) {
    const tbody = document.getElementById("character-table-body");
    tbody.innerHTML = "";
    state.character.history.forEach((b) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${b.name}</td>
        <td>${b.pulls}</td>
        <td class="${resultClass(b.result)}">${resultLabel(b.result)}</td>
        <td class="row-actions">
          <button type="button" data-action="delete" data-id="${b.id}">✕</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderStatus(state) {
    document.getElementById("character-pity-value").textContent = `${state.character.pity} / ${HARD_PITY}`;
    const badge = document.getElementById("character-guaranteed-badge");
    badge.classList.toggle("hidden", !state.character.guaranteed);

    const resultRow = document.getElementById("character-result-row");
    const guaranteedNote = document.getElementById("character-guaranteed-note");
    resultRow.classList.toggle("hidden", state.character.guaranteed);
    guaranteedNote.classList.toggle("hidden", !state.character.guaranteed);

    document.getElementById("character-pulls-pity-hint").textContent = state.character.pity;
  }

  function render(state) {
    renderStatus(state);
    renderStats(state);
    renderTable(state);
  }

  window.App.character = { addPulls, addCharacter, deleteCharacter, render };
})();
