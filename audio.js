import { I18n } from "./i18n.js";
import { overlayLogicallyOpen } from "./overlay-motion.js";
/**
 * Milestone 2 — Adaptive offline BGM + layered SFX director.
 * Picture-book audio: mute + independent BGM/SFX volumes, crossfade scenes.
 * Persistence keys are additive and never touch progress saves.
 */
export const AudioDirector = (() => {
  const MUTE_KEY = "astral_workshop_muted_v1";
  const BGM_VOL_KEY = "astral_workshop_bgm_vol_v1";
  const SFX_VOL_KEY = "astral_workshop_sfx_vol_v1";

  const TRACK_FILES = {
    cover: "audio/bgm_cover.ogg",
    north: "audio/bgm_north.ogg",
    east: "audio/bgm_east.ogg",
    south: "audio/bgm_south.ogg",
    west: "audio/bgm_west.ogg",
    starchart: "audio/bgm_starchart.ogg",
    seam: "audio/bgm_seam.ogg",
  };

  const TRACK_LABEL_KEYS = {
    cover: "ui.audio.trackCover",
    north: "ui.audio.trackNorth",
    east: "ui.audio.trackEast",
    south: "ui.audio.trackSouth",
    west: "ui.audio.trackWest",
    starchart: "ui.audio.trackChart",
    seam: "ui.audio.trackSeam",
  };
  const TRACK_LABELS = new Proxy(TRACK_LABEL_KEYS, {
    get(target, prop) {
      if (prop === Symbol.toStringTag) return "Object";
      if (typeof prop !== "string") return undefined;
      if (prop === "toJSON") return () => Object.fromEntries(Object.keys(target).map((k) => [k, I18n.t(target[k], null, k)]));
      const key = target[prop];
      return key ? I18n.t(key, null, prop) : undefined;
    },
    ownKeys(target) { return Reflect.ownKeys(target); },
    getOwnPropertyDescriptor(target, prop) {
      if (!(prop in target)) return undefined;
      return {
        configurable: true,
        enumerable: true,
        value: I18n.t(target[prop], null, prop),
      };
    },
  });

  /** PR-D: constellation lighting harmony overlay asset stem. */
  const HARMONY_SFX = "sfx_constellation_harmony";

  const systemSuspendReasons = new Set();

  const state = {
    muted: false,
    systemSuspended: false,
    bgmVolume: 0.55,
    sfxVolume: 0.7,
    unlocked: false,
    scene: "cover",
    trackId: null,
    ctx: null,
    buffers: null, // Map from AssetLoader
    masterGain: null,
    bgmGain: null,
    sfxGain: null,
    activeBgm: null, // { source, gain, trackId }
    fading: null,
    stepAlt: 0,
    lastHarmonyAt: 0,
  };

  function clamp01(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(1, n));
  }

  function loadSettings() {
    try {
      state.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch (_) {
      state.muted = false;
    }
    try {
      const bg = localStorage.getItem(BGM_VOL_KEY);
      if (bg != null && bg !== "") state.bgmVolume = clamp01(parseFloat(bg));
    } catch (_) {}
    try {
      const sx = localStorage.getItem(SFX_VOL_KEY);
      if (sx != null && sx !== "") state.sfxVolume = clamp01(parseFloat(sx));
    } catch (_) {}
  }

  function persist() {
    try {
      localStorage.setItem(MUTE_KEY, state.muted ? "1" : "0");
      localStorage.setItem(BGM_VOL_KEY, String(state.bgmVolume));
      localStorage.setItem(SFX_VOL_KEY, String(state.sfxVolume));
    } catch (_) {}
  }

  function ensureGraph() {
    if (!state.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      state.ctx = new AC();
    }
    if (!state.masterGain) {
      const ctx = state.ctx;
      state.masterGain = ctx.createGain();
      state.bgmGain = ctx.createGain();
      state.sfxGain = ctx.createGain();
      state.bgmGain.connect(state.masterGain);
      state.sfxGain.connect(state.masterGain);
      state.masterGain.connect(ctx.destination);
      applyGains(true);
    }
    return state.ctx;
  }

  function effectiveMuted() {
    return !!(state.muted || state.systemSuspended);
  }

  function applyGains(instant) {
    const ctx = state.ctx;
    if (!ctx || !state.masterGain) return;
    const now = ctx.currentTime;
    const silent = effectiveMuted();
    const master = silent ? 0 : 1;
    const bg = silent ? 0 : state.bgmVolume * 0.55;
    const sx = silent ? 0 : state.sfxVolume;
    if (instant) {
      state.masterGain.gain.value = master;
      state.bgmGain.gain.value = bg;
      state.sfxGain.gain.value = sx;
    } else {
      state.masterGain.gain.cancelScheduledValues(now);
      state.bgmGain.gain.cancelScheduledValues(now);
      state.sfxGain.gain.cancelScheduledValues(now);
      state.masterGain.gain.setTargetAtTime(master, now, 0.03);
      state.bgmGain.gain.setTargetAtTime(bg, now, 0.04);
      state.sfxGain.gain.setTargetAtTime(sx, now, 0.03);
    }
  }

  function syncUI() {
    const icon = document.getElementById("muteIcon");
    if (icon) {
      icon.src = state.muted
        ? "./assets/m7-unified/ui/icon_sound_off.png"
        : "./assets/m7-unified/ui/icon_sound_on.png";
    }
    const btn = document.getElementById("btnMute");
    if (btn) {
      btn.setAttribute("aria-pressed", state.muted ? "true" : "false");
      btn.setAttribute("aria-label", state.muted ? I18n.t("ui.audio.unmuteAria") : I18n.t("ui.audio.muteAria"));
      btn.title = state.muted ? I18n.t("ui.audio.mutedTitle") : I18n.t("ui.audio.unmutedTitle");
    }
    const muteToggle = document.getElementById("audioMuteToggle");
    if (muteToggle) {
      muteToggle.checked = !!state.muted;
      muteToggle.setAttribute("aria-checked", state.muted ? "true" : "false");
    }
    const bgm = document.getElementById("audioBgmVol");
    if (bgm) {
      bgm.value = String(Math.round(state.bgmVolume * 100));
      bgm.disabled = !!state.muted;
    }
    const sfx = document.getElementById("audioSfxVol");
    if (sfx) {
      sfx.value = String(Math.round(state.sfxVolume * 100));
      sfx.disabled = !!state.muted;
    }
    const track = document.getElementById("audioTrackLabel");
    if (track) {
      const id = state.trackId || state.scene || "cover";
      track.textContent = TRACK_LABELS[id] || id;
      track.dataset.track = id;
    }
    const panel = document.getElementById("audioPanel");
    if (panel) panel.dataset.muted = state.muted ? "1" : "0";
  }

  function getBuffer(name) {
    const map = state.buffers;
    if (!map) return null;
    if (map.has(name)) return map.get(name);
    const base = String(name).split("/").pop().replace(/\.(ogg|wav|mp3)$/i, "");
    if (map.has(base)) return map.get(base);
    const asPath = name.startsWith("audio/") ? name : "audio/" + name;
    if (map.has(asPath)) return map.get(asPath);
    if (map.has(asPath.replace(/\.ogg$/i, ".wav"))) return map.get(asPath.replace(/\.ogg$/i, ".wav"));
    return null;
  }

  function stopSource(node, when) {
    if (!node) return;
    try {
      node.stop(when);
    } catch (_) {}
    try {
      node.disconnect();
    } catch (_) {}
  }

  function startBgmSource(trackId, gainValue) {
    const ctx = ensureGraph();
    if (!ctx) return null;
    const file = TRACK_FILES[trackId];
    if (!file) return null;
    const buf = getBuffer(file) || getBuffer(file.replace(/\.ogg$/i, ".wav")) || getBuffer(trackId.replace(/^/, "bgm_"));
    if (!buf) return null;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    g.gain.value = gainValue;
    src.buffer = buf;
    src.loop = true;
    src.connect(g);
    g.connect(state.bgmGain);
    try {
      src.start(0);
    } catch (_) {
      return null;
    }
    return { source: src, gain: g, trackId };
  }

  function crossfadeTo(trackId, durSec) {
    const nextId = TRACK_FILES[trackId] ? trackId : "cover";
    if (state.trackId === nextId && state.activeBgm) return;
    const ctx = ensureGraph();
    if (!ctx) {
      state.trackId = nextId;
      syncUI();
      return;
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    const dur = Math.max(0.15, durSec == null ? 0.85 : durSec);
    const now = ctx.currentTime;
    const incoming = startBgmSource(nextId, 0.0001);
    const prev = state.activeBgm;
    if (!incoming) {
      // Graceful fallback: keep previous or mark desired track.
      state.trackId = nextId;
      syncUI();
      return;
    }
    incoming.gain.gain.cancelScheduledValues(now);
    incoming.gain.gain.setValueAtTime(0.0001, now);
    incoming.gain.gain.exponentialRampToValueAtTime(1.0, now + dur);
    if (prev && prev.gain) {
      prev.gain.gain.cancelScheduledValues(now);
      const cur = Math.max(0.0001, prev.gain.gain.value || 1);
      prev.gain.gain.setValueAtTime(cur, now);
      prev.gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      const old = prev;
      setTimeout(() => {
        stopSource(old.source, 0);
        try {
          old.gain.disconnect();
        } catch (_) {}
      }, Math.ceil(dur * 1000) + 40);
    }
    state.activeBgm = incoming;
    state.trackId = nextId;
    syncUI();
  }

  function sceneFromWorld(rawWorld, opts) {
    if (opts && opts.cover) return "cover";
    if (opts && opts.starchart) return "starchart";
    const s = String(rawWorld || "").toLowerCase();
    if (s.indexOf("east") >= 0 || s.indexOf("mercury") >= 0 || s.indexOf("mirror") >= 0) return "east";
    if (s.indexOf("south") >= 0 || s.indexOf("tidal") >= 0) return "south";
    if (s.indexOf("west") >= 0 || s.indexOf("prism") >= 0) return "west";
    if (
      s.indexOf("seam") >= 0 ||
      s.indexOf("hxm") >= 0 ||
      s.indexOf("fusion") >= 0 ||
      s.indexOf("hub") >= 0
    ) {
      return "seam";
    }
    if (s.indexOf("north") >= 0 || s.indexOf("clockwork") >= 0) return "north";
    return "north";
  }

  function setScene(scene, opts) {
    const id = TRACK_FILES[scene] ? scene : sceneFromWorld(scene, opts);
    state.scene = id;
    if (!state.unlocked && !(opts && opts.force)) {
      state.trackId = id;
      syncUI();
      return;
    }
    crossfadeTo(id, opts && opts.dur);
  }

  function unlock() {
    const ctx = ensureGraph();
    if (!ctx) return;
    const run = () => {
      state.unlocked = true;
      if (state.scene) crossfadeTo(state.scene, 0.6);
    };
    if (ctx.state === "suspended") {
      ctx.resume().then(run).catch(run);
    } else {
      run();
    }
  }

  function setSystemSuspended(reason, suspended) {
    const key = String(reason || "system");
    if (suspended) systemSuspendReasons.add(key);
    else systemSuspendReasons.delete(key);
    const next = systemSuspendReasons.size > 0;
    if (next === state.systemSuspended) return next;
    state.systemSuspended = next;
    applyGains(true);
    if (state.ctx) {
      if (next && state.ctx.state === "running" && typeof state.ctx.suspend === "function") {
        state.ctx.suspend().catch(() => {});
      } else if (!next && state.unlocked && state.ctx.state === "suspended" && typeof state.ctx.resume === "function") {
        state.ctx.resume().catch(() => {});
      }
    }
    return next;
  }

  function setMuted(m) {
    state.muted = !!m;
    persist();
    applyGains(false);
    syncUI();
  }

  function toggleMute() {
    setMuted(!state.muted);
  }

  function setBgmVolume(v) {
    state.bgmVolume = clamp01(v);
    persist();
    applyGains(false);
    syncUI();
  }

  function setSfxVolume(v) {
    state.sfxVolume = clamp01(v);
    persist();
    applyGains(false);
    syncUI();
  }

  function chime(kind) {
    if (effectiveMuted() || state.sfxVolume <= 0.001) return;
    try {
      const ctx = ensureGraph();
      if (!ctx) return;
      if (ctx.state === "suspended") ctx.resume();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = kind === "ok" ? 660 : kind === "win" ? 880 : kind === "undo" ? 420 : 220;
      g.gain.value = 0.04 * state.sfxVolume;
      o.connect(g);
      g.connect(state.sfxGain || ctx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      o.stop(ctx.currentTime + 0.2);
    } catch (_) {}
  }

  function play(name, fallbackKind, opts) {
    if (effectiveMuted() || state.sfxVolume <= 0.001) return false;
    try {
      const ctx = ensureGraph();
      if (!ctx) {
        chime(fallbackKind || "ok");
        return false;
      }
      if (ctx.state === "suspended") ctx.resume();
      const buf = getBuffer(name);
      if (!buf) {
        chime(fallbackKind || "ok");
        return false;
      }
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      let rate = 1;
      let vol = 0.85;
      if (opts && opts.playbackRate) rate = opts.playbackRate;
      if (opts && opts.gain != null) vol = opts.gain;
      if (name === "sfx_step" || String(name).indexOf("sfx_step") >= 0) {
        state.stepAlt = (state.stepAlt + 1) % 5;
        rate = 0.94 + state.stepAlt * 0.03 + (Math.random() * 0.04 - 0.02);
        vol = 0.62;
      }
      src.buffer = buf;
      src.playbackRate.value = rate;
      if (opts && opts.attack != null) {
        // Soft attack for layered overlays (e.g. constellation harmony) — zero click
        const now = ctx.currentTime;
        const attack = Math.max(0.004, opts.attack);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), now + attack);
      } else {
        g.gain.value = vol;
      }
      src.connect(g);
      g.connect(state.sfxGain || ctx.destination);
      src.start();
      return true;
    } catch (_) {
      chime(fallbackKind || "ok");
      return false;
    }
  }

  /**
   * PR-D: play constellation lighting harmony overlay.
   * Routes through sfxGain so mute + 音效 slider + master apply.
   */
  function playHarmonyOverlay(opts) {
    const o = opts || {};
    if (state.muted || state.sfxVolume <= 0.001) return false;
    const now = typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    if (!o.force && now - state.lastHarmonyAt < 400) return false;
    state.lastHarmonyAt = now;
    return play(HARMONY_SFX, "win", {
      gain: o.gain != null ? o.gain : 0.55,
      attack: o.attack != null ? o.attack : 0.04,
      playbackRate: o.playbackRate,
    });
  }

  function astralAudioLayer() {
    try {
      const api = typeof window !== "undefined" ? window.__ASTRAL_M2__ : null;
      if (api && typeof api.openAudioPanel === "function" && typeof api.closeAudioPanel === "function") return api;
    } catch (_) {}
    return null;
  }

  function bindPanel() {
    const btn = document.getElementById("btnMute");
    const panel = document.getElementById("audioPanel");
    const backdrop = document.getElementById("audioPanelBackdrop");
    if (btn && panel) {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        unlock();
        const api = astralAudioLayer();
        if (api) {
          if (overlayLogicallyOpen(panel, { mode: "class" })) api.closeAudioPanel();
          else {
            api.openAudioPanel();
            play("sfx_ui_tap", "ok", { gain: 0.45 });
          }
          return;
        }
        const open = panel.classList.toggle("open");
        panel.setAttribute("aria-hidden", open ? "false" : "true");
        if (backdrop) {
          backdrop.hidden = !open;
          backdrop.classList.toggle("open", open);
        }
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        if (open) play("sfx_ui_tap", "ok", { gain: 0.45 });
      });
    }
    if (backdrop && panel) {
      backdrop.addEventListener("click", () => {
        const api = astralAudioLayer();
        if (api) {
          api.closeAudioPanel();
          return;
        }
        panel.classList.remove("open");
        panel.setAttribute("aria-hidden", "true");
        backdrop.hidden = true;
        backdrop.classList.remove("open");
        if (btn) btn.setAttribute("aria-expanded", "false");
      });
    }
    const muteToggle = document.getElementById("audioMuteToggle");
    if (muteToggle) {
      muteToggle.addEventListener("change", () => {
        unlock();
        setMuted(!!muteToggle.checked);
        play("sfx_ui_tap", "ok", { gain: 0.4 });
      });
    }
    const bgm = document.getElementById("audioBgmVol");
    if (bgm) {
      bgm.addEventListener("input", () => {
        unlock();
        setBgmVolume(parseInt(bgm.value, 10) / 100);
      });
    }
    const sfx = document.getElementById("audioSfxVol");
    if (sfx) {
      sfx.addEventListener("input", () => {
        unlock();
        setSfxVolume(parseInt(sfx.value, 10) / 100);
      });
      sfx.addEventListener("change", () => play("sfx_ui_tap", "ok", { gain: 0.35 }));
    }
    const closeBtn = document.getElementById("audioPanelClose");
    if (closeBtn && panel) {
      closeBtn.addEventListener("click", () => {
        const api = astralAudioLayer();
        if (api) {
          api.closeAudioPanel();
          play("sfx_ui_tap", "ok", { gain: 0.35 });
          return;
        }
        panel.classList.remove("open");
        panel.setAttribute("aria-hidden", "true");
        if (backdrop) {
          backdrop.hidden = true;
          backdrop.classList.remove("open");
        }
        if (btn) btn.setAttribute("aria-expanded", "false");
        play("sfx_ui_tap", "ok", { gain: 0.35 });
      });
    }
    // Hover / tap SFX on wood controls (lightweight, rate-limited).
    let hoverAt = 0;
    document.addEventListener(
      "pointerover",
      (e) => {
        const t = e.target && e.target.closest
          ? e.target.closest(".wood-seal, .wood-plaque, .wood-ribbon, .action-chip, .hint-tier-btn, .star-node, .storybook-btn-primary, .storybook-btn-secondary")
          : null;
        if (!t) return;
        const now = performance.now();
        if (now - hoverAt < 90) return;
        hoverAt = now;
        if (e.pointerType === "mouse") play("sfx_ui_hover", "ok", { gain: 0.28 });
      },
      true
    );
  }

  function init(assetLoader) {
    loadSettings();
    state.buffers = assetLoader ? assetLoader.audioBuffers : null;
    if (assetLoader && assetLoader.audioCtx) state.ctx = assetLoader.audioCtx;
    ensureGraph();
    applyGains(true);
    syncUI();
    bindPanel();
    const unlockOnce = () => {
      unlock();
      window.removeEventListener("pointerdown", unlockOnce, true);
      window.removeEventListener("keydown", unlockOnce, true);
      window.removeEventListener("touchstart", unlockOnce, true);
    };
    window.addEventListener("pointerdown", unlockOnce, true);
    window.addEventListener("keydown", unlockOnce, true);
    window.addEventListener("touchstart", unlockOnce, true);
  }

  return {
    MUTE_KEY,
    BGM_VOL_KEY,
    SFX_VOL_KEY,
    HARMONY_SFX,
    TRACK_FILES,
    TRACK_LABELS,
    init,
    unlock,
    ensure: ensureGraph,
    setMuted,
    setSystemSuspended,
    toggleMute,
    setBgmVolume,
    setSfxVolume,
    get muted() {
      return state.muted;
    },
    get systemSuspended() {
      return state.systemSuspended;
    },
    get bgmVolume() {
      return state.bgmVolume;
    },
    get sfxVolume() {
      return state.sfxVolume;
    },
    get trackId() {
      return state.trackId;
    },
    get scene() {
      return state.scene;
    },
    play,
    playHarmonyOverlay,
    chime,
    setScene,
    sceneFromWorld,
    crossfadeTo,
    syncUI,
    loadSettings,
    persist,
    /** Test helper — apply settings without DOM. */
    _testSet(partial) {
      if (!partial) return getSnapshot();
      if ("muted" in partial) state.muted = !!partial.muted;
      if ("bgmVolume" in partial) state.bgmVolume = clamp01(partial.bgmVolume);
      if ("sfxVolume" in partial) state.sfxVolume = clamp01(partial.sfxVolume);
      if ("scene" in partial) state.scene = partial.scene;
      if ("trackId" in partial) state.trackId = partial.trackId;
      persist();
      return getSnapshot();
    },
  };

  function getSnapshot() {
    return {
      muted: state.muted,
      bgmVolume: state.bgmVolume,
      sfxVolume: state.sfxVolume,
      scene: state.scene,
      trackId: state.trackId,
    };
  }
})();

export default AudioDirector;
