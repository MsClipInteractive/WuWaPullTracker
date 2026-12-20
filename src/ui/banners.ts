// Banners tab: one column per banner of the game, generated from its
// definition. Element ids are prefixed with the banner id.
import { statsText } from "../core/banner";
import { mechanicOf } from "../core/mechanics";
import type { BannerDefinition, GameDefinition, GameState, PullResult } from "../core/types";
import { byId, escapeHtml } from "./dom";

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function columnMarkup(banner: BannerDefinition): string {
  const id = banner.id;
  const noun = banner.itemNoun;
  const fiftyFifty = mechanicOf(banner).hasFiftyFifty;
  return `
      <div class="banner-column">
        <h2 class="column-title">${banner.shortName} Banner</h2>
        <div class="status-card">
          <div class="pity-display">
            <span class="pity-label">Pity</span>
            <span id="${id}-pity-value" class="pity-value">0 / …</span>
          </div>
          ${fiftyFifty ? `<span id="${id}-guaranteed-badge" class="badge guaranteed hidden">Guaranteed</span>` : ""}
        </div>

        <div class="action-row">
          <form id="${id}-add-pulls-form" class="inline-form">
            <label for="${id}-add-pulls-input">Add pulls</label>
            <input id="${id}-add-pulls-input" type="number" min="1" step="1" required>
            <button type="submit">Add</button>
          </form>
        </div>

        <form id="${id}-form" class="card-form">
          <h2>Log ${noun}</h2>
          <div class="form-row">
            <label for="${id}-name-input">${capitalize(noun)} name</label>
            <input id="${id}-name-input" type="text" required>
          </div>
          <div class="form-row">
            <label for="${id}-pulls-input">Pulls <span class="hint-note">(on top of the current pity of <span id="${id}-pulls-pity-hint">0</span>)</span></label>
            <input id="${id}-pulls-input" type="number" min="0" step="1" required>
          </div>
          ${
            fiftyFifty
              ? `<div class="form-row" id="${id}-result-row">
            <label for="${id}-result-select">50/50 result</label>
            <select id="${id}-result-select">
              <option value="win">Won</option>
              <option value="lost">Lost</option>
            </select>
          </div>
          <div class="form-row hidden" id="${id}-guaranteed-note">
            <span class="badge guaranteed">Guaranteed win</span>
          </div>`
              : ""
          }
          <button type="submit">Log ${noun}</button>
        </form>

        <div class="stats-line" id="${id}-stats"></div>

        <table class="history-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Pulls</th>
              ${fiftyFifty ? "<th>Result</th>" : ""}
              <th></th>
            </tr>
          </thead>
          <tbody id="${id}-table-body"></tbody>
        </table>
      </div>
    `;
}

function resultLabel(result: PullResult | undefined): string {
  if (result === "win") return "Won";
  if (result === "lost") return "Lost";
  return "Guaranteed";
}

function resultClass(result: PullResult | undefined): string {
  if (result === "win") return "result-win";
  if (result === "lost") return "result-lost";
  return "result-guaranteed";
}

export function mount(game: GameDefinition): void {
  byId("banner-columns").innerHTML = game.banners.map(columnMarkup).join("");
}

function renderBanner(banner: BannerDefinition, state: GameState): void {
  const id = banner.id;
  const bannerState = state.banners[id]!;
  const fiftyFifty = mechanicOf(banner).hasFiftyFifty;

  byId(`${id}-pity-value`).textContent = `${bannerState.pity} / ${banner.curve.hardPity}`;
  byId(`${id}-pulls-pity-hint`).textContent = String(bannerState.pity);
  if (fiftyFifty) {
    byId(`${id}-guaranteed-badge`).classList.toggle("hidden", !bannerState.guaranteed);
    byId(`${id}-result-row`).classList.toggle("hidden", bannerState.guaranteed);
    byId(`${id}-guaranteed-note`).classList.toggle("hidden", !bannerState.guaranteed);
  }

  byId(`${id}-stats`).textContent = statsText(banner, bannerState.history);

  const tbody = byId(`${id}-table-body`);
  tbody.innerHTML = "";
  bannerState.history.forEach((b) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
        <td>${escapeHtml(b.name)}</td>
        <td>${b.pulls}</td>
        ${fiftyFifty ? `<td class="${resultClass(b.result)}">${resultLabel(b.result)}</td>` : ""}
        <td class="row-actions">
          <button type="button" data-action="delete" data-id="${escapeHtml(b.id)}">✕</button>
        </td>
      `;
    tbody.appendChild(tr);
  });
}

export function render(game: GameDefinition, state: GameState): void {
  game.banners.forEach((banner) => renderBanner(banner, state));
}
