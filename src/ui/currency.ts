// Currency tab: inputs plus the "pulls needed" summary blocks, one per banner
// and a combined one when the game has several banners sharing the pool.
import { PRIMARY_CONFIDENCE, SECONDARY_CONFIDENCE } from "../core/confidence";
import { cumulativeFrom, pullsForConfidence } from "../core/distribution";
import { mechanicOf } from "../core/mechanics";
import type { BannerDefinition, GameDefinition, GameState } from "../core/types";
import { byId, kebab } from "./dom";

export function inputId(key: string): string {
  return `currency-${kebab(key)}`;
}

export function poolLabels(game: GameDefinition): string[] {
  return game.currencies.filter((c) => c.role === "pool").map((c) => c.label);
}

export function poolValue(game: GameDefinition, state: GameState): number {
  return game.currencies.filter((c) => c.role === "pool").reduce((sum, c) => sum + (state.currency[c.key] ?? 0), 0);
}

export function ticketCount(banner: BannerDefinition, state: GameState): number {
  return banner.ticketKey ? (state.currency[banner.ticketKey] ?? 0) : 0;
}

export function mount(game: GameDefinition): void {
  byId("currency-form").innerHTML = `
      <h2>Current currency</h2>
      ${game.currencies
        .map(
          (c) => `
      <div class="form-row">
        <label for="${inputId(c.key)}">${c.label}</label>
        <input id="${inputId(c.key)}" type="number" min="0" step="1">
      </div>`,
        )
        .join("")}
    `;
}

export function syncInputs(game: GameDefinition, state: GameState): void {
  for (const c of game.currencies) {
    byId<HTMLInputElement>(inputId(c.key)).value = String(state.currency[c.key] ?? 0);
  }
}

export function readInputsInto(game: GameDefinition, state: GameState): void {
  for (const c of game.currencies) {
    state.currency[c.key] = Number(byId<HTMLInputElement>(inputId(c.key)).value) || 0;
  }
}

// Pulls needed for the next featured item of `banner` at `confidence`.
export function pullsNeeded(banner: BannerDefinition, state: GameState, confidence: number): number {
  const dist = mechanicOf(banner).nextCopyDistribution(banner, state.banners[banner.id]!);
  return pullsForConfidence(cumulativeFrom(dist), confidence);
}

// `dim` only controls visual hierarchy (secondary figure looks lighter);
// both figures rely on the same approximated curve, so both always carry the
// disclaimer tooltip.
// `availableValue` is in pool-currency units (raw pool plus any ticket
// currency converted at pullCost), so the shortfall is computed against the
// exact currency on hand instead of against a pull count that's already been
// floored down and loses partial progress toward the next pull.
function figureGroup(game: GameDefinition, label: string, neededPulls: number, availableValue: number, dim: boolean): string {
  const neededValue = neededPulls * game.pullCost;
  const enough = availableValue >= neededValue;
  const dimClass = dim ? " summary-figure-approx" : "";
  const missing = neededValue - availableValue;
  const shortfall = `❌ Missing ${missing} ${game.poolUnit} (${Math.ceil(missing / game.pullCost)} pulls)`;
  return `
      <div class="summary-figure-group">
        <div class="summary-figure-label${dimClass}" title="${game.texts.estimateTooltip}">${label}:</div>
        <div class="summary-figure${dimClass}">${neededPulls}</div>
        <div class="${enough ? "summary-ok" : "summary-bad"}">
          ${enough ? "✅ Enough" : shortfall}
        </div>
      </div>
    `;
}

function bannerBlock(game: GameDefinition, banner: BannerDefinition, state: GameState, poolPulls: number, pool: number): string {
  const bannerState = state.banners[banner.id]!;
  const tickets = ticketCount(banner, state);
  const availableValue = tickets * game.pullCost + pool;
  const worstCaseNote = mechanicOf(banner).hasFiftyFifty && !bannerState.guaranteed ? ` (incl. 50/50)` : "";
  const label = `90% chance (Pity ${bannerState.pity}/${banner.curve.hardPity})${worstCaseNote}`;
  return `
      <div class="summary-block">
        <div class="summary-title">${banner.shortName} Banner</div>
        <div>Available pulls: ${tickets + poolPulls}</div>
        <div class="summary-row">
          ${figureGroup(game, label, pullsNeeded(banner, state, PRIMARY_CONFIDENCE), availableValue, false)}
          ${figureGroup(game, "50% chance", pullsNeeded(banner, state, SECONDARY_CONFIDENCE), availableValue, true)}
        </div>
      </div>
    `;
}

// Pool pulls needed to cover every banner at once: each banner first spends
// its own tickets, only the rest comes out of the shared pool.
function combinedBlock(game: GameDefinition, state: GameState, poolPulls: number, pool: number): string {
  const poolNeeded = (confidence: number) =>
    game.banners.reduce((sum, b) => sum + Math.max(pullsNeeded(b, state, confidence) - ticketCount(b, state), 0), 0);
  const all = game.banners.length === 2 ? "both" : "all";

  return `
      <div class="summary-block">
        <div class="summary-title">${game.banners.map((b) => b.shortName).join(" + ")} Banner (combined)</div>
        <div>Shared ${poolLabels(game).join("/")} pool: ${poolPulls} pulls</div>
        <div class="summary-row">
          ${figureGroup(game, `90% chance for ${all}`, poolNeeded(PRIMARY_CONFIDENCE), pool, false)}
          ${figureGroup(game, `50% chance for ${all}`, poolNeeded(SECONDARY_CONFIDENCE), pool, true)}
        </div>
      </div>
    `;
}

export function renderSummary(game: GameDefinition, state: GameState): string {
  const pool = poolValue(game, state);
  const poolPulls = Math.floor(pool / game.pullCost);

  return `
      ${game.banners.map((b) => bannerBlock(game, b, state, poolPulls, pool)).join("")}
      ${game.banners.length > 1 ? combinedBlock(game, state, poolPulls, pool) : ""}
      <div class="pool-note">${poolLabels(game).join(" + ")} (${pool}) combine into ${poolPulls} pulls and are shared between all calculations above, not counted twice.</div>
      <div class="pool-note">${game.texts.estimateNote}</div>
    `;
}

export function render(game: GameDefinition, state: GameState): void {
  byId("currency-summary").innerHTML = renderSummary(game, state);
}
