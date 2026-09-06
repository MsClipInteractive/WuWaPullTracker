window.App = window.App || {};

(function () {
  const { PULL_COST, SOFT_PITY_START, HARD_PITY } = window.App.constants;
  // Hard pity (100%) is almost never actually reached in practice, so the
  // primary "needed" figure is a 90%-confidence estimate instead; the
  // secondary figure is the more typical 50%-confidence case.
  const PRIMARY_CONFIDENCE = 0.9;
  const SECONDARY_CONFIDENCE = 0.5;
  // Safety bound only — cumulative probability reaches ~1.0 well within two
  // hard-pity cycles (~158 pulls) in every real scenario, this just prevents
  // a runaway loop if the math ever doesn't converge as expected.
  const CONFIDENCE_LOOP_CAP = 200;
  const APPROX_TITLE = `Estimated from a community large-sample analysis of player convenes (soft-pity ramp pity ${SOFT_PITY_START}–${HARD_PITY}) — Kuro Games has not published the exact curve.`;

  function syncInputs(state) {
    document.getElementById("currency-astrite").value = state.currency.astrite;
    document.getElementById("currency-lunite").value = state.currency.lunite;
    document.getElementById("currency-radiant-tide").value = state.currency.radiantTide;
    document.getElementById("currency-forging-tide").value = state.currency.forgingTide;
  }

  function readInputsInto(state) {
    state.currency.astrite = Number(document.getElementById("currency-astrite").value) || 0;
    state.currency.lunite = Number(document.getElementById("currency-lunite").value) || 0;
    state.currency.radiantTide = Number(document.getElementById("currency-radiant-tide").value) || 0;
    state.currency.forgingTide = Number(document.getElementById("currency-forging-tide").value) || 0;
  }

  function shortfallLine(missingAstrite) {
    const missingPulls = Math.ceil(missingAstrite / PULL_COST);
    return `❌ Missing ${missingAstrite} Astrite (${missingPulls} pulls)`;
  }

  // Per-pull 5-star probability for a pull that is the `n`-th pull since the
  // last 5-star (n = pity + 1). Kuro Games has only ever confirmed two points:
  // the 0.8% base rate through pull 65 and an in-game hard guarantee by pull
  // 80. The soft-pity ramp below is a community estimate from a large-sample
  // analysis of player convenes (wutheringtools.com): a stepped increase of
  // +4%/pull across pulls 66–70, +8%/pull across 71–75, and +10%/pull across
  // 76–78, reaching 100% at pull 79. Treat it as an approximation, not an
  // official rate.
  function fiveStarProbabilityAtPull(n) {
    if (n >= HARD_PITY) return 1;
    if (n < SOFT_PITY_START) return 0.008;
    let p = 0.008;
    for (let pull = SOFT_PITY_START; pull <= n; pull++) {
      if (pull <= 70) p += 0.04;
      else if (pull <= 75) p += 0.08;
      else p += 0.1;
    }
    return Math.min(p, 1);
  }

  // Cumulative probability of pulling >=1 five-star within `pullCount` pulls,
  // starting from `startPity` pulls since the last one.
  function cumulativeFiveStarProbability(startPity, pullCount) {
    let missChance = 1;
    for (let i = 0; i < pullCount; i++) {
      missChance *= 1 - fiveStarProbabilityAtPull(startPity + i + 1);
    }
    return 1 - missChance;
  }

  // Smallest pull count for which cumulative 5-star probability reaches
  // `confidence`. Used for the weapon banner (no 50/50) and for an
  // already-guaranteed character banner.
  function pullsForConfidence(startPity, confidence) {
    for (let n = 1; n <= CONFIDENCE_LOOP_CAP; n++) {
      if (cumulativeFiveStarProbability(startPity, n) >= confidence) return n;
    }
    return CONFIDENCE_LOOP_CAP;
  }

  // Character banner: layers the 50/50 on top of the plain hit probability.
  // Each 5-star hit is 50% the rate-up (success) or 50% a loss, which resets
  // pity to 0 and makes every subsequent 5-star guaranteed to be the rate-up.
  // Simulated pull-by-pull as two probability-mass tracks: the original
  // "not yet guaranteed" track, and a set of "guaranteed" cohorts spawned
  // whenever a 50/50 is lost. A newly spawned cohort only starts counting
  // pulls from the NEXT iteration onward (it does not get to reuse the same
  // pull that just caused the loss).
  function pullsForCharacterConfidence(startPity, isGuaranteed, confidence) {
    if (isGuaranteed) return pullsForConfidence(startPity, confidence);

    let successProbability = 0;
    let notGuaranteedMass = 1;
    let notGuaranteedPity = startPity;
    let guaranteedCohorts = []; // [{ mass, pity }]

    for (let n = 1; n <= CONFIDENCE_LOOP_CAP; n++) {
      // Cohorts that already existed before this pull.
      const nextCohorts = [];
      for (const cohort of guaranteedCohorts) {
        const hitChance = fiveStarProbabilityAtPull(cohort.pity + 1);
        successProbability += cohort.mass * hitChance;
        const remaining = cohort.mass * (1 - hitChance);
        if (remaining > 0) nextCohorts.push({ mass: remaining, pity: cohort.pity + 1 });
      }
      guaranteedCohorts = nextCohorts;

      // The not-yet-guaranteed track, for this same pull.
      if (notGuaranteedMass > 0) {
        const hitChance = fiveStarProbabilityAtPull(notGuaranteedPity + 1);
        successProbability += notGuaranteedMass * hitChance * 0.5;
        const lost = notGuaranteedMass * hitChance * 0.5;
        if (lost > 0) guaranteedCohorts.push({ mass: lost, pity: 0 });
        notGuaranteedMass *= 1 - hitChance;
        notGuaranteedPity += 1;
      }

      if (successProbability >= confidence) return n;
    }

    return CONFIDENCE_LOOP_CAP;
  }

  // `dim` only controls visual hierarchy (secondary figure looks lighter);
  // both figures rely on the same approximated soft-pity curve, so both
  // always carry the disclaimer tooltip.
  // `availableValue` is in Astrite-equivalent units (raw Astrite/Lunite plus
  // any dedicated Tide currency converted at PULL_COST), so the shortfall is
  // computed against the exact currency on hand instead of against a
  // pull count that's already been floored down and loses partial progress
  // toward the next pull.
  function figureGroup(label, neededPulls, availableValue, dim) {
    const neededValue = neededPulls * PULL_COST;
    const enough = availableValue >= neededValue;
    const dimClass = dim ? " summary-figure-approx" : "";
    return `
      <div class="summary-figure-group">
        <div class="summary-figure-label${dimClass}" title="${APPROX_TITLE}">${label}:</div>
        <div class="summary-figure${dimClass}">${neededPulls}</div>
        <div class="${enough ? "summary-ok" : "summary-bad"}">
          ${enough ? "✅ Enough" : shortfallLine(neededValue - availableValue)}
        </div>
      </div>
    `;
  }

  function guaranteeBlock(title, availablePulls, availableValue, pity, needed, statNeeded, isGuaranteed) {
    const worstCaseNote = isGuaranteed === false
      ? ` (incl. 50/50)`
      : "";
    return `
      <div class="summary-block">
        <div class="summary-title">${title}</div>
        <div>Available pulls: ${availablePulls}</div>
        <div class="summary-row">
          ${figureGroup(`90% chance (Pity ${pity}/${HARD_PITY})${worstCaseNote}`, needed, availableValue, false)}
          ${figureGroup("50% chance", statNeeded, availableValue, true)}
        </div>
      </div>
    `;
  }

  function combinedBlock(state, pool, poolPulls, characterNeeded, weaponNeeded, statCharacterNeeded, statWeaponNeeded) {
    const leftoverCharacter = Math.max(characterNeeded - state.currency.radiantTide, 0);
    const leftoverWeapon = Math.max(weaponNeeded - state.currency.forgingTide, 0);
    const totalPoolNeeded = leftoverCharacter + leftoverWeapon;

    const statLeftoverCharacter = Math.max(statCharacterNeeded - state.currency.radiantTide, 0);
    const statLeftoverWeapon = Math.max(statWeaponNeeded - state.currency.forgingTide, 0);
    const statTotalPoolNeeded = statLeftoverCharacter + statLeftoverWeapon;

    return `
      <div class="summary-block">
        <div class="summary-title">Character + Weapon Banner (combined)</div>
        <div>Shared Astrite/Lunite pool: ${poolPulls} pulls</div>
        <div class="summary-row">
          ${figureGroup("90% chance for both", totalPoolNeeded, pool, false)}
          ${figureGroup("50% chance for both", statTotalPoolNeeded, pool, true)}
        </div>
      </div>
    `;
  }

  function render(state) {
    const pool = state.currency.astrite + state.currency.lunite;
    const poolPulls = Math.floor(pool / PULL_COST);
    const availableCharacterPulls = state.currency.radiantTide + poolPulls;
    const availableWeaponPulls = state.currency.forgingTide + poolPulls;
    const availableCharacterValue = state.currency.radiantTide * PULL_COST + pool;
    const availableWeaponValue = state.currency.forgingTide * PULL_COST + pool;

    const characterNeeded = pullsForCharacterConfidence(state.character.pity, state.character.guaranteed, PRIMARY_CONFIDENCE);
    const weaponNeeded = pullsForConfidence(state.weapon.pity, PRIMARY_CONFIDENCE);

    const statCharacterNeeded = pullsForCharacterConfidence(state.character.pity, state.character.guaranteed, SECONDARY_CONFIDENCE);
    const statWeaponNeeded = pullsForConfidence(state.weapon.pity, SECONDARY_CONFIDENCE);

    const el = document.getElementById("currency-summary");
    el.innerHTML = `
      ${guaranteeBlock("Character Banner", availableCharacterPulls, availableCharacterValue, state.character.pity, characterNeeded, statCharacterNeeded, state.character.guaranteed)}
      ${guaranteeBlock("Weapon Banner", availableWeaponPulls, availableWeaponValue, state.weapon.pity, weaponNeeded, statWeaponNeeded)}
      ${combinedBlock(state, pool, poolPulls, characterNeeded, weaponNeeded, statCharacterNeeded, statWeaponNeeded)}
      <div class="pool-note">Astrite + Lunite (${pool}) combine into ${poolPulls} pulls and are shared between all calculations above, not counted twice.</div>
      <div class="pool-note">Both "90% chance" and "50% chance" figures use a community-estimated approximation of the soft-pity ramp (pity ${SOFT_PITY_START}–${HARD_PITY}) since Kuro Games has not published the exact curve — treat them as estimates, not guarantees.</div>
    `;
  }

  window.App.currency = { syncInputs, readInputsInto, render };
})();
