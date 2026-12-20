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
  const label = `90% chance (Pity ${bannerState.pity}/${banner.curve.hardPity})${mechanicOf(banner).figureNote(bannerState)}`;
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

// Pool pulls needed to cover every given banner at once: each ticket currency
// is spent first (once, even if banners share it), only the rest comes out of
// the shared pool.
export function poolPullsNeeded(banners: BannerDefinition[], state: GameState, confidence: number): number {
  const neededPerTicket = new Map<string | undefined, number>();
  for (const b of banners) {
    neededPerTicket.set(b.ticketKey, (neededPerTicket.get(b.ticketKey) ?? 0) + pullsNeeded(b, state, confidence));
  }
  let total = 0;
  for (const [ticketKey, needed] of neededPerTicket) {
    const tickets = ticketKey ? (state.currency[ticketKey] ?? 0) : 0;
    total += Math.max(needed - tickets, 0);
  }
  return total;
}

function combinedBlock(game: GameDefinition, banners: BannerDefinition[], state: GameState, poolPulls: number, pool: number): string {
  const poolNeeded = (confidence: number) => poolPullsNeeded(banners, state, confidence);
  const all = banners.length === 2 ? "both" : "all";

  return `
      <div class="summary-block">
        <div class="summary-title">${banners.map((b) => b.shortName).join(" + ")} Banner (combined)</div>
        <div>Shared ${poolLabels(game).join("/")} pool: ${poolPulls} pulls</div>
        <div class="summary-row">
          ${figureGroup(game, `90% chance for ${all}`, poolNeeded(PRIMARY_CONFIDENCE), pool, false)}
          ${figureGroup(game, `50% chance for ${all}`, poolNeeded(SECONDARY_CONFIDENCE), pool, true)}
        </div>
      </div>
    `;
}

// Summary of the limited banners (plus their combined block).
export function renderSummary(game: GameDefinition, state: GameState): string {
  const pool = poolValue(game, state);
  const poolPulls = Math.floor(pool / game.pullCost);
  const limited = game.banners.filter((b) => b.group === "limited");

  return `
      ${limited.map((b) => bannerBlock(game, b, state, poolPulls, pool)).join("")}
      ${limited.length > 1 ? combinedBlock(game, limited, state, poolPulls, pool) : ""}
      <div class="pool-note">${poolLabels(game).join(" + ")} (${pool}) combine into ${poolPulls} pulls and are shared between all calculations above, not counted twice.</div>
      <div class="pool-note">${game.texts.estimateNote}</div>
    `;
}

// Summary of the standard banners, each on its own: they are usually pulled
// with leftover tickets rather than planned together with the limited ones.
export function renderStandardSummary(game: GameDefinition, state: GameState): string {
  const pool = poolValue(game, state);
  const poolPulls = Math.floor(pool / game.pullCost);
  const standard = game.banners.filter((b) => b.group === "standard");
  const tickets = [...new Set(standard.map((b) => b.ticketKey).filter((k): k is string => !!k))];
  const shared = tickets.filter((k) => standard.filter((b) => b.ticketKey === k).length > 1);
  const sharedLabels = shared.map((k) => game.currencies.find((c) => c.key === k)?.label ?? k);

  return `
      <h2>Standard Banners</h2>
      ${standard.map((b) => bannerBlock(game, b, state, poolPulls, pool)).join("")}
      ${sharedLabels.length > 0 ? `<div class="pool-note">${sharedLabels.join(", ")} ${sharedLabels.length === 1 ? "is" : "are"} shared between the standard banners; each block above counts all of it.</div>` : ""}
    `;
}

export function render(game: GameDefinition, state: GameState): void {
  byId("currency-summary").innerHTML = renderSummary(game, state);
  const hasStandard = game.banners.some((b) => b.group === "standard");
  const standardEl = byId("standard-summary");
  standardEl.classList.toggle("hidden", !hasStandard);
  standardEl.innerHTML = hasStandard ? renderStandardSummary(game, state) : "";
}
