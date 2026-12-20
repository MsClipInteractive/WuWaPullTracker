// Sequence Node (Resonance Chain) estimates for the character banner.
//
// Character banner only: a weapon has no Resonance Chain, and the weapon banner
// has no 50/50 to model.
import { HARD_PITY, PRIMARY_CONFIDENCE, PULL_COST, SECONDARY_CONFIDENCE, SOFT_PITY_START } from "./constants";
import { byId } from "./dom";
import {
  APPROX_TITLE,
  chanceAt,
  chanceStatus,
  characterCopyDistribution,
  convolve,
  cumulativeFrom,
  formatChance,
  pullsForConfidence,
} from "./gacha";
import type { AppState } from "./state";

// Highest Sequence a character can reach. S6 needs 7 copies in total
// (one for the character itself, one per node).
export const MAX_SEQUENCE = 6;

function targetLabel(target: number): string {
  return target === 0 ? "S0 (character)" : `S${target}`;
}

export function syncInputs(state: AppState): void {
  byId<HTMLSelectElement>("sequence-owned-select").value = String(state.character.sequenceLevel);
}

export function readInputsInto(state: AppState): void {
  state.character.sequenceLevel = Number(byId<HTMLSelectElement>("sequence-owned-select").value);
}

export function renderSummary(state: AppState): string {
  const level = state.character.sequenceLevel;

  if (level >= MAX_SEQUENCE) {
    return `<div class="pool-note">S6 is the highest Sequence — nothing left to pull for.</div>`;
  }

  const pool = state.currency.astrite + state.currency.lunite;
  const availablePulls = state.currency.radiantTide + Math.floor(pool / PULL_COST);

  // The first copy continues the banner state the tracker already knows about;
  // every copy after it starts over at pity 0 with a live 50/50, because
  // landing the rate-up character both resets pity and consumes the guarantee.
  const freshCopy = characterCopyDistribution(0, false);
  let running = characterCopyDistribution(state.character.pity, state.character.guaranteed);

  const rows: string[] = [];
  for (let target = Math.max(level + 1, 0); target <= MAX_SEQUENCE; target++) {
    if (rows.length > 0) running = convolve(running, freshCopy);
    const cdf = cumulativeFrom(running);
    const chance = chanceAt(cdf, availablePulls);
    const status = chanceStatus(chance);
    rows.push(`
        <tr>
          <td>${targetLabel(target)}</td>
          <td class="sequence-number">${target - level}</td>
          <td class="sequence-number ${status.className}">${status.icon} ${formatChance(chance)}</td>
          <td class="sequence-number">${pullsForConfidence(cdf, PRIMARY_CONFIDENCE)}</td>
          <td class="sequence-number">${pullsForConfidence(cdf, SECONDARY_CONFIDENCE)}</td>
        </tr>
      `);
  }

  const guaranteeNote = state.character.guaranteed ? "guaranteed" : "50/50 live";

  return `
      <div>Available pulls: ${availablePulls} — first copy continues from pity ${state.character.pity}/${HARD_PITY} (${guaranteeNote})</div>
      <table class="history-table sequence-table">
        <thead>
          <tr>
            <th>Target</th>
            <th class="sequence-number">Copies</th>
            <th class="sequence-number">Chance with your currency</th>
            <th class="sequence-number" title="${APPROX_TITLE}">Pulls (90%)</th>
            <th class="sequence-number" title="${APPROX_TITLE}">Pulls (50%)</th>
          </tr>
        </thead>
        <tbody>${rows.join("")}</tbody>
      </table>
      <div class="pool-note">Every figure uses the same community-estimated soft-pity curve (pity ${SOFT_PITY_START}–${HARD_PITY}) as the blocks above — an estimate, not a guarantee.</div>
      <div class="pool-note">Assumes every character-usable resource (Astrite + Lunite + Radiant Tide) goes into this one character, and ignores how long a banner actually runs — the higher Sequences are arithmetic, not a plan.</div>
    `;
}

export function render(state: AppState): void {
  byId("sequence-summary").innerHTML = renderSummary(state);
}
