window.App = window.App || {};

(function () {
  const { PULL_COST, SOFT_PITY_START, HARD_PITY, PRIMARY_CONFIDENCE, SECONDARY_CONFIDENCE } = window.App.constants;
  // The pull-count distributions and the soft-pity curve they are built on live
  // in sequence.js, which is loaded first and shares them with this module.
  const {
    APPROX_TITLE,
    fiveStarPullDistribution,
    characterCopyDistribution,
    cumulativeFrom,
    pullsForConfidence,
  } = window.App.sequence;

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

  // Smallest pull count for which the chance of the next 5-star reaches
  // `confidence`. Used for the weapon banner (no 50/50) and for an
  // already-guaranteed character banner.
  function pullsForPlainConfidence(startPity, confidence) {
    return pullsForConfidence(cumulativeFrom(fiveStarPullDistribution(startPity)), confidence);
  }

  // Same, but for one copy of the rate-up character, which has to get through
  // the 50/50 first.
  function pullsForCharacterConfidence(startPity, isGuaranteed, confidence) {
    return pullsForConfidence(cumulativeFrom(characterCopyDistribution(startPity, isGuaranteed)), confidence);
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
    const weaponNeeded = pullsForPlainConfidence(state.weapon.pity, PRIMARY_CONFIDENCE);

    const statCharacterNeeded = pullsForCharacterConfidence(state.character.pity, state.character.guaranteed, SECONDARY_CONFIDENCE);
    const statWeaponNeeded = pullsForPlainConfidence(state.weapon.pity, SECONDARY_CONFIDENCE);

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
