# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Instructions

### Language
- The official language for all code, comments, identifiers, and documentation is **English**.
- Always write code, inline comments, XML doc comments, and commit messages in English, even when the request is written in German (or any other language).
- Responses to the user in chat should still match the language they write in.

## What this is

A single-page gacha-pull tracker for Wuthering Waves. Pure static HTML/CSS/JS — no build tools, no package.json, no framework, no dependencies. It is meant to be opened directly via `file://` (double-click `index.html`), so nothing in this codebase should ever require a bundler, dev server, or `npm install` to run.

## Running / testing changes

There is no build, lint, or test command — verify changes by opening `index.html` in a browser and exercising the UI directly (add pulls, log a character/weapon, check the currency tab, reload to confirm `localStorage` persistence, use Export/Import).

If you need to test in an environment that blocks `file://` sub-resource loads (some sandboxed/automated browsers enforce this even though real desktop browsers don't), serve the folder over plain HTTP instead of switching the app to ES modules or a bundler — e.g. any static file server pointed at the project root works.

## Architecture

**Script loading is order-dependent and intentionally not ES modules.** `index.html` loads `js/state.js`, `js/sequence.js`, `js/character.js`, `js/weapon.js`, `js/currency.js`, then `js/app.js` as plain `<script src>` tags (in that order) rather than `type="module"`. This is deliberate: `type="module"` scripts are blocked by CORS when a page is opened straight from disk via `file://` in Chromium browsers, which would break the "just double-click index.html" requirement. Each file attaches its public functions to a shared global `window.App` namespace instead of using `import`/`export`. When adding a new module, follow the same pattern and add its `<script>` tag in `index.html` before `app.js`. `state.js` runs first and also defines `window.App.constants` (the gacha number constants) at load time, so every later module can destructure it at the top of its IIFE. `sequence.js` runs second because it owns the shared gacha probability math that `currency.js` destructures at *its* IIFE top.

**Single state object, persisted as one localStorage blob.** `js/state.js` owns the shape of the entire app state and the `wuwaPullTracker` localStorage key:

```js
{
  currency: { astrite, lunite, radiantTide, forgingTide },
  character: { pity, guaranteed, sequenceLevel, history: [{ id, date, name, pulls, result }] }, // result: "win" | "lost" | "guaranteed"
  weapon:    { pity, history: [{ id, date, name, pulls }] }
}
```

`loadState()`/`saveState()` handle the localStorage round-trip (with defensive merging against `defaultState()` so older/partial saves don't crash newer code), `exportState()`/`importState()` handle the JSON file backup/restore. `js/app.js` holds the single in-memory `state` object and is the only place that calls `saveState()` — after every mutation it calls a shared `persistAndRender()` that saves and re-renders all three tabs (character, weapon, currency all read from the same `state`, so any mutation in one can affect what the others display).

**Pity/guarantee mechanics live in `character.js` and `weapon.js`, not in the UI layer.** Each banner type keeps a running `pity` counter that increases via "Add pulls" (pulls made before the next character/weapon is known) and resets to 0 when a character/weapon is logged. The "Pulls" field on the "Log character"/"Log weapon" form is *not* the total — it's the additional pulls made on top of the existing pity; `addCharacter()`/`addWeapon()` compute the stored `pulls` as `pity + additionalPulls` before resetting `pity` to 0, and the form shows the current pity value inline as a hint so the user knows what gets added. The character banner additionally tracks a `guaranteed` flag (WuWa's 50/50 mechanic): losing a 50/50 sets `guaranteed = true`, and the next character log is then forced to `result: "guaranteed"` regardless of the (hidden) result select. The weapon banner has no 50/50 concept at all — don't add one without being asked.

Note on terminology: "banner" refers to the whole gacha banner/pity system (as in the "Character Banner"/"Weapon Banner" tabs and the confidence-figure labels in `currency.js`), never to a single logged pull — each entry in `character.history`/`weapon.history` is "a character" or "a weapon", not "a banner".

**Currency math is centralized in `currency.js`, the probability math it rests on in `sequence.js`.** The gacha number constants live in `state.js` as a frozen `window.App.constants` (single source of truth, read by `sequence.js`, `currency.js` and by the `X / HARD_PITY` pity displays in `character.js`/`weapon.js`): `PULL_COST = 160` (Astrite/Lunite per pull), `SOFT_PITY_START = 66` (first pull with a raised 5-star rate), `HARD_PITY = 79` (pull where the community curve hits 100%), plus the two confidence tiers every "pulls needed" figure is quoted at, `PRIMARY_CONFIDENCE = 0.9` and `SECONDARY_CONFIDENCE = 0.5`. The static `0 / …` placeholders in `index.html` are filled in by the first render. Astrite and Lunite are treated as one shared pool (`astrite + lunite`) usable for either banner type — Radiant Tide is character-only, Forging Tide is weapon-only.

Rather than a single hard-pity "guaranteed" number (hard pity is rarely actually reached), each banner block shows two statistics-based pull estimates: a 90%-confidence figure (`PRIMARY_CONFIDENCE`) and a 50%-confidence figure (`SECONDARY_CONFIDENCE`), computed by `pullsForPlainConfidence`/`pullsForCharacterConfidence` — thin wrappers that look the confidence up in the CDF of a `sequence.js` distribution — against a per-pull 5-star probability curve (`fiveStarProbabilityAtPull`). That curve is a **community-estimated stepped approximation** of WuWa's soft-pity ramp (pity 66–79), taken from a large-sample analysis of player convenes (wutheringtools.com): +4%/pull across pulls 66–70, +8%/pull across 71–75, +10%/pull across 76–78, 100% at pull 79. Only the 0.8% base rate and the in-game hard guarantee are officially confirmed by Kuro Games (Kuro states 80 convenes in-game; the community data resolves to 100% one pull earlier, at 79, which is what `HARD_PITY` and the pity-counter displays use), the shape in between is not, so don't present it as exact. `characterCopyDistribution` additionally simulates the character banner's 50/50 (losing it resets pity to 0 and forces a guaranteed second cycle) as probability-mass cohorts stepped pull-by-pull; the weapon banner has no such branching and uses the plain `fiveStarPullDistribution`.

**Sequence Node estimates live in `sequence.js` and are character-only.** The module exports two pull-count *distributions* (`dist[k]` = probability that exactly `k` pulls are needed) rather than only confidence lookups, because chasing Sequence Nodes means chasing several copies: S6 needs 7 copies in total, and the pulls for copies made back to back add up, so the distribution for N copies is the single-copy distribution convolved N times (`convolve`). Only the first copy continues the tracked banner state — every copy after it restarts at pity 0 with a live 50/50, because landing the rate-up character both resets pity and consumes the guarantee. Both distributions are exact rather than capped: hard pity bounds one copy at `HARD_PITY * 2` pulls (lose the 50/50 at hard pity, then hit hard pity again), so they sum to 1 and no loop-safety cap is needed. The Currency tab's table shows, per Sequence level above the one the user owns (`state.character.sequenceLevel`, `-1` = not owned), the direct chance that the currency on hand covers it plus the 90%/50% pull figures; the chance is colour-coded against the same two confidence tiers. Weapons have no Resonance Chain — don't add one.

Shortfalls (`shortfallLine`) are computed in exact Astrite-equivalent value (`neededPulls * PULL_COST` vs. available Astrite/Lunite/Tide converted to the same unit) rather than in floored whole-pull counts, so partial progress toward the next pull isn't rounded away. The shared `figureGroup` helper renders one figure (label + value + ✅/❌ status) at a time; both figures in a block sit in a two-column CSS grid (`.summary-row` in `styles.css`) so the same column lines up across all three blocks (Character/Weapon/Combined) — reuse `figureGroup` and that grid for any future confidence tier instead of duplicating the markup.
