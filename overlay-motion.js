/**
 * Overlay four-state presenter: enter → shown → exit → hidden.
 *
 * Default surface is opacity only (enter 200ms / exit 160ms, Art curves).
 * Callers can pass other durations and watchProperty (drawer transform,
 * bubble scale, splash opacity). Exit start flips the logical phase,
 * aria-hidden, and inert immediately. Visual display / HTML hidden waits
 * for transitionend on watchProperty (or a short fallback timer).
 * still() skips the wait and hides in the same turn.
 *
 * Callers must not treat CSS class "open" or the hidden attribute as the
 * navigation bit during exit: use overlayLogicallyOpen().
 */

export const OVERLAY_ENTER_MS = 200;
export const OVERLAY_EXIT_MS = 160;
export const OVERLAY_EASE_IN = "cubic-bezier(0.22, 1, 0.36, 1)";
export const OVERLAY_EASE_OUT = "cubic-bezier(0.4, 0, 1, 1)";

/** M2+S1 surface tokens. Overlay 200/160 stays on OVERLAY_* above. */
export const DRAWER_ENTER_MS = 240;
export const DRAWER_EXIT_MS = 180;
export const BUBBLE_ENTER_MS = 180;
export const BUBBLE_EXIT_MS = 140;
export const REPLAY_DOCK_ENTER_MS = 160;
export const REPLAY_DOCK_EXIT_MS = 140;
export const SPLASH_DISSOLVE_MS = 320;
export const SCENE_DISSOLVE_MS = 240;

export function overlayPhase(el) {
  return (el && el.dataset && el.dataset.overlayPhase) || "";
}

/**
 * True in enter/shown. Exit is logically closed while the layer is still painted.
 * Phase hidden is fully concealed, so a later raw .open / un-hide counts as open.
 * Without a phase, fall back to the pre-helper class / hidden check.
 */
export function overlayLogicallyOpen(el, { mode = "class" } = {}) {
  if (!el) return false;
  const phase = overlayPhase(el);
  if (phase === "enter" || phase === "shown") return true;
  // Exit stays closed while the layer is still painted. Hidden is fully
  // concealed, so a later raw .open / un-hide (viewport probes) counts again.
  if (phase === "exit") return false;
  if (phase === "hidden") {
    if (mode === "hidden") return !el.hidden;
    return !!(el.classList && el.classList.contains("open"));
  }
  if (mode === "hidden") return !el.hidden;
  if (typeof el.hasAttribute === "function" && el.hasAttribute("hidden") && el.hidden) return false;
  return !!(el.classList && el.classList.contains("open"));
}

export function createOverlayMotion({
  still = () => false,
  enterMs = OVERLAY_ENTER_MS,
  exitMs = OVERLAY_EXIT_MS,
  watchProperty = "opacity",
  transitionTarget = null,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
} = {}) {
  const tokens = new WeakMap();

  function token(el) {
    let t = tokens.get(el);
    if (!t) {
      t = { gen: 0, timer: 0, onEnd: null, node: null };
      tokens.set(el, t);
    }
    return t;
  }

  function watchNode(el) {
    if (typeof transitionTarget === "function") return transitionTarget(el) || el;
    return el;
  }

  function cancelWatch(el) {
    const t = token(el);
    t.gen += 1;
    if (t.timer) {
      clearTimer(t.timer);
      t.timer = 0;
    }
    if (t.onEnd && t.node && typeof t.node.removeEventListener === "function") {
      t.node.removeEventListener("transitionend", t.onEnd);
    }
    t.onEnd = null;
    t.node = null;
  }

  function reveal(el, mode) {
    el.classList.add("overlay-motion");
    if (mode === "hidden") el.hidden = false;
    else el.classList.add("open");
  }

  function conceal(el, mode) {
    el.dataset.overlayPhase = "hidden";
    el.classList.remove("overlay-motion", "overlay-shown", "overlay-exit", "overlay-instant");
    el.inert = false;
    if (mode === "hidden") el.hidden = true;
    else el.classList.remove("open");
  }

  function watchTransition(el, expectPhase, onDone, ms) {
    const t = token(el);
    const node = watchNode(el);
    const gen = t.gen;
    let settled = false;
    const finish = () => {
      if (settled || t.gen !== gen) return;
      if (el.dataset.overlayPhase !== expectPhase) return;
      settled = true;
      if (t.onEnd && t.node && typeof t.node.removeEventListener === "function") {
        t.node.removeEventListener("transitionend", t.onEnd);
      }
      t.onEnd = null;
      t.node = null;
      if (t.timer) {
        clearTimer(t.timer);
        t.timer = 0;
      }
      onDone();
    };
    const onEnd = (ev) => {
      if (!ev || ev.target !== node) return;
      if (ev.propertyName && ev.propertyName !== watchProperty) return;
      finish();
    };
    t.onEnd = onEnd;
    t.node = node;
    if (typeof node.addEventListener === "function") node.addEventListener("transitionend", onEnd);
    t.timer = setTimer(finish, ms + 48);
  }

  function open(el, { mode = "class" } = {}) {
    if (!el) return "missing";
    const phase = overlayPhase(el);
    if (still()) {
      cancelWatch(el);
      reveal(el, mode);
      el.inert = false;
      el.setAttribute("aria-hidden", "false");
      el.classList.remove("overlay-exit");
      el.classList.add("overlay-shown", "overlay-instant");
      el.dataset.overlayPhase = "shown";
      return "shown";
    }
    if (phase === "enter" || phase === "shown") {
      el.inert = false;
      el.setAttribute("aria-hidden", "false");
      return phase;
    }
    cancelWatch(el);
    reveal(el, mode);
    el.inert = false;
    el.setAttribute("aria-hidden", "false");
    el.classList.remove("overlay-exit", "overlay-shown", "overlay-instant");
    el.dataset.overlayPhase = "enter";
    if (typeof el.offsetWidth === "number") void el.offsetWidth;
    el.classList.add("overlay-shown");
    watchTransition(el, "enter", () => {
      if (el.dataset.overlayPhase === "enter") el.dataset.overlayPhase = "shown";
    }, enterMs);
    return "enter";
  }

  function close(el, { mode = "class", onExitStart, onHidden } = {}) {
    if (!el) return "missing";
    if (!overlayLogicallyOpen(el, { mode })) return "already-closed";
    cancelWatch(el);
    el.dataset.overlayPhase = "exit";
    el.setAttribute("aria-hidden", "true");
    el.inert = true;
    const finish = () => {
      if (el.dataset.overlayPhase !== "exit") return;
      conceal(el, mode);
      if (typeof onHidden === "function") onHidden();
    };
    if (still()) {
      // Logical/a11y close first, then same-turn conceal. No opacity transition.
      if (typeof onExitStart === "function") onExitStart();
      el.classList.add("overlay-instant");
      finish();
      return "hidden";
    }
    // Arm the exit opacity transition before onExitStart. Focus return flushes
    // layout; dropping .overlay-shown first would commit opacity 0 with no
    // transition, and the 160ms fade would never run.
    el.classList.remove("overlay-instant", "overlay-shown");
    el.classList.add("overlay-motion", "overlay-exit");
    if (typeof onExitStart === "function") onExitStart();
    watchTransition(el, "exit", finish, exitMs);
    return "exit";
  }

  return {
    open,
    close,
    isOpen: (el, opts) => overlayLogicallyOpen(el, opts),
  };
}
