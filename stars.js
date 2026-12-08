/**
 * Milestone 3 — min_steps star rating + backward-compatible clear merge.
 * Harmonizes with M1 solo/hinted clearMode; never drops legacy fields.
 */
import { HintEngine } from "./hints.js";

export const StarRating = (() => {
  /**
   * 3★ optimal (steps <= min_steps)
   * 2★ close (steps <= ceil(min_steps * 1.5) OR min_steps + 3)
   * 1★ any clear
   */
  function computeStars(steps, minSteps) {
    const s = Math.max(0, steps | 0);
    const m = minSteps | 0;
    if (m <= 0) {
      // Unknown optimum: still award 1★ for a clear; 3★ only for zero-step oddity.
      return s === 0 ? 3 : 1;
    }
    if (s <= m) return 3;
    const close = Math.max(m + 3, Math.ceil(m * 1.5));
    if (s <= close) return 2;
    return 1;
  }

  function starsGlyph(n, filled) {
    const k = Math.max(0, Math.min(3, n | 0));
    let out = "";
    for (let i = 1; i <= 3; i++) {
      out += i <= k ? (filled || "★") : "☆";
    }
    return out;
  }

  /**
   * Merge clear progress: keeps M1 clearMode/hintsUsedMax/hash, adds
   * bestSteps / stars / inputHistory for the best clear (fewest steps).
   * Existing M1/M2 saves without these fields remain valid.
   */
  function mergeClearProgress(existing, opts) {
    const o = opts || {};
    const steps = o.steps | 0;
    const minSteps = o.minSteps | 0;
    const history = Array.isArray(o.inputHistory) ? o.inputHistory.slice() : [];
    const base = HintEngine.mergeClearProgress(existing, o.hintsUsed | 0, o.hash);
    const prev = existing || {};
    const earned = computeStars(steps, minSteps);

    let bestSteps = Number.isSafeInteger(prev.bestSteps) && prev.bestSteps >= 0 ? prev.bestSteps : null;
    let bestHistory = Array.isArray(prev.inputHistory) ? prev.inputHistory.slice() : null;
    let stars = prev.stars != null ? (prev.stars | 0) : 0;

    const improves =
      bestSteps == null ||
      steps < bestSteps ||
      (steps === bestSteps && (!bestHistory || history.length > 0));

    if (bestSteps == null || steps < bestSteps) {
      bestSteps = steps;
      bestHistory = history;
    } else if (improves && steps === bestSteps && history.length) {
      bestHistory = history;
    }

    stars = Math.max(stars, computeStars(bestSteps, minSteps), earned);

    return Object.assign({}, base, {
      bestSteps,
      stars,
      inputHistory: bestHistory || history,
      lastClearSteps: steps,
      lastClearStars: earned,
      minStepsAtClear: minSteps > 0 ? minSteps : (prev.minStepsAtClear | 0) || undefined,
    });
  }

  function starsOf(entry, minStepsFallback) {
    if (!entry || !entry.cleared) return 0;
    if (entry.stars != null) return Math.max(0, Math.min(3, entry.stars | 0));
    if (Number.isSafeInteger(entry.bestSteps) && entry.bestSteps >= 0) {
      return computeStars(entry.bestSteps, minStepsFallback | entry.minStepsAtClear | 0);
    }
    return 1; // legacy cleared-only → at least 1★
  }

  return {
    computeStars,
    starsGlyph,
    mergeClearProgress,
    starsOf,
  };
})();

export default StarRating;
