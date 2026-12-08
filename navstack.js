/**
 * Layered back-navigation for Android system back / Capacitor App.backButton /
 * History popstate / Escape. Pure logic — UI wires close handlers.
 *
 * Priority (top → bottom): close uppermost overlay first; in play confirm leave
 * to star chart; on splash/top confirm exit. Privacy consent is sticky
 * (back is consumed, modal stays until explicit accept).
 */

export const LAYER_ORDER = Object.freeze([
  "privacyConsent",
  "prologue",
  "ceremony",
  "ending",
  "shortcodeModal",
  "builtinDrawer",
  "editorOverlay",
  "shareCardPreview",
  "dailyOverlay",
  "codex",
  "about",
  "audioPanel",
  "hintDrawer",
  "replayDock",
  "winOverlay",
  "starChart",
  "saveResetConfirm",
  "exitConfirm",
]);

/**
 * @typedef {Object} NavSnapshot
 * @property {boolean} [privacyConsent]
 * @property {boolean} [prologue]
 * @property {boolean} [ceremony]
 * @property {boolean} [ending]
 * @property {boolean} [shortcodeModal]
 * @property {boolean} [builtinDrawer]
 * @property {boolean} [editorOverlay]
 * @property {boolean} [shareCardPreview]
 * @property {boolean} [dailyOverlay]
 * @property {boolean} [codex]
 * @property {boolean} [about]
 * @property {boolean} [audioPanel]
 * @property {boolean} [hintDrawer]
 * @property {boolean} [replayDock]
 * @property {boolean} [winOverlay]
 * @property {boolean} [starChart]
 * @property {boolean} [saveResetConfirm]
 * @property {boolean} [exitConfirm]
 * @property {boolean} [splashVisible]
 * @property {boolean} [inPlay]  playing a level (splash dismissed, no chart required)
 */

/**
 * @typedef {Object} BackDecision
 * @property {"close"|"confirm-leave-play"|"confirm-exit"|"noop"|"exit"} action
 * @property {string|null} target
 * @property {string} reason
 */

/**
 * Decide what a single back press should do given the current UI snapshot.
 * @param {NavSnapshot} snap
 * @returns {BackDecision}
 */
export function decideBack(snap = {}) {
  if (snap.privacyConsent) {
    return {
      action: "noop",
      target: "privacyConsent",
      reason: "privacy_requires_explicit_accept",
    };
  }

  // Exit / reset confirms sit above other game overlays once shown.
  if (snap.exitConfirm) {
    return { action: "close", target: "exitConfirm", reason: "dismiss_exit_confirm" };
  }
  if (snap.saveResetConfirm) {
    return { action: "close", target: "saveResetConfirm", reason: "dismiss_save_reset_confirm" };
  }

  for (const layer of LAYER_ORDER) {
    if (layer === "privacyConsent" || layer === "exitConfirm" || layer === "saveResetConfirm") continue;
    if (snap[layer]) {
      return { action: "close", target: layer, reason: "close_top_overlay" };
    }
  }

  if (snap.splashVisible) {
    return { action: "confirm-exit", target: "splash", reason: "top_level_exit_confirm" };
  }

  if (snap.inPlay) {
    return {
      action: "confirm-leave-play",
      target: "play",
      reason: "leave_play_to_starchart_confirm",
    };
  }

  return { action: "confirm-exit", target: "root", reason: "root_exit_confirm" };
}

/**
 * Create a small history-backed stack helper for Web / Capacitor shells.
 * Each push overlays a sentinel history entry so Android back / popstate
 * maps to layered close instead of leaving the SPA.
 */
export function createHistoryBridge({
  historyObj = typeof history !== "undefined" ? history : null,
  locationObj = typeof location !== "undefined" ? location : null,
  stateKey = "astralNav",
} = {}) {
  let depth = 0;
  let suppressPop = false;

  function pushLayer(name) {
    if (!historyObj || !locationObj) return;
    try {
      historyObj.pushState({ [stateKey]: name, depth: depth + 1 }, "", locationObj.href);
      depth += 1;
    } catch (_) {
      /* ignore quota / security errors in odd WebViews */
    }
  }

  function beginSession() {
    if (!historyObj || !locationObj) return;
    try {
      historyObj.replaceState({ [stateKey]: "root", depth: 0 }, "", locationObj.href);
      depth = 0;
    } catch (_) {}
  }

  function onPopState(ev, handleBackPress) {
    if (suppressPop) {
      suppressPop = false;
      return { suppressed: true };
    }
    const decision = handleBackPress();
    // If we closed a layer (or noop'd), re-push a sentinel so the next OS back
    // still lands in our handler instead of exiting the WebView.
    if (decision && decision.action !== "exit") {
      suppressPop = true;
      pushLayer("sentinel");
      // Allow the next real pop after the synthetic push settles.
      queueMicrotask(() => {
        suppressPop = false;
      });
    }
    return decision;
  }

  return { pushLayer, beginSession, onPopState, getDepth: () => depth };
}

export const NavStack = { LAYER_ORDER, decideBack, createHistoryBridge };
