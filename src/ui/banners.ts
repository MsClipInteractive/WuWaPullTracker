// Banners tab: one column per banner of the game, generated from its
// definition. Element ids are prefixed with the banner id.
import { statsText, totalPulls } from "../core/banner";
import { mechanicOf } from "../core/mechanics";
import type { BannerDefinition, GameDefinition, GameState } from "../core/types";
import { byId, escapeHtml } from "./dom";

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function columnMarkup(banner: BannerDefinition): string {
  const id = banner.id;
  const noun = banner.itemNoun;
  const mechanic = mechanicOf(banner);
  const options = mechanic.resultOptions;
  return `
      <div class="banner-column">
        <h2 class="column-title">${banner.shortName} Banner</h2>
        <div class="status-card">
          <div class="pity-display">
            <span class="pity-label">Pity</span>
            <span id="${id}-pity-value" class="pity-value">0 / …</span>
          </div>
          ${mechanic.hasGuarantee ? `<span id="${id}-guaranteed-badge" class="badge guaranteed hidden">Guaranteed</span>` : ""}
        </div>
        ${banner.milestone ? `<div class="milestone-line" id="${id}-milestone"></div>` : ""}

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
            <label for="${id}-pulls-input">Pulls <span class="hint-note">(on top of ${mechanic.pullsHint} <span id="${id}-pulls-pity-hint">0</span>)</span></label>
            <input id="${id}-pulls-input" type="number" min="0" step="1" required>
          </div>
          ${
            options
              ? `<div class="form-row" id="${id}-result-row">
            <label for="${id}-result-select">${mechanic.hasGuarantee ? "50/50 result" : "Result"}</label>
            <select id="${id}-result-select">
              ${options.map((o) => `<option value="${o.value}">${o.label}</option>`).join("")}
            </select>
          </div>`
              : ""
          }
          ${
            mechanic.hasGuarantee
              ? `<div class="form-row hidden" id="${id}-guaranteed-note">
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
              ${options ? "<th>Result</th>" : ""}
              <th></th>
            </tr>
          </thead>
          <tbody id="${id}-table-body"></tbody>
        </table>
      </div>
    `;
}

export function mount(game: GameDefinition): void {
  const limited = game.banners.filter((b) => b.group === "limited");
  const standard = game.banners.filter((b) => b.group === "standard");
  byId("banner-columns").innerHTML = limited.map(columnMarkup).join("");
  byId("standard-banners").classList.toggle("hidden", standard.length === 0);
  byId("standard-banner-columns").innerHTML = standard.map(columnMarkup).join("");
}

function renderBanner(banner: BannerDefinition, state: GameState): void {
  const id = banner.id;
  const bannerState = state.banners[id]!;
  const mechanic = mechanicOf(banner);

  byId(`${id}-pity-value`).textContent = `${bannerState.pity} / ${banner.curve.hardPity}`;
  byId(`${id}-pulls-pity-hint`).textContent = String(bannerState.pullsSinceLastLog);
  if (banner.milestone) {
    const total = totalPulls(bannerState);
    const { pulls, reward } = banner.milestone;
    byId(`${id}-milestone`).textContent =
      total >= pulls ? `✅ ${pulls} total pulls reached — ${reward}` : `${total} / ${pulls} total pulls toward ${reward}`;
  }
  if (mechanic.hasGuarantee) {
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
        ${mechanic.resultOptions ? `<td class="${mechanic.resultClass(b.result)}">${mechanic.resultLabel(b.result)}</td>` : ""}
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
