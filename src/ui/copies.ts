// Duplicate-copy estimates (WuWa Sequence Nodes) for the game's copies banner.
// Chasing upgrades means chasing several copies; their pull counts add up, so
// the distribution for N copies is the single-copy one convolved N times.
// Only the first copy continues the tracked banner state — every later copy
// starts from a freshly reset banner.
import { PRIMARY_CONFIDENCE, SECONDARY_CONFIDENCE, chanceStatus, formatChance } from "../core/confidence";
import { chanceAt, convolve, cumulativeFrom, pullsForConfidence } from "../core/distribution";
import { mechanicOf } from "../core/mechanics";
import type { BannerDefinition, CopiesDefinition, GameDefinition, GameState } from "../core/types";
import { poolLabels, poolValue, ticketCount } from "./currency";
import { byId } from "./dom";

function copiesBanner(game: GameDefinition, copies: CopiesDefinition): BannerDefinition {
  const banner = game.banners.find((b) => b.id === copies.bannerId);
  if (!banner) throw new Error(`Copies banner "${copies.bannerId}" not found in ${game.id}`);
  return banner;
}

export function mount(game: GameDefinition): void {
  const section = byId("copies-section");
  const copies = game.copies;
  section.classList.toggle("hidden", !copies);
  if (!copies) {
    section.innerHTML = "";
    return;
  }
  const options: string[] = [];
  for (let level = -1; level < copies.max; level++) {
    options.push(`<option value="${level}">${copies.ownedOptionLabel(level)}</option>`);
  }
  section.innerHTML = `
      <h2>${copies.title}</h2>
      <div class="form-row sequence-owned-row">
        <label for="copies-owned-select">${copies.ownedLabel}</label>
        <select id="copies-owned-select">${options.join("")}</select>
      </div>
      <div id="copies-summary"></div>
    `;
}

export function syncInputs(game: GameDefinition, state: GameState): void {
  if (game.copies) byId<HTMLSelectElement>("copies-owned-select").value = String(state.copiesLevel);
}

export function readInputsInto(game: GameDefinition, state: GameState): void {
  if (game.copies) state.copiesLevel = Number(byId<HTMLSelectElement>("copies-owned-select").value);
}

export function renderSummary(game: GameDefinition, copies: CopiesDefinition, state: GameState): string {
  const level = state.copiesLevel;
  if (level >= copies.max) return `<div class="pool-note">${copies.maxedMessage}</div>`;

  const banner = copiesBanner(game, copies);
  const bannerState = state.banners[banner.id]!;
  const mechanic = mechanicOf(banner);
  const availablePulls = ticketCount(banner, state) + Math.floor(poolValue(game, state) / game.pullCost);

  const freshCopy = mechanic.freshCopyDistribution(banner);
  let running = mechanic.nextCopyDistribution(banner, bannerState);

  const rows: string[] = [];
  for (let target = Math.max(level + 1, 0); target <= copies.max; target++) {
    if (rows.length > 0) running = convolve(running, freshCopy);
    const cdf = cumulativeFrom(running);
    const chance = chanceAt(cdf, availablePulls);
    const status = chanceStatus(chance);
    rows.push(`
        <tr>
          <td>${copies.targetLabel(target)}</td>
          <td class="sequence-number">${target - level}</td>
          <td class="sequence-number ${status.className}">${status.icon} ${formatChance(chance)}</td>
          <td class="sequence-number">${pullsForConfidence(cdf, PRIMARY_CONFIDENCE)}</td>
          <td class="sequence-number">${pullsForConfidence(cdf, SECONDARY_CONFIDENCE)}</td>
        </tr>
      `);
  }

  const note = mechanic.stateNote(bannerState);
  const tooltip = game.texts.estimateTooltip;
  const ticketLabel = game.currencies.find((c) => c.key === banner.ticketKey)?.label;
  const resources = [...poolLabels(game), ...(ticketLabel ? [ticketLabel] : [])].join(" + ");
  const noun = banner.itemNoun;

  return `
      <div>Available pulls: ${availablePulls} — first copy continues from pity ${bannerState.pity}/${banner.curve.hardPity}${note ? ` (${note})` : ""}</div>
      <table class="history-table sequence-table">
        <thead>
          <tr>
            <th>Target</th>
            <th class="sequence-number">Copies</th>
            <th class="sequence-number">Chance with your currency</th>
            <th class="sequence-number" title="${tooltip}">Pulls (90%)</th>
            <th class="sequence-number" title="${tooltip}">Pulls (50%)</th>
          </tr>
        </thead>
        <tbody>${rows.join("")}</tbody>
      </table>
      <div class="pool-note">${game.texts.copiesEstimateNote}</div>
      <div class="pool-note">Assumes every ${noun}-usable resource (${resources}) goes into this one ${noun}, and ignores how long a banner actually runs — the higher ${copies.levelsName} are arithmetic, not a plan.</div>
    `;
}

export function render(game: GameDefinition, state: GameState): void {
  if (game.copies) byId("copies-summary").innerHTML = renderSummary(game, game.copies, state);
}
