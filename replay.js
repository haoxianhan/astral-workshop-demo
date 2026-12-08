/**
 * Milestone 3 — deterministic clear replay driven by WASM applyToken.
 * Does not write save progress; host must gate saveProgress while active.
 */
export const ReplayViewer = (() => {
  function createController(host) {
    let tokens = [];
    let index = 0; // number of applied tokens (0 = initial)
    let playing = false;
    let speed = 1; // 1 or 2
    let timer = 0;
    let active = false;
    let levelJson = "";
    let onChange = null;

    function emit() {
      if (typeof onChange === "function") {
        onChange({
          active,
          playing,
          speed,
          index,
          total: tokens.length,
          token: index > 0 ? tokens[index - 1] : null,
        });
      }
    }

    async function seek(to) {
      const target = Math.max(0, Math.min(tokens.length, to | 0));
      if (!host || !host.module || !levelJson) return;
      host.module.loadLevel(levelJson);
      for (let i = 0; i < target; i++) {
        const raw = host.module.applyToken(tokens[i]);
        const res = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (res && res.rejected) break;
      }
      index = target;
      if (typeof host.syncFromModule === "function") host.syncFromModule({ silent: true });
      emit();
    }

    function stopTimer() {
      if (timer) {
        clearTimeout(timer);
        timer = 0;
      }
    }

    function scheduleNext() {
      stopTimer();
      if (!playing || !active) return;
      if (index >= tokens.length) {
        playing = false;
        emit();
        return;
      }
      const delay = speed >= 2 ? 140 : 280;
      timer = setTimeout(async () => {
        await seek(index + 1);
        if (playing) scheduleNext();
      }, delay);
    }

    return {
      get active() { return active; },
      get playing() { return playing; },
      get speed() { return speed; },
      get index() { return index; },
      get total() { return tokens.length; },
      get tokens() { return tokens.slice(); },
      setOnChange(fn) { onChange = fn; },

      async open(opts) {
        const o = opts || {};
        tokens = Array.isArray(o.tokens) ? o.tokens.slice() : [];
        levelJson = o.levelJson || "";
        if (!levelJson || !tokens.length) throw new Error("empty_replay");
        active = true;
        playing = false;
        speed = 1;
        stopTimer();
        await seek(0);
        emit();
      },

      async close() {
        stopTimer();
        playing = false;
        active = false;
        emit();
        if (typeof host.onClose === "function") await host.onClose();
      },

      play() {
        if (!active) return;
        if (index >= tokens.length) seek(0).then(() => {
          playing = true;
          emit();
          scheduleNext();
        });
        else {
          playing = true;
          emit();
          scheduleNext();
        }
      },

      pause() {
        playing = false;
        stopTimer();
        emit();
      },

      togglePlay() {
        if (playing) this.pause();
        else this.play();
      },

      async stepForward() {
        this.pause();
        if (index < tokens.length) await seek(index + 1);
      },

      async stepBack() {
        this.pause();
        if (index > 0) await seek(index - 1);
      },

      toggleSpeed() {
        speed = speed >= 2 ? 1 : 2;
        emit();
        if (playing) scheduleNext();
      },

      /** Pure helper: replay tokens through a WASM module, return final hash. */
      async verifyDeterministic(module, json, history) {
        if (!module.loadLevel(json)) return { ok: false, error: "load" };
        const start = module.currentHash();
        for (const t of history || []) {
          const raw = module.applyToken(t);
          const res = typeof raw === "string" ? JSON.parse(raw) : raw;
          if (res && res.rejected) return { ok: false, error: "rejected", token: t, hash: module.currentHash() };
        }
        const state = JSON.parse(module.getState());
        return {
          ok: true,
          start,
          hash: state.hash || module.currentHash(),
          won: !!state.won,
          steps: (history || []).length,
        };
      },
    };
  }

  return { createController };
})();

export default ReplayViewer;
