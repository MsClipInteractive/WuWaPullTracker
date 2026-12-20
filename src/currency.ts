// Currency tab: inputs plus the "pulls needed" summary blocks. The pull-count
// distributions and the soft-pity curve they are built on live in gacha.ts.
import { HARD_PITY, PRIMARY_CONFIDENCE, PULL_COST, SECONDARY_CONFIDENCE, SOFT_PITY_START } from "./constants";
import { byId } from "./dom";
import { APPROX_TITLE, pullsForCharacterConfidence, pullsForPlainConfidence } from "./gacha";
import type { AppState } from "./state";

const INPUTS = {
  astrite: "currency-astrite",
  lunite: "currency-lunite",
  radiantTide: "currency-radiant-tide",
  forgingTide: "currency-forging-tide",
} as const satisfies Record<keyof AppState["currency"], string>;

export const INPUT_IDS: readonly string[] = Object.values(INPUTS);

export function syncInputs(state: AppState): void {
  for (const [key, id] of Object.entries(INPUTS) as [keyof AppState["currency"], string][]) {
    byId<HTMLInputElement>(id).value = String(state.currency[key]);
  }
}

export function readInputsInto(state: AppState): void {
  for (const [key, id] of Object.entries(INPUTS) as [keyof AppState["currency"], string][]) {
    state.currency[key] = Number(byId<HTMLInputElement>(id).value) || 0;
  }
}

function shortfallLine(missingAstrite: number): string {
  const missingPulls = Math.ceil(missingAstrite / PULL_COST);
  return `❌ Missing ${missingAstrite} Astrite (${missingPulls} pulls)`;
}

// `dim` only controls visual hierarchy (secondary figure looks lighter);
// both figures rely on the same approximated soft-pity curve, so both
// always carry the disclaimer tooltip.
// `availableValue` is in Astrite-equivalent units (raw Astrite/Lunite plus
// any dedicated Tide currency converted at PULL_COST), so the shortfall is
// computed against the exact currency on hand instead of against a
// pull count that's already been floored down and loses partial progress
// toward the next pull.
function figureGroup(label: string, neededPulls: number, availableValue: number, dim: boolean): string {
  const neededValue = neededPulls * PULL_COST;
  const enough = availableValue >= neededValue;
  const dimClass = dim ? " summary-figure-approx" : "";
  return `
      <div class="summary-figure-group">
        <div class="summary-figure-label${dimClass}" title="${APPROX_TITLE}">${label}:</div>
        <div class="summary-figure${dimClass}">${neededPulls}</div>
        <div class="${enough ? "summary-ok" : "summary-bad"}">
          ${enough ? "✅ Enough" : shortfallLine(neededValue - availableValue)}
        </div>
      </div>
    `;
}

function guaranteeBlock(
  title: string,
  availablePulls: number,
  availableValue: number,
  pity: number,
  needed: number,
  statNeeded: number,
  isGuaranteed?: boolean,
): string {
  const worstCaseNote = isGuaranteed === false ? ` (incl. 50/50)` : "";
  return `
      <div class="summary-block">
        <div class="summary-title">${title}</div>
        <div>Available pulls: ${availablePulls}</div>
        <div class="summary-row">
          ${figureGroup(`90% chance (Pity ${pity}/${HARD_PITY})${worstCaseNote}`, needed, availableValue, false)}
          ${figureGroup("50% chance", statNeeded, availableValue, true)}
        </div>
      </div>
    `;
}

function combinedBlock(
  state: AppState,
  pool: number,
  poolPulls: number,
  characterNeeded: number,
  weaponNeeded: number,
  statCharacterNeeded: number,
  statWeaponNeeded: number,
): string {
  const leftoverCharacter = Math.max(characterNeeded - state.currency.radiantTide, 0);
  const leftoverWeapon = Math.max(weaponNeeded - state.currency.forgingTide, 0);
  const totalPoolNeeded = leftoverCharacter + leftoverWeapon;

  const statLeftoverCharacter = Math.max(statCharacterNeeded - state.currency.radiantTide, 0);
  const statLeftoverWeapon = Math.max(statWeaponNeeded - state.currency.forgingTide, 0);
  const statTotalPoolNeeded = statLeftoverCharacter + statLeftoverWeapon;

  return `
      <div class="summary-block">
        <div class="summary-title">Character + Weapon Banner (combined)</div>
        <div>Shared Astrite/Lunite pool: ${poolPulls} pulls</div>
        <div class="summary-row">
          ${figureGroup("90% chance for both", totalPoolNeeded, pool, false)}
          ${figureGroup("50% chance for both", statTotalPoolNeeded, pool, true)}
        </div>
      </div>
    `;
}

export function renderSummary(state: AppState): string {
  const pool = state.currency.astrite + state.currency.lunite;
  const poolPulls = Math.floor(pool / PULL_COST);
  const availableCharacterPulls = state.currency.radiantTide + poolPulls;
  const availableWeaponPulls = state.currency.forgingTide + poolPulls;
  const availableCharacterValue = state.currency.radiantTide * PULL_COST + pool;
  const availableWeaponValue = state.currency.forgingTide * PULL_COST + pool;

  const characterNeeded = pullsForCharacterConfidence(state.character.pity, state.character.guaranteed, PRIMARY_CONFIDENCE);
  const weaponNeeded = pullsForPlainConfidence(state.weapon.pity, PRIMARY_CONFIDENCE);

  const statCharacterNeeded = pullsForCharacterConfidence(state.character.pity, state.character.guaranteed, SECONDARY_CONFIDENCE);
  const statWeaponNeeded = pullsForPlainConfidence(state.weapon.pity, SECONDARY_CONFIDENCE);

  return `
      ${guaranteeBlock("Character Banner", availableCharacterPulls, availableCharacterValue, state.character.pity, characterNeeded, statCharacterNeeded, state.character.guaranteed)}
      ${guaranteeBlock("Weapon Banner", availableWeaponPulls, availableWeaponValue, state.weapon.pity, weaponNeeded, statWeaponNeeded)}
      ${combinedBlock(state, pool, poolPulls, characterNeeded, weaponNeeded, statCharacterNeeded, statWeaponNeeded)}
      <div class="pool-note">Astrite + Lunite (${pool}) combine into ${poolPulls} pulls and are shared between all calculations above, not counted twice.</div>
      <div class="pool-note">Both "90% chance" and "50% chance" figures use a community-estimated approximation of the soft-pity ramp (pity ${SOFT_PITY_START}–${HARD_PITY}) since Kuro Games has not published the exact curve — treat them as estimates, not guarantees.</div>
    `;
}

export function render(state: AppState): void {
  byId("currency-summary").innerHTML = renderSummary(state);
}
