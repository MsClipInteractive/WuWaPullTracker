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

**ES modules under `src/`, one entry point.** `index.html` is only the page skeleton and loads `src/main.ts` (`<script type="module">`), which imports everything else, including `css/styles.css`. `vite.config.ts` sets `base: "./"` so the build works under any GitHub Pages sub-path without hard-coding the repository name.

**Game-independent core, one definition per game.** Nothing outside `src/games/` mentions a game by name:

- `src/core/types.ts` — the contract: `GameDefinition` (currencies, banners, copies system, texts, storage key, optional legacy migration), `BannerDefinition`, `GameState`.
- `src/core/distribution.ts` — pure probability math over a `PityCurve` (`{ hardPity, probabilityAt(n) }`): `plainDistribution`, `fiftyFiftyGuaranteeDistribution`, `convolve`, CDF/confidence lookups, `expectedPulls`.
- `src/core/mechanics.ts` — one `Mechanic` per `MechanicId` (how logging works, which distribution describes the next featured copy, extra stats). A banner picks its mechanic in the game definition; a new banner rule means a new mechanic here, not `if (game === …)` anywhere.
- `src/core/banner.ts` — shared banner state changes (`addPulls`, `logItem`, `deleteEntry`, `statsText`).
- `src/core/state.ts` — versioned per-game state: defaults, normalisation, `localStorage`, export/import.
- `src/core/confidence.ts` — the two confidence tiers and chance formatting.
- `src/games/<game>.ts` — a game's numbers, names, curve and texts; `src/games/index.ts` registers it (first entry = default).
- `src/ui/` — generates the game-specific markup from the definition (`mount()`), renders it (`render()`), and syncs inputs. `renderSummary()` functions return HTML strings without touching the DOM so they can be tested directly.
- `src/main.ts` — wiring: the active game, the single in-memory `state`, event listeners, `persistAndRender()`.

**Tests live in `tests/`.** `tests/fixtures/legacy-golden.json` and `legacy-render.json` were captured from the original pre-TypeScript JavaScript and pin the core plus the WuWa definition to its exact numbers and Currency-tab HTML; if you intentionally change the WuWa math or that HTML, update those fixtures deliberately rather than loosening the tests. `tests/fixtures/legacy-export.json` has the shape of an export from the original app — it must keep importing.

**State: one versioned blob per game.** Each game's state lives under its own `storageKey` (WuWa keeps the original `wuwaPullTracker`):

```ts
{
  version: 2,
  game: "wuwa",
  currency: { astrite, lunite, radiantTide, forgingTide },          // keys from the game's currencies
  banners: { character: { pity, guaranteed, history: [{ id, date, name, pulls, result? }] }, weapon: { … } },
  copiesLevel                                                        // -1 = not owned, 0 = base, up to copies.max
}
```

`normalizeState()` merges any parsed save against `defaultState(game)` so partial saves and saves from before a currency/banner existed don't crash. A save without `version` goes through the game's `migrateLegacy()` first — WuWa's converts the original single-game format (`{ currency, character: { pity, guaranteed, sequenceLevel, history }, weapon: { pity, history } }`), both from `localStorage` and from old export files. `parseImport()` rejects other games' files and files from a newer `version`. When changing the shape, bump `STATE_VERSION` and migrate the previous version in `normalizeState()`. `src/main.ts` is the only place that calls `saveState()` — after every mutation it calls `persistAndRender()`, which saves and re-renders all tabs (they all read from the same `state`).

**Banner mechanics.** Each banner keeps a running `pity` counter that increases via "Add pulls" (pulls made before the next item is known) and resets to 0 when an item is logged. The "Pulls" field on the "Log …" form is *not* the total — it's the additional pulls on top of the existing pity; `logItem()` stores `pity + additionalPulls` before resetting `pity` to 0, and the form shows the current pity inline as a hint. Mechanics:

- `fifty-fifty-guarantee` (WuWa character banner): losing a 50/50 sets `guaranteed = true`, and the next log is forced to `result: "guaranteed"` regardless of the (hidden) result select. `fiftyFiftyGuaranteeDistribution` simulates this (losing resets pity to 0 and forces a guaranteed second cycle) as probability-mass cohorts stepped pull-by-pull; it is exact within `hardPity * 2` pulls.
- `plain` (WuWa weapon banner): every hit is the tracked item, no 50/50 — don't add one to the WuWa weapon banner without being asked.

Note on terminology: "banner" refers to the whole gacha banner/pity system (as in the "Character Banner"/"Weapon Banner" columns and the Currency-tab blocks), never to a single logged pull — each history entry is "a character" or "a weapon", not "a banner".

**Currency tab (`src/ui/currency.ts`).** Pool currencies (`role: "pool"`, WuWa: Astrite + Lunite) form one shared pool usable on every banner at `pullCost` per pull; ticket currencies (`role: "ticket"`, WuWa: Radiant Tide for characters, Forging Tide for weapons) only count for the banner naming them as `ticketKey`. Rather than a single hard-pity number (hard pity is rarely reached), each banner block shows a 90%-confidence (`PRIMARY_CONFIDENCE`) and a 50%-confidence (`SECONDARY_CONFIDENCE`) pull estimate from the banner's mechanic distribution; with several banners a combined block shows what the shared pool must cover after each banner spends its own tickets. Shortfalls are computed in exact pool-currency value (`neededPulls * pullCost` vs. pool + tickets converted to the same unit) rather than floored whole-pull counts. `figureGroup` renders one figure (label + value + ✅/❌ status); both figures of a block sit in the two-column `.summary-row` grid so columns line up across blocks — reuse it for any future confidence tier.

**WuWa curve (`src/games/wuwa.ts`).** `fiveStarProbabilityAtPull` is a **community-estimated stepped approximation** of WuWa's soft-pity ramp, taken from a large-sample analysis of player convenes (wutheringtools.com): 0.8% through pull 65, then +4%/pull across 66–70, +8%/pull across 71–75, +10%/pull across 76–78, 100% at pull 79. Only the 0.8% base rate and the in-game hard guarantee are officially confirmed by Kuro Games (Kuro states 80 convenes in-game; the community data resolves to 100% one pull earlier, at 79, which is what `HARD_PITY` and the pity displays use), the shape in between is not, so don't present it as exact. Both WuWa banners use this curve; `PULL_COST = 160`.

**Copies (`src/ui/copies.ts`, WuWa: Resonance Chain / Sequence Nodes).** Defined per game by `GameDefinition.copies` for one banner. Reaching level N from "not owned" takes N + 1 copies; the pulls for copies made back to back add up, so the distribution for several copies is the single-copy distribution convolved repeatedly. Only the first copy continues the tracked banner state — every later copy uses the mechanic's `freshCopyDistribution` (WuWa: pity 0 with a live 50/50, because landing the featured item resets pity and consumes the guarantee). The table shows, per level above the owned one (`state.copiesLevel`), the chance that the currency on hand covers it plus the 90%/50% pull figures, colour-coded against the same two confidence tiers. WuWa weapons have no Resonance Chain — don't add one.
