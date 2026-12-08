/**
 * Board render governor: full for interaction, ambient for idle animation, sleep for on-demand drawing.
 *
 * Busy covers motion tweens, particles, flashes, camera changes, hint preview pulses,
 * reset-hold, replay playback, and explicit wake() from input / visibility.
 */

export function createRenderGovernor(options = {}) {
  const idleGraceMs = options.idleGraceMs ?? 700;
  const idleIntervalMs = options.idleIntervalMs ?? 0; // 0 = pause (draw only on wake)
  const ambientIntervalMs = options.ambientIntervalMs;
  const suspended = () => options.shouldSleep?.() || false;
  const nowFn = options.now || (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
  const scheduleRaf = options.scheduleRaf || ((fn) => requestAnimationFrame(fn));
  const cancelRaf = options.cancelRaf || ((id) => cancelAnimationFrame(id));
  const scheduleTimeout = options.scheduleTimeout || ((fn, ms) => setTimeout(fn, ms));
  const cancelTimeout = options.cancelTimeout || ((id) => clearTimeout(id));

  const busyReasons = new Set();
  let mode = "full";
  let lastBusyAt = nowFn();
  let lastWakeAt = nowFn();
  let rafId = 0;
  let timeoutId = 0;
  let running = false;
  let frameCb = null;
  let drawCount = 0;
  let fullDrawCount = 0;
  let idleDrawCount = 0;
  let wakeCount = 0;
  let lastFrameAt = 0;
  const recentIntervals = [];

  function clearTimers() {
    if (rafId) {
      cancelRaf(rafId);
      rafId = 0;
    }
    if (timeoutId) {
      cancelTimeout(timeoutId);
      timeoutId = 0;
    }
  }

  function recordInterval(ts) {
    if (lastFrameAt > 0) {
      recentIntervals.push(ts - lastFrameAt);
      if (recentIntervals.length > 120) recentIntervals.shift();
    }
    lastFrameAt = ts;
  }

  function meanInterval() {
    if (!recentIntervals.length) return 0;
    let s = 0;
    for (const v of recentIntervals) s += v;
    return s / recentIntervals.length;
  }

  function estimatedFps() {
    const m = meanInterval();
    return m > 0 ? 1000 / m : 0;
  }

  function isBusy() {
    return busyReasons.size > 0;
  }

  function syncMode(ts) {
    if (suspended() || ambientIntervalMs === 0) {
      mode = "sleep";
      return;
    }
    if (isBusy()) {
      lastBusyAt = ts;
      mode = "full";
      return;
    }
    if (ts - lastBusyAt >= idleGraceMs) mode = ambientIntervalMs > 0 ? "ambient" : "idle";
    else mode = "full";
  }

  function scheduleNext(ts) {
    if (!running || !frameCb) return;
    clearTimers();
    syncMode(ts);
    if (mode === "full") {
      rafId = scheduleRaf(tick);
      return;
    }
    // Idle: pause entirely, or rare heartbeat redraw.
    const interval = ambientIntervalMs ?? idleIntervalMs;
    if (mode !== "sleep" && interval > 0) {
      timeoutId = scheduleTimeout(() => tick(nowFn()), interval);
    }
  }

  function tick(ts) {
    rafId = 0;
    timeoutId = 0;
    if (!running || !frameCb) return;
    const t = typeof ts === "number" ? ts : nowFn();
    syncMode(t);
    if (mode === "sleep") return;
    if (mode === "full" && ambientIntervalMs !== undefined && lastFrameAt && t - lastFrameAt < 1000 / 60 - 0.6) {
      scheduleNext(t);
      return;
    }
    frameCb(t, mode);
    drawCount += 1;
    if (mode !== "full") idleDrawCount += 1;
    else fullDrawCount += 1;
    recordInterval(t);
    scheduleNext(t);
  }

  function start(cb) {
    frameCb = cb;
    running = true;
    mode = "full";
    lastBusyAt = nowFn();
    clearTimers();
    scheduleNext(lastBusyAt);
  }

  function stop() {
    running = false;
    clearTimers();
  }

  function markBusy(reason) {
    if (!reason) return;
    busyReasons.add(String(reason));
    const ts = nowFn();
    lastBusyAt = ts;
    if (mode !== "full") scheduleNext(ts);
  }

  function clearBusy(reason) {
    if (!reason) return;
    const had = busyReasons.delete(String(reason));
    // Only start the idle grace clock when a real busy reason drops to empty.
    if (had && !isBusy()) lastBusyAt = nowFn();
  }

  function setBusy(reason, on) {
    if (on) markBusy(reason);
    else clearBusy(reason);
  }

  function wake(reason = "input") {
    wakeCount += 1;
    lastWakeAt = nowFn();
    lastBusyAt = lastWakeAt;
    // A wake is a deadline, not ownership of a busy flag.
    if (!rafId || suspended() || ambientIntervalMs === 0) scheduleNext(lastWakeAt);
  }

  /** Force an immediate draw callback without waiting for the next raf. */
  function requestDraw() {
    if (!frameCb || !running || (typeof document !== "undefined" && document.hidden)) return;
    const t = nowFn();
    frameCb(t, mode);
    drawCount += 1;
    if (mode === "idle") idleDrawCount += 1;
    else fullDrawCount += 1;
    recordInterval(t);
  }

  function resetMetrics() {
    drawCount = 0;
    fullDrawCount = 0;
    idleDrawCount = 0;
    wakeCount = 0;
    recentIntervals.length = 0;
    lastFrameAt = 0;
  }

  function getMetrics() {
    return {
      mode,
      running,
      busy: isBusy(),
      busyReasons: [...busyReasons],
      drawCount,
      fullDrawCount,
      idleDrawCount,
      wakeCount,
      estimatedFps: estimatedFps(),
      meanIntervalMs: meanInterval(),
      idleGraceMs,
      idleIntervalMs,
      ambientIntervalMs,
      lastBusyAt,
      lastWakeAt,
    };
  }

  /**
   * Sample FPS over a wall-clock window while optionally holding busy/idle.
   * Test helper — does not alter production scheduling beyond temporary busy.
   */
  async function sampleFps({ holdBusy = false, ms = 400, sleep } = {}) {
    const wait =
      sleep ||
      ((n) => new Promise((r) => setTimeout(r, n)));
    resetMetrics();
    if (holdBusy) markBusy("sample");
    else {
      busyReasons.clear();
      lastBusyAt = nowFn() - idleGraceMs - 1;
      scheduleNext(nowFn());
    }
    await wait(ms);
    const metrics = getMetrics();
    if (holdBusy) clearBusy("sample");
    return metrics;
  }

  return {
    start,
    stop,
    wake,
    markBusy,
    clearBusy,
    setBusy,
    isBusy,
    requestDraw,
    getMetrics,
    resetMetrics,
    sampleFps,
    get mode() {
      return mode;
    },
  };
}

export const RenderGovernor = { createRenderGovernor };
