// Weapon banner: pity counter and the logged weapons. No 50/50 here.
import { HARD_PITY } from "./constants";
import { byId } from "./dom";
import type { AppState, WeaponEntry } from "./state";

function genId(): string {
  return `w-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addPulls(state: AppState, amount: number): void {
  state.weapon.pity += amount;
}

// `additionalPulls` is on top of the current pity, not the total.
export function addWeapon(state: AppState, name: string, additionalPulls: number, date = today()): void {
  const totalPulls = state.weapon.pity + additionalPulls;
  state.weapon.history.unshift({
    id: genId(),
    date,
    name,
    pulls: totalPulls,
  });
  state.weapon.pity = 0;
}

export function deleteWeapon(state: AppState, id: string): void {
  state.weapon.history = state.weapon.history.filter((b) => b.id !== id);
}

export function statsText(history: WeaponEntry[]): string {
  if (history.length === 0) return "No weapons logged yet.";
  const avgPulls = (history.reduce((sum, b) => sum + b.pulls, 0) / history.length).toFixed(1);
  return `${history.length} weapon${history.length === 1 ? "" : "s"} logged · avg ${avgPulls} pulls`;
}

function renderTable(state: AppState): void {
  const tbody = byId("weapon-table-body");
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

function renderStatus(state: AppState): void {
  byId("weapon-pity-value").textContent = `${state.weapon.pity} / ${HARD_PITY}`;
  byId("weapon-pulls-pity-hint").textContent = String(state.weapon.pity);
}

export function render(state: AppState): void {
  renderStatus(state);
  byId("weapon-stats").textContent = statsText(state.weapon.history);
  renderTable(state);
}
