import { describe, expect, it } from "vitest";
import { normalizeState } from "../src/core/state";
import { wuwa } from "../src/games/wuwa";
import { renderSummary as renderCopies } from "../src/ui/copies";
import { renderSummary as renderCurrency } from "../src/ui/currency";
import cases from "./fixtures/legacy-render.json";

// HTML of the Currency tab as the original pre-TypeScript app rendered it, for
// a spread of states given in the legacy save format (whitespace-normalised,
// since only the indentation may differ).
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

describe("WuWa Currency tab renders exactly like the legacy app", () => {
  it.each(cases.map((c, i) => [i, c] as const))("case %i", (_, c) => {
    const state = normalizeState(wuwa, c.state);
    expect(norm(renderCurrency(wuwa, state))).toBe(c.currency);
    expect(norm(renderCopies(wuwa, wuwa.copies!, state))).toBe(c.sequence);
  });
});
