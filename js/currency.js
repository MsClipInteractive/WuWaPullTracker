window.App = window.App || {};

(function () {
  const HARD_PITY = 80;
  const PULL_COST = 160;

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

  // For character banners, "guaranteed" means the *next* 5-star is the rate-up.
  // If we're not currently guaranteed, the worst case is: lose the 50/50 at hard
  // pity (a full HARD_PITY cycle), then need a second full HARD_PITY cycle which
  // is guaranteed to be the rate-up. Weapon banners have no 50/50, so pass
  // isGuaranteed as undefined to skip the extra reserve cycle entirely.
  function pullsNeededForGuarantee(pity, isGuaranteed) {
    const toNextFiveStar = Math.max(HARD_PITY - pity, 0);
    if (isGuaranteed === undefined || isGuaranteed) return toNextFiveStar;
    return toNextFiveStar + HARD_PITY;
  }

  function shortfallLine(missingPulls) {
    const missingAstrite = missingPulls * PULL_COST;
    return `❌ Missing ${missingPulls} pulls (${missingAstrite} Astrite)`;
  }

  function guaranteeBlock(title, availablePulls, pity, needed, isGuaranteed) {
    const enough = availablePulls >= needed;
    const worstCaseNote = isGuaranteed === false
      ? ` (incl. reserve in case you lose the next 50/50)`
      : "";
    return `
      <div class="summary-block">
        <div class="summary-title">${title}</div>
        <div>Available pulls: ${availablePulls}</div>
        <div>Needed for guaranteed (Pity ${pity}/${HARD_PITY})${worstCaseNote}: ${needed}</div>
        <div class="${enough ? "summary-ok" : "summary-bad"}">
          ${enough ? "✅ Enough for guaranteed" : shortfallLine(needed - availablePulls)}
        </div>
      </div>
    `;
  }

  function combinedBlock(state, poolPulls, characterNeeded, weaponNeeded) {
    const leftoverCharacter = Math.max(characterNeeded - state.currency.radiantTide, 0);
    const leftoverWeapon = Math.max(weaponNeeded - state.currency.forgingTide, 0);
    const totalPoolNeeded = leftoverCharacter + leftoverWeapon;
    const enough = poolPulls >= totalPoolNeeded;
    return `
      <div class="summary-block">
        <div class="summary-title">Character + Weapon Banner (combined)</div>
        <div>Shared Astrite/Lunite pool: ${poolPulls} pulls</div>
        <div>Needed from the shared pool for both guaranteed (after Radiant Tide / Forging Tide): ${totalPoolNeeded}</div>
        <div class="${enough ? "summary-ok" : "summary-bad"}">
          ${enough ? "✅ Enough for both guaranteed" : shortfallLine(totalPoolNeeded - poolPulls)}
        </div>
      </div>
    `;
  }

  function render(state) {
    const pool = state.currency.astrite + state.currency.lunite;
    const poolPulls = Math.floor(pool / PULL_COST);
    const availableCharacterPulls = state.currency.radiantTide + poolPulls;
    const availableWeaponPulls = state.currency.forgingTide + poolPulls;

    const characterNeeded = pullsNeededForGuarantee(state.character.pity, state.character.guaranteed);
    const weaponNeeded = pullsNeededForGuarantee(state.weapon.pity);

    const el = document.getElementById("currency-summary");
    el.innerHTML = `
      ${guaranteeBlock("Character Banner", availableCharacterPulls, state.character.pity, characterNeeded, state.character.guaranteed)}
      ${guaranteeBlock("Weapon Banner", availableWeaponPulls, state.weapon.pity, weaponNeeded)}
      ${combinedBlock(state, poolPulls, characterNeeded, weaponNeeded)}
      <div class="pool-note">Astrite + Lunite (${pool}) combine into ${poolPulls} pulls and are shared between all calculations above, not counted twice.</div>
    `;
  }

  window.App.currency = { syncInputs, readInputsInto, render };
})();
