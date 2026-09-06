window.App = window.App || {};

// Sequence Node (Resonance Chain) estimates for the character banner, plus the
// shared gacha probability math they are built on. Loaded before currency.js,
// which reuses the distributions below for its own "pulls needed" figures.
//
// Character banner only: a weapon has no Resonance Chain, and the weapon banner
// has no 50/50 to model.
(function () {
  const {
    PULL_COST,
    SOFT_PITY_START,
    HARD_PITY,
    PRIMARY_CONFIDENCE,
    SECONDARY_CONFIDENCE,
  } = window.App.constants;

  // Highest Sequence a character can reach. S6 needs 7 copies in total
  // (one for the character itself, one per node).
  const MAX_SEQUENCE = 6;
  // Worst case for a single rate-up copy, and an exact bound rather than a
  // safety cap: hard pity forces a 5-star at HARD_PITY, so the longest possible
  // run is losing the 50/50 at hard pity and then hitting hard pity again.
  const MAX_PULLS_PER_COPY = HARD_PITY * 2;

  const APPROX_TITLE = `Estimated from a community large-sample analysis of player convenes (soft-pity ramp pity ${SOFT_PITY_START}–${HARD_PITY}) — Kuro Games has not published the exact curve.`;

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

  // Distribution over the number of pulls needed for the next 5-star, starting
  // from `startPity` pulls since the last one: `dist[k]` is the probability that
  // it takes exactly `k` pulls. No 50/50 involved, so this covers the weapon
  // banner and an already-guaranteed character banner. Index 0 is always 0 — a
  // 5-star can never arrive in zero pulls.
  function fiveStarPullDistribution(startPity) {
    const dist = [0];
    let missChance = 1;
    for (let n = 1; n <= HARD_PITY; n++) {
      const hitChance = fiveStarProbabilityAtPull(startPity + n);
      dist.push(missChance * hitChance);
      missChance *= 1 - hitChance;
    }
    return dist;
  }

  // Same, but for one copy of the *rate-up* character, layering the 50/50 on top
  // of the plain hit probability. Each 5-star hit is 50% the rate-up (success)
  // or 50% a loss, which resets pity to 0 and makes every subsequent 5-star
  // guaranteed to be the rate-up. Simulated pull-by-pull as two probability-mass
  // tracks: the original "not yet guaranteed" track, and a set of "guaranteed"
  // cohorts spawned whenever a 50/50 is lost. A newly spawned cohort only starts
  // counting pulls from the NEXT iteration onward (it does not get to reuse the
  // same pull that just caused the loss).
  function characterCopyDistribution(startPity, isGuaranteed) {
    if (isGuaranteed) return fiveStarPullDistribution(startPity);

    const dist = [0];
    let notGuaranteedMass = 1;
    let notGuaranteedPity = startPity;
    let guaranteedCohorts = []; // [{ mass, pity }]

    for (let n = 1; n <= MAX_PULLS_PER_COPY; n++) {
      let hitThisPull = 0;

      // Cohorts that already existed before this pull.
      const nextCohorts = [];
      for (const cohort of guaranteedCohorts) {
        const hitChance = fiveStarProbabilityAtPull(cohort.pity + 1);
        hitThisPull += cohort.mass * hitChance;
        const remaining = cohort.mass * (1 - hitChance);
        if (remaining > 0) nextCohorts.push({ mass: remaining, pity: cohort.pity + 1 });
      }
      guaranteedCohorts = nextCohorts;

      // The not-yet-guaranteed track, for this same pull.
      if (notGuaranteedMass > 0) {
        const hitChance = fiveStarProbabilityAtPull(notGuaranteedPity + 1);
        hitThisPull += notGuaranteedMass * hitChance * 0.5;
        const lost = notGuaranteedMass * hitChance * 0.5;
        if (lost > 0) guaranteedCohorts.push({ mass: lost, pity: 0 });
        notGuaranteedMass *= 1 - hitChance;
        notGuaranteedPity += 1;
      }

      dist.push(hitThisPull);
    }

    return dist;
  }

  // Pull counts of two copies pulled back to back add up, so the distribution
  // for both is the convolution of the two single-copy distributions.
  function convolve(a, b) {
    const result = new Array(a.length + b.length - 1).fill(0);
    for (let i = 0; i < a.length; i++) {
      if (a[i] === 0) continue;
      for (let j = 0; j < b.length; j++) {
        result[i + j] += a[i] * b[j];
      }
    }
    return result;
  }

  // `cdf[k]` = probability of being done within `k` pulls.
  function cumulativeFrom(dist) {
    const cdf = [];
    let total = 0;
    for (const p of dist) {
      total += p;
      cdf.push(total);
    }
    return cdf;
  }

  // Smallest pull count whose cumulative probability reaches `confidence`.
  function pullsForConfidence(cdf, confidence) {
    for (let n = 0; n < cdf.length; n++) {
      if (cdf[n] >= confidence) return n;
    }
    return cdf.length - 1;
  }

  function chanceAt(cdf, availablePulls) {
    if (availablePulls <= 0) return 0;
    return cdf[Math.min(availablePulls, cdf.length - 1)];
  }

  function formatChance(chance) {
    const percent = chance * 100;
    if (percent > 0 && percent < 1) return "&lt;1%";
    if (percent > 99 && percent < 100) return "&gt;99%";
    return `${Math.round(percent)}%`;
  }

  // The two confidence tiers the rest of the app quotes its figures at double as
  // the colour thresholds here, so "41%" reads as "below the 50% figure" without
  // having to compare the columns by hand.
  function chanceStatus(chance) {
    if (chance >= PRIMARY_CONFIDENCE) return { icon: "✅", className: "summary-ok" };
    if (chance >= SECONDARY_CONFIDENCE) return { icon: "⚠️", className: "summary-warn" };
    return { icon: "❌", className: "summary-bad" };
  }

  function targetLabel(target) {
    return target === 0 ? "S0 (character)" : `S${target}`;
  }

  function syncInputs(state) {
    document.getElementById("sequence-owned-select").value = String(state.character.sequenceLevel);
  }

  function readInputsInto(state) {
    state.character.sequenceLevel = Number(document.getElementById("sequence-owned-select").value);
  }

  function render(state) {
    const el = document.getElementById("sequence-summary");
    const level = state.character.sequenceLevel;

    if (level >= MAX_SEQUENCE) {
      el.innerHTML = `<div class="pool-note">S6 is the highest Sequence — nothing left to pull for.</div>`;
      return;
    }

    const pool = state.currency.astrite + state.currency.lunite;
    const availablePulls = state.currency.radiantTide + Math.floor(pool / PULL_COST);

    // The first copy continues the banner state the tracker already knows about;
    // every copy after it starts over at pity 0 with a live 50/50, because
    // landing the rate-up character both resets pity and consumes the guarantee.
    const freshCopy = characterCopyDistribution(0, false);
    let running = characterCopyDistribution(state.character.pity, state.character.guaranteed);

    const rows = [];
    for (let target = Math.max(level + 1, 0); target <= MAX_SEQUENCE; target++) {
      if (rows.length > 0) running = convolve(running, freshCopy);
      const cdf = cumulativeFrom(running);
      const chance = chanceAt(cdf, availablePulls);
      const status = chanceStatus(chance);
      rows.push(`
        <tr>
          <td>${targetLabel(target)}</td>
          <td class="sequence-number">${target - level}</td>
          <td class="sequence-number ${status.className}">${status.icon} ${formatChance(chance)}</td>
          <td class="sequence-number">${pullsForConfidence(cdf, PRIMARY_CONFIDENCE)}</td>
          <td class="sequence-number">${pullsForConfidence(cdf, SECONDARY_CONFIDENCE)}</td>
        </tr>
      `);
    }

    const guaranteeNote = state.character.guaranteed ? "guaranteed" : "50/50 live";

    el.innerHTML = `
      <div>Available pulls: ${availablePulls} — first copy continues from pity ${state.character.pity}/${HARD_PITY} (${guaranteeNote})</div>
      <table class="history-table sequence-table">
        <thead>
          <tr>
            <th>Target</th>
            <th class="sequence-number">Copies</th>
            <th class="sequence-number">Chance with your currency</th>
            <th class="sequence-number" title="${APPROX_TITLE}">Pulls (90%)</th>
            <th class="sequence-number" title="${APPROX_TITLE}">Pulls (50%)</th>
          </tr>
        </thead>
        <tbody>${rows.join("")}</tbody>
      </table>
      <div class="pool-note">Every figure uses the same community-estimated soft-pity curve (pity ${SOFT_PITY_START}–${HARD_PITY}) as the blocks above — an estimate, not a guarantee.</div>
      <div class="pool-note">Assumes every character-usable resource (Astrite + Lunite + Radiant Tide) goes into this one character, and ignores how long a banner actually runs — the higher Sequences are arithmetic, not a plan.</div>
    `;
  }

  window.App.sequence = {
    APPROX_TITLE,
    fiveStarProbabilityAtPull,
    fiveStarPullDistribution,
    characterCopyDistribution,
    cumulativeFrom,
    pullsForConfidence,
    syncInputs,
    readInputsInto,
    render,
  };
})();
