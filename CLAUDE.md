# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Instructions

### Language
- The official language for all code, comments, identifiers, and documentation is **English**.
- Always write code, inline comments, XML doc comments, and commit messages in English, even when the request is written in German (or any other language).
- Responses to the user in chat should still match the language they write in.

## What this is

A single-page gacha-pull tracker for Wuthering Waves and Silver Palace (switchable in the header; the choice is remembered in `localStorage`). Vanilla TypeScript, no UI framework, built with Vite and tested with Vitest. Everything runs client-side and persists to `localStorage`; there is no server. Hosted on GitHub Pages: `.github/workflows/deploy.yml` runs the tests, builds `dist/` and deploys it on every push to `main` (the repository's Pages source must be set to "GitHub Actions").

The app can no longer be opened by double-clicking `index.html` — the TypeScript has to be built or served by Vite first.

## Commands

- `npm install` — once, after cloning.
- `npm run dev` — local dev server with hot reload.
- `npm test` — run the Vitest suite once (`npm run test:watch` to keep it running).
- `npm run typecheck` — `tsc --noEmit` only.
- `npm run build` — typecheck, then build the static site into `dist/`. `npm run preview` serves that build locally.

Beyond the tests, verify UI changes in the browser via `npm run dev`, for both games: add pulls, log items (limited and standard banners), check the currency tab, reload to confirm `localStorage` persistence, use Export/Import, switch games.

## Architecture

**ES modules under `src/`, one entry point.** `index.html` is only the page skeleton and loads `src/main.ts` (`<script type="module">`), which imports everything else, including `css/styles.css`. `vite.config.ts` sets `base: "./"` so the build works under any GitHub Pages sub-path without hard-coding the repository name.

**Game-independent core, one definition per game.** Nothing outside `src/games/` mentions a game by name:

- `src/core/types.ts` — the contract: `GameDefinition` (currencies, banners, copies system, texts, storage key, optional legacy migration), `BannerDefinition`, `GameState`.
- `src/core/curves.ts` — reusable curve shapes (`rampCurve`: flat base, power-shaped ramp, hard pity).
- `src/core/distribution.ts` — pure probability math over a `PityCurve` (`{ hardPity, probabilityAt(n) }`): `plainDistribution`, `fiftyFiftyGuaranteeDistribution`, `convolve`, CDF/confidence lookups, `expectedPulls`.
- `src/core/mechanics.ts` — one `Mechanic` per `MechanicId` (how logging works, which distribution describes the next featured copy, extra stats). A banner picks its mechanic in the game definition; a new banner rule means a new mechanic here, not `if (game === …)` anywhere.
- `src/core/banner.ts` — shared banner state changes (`addPulls`, `logItem`, `deleteEntry`, `statsText`).
- `src/core/state.ts` — versioned per-game state: defaults, normalisation, `localStorage`, export/import, and the remembered active game.
- `src/core/confidence.ts` — the two confidence tiers and chance formatting.
- `src/games/<game>.ts` — a game's numbers, names, curve and texts; `src/games/index.ts` registers it (first entry = default).
- `src/ui/` — generates the game-specific markup from the definition (`mount()`), renders it (`render()`), and syncs inputs. `renderSummary()` functions return HTML strings without touching the DOM so they can be tested directly.
- `src/main.ts` — wiring: the active game (switching reloads the page), the single in-memory `state`, event listeners, `persistAndRender()`.

**Tests live in `tests/`.** `tests/fixtures/legacy-golden.json` and `legacy-render.json` were captured from the original pre-TypeScript JavaScript and pin the core plus the WuWa definition to its exact numbers and Currency-tab HTML; if you intentionally change the WuWa math or that HTML, update those fixtures deliberately rather than loosening the tests. `tests/fixtures/legacy-export.json` has the shape of an export from the original app — it must keep importing. `tests/definitions.test.ts` runs consistency checks over every registered game; `tests/silverPalace.test.ts` checks the fitted curves against the published overall rates.

**State: one versioned blob per game.** Each game's state lives under its own `storageKey` (WuWa keeps the original `wuwaPullTracker`):

```ts
{
  version: 2,
  game: "wuwa",
  currency: { astrite, lunite, radiantTide, forgingTide },          // keys from the game's currencies
  banners: { character: { pity, pullsSinceLastLog, guaranteed, history: [{ id, date, name, pulls, result? }] }, weapon: { … }, … },
  copiesLevel                                                        // -1 = not owned, 0 = base, up to copies.max
}
```

`normalizeState()` merges any parsed save against `defaultState(game)` so partial saves and saves from before a currency/banner existed don't crash (`pullsSinceLastLog` defaults to `pity`, which it always equalled before the featured-counter mechanic). A save without `version` goes through the game's `migrateLegacy()` first — WuWa's converts the original single-game format (`{ currency, character: { pity, guaranteed, sequenceLevel, history }, weapon: { pity, history } }`), both from `localStorage` and from old export files. **Export/import.** "Export" downloads the active game (`${exportPrefix}-YYYY-MM-DD.json`); "Export all" downloads a bundle `{ kind: "gacha-pull-tracker-bundle", bundleVersion: 1, games: { <gameId>: GameState } }` (`gacha-pull-tracker-all-YYYY-MM-DD.json`), taking the active game from memory and the others from storage. There is one Import button: `parseImport(text, GAMES)` works out which games a file holds — a bundle (every known game in it), one game's versioned export (the game it names), or a legacy unversioned export (the first game with `migrateLegacy`, i.e. WuWa) — and returns them; after one confirm listing those games, `main.ts` overwrites exactly those (the active game in memory, others straight to storage). Unknown games, files without any known game and files from a newer `version`/`bundleVersion` are rejected. When changing the shape, bump `STATE_VERSION` and migrate the previous version in `normalizeState()`. `src/main.ts` is the only place that calls `saveState()` — after every mutation it calls `persistAndRender()`, which saves and re-renders all tabs (they all read from the same `state`).

**Banner mechanics.** Each banner keeps a running `pity` counter and a `pullsSinceLastLog` counter; both increase via "Add pulls" (pulls made before the next item is known). The "Pulls" field on the "Log …" form is *not* the total — it's the additional pulls on top of what was already added; `logItem()` stores `pullsSinceLastLog + additionalPulls` as the entry's `pulls` and resets `pullsSinceLastLog`, while the mechanic decides what happens to `pity`. The form shows the already-added pulls inline as a hint. Banners are `group: "limited"` (listed first, summed in the combined Currency block) or `"standard"` (own section below); a banner may have a `milestone` (total pulls for a reward, shown in its status card). Mechanics:

- `fifty-fifty-guarantee` (WuWa character banner): losing a 50/50 sets `guaranteed = true`, and the next log is forced to `result: "guaranteed"` regardless of the (hidden) result select. `fiftyFiftyGuaranteeDistribution` simulates this (losing resets pity to 0 and forces a guaranteed second cycle) as probability-mass cohorts stepped pull-by-pull; it is exact within `hardPity * 2` pulls.
- `plain` (WuWa weapon banner, all standard banners): every 5-star hit counts and resets pity, no 50/50 — don't add one to the WuWa weapon banner without being asked.
- `featured-counter` (Silver Palace limited banners): each log is the featured item (`result: "win"`, resets pity) or an off-banner 5-star (`"lost"`, pity keeps counting). The banner's curve is the *featured item's own* chance per pull, so the next featured copy is simply `plainDistribution` over it.

Note on terminology: "banner" refers to the whole gacha banner/pity system (as in the "Character Banner"/"Weapon Banner" columns and the Currency-tab blocks), never to a single logged pull — each history entry is "a character" or "a weapon", not "a banner".

**Currency tab (`src/ui/currency.ts`).** Pool currencies (`role: "pool"`, WuWa: Astrite + Lunite) form one shared pool usable on every banner at `pullCost` per pull; ticket currencies (`role: "ticket"`, WuWa: Radiant Tide for characters, Forging Tide for weapons) only count for the banner naming them as `ticketKey`. Rather than a single hard-pity number (hard pity is rarely reached), each banner block shows a 90%-confidence (`PRIMARY_CONFIDENCE`) and a 50%-confidence (`SECONDARY_CONFIDENCE`) pull estimate from the banner's mechanic distribution; with several limited banners a combined block shows what the shared pool must cover after the tickets are spent (`poolPullsNeeded` counts a ticket currency shared by several banners only once). Standard banners get their own block each in a separate section (`renderStandardSummary`), with a note when they share a ticket currency. Shortfalls are computed in exact pool-currency value (`neededPulls * pullCost` vs. pool + tickets converted to the same unit) rather than floored whole-pull counts. `figureGroup` renders one figure (label + value + ✅/❌ status); both figures of a block sit in the two-column `.summary-row` grid so columns line up across blocks — reuse it for any future confidence tier.

**WuWa curve (`src/games/wuwa.ts`).** `fiveStarProbabilityAtPull` is a **community-estimated stepped approximation** of WuWa's soft-pity ramp, taken from a large-sample analysis of player convenes (wutheringtools.com): 0.8% through pull 65, then +4%/pull across 66–70, +8%/pull across 71–75, +10%/pull across 76–78, 100% at pull 79. Only the 0.8% base rate and the in-game hard guarantee are officially confirmed by Kuro Games (Kuro states 80 convenes in-game; the community data resolves to 100% one pull earlier, at 79, which is what `HARD_PITY` and the pity displays use), the shape in between is not, so don't present it as exact. All four WuWa banners use this curve (the community data comes from the limited banners; the standard ones are assumed to match); `PULL_COST = 160`.

**Silver Palace curves (`src/games/silverPalace.ts`).** Officially published (in-game rate details and "A Letter from Silver Studio", 2026-12-19): the base rate, the ramp start (pull 66), the rate on the last pull before the guarantee, the guarantee and the overall rate incl. guarantees — limited character 0.4% → 30% at 99, guaranteed 100, overall 1.4%; limited Motive 0.4% → 14.4% at 79, guaranteed 80, overall 1.5%; standard banners 0.8% → 35.8% at 79, guaranteed 80, overall 1.8%. The ramp's shape in between is not published, so each curve is a `rampCurve` whose exponent was fitted to reproduce the overall rate (a straight line overshoots it); keep the tests in sync if you change one. Limited counters are shared across limited banners and carry over; the 200-pull Standard Repertoire selector is the standard character banner's `milestone`. Currencies: Reactor Crystal + Philosopher's Stone (pool, 160 per pull), Judgement Shot (limited character), Deduction Shot (limited Motive), Simulation Shot (both standard banners). Copies: Psyche 1–6.

**Copies (`src/ui/copies.ts`, WuWa: Resonance Chain / Sequence Nodes, Silver Palace: Psyche).** Defined per game by `GameDefinition.copies` for one banner. Reaching level N from "not owned" takes N + 1 copies; the pulls for copies made back to back add up, so the distribution for several copies is the single-copy distribution convolved repeatedly. Only the first copy continues the tracked banner state — every later copy uses the mechanic's `freshCopyDistribution` (WuWa: pity 0 with a live 50/50, because landing the featured item resets pity and consumes the guarantee; Silver Palace: counter at 0). The table shows, per level above the owned one (`state.copiesLevel`), the chance that the currency on hand covers it plus the 90%/50% pull figures, colour-coded against the same two confidence tiers. WuWa weapons have no Resonance Chain — don't add one.
