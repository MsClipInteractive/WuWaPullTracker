import { describe, expect, it } from "vitest";
import { plainDistribution } from "../src/core/distribution";
import { GAMES } from "../src/games";

// Consistency checks every game definition must pass.
describe.each(GAMES.map((g) => [g.name, g] as const))("%s definition", (_, game) => {
  it("has unique ids and storage keys across games", () => {
    expect(new Set(GAMES.map((g) => g.id)).size).toBe(GAMES.length);
    expect(new Set(GAMES.map((g) => g.storageKey)).size).toBe(GAMES.length);
    expect(new Set(game.banners.map((b) => b.id)).size).toBe(game.banners.length);
    expect(new Set(game.currencies.map((c) => c.key)).size).toBe(game.currencies.length);
  });

  it("only references ticket currencies it defines", () => {
    const tickets = game.currencies.filter((c) => c.role === "ticket").map((c) => c.key);
    for (const b of game.banners) {
      if (b.ticketKey) expect(tickets).toContain(b.ticketKey);
    }
    expect(game.currencies.some((c) => c.role === "pool")).toBe(true);
  });

  it("has curves that are probabilities and reach 100% at hard pity", () => {
    for (const b of game.banners) {
      for (let n = 1; n < b.curve.hardPity; n++) {
        const p = b.curve.probabilityAt(n);
        expect(p, `${b.id} pull ${n}`).toBeGreaterThan(0);
        expect(p, `${b.id} pull ${n}`).toBeLessThan(1);
        expect(p, `${b.id} pull ${n}`).toBeGreaterThanOrEqual(b.curve.probabilityAt(n - 1 || 1));
      }
      expect(b.curve.probabilityAt(b.curve.hardPity)).toBe(1);
      const total = plainDistribution(b.curve, 0).reduce((a, c) => a + c, 0);
      expect(total).toBeCloseTo(1, 12);
    }
  });

  it("has its copies system on an existing limited banner", () => {
    if (!game.copies) return;
    const banner = game.banners.find((b) => b.id === game.copies!.bannerId);
    expect(banner?.group).toBe("limited");
  });
});
