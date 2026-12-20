// Banner state changes shared by every game. The pity counter grows via
// "Add pulls" (pulls made before the next item is known); what a logged item
// does to it is up to the banner's mechanic.
import { mechanicOf } from "./mechanics";
import type { BannerDefinition, BannerState, PullEntry, PullResult } from "./types";

function genId(banner: BannerDefinition): string {
  return `${banner.id.charAt(0)}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addPulls(state: BannerState, amount: number): void {
  state.pity += amount;
  state.pullsSinceLastLog += amount;
}

// `additionalPulls` is on top of the current pity, not the total.
export function logItem(
  banner: BannerDefinition,
  state: BannerState,
  name: string,
  additionalPulls: number,
  chosenResult?: PullResult,
  date = today(),
): void {
  const entry: PullEntry = { id: genId(banner), date, name, pulls: state.pullsSinceLastLog + additionalPulls };
  const result = mechanicOf(banner).log(state, additionalPulls, chosenResult);
  if (result !== undefined) entry.result = result;
  state.history.unshift(entry);
  state.pullsSinceLastLog = 0;
}

// Pulls ever made on this banner, logged or not (for milestones).
export function totalPulls(state: BannerState): number {
  return state.history.reduce((sum, b) => sum + b.pulls, 0) + state.pullsSinceLastLog;
}

export function deleteEntry(state: BannerState, id: string): void {
  state.history = state.history.filter((b) => b.id !== id);
}

export function statsText(banner: BannerDefinition, history: PullEntry[]): string {
  const noun = banner.itemNoun;
  if (history.length === 0) return `No ${noun}s logged yet.`;
  const totalPulls = history.reduce((sum, b) => sum + b.pulls, 0);
  const avgPulls = (totalPulls / history.length).toFixed(1);
  const parts = [
    `${history.length} ${noun}${history.length === 1 ? "" : "s"} logged`,
    `avg ${avgPulls} pulls`,
    ...mechanicOf(banner).extraStats(history, totalPulls),
  ];
  return parts.join(" · ");
}
