/**
 * PR-F — W3C Gamepad API adapter (standard mapping).
 * Polls only while a real pad is connected; idle when none (no RAF of its own).
 */
export const GAMEPAD_DEADZONE = 0.28;
export const GAMEPAD_REPEAT_INITIAL_MS = 280;
export const GAMEPAD_REPEAT_MS = 110;

/** Standard mapping indices (W3C). */
export const GP_BTN = Object.freeze({
  A: 0, // Cross — confirm
  B: 1, // Circle — cancel / undo / back
  X: 2, // Square — context (mirror / wait)
  Y: 3, // Triangle — hint
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  Select: 8,
  Start: 9,
  L3: 10,
  R3: 11,
  DPadUp: 12,
  DPadDown: 13,
  DPadLeft: 14,
  DPadRight: 15,
});

/**
 * @typedef {'move-n'|'move-s'|'move-e'|'move-w'|'confirm'|'back'|'special'|'special-alt'|'hint'|'shoulder-l'|'shoulder-r'|'menu'|'focus-n'|'focus-s'|'focus-e'|'focus-w'} GamepadAction
 */

/**
 * Apply deadzone to a stick axis.
 * @param {number} v
 * @param {number} [dz]
 */
export function applyDeadzone(v, dz = GAMEPAD_DEADZONE) {
  const n = Number(v) || 0;
  if (Math.abs(n) < dz) return 0;
  const sign = n < 0 ? -1 : 1;
  return sign * ((Math.abs(n) - dz) / (1 - dz));
}

/**
 * @param {Gamepad|null|undefined} pad
 * @returns {{dx:number,dy:number,buttons:boolean[]}|null}
 */
export function readStandardPad(pad) {
  if (!pad || pad.mapping !== "standard") return null;
  const axes = pad.axes || [];
  const lx = applyDeadzone(axes[0]);
  const ly = applyDeadzone(axes[1]);
  const buttons = (pad.buttons || []).map((b) => !!(b && (b.pressed || b.value > 0.5)));
  return { dx: lx, dy: ly, buttons };
}

/**
 * Dominant direction from d-pad / left stick.
 * @returns {'N'|'S'|'E'|'W'|null}
 */
export function directionFromPad(sample) {
  if (!sample) return null;
  const b = sample.buttons;
  if (b[GP_BTN.DPadUp]) return "N";
  if (b[GP_BTN.DPadDown]) return "S";
  if (b[GP_BTN.DPadLeft]) return "W";
  if (b[GP_BTN.DPadRight]) return "E";
  const ax = sample.dx;
  const ay = sample.dy;
  if (ax === 0 && ay === 0) return null;
  if (Math.abs(ax) > Math.abs(ay)) return ax > 0 ? "E" : "W";
  return ay > 0 ? "S" : "N";
}

/**
 * Edge + repeat helper for held directions / buttons.
 */
export function createRepeatGate(opts = {}) {
  const initialMs = opts.initialMs ?? GAMEPAD_REPEAT_INITIAL_MS;
  const repeatMs = opts.repeatMs ?? GAMEPAD_REPEAT_MS;
  /** @type {Map<string,{downAt:number,lastFire:number}>} */
  const held = new Map();

  /**
   * @param {string} id
   * @param {boolean} down
   * @param {number} now
   * @returns {boolean} whether to fire now
   */
  function tick(id, down, now) {
    if (!down) {
      held.delete(id);
      return false;
    }
    const row = held.get(id);
    if (!row) {
      held.set(id, { downAt: now, lastFire: now });
      return true;
    }
    const sinceDown = now - row.downAt;
    const sinceFire = now - row.lastFire;
    const need = sinceDown < initialMs ? Infinity : repeatMs;
    if (sinceFire >= need) {
      row.lastFire = now;
      return true;
    }
    return false;
  }

  function reset() {
    held.clear();
  }

  return { tick, reset };
}

/**
 * Create a gamepad controller. Does not start its own RAF — caller drives `poll(now)`
 * from the board loop while connected, and stops when idle.
 *
 * @param {object} hooks
 * @param {(action: GamepadAction, detail?: object) => void} hooks.onAction
 * @param {(connected: boolean, pad?: Gamepad|null) => void} [hooks.onConnection]
 * @param {() => (Gamepad|null)[]} [hooks.getGamepads]
 * @param {() => boolean} [hooks.isPlayActive] — when true, dirs move pieces; else focus nav
 * @param {() => boolean} [hooks.hasOverlay] — B closes overlay first
 */
export function createGamepadController(hooks = {}) {
  const getGamepads = hooks.getGamepads || (() => {
    if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") return [];
    return [...navigator.getGamepads()];
  });
  const repeat = createRepeatGate();
  let connected = false;
  let lastIndex = -1;
  /** @type {boolean[]} */
  let prevButtons = [];
  let draws = 0;
  let listening = false;

  function activePad() {
    const pads = getGamepads();
    for (const p of pads) {
      if (p && p.connected && p.mapping === "standard") return p;
    }
    // Some browsers leave mapping empty but still use standard layout indices.
    for (const p of pads) {
      if (p && p.connected && (p.buttons?.length || 0) >= 12) return p;
    }
    return null;
  }

  function setConnected(next, pad) {
    if (next === connected) return;
    connected = next;
    if (!next) {
      repeat.reset();
      prevButtons = [];
      lastIndex = -1;
    }
    if (typeof hooks.onConnection === "function") hooks.onConnection(connected, pad || null);
  }

  function edgeButton(buttons, idx) {
    const down = !!buttons[idx];
    const was = !!prevButtons[idx];
    return down && !was;
  }

  /**
   * @param {number} now
   * @returns {{connected:boolean,draws:number}}
   */
  function poll(now) {
    const pad = activePad();
    if (!pad) {
      setConnected(false, null);
      return { connected: false, draws };
    }
    setConnected(true, pad);
    lastIndex = pad.index;
    draws += 1;

    const sample = readStandardPad({
      mapping: pad.mapping || "standard",
      axes: pad.axes || [],
      buttons: pad.buttons || [],
      connected: true,
    }) || {
      dx: applyDeadzone(pad.axes?.[0]),
      dy: applyDeadzone(pad.axes?.[1]),
      buttons: (pad.buttons || []).map((b) => !!(b && (b.pressed || b.value > 0.5))),
    };

    const play = typeof hooks.isPlayActive === "function" ? hooks.isPlayActive() : true;
    const dir = directionFromPad(sample);
    if (dir) {
      const action = play
        ? /** @type {GamepadAction} */ ("move-" + dir.toLowerCase())
        : /** @type {GamepadAction} */ ("focus-" + dir.toLowerCase());
      if (repeat.tick("dir:" + dir + ":" + (play ? "p" : "f"), true, now)) {
        hooks.onAction?.(action, { dir, play });
      }
    } else {
      repeat.tick("dir:N:p", false, now);
      repeat.tick("dir:S:p", false, now);
      repeat.tick("dir:E:p", false, now);
      repeat.tick("dir:W:p", false, now);
      repeat.tick("dir:N:f", false, now);
      repeat.tick("dir:S:f", false, now);
      repeat.tick("dir:E:f", false, now);
      repeat.tick("dir:W:f", false, now);
    }

    const b = sample.buttons;
    if (edgeButton(b, GP_BTN.A)) hooks.onAction?.("confirm");
    if (edgeButton(b, GP_BTN.B)) hooks.onAction?.("back");
    if (edgeButton(b, GP_BTN.X)) hooks.onAction?.("special");
    if (edgeButton(b, GP_BTN.LT)) hooks.onAction?.("special-alt");
    if (edgeButton(b, GP_BTN.Y)) hooks.onAction?.("hint");
    if (edgeButton(b, GP_BTN.LB)) hooks.onAction?.("shoulder-l");
    if (edgeButton(b, GP_BTN.RB)) hooks.onAction?.("shoulder-r");
    if (edgeButton(b, GP_BTN.Start) || edgeButton(b, GP_BTN.Select)) hooks.onAction?.("menu");

    prevButtons = b.slice();
    return { connected: true, draws };
  }

  function onEventConnected() {
    const pad = activePad();
    setConnected(!!pad, pad);
  }
  function onEventDisconnected() {
    const pad = activePad();
    setConnected(!!pad, pad);
  }

  function startListening(target = typeof window !== "undefined" ? window : null) {
    if (!target || listening) return;
    target.addEventListener("gamepadconnected", onEventConnected);
    target.addEventListener("gamepaddisconnected", onEventDisconnected);
    listening = true;
    onEventConnected();
  }

  function stopListening(target = typeof window !== "undefined" ? window : null) {
    if (!target || !listening) return;
    target.removeEventListener("gamepadconnected", onEventConnected);
    target.removeEventListener("gamepaddisconnected", onEventDisconnected);
    listening = false;
  }

  function getDraws() {
    return draws;
  }

  function resetDraws() {
    draws = 0;
  }

  function isConnected() {
    return connected;
  }

  return {
    poll,
    startListening,
    stopListening,
    isConnected,
    getDraws,
    resetDraws,
    activePad,
    GP_BTN,
  };
}

export default {
  GAMEPAD_DEADZONE,
  GAMEPAD_REPEAT_INITIAL_MS,
  GAMEPAD_REPEAT_MS,
  GP_BTN,
  applyDeadzone,
  readStandardPad,
  directionFromPad,
  createRepeatGate,
  createGamepadController,
};
