# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Instructions

### Language
- The official language for all code, comments, identifiers, and documentation is **English**.
- Always write code, inline comments, XML doc comments, and commit messages in English, even when the request is written in German (or any other language).
- Responses to the user in chat should still match the language they write in.

## What this is

A single-page gacha-pull tracker for Wuthering Waves (a second game, Silver Palace, is planned). Vanilla TypeScript, no UI framework, built with Vite and tested with Vitest. Everything runs client-side and persists to `localStorage`; there is no server. Hosted on GitHub Pages: `.github/workflows/deploy.yml` runs the tests, builds `dist/` and deploys it on every push to `main` (the repository's Pages source must be set to "GitHub Actions").

The app can no longer be opened by double-clicking `index.html` — the TypeScript has to be built or served by Vite first.

## Commands

- `npm install` — once, after cloning.
- `npm run dev` — local dev server with hot reload.
- `npm test` — run the Vitest suite once (`npm run test:watch` to keep it running).
- `npm run typecheck` — `tsc --noEmit` only.
- `npm run build` — typecheck, then build the static site into `dist/`. `npm run preview` serves that build locally.

Beyond the tests, verify UI changes in the browser via `npm run dev`: add pulls, log a character/weapon, check the currency tab, reload to confirm `localStorage` persistence, use Export/Import.

## Architecture

**ES modules under `src/`, one entry point.** `index.html` loads only `src/main.ts` (`<script type="module">`), which imports everything else, including `css/styles.css`. `vite.config.ts` sets `base: "./"` so the build works under any GitHub Pages sub-path without hard-coding the repository name.

- `src/constants.ts` — the gacha number constants (see below).
- `src/state.ts` — state types, `localStorage` load/save, export/import.
- `src/gacha.ts` — the pure probability math (no DOM): soft-pity curve, pull-count distributions, convolution, confidence lookups.
- `src/character.ts`, `src/weapon.ts` — banner mechanics plus their DOM rendering.
- `src/currency.ts`, `src/sequence.ts` — the Currency tab's summary blocks and Sequence Node table.
- `src/main.ts` — wiring: event listeners, the single in-memory `state`, `persistAndRender()`.
- `src/dom.ts` — `byId()`, which throws on a missing element instead of returning `null`.

Keep logic testable: anything that computes something (mechanics, math, stats text, the Currency tab's HTML via `renderSummary()`) is a function of the state with no DOM access; the `render()`/`syncInputs()`/`readInputsInto()` functions are thin DOM wrappers around it.

**Tests live in `tests/`.** `tests/fixtures/legacy-golden.json` and `legacy-render.json` were captured from the original pre-TypeScript JavaScript and pin the port to its exact numbers and Currency-tab HTML; if you intentionally change the math or that HTML, regenerate or update those fixtures deliberately rather than loosening the tests. `tests/fixtures/legacy-export.json` has the shape of an export from the original app — imports of that format must keep working.

**Single state object, persisted as one localStorage blob.** `src/state.ts` owns the shape of the entire app state (`AppState`) and the `wuwaPullTracker` localStorage key:

```ts
{
  currency: { astrite, lunite, radiantTide, forgingTide },
  character: { pity, guaranteed, sequenceLevel, history: [{ id, date, name, pulls, result }] }, // result: "win" | "lost" | "guaranteed"
  weapon:    { pity, history: [{ id, date, name, pulls }] }
}
```

`loadState()`/`saveState()` handle the localStorage round-trip (both take an optional `Storage` so tests can pass an in-memory one), and `normalizeState()` merges any parsed save against `defaultState()` so older/partial saves don't crash newer code. `exportState()`/`importState()` handle the JSON file backup/restore (`parseImport()` is the testable core). `src/main.ts` holds the single in-memory `state` object and is the only place that calls `saveState()` — after every mutation it calls a shared `persistAndRender()` that saves and re-renders all tabs (character, weapon, currency all read from the same `state`, so any mutation in one can affect what the others display).

**Pity/guarantee mechanics live in `character.ts` and `weapon.ts`, not in the UI wiring.** Each banner type keeps a running `pity` counter that increases via "Add pulls" (pulls made before the next character/weapon is known) and resets to 0 when a character/weapon is logged. The "Pulls" field on the "Log character"/"Log weapon" form is *not* the total — it's the additional pulls made on top of the existing pity; `addCharacter()`/`addWeapon()` compute the stored `pulls` as `pity + additionalPulls` before resetting `pity` to 0, and the form shows the current pity value inline as a hint so the user knows what gets added. The character banner additionally tracks a `guaranteed` flag (WuWa's 50/50 mechanic): losing a 50/50 sets `guaranteed = true`, and the next character log is then forced to `result: "guaranteed"` regardless of the (hidden) result select. The weapon banner has no 50/50 concept at all — don't add one without being asked.

Note on terminology: "banner" refers to the whole gacha banner/pity system (as in the "Character Banner"/"Weapon Banner" tabs and the confidence-figure labels in `currency.ts`), never to a single logged pull — each entry in `character.history`/`weapon.history` is "a character" or "a weapon", not "a banner".

**Currency math is centralized in `currency.ts`, the probability math it rests on in `gacha.ts`.** The gacha number constants live in `src/constants.ts` (single source of truth, read by `gacha.ts`, `currency.ts`, `sequence.ts` and by the `X / HARD_PITY` pity displays in `character.ts`/`weapon.ts`): `PULL_COST = 160` (Astrite/Lunite per pull), `SOFT_PITY_START = 66` (first pull with a raised 5-star rate), `HARD_PITY = 79` (pull where the community curve hits 100%), plus the two confidence tiers every "pulls needed" figure is quoted at, `PRIMARY_CONFIDENCE = 0.9` and `SECONDARY_CONFIDENCE = 0.5`. The static `0 / …` placeholders in `index.html` are filled in by the first render. Astrite and Lunite are treated as one shared pool (`astrite + lunite`) usable for either banner type — Radiant Tide is character-only, Forging Tide is weapon-only.

Rather than a single hard-pity "guaranteed" number (hard pity is rarely actually reached), each banner block shows two statistics-based pull estimates: a 90%-confidence figure (`PRIMARY_CONFIDENCE`) and a 50%-confidence figure (`SECONDARY_CONFIDENCE`), computed by `pullsForPlainConfidence`/`pullsForCharacterConfidence` — thin wrappers that look the confidence up in the CDF of a `gacha.ts` distribution — against a per-pull 5-star probability curve (`fiveStarProbabilityAtPull`). That curve is a **community-estimated stepped approximation** of WuWa's soft-pity ramp (pity 66–79), taken from a large-sample analysis of player convenes (wutheringtools.com): +4%/pull across pulls 66–70, +8%/pull across 71–75, +10%/pull across 76–78, 100% at pull 79. Only the 0.8% base rate and the in-game hard guarantee are officially confirmed by Kuro Games (Kuro states 80 convenes in-game; the community data resolves to 100% one pull earlier, at 79, which is what `HARD_PITY` and the pity-counter displays use), the shape in between is not, so don't present it as exact. `characterCopyDistribution` additionally simulates the character banner's 50/50 (losing it resets pity to 0 and forces a guaranteed second cycle) as probability-mass cohorts stepped pull-by-pull; the weapon banner has no such branching and uses the plain `fiveStarPullDistribution`.

**Sequence Node estimates live in `sequence.ts` and are character-only.** `gacha.ts` exports pull-count *distributions* (`dist[k]` = probability that exactly `k` pulls are needed) rather than only confidence lookups, because chasing Sequence Nodes means chasing several copies: S6 needs 7 copies in total, and the pulls for copies made back to back add up, so the distribution for N copies is the single-copy distribution convolved N times (`convolve`). Only the first copy continues the tracked banner state — every copy after it restarts at pity 0 with a live 50/50, because landing the rate-up character both resets pity and consumes the guarantee. Both distributions are exact rather than capped: hard pity bounds one copy at `HARD_PITY * 2` pulls (lose the 50/50 at hard pity, then hit hard pity again), so they sum to 1 and no loop-safety cap is needed. The Currency tab's table shows, per Sequence level above the one the user owns (`state.character.sequenceLevel`, `-1` = not owned), the direct chance that the currency on hand covers it plus the 90%/50% pull figures; the chance is colour-coded against the same two confidence tiers. Weapons have no Resonance Chain — don't add one.

Shortfalls (`shortfallLine`) are computed in exact Astrite-equivalent value (`neededPulls * PULL_COST` vs. available Astrite/Lunite/Tide converted to the same unit) rather than in floored whole-pull counts, so partial progress toward the next pull isn't rounded away. The shared `figureGroup` helper renders one figure (label + value + ✅/❌ status) at a time; both figures in a block sit in a two-column CSS grid (`.summary-row` in `styles.css`) so the same column lines up across all three blocks (Character/Weapon/Combined) — reuse `figureGroup` and that grid for any future confidence tier instead of duplicating the markup.
