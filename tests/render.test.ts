import { describe, expect, it } from "vitest";
import { renderSummary as renderCurrency } from "../src/currency";
import { renderSummary as renderSequence } from "../src/sequence";
import { normalizeState } from "../src/state";
import cases from "./fixtures/legacy-render.json";

// HTML of the Currency tab as the pre-TypeScript app rendered it, for a spread
// of states (whitespace-normalised, since only the indentation may differ).
const norm = (s: string) => s.replace(/\s+/g, " ").trim();

describe("Currency tab renders exactly like the legacy app", () => {
  it.each(cases.map((c, i) => [i, c] as const))("case %i", (_, c) => {
    const state = normalizeState(c.state);
    expect(norm(renderCurrency(state))).toBe(c.currency);
    expect(norm(renderSequence(state))).toBe(c.sequence);
  });
});
