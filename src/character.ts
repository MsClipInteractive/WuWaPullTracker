// Character banner: pity counter, 50/50 guarantee and the logged characters.
import { HARD_PITY } from "./constants";
import { byId } from "./dom";
import type { AppState, CharacterEntry, CharacterResult } from "./state";

function genId(): string {
  return `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addPulls(state: AppState, amount: number): void {
  state.character.pity += amount;
}

// `additionalPulls` is on top of the current pity, not the total. While the
// guarantee is active the (hidden) result select is ignored.
export function addCharacter(state: AppState, name: string, additionalPulls: number, result: CharacterResult, date = today()): void {
  const finalResult: CharacterResult = state.character.guaranteed ? "guaranteed" : result;
  const totalPulls = state.character.pity + additionalPulls;
  state.character.history.unshift({
    id: genId(),
    date,
    name,
    pulls: totalPulls,
    result: finalResult,
  });
  state.character.pity = 0;
  state.character.guaranteed = finalResult === "lost";
}

export function deleteCharacter(state: AppState, id: string): void {
  state.character.history = state.character.history.filter((b) => b.id !== id);
}

function resultLabel(result: CharacterResult): string {
  if (result === "win") return "Won";
  if (result === "lost") return "Lost";
  return "Guaranteed";
}

function resultClass(result: CharacterResult): string {
  if (result === "win") return "result-win";
  if (result === "lost") return "result-lost";
  return "result-guaranteed";
}

export function statsText(history: CharacterEntry[]): string {
  if (history.length === 0) return "No characters logged yet.";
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
  return parts.join(" · ");
}

function renderTable(state: AppState): void {
  const tbody = byId("character-table-body");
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

function renderStatus(state: AppState): void {
  byId("character-pity-value").textContent = `${state.character.pity} / ${HARD_PITY}`;
  byId("character-guaranteed-badge").classList.toggle("hidden", !state.character.guaranteed);
  byId("character-result-row").classList.toggle("hidden", state.character.guaranteed);
  byId("character-guaranteed-note").classList.toggle("hidden", !state.character.guaranteed);
  byId("character-pulls-pity-hint").textContent = String(state.character.pity);
}

export function render(state: AppState): void {
  renderStatus(state);
  byId("character-stats").textContent = statsText(state.character.history);
  renderTable(state);
}
