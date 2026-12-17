/* Astral Workshop web client — M7 storybook / 2.5D celadon terrace (WASM SSO) */
import { Narrative } from "./narrative.js";
import { contextActionsForLevel } from "./context-actions.js";
import { CausalPreview } from "./preview.js";
import { HintEngine } from "./hints.js";
import { AudioDirector } from "./audio.js";
import { AnonDiag } from "./anon-diag.js";
import { StarRating } from "./stars.js";
import { ShortCode } from "./shortcode.js";
import { ReplayViewer } from "./replay.js";
import { LevelEditor } from "./editor.js";
import { decideBack, createHistoryBridge } from "./navstack.js";
import {
  createOverlayMotion,
  overlayLogicallyOpen,
  DRAWER_ENTER_MS,
  DRAWER_EXIT_MS,
  BUBBLE_ENTER_MS,
  BUBBLE_EXIT_MS,
  REPLAY_DOCK_ENTER_MS,
  REPLAY_DOCK_EXIT_MS,
  SPLASH_DISSOLVE_MS,
  SCENE_DISSOLVE_MS,
} from "./overlay-motion.js";
import { createRenderGovernor } from "./render-governor.js";
import {
  boardGeometry, beamRoutes, paintOrder, drawIsland, drawIslandAccents, drawCanal, drawRays,
  drawMirrorLight, drawMirrorLink, drawControlRing, drawRipple, createJuice,
  resolveHeroSprite, detectHeroAction, isSlottedBox,
} from "./board-fx.js";
import { ShareCard } from "./share-card.js";
import { DailyChallenge } from "./daily-challenge.js";
import { BUILTIN_CHALLENGES, findBuiltin, localizedBuiltin } from "./builtin-challenges.js";
import { I18n, LOCALE_IDS, LOCALE_STORAGE_KEY } from "./i18n.js";
import { createGamepadController } from "./gamepad.js";
import { PortalSDK } from "./portal-sdk.js";
import {
  SaveMigration,
  normalizeProgress,
  exportSaveJson,
  exportSaveShortcode,
  importSavePayload,
  resetSave,
  readReducedMotion,
  writeReducedMotion,
  applyReducedMotionClass,
  REDUCED_MOTION_KEY,
} from "./save-migration.js";
import {
  PrbCodex,
  PROLOGUE_PAGES,
  DOMAIN_CEREMONIES,
  ENDING_CARD,
  loadFlags,
  saveFlags,
  findPendingCeremony,
  shouldShowEnding,
  evaluateLore,
  evaluateAchievements,
  buildEvalContext,
  domainComplete,
  localizeProloguePages,
  localizeCeremony,
  localizeEndingCard,
} from "./prb-codex.js";

(function () {
  "use strict";

  const FULL_BASE_CAMPAIGN_GROUPS = [
    { id: "north", label: "", ids: ["north_01","north_02","north_03","north_04","north_05","north_06","north_07","north_08","north_09"] },
    { id: "east", label: "", ids: ["east_01","east_02","east_03","east_04","east_05","east_06","east_07","east_08","east_09","east_10","east_11","east_12","east_13","east_14","east_15","east_16","east_17","east_18"] },
    { id: "south", label: "", ids: ["south_01","south_02","south_03","south_04","south_05","south_06","south_07","south_08","south_09","south_10","south_11","south_12","south_13","south_14"] },
    { id: "west", label: "", ids: ["west_01","west_02","west_03","west_04","west_05","west_06","west_07","west_08","west_09","west_10","west_11","west_12","west_13","west_14"] },
    { id: "seam", label: "", ids: [
      "hxm_01","hxm_02","hxm_03","hxm_04","hxm_05","hxm_06","hxm_07","hxm_08","hxm_09","hxm_10","hxm_11",
      "fusion_m2_01","fusion_m2_02","fusion_m2_03","fusion_m2_04","fusion_m2_05","fusion_m2_06",
      "fusion_m2_07","fusion_m2_08","fusion_m2_09","fusion_m2_10","fusion_m2_11","fusion_m2_12","fusion_m2_13","fusion_m2_14",
    ] },
  ];
  const CURATED_DEMO_MAP = (() => {
    try {
      const m = typeof window !== "undefined" ? window.__ASTRAL_DEMO_LEVELS__ : null;
      return m && typeof m === "object" && !Array.isArray(m) ? m : null;
    } catch (_) {
      return null;
    }
  })();
  const IS_CURATED_DEMO = !!CURATED_DEMO_MAP;
  const BASE_CAMPAIGN_GROUPS = IS_CURATED_DEMO
    ? FULL_BASE_CAMPAIGN_GROUPS.map((g) => {
        const allow = Array.isArray(CURATED_DEMO_MAP[g.id]) ? CURATED_DEMO_MAP[g.id] : [];
        const ids = allow.filter((id) => g.ids.includes(id));
        return { id: g.id, label: g.label, ids };
      }).filter((g) => g.ids.length > 0)
    : FULL_BASE_CAMPAIGN_GROUPS;
  const FULL_HIDDEN_LEVEL_IDS = [
    "hidden_01","hidden_02","hidden_03","hidden_04","hidden_05","hidden_06","hidden_07",
    "hidden_08","hidden_09","hidden_10","hidden_11","hidden_12","hidden_13","hidden_14",
    "hidden_15","hidden_16","hidden_17","hidden_18","hidden_19","hidden_20",
  ];
  const HIDDEN_LEVEL_IDS = IS_CURATED_DEMO ? [] : FULL_HIDDEN_LEVEL_IDS;
  const CAMPAIGN_GROUPS = HIDDEN_LEVEL_IDS.length
    ? BASE_CAMPAIGN_GROUPS.concat([
        { id: "hidden", label: "", ids: HIDDEN_LEVEL_IDS.slice(), hiddenTier: true },
      ])
    : BASE_CAMPAIGN_GROUPS.slice();
  const DEMO_LEVEL_IDS = IS_CURATED_DEMO ? [] : ["south_demo_01", "west_demo_01", "hxm_demo_01"];
  const BASE_LEVEL_IDS = BASE_CAMPAIGN_GROUPS.flatMap((g) => g.ids);
  const LEVEL_IDS = CAMPAIGN_GROUPS.flatMap((g) => g.ids);
  const SECTOR_GATE_IDS = IS_CURATED_DEMO
    ? BASE_CAMPAIGN_GROUPS.map((g) => g.ids[g.ids.length - 1]).filter(Boolean)
    : ["north_09", "east_18", "south_14", "west_14", "fusion_m2_14"];
  const DEBUG_MODE = (() => {
    try { return new URLSearchParams(location.search).get("debug") === "1"; }
    catch (_) { return false; }
  })();
  const FIRST_HINTS = {
    north_01: "",
    east_01: "",
    south_01: "",
    west_01: "",
    hxm_01: "",
  };

  const WORLD_LABEL_KEYS = {
    clockwork_north: "north", north: "north",
    mercury_east: "east", east: "east",
    tidal_south: "south", south: "south",
    prism_west: "west", west: "west",
    hxm: "seam", fusion_hxm: "seam", fusion_hxs: "seam",
    fusion_hxw: "seam", fusion_exs: "seam", fusion_exw: "seam", fusion_sxw: "seam",
    fusion: "seam", seam: "seam",
    hidden: "hidden", secret: "hidden",
  };

  function campaignLabel(id) {
    const map = {
      north: "ui.chart.zoneNorth",
      east: "ui.chart.zoneEast",
      south: "ui.chart.zoneSouth",
      west: "ui.chart.zoneWest",
      seam: "ui.chart.zoneSeam",
      hidden: "ui.chart.zoneHidden",
    };
    const g = CAMPAIGN_GROUPS.find((x) => x.id === id);
    return I18n.t(map[id] || "ui.chart.zoneNorth", null, g ? g.label : id);
  }

  function worldLabel(key) {
    const raw = String(key || "");
    const mapped = WORLD_LABEL_KEYS[raw] || WORLD_LABEL_KEYS[raw.toLowerCase()];
    if (mapped) return campaignLabel(mapped);
    return worldLabelFromRaw(raw);
  }

  /** Locale-aware stand-in for the old WORLD_LABELS map. */
  const WORLD_LABELS = new Proxy({}, {
    get(_t, prop) {
      if (typeof prop !== "string") return undefined;
      return worldLabel(prop);
    },
  });

  function isPrimaryTouch() {
    try {
      if (typeof matchMedia !== "function") return false;
      if (matchMedia("(pointer: coarse)").matches) return true;
      const touches = typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0;
      if (touches > 0 && matchMedia("(hover: none)").matches && !matchMedia("(pointer: fine)").matches) return true;
      if (!matchMedia("(any-pointer: fine)").matches && typeof window !== "undefined" && window.innerWidth < 760) return true;
      return false;
    } catch (_) {
      return false;
    }
  }

  function isDesktopPointer() {
    return !isPrimaryTouch();
  }

  function north01GuideKey() {
    return isPrimaryTouch() ? "ui.coach.swipe" : "ui.coach.desktop";
  }

  function deviceWhisper(levelId, whisper) {
    if (!isPrimaryTouch()) {
      const key = `levels.${levelId}.whisperDesktop`;
      if (I18n.has(key)) return I18n.t(key);
    }
    return whisper;
  }

  function firstHint(levelId) {
    if (levelId === "north_01") {
      const key = isPrimaryTouch() ? "ui.firstHints.north_01" : "ui.firstHints.north_01_desktop";
      if (I18n.has(key)) return I18n.t(key);
    }
    const key = `ui.firstHints.${levelId}`;
    if (I18n.has(key)) return I18n.t(key);
    return FIRST_HINTS[levelId] || "";
  }

  /** Split on ASCII/CJK middle dots so JA「北・…」does not keep a trailing 「・」. */
  function shortDomainName(full) {
    const s = String(full || "").trim();
    if (!s) return "";
    const head = s.split(/[·・]/)[0].trim();
    return head || s;
  }

  function formatDomainPiece(full, piece) {
    return shortDomainName(full) + " · " + piece;
  }

  let lastNarrativeKind = null; // "sector" | "whisper" | "clear" | null
  let lastBannerKey = null;
  let lastBannerVars = null;
  let lastBannerKind = "ok";

  const REJECT_ZH = new Proxy({}, {
    get(_t, prop) {
      if (typeof prop !== "string") return undefined;
      const snake = prop.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
      const key = "ui.reject." + snake;
      if (I18n.has(key)) return I18n.t(key);
      if (I18n.has("ui.reject." + prop)) return I18n.t("ui.reject." + prop);
      return prop;
    },
  });

  const Tile = { Floor: 0, Wall: 1, Water: 2, Goal: 3, Bridge: 4, SunkenBridge: 5, GateClosed: 6, GateOpen: 7, PhaseWall: 8 };
  const Kind = { Hero: 0, Box: 1, Mirror: 2, LilyPad: 3, SkippingStone: 4, BeamEmitter: 5 };

  const progressKey = "astral_workshop_progress_v1";
  const DIAG_KEY = "astral_workshop_diag_v1";
  const MUTE_KEY = AudioDirector.MUTE_KEY;
  const PRIVACY_ACK_KEY = "astral_workshop_privacy_ack_v1";
  // 正式独立 HTTPS 隐私政策网页链接（对应 docs/release/privacy.html 部署地址）
  const PRIVACY_POLICY_URL = "https://astral.haoxian.tech/privacy";
  const APP_VERSION = AnonDiag.VERSION;
  const DOMAIN_MAP = Object.freeze(
    Object.fromEntries(CAMPAIGN_GROUPS.map((g) => [g.id, g.ids.slice()]))
  );
  let narrativeFlags = loadFlags();
  let prologuePage = 0;
  let prologueReplay = false;
  let prologueAfterClose = null; // optional callback after skip/finish
  let ceremonyDomainId = null;
  let ceremonyReplay = false;
  let endingReplay = false;
  let ceremonyAnimTimer = 0;
  let pendingPostClearFlow = false;
  let codexTab = "lore";
  let gamepadToastTimer = 0;
  let reducedMotion = false;
  const systemMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let lowPower = false;
  try { lowPower = localStorage.getItem("astral_low_power_v1") === "1"; } catch (_) {}
  let syncSplashDust = () => {};
  let gamepadTimer = 0;
  const still = () => reducedMotion || systemMotion.matches || lowPower || navigator.connection?.saveData;
  const overlayMotion = createOverlayMotion({ still: () => still() });
  const drawerMotion = createOverlayMotion({
    still: () => still(),
    enterMs: DRAWER_ENTER_MS,
    exitMs: DRAWER_EXIT_MS,
    watchProperty: "transform",
    transitionTarget: (el) => (el.querySelector && el.querySelector(".hint-drawer-panel")) || el,
  });
  const bubbleMotion = createOverlayMotion({
    still: () => still(),
    enterMs: BUBBLE_ENTER_MS,
    exitMs: BUBBLE_EXIT_MS,
    watchProperty: "transform",
  });
  const dockMotion = createOverlayMotion({
    still: () => still(),
    enterMs: REPLAY_DOCK_ENTER_MS,
    exitMs: REPLAY_DOCK_EXIT_MS,
    watchProperty: "opacity",
  });
  const splashMotion = createOverlayMotion({
    still: () => still(),
    enterMs: SPLASH_DISSOLVE_MS,
    exitMs: SPLASH_DISSOLVE_MS,
    watchProperty: "opacity",
  });
  let playBgFadeTimer = 0;
  let playBgFadeGen = 0;
  let shortcodeKind = "challenge"; // challenge | save
  let gamepadFocusIndex = 0;
  const gamepadCtl = createGamepadController({
    onConnection: (connected) => {
      clearInterval(gamepadTimer);
      if (connected) gamepadTimer = setInterval(() => { if (!document.hidden) gamepadCtl.poll(performance.now()); }, 32);
      if (connected) {
        showGamepadToast(true);
        showBanner(I18n.t("ui.banner.gamepadConnected", null, I18n.t("ui.gamepad.connected")), "ok", { key: "ui.banner.gamepadConnected" });
        wakeBoard("input");
      } else {
        showBanner(I18n.t("ui.banner.gamepadDisconnected", null, I18n.t("ui.gamepad.disconnected")), "ok", { key: "ui.banner.gamepadDisconnected" });
      }
      syncBoardBusyFlags();
    },
    isPlayActive: () => {
      const snap = navSnapshot();
      const overlay = Object.entries(snap).some(([k, v]) => k !== "privacyConsent" && v);
      return !overlay && splashDismissed && !isOverlayOpen("#splash");
    },
    onAction: (action) => handleGamepadAction(action),
  });
  const RESET_HOLD_MS = 800;
  const SWIPE_MIN = 28;
  const MOVE_MS = 110;
  const UNDO_MS = 80;
  const SHAKE_MS = 120;
  const SHAKE_PX = 2;
  const CRATE_SQUASH_Y_DROP = 0.03;
  const MIRROR_FLASH_MS = 180;
  const WIN_MS = 520;
  const WIN_BLOOM_MS = 1480;
  const DUST_MS = 320;
  // Draw and the reject busy bit share one window. A shorter busy bit lets
  // ambient/idle freeze the cross on the last frame, or stop painting before it ends.
  const REJECT_FLASH_MS = 500;

  const AssetLoader = {
    manifest: null,
    images: new Map(),
    audioBuffers: new Map(),
    audioCtx: null,
    ready: false,
    async init() {
      try {
        const res = await fetch("./assets/manifest.json");
        this.manifest = await res.json();
      } catch (_) {
        this.manifest = { assets: [], fallback: "procedural" };
      }
      const entries = ((this.manifest && this.manifest.assets) || []).filter((a) => {
        const file = (a && (a.filename || a.path || a.file)) || "";
        return file && !/^store\//i.test(file) && file.indexOf("/store/") < 0;
      });
      // Prefer OGG over WAV for the same stem to save decode memory on mobile.
      const audioEntries = [];
      const otherEntries = [];
      const oggStems = new Set();
      entries.forEach((a) => {
        const file = (a && (a.filename || a.path || a.file)) || "";
        if (/\.ogg$/i.test(file)) {
          oggStems.add(file.replace(/\.ogg$/i, "").split("/").pop());
          audioEntries.push(a);
        } else if (/\.wav$/i.test(file)) {
          const stem = file.replace(/\.wav$/i, "").split("/").pop();
          if (!oggStems.has(stem)) audioEntries.push(a);
        } else if (/\.mp3$/i.test(file)) {
          audioEntries.push(a);
        } else {
          otherEntries.push(a);
        }
      });
      // Second pass: drop wav when ogg of same stem is present (oggStems complete).
      const audioFinal = audioEntries.filter((a) => {
        const file = a.filename || "";
        if (!/\.wav$/i.test(file)) return true;
        const stem = file.replace(/\.wav$/i, "").split("/").pop();
        return !oggStems.has(stem);
      });
      await Promise.all([...otherEntries, ...audioFinal].map((a) => this._loadOne(a)));
      this.ready = true;
      return this.manifest;
    },
    async _loadOne(entry) {
      const file = entry.filename;
      if (!file || /^store\//i.test(file)) return;
      if (/\.(png|jpg|jpeg|webp)$/i.test(file)) {
        try {
          const img = new Image();
          img.decoding = "async";
          img.src = "./assets/" + file;
          await img.decode();
          this.images.set(file, img);
          this.images.set(file.split("/").pop(), img);
        } catch (_) {}
      } else if (/\.(ogg|wav|mp3)$/i.test(file)) {
        try {
          if (!this.audioCtx) this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          const res = await fetch("./assets/" + file);
          const buf = await res.arrayBuffer();
          const decoded = await this.audioCtx.decodeAudioData(buf.slice(0));
          this.audioBuffers.set(file, decoded);
          this.audioBuffers.set(file.split("/").pop().replace(/\.(ogg|wav|mp3)$/i, ""), decoded);
        } catch (_) {}
      }
    },
    getImage(...candidates) {
      for (const c of candidates) {
        if (!c) continue;
        if (this.images.has(c)) return this.images.get(c);
        const base = c.split("/").pop();
        if (this.images.has(base)) return this.images.get(base);
      }
      return null;
    },
    async loadListed(file) {
      if (!file || this.images.has(file)) return this.images.get(file) || null;
      try {
        const img = new Image();
        img.decoding = "async";
        img.src = "./assets/" + file;
        await img.decode();
        this.images.set(file, img);
        this.images.set(file.split("/").pop(), img);
        return img;
      } catch (_) {
        return null;
      }
    },
  };

  function playBgPathForWorld(w) {
    const s = String(w || "").toLowerCase();
    if (s.indexOf("east") >= 0 || s.indexOf("mercury") >= 0 || s.indexOf("mirror") >= 0) {
      return "./assets/m6-storybook/bg_play_east.webp";
    }
    if (s.indexOf("south") >= 0 || s.indexOf("tidal") >= 0) {
      return "./assets/m6-storybook/bg_play_south.webp";
    }
    if (s.indexOf("west") >= 0 || s.indexOf("prism") >= 0) {
      return "./assets/m6-storybook/bg_play_west.webp";
    }
    return "./assets/m6-storybook/bg_play_storybook.webp";
  }

  function splashVisuallyUp() {
    const el = $("#splash");
    return !!(el && !el.hidden);
  }

  function sceneMotionLive() {
    if (still()) return false;
    if (PortalSDK.isAdInFlight()) return false;
    if (!splashDismissed) return false;
    if (splashVisuallyUp()) return false;
    return true;
  }

  let enterNarrativeGen = 0;
  let sceneDissolveUntil = 0;
  let sceneDissolvePending = false;
  let enterChromeReady = false;

  function beginSceneDissolve() {
    const stage = document.querySelector(".board-stage");
    const clearDissolve = () => {
      if (stage) stage.classList.remove("scene-dissolve", "scene-hold", "scene-shown");
    };
    if (!stage) {
      sceneDissolvePending = false;
      sceneDissolveUntil = performance.now();
      return;
    }
    const adBlockingFade = PortalSDK.isAdInFlight() && splashDismissed && !splashVisuallyUp() && !still();
    if (!sceneMotionLive()) {
      if (adBlockingFade) {
        sceneDissolvePending = true;
        sceneDissolveUntil = Number.POSITIVE_INFINITY;
        clearDissolve();
        return;
      }
      sceneDissolvePending = false;
      sceneDissolveUntil = performance.now();
      clearDissolve();
      return;
    }
    sceneDissolvePending = false;
    stage.classList.remove("scene-shown");
    stage.classList.add("scene-dissolve", "scene-hold");
    void stage.offsetWidth;
    stage.classList.remove("scene-hold");
    stage.classList.add("scene-shown");
    sceneDissolveUntil = performance.now() + SCENE_DISSOLVE_MS;
  }

  function applyPlayBackground() {
    const img = $("#playBgImg");
    if (!img) return;
    const next = playBgPathForWorld(world);
    const prevSrc = img.getAttribute("src") || "";
    const changed = prevSrc !== next;
    const prev = $("#playBgPrev");
    if (changed && sceneMotionLive() && prev && prevSrc) {
      if (playBgFadeTimer) clearTimeout(playBgFadeTimer);
      const gen = ++playBgFadeGen;
      prev.src = prevSrc;
      prev.hidden = false;
      prev.classList.remove("is-missing");
      img.classList.remove("bg-to", "is-missing");
      img.classList.add("bg-from");
      img.src = next;
      void img.offsetWidth;
      img.classList.remove("bg-from");
      img.classList.add("bg-to");
      playBgFadeTimer = setTimeout(() => {
        playBgFadeTimer = 0;
        if (playBgFadeGen !== gen) return;
        prev.hidden = true;
      }, SCENE_DISSOLVE_MS + 48);
      return;
    }
    if (playBgFadeTimer) {
      clearTimeout(playBgFadeTimer);
      playBgFadeTimer = 0;
    }
    if (prev) prev.hidden = true;
    if (changed) img.src = next;
    img.classList.remove("is-missing", "bg-from", "bg-to");
  }

  /* M7-unified optional assets — only request paths listed in m7_available.json (Phase 1 = []). */
  const m7Have = new Set();
  async function loadM7Index() {
    m7Have.clear();
    try {
      const res = await fetch("./assets/m7_available.json");
      if (!res.ok) return;
      const list = await res.json();
      if (!Array.isArray(list)) return;
      list.forEach((p) => m7Have.add(String(p).replace(/^assets\//, "")));
      await Promise.all([...m7Have].filter(p => /\.(png|webp)$/i.test(p)).map((p) => AssetLoader.loadListed(p)));
    } catch (_) {}
  }
  function m7Image(...rels) {
    for (const rel of rels) {
      if (!rel) continue;
      const key = rel.replace(/^\.\//, "").replace(/^assets\//, "");
      const full = key.startsWith("m7-unified/") ? key : "m7-unified/" + key;
      if (!m7Have.has(full)) continue;
      const img = AssetLoader.getImage(full, full.split("/").pop());
      if (img) return img;
    }
    return null;
  }

  const AudioFX = AudioDirector;

  let Module = null;
  let state = null;
  let prevState = null;
  let levelJson = null;
  let levelMeta = null;
  let currentId = null;
  let world = "clockwork_north";
  let cell = 48;
  let cam = { scale: 1 };
  let rejectFlash = null;
  let shake = null;
  let mirrorFlashUntil = 0;
  const litMirrors = new Set();
  let animT = 0;
  let bannerClearTimer = null;
  let deadlockShown = false;
  let chartZone = "north";
  let hiddenPreviewUnlocked = false; // player toggle: preview 秘星 before world clear
  let contextActions = { wait: false, mirror: false, keys: [] };
  let queuedPoem = null;
  let swipeCoachDismissed = false;
  let stepCount = 0;
  let moveBuffer = null;
  let moveLockGen = 0;
  let moveLockArmed = false;
  const appliedMoves = [];
  let pullCoachShown = false;
  let hintActive = false;
  let splashDismissed = false;
  let coverWarmupDone = false;
  let coverPlayQueued = false;
  let coverPlayInflight = null;
  let inputHistory = [];
  let hintsUsedThisAttempt = 0;
  let hintMaxRevealed = 0; // 0..3
  let hintTier3Reveal = 0;
  let suppressProgressSave = false;
  let customLevelPlaying = false;
  let lastClearPatch = null;
  let editorDraft = LevelEditor.blankLevel(7, 5);
  let editorBrush = "floor";
  let editorDomainTab = "north";
  let editorHistory = LevelEditor.createHistory(editorDraft);
  let editorCurrentDir = "E";
  let shortcodeMode = "export"; // export | import
  let dailyPlayingDate = null; // YYYY-MM-DD when playing today's (or selected) daily
  let dailyCalYear = new Date().getFullYear();
  let dailyCalMonth = new Date().getMonth() + 1;
  let shareCardPayload = null;

  const replayHost = {
    module: null,
    syncFromModule() {
      const before = state;
      state = JSON.parse(Module.getState());
      prevState = state;
      snapMotion();
      heroAction.clear();
      litMirrors.clear();
      if (replayCtrl.index === 0) facing.clear();
      else if (before && replayCtrl.index === stepCount + 1) {
        recordHeroMove(replayCtrl.tokens[replayCtrl.index - 1], before);
      }
      stepCount = replayCtrl.index;
      updateHud();
      updateContextButton();
      draw();
    },
    async onClose() {
      document.body.classList.remove("replay-active");
      const dock = $("#replayDock");
      if (dock) dockMotion.close(dock, { mode: "hidden" });
      suppressProgressSave = false;
      // Restore cleared board for campaign levels without writing progress.
      if (levelJson) {
        suppressProgressSave = true;
        Module.loadLevel(levelJson);
        if (lastClearPatch && Array.isArray(lastClearPatch.inputHistory)) {
          for (const t of lastClearPatch.inputHistory) Module.applyToken(t);
        }
        state = JSON.parse(Module.getState());
        prevState = state;
        snapMotion();
        stepCount = lastClearPatch && lastClearPatch.bestSteps != null
          ? lastClearPatch.bestSteps
          : (inputHistory.length || 0);
        suppressProgressSave = false;
        updateHud();
        updateContextButton();
        draw();
        if (state && state.won) showWin();
      }
    },
  };
  const replayCtrl = ReplayViewer.createController(replayHost);
  replayCtrl.setOnChange((info) => {
    const prog = $("#replayProgress");
    if (prog) prog.textContent = info.index + " / " + info.total;
    const playBtn = $("#btnReplayPlay");
    if (playBtn) playBtn.textContent = info.playing ? I18n.t("ui.replay.pause") : I18n.t("ui.replay.play");
    const spd = $("#btnReplaySpeed");
    if (spd) spd.textContent = (info.speed >= 2 ? "2" : "1") + "×";
  });

  // Entity visual interpolation: id -> { fx, fy, tx, ty, t0, dur }
  const motion = new Map();
  /** Presentation-only facing: entityId -> 'n'|'e'|'s'|'w' */
  const facing = new Map();
  const heroAction = new Map();
  const cloneOwner = new Map();
  let poseTimer = 0;
  const pushRecoil = new Map(); // id -> { t0, dir }
  const dustPuffs = []; // { x, y, t0, dir }
  let winBloomUntil = 0;
  const narrativeSeen = { sectors: new Set(), levels: new Set() };
  let bubbleTimer = 0;
  let bubblePaused = false;
  let bubbleRemainMs = 0;
  let bubbleShownAt = 0;
  const resetHold = { active: false, started: 0, raf: 0, source: null };
  let undoHoldTimer = null;
  let exitConfirmKind = null; // "leave-play" | "exit-app" | null
  let lastBackDecision = null;
  const historyBridge = createHistoryBridge();
  const renderGov = createRenderGovernor({
    idleGraceMs: 700,
    ambientIntervalMs: 56,
    // Ad flight sleeps the board the same way hidden/still do. Do not markBusy
    // for the ad: a sticky busy bit would keep full-rate frames through the await.
    shouldSleep: () => document.hidden || still() || PortalSDK.isAdInFlight(),
  });
  const juice = createJuice();
  const boardCache = new WeakMap();

  const M7 = {
    ink: "#4A3828",
    inkDeep: "#3B2D22",
    inkText: "#2E241C",
    parchment: "#F6EEDB",
    celadon: "#6FA9A5",
    celadonMid: "#558E8B",
    celadonShade: "#3D6B6C",
    ivory: "#EAE0CC",
    ivoryMid: "#D6C7AE",
    floorHi: "#F3EBDA",
    floorMid: "#E8DEC8",
    floorLo: "#DFD2B7",
    woodHi: "#E2C49A",
    woodMid: "#D3B087",
    woodLo: "#C69E72",
    waterHi: "#7FB8D8",
    waterMid: "#5CA7CC",
    waterLo: "#3D7FA3",
    gilt: "#D4A143",
    giltHi: "#F5DE9E",
    giltLo: "#8C6226",
    lamp: "#FFB84D",
    cloudShadow: "rgba(110, 86, 62, 0.24)",
    brass: "#D4A143",
    brassHi: "#F5DE9E",
    brassLo: "#8C6226",
    skyWisp: "rgba(255, 249, 236, 0.55)",
  };

  const BEAM_PALETTE = {
    1: { hex: "#E8B423", core: "#FFF3C2", name: "sun" },
    2: { hex: "#C43C2C", core: "#FFE8E0", name: "triangle" },
    4: { hex: "#2F8A48", core: "#E5F6EA", name: "leaf" },
    8: { hex: "#E07A22", core: "#FFE8D2", name: "diamond" },
    16: { hex: "#2F7BB8", core: "#E0F1FA", name: "wave" },
    32: { hex: "#7A4EAE", core: "#F0E8FA", name: "star" },
  };

  if (DEBUG_MODE) {
    document.body.classList.add("debug-mode");
    document.querySelectorAll(".debug-only[hidden]").forEach((el) => el.removeAttribute("hidden"));
  }

  const $ = (sel) => document.querySelector(sel);
  bootFirstFrame();
  const canvas = $("#board");
  const ctx = canvas.getContext("2d");
  const terrainLayer = document.createElement("canvas");
  let terrainOwner = null;
  let terrainScale = 0;

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function loadProgress() {
    try {
      const raw = JSON.parse(localStorage.getItem(progressKey) || "{}");
      return normalizeProgress(raw);
    } catch {
      return {};
    }
  }
  function saveProgress(id, patch) {
    const p = loadProgress();
    p[id] = Object.assign({}, p[id] || {}, patch, { updated: Date.now() });
    localStorage.setItem(progressKey + ".tmp", JSON.stringify(p));
    localStorage.setItem(progressKey, localStorage.getItem(progressKey + ".tmp"));
  }
  function loadDiagStats() {
    try {
      const raw = JSON.parse(localStorage.getItem(DIAG_KEY) || "{}");
      return {
        resets: raw.resets | 0,
        stuckEvents: raw.stuckEvents | 0,
        hintOpens: raw.hintOpens | 0,
      };
    } catch (_) {
      return { resets: 0, stuckEvents: 0, hintOpens: 0 };
    }
  }
  function saveDiagStats(patch) {
    const cur = Object.assign(loadDiagStats(), patch || {});
    try {
      localStorage.setItem(DIAG_KEY, JSON.stringify({
        resets: cur.resets | 0,
        stuckEvents: cur.stuckEvents | 0,
        hintOpens: cur.hintOpens | 0,
      }));
    } catch (_) {}
    return cur;
  }
  function bumpDiag(field, by) {
    const cur = loadDiagStats();
    cur[field] = (cur[field] | 0) + (by == null ? 1 : by | 0);
    return saveDiagStats(cur);
  }
  function buildAnonDiagSummary() {
    const ids = (LEVEL_IDS && LEVEL_IDS.length) ? LEVEL_IDS.slice() : Object.keys(loadProgress()).sort();
    return AnonDiag.buildSummary({
      version: APP_VERSION,
      platform: "web-offline",
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      progress: loadProgress(),
      diagStats: loadDiagStats(),
      levelIds: ids,
    });
  }
  function refreshAnonDiagPreview() {
    const pre = $("#anonDiagText");
    if (pre) pre.textContent = buildAnonDiagSummary();
  }
  async function copyAnonDiagSummary() {
    const text = buildAnonDiagSummary();
    const status = $("#anonDiagCopyStatus");
    refreshAnonDiagPreview();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      if (status) {
        status.hidden = false;
        status.textContent = I18n.t("ui.banner.diagCopiedStatus");
      }
      showBanner(I18n.t("ui.banner.diagCopied"), "ok", { key: "ui.banner.diagCopied" });
      AudioFX.play("sfx_ui_tap", "ok", { gain: 0.4 });
      return true;
    } catch (_) {
      if (status) {
        status.hidden = false;
        status.textContent = I18n.t("ui.banner.diagCopyFailStatus");
      }
      showBanner(I18n.t("ui.banner.diagCopyFail"), "deadlock", { key: "ui.banner.diagCopyFail" });
      return false;
    }
  }
  function clearedCount(ids) {
    const list = ids || LEVEL_IDS;
    const p = loadProgress();
    return list.reduce((n, id) => n + (p[id] && p[id].cleared ? 1 : 0), 0);
  }
  function baseClearedCount() {
    return clearedCount(BASE_LEVEL_IDS);
  }
  function hiddenClearedCount() {
    return clearedCount(HIDDEN_LEVEL_IDS);
  }
  function hiddenWorldUnlocked() {
    const p = loadProgress();
    return SECTOR_GATE_IDS.every((id) => p[id] && p[id].cleared);
  }
  function hiddenAccessOpen() {
    return hiddenWorldUnlocked() || hiddenPreviewUnlocked;
  }
  function readHiddenPreviewFlag() {
    try { return localStorage.getItem(progressKey + ".hiddenPreview") === "1"; }
    catch (_) { return false; }
  }
  function writeHiddenPreviewFlag(on) {
    try { localStorage.setItem(progressKey + ".hiddenPreview", on ? "1" : "0"); }
    catch (_) {}
  }
  function nextRecommendedId() {
    const p = loadProgress();
    for (const id of BASE_LEVEL_IDS) if (!(p[id] && p[id].cleared)) return id;
    if (hiddenAccessOpen()) {
      for (const id of HIDDEN_LEVEL_IDS) if (!(p[id] && p[id].cleared)) return id;
    }
    return BASE_LEVEL_IDS[0];
  }

  function worldLabelFromRaw(raw) {
    if (!raw) return campaignLabel("north");
    const key = String(raw).toLowerCase();
    if (WORLD_LABEL_KEYS[key]) return campaignLabel(WORLD_LABEL_KEYS[key]);
    if (key.indexOf("hidden") >= 0 || key.indexOf("secret") >= 0) return campaignLabel("hidden");
    if (key.indexOf("hxm") >= 0 || key.indexOf("fusion") >= 0) return campaignLabel("seam");
    if (key.indexOf("east") >= 0 || key.indexOf("mercury") >= 0) return campaignLabel("east");
    if (key.indexOf("south") >= 0 || key.indexOf("tidal") >= 0) return campaignLabel("south");
    if (key.indexOf("west") >= 0 || key.indexOf("prism") >= 0) return campaignLabel("west");
    return campaignLabel("north");
  }

    function playerLevelLabel(id) {
    if (!id) return "—";
    const poetic = Narrative.levelTitle(id);
    if (poetic && poetic !== id) {
      const sector = Narrative.sectorIdFromLevel(id);
      const worldName = Narrative.worldCopy(sector === "hidden" ? "hidden" : sector).name;
      return formatDomainPiece(worldName, poetic);
    }
    for (const g of CAMPAIGN_GROUPS) {
      const idx = g.ids.indexOf(id);
      if (idx >= 0) return formatDomainPiece(campaignLabel(g.id), String(idx + 1).padStart(2, "0"));
    }
    if (DEMO_LEVEL_IDS.indexOf(id) >= 0) return I18n.t("ui.hud.demoPrefix", null, "演示") + " · " + id;
    return worldLabelFromRaw(world);
  }

  /** Star-map nav codes only: 「北·01」…「缝·25」…「秘·20」(never English IDs / long titles). */
  function starNodeLabel(id) {
    const SHORT = {
      north: () => I18n.t("ui.chart.northShort", null, "北"),
      east: () => I18n.t("ui.chart.eastShort", null, "东"),
      south: () => I18n.t("ui.chart.southShort", null, "南"),
      west: () => I18n.t("ui.chart.westShort", null, "西"),
      seam: () => I18n.t("ui.chart.seamShort", null, "缝"),
      hidden: () => I18n.t("ui.chart.hiddenShort", null, "秘"),
    };
    if (IS_CURATED_DEMO) {
      const flat = LEVEL_IDS.indexOf(id);
      if (flat >= 0) {
        let zone = "";
        for (const g of CAMPAIGN_GROUPS) {
          if (g.ids.indexOf(id) >= 0) { zone = g.id; break; }
        }
        const prefix = (zone && SHORT[zone] && SHORT[zone]()) || "";
        return (prefix ? prefix + "·" : "") + String(flat + 1).padStart(2, "0");
      }
    }
    for (const g of CAMPAIGN_GROUPS) {
      const idx = g.ids.indexOf(id);
      if (idx >= 0) {
        const prefix = (SHORT[g.id] && SHORT[g.id]()) || shortDomainName(campaignLabel(g.id));
        return prefix + "·" + String(idx + 1).padStart(2, "0");
      }
    }
    return id;
  }


  let pendingWhisperId = null;

  /** App Product locked UX: single top parchment bubble — never a second hint bar. */
  function showMicroHint(id) {
    const bar = $("#microHint") || $("#hintBar");
    if (bar) {
      bar.hidden = true;
      bar.classList.remove("fade");
      bar.textContent = "";
    }
    hintActive = false;
    pendingWhisperId = id;
    fitCamera();
  }

  function fadeMicroHint() {
    hintActive = false;
    hideNarrativeBubble();
  }

  function refreshSplashCta() {
    const btn = $("#btnSplashPlay");
    if (!btn) return;
    const n = clearedCount();
    const total = LEVEL_IDS.length;
    if (n <= 0) btn.textContent = I18n.t("ui.splash.play");
    else btn.textContent = I18n.t("ui.splash.continuePlay", { n, total });
  }

  function hideSplash() {
    const el = $("#splash");
    // Logical dismiss is this frame. Visual opacity runs 320ms unless still().
    splashDismissed = true;
    if (el && !still() && overlayLogicallyOpen(el, { mode: "hidden" })) {
      el.classList.add("overlay-motion", "overlay-shown");
      void el.offsetWidth;
    }
    if (el) splashMotion.close(el, { mode: "hidden" });
    syncAdaptiveBgm({ forceWorld: true });
    syncPortalGameplay();
  }

  function bindCoverPlay() {
    const btn = $("#btnSplashPlay");
    if (!btn || btn.dataset.coverBound === "1") return;
    btn.dataset.coverBound = "1";
    btn.onclick = () => { queueCoverPlay(); };
  }

  function queueCoverPlay() {
    if (!narrativeFlags.prologueSeen && !skipPrologueRequested()) {
      maybeOfferPrologue(() => { queueCoverPlayAfterPrologue(); });
      return;
    }
    queueCoverPlayAfterPrologue();
  }

  function queueCoverPlayAfterPrologue() {
    if (!coverWarmupDone || !Module) {
      coverPlayQueued = true;
      const btn = $("#btnSplashPlay");
      if (btn) btn.setAttribute("aria-busy", "true");
      return;
    }
    beginCoverPlay();
  }

  function syncPortalGameplay() {
    if (!PortalSDK.isPortal()) return;
    if (document.hidden) {
      PortalSDK.gameplayStop();
      return;
    }
    const snap = navSnapshot();
    const active = !!(
      snap.inPlay &&
      !snap.splashVisible &&
      !snap.starChart &&
      !snap.winOverlay &&
      !isBlockingOverlayOpen()
    );
    if (active) PortalSDK.gameplayStart();
    else PortalSDK.gameplayStop();
  }

  function portalMayShowAds() {
    return PortalSDK.hasAds() && !IS_CURATED_DEMO;
  }

  function sectorsDiffer(fromId, toId) {
    if (!fromId || !toId) return false;
    return Narrative.sectorIdFromLevel(fromId) !== Narrative.sectorIdFromLevel(toId);
  }

  async function returnToStarChart() {
    const returning = splashDismissed && !splashVisuallyUp() && !!currentId;
    if (returning && portalMayShowAds()) {
      await PortalSDK.requestCommercialBreak();
    }
    openStarChart();
  }

  function releaseStuckAdLayer() {
    document.body.style.pointerEvents = "";
    document.documentElement.style.pointerEvents = "";
    const selectors = [
      "#poki-sdk-container",
      ".pokiSdkContainer",
      "[id*='poki-ad']",
      "[class*='poki-ad']",
      "[id*='crazygames-ad']",
      "[class*='crazygames-ad']",
    ];
    document.querySelectorAll(selectors.join(",")).forEach((el) => {
      if (el === document.body || el === document.documentElement) return;
      el.style.pointerEvents = "none";
      el.setAttribute("aria-hidden", "true");
    });
  }

  function applyPortalChrome() {
    if (IS_CURATED_DEMO) {
      ["#btnSplashDaily", "#btnChartDaily", "#btnHiddenPreview", "#chartHiddenMeta"].forEach((sel) => {
        const el = $(sel);
        if (el) el.hidden = true;
      });
    }
    if (PortalSDK.isPortal()) {
      document.body.classList.add("portal-mode");
      document.body.dataset.portal = PortalSDK.getPlatform();
      const ageBtn = $("#btnAgeBadge");
      if (ageBtn) ageBtn.hidden = true;
      const privWrap = $("#privacyPolicyLinkWrap");
      if (privWrap) privWrap.hidden = true;
      if (PortalSDK.hasAds()) {
        const verP = $("#aboutVersionP");
        if (verP) verP.setAttribute("data-i18n", "ui.about.versionPortal");
        const privP = $("#aboutPrivacyP");
        if (privP) privP.setAttribute("data-i18n", "ui.about.privacyPortal");
      }
    }
    applyDemoAboutCopy();
    if (IS_CURATED_DEMO || (PortalSDK.isPortal() && PortalSDK.hasAds())) I18n.applyDom(document);
  }

  function applyDemoAboutCopy() {
    const note = document.getElementById("aboutDemoLevels");
    const aigc = document.getElementById("aboutAigcP");
    const ver = document.getElementById("aboutVersionP");
    const resetBody = document.getElementById("saveResetBody");
    const chartNote = document.getElementById("chartDemoOrder");
    if (!IS_CURATED_DEMO) {
      if (note) note.hidden = true;
      if (chartNote) chartNote.hidden = true;
      document.documentElement.classList.remove("astral-curated-demo");
      return;
    }
    document.documentElement.classList.add("astral-curated-demo");
    if (note) {
      note.hidden = false;
      note.setAttribute("data-i18n", "ui.about.demoLevels");
    }
    if (aigc) aigc.setAttribute("data-i18n", "ui.about.demoAigcP");
    if (ver) {
      ver.setAttribute("data-i18n", PortalSDK.hasAds() ? "ui.about.demoVersionPortal" : "ui.about.demoVersionP");
    }
    if (resetBody) resetBody.setAttribute("data-i18n", "ui.save.demoResetBody");
    if (chartNote) {
      chartNote.hidden = false;
      chartNote.setAttribute("data-i18n", "ui.chart.demoOrderNote");
    }
  }

  function bindLocaleButtons() {
    document.querySelectorAll(".locale-btn[data-locale]").forEach((btn) => {
      if (btn.dataset.q2Bound === "1") return;
      btn.dataset.q2Bound = "1";
      btn.addEventListener("click", () => setAppLocale(btn.getAttribute("data-locale")));
    });
  }

  function bootFirstFrame() {
    try {
      if (window.__astralBootLocale) window.__astralBootLocale();
      applyPortalChrome();
      I18n.init({ portalMode: PortalSDK.isPortal() });
      syncLocaleButtons();
      bindLocaleButtons();
    } catch (err) {
      console.error(err);
    } finally {
      document.documentElement.setAttribute("data-astral-boot", "ready");
    }
  }

  function beginCoverPlay() {
    if (coverPlayInflight) return coverPlayInflight;
    coverPlayQueued = false;
    const btn = $("#btnSplashPlay");
    if (btn) btn.removeAttribute("aria-busy");
    const run = (async () => {
      hideSplash();
      closeStarChart();
      try {
        await loadLevel(nextRecommendedId());
      } finally {
        hideEnterLoading();
      }
      syncPortalGameplay();
    })();
    coverPlayInflight = run;
    run.finally(() => {
      if (coverPlayInflight === run) coverPlayInflight = null;
    });
    run.catch((err) => {
      console.error(err);
    });
    return run;
  }

  function openAbout() {
    const m = $("#about");
    if (!m) return;
    refreshAnonDiagPreview();
    const status = $("#anonDiagCopyStatus");
    if (status) {
      status.hidden = true;
      status.textContent = "";
    }
    presentOverlay(m, "class");
    historyBridge.pushLayer("about");
    activateDialogFocus(m);
    syncPortalGameplay();
    wakeBoard("ui");
  }
  function closeAbout() {
    const m = $("#about");
    if (!m) return;
    dismissOverlay(m, "class");
    syncPortalGameplay();
    wakeBoard("ui");
  }
  function syncPrivacyPolicyLink() {
    const wrap = $("#privacyPolicyLinkWrap");
    const link = $("#privacyPolicyLink");
    if (!wrap || !link) return;
    if (PortalSDK.isPortal()) {
      wrap.hidden = true;
      return;
    }
    if (PRIVACY_POLICY_URL && /^https?:\/\//i.test(PRIVACY_POLICY_URL)) {
      link.href = PRIVACY_POLICY_URL;
      wrap.hidden = false;
    } else {
      wrap.hidden = true;
    }
  }
  function hasPrivacyAck() {
    try { return localStorage.getItem(PRIVACY_ACK_KEY) === "1"; }
    catch (_) { return true; }
  }
  function setPrivacyAck() {
    try { localStorage.setItem(PRIVACY_ACK_KEY, "1"); }
    catch (_) {}
  }
  function openPrivacyConsent() {
    const m = $("#privacyConsent");
    if (!m) return;
    presentOverlay(m, "class");
    historyBridge.pushLayer("privacyConsent");
    activateDialogFocus(m);
  }
  function closePrivacyConsent() {
    const m = $("#privacyConsent");
    if (!m) return;
    dismissOverlay(m, "class");
  }

  function persistNarrativeFlags() {
    narrativeFlags = saveFlags(narrativeFlags);
    return narrativeFlags;
  }

  function skipPrologueRequested() {
    try {
      const q = new URLSearchParams(location.search);
      return q.get("skip_prologue") === "1" || q.get("skip_narrative") === "1";
    } catch (_) { return false; }
  }

  function skipNarrativeRequested() {
    try { return new URLSearchParams(location.search).get("skip_narrative") === "1"; }
    catch (_) { return false; }
  }

  function paintProloguePage() {
    const pages = localizeProloguePages();
    const page = pages[prologuePage] || pages[0];
    const title = $("#prologueTitle");
    const body = $("#prologueBody");
    const art = $("#prologueArt");
    const dots = $("#prologueDots");
    const prev = $("#btnProloguePrev");
    const next = $("#btnPrologueNext");
    if (title) title.textContent = page.title;
    if (body) body.textContent = page.body;
    if (art) art.src = "./assets/" + page.art;
    if (dots) {
      dots.innerHTML = pages.map((_, i) =>
        "<span" + (i === prologuePage ? ' class="on"' : "") + "></span>"
      ).join("");
    }
    if (prev) prev.disabled = prologuePage <= 0;
    if (next) {
      next.textContent = prologuePage >= pages.length - 1
        ? I18n.t("ui.prologue.finish", null, I18n.t("ui.prologue.next"))
        : I18n.t("ui.prologue.next");
    }
  }

  function openPrologue({ replay = false, afterClose = null } = {}) {
    if (isOverlayOpen("#privacyConsent")) return;
    prologueReplay = !!replay;
    prologueAfterClose = typeof afterClose === "function" ? afterClose : null;
    prologuePage = 0;
    const m = $("#prologue");
    if (!m) return;
    paintProloguePage();
    presentOverlay(m, "class");
    historyBridge.pushLayer("prologue");
    activateDialogFocus(m);
    renderGov.markBusy("prologue");
    wakeBoard("ui");
  }

  function showEnterLoading() {
    const el = $("#enterLoading");
    if (!el) return;
    const label = $("#enterLoadingText");
    if (label) label.textContent = I18n.t("ui.prologue.entering", null, "正在进入工坊…");
    el.hidden = false;
  }

  function hideEnterLoading() {
    const el = $("#enterLoading");
    if (el) el.hidden = true;
  }

  function closePrologue({ skipped = false } = {}) {
    const m = $("#prologue");
    const wasOpen = overlayLogicallyOpen(m, { mode: "class" });
    if (m) dismissOverlay(m, "class");
    renderGov.clearBusy("prologue");
    if (!wasOpen) {
      prologueAfterClose = null;
      prologueReplay = false;
      return;
    }
    const enterPlay = !skipped && !prologueReplay && (splashVisuallyUp() || !splashDismissed);
    if (!prologueReplay) {
      narrativeFlags.prologueSeen = true;
      persistNarrativeFlags();
    }
    const cb = prologueAfterClose;
    prologueAfterClose = null;
    prologueReplay = false;
    wakeBoard("ui");
    if (enterPlay) showEnterLoading();
    if (cb) {
      try { cb({ skipped: !!skipped }); } catch (_) {}
    } else if (enterPlay) {
      queueCoverPlayAfterPrologue();
    }
  }

  function prologueNext() {
    if (prologuePage >= PROLOGUE_PAGES.length - 1) {
      closePrologue({ skipped: false });
      return;
    }
    prologuePage += 1;
    paintProloguePage();
    wakeBoard("ui");
  }

  function prologuePrev() {
    if (prologuePage <= 0) return;
    prologuePage -= 1;
    paintProloguePage();
    wakeBoard("ui");
  }

  function ceremonyLayoutPoints(count) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const t = count <= 1 ? 0 : i / (count - 1);
      const ang = -Math.PI * 0.85 + t * Math.PI * 1.55;
      pts.push([50 + Math.cos(ang) * 34, 50 + Math.sin(ang) * 28]);
    }
    return pts;
  }

  function paintCeremony(domainId, animate) {
    const meta = localizeCeremony(domainId);
    const title = $("#ceremonyTitle");
    const sub = $("#ceremonySubtitle");
    const line = $("#ceremonyLine");
    const art = $("#ceremonyArt");
    const svg = $("#ceremonySvg");
    if (title) title.textContent = meta.title;
    if (sub) sub.textContent = meta.subtitle;
    if (line) line.textContent = meta.line;
    if (art) art.src = "./assets/" + meta.art;
    if (!svg) return;
    const ids = DOMAIN_MAP[domainId] || [];
    const pts = ceremonyLayoutPoints(Math.max(ids.length, 3));
    const frame =
      '<rect class="c-frame" x="3.5" y="3.5" width="93" height="93" rx="5" />' +
      '<rect class="c-frame-inner" x="6.4" y="6.4" width="87.2" height="87.2" rx="3.5" />' +
      '<circle class="c-ring" cx="50" cy="50" r="40" />' +
      '<circle class="c-ring c-ring-inner" cx="50" cy="50" r="27" />';
    let ticks = "";
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2 - Math.PI / 2;
      const inner = i % 6 === 0 ? 36.2 : 38.1;
      const outer = 41.5;
      const major = i % 6 === 0 ? " c-tick-major" : "";
      ticks += '<line class="c-tick' + major + '" x1="' + (50 + Math.cos(ang) * inner).toFixed(2) +
        '" y1="' + (50 + Math.sin(ang) * inner).toFixed(2) +
        '" x2="' + (50 + Math.cos(ang) * outer).toFixed(2) +
        '" y2="' + (50 + Math.sin(ang) * outer).toFixed(2) + '" />';
    }
    let edges = "";
    let glows = "";
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const attrs = ' data-i="' + i + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"';
      glows += '<line class="c-edge-glow"' + attrs + " />";
      edges += '<line class="c-edge"' + attrs + " />";
    }
    let nodes = "";
    pts.forEach((p, i) => {
      nodes += '<circle class="c-node-halo" data-i="' + i + '" cx="' + p[0] + '" cy="' + p[1] + '" r="4.8" />';
      nodes += '<circle class="c-node" data-i="' + i + '" cx="' + p[0] + '" cy="' + p[1] + '" r="2.15" />';
    });
    const corners = [[9, 9], [91, 9], [9, 91], [91, 91]].map(([x, y]) =>
      '<circle class="c-corner" cx="' + x + '" cy="' + y + '" r="1.15" />').join("");
    svg.innerHTML = frame + ticks + glows + edges + nodes + corners;
    if (ceremonyAnimTimer) {
      clearTimeout(ceremonyAnimTimer);
      ceremonyAnimTimer = 0;
    }
    const lightPair = (node, edge) => {
      if (node) node.classList.add("lit");
      if (edge) edge.classList.add("lit");
    };
    if (!animate) {
      svg.querySelectorAll(".c-edge, .c-node, .c-edge-glow, .c-node-halo").forEach((el) => el.classList.add("lit"));
      return;
    }
    const edgeNodes = [...svg.querySelectorAll(".c-edge")];
    const glowNodes = [...svg.querySelectorAll(".c-edge-glow")];
    const nodeNodes = [...svg.querySelectorAll(".c-node")];
    const haloNodes = [...svg.querySelectorAll(".c-node-halo")];
    let step = 0;
    const tick = () => {
      if (step < nodeNodes.length) {
        lightPair(nodeNodes[step], null);
        lightPair(haloNodes[step], null);
        if (step > 0) lightPair(edgeNodes[step - 1], glowNodes[step - 1]);
        step += 1;
        ceremonyAnimTimer = setTimeout(tick, 180);
      } else if (edgeNodes.length && step === nodeNodes.length) {
        edgeNodes.forEach((el, i) => lightPair(el, glowNodes[i]));
      }
    };
    tick();
  }

  function openCeremony(domainId, { replay = false } = {}) {
    const id = domainId && DOMAIN_CEREMONIES[domainId] ? domainId : "north";
    ceremonyDomainId = id;
    ceremonyReplay = !!replay;
    const m = $("#ceremony");
    if (!m) return;
    // still() lights the whole figure once. The 180ms ceremony tween is decorative.
    if (still()) paintCeremony(id, false);
    else paintCeremony(id, true);
    presentOverlay(m, "class");
    historyBridge.pushLayer("ceremony");
    activateDialogFocus(m);
    renderGov.markBusy("ceremony");
    wakeBoard("ui");
    AudioFX.play("sfx_goal_lock", "ok", { gain: 0.4 });
    // PR-D: constellation lighting harmony overlay (mute + SFX volume apply)
    AudioFX.playHarmonyOverlay({ gain: 0.52, force: true });
  }

  function closeCeremony({ skipped = false } = {}) {
    const m = $("#ceremony");
    const wasOpen = overlayLogicallyOpen(m, { mode: "class" });
    if (m) dismissOverlay(m, "class");
    if (ceremonyAnimTimer) {
      clearTimeout(ceremonyAnimTimer);
      ceremonyAnimTimer = 0;
    }
    renderGov.clearBusy("ceremony");
    if (!wasOpen) {
      ceremonyDomainId = null;
      ceremonyReplay = false;
      return;
    }
    if (ceremonyDomainId && !ceremonyReplay) {
      narrativeFlags.ceremonies = Object.assign({}, narrativeFlags.ceremonies, {
        [ceremonyDomainId]: true,
      });
      persistNarrativeFlags();
    }
    const finishedDomain = ceremonyDomainId;
    ceremonyDomainId = null;
    ceremonyReplay = false;
    wakeBoard("ui");
    if (pendingPostClearFlow) {
      continuePostClearFlow(finishedDomain);
    }
  }

  function paintEnding() {
    const title = $("#endingTitle");
    const lead = $("#endingLead");
    const body = $("#endingBody");
    const art = $("#endingArt");
    const ending = localizeEndingCard();
    if (title) title.textContent = ending.title;
    if (lead) lead.textContent = ending.lead;
    if (body) body.textContent = ending.body;
    if (art) art.src = "./assets/" + ending.art;
  }

  function openEnding({ replay = false } = {}) {
    endingReplay = !!replay;
    const m = $("#ending");
    if (!m) return;
    paintEnding();
    presentOverlay(m, "class");
    historyBridge.pushLayer("ending");
    activateDialogFocus(m);
    renderGov.markBusy("ending");
    wakeBoard("ui");
    AudioFX.play("sfx_level_win", "win");
    AudioFX.playHarmonyOverlay({ gain: 0.58, force: true });
  }

  function closeEnding({ skipped = false } = {}) {
    const m = $("#ending");
    const wasOpen = overlayLogicallyOpen(m, { mode: "class" });
    if (m) dismissOverlay(m, "class");
    renderGov.clearBusy("ending");
    if (!wasOpen) {
      endingReplay = false;
      return;
    }
    if (!endingReplay) {
      narrativeFlags.endingSeen = true;
      persistNarrativeFlags();
    }
    endingReplay = false;
    wakeBoard("ui");
    if (pendingPostClearFlow) {
      pendingPostClearFlow = false;
      setTimeout(() => showWin(), 60);
    }
  }

  function evalContext() {
    narrativeFlags.hiddenPreview = hiddenPreviewUnlocked;
    return buildEvalContext({
      progress: loadProgress(),
      baseIds: BASE_LEVEL_IDS,
      hiddenIds: HIDDEN_LEVEL_IDS,
      domains: DOMAIN_MAP,
      flags: narrativeFlags,
    });
  }

  function renderCodex() {
    const ctx = evalContext();
    const lorePane = $("#codexPaneLore");
    const achPane = $("#codexPaneAchievements");
    const meta = $("#codexReplayMeta");
    if (lorePane) {
      const lore = evaluateLore(ctx);
      lorePane.innerHTML = lore.map((entry) => {
        const locked = !entry.unlocked;
        const portrait = entry.portrait
          ? '<img src="./assets/' + entry.portrait + '" alt="" />'
          : '<div class="codex-lore-fallback" aria-hidden="true">' + (entry.title || "?").slice(0, 1) + "</div>";
        return (
          '<article class="codex-lore-card' + (locked ? " locked" : "") + '" data-lore-id="' + entry.id + '">' +
          portrait +
          "<div><h4>" + (locked ? I18n.t("ui.codex.locked") : entry.title) + "</h4>" +
          "<p>" + (locked ? I18n.t("ui.codex.lockedHint") : entry.body) + "</p></div></article>"
        );
      }).join("");
    }
    if (achPane) {
      const ach = evaluateAchievements(ctx);
      const unlocked = ach.filter((a) => a.unlocked).length;
      achPane.innerHTML =
        '<p class="codex-progress-line">' + I18n.t("ui.codex.badgeProgress", { unlocked, total: ach.length }) + "</p>" +
        '<div class="codex-ach-grid">' +
        ach.map((a) => (
          '<div class="codex-ach' + (a.unlocked ? "" : " locked") + '" data-ach-id="' + a.id + '">' +
          '<div class="glyph" aria-hidden="true">' + a.glyph + "</div>" +
          "<strong>" + a.title + "</strong>" +
          "<span>" + a.desc + "</span></div>"
        )).join("") +
        "</div>";
    }
    if (meta) {
      const seenDomains = Object.keys(narrativeFlags.ceremonies || {}).filter((k) => narrativeFlags.ceremonies[k]);
      const seenNames = seenDomains.map((id) => campaignLabel(id));
      meta.textContent =
        (narrativeFlags.prologueSeen ? I18n.t("ui.codex.prologueReady") : I18n.t("ui.codex.prologuePending")) +
        " " + I18n.t("ui.codex.domainsSeen", { list: seenNames.length ? seenNames.join(I18n.getLocale() === "en" ? ", " : "、") : I18n.t("ui.codex.domainsNone") }) +
        " " +
        (narrativeFlags.endingSeen || domainComplete(loadProgress(), BASE_LEVEL_IDS)
          ? I18n.t("ui.codex.endingReady")
          : I18n.t("ui.codex.endingLocked"));
    }
    document.querySelectorAll("[data-codex-tab]").forEach((btn) => {
      const on = btn.getAttribute("data-codex-tab") === codexTab;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll("[data-codex-pane]").forEach((pane) => {
      pane.hidden = pane.getAttribute("data-codex-pane") !== codexTab;
    });
  }

  function openCodex(tab) {
    if (tab) codexTab = tab;
    const m = $("#codex");
    if (!m) return;
    renderCodex();
    presentOverlay(m, "class");
    historyBridge.pushLayer("codex");
    activateDialogFocus(m);
    wakeBoard("ui");
  }

  function closeCodex() {
    const m = $("#codex");
    if (!m) return;
    dismissOverlay(m, "class");
    wakeBoard("ui");
  }

  function maybeOfferPrologue(afterClose) {
    if (skipPrologueRequested()) {
      narrativeFlags.prologueSeen = true;
      persistNarrativeFlags();
      if (typeof afterClose === "function") afterClose({ skipped: true });
      return false;
    }
    if (narrativeFlags.prologueSeen) {
      if (typeof afterClose === "function") afterClose({ skipped: false });
      return false;
    }
    openPrologue({ replay: false, afterClose });
    return true;
  }

  function continuePostClearFlow(justFinishedCeremony) {
    const progress = loadProgress();
    // More pending domain ceremonies (rare: multi-domain at once)
    const pending = findPendingCeremony(progress, DOMAIN_MAP, narrativeFlags);
    if (pending && pending !== justFinishedCeremony) {
      openCeremony(pending, { replay: false });
      return;
    }
    if (shouldShowEnding(progress, BASE_LEVEL_IDS, narrativeFlags)) {
      openEnding({ replay: false });
      return;
    }
    pendingPostClearFlow = false;
    setTimeout(() => showWin(), 60);
  }

  function maybeTriggerNarrativeAfterClear(levelId) {
    if (!levelId || DEMO_LEVEL_IDS.indexOf(levelId) >= 0) return false;
    if (skipNarrativeRequested()) return false;
    const progress = loadProgress();
    const pending = findPendingCeremony(progress, DOMAIN_MAP, narrativeFlags);
    const endingDue = shouldShowEnding(progress, BASE_LEVEL_IDS, narrativeFlags);
    if (!pending && !endingDue) return false;
    pendingPostClearFlow = true;
    hideWin();
    if (pending) {
      // Prefer jumping to the chart zone for the lit domain feel.
      chartZone = pending;
      openCeremony(pending, { replay: false });
      return true;
    }
    openEnding({ replay: false });
    return true;
  }

  const SHELL_COVER_IDS = ["prologue", "codex", "about", "starChart", "ceremony", "ending"];

  function shellOverlayCovering(el) {
    if (!el) return false;
    const phase = el.dataset.overlayPhase || "";
    if (phase === "enter" || phase === "shown" || phase === "exit") return true;
    if (phase === "hidden") return false;
    return el.classList.contains("open");
  }

  function syncShellCovered() {
    const covered = SHELL_COVER_IDS.some((id) => shellOverlayCovering(document.getElementById(id)));
    const prev = document.body.classList.contains("shell-covered");
    document.body.classList.toggle("shell-covered", covered);
    const dock = document.querySelector(".hud-bottom");
    if (dock) dock.inert = covered;
    if (prev !== covered && state) {
      fitCamera();
      wakeBoard("ui");
      draw();
    }
  }

  function syncAriaHiddenInert() {
    document.querySelectorAll("[data-aria-hidden-inert='1']").forEach((el) => {
      if (!(el instanceof HTMLElement)) return;
      if (el.getAttribute("aria-hidden") === "true") return;
      el.inert = false;
      delete el.dataset.ariaHiddenInert;
    });
    document.querySelectorAll("[aria-hidden='true']").forEach((el) => {
      if (!(el instanceof HTMLElement)) return;
      if (el === document.body || el === document.documentElement) return;
      if (!el.querySelector("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])")) return;
      el.inert = true;
      el.dataset.ariaHiddenInert = "1";
    });
  }

  function bindHiddenInert() {
    if (bindHiddenInert.done || typeof MutationObserver !== "function") {
      syncShellCovered();
      syncAriaHiddenInert();
      return;
    }
    bindHiddenInert.done = true;
    const obs = new MutationObserver(() => {
      syncShellCovered();
      syncAriaHiddenInert();
    });
    obs.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-hidden", "hidden", "data-overlay-phase"],
    });
    syncShellCovered();
    syncAriaHiddenInert();
  }

  function presentOverlay(el, mode) {
    if (!el) return "missing";
    cancelMoveLock();
    const result = overlayMotion.open(el, { mode: mode || "class" });
    syncShellCovered();
    syncAriaHiddenInert();
    return result;
  }

  function dismissOverlay(el, mode) {
    if (!el) return "missing";
    return overlayMotion.close(el, {
      mode: mode || "class",
      onExitStart: () => {
        deactivateDialogFocus(el);
        syncShellCovered();
        syncAriaHiddenInert();
      },
      onHidden: () => {
        syncShellCovered();
        syncAriaHiddenInert();
      },
    });
  }

  function isOverlayOpen(sel, { classOpen = true } = {}) {
    const el = $(sel);
    return overlayLogicallyOpen(el, { mode: classOpen ? "class" : "hidden" });
  }

  function navSnapshot() {
    const splash = $("#splash");
    const splashOpen = overlayLogicallyOpen(splash, { mode: "hidden" });
    return {
      privacyConsent: isOverlayOpen("#privacyConsent"),
      prologue: isOverlayOpen("#prologue"),
      ceremony: isOverlayOpen("#ceremony"),
      ending: isOverlayOpen("#ending"),
      shortcodeModal: isOverlayOpen("#shortcodeModal"),
      builtinDrawer: overlayLogicallyOpen($("#builtinDrawer"), { mode: "hidden" }),
      editorOverlay: overlayLogicallyOpen($("#editorOverlay"), { mode: "hidden" }),
      shareCardPreview: overlayLogicallyOpen($("#shareCardPreview"), { mode: "hidden" }),
      dailyOverlay: overlayLogicallyOpen($("#dailyOverlay"), { mode: "hidden" }),
      codex: isOverlayOpen("#codex"),
      about: isOverlayOpen("#about"),
      audioPanel: isOverlayOpen("#audioPanel"),
      hintDrawer: overlayLogicallyOpen($("#hintDrawer"), { mode: "hidden" }),
      replayDock: !!(replayCtrl.active || overlayLogicallyOpen($("#replayDock"), { mode: "hidden" })),
      winOverlay: overlayLogicallyOpen($("#winOverlay"), { mode: "hidden" }),
      starChart: isOverlayOpen("#starChart"),
      saveResetConfirm: isOverlayOpen("#saveResetConfirm"),
      exitConfirm: isOverlayOpen("#exitConfirm"),
      // Exit start, not transitionend. Gameplay must not wait out the dissolve.
      splashVisible: splashOpen,
      inPlay: !!(splashDismissed && splash && !splashOpen),
    };
  }

  function isTypingTarget(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    const tag = String(el.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return true;
    if (el.isContentEditable) return true;
    const ce = el.getAttribute && el.getAttribute("contenteditable");
    if (ce === "" || ce === "true") return true;
    try {
      return !!(el.closest && el.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"));
    } catch (_) {
      return false;
    }
  }

  function isBlockingOverlayOpen() {
    const snap = navSnapshot();
    // Hint drawer is a non-modal play aid: board + dock stay usable while it is open.
    return Object.entries(snap).some(([k, v]) => v && k !== "inPlay" && k !== "hintDrawer");
  }

  /* —— Dialog focus trap (PR20-B1): inert backdrop + Tab cycle + restore focus —— */
  let dialogFocusStack = [];
  let dialogFocusTrapBound = false;

  function focusableInDialog(root) {
    if (!root) return [];
    return [...root.querySelectorAll(
      "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"
    )].filter((el) => {
      if (el.disabled) return false;
      if (el.getAttribute("aria-hidden") === "true") return false;
      if (el.closest("[inert]")) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
  }

  function clearMarkedInert() {
    document.querySelectorAll("[data-astral-inert='1']").forEach((el) => {
      el.inert = false;
      el.removeAttribute("data-astral-inert");
    });
  }

  function markInert(el) {
    if (!el || !(el instanceof HTMLElement)) return;
    el.inert = true;
    el.setAttribute("data-astral-inert", "1");
  }

  function syncDialogBackdropInert() {
    clearMarkedInert();
    const top = dialogFocusStack[dialogFocusStack.length - 1];
    if (!top || !top.el) return;
    const dialog = top.el;
    for (const child of document.body.children) {
      if (!(child instanceof HTMLElement)) continue;
      if (child === dialog) continue;
      if (child.id === "gamepadToast") continue;
      // #audioPanelBackdrop is the click-outside target for the volume dialog.
      // inert swallows that tap (Haoxian headless Chrome). Other dialogs still inert it.
      if (dialog.id === "audioPanel" && child.id === "audioPanelBackdrop") continue;
      if (child.contains(dialog)) {
        for (const sub of child.children) {
          if (!(sub instanceof HTMLElement)) continue;
          if (sub === dialog || sub.contains(dialog)) continue;
          if (dialog.id === "audioPanel" && sub.id === "audioPanelBackdrop") continue;
          // Keep board + action dock (and top HUD) interactive while the hint sheet is open.
          if (dialog.id === "hintDrawer") {
            if (sub.id === "boardWrap" || sub.classList.contains("hud-bottom") || sub.classList.contains("hud-top") || sub.classList.contains("sky-bed")) continue;
          }
          markInert(sub);
        }
        continue;
      }
      markInert(child);
    }
  }

  function ensureDialogFocusTrap() {
    if (dialogFocusTrapBound) return;
    dialogFocusTrapBound = true;
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      const top = dialogFocusStack[dialogFocusStack.length - 1];
      if (!top || !top.el || !top.el.isConnected) return;
      const list = focusableInDialog(top.el);
      if (!list.length) {
        e.preventDefault();
        if (!top.el.hasAttribute("tabindex")) top.el.setAttribute("tabindex", "-1");
        try { top.el.focus({ preventScroll: true }); } catch (_) {}
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      const inside = !!(active && top.el.contains(active));
      if (e.shiftKey) {
        if (!inside || active === first) {
          e.preventDefault();
          try { last.focus({ preventScroll: true }); } catch (_) {}
        }
      } else if (!inside || active === last) {
        e.preventDefault();
        try { first.focus({ preventScroll: true }); } catch (_) {}
      }
    }, true);
  }

  function activateDialogFocus(dialog) {
    if (!dialog) return;
    ensureDialogFocusTrap();
    dialogFocusStack = dialogFocusStack.filter((entry) => entry.el !== dialog);
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogFocusStack.push({ el: dialog, restoreFocus: prev });
    syncDialogBackdropInert();
    requestAnimationFrame(() => {
      const list = focusableInDialog(dialog);
      const target = list[0] || dialog;
      if (target === dialog && !dialog.hasAttribute("tabindex")) {
        dialog.setAttribute("tabindex", "-1");
      }
      try { target.focus({ preventScroll: true }); } catch (_) {}
    });
  }

  function deactivateDialogFocus(dialog) {
    if (!dialog) return;
    const idx = dialogFocusStack.map((entry) => entry.el).lastIndexOf(dialog);
    if (idx < 0) {
      syncDialogBackdropInert();
      return;
    }
    const entry = dialogFocusStack.splice(idx, 1)[0];
    syncDialogBackdropInert();
    const restore = entry.restoreFocus;
    const top = dialogFocusStack[dialogFocusStack.length - 1];
    // Prefer the opener button; fall back to the newly exposed dialog.
    // Restore synchronously so click-close handlers beat the browser's
    // post-click focus retention on the just-hidden control.
    const tryFocus = (el) => {
      if (!el || !el.isConnected) return false;
      if (el.closest("[inert]")) return false;
      try {
        el.focus({ preventScroll: true });
        return document.activeElement === el;
      } catch (_) {
        return false;
      }
    };
    if (!tryFocus(restore)) {
      if (top && top.el) {
        const list = focusableInDialog(top.el);
        if (!tryFocus(list[0])) tryFocus(top.el);
      }
    }
  }

  function releaseAllDialogFocus() {
    dialogFocusStack = [];
    clearMarkedInert();
  }

  /** QA probe for reduced-motion FX suppression (shake / mirror flash / goal pulse). */
  function motionFxProbe() {
    const now = performance.now();
    // Save slot "0" only clears the preference. system reduce / lowPower / saveData still quiet FX.
    const quiet = still();
    let shakeX = 0;
    if (shake && !quiet) {
      const elapsed = now - shake.t0;
      if (elapsed < shake.dur) {
        const u = 1 - elapsed / shake.dur;
        shakeX = Math.sin(elapsed * 0.08) * SHAKE_PX * u;
      }
    }
    const mirrorAlpha = (!quiet && now < mirrorFlashUntil)
      ? 0.16 * ((mirrorFlashUntil - now) / MIRROR_FLASH_MS)
      : 0;
    const goalPulse = quiet ? 0.85 : (0.7 + 0.3 * Math.sin(animT * 0.008));
    return {
      reducedMotion: !!reducedMotion,
      still: quiet,
      shakeArmed: !!shake,
      shakeX,
      mirrorFlashActive: !quiet && now < mirrorFlashUntil,
      mirrorAlpha,
      goalPulse,
      goalPulseStable: quiet,
    };
  }

  function openExitConfirm(kind) {
    exitConfirmKind = kind;
    const m = $("#exitConfirm");
    const body = $("#exitConfirmBody");
    const title = $("#exitConfirmTitle");
    if (!m) return;
    if (title) title.textContent = kind === "leave-play"
      ? I18n.t("ui.exit.leavePlayTitle")
      : I18n.t("ui.exit.leaveAppTitle");
    if (body) {
      body.textContent = kind === "leave-play"
        ? I18n.t("ui.exit.leavePlayBody")
        : I18n.t("ui.exit.leaveAppBody");
    }
    presentOverlay(m, "class");
    historyBridge.pushLayer("exitConfirm");
    activateDialogFocus(m);
    wakeBoard("ui");
  }

  function closeExitConfirm() {
    const m = $("#exitConfirm");
    if (m) dismissOverlay(m, "class");
    exitConfirmKind = null;
    wakeBoard("ui");
  }

  function confirmExitAction() {
    const kind = exitConfirmKind;
    closeExitConfirm();
    if (kind === "leave-play") {
      hideWin();
      void returnToStarChart();
      return { action: "left-play" };
    }
    try {
      const CapApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (CapApp && typeof CapApp.exitApp === "function") {
        CapApp.exitApp();
        return { action: "exit-app" };
      }
    } catch (_) {}
    showBanner(I18n.t("ui.banner.leaveReady"), "ok", { key: "ui.banner.leaveReady" });
    return { action: "exit-soft" };
  }

  function closeLayerByName(name) {
    switch (name) {
      case "prologue": closePrologue({ skipped: true }); break;
      case "ceremony": closeCeremony({ skipped: true }); break;
      case "ending": closeEnding({ skipped: true }); break;
      case "shortcodeModal": closeShortcodeModal(); break;
      case "builtinDrawer": closeBuiltinDrawer(); break;
      case "editorOverlay": closeEditor(); break;
      case "shareCardPreview": closeShareCardPreview(); break;
      case "dailyOverlay": closeDailyOverlay(); break;
      case "codex": closeCodex(); break;
      case "about": closeAbout(); break;
      case "audioPanel":
        if (window.__ASTRAL_M2__ && window.__ASTRAL_M2__.closeAudioPanel) {
          window.__ASTRAL_M2__.closeAudioPanel();
        }
        break;
      case "hintDrawer": closeHintDrawer(); break;
      case "replayDock":
        if (replayCtrl && typeof replayCtrl.close === "function") replayCtrl.close();
        break;
      case "winOverlay": hideWin(); break;
      case "starChart": closeStarChart(); break;
      case "saveResetConfirm": closeSaveResetConfirm(); break;
      case "exitConfirm": closeExitConfirm(); break;
      default: break;
    }
  }

  function handleBackPress() {
    const snap = navSnapshot();
    const decision = decideBack(snap);
    lastBackDecision = { ...decision, at: performance.now(), snap };
    wakeBoard("ui");
    if (decision.action === "close") {
      closeLayerByName(decision.target);
      return decision;
    }
    if (decision.action === "confirm-leave-play") {
      openExitConfirm("leave-play");
      return decision;
    }
    if (decision.action === "confirm-exit") {
      openExitConfirm("exit-app");
      return decision;
    }
    if (decision.action === "noop") {
      showBanner(I18n.t("ui.banner.privacyRequired"), "ok", { key: "ui.banner.privacyRequired" });
      return decision;
    }
    return decision;
  }

  function wakeBoard(reason) {
    renderGov.wake(reason || "input");
  }

  function syncBoardBusyFlags() {
    const now = performance.now();
    let motionBusy = false;
    motion.forEach((m) => {
      if (m && m.dur && now - m.t0 < m.dur) motionBusy = true;
    });
    for (const [id, pose] of heroAction) {
      if (pose.until <= now) heroAction.delete(id);
    }
    renderGov.setBusy("heroAction", !still() && heroAction.size > 0);
    renderGov.setBusy("motion", motionBusy);
    renderGov.setBusy("juice", !still() && juice.active(now));
    renderGov.setBusy("dust", dustPuffs.length > 0);
    renderGov.setBusy("shake", !!(shake && now - shake.t0 < shake.dur));
    renderGov.setBusy("mirror", now < mirrorFlashUntil);
    renderGov.setBusy("winBloom", now < winBloomUntil);
    renderGov.setBusy("reject", !!(rejectFlash && now - rejectFlash.t < REJECT_FLASH_MS));
    renderGov.setBusy("resetHold", !!resetHold.active);
    renderGov.setBusy("replay", !!(replayCtrl && replayCtrl.active && replayCtrl.playing));
    renderGov.setBusy("hintPreview", !!(hintActive || ($("#hintDrawer") && !$("#hintDrawer").hidden)));
    renderGov.setBusy("prologue", isOverlayOpen("#prologue"));
    renderGov.setBusy("ceremony", isOverlayOpen("#ceremony"));
    renderGov.setBusy("ending", isOverlayOpen("#ending"));
  }

  function reasonZh(reason) {
    if (!reason) return I18n.t("ui.banner.rejectFallback");
    if (REJECT_ZH[reason]) return REJECT_ZH[reason];
    const snake = String(reason).replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/-/g, "_").toLowerCase();
    return REJECT_ZH[snake] || I18n.t("ui.banner.rejectFallback");
  }

  function clearBanner() {
    const el = $("#banner");
    if (!el) return;
    el.classList.remove("show", "ok", "deadlock", "above-dock");
    el.textContent = "";
    lastBannerKey = null;
    lastBannerVars = null;
    lastBannerKind = "ok";
    if (bannerClearTimer) { clearTimeout(bannerClearTimer); bannerClearTimer = null; }
  }

  /**
   * @param {string} msg
   * @param {string} [kind]
   * @param {{ key?: string, vars?: object|null }} [opts] — when key is set, locale switch re-translates.
   */
  function showBanner(msg, kind, opts) {
    const el = $("#banner");
    if (!el) return;
    if (bannerClearTimer) { clearTimeout(bannerClearTimer); bannerClearTimer = null; }
    if (opts && opts.key) {
      lastBannerKey = opts.key;
      lastBannerVars = opts.vars || null;
      msg = I18n.t(opts.key, opts.vars, msg);
    } else {
      lastBannerKey = null;
      lastBannerVars = null;
    }
    lastBannerKind = kind || "ok";
    el.textContent = msg;
    el.classList.toggle("motion-instant", !!still());
    el.classList.remove("ok", "deadlock", "above-dock");
    if (opts && opts.aboveDock) el.classList.add("above-dock");
    if (kind === "ok") el.classList.add("ok");
    if (kind === "deadlock") el.classList.add("deadlock");
    el.classList.add("show");
    // Keep toast fully inside the play viewport; never peek under the star-chart modal.
    if (document.body.classList.contains("chart-open")) {
      el.classList.add("chart-safe");
    } else {
      el.classList.remove("chart-safe");
    }
    const holdMs = opts && opts.holdMs ? opts.holdMs : (kind === "deadlock" ? 4800 : 2200);
    bannerClearTimer = setTimeout(() => {
      el.classList.remove("show");
      setTimeout(() => {
        if (!el.classList.contains("show")) {
          el.textContent = "";
          lastBannerKey = null;
          lastBannerVars = null;
        }
        el.classList.remove("ok", "deadlock", "chart-safe", "above-dock");
      }, 240);
      bannerClearTimer = null;
    }, holdMs);
  }

  function repaintBannerForLocale() {
    const el = $("#banner");
    if (!el || !el.classList.contains("show") || !lastBannerKey) return;
    const key = lastBannerKey;
    const vars = lastBannerVars;
    const kind = lastBannerKind;
    showBanner(I18n.t(key, vars), kind, { key, vars });
  }

  function spawnDustFromPush(fromState, toState) {
    if (still()) return;
    if (!fromState || !toState) return;
    const before = new Map();
    (fromState.entities || []).forEach((e) => before.set(e.id, e));
    (toState.entities || []).forEach((e) => {
      if (![Kind.Hero, Kind.Box, Kind.LilyPad, Kind.SkippingStone].includes(e.kind)) return;
      const prev = before.get(e.id);
      if (!prev || (prev.x === e.x && prev.y === e.y)) return;
      const dx = e.x - prev.x;
      const dy = e.y - prev.y;
      dustPuffs.push({
        x: prev.x + 0.5,
        y: prev.y + 0.72,
        t0: performance.now(),
        dir: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "e" : "w") : (dy > 0 ? "s" : "n"),
      });
    });
    if (dustPuffs.length > 24) dustPuffs.splice(0, dustPuffs.length - 24);
  }

  function classifyMoveSfx(token, fromState, toState) {
    if (token === "ActivateMirror") return { name: "sfx_mirror_reflect", kind: "ok" };
    if (token === "SwapActiveHero") return { name: "sfx_swap", kind: "ok" };
    if (!fromState || !toState) return { name: "sfx_step", kind: "ok" };
    const before = new Map();
    (fromState.entities || []).forEach((e) => before.set(e.id, e));
    let lilyMoved = false;
    let boxMoved = false;
    let pulled = false;
    const hero = (fromState.entities || []).find((e) => e.id === fromState.active && e.kind === Kind.Hero);
    (toState.entities || []).forEach((e) => {
      const prev = before.get(e.id);
      if (!prev || (prev.x === e.x && prev.y === e.y)) return;
      if (e.kind === Kind.LilyPad) lilyMoved = true;
      if (e.kind === Kind.Box || e.kind === Kind.SkippingStone || e.kind === Kind.Mirror) boxMoved = true;
      if (hero && hero.pull && e.id !== hero.id && (e.kind === Kind.Box || e.kind === Kind.Mirror || e.kind === Kind.SkippingStone)) {
        pulled = true;
      }
    });
    if (lilyMoved) return { name: "sfx_water_ripple", kind: "ok" };
    if (pulled) return { name: "sfx_magnet_pull", kind: "ok" };
    if (boxMoved) return { name: "sfx_push", kind: "ok" };
    return { name: "sfx_step", kind: "ok" };
  }

  function syncAdaptiveBgm(opts) {
    const cover = !splashDismissed && $("#splash") && !$("#splash").hidden;
    const chartOpen = overlayLogicallyOpen($("#starChart"), { mode: "class" });
    if (opts && opts.cover) {
      AudioFX.setScene("cover");
      return;
    }
    if (cover && !(opts && opts.forceWorld)) {
      AudioFX.setScene("cover");
      return;
    }
    if (chartOpen && !(opts && opts.forceWorld)) {
      AudioFX.setScene("starchart");
      return;
    }
    const scene = AudioFX.sceneFromWorld(world);
    AudioFX.setScene(scene);
  }

  function snapMotion() {
    // Align all in-flight visuals to logical endpoints so input never blocks.
    if (!state) { motion.clear(); return; }
    motion.clear();
    state.entities.forEach((e) => {
      motion.set(e.id, { fx: e.x, fy: e.y, tx: e.x, ty: e.y, t0: 0, dur: 0 });
    });
  }

  function beginMotion(fromState, toState, dur, pushing = false) {
    const now = performance.now();
    const next = new Map();
    const fromMap = new Map();
    (fromState && fromState.entities || []).forEach((e) => fromMap.set(e.id, e));
    toState.entities.forEach((e) => {
      const prev = fromMap.get(e.id);
      const curVis = motion.get(e.id);
      const fx = prev ? prev.x : (curVis ? curVis.tx : e.x);
      const fy = prev ? prev.y : (curVis ? curVis.ty : e.y);
      if (fx === e.x && fy === e.y) {
        next.set(e.id, { fx: e.x, fy: e.y, tx: e.x, ty: e.y, t0: now, dur: 0 });
      } else {
        const hold = pushing && (e.kind === Kind.Box || e.id === toState.active) ? 36 : 0;
        next.set(e.id, { fx, fy, tx: e.x, ty: e.y, t0: now, dur, hold });
      }
    });
    motion.clear();
    next.forEach((v, k) => motion.set(k, v));
  }

  function visualPos(e) {
    const m = motion.get(e.id);
    if (still() || !m || !m.dur) return { x: e.x, y: e.y };
    const hold = m.hold || 0;
    const t = Math.max(0, Math.min(1, (performance.now() - m.t0 - hold) / (m.dur - hold)));
    const u = easeOutCubic(t);
    return { x: m.fx + (m.tx - m.fx) * u, y: m.fy + (m.ty - m.fy) * u };
  }

  async function bootWasm() {
    const factory = await import("./wasm/astral_core.js");
    Module = await factory.default();
    return Module;
  }

  function heroCount(st) {
    return (st && st.entities || []).filter((e) => e.kind === Kind.Hero).length;
  }

  function paintContextChip(btn, labelEl, mode) {
    if (!btn) return;
    const text = mode === "mirror" ? Narrative.TERMS.mirror_activate : Narrative.TERMS.wait;
    if (labelEl) labelEl.textContent = text;
    btn.title = text;
    btn.setAttribute("aria-label", text);
    btn.dataset.action = mode === "mirror" ? "ActivateMirror" : "Wait";
    btn.hidden = false;
  }

  function updateContextButton() {
    const btn = $("#btnContext");
    const label = $("#btnContextLabel");
    const alt = $("#btnContextAlt");
    const altLabel = $("#btnContextAltLabel");
    const switchBtn = $("#btnSwitch");
    if (!btn) return;
    const actions = contextActionsForLevel({
      entities: (state && state.entities) || [],
      intended_mechanisms: (levelMeta && levelMeta.intended_mechanisms) || [],
    });
    contextActions = actions;
    if (actions.mirror && actions.wait) {
      paintContextChip(btn, label, "mirror");
      paintContextChip(alt, altLabel, "wait");
    } else if (actions.mirror) {
      paintContextChip(btn, label, "mirror");
      if (alt) alt.hidden = true;
    } else if (actions.wait) {
      paintContextChip(btn, label, "wait");
      if (alt) alt.hidden = true;
    } else {
      btn.hidden = true;
      if (alt) alt.hidden = true;
    }
    // M5: hide switch entirely on single-hero levels (no greyed placeholder).
    if (switchBtn) {
      const multi = heroCount(state) > 1;
      switchBtn.hidden = !multi;
      switchBtn.disabled = !multi;
      switchBtn.setAttribute("aria-disabled", multi ? "false" : "true");
    }
    syncKbLegend();
    // Dock width may change when 切人 appears/hides — refit safe band.
    fitCamera();
  }

  function syncKbLegend() {
    const el = $("#kbLegend");
    if (!el) return;
    const multi = heroCount(state) > 1;
    const key = multi ? "ui.hud.kbLegendSwap" : "ui.hud.kbLegend";
    el.setAttribute("data-i18n", key);
    // Only list keys this level uses: drop Space/wait and E/mirror when the level has neither.
    const actions = contextActionsForLevel({
      entities: (state && state.entities) || [],
      intended_mechanisms: (levelMeta && levelMeta.intended_mechanisms) || [],
    });
    // Catalog order is fixed: ... hint, Space/wait, E/mirror, M/mute. Drop by position.
    const parts = String(I18n.t(key)).split(" · ");
    const muteIdx = parts.length - 1;
    const kept = parts.filter((_, i) => {
      if (!actions.wait && i === muteIdx - 2) return false;
      if (!actions.mirror && i === muteIdx - 1) return false;
      return true;
    });
    el.textContent = kept.join(" · ");
  }

  function setUndoHighlight(on) {
    const btn = $("#btnUndo");
    if (btn) btn.classList.toggle("pulse-needed", !!on && !still());
  }

  function handleFailedState() {
    if (!state || !state.failed) {
      setUndoHighlight(false);
      deadlockShown = false;
      return;
    }
    setUndoHighlight(true);
    if (!deadlockShown) {
      showBanner(I18n.t("ui.banner.deadlock"), "deadlock", { key: "ui.banner.deadlock" });
      deadlockShown = true;
      bumpDiag("stuckEvents", 1);
    }
  }

  function hideWin() {
    const el = $("#winOverlay");
    if (el) dismissOverlay(el, "hidden");
    syncPortalGameplay();
  }

  function currentMinSteps() {
    if (levelMeta && levelMeta.min_steps) return levelMeta.min_steps | 0;
    try {
      const meta = levelJson ? JSON.parse(levelJson) : null;
      return (meta && meta.verification && meta.verification.min_steps) || 0;
    } catch (_) {
      return 0;
    }
  }

  function paintWinStars(patch) {
    const starsEl = $("#winStars");
    const metaEl = $("#winStarMeta");
    const n = patch && patch.lastClearStars != null
      ? patch.lastClearStars
      : (patch && patch.stars) || StarRating.computeStars(stepCount, currentMinSteps());
    const hinted = !!(patch && patch.clearMode === "hinted");
    if (starsEl) {
      starsEl.textContent = StarRating.starsGlyph(n, hinted ? "✧" : "★");
      starsEl.classList.toggle("is-soft", hinted);
      starsEl.classList.toggle("is-gold", !hinted);
      starsEl.dataset.clearMode = hinted ? "hinted" : "solo";
      starsEl.style.animation = "none";
      void starsEl.offsetWidth;
      starsEl.style.animation = "";
    }
    if (metaEl) {
      const best = patch && patch.bestSteps != null ? patch.bestSteps : stepCount;
      const minS = currentMinSteps();
      metaEl.textContent = minS > 0
        ? I18n.t("ui.hud.stepsLineBestMin", { steps: stepCount, best, min: minS })
        : I18n.t("ui.hud.stepsLineBest", { steps: stepCount, best });
    }
  }

  function paintClearInsight() {
    const title = $("#winOverlayTitle");
    if (!title) return;
    const key = "insights." + (currentId || "");
    title.textContent = currentId && I18n.has(key) ? I18n.t(key) : I18n.t("ui.win.aligned");
  }

  function showWin() {
    const el = $("#winOverlay");
    if (!el) return;
    paintClearInsight();
    const wasHidden = el.hidden;
    const already = overlayLogicallyOpen(el, { mode: "hidden" });
    presentOverlay(el, "hidden");
    if (!already) activateDialogFocus(el);
    paintWinStars(lastClearPatch || loadProgress()[currentId]);
    if (wasHidden && PortalSDK.isPortal()) {
      PortalSDK.recordLevelClear();
      PortalSDK.gameplayStop();
      PortalSDK.happyTime();
    }
  }

  async function openReplayForLevel(levelId) {
    const prog = loadProgress()[levelId];
    if (!prog || !prog.cleared || !Array.isArray(prog.inputHistory) || !prog.inputHistory.length) {
      showBanner(I18n.t("ui.banner.noReplay"), "deadlock", { key: "ui.banner.noReplay" });
      return;
    }
    hideWin();
    closeHintDrawer();
    closeStarChart();
    if (levelId !== currentId || !levelJson) {
      await loadLevel(levelId);
    }
    lastClearPatch = Object.assign({}, prog);
    suppressProgressSave = true;
    replayHost.module = Module;
    document.body.classList.add("replay-active");
    const dock = $("#replayDock");
    if (dock) dockMotion.open(dock, { mode: "hidden" });
    await replayCtrl.open({ levelJson, tokens: prog.inputHistory });
  }

  async function openReplayFromClear() {
    const hist = (lastClearPatch && lastClearPatch.inputHistory) || inputHistory;
    if (!hist || !hist.length || !levelJson) return;
    hideWin();
    closeHintDrawer();
    suppressProgressSave = true;
    replayHost.module = Module;
    document.body.classList.add("replay-active");
    const dock = $("#replayDock");
    if (dock) dockMotion.open(dock, { mode: "hidden" });
    await replayCtrl.open({ levelJson, tokens: hist.slice() });
  }

  function releaseHintDrawer(el) {
    deactivateDialogFocus(el);
    document.body.classList.remove("hint-open");
    hintActive = false;
    renderGov.clearBusy("hintPreview");
    syncNarrativeBubbleCover();
    syncPortalGameplay();
    wakeBoard("ui");
    requestAnimationFrame(() => { fitCamera(); draw(); });
  }

  function closeHintDrawer() {
    const el = $("#hintDrawer");
    if (!el) return;
    if (!overlayLogicallyOpen(el, { mode: "hidden" })) {
      if (el.dataset.overlayPhase !== "exit") releaseHintDrawer(el);
      return;
    }
    drawerMotion.close(el, {
      mode: "hidden",
      onExitStart: () => releaseHintDrawer(el),
    });
  }

  function formatHintBody(tierObj) {
    if (!tierObj) return "";
    let html = "<div>" + String(tierObj.body || "") + "</div>";
    (tierObj.extra || []).forEach((line) => {
      html += '<span class="hint-extra">' + String(line) + "</span>";
    });
    return html;
  }

  function refreshHintDrawer() {
    if (!levelMeta) return;
    const copy = Narrative.levelCopy(currentId);
    const rawWhisper = copy && copy.whisper;
    const whisper = rawWhisper ? deviceWhisper(currentId, rawWhisper) : rawWhisper;
    const packs = HintEngine.buildAllTiers(levelMeta, {
      whisper,
      inputHistory,
      tier3Reveal: hintTier3Reveal,
    });
    const t1 = $("#hintTier1");
    const t2 = $("#hintTier2");
    const t3 = $("#hintTier3");
    if (t1) {
      t1.innerHTML = formatHintBody(packs.tier1);
      t1.hidden = hintMaxRevealed < 1;
    }
    if (t2) {
      t2.innerHTML = formatHintBody(packs.tier2);
      t2.hidden = hintMaxRevealed < 2;
    }
    if (t3) {
      t3.innerHTML = formatHintBody(packs.tier3);
      t3.hidden = hintMaxRevealed < 3;
    }
    const btn2 = document.querySelector('.hint-tier-btn[data-reveal="2"]');
    const btn3 = document.querySelector('.hint-tier-btn[data-reveal="3"]');
    if (btn2) btn2.disabled = hintMaxRevealed < 1;
    if (btn3) {
      btn3.disabled = hintMaxRevealed < 2;
      const lbl3 = btn3.querySelector(".hint-tier-label");
      if (lbl3) {
        const useRewardLabel = portalMayShowAds() && hintMaxRevealed < 3;
        lbl3.textContent = I18n.t(useRewardLabel ? "ui.hint.tier3Rewarded" : "ui.hint.tier3");
      }
    }
    const next = $("#btnHintNextStep");
    if (next) {
      const rem = packs.tier3 && packs.tier3.remaining != null ? packs.tier3.remaining : 0;
      next.hidden = !(hintMaxRevealed >= 3 && rem > 1 && hintTier3Reveal < rem - 1);
    }
  }

  function revealHintTier(tier) {
    const t = Math.max(1, Math.min(3, tier | 0));
    const fresh = t > hintMaxRevealed;
    if (fresh) {
      hintMaxRevealed = t;
      // Layer 1 is a mechanic glance: it does not lower stars or mark a hinted clear.
      if (t >= 2) hintsUsedThisAttempt = Math.max(hintsUsedThisAttempt, t);
      AudioFX.play("sfx_hint_chime", "ok");
    }
    refreshHintDrawer();
  }

  function openHintDrawer() {
    cancelMoveLock();
    const el = $("#hintDrawer");
    if (!el) return;
    const wasOpen = overlayLogicallyOpen(el, { mode: "hidden" });
    const whisperEl = $("#hintLevelWhisper");
    const copy = Narrative.levelCopy(currentId);
    if (whisperEl) {
      if (copy && copy.whisper) {
        whisperEl.hidden = false;
        whisperEl.textContent = deviceWhisper(currentId, copy.whisper);
      } else {
        whisperEl.hidden = true;
        whisperEl.textContent = "";
      }
    }
    showLevelWhisper(currentId);
    drawerMotion.open(el, { mode: "hidden" });
    document.body.classList.add("hint-open");
    if (!wasOpen) bumpDiag("hintOpens", 1);
    hintActive = true;
    historyBridge.pushLayer("hintDrawer");
    activateDialogFocus(el);
    renderGov.markBusy("hintPreview");
    syncPortalGameplay();
    wakeBoard("ui");
    refreshHintDrawer();
    syncNarrativeBubbleCover();
    requestAnimationFrame(() => { fitCamera(); wakeBoard("ui"); draw(); });
  }

  let baselineHeroIds = new Set();

  function resetHintAttempt() {
    heroAction.clear();
    cloneOwner.clear();
    litMirrors.clear();
    juice.clear();
    mirrorFlashUntil = 0;
    inputHistory = [];
    hintsUsedThisAttempt = 0;
    hintMaxRevealed = 0;
    hintTier3Reveal = 0;
    pullCoachShown = false;
    closeHintDrawer();
  }

  async function loadLevelFromObject(meta, { id, custom } = {}) {
    cancelMoveLock();
    pullCoachShown = false;
    enterChromeReady = false;
    enterNarrativeGen += 1;
    clearBanner();
    hideWin();
    hideNarrativeBubble();
    deadlockShown = false;
    setUndoHighlight(false);
    snapMotion();
    stepCount = 0;
    facing.clear();
    pushRecoil.clear();
    dustPuffs.length = 0;
    winBloomUntil = 0;
    lastClearPatch = null;
    resetHintAttempt();
    customLevelPlaying = !!custom;
    levelJson = typeof meta === "string" ? meta : JSON.stringify(meta);
    let parsed = meta;
    try {
      parsed = typeof meta === "string" ? JSON.parse(meta) : meta;
      world = parsed.world_or_fusion || "clockwork_north";
      levelMeta = CausalPreview.levelMetaFromJson(parsed);
    } catch (_) {
      world = "clockwork_north";
      levelMeta = CausalPreview.levelMetaFromJson(null);
    }
    const ok = Module.loadLevel(levelJson);
    if (!ok) throw new Error("loadLevel failed: " + (id || "custom"));
    currentId = id || (parsed && parsed.level_id) || "custom";
    state = JSON.parse(Module.getState());
    prevState = state;
    snapMotion();
    baselineHeroIds = new Set(
      (state.entities || []).filter((e) => e.kind === Kind.Hero).map((e) => e.id)
    );
    (state.entities || []).forEach((e) => {
      if (e.kind === Kind.Hero) facing.set(e.id, "s");
    });
    cam = { scale: 1 };
    applyPlayBackground();
    fitCamera();
    updateHud();
    updateContextButton();
    syncSwipeCoach();
    if (!custom) showMicroHint(currentId);
    renderStarChart();
    closeStarChart();
    syncAdaptiveBgm({ forceWorld: true });
    draw();
    beginSceneDissolve();
    if (!custom) requestAnimationFrame(() => maybeNarrativeOnEnter(currentId));
    return true;
  }

  async function loadLevel(id) {
    cancelPendingStarClick();
    enterChromeReady = false;
    enterNarrativeGen += 1;
    clearBanner();
    hideWin();
    hideNarrativeBubble();
    deadlockShown = false;
    setUndoHighlight(false);
    snapMotion();
    stepCount = 0;
    facing.clear();
    pushRecoil.clear();
    dustPuffs.length = 0;
    winBloomUntil = 0;
    lastClearPatch = null;
    customLevelPlaying = false;
    resetHintAttempt();
    const res = await fetch("./levels/" + id + ".json");
    levelJson = await res.text();
    try {
      const meta = JSON.parse(levelJson);
      world = meta.world_or_fusion || "clockwork_north";
      levelMeta = CausalPreview.levelMetaFromJson(meta);
    } catch (_) {
      world = "clockwork_north";
      levelMeta = CausalPreview.levelMetaFromJson(null);
    }
    const ok = Module.loadLevel(levelJson);
    if (!ok) throw new Error("loadLevel failed: " + id);
    currentId = id;
    state = JSON.parse(Module.getState());
    prevState = state;
    snapMotion();
    baselineHeroIds = new Set(
      (state.entities || []).filter((e) => e.kind === Kind.Hero).map((e) => e.id)
    );
    (state.entities || []).forEach((e) => {
      if (e.kind === Kind.Hero) facing.set(e.id, "s");
    });
    cam = { scale: 1 };
    applyPlayBackground();
    fitCamera();
    updateHud();
    updateContextButton();
    syncSwipeCoach();
    showMicroHint(id);
    renderStarChart();
    closeStarChart();
    // Keep cover BGM while splash is still up; switch to world theme after CTA.
    syncAdaptiveBgm({ forceWorld: splashDismissed });
    draw();
    beginSceneDissolve();
    // Cover warm-load must not count as entering the realm. Marking the sector
    // seen under the splash drops the poem when 「开始探索」 loads this level again.
    if (splashDismissed) requestAnimationFrame(() => maybeNarrativeOnEnter(id));
  }

  /* M8 floating-island pedestal insets (logical px before cam.scale). */
  const ISLAND = { left: 22, right: 22, top: 14 };

  function boardMetrics() {
    const bw = state.width * cell;
    const bh = state.height * cell;
    return {
      bw,
      bh,
      fullW: bw + ISLAND.left + ISLAND.right,
      fullH: bh + ISLAND.top + bh * .24 + 16,
    };
  }

  function overlayBoxShown(el) {
    if (!el || el.hidden) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  }

  function fitCamera() {
    if (!state) return;
    const wrap = $("#boardWrap");
    if (!wrap) return;
    const { fullW, fullH } = boardMetrics();
    const wrapRect = wrap.getBoundingClientRect();
    if (wrapRect.width < 40 || wrapRect.height < 40) return;

    const hud = document.querySelector(".hud-top");
    const bubble = $("#narrativeBubble");
    const dock = document.querySelector(".hud-bottom");
    const coach = $("#swipeCoach");
    const drawer = $("#hintDrawer");
    const panel = drawer && drawer.querySelector(".hint-drawer-panel");
    const gap = 8;

    let top = wrapRect.top + gap;
    if (overlayBoxShown(hud)) top = Math.max(top, hud.getBoundingClientRect().bottom + gap);
    if (overlayBoxShown(bubble)) top = Math.max(top, bubble.getBoundingClientRect().bottom + gap);
    if (overlayBoxShown(coach)) top = Math.max(top, coach.getBoundingClientRect().bottom + gap);

    let bottom = wrapRect.bottom - gap;
    if (overlayBoxShown(dock)) bottom = Math.min(bottom, dock.getBoundingClientRect().top - gap);

    let left = wrapRect.left + gap;
    let right = wrapRect.right - gap;
    const wideHint = document.body.classList.contains("hint-open")
      && window.matchMedia("(min-width: 1100px) and (min-height: 640px)").matches;
    // I12: phone landscape uses a side rail (CSS). Right-avoid like the desktop
    // sidebar so the board does not sit under the panel. Do not raise bottom —
    // that would shrink height the I10 short-landscape way.
    const phoneLandHint = document.body.classList.contains("hint-open")
      && window.matchMedia("(orientation: landscape) and (max-height: 639.98px)").matches;
    const side = (wideHint || phoneLandHint)
      ? (overlayBoxShown(panel) ? panel : (overlayBoxShown(drawer) ? drawer : null))
      : null;
    if (side) right = Math.min(right, side.getBoundingClientRect().left - gap);
    // I11: narrow portrait hint framing — keep the island above the bottom hint
    // sheet. Portrait only so short landscape (e.g. 667x375) is not shrunk the
    // way I10's max-height band did. Drop the 420/780 clamps so phones under
    // 420-wide and tall 500-wide past 780px also sit above the sheet.
    // I13: just-over-699.98 short portrait (e.g. 700x800 / 720x800 / 700x850)
    // also raise above the sheet. Cap width <768 and height <875 so taller
    // wide portrait (700x900+) and tablet portrait that already clear the
    // lower character are not shrunk just to cut overlap.
    const midNarrowHint = document.body.classList.contains("hint-open")
      && (
        window.matchMedia("(orientation: portrait) and (max-width: 699.98px)").matches
        || window.matchMedia("(orientation: portrait) and (min-width: 700px) and (max-width: 767.98px) and (max-height: 874.98px)").matches
      );
    if (midNarrowHint && overlayBoxShown(panel)) {
      bottom = Math.min(bottom, panel.getBoundingClientRect().top - gap);
    }

    const safeW = Math.max(96, right - left);
    const safeH = Math.max(96, bottom - top);
    // Most of the outer wall may leave the screen. The first playable column stays fully inside.
    // A wide hint sidebar forbids that bleed so the island never slides under the drawer.
    const bleedX = side ? 0 : (ISLAND.left + cell * 0.85);
    const fitW = Math.max(cell * 3, fullW - bleedX * 2);
    let scale = Math.min(safeW / fitW, safeH / fullH);
    if (!Number.isFinite(scale) || scale <= 0) scale = 1;
    // I3: keep playable cells inside the safe band, but let decorative outer
    // walls bleed a little so tall/narrow boards (north_01 / south_01) are not
    // shrunk solely by the full-island clamp. hxm_01 still stays mostly framed.
    const wallBleed = side ? 0 : Math.min(ISLAND.left * 0.55, cell * 0.28);
    scale = Math.min(scale, safeW / Math.max(1, fullW - wallBleed * 2));
    cam.scale = Math.max(0.35, Math.min(scale, 3.2));

    const stage = wrap.querySelector(".board-stage");
    if (stage) {
      const canvasW = fullW * cam.scale;
      const canvasH = fullH * cam.scale;
      const safeCx = (left + right) / 2;
      const stageTop = (top - wrapRect.top) + Math.max(0, (safeH - canvasH) / 2);
      stage.style.margin = "0px";
      stage.style.left = (safeCx - wrapRect.left - canvasW / 2) + "px";
      stage.style.top = stageTop + "px";
    }
  }

  function isDirToken(token) {
    return token === "N" || token === "S" || token === "E" || token === "W";
  }

  function moveAnimPending() {
    if (still()) return false;
    const now = performance.now();
    let pending = false;
    motion.forEach((m) => {
      if (m && m.dur && now - m.t0 < m.dur) pending = true;
    });
    return pending;
  }

  function cancelMoveLock() {
    moveLockGen += 1;
    moveLockArmed = false;
    moveBuffer = null;
  }

  function armMoveLock() {
    if (still()) return;
    moveLockArmed = true;
    const gen = ++moveLockGen;
    const tick = () => {
      if (gen !== moveLockGen) return;
      if (moveAnimPending()) {
        requestAnimationFrame(tick);
        return;
      }
      moveLockArmed = false;
      const next = moveBuffer;
      moveBuffer = null;
      if (!next) return;
      if (state && (state.won || state.failed)) return;
      if (isBlockingOverlayOpen()) return;
      apply(next, { fromBuffer: true });
    };
    requestAnimationFrame(tick);
  }

  function requestMove(token) {
    if (!isDirToken(token)) return apply(token);
    if (replayCtrl.active) return { rejected: true, reason: "replay" };
    if (isBlockingOverlayOpen()) {
      cancelMoveLock();
      return { rejected: true, reason: "overlay" };
    }
    if (moveLockArmed && moveAnimPending()) {
      if (!moveBuffer) moveBuffer = token;
      return { buffered: true, token: moveBuffer };
    }
    return apply(token);
  }

  function apply(token, opts) {
    const silent = !!(opts && opts.silent);
    const undoAnim = !!(opts && opts.undoAnim);
    const fromBuffer = !!(opts && opts.fromBuffer);
    if (!fromBuffer) cancelMoveLock();
    if (replayCtrl.active) return { rejected: true, reason: "replay" };
    if (!Module || typeof Module.applyToken !== "function") {
      return { rejected: true, reason: "engine_not_ready" };
    }
    // Direct input still snaps an in-flight tween. Buffered input waits until it ends.
    snapMotion();
    wakeBoard("input");
    const before = state;
    const raw = Module.applyToken(token);
    const res = JSON.parse(raw);
    if (res.rejected) {
      rejectFlash = { token, t: performance.now() };
      if (!still()) {
        shake = { t0: performance.now(), dur: SHAKE_MS };
        renderGov.markBusy("shake");
      } else {
        shake = null;
      }
      const pullCoach = currentId === "north_03" && res.reason === "push_blocked" && !pullCoachShown;
      if (pullCoach) {
        pullCoachShown = true;
        const pullKey = isPrimaryTouch() && I18n.has("ui.coach.north03PullTouch")
          ? "ui.coach.north03PullTouch"
          : "ui.coach.north03Pull";
        showBanner(I18n.t(pullKey), "ok", { key: pullKey, holdMs: 6800, aboveDock: true });
      } else {
        const liftBlocked = currentId === "north_03" || res.reason === "mirror_target_blocked";
        showBanner(I18n.t("ui.banner.blocked", { reason: reasonZh(res.reason) }), undefined, { key: "ui.banner.blocked", vars: { reason: reasonZh(res.reason) }, aboveDock: liftBlocked });
      }
      AudioFX.play("sfx_invalid_red", "no");
      draw();
      return res;
    }
    prevState = before;
    state = JSON.parse(Module.getState());
    const pushing = !undoAnim && state.entities.some(e => e.kind === Kind.Box && before.entities.some(p => p.id === e.id && (p.x !== e.x || p.y !== e.y)));
    if (!undoAnim) recordHeroMove(token, before);
    beginMotion(before, state, undoAnim ? UNDO_MS : MOVE_MS, pushing);
    if (!still()) {
      const now = performance.now();
      const oldHero = before.entities.find(e => e.id === before.active);
      const hero = state.entities.find(e => e.id === state.active);
      if (oldHero && hero && oldHero.id !== hero.id) juice.add("handoff", oldHero, hero, now, 420);
      for (const entity of state.entities) {
        if (entity.kind !== Kind.Box && entity.kind !== Kind.Hero) continue;
        if (state.tiles[entity.y * state.width + entity.x] !== Tile.Goal) continue;
        if (!before.entities.some(e => e.id === entity.id && e.x === entity.x && e.y === entity.y)) juice.add("goal", entity, entity, now, 390);
      }
      if (state.won && hero) juice.add("win", hero, hero, now, WIN_BLOOM_MS);
    }
    if (!undoAnim) {
      appliedMoves.push(token);
      if (appliedMoves.length > 48) appliedMoves.shift();
      spawnDustFromPush(before, state);
      stepCount += 1;
      inputHistory.push(token);
      if (stepCount === 1) fadeMicroHint();
      hideNarrativeBubble();
      syncSwipeCoach();
    }
    litMirrors.clear();
    if (token === "ActivateMirror") {
      const candidates = CausalPreview.computeCausalPreviews(before, levelMeta).mirrors;
      const createdClone = state.entities.some(e => e.kind === Kind.Hero && !before.entities.some(old => old.id === e.id));
      for (const mirror of createdClone ? candidates : candidates.slice(0, 1)) litMirrors.add(mirror.mirrorId);
      mirrorFlashUntil = still() ? 0 : performance.now() + MIRROR_FLASH_MS;
    } else {
      mirrorFlashUntil = 0;
    }
    updateHud();
    updateContextButton();
    if (res.failed || state.failed) {
      handleFailedState();
      hideWin();
    } else if (state.won) {
      setUndoHighlight(false);
      deadlockShown = false;
      winBloomUntil = performance.now() + WIN_BLOOM_MS;
      const prevProg = loadProgress()[currentId];
      const clearPatch = StarRating.mergeClearProgress(prevProg, {
        hintsUsed: hintsUsedThisAttempt,
        hash: state.hash,
        steps: stepCount,
        inputHistory,
        minSteps: currentMinSteps(),
      });
      lastClearPatch = clearPatch;
      if (!suppressProgressSave && !customLevelPlaying && currentId && LEVEL_IDS.indexOf(currentId) >= 0) {
        saveProgress(currentId, clearPatch);
      }
      if (!suppressProgressSave && dailyPlayingDate) {
        DailyChallenge.recordClear(dailyPlayingDate, {
          levelId: currentId,
          steps: stepCount,
          minSteps: currentMinSteps(),
          clearMode: clearPatch.clearMode,
          optimal: currentMinSteps() > 0 ? stepCount <= currentMinSteps() : false,
        });
      }
      const winMode = $("#winClearMode");
      if (winMode) {
        const starTxt = StarRating.starsGlyph(
          clearPatch.lastClearStars || clearPatch.stars,
          clearPatch.clearMode === "hinted" ? "✧" : "★"
        );
        if (dailyPlayingDate) {
          winMode.textContent = I18n.t("ui.win.dailyLine", { stars: starTxt, date: dailyPlayingDate });
        } else if (customLevelPlaying) {
          winMode.textContent = I18n.t("ui.win.customLine", { stars: starTxt });
        } else {
          winMode.textContent = clearPatch.clearMode === "hinted"
            ? I18n.t("ui.win.hintedLine", { stars: starTxt })
            : I18n.t("ui.win.soloLine", { stars: starTxt });
        }
      }
      paintWinStars(clearPatch);
      showBanner(I18n.t("ui.banner.winStarsHome", { win: Narrative.TERMS.win }, I18n.t("ui.banner.win")), "ok", { key: "ui.banner.win" });
      AudioFX.play("sfx_level_win", "win");
      AudioFX.play("sfx_goal_lock", "ok", { gain: 0.45 });
      if (!customLevelPlaying) maybeNarrativeOnClear(currentId);
      renderStarChart();
      refreshSplashCta();
      let narrativeQueued = false;
      if (!customLevelPlaying && !suppressProgressSave && !dailyPlayingDate) {
        narrativeQueued = maybeTriggerNarrativeAfterClear(currentId);
      }
      if (!narrativeQueued) {
        setTimeout(() => showWin(), Math.min(WIN_MS, 180));
      }
    } else {
      setUndoHighlight(false);
      deadlockShown = false;
      hideWin();
      if (!silent) {
        const sfx = classifyMoveSfx(token, before, state);
        AudioFX.play(sfx.name, sfx.kind);
      }
    }
    if (!undoAnim && isDirToken(token)) {
      if (state && (state.won || state.failed)) moveBuffer = null;
      armMoveLock();
    }
    draw();
    return res;
  }

  function doUndo() {
    if (replayCtrl.active) return;
    cancelMoveLock();
    if (!Module || typeof Module.undo !== "function") return;
    snapMotion();
    const before = state;
    Module.undo();
    prevState = before;
    state = JSON.parse(Module.getState());
    beginMotion(before, state, UNDO_MS);
    rewindFrom(before);
    if (stepCount > 0) stepCount -= 1;
    if (inputHistory.length) inputHistory.pop();
    updateHud();
    updateContextButton();
    hideWin();
    if (state.failed) handleFailedState();
    else {
      setUndoHighlight(false);
      deadlockShown = false;
      clearBanner();
    }
    AudioFX.play("sfx_undo", "undo");
    draw();
  }

  function rewindFrom(before) {
    wakeBoard("input");
    heroAction.clear();
    litMirrors.clear();
    juice.clear();
    if (!before || still()) return;
    for (const e of state.entities) {
      const old = before.entities.find(item => item.id === e.id);
      if (old && (old.x !== e.x || old.y !== e.y)) juice.add("rewind", old, e, performance.now(), 210);
    }
  }

  function doReset() {
    if (replayCtrl.active) return;
    cancelMoveLock();
    pullCoachShown = false;
    snapMotion();
    Module.reset();
    facing.clear();
    cloneOwner.clear();
    const before = state;
    state = JSON.parse(Module.getState());
    rewindFrom(before);
    prevState = state;
    snapMotion();
    stepCount = 0;
    inputHistory = [];
    hintsUsedThisAttempt = 0;
    hintMaxRevealed = 0;
    hintTier3Reveal = 0;
    closeHintDrawer();
    updateHud();
    updateContextButton();
    showMicroHint(currentId);
    setUndoHighlight(false);
    deadlockShown = false;
    hideWin();
    clearBanner();
    // A first-visit poem that has not played yet still follows the replayed whisper.
    showLevelWhisper(currentId);
    syncSwipeCoach();
    bumpDiag("resets", 1);
    AudioFX.play("sfx_reset_parchment", "undo");
    draw();
  }

  function setResetProgress(pct) {
    const bar = $("#resetProgress");
    const btn = $("#btnReset");
    if (bar) bar.style.width = Math.max(0, Math.min(100, pct)) + "%";
    if (btn) btn.classList.toggle("holding", pct > 0);
  }
  function showResetHint() {
    if (!splashDismissed || (replayCtrl && replayCtrl.active)) return;
    // Short press feedback must sit above the bottom action dock, which paints over the board-wrap banner.
    showBanner(I18n.t("ui.hud.resetShort"), "ok", { key: "ui.hud.resetShort", holdMs: 3200, aboveDock: true });
  }
  function cancelResetHold(reason) {
    const elapsed = resetHold.active ? performance.now() - resetHold.started : 0;
    const shortRelease = resetHold.active && elapsed < RESET_HOLD_MS && reason !== "complete";
    if (resetHold.raf) cancelAnimationFrame(resetHold.raf);
    resetHold.active = false;
    resetHold.started = 0;
    resetHold.raf = 0;
    resetHold.source = null;
    setResetProgress(0);
    if (shortRelease) showResetHint();
  }
  function tickResetHold(now) {
    if (!resetHold.active) return;
    const elapsed = now - resetHold.started;
    setResetProgress((elapsed / RESET_HOLD_MS) * 100);
    if (elapsed >= RESET_HOLD_MS) {
      cancelResetHold("complete");
      doReset();
      return;
    }
    resetHold.raf = requestAnimationFrame(tickResetHold);
  }
  function beginResetHold(source) {
    if (resetHold.active) return;
    resetHold.active = true;
    resetHold.started = performance.now();
    resetHold.source = source;
    setResetProgress(1);
    resetHold.raf = requestAnimationFrame(tickResetHold);
  }

  function updateHud() {
    const levelEl = $("#levelId");
    if (levelEl) {
      if (customLevelPlaying) {
        levelEl.textContent = I18n.t("ui.hud.customPlay", null, "工坊·试玩");
        levelEl.title = I18n.t("ui.hud.customPlayTitle", null, "自制关卡试玩");
      } else {
        const title = Narrative.levelTitle(currentId);
        const sector = Narrative.sectorIdFromLevel(currentId);
        const wname = sector === "hidden"
          ? Narrative.localizeWorld("hidden").name
          : Narrative.worldCopy(world).name;
        // Compact plaque: world short + poetic title (strip JA trailing ・)
        levelEl.textContent = formatDomainPiece(wname, title || "—");
        levelEl.title = playerLevelLabel(currentId);
      }
    }
    const stepEl = $("#stepCount");
    if (stepEl) stepEl.textContent = String(stepCount);
    const starsEl = $("#hudStars");
    if (starsEl) {
      const entry = currentId ? loadProgress()[currentId] : null;
      const n = customLevelPlaying
        ? StarRating.computeStars(stepCount, currentMinSteps())
        : StarRating.starsOf(entry, currentMinSteps());
      starsEl.textContent = StarRating.starsGlyph(n || 0);
      starsEl.title = n
        ? I18n.t("ui.hud.bestStarsTitle", { n }, "最佳 " + n + " 星")
        : I18n.t("ui.clearMode.uncleared", null, "尚未通关");
    }
    const undoEl = $("#undoDepth");
    if (undoEl) undoEl.textContent = state ? String(state.undo_depth) : "0";
    if (DEBUG_MODE) {
      const hashEl = $("#hash");
      if (hashEl) hashEl.textContent = state ? state.hash : "—";
      const rawEl = $("#levelRawId");
      if (rawEl) rawEl.textContent = currentId || "—";
      const eng = $("#engineMode");
      if (eng) eng.textContent = "WASM";
    }
  }

  function hideNarrativeBubble() {
    const el = $("#narrativeBubble");
    if (!el) return;
    clearBubbleTimer();
    bubblePaused = false;
    bubbleRemainMs = 0;
    // hidden waits until the opacity+scale exit ends (or still() finishes it now).
    bubbleMotion.close(el, {
      mode: "hidden",
      onHidden: () => { fitCamera(); },
    });
    fitCamera();
  }

  function clearBubbleTimer() {
    if (bubbleTimer) clearTimeout(bubbleTimer);
    bubbleTimer = 0;
  }

  const BUBBLE_MS = 3200;

  function narrativeCovered() {
    if (document.body.classList.contains("hint-open")) return true;
    if (document.body.classList.contains("chart-open")) return true;
    const snap = navSnapshot();
    const ignore = { inPlay: true, splashVisible: true, replayDock: true, winOverlay: true };
    return Object.entries(snap).some(([key, open]) => open && !ignore[key]);
  }

  function scheduleBubbleAdvance(ms) {
    clearBubbleTimer();
    bubbleRemainMs = Math.max(0, ms);
    if (narrativeCovered()) {
      bubblePaused = true;
      return;
    }
    bubblePaused = false;
    bubbleShownAt = performance.now();
    bubbleTimer = setTimeout(advanceNarrativeBubble, bubbleRemainMs);
  }

  function pauseNarrativeBubble() {
    const el = $("#narrativeBubble");
    if (!el || el.hidden || bubblePaused) return;
    if (bubbleTimer) {
      const elapsed = performance.now() - bubbleShownAt;
      bubbleRemainMs = Math.max(0, bubbleRemainMs - elapsed);
      clearBubbleTimer();
    }
    bubblePaused = true;
  }

  function resumeNarrativeBubble() {
    if (!bubblePaused) return;
    if (narrativeCovered()) return;
    bubblePaused = false;
    const el = $("#narrativeBubble");
    if (!el || el.hidden) return;
    scheduleBubbleAdvance(bubbleRemainMs);
  }

  function syncNarrativeBubbleCover() {
    if (narrativeCovered()) pauseNarrativeBubble();
    else resumeNarrativeBubble();
  }

  function advanceNarrativeBubble() {
    bubbleTimer = 0;
    if (narrativeCovered()) {
      bubblePaused = true;
      bubbleRemainMs = BUBBLE_MS;
      return;
    }
    const chain = queuedPoem && queuedPoem.levelId === currentId && lastNarrativeKind === "whisper" && stepCount === 0;
    const poem = chain ? queuedPoem : null;
    queuedPoem = null;
    hideNarrativeBubble();
    if (poem && currentId === poem.levelId && stepCount === 0) {
      showNarrativeBubble({
        speaker: poem.speaker,
        text: poem.text,
        portraitKey: null,
        kind: "sector",
      });
    }
  }

  function watchNarrativeCover() {
    if (typeof MutationObserver === "undefined") return;
    const sync = () => syncNarrativeBubbleCover();
    new MutationObserver(sync).observe(document.body, {
      attributes: true,
      attributeFilter: ["class"],
    });
    document.querySelectorAll(".modal, #hintDrawer, #editorOverlay, #dailyOverlay, #builtinDrawer, #shareCardPreview, #starChart").forEach((el) => {
      new MutationObserver(sync).observe(el, {
        attributes: true,
        attributeFilter: ["class", "hidden", "data-overlay-phase"],
      });
    });
  }

  function showNarrativeBubble({ speaker, text, portraitKey, kind }) {
    const el = $("#narrativeBubble");
    if (!el) return;
    if (kind) lastNarrativeKind = kind;
    // Restrained layer: never stack bubble + micro-hint plaques.
    const hint = $("#microHint") || $("#hintBar");
    if (hint) {
      hint.hidden = true;
      hint.classList.remove("fade");
      hintActive = false;
    }
    const img = el.querySelector(".narrative-portrait");
    const who = el.querySelector(".narrative-speaker");
    const body = el.querySelector(".narrative-text");
    const char = Narrative.characterForSpeaker(speaker) || Narrative.CHARACTERS.cheng;
    if (who) who.textContent = speaker || char.display_name;
    if (body) body.textContent = text || "";
    if (img) {
      const rel = portraitKey || char.portrait;
      const spr = m7Image(rel);
      if (spr) {
        img.src = "./assets/" + (rel.replace(/^assets\//, ""));
        img.classList.remove("is-missing");
      } else {
        img.removeAttribute("src");
        img.classList.add("is-missing");
        img.dataset.initial = (speaker || char.display_name || "?").slice(0, 1);
      }
    }
    bubbleMotion.open(el, { mode: "hidden" });
    scheduleBubbleAdvance(BUBBLE_MS);
    fitCamera();
  }

  function showLevelWhisper(levelId) {
    const id = levelId || currentId;
    if (!id) return false;
    // Hint seal and reset replay the whisper. Keep this level's queued poem
    // so opening the seal, or holding reset, during the whisper does not drop it.
    if (queuedPoem && queuedPoem.levelId !== id) queuedPoem = null;
    const copy = Narrative.levelCopy(id);
    if (copy && copy.whisper) {
      showNarrativeBubble({ speaker: copy.speaker, text: deviceWhisper(id, copy.whisper), kind: "whisper" });
      return true;
    }
    return false;
  }

  function syncSwipeCoach() {
    const el = $("#swipeCoach");
    if (!el) return;
    const bubbleVisible = !!($("#narrativeBubble") && !$("#narrativeBubble").hidden);
    const show = enterChromeReady && currentId === "north_01" && stepCount === 0 && !swipeCoachDismissed && !customLevelPlaying && !bubbleVisible;
    el.hidden = !show;
    if (!show) return;
    const text = $("#swipeCoachText");
    if (text) text.textContent = I18n.t(north01GuideKey());
    const dismiss = $("#btnSwipeCoachDismiss");
    if (dismiss) dismiss.textContent = I18n.t("ui.coach.dismiss");
    fitCamera();
  }

  function enterNarrativeReady() {
    if (sceneDissolvePending && !PortalSDK.isAdInFlight()) beginSceneDissolve();
    if (PortalSDK.isAdInFlight()) return false;
    return performance.now() >= sceneDissolveUntil;
  }

  function maybeNarrativeOnEnter(levelId) {
    const gen = ++enterNarrativeGen;
    const tick = () => {
      if (gen !== enterNarrativeGen || currentId !== levelId) return;
      if (!enterNarrativeReady()) {
        const wait = PortalSDK.isAdInFlight()
          ? 40
          : Math.max(16, sceneDissolveUntil - performance.now());
        setTimeout(tick, Number.isFinite(wait) ? wait : 40);
        return;
      }
      presentEnterNarrative(levelId);
    };
    tick();
  }

  function presentEnterNarrative(levelId) {
    enterChromeReady = true;
    const sector = Narrative.sectorIdFromLevel(levelId);
    const firstSector = !narrativeSeen.sectors.has(sector);
    if (firstSector) narrativeSeen.sectors.add(sector);
    if (Narrative.MECHANISM_INTRO_LEVELS.has(levelId)) narrativeSeen.levels.add(levelId);
    pendingWhisperId = null;
    const plan = Narrative.resolveEnterBubble(levelId, {
      sectorSeen: !firstSector,
      worldRaw: sector === "hidden" ? "hidden" : world,
    });
    queuedPoem = plan && plan.poemAfter
      ? { levelId, speaker: plan.poemAfter.speaker, text: plan.poemAfter.text }
      : null;
    if (!plan) {
      const fallback = firstHint(levelId);
      if (fallback) {
        showNarrativeBubble({ speaker: "", text: fallback, kind: "whisper" });
      }
      syncSwipeCoach();
      return;
    }
    const enterText =
      levelId === "north_01" && plan.kind === "whisper" && !isPrimaryTouch() && I18n.has("ui.coach.desktop")
        ? I18n.t("ui.coach.desktop")
        : deviceWhisper(levelId, plan.text);
    showNarrativeBubble({
      speaker: plan.speaker,
      text: enterText,
      portraitKey: plan.kind === "sector" ? null : undefined,
      kind: plan.kind,
    });
    syncSwipeCoach();
  }

  function maybeNarrativeOnClear(levelId) {
    if (!Narrative.SECTOR_CLEAR_LEVELS.has(levelId)) return;
    const sector = Narrative.sectorIdFromLevel(levelId);
    const worldCopy = sector === "hidden"
      ? (Narrative.localizeWorld ? Narrative.localizeWorld("hidden") : Narrative.worldCopy("hidden"))
      : Narrative.worldCopy(world);
    const text = levelId === "hidden_14" && typeof Narrative.epilogueLine === "function"
      ? Narrative.epilogueLine()
      : worldCopy.clear;
    showNarrativeBubble({ kind: "clear", speaker: "", text });
    const who = $("#narrativeBubble .narrative-speaker");
    if (who) who.textContent = worldCopy.name;
  }

  function dirFromToken(token) {
    if (token === "N") return "n";
    if (token === "S") return "s";
    if (token === "E") return "e";
    if (token === "W") return "w";
    return null;
  }

  function recordHeroMove(token, before) {
    const face = dirFromToken(token);
    const now = performance.now();
    for (const hero of state.entities) {
      if (hero.kind !== Kind.Hero) continue;
      if (!baselineHeroIds.has(hero.id) && !before.entities.some(e => e.id === hero.id)) {
        cloneOwner.set(hero.id, before.active);
        facing.set(hero.id, facing.get(before.active) || "s");
      }
      if (!face || (hero.id !== before.active && cloneOwner.get(hero.id) !== before.active && cloneOwner.get(before.active) !== hero.id)) continue;
      facing.set(hero.id, face);
      const action = detectHeroAction(hero, before, state, token);
      if (action) heroAction.set(hero.id, { action, until: now + 300 });
      else heroAction.delete(hero.id);
      if (action === "push") pushRecoil.set(hero.id, { t0: now, dir: face });
    }
    if (still() && face && heroAction.size) {
      clearTimeout(poseTimer);
      poseTimer = setTimeout(draw, 305);
    }
  }

  /* —— Star chart —— */
  // I18: defer single-click enter on cleared nodes so a real dblclick / double-tap
  // can open the share card before loadLevel re-renders and removes the node.
  // 250ms: below typical "sticky click" feel, above common double-tap gaps (~50–200ms).
  const STAR_DBLCLICK_MS = 250;
  let pendingStarClick = null; // { timer, levelId, at }
  function cancelPendingStarClick() {
    if (!pendingStarClick) return;
    clearTimeout(pendingStarClick.timer);
    pendingStarClick = null;
  }
  // I19-1: a long-press (>=520ms) opens replay; the click fired on release of that
  // same press must not re-arm the deferred enter. Cleared on the next pointerdown.
  let suppressStarClickAfterHold = false;
  // The release click may land outside the node (chart already closed); clear the
  // flag on any click that is not on a star node so a later click is not swallowed.
  document.addEventListener("click", (e) => {
    if (suppressStarClickAfterHold && !(e.target instanceof Element && e.target.closest(".star-btn"))) {
      suppressStarClickAfterHold = false;
    }
  }, true);
  function openStarChart() {
    const m = $("#starChart");
    presentOverlay(m, "class");
    document.body.classList.add("chart-open");
    const banner = $("#banner");
    if (banner && banner.classList.contains("show")) banner.classList.add("chart-safe");
    syncAdaptiveBgm();
    historyBridge.pushLayer("starChart");
    activateDialogFocus(m);
    syncPortalGameplay();
    wakeBoard("ui");
    // Wait a frame so stage has real clientWidth/Height for fit-to-view.
    requestAnimationFrame(() => {
      renderStarChart();
      requestAnimationFrame(() => renderStarChart());
    });
    syncNarrativeBubbleCover();
  }
  function closeStarChart() {
    // I19-1: leaving the star chart (close button, Escape, back, gamepad menu,
    // replay opening, level load) drops a deferred cleared-node enter.
    cancelPendingStarClick();
    const m = $("#starChart");
    if (m) dismissOverlay(m, "class");
    document.body.classList.remove("chart-open");
    const banner = $("#banner");
    if (banner) banner.classList.remove("chart-safe");
    syncAdaptiveBgm({ forceWorld: splashDismissed });
    syncNarrativeBubbleCover();
    syncPortalGameplay();
    wakeBoard("ui");
  }

  function zoneLayout(zoneId, ids) {
    // Organic constellation arcs (percentage of star-stage). Sequential edges never cross.
    // Seed anchors keep classic silhouettes; extras continue on a smooth spiral so 100-level
    // packs (esp. east/south/west/seam/hidden) never collapse onto (50,50).
    // Points are pre-spaced enough that fitStarLayout's 48px Chebyshev separation converges.
    const layouts = {
      north: [
        [14, 62], [20, 38], [32, 18], [48, 12], [64, 16], [78, 28],
        [86, 48], [74, 70], [52, 82],
      ],
      east: [
        [12, 58], [22, 28], [38, 12], [56, 14], [72, 28], [86, 48],
        [78, 70], [58, 84], [36, 78], [18, 62], [16, 40], [28, 16],
        [48, 8], [68, 12], [84, 30], [90, 52], [80, 74], [54, 86],
      ],
      south: [
        [14, 66], [24, 34], [42, 14], [62, 16], [80, 36], [84, 62],
        [68, 82], [44, 86], [24, 74], [14, 50], [26, 22], [48, 10],
        [70, 18], [86, 44],
      ],
      west: [
        [14, 60], [26, 26], [46, 12], [68, 18], [84, 40], [86, 66],
        [68, 84], [42, 86], [22, 72], [12, 48], [22, 22], [44, 8],
        [66, 12], [86, 32],
      ],
      seam: [
        [10, 50], [14, 28], [28, 12], [48, 8], [68, 12], [84, 26],
        [90, 48], [84, 70], [66, 84], [44, 88], [24, 80], [12, 64],
        [18, 40], [30, 20], [50, 14], [70, 20], [86, 36], [88, 58],
        [76, 78], [56, 88], [34, 84], [18, 70], [10, 52], [20, 32], [38, 16],
      ],
      // 秘星：双弧隐藏星象（20 点），柔和螺旋，不与五域撞形
      hidden: [
        [16, 72], [12, 50], [18, 28], [34, 14], [52, 10], [70, 16], [84, 30],
        [90, 50], [84, 70], [68, 82], [48, 86], [30, 80], [18, 64], [28, 44],
        [46, 34], [64, 40], [70, 58], [56, 72], [38, 66], [42, 48],
      ],
    };
    const seed = layouts[zoneId] || [];
    const pts = ids.map((_, i) => {
      if (seed[i]) return seed[i];
      const t = ids.length <= 1 ? 0 : i / (ids.length - 1);
      const ang = -Math.PI * 0.85 + t * Math.PI * 1.7;
      const rad = 30 + (i % 5) * 2.2;
      return [50 + Math.cos(ang) * rad, 50 + Math.sin(ang) * (rad * 0.88)];
    });
    return ids.map((id, i) => ({
      id,
      xPct: pts[i][0],
      yPct: pts[i][1],
    }));
  }

  function fitStarLayout(nodes, stageW, stageH) {
    // Enforce ≥48px Chebyshev separation (strictest AABB/circle 48 touch-target rule) and
    // keep node discs + short labels inside the stage (star-nodes overflow:hidden).
    if (!nodes.length) return [];
    const TOUCH = 48;
    const half = TOUCH / 2;
    const labelH = 16;
    const labelGap = 2;
    const labelHalfW = 28;
    const landscapeShort = stageH < 360;
    const padX = Math.max(
      half + (landscapeShort ? 2 : 8),
      labelHalfW,
      Math.round(stageW * (landscapeShort ? 0.02 : 0.045))
    );
    const padTop = Math.max(half + (landscapeShort ? 1 : 6), Math.round(stageH * 0.03));
    const padBottom = Math.max(
      half + labelH + labelGap + (landscapeShort ? 1 : 4),
      Math.round(stageH * (landscapeShort ? 0.04 : 0.06))
    );
    const minXBound = padX;
    const maxXBound = Math.max(padX, stageW - padX);
    const minYBound = padTop;
    const maxYBound = Math.max(padTop, stageH - padBottom);
    const width = Math.max(TOUCH, maxXBound - minXBound);
    const height = Math.max(TOUCH, maxYBound - minYBound);

    // Choose a grid that guarantees Chebyshev ≥ TOUCH (prefer more columns on short stages).
    const maxCols = Math.max(1, Math.floor(width / TOUCH) + 1);
    const maxRows = Math.max(1, Math.floor(height / TOUCH) + 1);
    let cols = Math.min(maxCols, Math.max(1, nodes.length));
    let rows = Math.max(1, Math.ceil(nodes.length / cols));
    while (rows > maxRows && cols < maxCols) {
      cols += 1;
      rows = Math.ceil(nodes.length / cols);
    }
    // If still too tall, pack as wide as possible (best-effort on tiny stages).
    if (rows > maxRows) {
      cols = maxCols;
      rows = Math.ceil(nodes.length / cols);
    }

    const stepX = cols <= 1 ? 0 : width / Math.max(1, cols - 1);
    const stepY = rows <= 1 ? 0 : height / Math.max(1, rows - 1);

    // Seed organic order onto the non-overlapping grid (row-major).
    const pts = nodes.map((n, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      return {
        ...n,
        xPx: minXBound + c * stepX,
        yPx: minYBound + r * stepY,
      };
    });

    // Softly bias toward original constellation percentages without breaking min separation.
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    nodes.forEach((n) => {
      minX = Math.min(minX, n.xPct);
      maxX = Math.max(maxX, n.xPct);
      minY = Math.min(minY, n.yPct);
      maxY = Math.max(maxY, n.yPct);
    });
    const spanX = Math.max(8, maxX - minX);
    const spanY = Math.max(8, maxY - minY);
    const targets = nodes.map((n) => ({
      x: minXBound + ((n.xPct - minX) / spanX) * width,
      y: minYBound + ((n.yPct - minY) / spanY) * height,
    }));
    for (let iter = 0; iter < 40; iter++) {
      let moved = false;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const tx = targets[i].x;
        const ty = targets[i].y;
        const nx = p.xPx + (tx - p.xPx) * 0.18;
        const ny = p.yPx + (ty - p.yPx) * 0.18;
        p.xPx = Math.min(maxXBound, Math.max(minXBound, nx));
        p.yPx = Math.min(maxYBound, Math.max(minYBound, ny));
      }
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const a = pts[i];
          const b = pts[j];
          const dx = b.xPx - a.xPx;
          const dy = b.yPx - a.yPx;
          const adx = Math.abs(dx);
          const ady = Math.abs(dy);
          if (adx < TOUCH && ady < TOUCH) {
            if (adx >= ady) {
              const push = (TOUCH - adx) / 2 + 0.05;
              const s = dx === 0 ? (i % 2 ? 1 : -1) : (dx > 0 ? 1 : -1);
              a.xPx -= s * push;
              b.xPx += s * push;
            } else {
              const push = (TOUCH - ady) / 2 + 0.05;
              const s = dy === 0 ? (i % 2 ? 1 : -1) : (dy > 0 ? 1 : -1);
              a.yPx -= s * push;
              b.yPx += s * push;
            }
            moved = true;
          }
        }
      }
      pts.forEach((p) => {
        p.xPx = Math.min(maxXBound, Math.max(minXBound, p.xPx));
        p.yPx = Math.min(maxYBound, Math.max(minYBound, p.yPx));
      });
      if (!moved && iter > 8) break;
    }

    // Final safety: if any pair still overlaps, snap back to pure grid.
    let overlap = false;
    for (let i = 0; i < pts.length && !overlap; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        if (Math.abs(pts[j].xPx - pts[i].xPx) < TOUCH && Math.abs(pts[j].yPx - pts[i].yPx) < TOUCH) {
          overlap = true;
          break;
        }
      }
    }
    if (overlap) {
      pts.forEach((p, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        p.xPx = minXBound + c * stepX;
        p.yPx = minYBound + r * stepY;
      });
    }
    return pts;
  }

  function renderStarChart() {
    const prog = loadProgress();
    const clearedBase = baseClearedCount();
    const clearedHidden = hiddenClearedCount();
    const rec = nextRecommendedId();
    const progressEl = $("#chartProgress");
    if (progressEl) progressEl.textContent = String(clearedBase + clearedHidden);
    const progressDen = $("#chartProgressDenom");
    if (progressDen) progressDen.textContent = String(LEVEL_IDS.length);
    const hiddenMeta = $("#chartHiddenMeta");
    if (hiddenMeta) {
      if (!HIDDEN_LEVEL_IDS.length) {
        hiddenMeta.hidden = true;
      } else {
        const unlocked = hiddenWorldUnlocked();
        const preview = hiddenPreviewUnlocked;
        if (unlocked) {
          hiddenMeta.textContent = I18n.t("ui.chart.hiddenOpen", null, "秘星已启")
            + " · " + clearedHidden + " / " + HIDDEN_LEVEL_IDS.length;
        } else if (preview) {
          hiddenMeta.textContent = I18n.t("ui.banner.hiddenPreviewOn", null, "秘星预览中");
        } else {
          hiddenMeta.textContent = I18n.t("ui.chart.hiddenLocked");
        }
        hiddenMeta.hidden = false;
      }
    }
    const btnPreview = $("#btnHiddenPreview");
    if (btnPreview) {
      const unlocked = hiddenWorldUnlocked();
      btnPreview.hidden = !HIDDEN_LEVEL_IDS.length || unlocked;
      btnPreview.setAttribute("aria-pressed", hiddenPreviewUnlocked ? "true" : "false");
      btnPreview.textContent = hiddenPreviewUnlocked
        ? I18n.t("ui.banner.hiddenPreviewOff", null, "收起预览")
        : I18n.t("ui.chart.previewHidden");
      btnPreview.onclick = () => {
        cancelPendingStarClick(); // I19-1
        hiddenPreviewUnlocked = !hiddenPreviewUnlocked;
        writeHiddenPreviewFlag(hiddenPreviewUnlocked);
        if (hiddenPreviewUnlocked) chartZone = "hidden";
        else if (chartZone === "hidden") chartZone = "seam";
        renderStarChart();
      };
    }

    const tabs = $("#zoneTabs");
    if (tabs) {
      tabs.innerHTML = "";
      CAMPAIGN_GROUPS.forEach((g) => {
        const b = document.createElement("button");
        b.type = "button";
        const isHidden = !!g.hiddenTier;
        const access = !isHidden || hiddenAccessOpen();
        b.className = "touch-target" +
          (chartZone === g.id ? " active" : "") +
          (isHidden ? " zone-tab-hidden" : "") +
          (isHidden && !access ? " zone-tab-locked" : "");
        const label = campaignLabel(g.id);
        const tabKey = "ui.chart.tab" + g.id.charAt(0).toUpperCase() + g.id.slice(1);
        const shortName = I18n.t(tabKey, null, shortDomainName(label));
        b.replaceChildren();
        const nameEl = document.createElement("span");
        nameEl.className = "zone-tab-name";
        nameEl.textContent = shortName;
        const countEl = document.createElement("span");
        countEl.className = "zone-tab-count";
        countEl.textContent = String(g.ids.length);
        b.append(nameEl, countEl);
        b.title = label + (isHidden && !access ? " (" + I18n.t("ui.chart.hiddenLocked") + ")" : "");
        b.setAttribute("aria-label", label + " " + g.ids.length);
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", chartZone === g.id ? "true" : "false");
        b.onclick = () => {
          cancelPendingStarClick(); // I19-1: zone switch (incl. gamepad shoulders)
          if (isHidden && !hiddenAccessOpen()) {
            hiddenPreviewUnlocked = true;
            writeHiddenPreviewFlag(true);
          }
          chartZone = g.id;
          renderStarChart();
        };
        tabs.appendChild(b);
      });
    }

    const svg = $("#constellationSvg");
    const layer = $("#starNodes");
    const stage = $("#starStage");
    if (!svg || !layer || !stage) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    layer.innerHTML = "";

    const group = CAMPAIGN_GROUPS.find((g) => g.id === chartZone) || CAMPAIGN_GROUPS[0];
    const domain = ["seam", "hidden"].includes(group.id) ? "hub" : group.id;
    const bg = m7Image("ui/bg_starchart_upgrade.webp");
    const emblem = m7Image("ui/emblem_domain_" + domain + ".webp");
    if (bg && $("#chartBgImg").src !== bg.src) $("#chartBgImg").src = bg.src;
    stage.dataset.domain = domain;
    stage.style.setProperty("--domain-emblem", emblem ? 'url("' + emblem.src + '")' : "none");
    const rawNodes = zoneLayout(group.id, group.ids);
    const sw = Math.max(1, stage.clientWidth);
    const sh = Math.max(1, stage.clientHeight);
    svg.setAttribute("viewBox", "0 0 " + sw + " " + sh);
    svg.setAttribute("preserveAspectRatio", "none");
    const nodes = fitStarLayout(rawNodes, sw, sh);

    const addCurve = (a, b, lit, bendSign) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      const dx = b.xPx - a.xPx;
      const dy = b.yPx - a.yPx;
      const len = Math.hypot(dx, dy) || 1;
      const amp = Math.min(28, len * 0.22) * (bendSign || 1);
      const cx = (a.xPx + b.xPx) / 2 - (dy / len) * amp;
      const cy = (a.yPx + b.yPx) / 2 + (dx / len) * amp;
      path.setAttribute("d", "M " + a.xPx + " " + a.yPx + " Q " + cx + " " + cy + " " + b.xPx + " " + b.yPx);
      path.setAttribute("fill", "none");
      path.setAttribute("class", "star-edge" + (lit ? " lit" : ""));
      if (!lit) {
        path.setAttribute("stroke-dasharray", "4 6");
        path.setAttribute("stroke", "#B89F7A");
        path.setAttribute("stroke-opacity", "0.7");
        path.setAttribute("stroke-width", "1.5");
      } else {
        path.setAttribute("stroke", "#D4A143");
        path.setAttribute("stroke-opacity", "0.95");
        path.setAttribute("stroke-width", "2.25");
      }
      svg.appendChild(path);
      if (lit) {
        const spark = path.cloneNode(false);
        spark.setAttribute("class", "star-traveller");
        spark.setAttribute("pathLength", "100");
        spark.setAttribute("aria-hidden", "true");
        svg.appendChild(spark);
      }
    };
    // Only sequential constellation arcs — no crossing web diagonals.
    for (let i = 0; i < nodes.length - 1; i++) {
      const lit = !!(prog[nodes[i].id] && prog[nodes[i].id].cleared && prog[nodes[i + 1].id] && prog[nodes[i + 1].id].cleared);
      addCurve(nodes[i], nodes[i + 1], lit, (i % 2 === 0) ? 1 : -1);
    }

    const hiddenOpen = hiddenAccessOpen();
    const viewingHidden = chartZone === "hidden";
    if (stage) {
      stage.classList.toggle("hidden-constellation", viewingHidden);
    }

    nodes.forEach((n) => {
      const btn = document.createElement("button");
      btn.type = "button";
      const entry = prog[n.id];
      const isCleared = !!(entry && entry.cleared);
      const mode = HintEngine.clearModeOf(entry);
      const isCurrent = n.id === rec || n.id === currentId;
      const isHiddenNode = HIDDEN_LEVEL_IDS.indexOf(n.id) >= 0;
      const lockedHidden = isHiddenNode && !hiddenOpen && !isCleared;
      btn.className = "star-btn" +
        (isCleared ? " cleared" : "") +
        (mode === "solo" ? " cleared-solo" : "") +
        (mode === "hinted" ? " cleared-hinted" : "") +
        (isCurrent ? " recommended" : "") +
        (isHiddenNode ? " star-hidden" : "") +
        (lockedHidden ? " star-locked-hidden" : "") +
        (viewingHidden && hiddenPreviewUnlocked && !hiddenWorldUnlocked() ? " star-preview" : "");
      btn.style.left = n.xPx + "px";
      btn.style.top = n.yPx + "px";
      const fullName = playerLevelLabel(n.id);
      const modeLabel = lockedHidden
        ? I18n.t("ui.clearMode.locked")
        : mode === "solo" ? I18n.t("ui.clearMode.solo") : mode === "hinted" ? I18n.t("ui.clearMode.hinted") : I18n.t("ui.clearMode.uncleared");
      const demoOrder = IS_CURATED_DEMO ? LEVEL_IDS.indexOf(n.id) + 1 : 0;
      const demoSuffix = demoOrder > 0
        ? (" · " + I18n.t("ui.chart.demoOrderMark", { n: demoOrder, total: LEVEL_IDS.length }))
        : "";
      if (demoOrder > 0) {
        btn.dataset.demoOrder = String(demoOrder);
        btn.dataset.demoTotal = String(LEVEL_IDS.length);
      }
      btn.title = fullName + " · " + modeLabel + demoSuffix;
      btn.setAttribute("aria-label", fullName + "，" + modeLabel + demoSuffix);
      btn.dataset.levelId = n.id;
      btn.dataset.clearMode = mode || "";
      const short = starNodeLabel(n.id);
      let sprite = "./assets/m7-unified/ui/star_node_locked.png";
      if (isCleared) sprite = "./assets/m7-unified/ui/star_node_cleared.png";
      else if (isCurrent || (viewingHidden && hiddenOpen)) sprite = "./assets/m7-unified/ui/star_node_current.png";
      const mark = mode === "solo" ? "✦" : mode === "hinted" ? "✧" : "";
      const starN = StarRating.starsOf(entry, 0);
      const starMark = isCleared ? StarRating.starsGlyph(starN || 1) : "";
      const hasReplay = !!(entry && Array.isArray(entry.inputHistory) && entry.inputHistory.length);
      if (hasReplay) btn.classList.add("has-replay");
      if (isCleared) btn.classList.add("has-share");
      btn.innerHTML =
        '<img class="star-sprite" src="' + sprite + '" alt="" width="48" height="48" draggable="false" />' +
        (mark ? '<span class="star-clear-mark" aria-hidden="true">' + mark + "</span>" : "") +
        (starMark ? '<span class="star-rating-mark" aria-hidden="true">' + starMark + "</span>" : "") +
        '<span class="star-label">' + (isCleared ? (mode === "hinted" ? "☆" : "★") : "") + short + "</span>";
      btn.title = fullName + " · " + modeLabel + demoSuffix + (starN ? (" · " + I18n.t("ui.chart.starsSuffix", { n: starN })) : "") +
        (hasReplay ? (" · " + I18n.t("ui.chart.longPressReplay")) : "") + (isCleared ? (" · " + I18n.t("ui.chart.doubleTapShare")) : "");
      btn.addEventListener("click", (e) => {
        if (suppressStarClickAfterHold) {
          suppressStarClickAfterHold = false;
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (isHiddenNode && !hiddenAccessOpen()) {
          hiddenPreviewUnlocked = true;
          writeHiddenPreviewFlag(true);
        }
        dailyPlayingDate = null;
        if (isCleared) {
          const now = Date.now();
          if (
            pendingStarClick &&
            pendingStarClick.levelId === n.id &&
            now - pendingStarClick.at < STAR_DBLCLICK_MS
          ) {
            cancelPendingStarClick();
            e.preventDefault();
            e.stopPropagation();
            openShareCardPreview(buildSharePayloadFromClear(n.id, entry));
            return;
          }
          cancelPendingStarClick();
          pendingStarClick = {
            levelId: n.id,
            at: now,
            timer: setTimeout(() => {
              pendingStarClick = null;
              loadLevel(n.id);
            }, STAR_DBLCLICK_MS),
          };
          return;
        }
        cancelPendingStarClick();
        loadLevel(n.id);
      });
      if (isCleared) {
        btn.addEventListener("dblclick", (e) => {
          e.preventDefault();
          e.stopPropagation();
          cancelPendingStarClick();
          openShareCardPreview(buildSharePayloadFromClear(n.id, entry));
        });
      }
      if (hasReplay) {
        let holdTimer = 0;
        const startHold = (e) => {
          suppressStarClickAfterHold = false;
          holdTimer = setTimeout(() => {
            holdTimer = 0;
            suppressStarClickAfterHold = true;
            cancelPendingStarClick();
            openReplayForLevel(n.id);
          }, 520);
        };
        const cancelHold = () => { if (holdTimer) clearTimeout(holdTimer); holdTimer = 0; };
        btn.addEventListener("pointerdown", startHold);
        btn.addEventListener("pointerup", cancelHold);
        btn.addEventListener("pointerleave", cancelHold);
        btn.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          cancelPendingStarClick(); // I19-1
          if (e.shiftKey && isCleared) {
            openShareCardPreview(buildSharePayloadFromClear(n.id, entry));
          } else {
            openReplayForLevel(n.id);
          }
        });
      } else if (isCleared) {
        btn.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          cancelPendingStarClick(); // I19-1
          openShareCardPreview(buildSharePayloadFromClear(n.id, entry));
        });
      }
      layer.appendChild(btn);
    });

    const demo = $("#demoLevelList");
    if (demo) {
      demo.innerHTML = "";
      DEMO_LEVEL_IDS.forEach((id) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "touch-target";
        b.textContent = id;
        b.onclick = () => loadLevel(id);
        demo.appendChild(b);
      });
    }
  }

  /* —— Drawing —— */
  const EMITTER_BASE_DIR = "E";
  const DIR_RAD = { E: 0, S: Math.PI / 2, W: Math.PI, N: -Math.PI / 2 };
  const BEAM_SPRITES = [
    { bit: 1, color: "#e6c84a", spr: "beams/beam_yellow_sun.png" },
    { bit: 2, color: "#d4543c", spr: "beams/beam_red_triangle.png" },
    { bit: 4, color: "#3d9a6a", spr: "beams/beam_green_leaf.png" },
    { bit: 8, color: "#e0883a", spr: "beams/beam_orange_diamond.png" },
    { bit: 16, color: "#3aa8c8", spr: "beams/beam_blue_wave.png" },
    { bit: 32, color: "#9a6ac8", spr: "beams/beam_purple_star.png" },
  ];
  const GATE_SPRITES = [
    { bit: 1, spr: "beams/gate_yellow_sun.png" },
    { bit: 2, spr: "beams/gate_red_triangle.png" },
    { bit: 4, spr: "beams/gate_green_leaf.png" },
    { bit: 8, spr: "beams/gate_orange_diamond.png" },
    { bit: 16, spr: "beams/gate_blue_wave.png" },
    { bit: 32, spr: "beams/gate_purple_star.png" },
  ];

  /** Mirror L-opening rotation: art faces NE (N+E); map arm pair → radians. */
  function mirrorRotationRad(e) {
    const a = e.arm_a;
    const b = e.arm_b;
    const has = (d) => a === d || b === d;
    // Direction ints from WASM: N=0 S=1 E=2 W=3
    if (has(0) && has(2)) return 0; // NE
    if (has(2) && has(1)) return Math.PI / 2; // ES
    if (has(1) && has(3)) return Math.PI; // SW
    if (has(3) && has(0)) return -Math.PI / 2; // WN
    return 0;
  }

  function floorTileKey() {
    const w = world.toLowerCase();
    if (w.indexOf("hxm") >= 0 || w.indexOf("fusion") >= 0 || w.indexOf("hub") >= 0) {
      return "tiles/floor_hub.png";
    }
    if (w.indexOf("east") >= 0 || w.indexOf("mercury") >= 0) return "tiles/floor_east.png";
    if (w.indexOf("south") >= 0 || w.indexOf("tidal") >= 0) return "tiles/floor_south.png";
    if (w.indexOf("west") >= 0 || w.indexOf("prism") >= 0) return "tiles/floor_west.png";
    return "tiles/floor_north.png";
  }
  function wallTileKey() {
    const w = world.toLowerCase();
    if (w.indexOf("hxm") >= 0 || w.indexOf("fusion") >= 0 || w.indexOf("hub") >= 0) {
      return "tiles/wall_hub.png";
    }
    if (w.indexOf("east") >= 0 || w.indexOf("mercury") >= 0) return "tiles/wall_east.png";
    if (w.indexOf("south") >= 0 || w.indexOf("tidal") >= 0) return "tiles/wall_south.png";
    if (w.indexOf("west") >= 0 || w.indexOf("prism") >= 0) return "tiles/wall_west.png";
    return "tiles/wall_north.png";
  }
  function m6Prefer(legacyKey) {
    // PR-H: board art resolves via m7Image(m7-unified/tiles/*); legacy M0–M5 tiles/ are dist-stripped.
    return m7Image(legacyKey) || AssetLoader.getImage("m7-unified/" + legacyKey, legacyKey);
  }

  function drawImageCover(img, px, py, size, target = ctx) {
    if (!img) return false;
    target.drawImage(img, px, py, size, size);
    return true;
  }
  function drawImageRotated(img, px, py, size, radians) {
    if (!img) return false;
    const cx = px + size / 2, cy = py + size / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(radians);
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
    return true;
  }

  function tileColor(t, x, y) {
    const pulse = 0.5 + 0.5 * Math.sin(animT * 0.003 + x * 0.4 + y * 0.3);
    switch (t) {
      case Tile.Wall: return M7.celadonMid;
      case Tile.Water: return `rgba(92, 167, 204, ${0.62 + 0.18 * pulse})`;
      case Tile.Goal: return M7.floorMid;
      case Tile.Bridge:
      case Tile.SunkenBridge: return M7.woodMid;
      case Tile.GateClosed: return M7.celadonShade;
      case Tile.GateOpen: return M7.floorHi;
      case Tile.PhaseWall: return M7.ivoryMid;
      default: return M7.floorMid;
    }
  }

  function heroCharId(e) {
    const heroes = (state && state.entities) || [];
    return Narrative.resolvePushVariant(e, heroes).id;
  }

  function drawMirrorLinks(time) {
    const active = state.entities.find(entity => entity.id === state.active);
    if (!active) return;
    let paired = false;
    for (const entity of state.entities) {
      if (entity.kind !== Kind.Hero || baselineHeroIds.has(entity.id)) continue;
      const owner = state.entities.find(hero => hero.id === cloneOwner.get(entity.id)) || active;
      drawMirrorLink(ctx, visualPos(owner), visualPos(entity), cell, time);
      paired = true;
    }
    if (!paired && (still() || performance.now() < mirrorFlashUntil)) {
      for (const mirror of state.entities) {
        if (litMirrors.has(mirror.id)) drawMirrorLink(ctx, visualPos(active), visualPos(mirror), cell, time);
      }
    }
  }

  function drawGroundShadow(cx, cy, rx, ry) {
    ctx.save();
    ctx.fillStyle = "rgba(74, 56, 40, 0.25)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 1, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const HERO_DRAW = 1.14;
  function drawSoftFootShadow(cx, cy, rx, ry) {
    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, rx * 0.12, cx, cy, Math.max(rx, ry));
    g.addColorStop(0, "rgba(74, 56, 40, 0.42)");
    g.addColorStop(0.5, "rgba(74, 56, 40, 0.16)");
    g.addColorStop(1, "rgba(74, 56, 40, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function breathScale(id) {
    if (still()) return 1;
    const t = animT * 0.0022 + (id || 0) * 0.7;
    return 1 + 0.018 * Math.sin(t);
  }
  function breathBob(id) {
    if (still()) return 0;
    const t = animT * 0.0022 + (id || 0) * 0.7;
    return Math.sin(t) * 1.35;
  }
  function tileSeed(x, y, salt) {
    let n = ((x * 374761393) ^ (y * 668265263) ^ (salt * 127412617)) | 0;
    n = Math.imul(n ^ (n >>> 13), 127412617);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function domainSalt() {
    const z = Narrative.worldKeyFromRaw(world);
    if (z === "mirror_east") return 2;
    if (z === "tidal_south") return 3;
    if (z === "prism_west") return 4;
    if (z === "fusion") return 5;
    return 1;
  }
  function hexAlpha(hex, a) {
    const h = String(hex || "#D4A143").replace("#", "");
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const n = parseInt(full, 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return "rgba(" + r + "," + g + "," + b + "," + a + ")";
  }

  /** Procedural 2.5D storybook hero when m7-unified sprites are absent. */
  function drawProceduralHero(e, px, py) {
    const char = Narrative.resolvePushVariant(e, (state && state.entities) || []);
    const face = facing.get(e.id) || "s";
    const cx = px + cell / 2;
    const cy = py + cell / 2;
    const sc = breathScale(e.id);
    const recoil = pushRecoil.get(e.id);
    let ox = 0, oy = 0;
    if (recoil && performance.now() - recoil.t0 < 140) {
      const u = 1 - (performance.now() - recoil.t0) / 140;
      const kick = 2.2 * u;
      if (recoil.dir === "n") oy = kick;
      if (recoil.dir === "s") oy = -kick;
      if (recoil.dir === "e") ox = -kick;
      if (recoil.dir === "w") ox = kick;
    }
    const bob = breathBob(e.id);
    drawLanternGlow(cx + ox, cy + oy + bob, e.id);
    drawSoftFootShadow(cx + ox, py + cell * 0.86 + oy + bob, cell * 0.36, cell * 0.13);
    ctx.save();
    ctx.translate(cx + ox, cy + oy + bob + cell * 0.06);
    ctx.scale(sc * HERO_DRAW * (face === "w" ? -1 : 1), sc * HERO_DRAW);
    const cloak = char.colors.cloak || M7.celadonShade;
    // cloak body
    ctx.fillStyle = cloak;
    ctx.strokeStyle = M7.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (char.id === "cheng" || char.id === "man") {
      ctx.moveTo(0, -cell * 0.32);
      ctx.lineTo(cell * 0.22, -cell * 0.08);
      ctx.lineTo(cell * 0.18, cell * 0.28);
      ctx.lineTo(-cell * 0.18, cell * 0.28);
      ctx.lineTo(-cell * 0.22, -cell * 0.08);
      ctx.closePath();
    } else if (char.id === "suling") {
      ctx.moveTo(0, -cell * 0.28);
      ctx.quadraticCurveTo(cell * 0.2, -0.02 * cell, cell * 0.14, cell * 0.26);
      ctx.lineTo(-cell * 0.14, cell * 0.26);
      ctx.quadraticCurveTo(-cell * 0.2, -0.02 * cell, 0, -cell * 0.28);
      ctx.closePath();
    } else {
      ctx.moveTo(-cell * 0.08, -cell * 0.3);
      ctx.quadraticCurveTo(cell * 0.22, -cell * 0.05, cell * 0.16, cell * 0.26);
      ctx.lineTo(-cell * 0.16, cell * 0.26);
      ctx.quadraticCurveTo(-cell * 0.2, 0, -cell * 0.08, -cell * 0.3);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    // head
    ctx.fillStyle = char.colors.skin || "#F0D7B4";
    ctx.beginPath();
    ctx.arc(0, -cell * 0.22, cell * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // signature props
    if (char.id === "cheng" || char.id === "man") {
      ctx.fillStyle = M7.giltLo;
      ctx.fillRect(cell * 0.1, -cell * 0.05, cell * 0.04, cell * 0.18);
      ctx.beginPath();
      ctx.fillStyle = char.colors.lamp || M7.lamp;
      ctx.arc(cell * 0.12, -cell * 0.08, cell * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = M7.gilt;
      ctx.stroke();
    } else if (char.id === "suling") {
      ctx.strokeStyle = "#B8C4CE";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cell * 0.05, -cell * 0.12);
      ctx.lineTo(cell * 0.22, cell * 0.02);
      ctx.stroke();
      ctx.fillStyle = "#E8EEF2";
      ctx.beginPath();
      ctx.arc(-cell * 0.08, -cell * 0.28, cell * 0.05, Math.PI * 0.2, Math.PI * 1.4);
      ctx.strokeStyle = M7.ink;
      ctx.stroke();
    } else if (char.id === "ni") {
      ctx.strokeStyle = M7.gilt;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, -cell * 0.02, cell * 0.2, cell * 0.1, -0.4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCurrentOverlay(x, y) {
    const dir = state.currents[y * state.width + x];
    if (!Object.hasOwn(DIR_RAD, dir)) return;
    ctx.save();
    ctx.translate((x + .5) * cell, (y + .5) * cell);
    ctx.rotate(DIR_RAD[dir]);
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.beginPath();
    for (const offset of [-.08, .03]) {
      ctx.moveTo(cell * offset, -cell * .065);
      ctx.lineTo(cell * (offset + .08), 0);
      ctx.lineTo(cell * offset, cell * .065);
    }
    ctx.strokeStyle = "rgba(74,56,40,.44)";
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.strokeStyle = "rgba(245,222,158,.84)";
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.restore();
  }

  // I17: vertical seam spans only rows where at least one cell beside the seam is island surface
  // (not a dead wall hidden by computeDeadWallMask). A row counts when the left or right
  // neighbour is visible, so a seam on an island edge (e.g. hxm_01 lower rows) is kept.
  function verticalSeamSpans(hidden, vx) {
    const w = state.width, h = state.height;
    const spans = [];
    let start = -1;
    for (let y = 0; y <= h; y++) {
      let onIsland = false;
      if (y < h) {
        if (!hidden) onIsland = true;
        else {
          const l = vx - 1, r = vx;
          onIsland = (l >= 0 && l < w && !hidden[y * w + l]) || (r >= 0 && r < w && !hidden[y * w + r]);
        }
      }
      if (onIsland && start < 0) start = y;
      if (!onIsland && start >= 0) { spans.push([start, y]); start = -1; }
    }
    return spans;
  }

  function drawSeams(hidden) {
    if (!state || !state.seams) return;
    const bw = state.width * cell, bh = state.height * cell;
    const pulse = 0.55 + 0.45 * Math.sin(animT * 0.004);
    const vx = state.seams.vertical_x, hy = state.seams.horizontal_y;
    if (vx != null && Number.isFinite(vx)) {
      const x = vx * cell;
      const img = m7Image("tiles/seam_vertical.png");
      const spans = verticalSeamSpans(hidden, vx);
      for (const [r0, r1] of spans) {
        const y0 = r0 * cell, y1 = r1 * cell;
        if (img && img.naturalHeight) {
          const sy = img.naturalHeight * y0 / bh, sh = img.naturalHeight * (y1 - y0) / bh;
          ctx.globalAlpha = 0.92; ctx.drawImage(img, 0, sy, img.naturalWidth, sh, x - cell * 0.18, y0, cell * 0.36, y1 - y0); ctx.globalAlpha = 1;
        } else if (img) {
          ctx.globalAlpha = 0.92; ctx.drawImage(img, x - cell * 0.18, y0, cell * 0.36, y1 - y0); ctx.globalAlpha = 1;
        }
        ctx.save();
        ctx.strokeStyle = `rgba(212, 161, 67, ${0.55 + 0.3 * pulse})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
        ctx.strokeStyle = M7.ink;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x - 1.5, y0); ctx.lineTo(x - 1.5, y1); ctx.stroke();
        ctx.restore();
      }
    }
    if (hy != null && Number.isFinite(hy)) {
      const y = hy * cell;
      const img = m7Image("tiles/seam_horizontal.png");
      if (img) { ctx.globalAlpha = 0.92; ctx.drawImage(img, 0, y - cell * 0.18, bw, cell * 0.36); ctx.globalAlpha = 1; }
      ctx.save();
      ctx.strokeStyle = `rgba(212, 161, 67, ${0.55 + 0.3 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(bw, y); ctx.stroke();
      ctx.strokeStyle = M7.ink;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y - 1.5); ctx.lineTo(bw, y - 1.5); ctx.stroke();
      ctx.restore();
    }
  }

  function tileAt(x, y) {
    if (!state || x < 0 || y < 0 || x >= state.width || y >= state.height) return Tile.Wall;
    return state.tiles[y * state.width + x];
  }
  function isWallTile(x, y) {
    return tileAt(x, y) === Tile.Wall || tileAt(x, y) === Tile.PhaseWall;
  }

  function drawCeladonWall(ctx, px, py, x, y) {
    const topH = cell * 0.72;
    const faceH = cell - topH;
    const v = tileSeed(x || 0, y || 0, domainSalt());
    const gTop = ctx.createLinearGradient(px, py, px, py + topH);
    gTop.addColorStop(0, v > 0.55 ? M7.ivory : M7.ivoryMid);
    gTop.addColorStop(0.55, M7.celadon);
    gTop.addColorStop(1, M7.celadonMid);
    ctx.fillStyle = gTop;
    ctx.fillRect(px, py, cell, topH);
    const gFace = ctx.createLinearGradient(px, py + topH, px, py + cell);
    gFace.addColorStop(0, M7.celadonMid);
    gFace.addColorStop(1, M7.celadonShade);
    ctx.fillStyle = gFace;
    ctx.fillRect(px, py + topH, cell, faceH);
    ctx.strokeStyle = M7.ink;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
    ctx.beginPath();
    ctx.moveTo(px + 1, py + topH);
    ctx.lineTo(px + cell - 1, py + topH);
    ctx.strokeStyle = "rgba(74, 56, 40, 0.28)";
    ctx.stroke();
    drawTileToneOverlay(ctx, px, py, x || 0, y || 0, true);
  }

  function drawParchmentFloor(ctx, px, py, wood, x, y) {
    const v = tileSeed(x || 0, y || 0, domainSalt() + 9);
    const g = ctx.createLinearGradient(px, py, px + cell, py + cell);
    if (wood) {
      g.addColorStop(0, v > 0.5 ? M7.woodHi : M7.woodMid);
      g.addColorStop(1, M7.woodLo);
    } else {
      g.addColorStop(0, v > 0.6 ? M7.floorHi : M7.floorMid);
      g.addColorStop(0.55, M7.floorMid);
      g.addColorStop(1, v < 0.35 ? M7.floorLo : M7.floorMid);
    }
    ctx.fillStyle = g;
    ctx.fillRect(px, py, cell, cell);
    ctx.strokeStyle = "rgba(74, 56, 40, 0.10)";
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
    drawTileToneOverlay(ctx, px, py, x || 0, y || 0, false);
  }

  function drawTileToneOverlay(ctx, px, py, x, y, isWall) {
    const salt = domainSalt() + (isWall ? 0 : 21);
    const s = tileSeed(x, y, salt);
    const a = isWall ? 0.06 + s * 0.09 : 0.035 + s * 0.06;
    ctx.fillStyle = s > 0.5
      ? "rgba(243, 235, 218, " + a + ")"
      : "rgba(85, 142, 139, " + (a * 0.85) + ")";
    ctx.fillRect(px, py, cell, cell);
    // Soft diagonal wash breaks identical PNG seams.
    if (tileSeed(x, y, salt + 5) > 0.45) {
      const wash = ctx.createLinearGradient(px, py, px + cell, py + cell);
      wash.addColorStop(0, "rgba(255, 249, 236, " + (isWall ? 0.08 : 0.05) + ")");
      wash.addColorStop(1, "rgba(74, 56, 40, " + (isWall ? 0.06 : 0.03) + ")");
      ctx.fillStyle = wash;
      ctx.fillRect(px, py, cell, cell);
    }
    // Deterministic micro-grain
    const grains = 4 + Math.floor(tileSeed(x, y, salt + 3) * 5);
    for (let i = 0; i < grains; i++) {
      const gx = px + 4 + tileSeed(x, y, salt + 11 + i) * (cell - 8);
      const gy = py + 4 + tileSeed(x, y, salt + 29 + i) * (cell - 8);
      ctx.fillStyle = "rgba(74, 56, 40, " + (isWall ? 0.07 : 0.045) + ")";
      ctx.fillRect(gx, gy, 1.4, 1.4);
    }
  }

  function drawCourtyardAO(ctx, x, y, px, py) {
    if (isWallTile(x, y)) return;
    ctx.save();
    if (isWallTile(x, y - 1)) {
      const g = ctx.createLinearGradient(px, py, px, py + cell * 0.55);
      g.addColorStop(0, "rgba(45, 70, 72, 0.42)");
      g.addColorStop(0.4, "rgba(74, 56, 40, 0.18)");
      g.addColorStop(1, "rgba(74, 56, 40, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(px, py, cell, cell * 0.58);
    }
    if (isWallTile(x - 1, y)) {
      const g = ctx.createLinearGradient(px, py, px + cell * 0.48, py);
      g.addColorStop(0, "rgba(45, 70, 72, 0.34)");
      g.addColorStop(0.5, "rgba(74, 56, 40, 0.14)");
      g.addColorStop(1, "rgba(74, 56, 40, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(px, py, cell * 0.5, cell);
    }
    if (isWallTile(x, y - 1) && isWallTile(x - 1, y)) {
      ctx.fillStyle = "rgba(35, 55, 56, 0.22)";
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + cell * 0.42, py);
      ctx.lineTo(px, py + cell * 0.42);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWallEdgeHighlight(ctx, x, y, px, py) {
    const neighbors = [
      [0, -1, 0, 0, cell, 0],
      [0, 1, 0, cell, cell, cell],
      [-1, 0, 0, 0, 0, cell],
      [1, 0, cell, 0, cell, cell],
    ];
    ctx.save();
    neighbors.forEach(([dx, dy, x0, y0, x1, y1]) => {
      if (isWallTile(x + dx, y + dy)) return;
      ctx.strokeStyle = "rgba(74, 56, 40, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px + x0, py + y0);
      ctx.lineTo(px + x1, py + y1);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawCarvedGateSigil(ctx, px, py, bit, open) {
    const cx = px + cell / 2;
    const cy = py + cell / 2;
    const pal = BEAM_PALETTE[bit] || BEAM_PALETTE[2];
    ctx.save();
    const inset = cell * .115;
    const left = px + inset, top = py + inset, size = cell - 2 * inset;
    if (open) {
      ctx.fillStyle = hexAlpha(pal.hex, .055);
      ctx.fillRect(left, top, size, size);
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(left, top + size);
      ctx.lineTo(left, top);
      ctx.lineTo(left + size, top);
      ctx.lineTo(left + size, top + size);
      ctx.strokeStyle = M7.brassLo;
      ctx.lineWidth = cell * .074;
      ctx.stroke();
      ctx.strokeStyle = M7.giltHi;
      ctx.lineWidth = cell * .027;
      ctx.stroke();
    } else {
      const plate = ctx.createLinearGradient(left, top, left + size, top + size);
      plate.addColorStop(0, "#E2CEA8");
      plate.addColorStop(.46, "#B49B75");
      plate.addColorStop(1, "#80705B");
      ctx.fillStyle = plate;
      ctx.strokeStyle = M7.ink;
      ctx.lineWidth = 2;
      ctx.fillRect(left, top, size, size);
      ctx.strokeRect(left, top, size, size);
      ctx.fillStyle = hexAlpha(pal.hex, .22);
      ctx.fillRect(left + 3, top + 3, size - 6, size - 6);
      ctx.strokeStyle = M7.brassLo;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(left + 3, top + 3, size - 6, size - 6);
      ctx.fillStyle = M7.brassLo;
      ctx.fillRect(cx - 1, top + 2, 2, size - 4);
    }
    ctx.translate(cx, open ? top + cell * .04 : cy);
    const r = cell * (open ? .105 : .17);
    const enamel = ctx.createLinearGradient(-r, -r, r, r);
    enamel.addColorStop(0, "#F4EBDA");
    enamel.addColorStop(0.5, hexAlpha(pal.hex, open ? 0.35 : 0.55));
    enamel.addColorStop(1, "#E2D3B8");
    ctx.fillStyle = enamel;
    ctx.strokeStyle = M7.ink;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    if (bit === 2) { // triangle
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.95, r * 0.75);
      ctx.lineTo(-r * 0.95, r * 0.75);
      ctx.closePath();
    } else if (bit === 8) { // diamond
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
    } else if (bit === 1) { // sun
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    } else if (bit === 4) { // leaf
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 1.1, 0, 0, r);
      ctx.quadraticCurveTo(-r * 1.1, 0, 0, -r);
      ctx.closePath();
    } else if (bit === 16) { // wave
      ctx.moveTo(-r, -r * 0.2);
      ctx.quadraticCurveTo(-r * 0.3, -r * 0.9, 0, -r * 0.15);
      ctx.quadraticCurveTo(r * 0.3, r * 0.6, r, -r * 0.1);
      ctx.lineTo(r, r * 0.35);
      ctx.quadraticCurveTo(r * 0.3, r * 0.95, 0, r * 0.3);
      ctx.quadraticCurveTo(-r * 0.3, -r * 0.4, -r, r * 0.35);
      ctx.closePath();
    } else { // purple star
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i / 6) * Math.PI * 2;
        const rr = i % 2 === 0 ? r : r * 0.45;
        const nx = Math.cos(a) * rr, ny = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(nx, ny);
        else ctx.lineTo(nx, ny);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    // Brass inlay double-line
    ctx.strokeStyle = M7.brass;
    ctx.lineWidth = 1.15;
    ctx.stroke();
    if (bit === 1) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.strokeStyle = M7.ink;
        ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
        ctx.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15);
        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = M7.brass;
        ctx.moveTo(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75);
        ctx.lineTo(Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05);
        ctx.stroke();
      }
    } else if (bit === 2) {
      // Carved hatch inside triangle
      ctx.strokeStyle = "rgba(140, 98, 38, 0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-r * 0.25, r * 0.15);
      ctx.lineTo(r * 0.25, r * 0.15);
      ctx.moveTo(0, -r * 0.35);
      ctx.lineTo(0, r * 0.45);
      ctx.stroke();
    }
    // Tiny brass rivets
    ctx.fillStyle = M7.brass;
    ctx.strokeStyle = M7.brassLo;
    ctx.lineWidth = 0.8;
    if (!open) [[-cell * 0.22, -cell * 0.22], [cell * 0.22, -cell * 0.22], [-cell * 0.22, cell * 0.22], [cell * 0.22, cell * 0.22]].forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(rx, ry, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
  }


  function drawLanternGlow(cx, cy, charId) {
    const pulse = 0.75 + 0.25 * Math.sin(animT * 0.004 + (charId || 0));
    const g = ctx.createRadialGradient(cx, cy + cell * 0.18, 1, cx, cy + cell * 0.18, cell * 0.42);
    g.addColorStop(0, "rgba(255, 184, 77, " + (0.35 * pulse) + ")");
    g.addColorStop(0.4, "rgba(245, 222, 158, " + (0.16 * pulse) + ")");
    g.addColorStop(1, "rgba(245, 222, 158, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy + cell * 0.12, cell * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDustPuffs() {
    const now = performance.now();
    for (let i = dustPuffs.length - 1; i >= 0; i--) {
      const d = dustPuffs[i];
      const age = now - d.t0;
      if (age > DUST_MS) { dustPuffs.splice(i, 1); continue; }
      const u = age / DUST_MS;
      const px = d.x * cell;
      const py = d.y * cell - u * 10;
      ctx.save();
      ctx.globalAlpha = 0.45 * (1 - u);
      for (let k = 0; k < 5; k++) {
        const ang = k * 1.1 + u * 2;
        const rr = 3 + u * 10 + k;
        ctx.beginPath();
        ctx.fillStyle = k % 2 ? "rgba(234, 224, 204, 0.9)" : "rgba(184, 159, 122, 0.75)";
        ctx.arc(px + Math.cos(ang) * rr, py + Math.sin(ang) * rr * 0.45, 1.6 + (1 - u), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawGoalBloom(px, py) {
    const cx = px + cell / 2;
    const cy = py + cell / 2;
    // still() is one frame: life peaks while the bloom is armed, then settles at 0.35.
    // Breathing stays off for the whole gate; the highlight sits at 0.85.
    const frozen = still();
    const life = state && state.won
      ? (frozen
        ? (winBloomUntil > performance.now() ? 1 : 0.35)
        : Math.max(0.35, Math.min(1, (winBloomUntil - performance.now()) / WIN_BLOOM_MS + 0.35)))
      : 0;
    // QA-R3: still() (save, system reduce, low power, or save-data) is a stable 0.85.
    const pulse = frozen ? 0.85 : (0.7 + 0.3 * Math.sin(animT * 0.008));
    const rad = cell * (0.34 + 0.06 * pulse);
    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, rad * 0.2, cx, cy, rad * 1.6);
    g.addColorStop(0, "rgba(255, 249, 236, " + (0.55 * pulse * Math.max(life, 0.5)) + ")");
    g.addColorStop(0.45, "rgba(212, 161, 67, " + (0.35 * pulse) + ")");
    g.addColorStop(1, "rgba(212, 161, 67, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(245, 222, 158, " + (0.85 * pulse) + ")";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(140, 98, 38, 0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawStorybookWall(target, px, py, x, y, overImage) {
    target.save();
    if (overImage) {
      target.fillStyle = "rgba(255, 244, 220, 0.22)";
      target.fillRect(px, py, cell, cell);
      const faceH = cell * 0.22;
      target.fillStyle = "rgba(110, 76, 46, 0.32)";
      target.fillRect(px, py + cell - faceH, cell, faceH);
    }
    target.strokeStyle = "rgba(74, 56, 40, 0.28)";
    target.lineWidth = 1.25;
    target.strokeRect(px + 0.75, py + 0.75, cell - 1.5, cell - 1.5);
    target.restore();
  }

  function drawStorybookFloor(target, px, py) {
    target.save();
    const wash = target.createLinearGradient(px, py, px + cell * 0.25, py + cell);
    wash.addColorStop(0, "rgba(255, 248, 230, 0.26)");
    wash.addColorStop(1, "rgba(214, 176, 122, 0.1)");
    target.fillStyle = wash;
    target.fillRect(px + 1, py + 1, cell - 2, cell - 2);
    target.strokeStyle = "rgba(74, 56, 40, 0.16)";
    target.lineWidth = 1;
    target.strokeRect(px + 2.5, py + 2.5, cell - 5, cell - 5);
    target.strokeStyle = "rgba(245, 222, 158, 0.32)";
    target.beginPath();
    target.moveTo(px + 5, py + cell * 0.58);
    target.lineTo(px + cell - 5, py + cell * 0.58);
    target.stroke();
    target.restore();
  }

  function paintTerrain(ctx, geom) {
    drawIsland(ctx, geom, geom.height * .24, m7Image);
    geom.litGoals = [];
    geom.currents = [];
    const zone = Narrative.worldKeyFromRaw(world);
    const wallKey =
      zone === "mirror_east" ? "tiles/wall_east.png"
        : zone === "tidal_south" ? "tiles/wall_south.png"
          : zone === "prism_west" ? "tiles/wall_west.png"
            : zone === "fusion" ? "tiles/wall_hub.png"
              : "tiles/wall_north.png";
    const floorKey =
      zone === "mirror_east" ? "tiles/floor_east.png"
        : zone === "tidal_south" ? "tiles/floor_south.png"
          : zone === "prism_west" ? "tiles/floor_west.png"
            : zone === "fusion" ? "tiles/floor_hub.png"
              : "tiles/floor_north.png";
    // Phase 1: only consume m7-unified board tiles when listed in m7_available.json.
    // Never fall back to legacy dark M6/plates — procedural celadon/ivory keeps the Visual Bible until Phase 2 art lands.
    const useWoodFloor = zone === "clockwork_north";
    const wallImg = m7Image(wallKey);
    const floorImg = m7Image(floorKey);
    const goalImg = m7Image("tiles/goal_altar.png");
    const activeAltar = m7Image("tiles/goal_altar_active.webp");

    for (let y = 0; y < state.height; y++) {
      for (let x = 0; x < state.width; x++) {
        if (geom.hidden[y * state.width + x]) continue;
        const t = state.tiles[y * state.width + x];
        const px = x * cell, py = y * cell;
        let drawn = false;
        if (t === Tile.Wall || t === Tile.PhaseWall) {
          const ox = px - 0.5, oy = py - 0.5, os = cell + 1;
          const paintedWall = drawImageCover(wallImg, ox, oy, os, ctx);
          if (!paintedWall) drawCeladonWall(ctx, px, py, x, y);
          else drawTileToneOverlay(ctx, px, py, x, y, true);
          drawStorybookWall(ctx, px, py, x, y, paintedWall);
          drawWallEdgeHighlight(ctx, x, y, px, py);
        } else if (t === Tile.Water) {
          // A single clipped surface already spans the entire connected canal.
        } else if (t === Tile.Goal) {
          if (!drawImageCover(floorImg, px, py, cell, ctx)) drawParchmentFloor(ctx, px, py, useWoodFloor, x, y);
          else drawTileToneOverlay(ctx, px, py, x, y, false);
          drawStorybookFloor(ctx, px, py);
          drawCourtyardAO(ctx, x, y, px, py);
          const lit = state.won || state.entities.some(e => (e.kind === Kind.Hero || e.kind === Kind.Box) && e.x === x && e.y === y);
          if (!drawImageCover((lit && activeAltar) || goalImg, px, py, cell, ctx)) {
            ctx.strokeStyle = M7.gilt;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(px + cell / 2, py + cell / 2, cell * 0.28, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = M7.ink;
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 8, py + 8, cell - 16, cell - 16);
          }
          if (lit) geom.litGoals.push([px,py]);
          drawn = true;
        } else if (t === Tile.Floor || t === Tile.Bridge || t === Tile.SunkenBridge || t === Tile.GateOpen || t === Tile.GateClosed) {
          drawn = drawImageCover(floorImg, px, py, cell, ctx);
          if (!drawn) drawParchmentFloor(ctx, px, py, useWoodFloor || t === Tile.Bridge || t === Tile.SunkenBridge, x, y);
          else drawTileToneOverlay(ctx, px, py, x, y, false);
          drawStorybookFloor(ctx, px, py);
          drawCourtyardAO(ctx, x, y, px, py);
          if (t === Tile.GateClosed || t === Tile.GateOpen) {
            // Prefer refined carved sigils; soft-underlay matching color sprite when present.
            // Gates are red-mechanism by core rules; still keep 6-shape palette for colorblind safety.
            let gateBit = 2;
            const beamHere = state.beams[y * state.width + x] || 0;
            for (const m of GATE_SPRITES) {
              if (beamHere & m.bit) { gateBit = m.bit; break; }
            }
            // Carved ivory-brass sigil is the primary gate read (no stark clip-art PNG).
            drawCarvedGateSigil(ctx, px, py, gateBit, t === Tile.GateOpen);
          }
        } else {
          drawParchmentFloor(ctx, px, py, false, x, y);
          drawStorybookFloor(ctx, px, py);
          drawCourtyardAO(ctx, x, y, px, py);
        }
        if (state.currents?.[y * state.width + x]) geom.currents.push([x,y]);
      }
    }
    drawIslandAccents(ctx, geom, geom.height * 0.24, m7Image);
  }

  function draw() {
    if (!state) return;
    const { fullW, fullH } = boardMetrics();
    const width = Math.floor(fullW * cam.scale), height = Math.floor(fullH * cam.scale);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(cam.scale, 0, 0, cam.scale, 0, 0);

    let shakeX = 0;
    if (shake && !still()) {
      const elapsed = performance.now() - shake.t0;
      if (elapsed < shake.dur) {
        const u = 1 - elapsed / shake.dur;
        shakeX = Math.sin(elapsed * 0.08) * SHAKE_PX * u;
      } else shake = null;
    } else if (shake && still()) {
      shake = null;
    }
    ctx.translate(shakeX, 0);

    ctx.save();
    ctx.translate(ISLAND.left, ISLAND.top);
    let geom = boardCache.get(state);
    if (!geom || geom.cell !== cell) {
      geom = boardGeometry(state, cell);
      geom.rays = beamRoutes(state, levelMeta?.wrap_edges);
      geom.entities = paintOrder(state.entities);
      boardCache.set(state, geom);
    }
    const time = still() ? 0 : animT;
    if (terrainOwner !== geom || terrainScale !== cam.scale) {
      terrainLayer.width = width;
      terrainLayer.height = height;
      const target = terrainLayer.getContext("2d");
      target.setTransform(cam.scale, 0, 0, cam.scale, ISLAND.left * cam.scale, ISLAND.top * cam.scale);
      paintTerrain(target, geom);
      terrainOwner = geom;
      terrainScale = cam.scale;
    }
    ctx.drawImage(terrainLayer, -ISLAND.left, -ISLAND.top, width / cam.scale, height / cam.scale);
    geom.waterTile = m7Image("tiles/water_deep.png");
    drawCanal(ctx, geom, time);
    for (const [x,y] of geom.currents) drawCurrentOverlay(x,y);
    for (const [px,py] of geom.litGoals) drawGoalBloom(px,py);
    drawSeams(geom.hidden);
    drawRays(ctx, geom.rays, cell, time, BEAM_PALETTE, BEAM_SPRITES, m7Image);
    drawMirrorLinks(time);
    geom.entities.forEach((e) => {
      const vp = visualPos(e);
      const px = vp.x * cell, py = vp.y * cell;
      const cx = px + cell / 2, cy = py + cell / 2;
      const tween = motion.get(e.id);
      const progress = !still() && tween?.dur ? Math.min(1, (performance.now() - tween.t0) / tween.dur) : 1;
      const stride = Math.sin(progress * Math.PI);
      ctx.save();
      if (e.kind === Kind.Hero) {
        if (e.id === state.active) drawControlRing(ctx, cx, py + cell * .855, cell, time);
        const carried = state.entities.some(leaf => leaf.kind === Kind.LilyPad && leaf.x === e.x && leaf.y === e.y);
        const step = state.won ? 0 : stride;
        const impulse = !state.won && !still() && performance.now() - (pushRecoil.get(e.id)?.t0 ?? -Infinity) < 40;
        ctx.translate(cx, py + cell * .8 + (carried ? cell*.035 : 0) - step * cell * .085);
        ctx.rotate(impulse ? ((facing.get(e.id) === "w" ? -1 : 1) * .075) : 0);
        ctx.scale(1 - step*.035, 1 + step*.055);
        ctx.translate(-cx, -(py + cell * .8));
        const face = facing.get(e.id) || "s";
        const isClone = !baselineHeroIds.has(e.id);
        const char = Narrative.resolvePushVariant(e, state.entities);
        const pose = heroAction.get(e.id);
        const { key, flipX } = resolveHeroSprite({ sprite: char.sprite, face, won: state.won, isClone,
          action: pose && pose.until > performance.now() ? pose.action : null, hasAsset: m7Image });
        const spr = m7Image(key);
        if (isClone) ctx.globalAlpha *= still() ? .88 : .86 + .08 * Math.sin(time * .0025);
        if (spr) {
          const cheering = state.won && !isClone;
          const sc = cheering ? .92 : breathScale(e.id);
          const bob = cheering ? (still() ? 0 : -cell * .034 * Math.sin(time * .005) ** 2) : breathBob(e.id);
          const recoil = pushRecoil.get(e.id);
          let ox = 0, oy = 0;
          if (!state.won && !still() && recoil && performance.now() - recoil.t0 < 140) {
            const u = 1 - (performance.now() - recoil.t0) / 140;
            const kick = 2.2 * u;
            if (recoil.dir === "n") oy = kick;
            if (recoil.dir === "s") oy = -kick;
            if (recoil.dir === "e") ox = -kick;
            if (recoil.dir === "w") ox = kick;
          }
          drawLanternGlow(cx + ox, cy + oy + bob, e.id);
          drawSoftFootShadow(cx + ox, py + cell * 0.86 + oy + bob, cell * 0.36, cell * 0.13);
          ctx.save();
          ctx.translate(cx + ox, cy + oy + bob);
          ctx.scale(sc * (flipX ? -1 : 1), sc);
          const dw = cell * HERO_DRAW;
          const dh = cell * HERO_DRAW;
          ctx.drawImage(spr, -dw / 2, cell / 2 - dh, dw, dh);
          ctx.restore();
        } else {
          drawProceduralHero(e, px, py);
        }
      } else if (e.kind === Kind.Box) {
        ctx.translate(cx, py + cell*.82);
        ctx.scale(1 + .085*stride, 1 - CRATE_SQUASH_Y_DROP*stride);
        ctx.translate(-cx, -(py + cell*.82));
        const slotted = isSlottedBox(e, state);
        const spr = m7Image(slotted && "mechanisms/mech_crate_slotted.webp", "mechanisms/mech_crate.png");
        if (slotted) {
          ctx.shadowColor = "rgba(230,167,64,.62)";
          ctx.shadowBlur = cell * .115;
        }
        drawGroundShadow(cx, py + cell * 0.78, cell * 0.26, cell * 0.09);
        if (!drawImageCover(spr, px, py, cell)) {
          const g = ctx.createLinearGradient(px + 8, py + 8, px + cell - 8, py + cell - 8);
          g.addColorStop(0, M7.woodHi);
          g.addColorStop(0.55, M7.woodMid);
          g.addColorStop(1, M7.woodLo);
          ctx.fillStyle = g;
          ctx.strokeStyle = M7.ink;
          ctx.lineWidth = 1.5;
          ctx.fillRect(px + 9, py + 9, cell - 18, cell - 18);
          ctx.strokeRect(px + 9, py + 9, cell - 18, cell - 18);
          ctx.strokeStyle = M7.gilt;
          ctx.lineWidth = 1.75;
          ctx.strokeRect(px + 13, py + 13, cell - 26, cell - 26);
          ctx.beginPath();
          ctx.moveTo(cx - 5, cy); ctx.lineTo(cx + 5, cy);
          ctx.moveTo(cx, cy - 5); ctx.lineTo(cx, cy + 5);
          ctx.stroke();
        }
      } else if (e.kind === Kind.Mirror) {
        const spr = e.fixed === false
          ? m7Image("mechanisms/mech_mirror_pushable_hi.webp", "mechanisms/mech_mirror_pushable.png")
          : m7Image("mechanisms/mech_mirror_fixed_hi.webp", "mechanisms/mech_mirror_fixed.png");
        const rad = mirrorRotationRad(e);
        if (!drawImageRotated(spr, px, py, cell, rad)) {
          ctx.strokeStyle = M7.ink;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(cx - 10, cy - 12);
          ctx.lineTo(cx - 10, cy + 12);
          ctx.lineTo(cx + 12, cy + 12);
          ctx.stroke();
          ctx.strokeStyle = "rgba(127, 184, 216, 0.85)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx - 8, cy - 10);
          ctx.lineTo(cx - 8, cy + 10);
          ctx.lineTo(cx + 10, cy + 10);
          ctx.stroke();
        }
        const ripple = !still() && litMirrors.has(e.id) ? Math.max(0, (mirrorFlashUntil - performance.now()) / MIRROR_FLASH_MS) : 0;
        drawMirrorLight(ctx, cx, cy, cell, time, ripple, rad);
      } else if (e.kind === Kind.LilyPad) {
        const carried = state.entities.some(hero => hero.kind === Kind.Hero && hero.x === e.x && hero.y === e.y);
        const spr = m7Image(carried && "mechanisms/mech_lotus_carry.webp", "mechanisms/mech_lotus.png", "mechanisms/mech_lotus_carry.webp");
        drawGroundShadow(cx, cy+cell*.12, cell*.38, cell*.15);
        if (carried) {
          const phase = (time*.0009 + e.id*.17)%1;
          drawRipple(ctx,cx,cy+cell*.09,cell*(.33+.21*phase),.62*(1-phase));
          ctx.translate(0,cell*.035);
        }
        if (!drawImageCover(spr, px, py, cell)) {
          ctx.fillStyle = "#6FA9A5";
          ctx.strokeStyle = M7.ink;
          ctx.beginPath(); ctx.ellipse(cx, cy, 16, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      } else if (e.kind === Kind.SkippingStone) {
        const spr = m7Image("mechanisms/mech_pebble.png");
        if (!drawImageCover(spr, px, py, cell)) {
          ctx.fillStyle = "#A89880";
          ctx.strokeStyle = M7.ink;
          ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      } else if (e.kind === Kind.BeamEmitter) {
        const spr = m7Image("mechanisms/mech_prism_emitter_charged.webp", "mechanisms/mech_prism_emitter.png");
        const dir = e.beam_dir || EMITTER_BASE_DIR;
        const rad = Object.prototype.hasOwnProperty.call(DIR_RAD, dir) ? DIR_RAD[dir] : 0;
        if (!drawImageRotated(spr, px, py, cell, rad)) {
          ctx.fillStyle = M7.gilt;
          ctx.strokeStyle = M7.ink;
          ctx.fillRect(px + 14, py + 14, cell - 28, cell - 28);
          ctx.strokeRect(px + 14, py + 14, cell - 28, cell - 28);
        }
        ctx.translate(cx, cy);
        ctx.fillStyle = hexAlpha("#FFF1BD", .54 + .19 * Math.sin(time * .003));
        ctx.beginPath();
        ctx.moveTo(0, -cell * .10);
        ctx.quadraticCurveTo(0, 0, cell * .085, 0);
        ctx.quadraticCurveTo(0, 0, 0, cell * .10);
        ctx.quadraticCurveTo(0, 0, -cell * .085, 0);
        ctx.quadraticCurveTo(0, 0, 0, -cell * .10);
        ctx.fill();
      }
      ctx.restore();
    });

    drawCausalPreviews();

    if (rejectFlash && performance.now() - rejectFlash.t < REJECT_FLASH_MS) {
      const hero = state.entities.find((e) => e.id === state.active && e.kind === Kind.Hero);
      if (hero) {
        const map = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
        const d = map[rejectFlash.token];
        if (d) {
          const vp = visualPos(hero);
          const x = (vp.x + d[0]) * cell;
          const y = (vp.y + d[1]) * cell;
          ctx.strokeStyle = "#c45a3c";
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 4, y + 4, cell - 8, cell - 8);
          ctx.beginPath();
          ctx.moveTo(x + 10, y + 10); ctx.lineTo(x + cell - 10, y + cell - 10);
          ctx.moveTo(x + cell - 10, y + 10); ctx.lineTo(x + 10, y + cell - 10);
          ctx.stroke();
          ctx.lineWidth = 1;
        }
      }
    } else {
      rejectFlash = null;
    }

    drawDustPuffs();
    if (!still()) juice.draw(ctx, cell, performance.now());

    ctx.restore(); // end ISLAND.translate
  }

  function cellCenter(p) {
    return { x: p.x * cell + cell / 2, y: p.y * cell + cell / 2 };
  }

  function strokeInkDashRect(x, y, w, h, color, width) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 2;
    ctx.setLineDash([5, 4]);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  function strokeInkSoftRect(x, y, w, h, color, width) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 2;
    ctx.setLineDash([]);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const r = Math.min(8, w * 0.22, h * 0.22);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function strokeInkCurve(a, b, color, width) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 1.75;
    ctx.setLineDash([4, 5]);
    ctx.lineCap = "round";
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 - 6;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  // I1: mirror landing guides as soft solid threads (not editor dashes).
  function strokeInkSoftCurve(a, b, color, width) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 1.75;
    ctx.setLineDash([]);
    ctx.lineCap = "round";
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 - 6;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  function drawCausalPreviews() {
    if (!state || !levelMeta) return;
    const previews = CausalPreview.computeCausalPreviews(state, levelMeta);
    const pulse = 0.55 + 0.25 * Math.sin(still() ? 0 : animT * .0016);
    const ink = "rgba(74, 56, 40, " + (0.45 + 0.25 * pulse).toFixed(3) + ")";
    const gilt = "rgba(212, 161, 67, " + (0.35 + 0.25 * pulse).toFixed(3) + ")";
    const celadon = "rgba(111, 169, 165, " + (0.4 + 0.25 * pulse).toFixed(3) + ")";
    const vine = "rgba(110, 91, 138, " + (0.4 + 0.2 * pulse).toFixed(3) + ")";

    (previews.mirrors || []).forEach((m) => {
      if (m.blocked) return;
      const from = cellCenter(m.from);
      const to = cellCenter(m.to);
      const apex = cellCenter(m.apex);
      strokeInkSoftCurve(from, apex, "rgba(186, 220, 232, 0.55)", 2.2);
      strokeInkSoftCurve(from, apex, "rgba(248, 252, 255, 0.85)", 1.05);
      strokeInkSoftCurve(apex, to, "rgba(224, 196, 120, 0.55)", 2.4);
      strokeInkSoftCurve(apex, to, "rgba(255, 244, 214, 0.9)", 1.1);
      strokeInkSoftRect(m.to.x * cell + 6, m.to.y * cell + 6, cell - 12, cell - 12, "rgba(212, 161, 67, 0.55)", 2);
      ctx.save();
      ctx.fillStyle = gilt;
      ctx.beginPath();
      ctx.arc(to.x, to.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    (previews.lilies || []).forEach((L) => {
      if (L.contested) return;
      const from = cellCenter(L.from);
      const to = cellCenter(L.to);
      strokeInkCurve(from, to, celadon, 1.7);
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.fillStyle = "rgba(127, 184, 216, " + (0.18 + 0.1 * pulse).toFixed(3) + ")";
      ctx.lineWidth = 1.75;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.ellipse(to.x, to.y, cell * 0.28, cell * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    (previews.swaps || []).forEach((s) => {
      const from = cellCenter(s.from);
      const to = cellCenter(s.to);
      strokeInkCurve(from, to, vine, 1.8);
      strokeInkDashRect(s.to.x * cell + 8, s.to.y * cell + 8, cell - 16, cell - 16, ink, 1.8);
      ctx.save();
      ctx.strokeStyle = gilt;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(to.x - 5, to.y);
      ctx.lineTo(to.x + 5, to.y);
      ctx.moveTo(to.x, to.y - 5);
      ctx.lineTo(to.x, to.y + 5);
      ctx.stroke();
      ctx.restore();
    });
  }

  function pathfindStep(tx, ty) {
    if (!state) return null;
    const w = state.width, h = state.height;
    const walk = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return false;
      const t = state.tiles[y * w + x];
      if (t === Tile.Wall || t === Tile.Water || t === Tile.GateClosed) return false;
      const ent = state.entities.find((e) => e.x === x && e.y === y);
      if (ent && ent.kind !== Kind.Hero) return false;
      return true;
    };
    const hero = state.entities.find((e) => e.id === state.active && e.kind === Kind.Hero);
    if (!hero) return null;
    if (hero.x === tx && hero.y === ty) return null;
    const q = [[hero.x, hero.y]];
    const prev = new Map();
    const key = (x, y) => x + "," + y;
    prev.set(key(hero.x, hero.y), null);
    let found = null;
    while (q.length) {
      const [x, y] = q.shift();
      if (x === tx && y === ty) { found = [x, y]; break; }
      for (const [dx, dy, tok] of [[0,-1,"N"],[0,1,"S"],[1,0,"E"],[-1,0,"W"]]) {
        const nx = x + dx, ny = y + dy;
        if (!walk(nx, ny) && !(nx === tx && ny === ty)) continue;
        const k = key(nx, ny);
        if (prev.has(k)) continue;
        const t = state.tiles[ny * w + nx];
        if (nx === tx && ny === ty && (t === Tile.Water || t === Tile.Wall)) continue;
        prev.set(k, { x, y, tok });
        q.push([nx, ny]);
      }
    }
    if (!found) return null;
    let cur = key(tx, ty);
    let step = prev.get(cur);
    if (!step) return null;
    while (step && !(step.x === hero.x && step.y === hero.y)) {
      cur = key(step.x, step.y);
      step = prev.get(cur);
    }
    return step ? step.tok : null;
  }

  function editorTileColor(tile) {
    const map = {
      floor: "#E8DEC8", wall: "#6FA9A5", water: "#5CA7CC", goal: "#D4A143",
      bridge: "#C69E72", sunken_bridge: "#A88868", gate_closed: "#8C6226",
      gate_open: "#F5DE9E", phase_wall: "#7A4EAE",
    };
    return map[tile] || "#E8DEC8";
  }

  function editorEntityColor(kind) {
    const map = {
      hero: "#C43C2C", box: "#8B5A2B", mirror: "#7FB8D8", lily_pad: "#2F8A48",
      skipping_stone: "#6A5A4B", beam_emitter: "#E8B423",
    };
    return map[kind] || "#4A3828";
  }

  function updateEditorSeamMeta() {
    const el = $("#editorSeamMeta");
    if (!el || !editorDraft) return;
    const s = editorDraft.seams || {};
    const parts = [];
    if (s.vertical_x != null) parts.push(I18n.t("ui.editor.seamV", { n: s.vertical_x }));
    if (s.horizontal_y != null) parts.push(I18n.t("ui.editor.seamH", { n: s.horizontal_y }));
    el.textContent = I18n.t("ui.editor.seamStatus", {
      seams: parts.length ? parts.join(" · ") : I18n.t("ui.editor.seamNoneWord"),
      undo: editorHistory.canUndo() ? I18n.t("ui.editor.canYes") : I18n.t("ui.editor.canNo"),
      redo: editorHistory.canRedo() ? I18n.t("ui.editor.canYes") : I18n.t("ui.editor.canNo"),
    });
  }

  function drawEditorCanvas() {
    const canvas = $("#editorCanvas");
    if (!canvas || !editorDraft) return;
    LevelEditor.ensureCurrents(editorDraft);
    const w = editorDraft.grid.width;
    const h = editorDraft.grid.height;
    const cellSize = Math.max(18, Math.min(42, Math.floor(360 / Math.max(w, h))));
    canvas.width = w * cellSize;
    canvas.height = h * cellSize;
    const c = canvas.getContext("2d");
    c.clearRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const t = editorDraft.tiles[y * w + x];
        c.fillStyle = editorTileColor(t);
        c.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
        c.strokeStyle = "#4A3828";
        c.lineWidth = 1;
        c.strokeRect(x * cellSize + 0.5, y * cellSize + 0.5, cellSize - 1, cellSize - 1);
        const cur = editorDraft.currents[y * w + x];
        if (cur && cur !== "none") {
          c.fillStyle = "#3D7FA3";
          c.font = Math.max(10, cellSize * 0.35) + "px sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          const arrow = cur === "N" ? "↑" : cur === "S" ? "↓" : cur === "E" ? "→" : "←";
          c.fillText(arrow, x * cellSize + cellSize / 2, y * cellSize + cellSize * 0.72);
        }
      }
    }
    const seams = editorDraft.seams || {};
    if (seams.vertical_x != null) {
      const sx = seams.vertical_x * cellSize;
      c.strokeStyle = "#D4A143";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(sx, 0);
      c.lineTo(sx, canvas.height);
      c.stroke();
    }
    if (seams.horizontal_y != null) {
      const sy = seams.horizontal_y * cellSize;
      c.strokeStyle = "#D4A143";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, sy);
      c.lineTo(canvas.width, sy);
      c.stroke();
    }
    for (const e of editorDraft.entities || []) {
      const cx = e.x * cellSize + cellSize / 2;
      const cy = e.y * cellSize + cellSize / 2;
      c.fillStyle = editorEntityColor(e.kind);
      c.beginPath();
      c.arc(cx, cy, cellSize * 0.28, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#4A3828";
      c.stroke();
      c.fillStyle = "#2E241C";
      c.font = "10px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText((LevelEditor.PALETTE_LABELS[e.kind] || e.kind).slice(0, 1), cx, cy);
    }
    updateEditorSeamMeta();
  }

  function buildEditorDomainTabs() {
    const host = $("#editorDomainTabs");
    if (!host) return;
    host.innerHTML = "";
    LevelEditor.DOMAIN_GROUPS.forEach((g) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = campaignLabel(g.id === "seam" ? "seam" : g.id) || g.label;
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", editorDomainTab === g.id ? "true" : "false");
      if (editorDomainTab === g.id) b.classList.add("active");
      b.onclick = () => {
        editorDomainTab = g.id;
        buildEditorDomainTabs();
        buildEditorPalette();
      };
      host.appendChild(b);
    });
  }

  function buildEditorPalette() {
    const host = $("#editorPalette");
    if (!host) return;
    host.innerHTML = "";
    const group = LevelEditor.DOMAIN_GROUPS.find((g) => g.id === editorDomainTab) || LevelEditor.DOMAIN_GROUPS[0];
    const items = group.brushes.slice();
    items.forEach((id) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = LevelEditor.PALETTE_LABELS[id] || id;
      b.dataset.brush = id;
      if (id === editorBrush) b.classList.add("active");
      b.onclick = () => {
        editorBrush = id;
        host.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x.dataset.brush === editorBrush));
      };
      host.appendChild(b);
    });
  }

  function commitEditorHistory() {
    editorHistory.snapshot(editorDraft);
    updateEditorSeamMeta();
  }

  function editorUndo() {
    const prev = editorHistory.undo();
    if (!prev) {
      showBanner(I18n.t("ui.banner.editorNoUndo"), "deadlock", { key: "ui.banner.editorNoUndo" });
      return;
    }
    editorDraft = prev;
    drawEditorCanvas();
  }

  function editorRedo() {
    const next = editorHistory.redo();
    if (!next) {
      showBanner(I18n.t("ui.banner.editorNoRedo"), "deadlock", { key: "ui.banner.editorNoRedo" });
      return;
    }
    editorDraft = next;
    drawEditorCanvas();
  }

  function openEditor() {
    hideSplash();
    closeStarChart();
    closeHintDrawer();
    hideWin();
    closeDailyOverlay();
    closeShareCardPreview();
    closeBuiltinDrawer();
    const el = $("#editorOverlay");
    if (!el) return;
    presentOverlay(el, "hidden");
    document.body.classList.add("editor-open");
    historyBridge.pushLayer("editorOverlay");
    activateDialogFocus(el);
    wakeBoard("ui");
    const w = $("#editorWidth");
    const h = $("#editorHeight");
    if (w) w.value = String(editorDraft.grid.width);
    if (h) h.value = String(editorDraft.grid.height);
    buildEditorDomainTabs();
    buildEditorPalette();
    drawEditorCanvas();
    const status = $("#editorStatus");
    if (status) status.textContent = I18n.t("ui.editor.proStatus");
    const solve = $("#editorSolveResult");
    if (solve) {
      solve.hidden = true;
      solve.textContent = "";
    }
  }

  function closeEditor() {
    const el = $("#editorOverlay");
    if (el) dismissOverlay(el, "hidden");
    document.body.classList.remove("editor-open");
    closeBuiltinDrawer();
    wakeBoard("ui");
  }

  function editorPaintAt(clientX, clientY) {
    const canvas = $("#editorCanvas");
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cellW = canvas.width / editorDraft.grid.width;
    const cellH = canvas.height / editorDraft.grid.height;
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = Math.floor(((clientX - rect.left) * scaleX) / cellW);
    const y = Math.floor(((clientY - rect.top) * scaleY) / cellH);
    if (x < 0 || y < 0 || x >= editorDraft.grid.width || y >= editorDraft.grid.height) return;
    const existing = LevelEditor.entityAt(editorDraft, x, y);
    const mutated = LevelEditor.applyBrush(editorDraft, editorBrush, x, y, {
      rotateExisting: !!(existing && existing.kind === editorBrush),
    });
    if (mutated) {
      commitEditorHistory();
      drawEditorCanvas();
    }
  }

  function buildSharePayloadFromClear(levelId, patch, opts = {}) {
    const id = levelId || currentId || "";
    const prog = patch || loadProgress()[id] || lastClearPatch || {};
    const domainKey = DailyChallenge.domainOfLevelId(id);
    return ShareCard.normalizePayload({
      title: I18n.t("ui.share.gameTitle"),
      levelName: opts.levelName || playerLevelLabel(id) || id || I18n.t("ui.share.customLevel"),
      levelId: id,
      domain: opts.domain || WORLD_LABELS[domainKey] || DailyChallenge.DOMAIN_LABELS[domainKey] || I18n.t("ui.share.workshop"),
      steps: prog.lastClearSteps != null ? prog.lastClearSteps : (prog.bestSteps != null ? prog.bestSteps : stepCount),
      bestSteps: prog.bestSteps != null ? prog.bestSteps : null,
      minSteps: prog.minStepsAtClear || currentMinSteps() || 0,
      stars: prog.lastClearStars != null ? prog.lastClearStars : StarRating.starsOf(prog, prog.minStepsAtClear || 0),
      clearMode: prog.clearMode || "solo",
      date: opts.date || ShareCard.localDateKey(),
    });
  }

  function openShareCardPreview(payload) {
    shareCardPayload = ShareCard.normalizePayload(payload);
    const el = $("#shareCardPreview");
    const canvas = $("#shareCardCanvas");
    if (!el || !canvas) return;
    ShareCard.render(shareCardPayload, canvas);
    presentOverlay(el, "hidden");
    historyBridge.pushLayer("shareCardPreview");
    activateDialogFocus(el);
    wakeBoard("ui");
  }

  function closeShareCardPreview() {
    const el = $("#shareCardPreview");
    if (el) dismissOverlay(el, "hidden");
    wakeBoard("ui");
  }

  async function exportShareCard(payload) {
    const p = payload || shareCardPayload || buildSharePayloadFromClear(currentId, lastClearPatch);
    try {
      const result = await ShareCard.shareOrDownload(p);
      showBanner(result.method === "share" ? I18n.t("ui.banner.shareOk") : I18n.t("ui.banner.shareSaved"), "ok");
      return result;
    } catch (e) {
      showBanner(I18n.t("ui.banner.shareFail", { error: (e && e.message ? e.message : e) }), "deadlock", { key: "ui.banner.shareFail", vars: { error: (e && e.message ? e.message : e) } });
      return null;
    }
  }

  function openBuiltinDrawer() {
    const el = $("#builtinDrawer");
    if (!el) return;
    const list = $("#builtinList");
    if (list) {
      list.innerHTML = "";
      BUILTIN_CHALLENGES.forEach((raw) => {
        const ch = localizedBuiltin(raw);
        const row = document.createElement("article");
        row.className = "builtin-item";
        row.setAttribute("role", "listitem");
        row.innerHTML =
          "<div><strong>" + ch.title + "</strong><span>" + ch.domainLabel +
          I18n.t("ui.editor.builtinMeta", { min: ch.minSteps, id: ch.sourceLevelId }) + "</span></div>";
        const actions = document.createElement("div");
        actions.className = "builtin-item-actions";
        const play = document.createElement("button");
        play.type = "button";
        play.className = "touch-target wood-plaque primary compact";
        play.textContent = I18n.t("ui.editor.playBuiltin");
        play.onclick = async () => {
          const decoded = ShortCode.tryDecode(ch.shortcode);
          if (!decoded.ok) {
            showBanner(I18n.t("ui.banner.shortcodeInvalidDetail", { error: decoded.error }), "deadlock", { key: "ui.banner.shortcodeInvalidDetail", vars: { error: decoded.error } });
            return;
          }
          closeBuiltinDrawer();
          closeEditor();
          hideSplash();
          dailyPlayingDate = null;
          await loadLevelFromObject(decoded.level, { id: ch.id, custom: true });
          showBanner(I18n.t("ui.banner.builtinLoaded", { title: ch.title }), "ok", { key: "ui.banner.builtinLoaded", vars: { title: ch.title } });
        };
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "touch-target wood-ribbon compact";
        edit.textContent = I18n.t("ui.editor.editBuiltin");
        edit.onclick = () => {
          const decoded = ShortCode.tryDecode(ch.shortcode);
          if (!decoded.ok) {
            showBanner(I18n.t("ui.banner.shortcodeInvalidDetail", { error: decoded.error }), "deadlock", { key: "ui.banner.shortcodeInvalidDetail", vars: { error: decoded.error } });
            return;
          }
          editorDraft = LevelEditor.cloneLevel(decoded.level);
          editorDraft.level_id = ch.id;
          editorHistory.reset(editorDraft);
          closeBuiltinDrawer();
          drawEditorCanvas();
          const status = $("#editorStatus");
          if (status) status.textContent = I18n.t("ui.editor.builtinLoadedStatus", { title: ch.title });
        };
        actions.appendChild(play);
        actions.appendChild(edit);
        row.appendChild(actions);
        list.appendChild(row);
      });
    }
    presentOverlay(el, "hidden");
    historyBridge.pushLayer("builtinDrawer");
    activateDialogFocus(el);
    wakeBoard("ui");
  }

  function closeBuiltinDrawer() {
    const el = $("#builtinDrawer");
    if (el) dismissOverlay(el, "hidden");
    wakeBoard("ui");
  }

  function renderDailyOverlay() {
    const today = DailyChallenge.localDateKey();
    const challenge = DailyChallenge.challengeForDate(today);
    const store = DailyChallenge.loadStore();
    const streak = DailyChallenge.computeStreak(store, today);
    const entry = store.clears[today] || null;
    const dateEl = $("#dailyDateLabel");
    if (dateEl) dateEl.textContent = today;
    const meta = $("#dailyChallengeMeta");
    if (meta) {
      meta.textContent = challenge.domainLabel + " · " + challenge.levelId +
        (entry ? I18n.t("ui.daily.clearedMeta", { steps: entry.steps, opt: entry.optimal ? I18n.t("ui.daily.optimalMark") : "" }) : I18n.t("ui.daily.unclearedMeta"));
    }
    const streakEl = $("#dailyStreakLine");
    if (streakEl) {
      streakEl.textContent = I18n.t("ui.daily.streakLine", { current: streak.current, longest: streak.longest, total: streak.totalClears });
    }
    const shareBtn = $("#btnDailyShare");
    if (shareBtn) shareBtn.hidden = !entry;
    const monthEl = $("#dailyMonthLabel");
    if (monthEl) monthEl.textContent = DailyChallenge.monthLabel(dailyCalYear, dailyCalMonth);
    const cal = DailyChallenge.calendarMonth(dailyCalYear, dailyCalMonth, store);
    const host = $("#dailyCalendar");
    if (host) {
      host.innerHTML = "";
      cal.cells.forEach((cell) => {
        const b = document.createElement("div");
        b.className = "daily-cell" +
          (cell.empty ? " empty" : "") +
          (cell.lit ? " lit" : "") +
          (cell.optimal ? " optimal" : "") +
          (cell.solo ? " solo" : "") +
          (!cell.empty && cell.date === today ? " today" : "");
        b.textContent = cell.empty ? "" : String(cell.day);
        if (!cell.empty) {
          b.title = cell.date + (cell.lit ? I18n.t("ui.daily.cellDone") : I18n.t("ui.daily.cellMiss"));
          b.setAttribute("role", "gridcell");
        }
        host.appendChild(b);
      });
    }
  }

  function openDailyOverlay() {
    hideSplash();
    closeStarChart();
    closeHintDrawer();
    hideWin();
    closeEditor();
    closeShareCardPreview();
    const now = new Date();
    dailyCalYear = now.getFullYear();
    dailyCalMonth = now.getMonth() + 1;
    const el = $("#dailyOverlay");
    if (!el) return;
    renderDailyOverlay();
    presentOverlay(el, "hidden");
    historyBridge.pushLayer("dailyOverlay");
    activateDialogFocus(el);
    wakeBoard("ui");
  }

  function closeDailyOverlay() {
    const el = $("#dailyOverlay");
    if (el) dismissOverlay(el, "hidden");
    wakeBoard("ui");
  }

  async function playDailyChallenge(dateKey) {
    const key = dateKey || DailyChallenge.localDateKey();
    const challenge = DailyChallenge.challengeForDate(key);
    dailyPlayingDate = key;
    closeDailyOverlay();
    hideSplash();
    closeStarChart();
    await loadLevel(challenge.levelId);
    showBanner(I18n.t("ui.banner.dailyBoot", { date: key, level: challenge.levelId }), "ok", { key: "ui.banner.dailyBoot", vars: { date: key, level: challenge.levelId } });
  }

  function openShortcodeModal(mode, text, kind) {
    shortcodeMode = mode || "export";
    shortcodeKind = kind || "challenge";
    const modal = $("#shortcodeModal");
    if (!modal) return;
    presentOverlay(modal, "class");
    historyBridge.pushLayer("shortcodeModal");
    activateDialogFocus(modal);
    wakeBoard("ui");
    const title = $("#shortcodeTitle");
    const lead = $("#shortcodeLead");
    const area = $("#shortcodeText");
    const err = $("#shortcodeError");
    const applyBtn = $("#btnShortcodeApply");
    const isSave = shortcodeKind === "save";
    if (title) {
      if (isSave) title.textContent = I18n.t("ui.save.codeTitle");
      else title.textContent = shortcodeMode === "import"
        ? I18n.t("ui.shortcode.importTitle")
        : I18n.t("ui.shortcode.exportTitle");
    }
    if (lead) {
      if (isSave) {
        lead.textContent = shortcodeMode === "import"
          ? I18n.t("ui.save.codeLeadImport")
          : I18n.t("ui.save.codeLeadExport");
      } else {
        lead.textContent = shortcodeMode === "import"
          ? I18n.t("ui.shortcode.importLead")
          : I18n.t("ui.shortcode.exportLead");
      }
    }
    if (area) area.value = text || "";
    if (err) { err.hidden = true; err.textContent = ""; }
    if (applyBtn) {
      applyBtn.hidden = shortcodeMode === "export";
      applyBtn.textContent = isSave ? I18n.t("ui.save.applyImport") : I18n.t("ui.shortcode.apply");
    }
  }

  function setSaveStatus(msg, kind) {
    const el = $("#saveMigrateStatus");
    if (!el) return;
    if (!msg) { el.hidden = true; el.textContent = ""; return; }
    el.hidden = false;
    el.textContent = msg;
    el.dataset.kind = kind || "ok";
  }

  function openSaveResetConfirm() {
    const m = $("#saveResetConfirm");
    if (!m) return;
    presentOverlay(m, "class");
    historyBridge.pushLayer("saveResetConfirm");
    activateDialogFocus(m);
    wakeBoard("ui");
  }

  function closeSaveResetConfirm() {
    const m = $("#saveResetConfirm");
    if (!m) return;
    dismissOverlay(m, "class");
    wakeBoard("ui");
  }

  function syncReducedMotionUI() {
    applyReducedMotionClass(still(), document);
    if (still()) { juice.clear(); dustPuffs.length = 0; shake = null; animT = 0; }
    syncSplashDust();
    wakeBoard("ui");
    if (state) draw();
    const tog = $("#reducedMotionToggle");
    if (tog) {
      tog.checked = !!reducedMotion;
      tog.setAttribute("aria-checked", reducedMotion ? "true" : "false");
    }
    document.querySelectorAll(".pulse-needed").forEach((el) => {
      if (still()) el.classList.remove("pulse-needed");
    });
  }

  function setReducedMotion(on) {
    reducedMotion = !!on;
    writeReducedMotion(reducedMotion);
    syncReducedMotionUI();
    wakeBoard("ui");
  }

  function downloadTextFile(filename, text) {
    const blob = new Blob([text], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function applyImportedSave(raw) {
    const res = importSavePayload(raw, localStorage);
    if (!res.ok) {
      setSaveStatus(I18n.t("ui.save.importFail"), "deadlock");
      showBanner(I18n.t("ui.save.importFail"), "deadlock", { key: "ui.save.importFail" });
      return false;
    }
    narrativeFlags = loadFlags();
    reducedMotion = readReducedMotion();
    syncReducedMotionUI();
    try { AudioDirector.init(AssetLoader); } catch (_) {}
    refreshLocalizedUI();
    refreshSplashCta();
    setSaveStatus(I18n.t("ui.save.importOk"), "ok");
    showBanner(I18n.t("ui.save.importOk"), "ok", { key: "ui.save.importOk" });
    return true;
  }

  function closeShortcodeModal() {
    const modal = $("#shortcodeModal");
    if (!modal) return;
    dismissOverlay(modal, "class");
  }

  async function runEditorVerify() {
    const packed = LevelEditor.toJSON(editorDraft);
    const status = $("#editorStatus");
    const solve = $("#editorSolveResult");
    if (!packed.validation.ok) {
      if (status) status.textContent = packed.validation.errors.join("；");
      if (solve) { solve.hidden = false; solve.textContent = I18n.t("ui.editor.draftNotReady", { errors: packed.validation.errors.join("；") }); }
      return null;
    }
    if (status) status.textContent = I18n.t("ui.editor.verifying");
    const raw = Module.verifyLevel(packed.text, 60000, 1200);
    const res = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!solve) return res;
    solve.hidden = false;
    if (!res.ok) {
      solve.textContent = I18n.t("ui.editor.verifyFailDetail", { error: res.error || "unknown" });
    } else if (res.solvable) {
      solve.textContent = I18n.t("ui.editor.solvable", { min: res.min_steps, explored: res.explored });
      editorDraft.verification = {
        min_steps: res.min_steps | 0,
        solver_status: "ugc_verified",
        final_state_hash: "0",
      };
      editorDraft.golden_solution = res.path || [];
      if (status) status.textContent = I18n.t("ui.banner.editorOk");
    } else if (res.budget_exhausted) {
      solve.textContent = I18n.t("ui.editor.unsolvedBudget", { explored: res.explored });
    } else {
      solve.textContent = I18n.t("ui.editor.unsolvable", { explored: res.explored });
    }
    return res;
  }

  function bindControls() {
    // Mute button opens the M2 audio panel (bound inside AudioDirector.init).
    const btnHint = $("#btnHint");
    if (btnHint) btnHint.onclick = () => {
      showLevelWhisper(currentId);
      openHintDrawer();
    };
    const btnCloseHint = $("#btnCloseHint");
    if (btnCloseHint) btnCloseHint.onclick = () => closeHintDrawer();
    document.querySelectorAll(".hint-tier-btn[data-reveal]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const tier = parseInt(btn.getAttribute("data-reveal"), 10) || 1;
        if (tier === 3 && hintMaxRevealed < 3 && portalMayShowAds()) {
          const boardId = currentId;
          const boardSteps = stepCount;
          btn.disabled = true;
          let res = { granted: false, skipped: false, reason: "unavailable" };
          try {
            res = await PortalSDK.requestRewardedBreak();
          } catch (_) {
            res = { granted: false, skipped: false, reason: "unavailable" };
          } finally {
            btn.disabled = false;
            releaseStuckAdLayer();
          }
          if (currentId !== boardId || stepCount !== boardSteps) {
            refreshHintDrawer();
            return;
          }
          if (res && res.granted) {
            revealHintTier(3);
          } else {
            refreshHintDrawer();
            const msgKey = res && res.skipped ? "ui.banner.adSkipped" : "ui.banner.adUnavailable";
            showBanner(I18n.t(msgKey), "deadlock", { key: msgKey });
          }
          return;
        }
        revealHintTier(tier);
      });
    });
    const btnHintNext = $("#btnHintNextStep");
    if (btnHintNext) {
      btnHintNext.onclick = () => {
        hintTier3Reveal += 1;
        hintsUsedThisAttempt = Math.max(hintsUsedThisAttempt, 3);
        refreshHintDrawer();
      };
    }
    const hintDrawer = $("#hintDrawer");
    if (hintDrawer) {
      hintDrawer.addEventListener("click", (e) => {
        if (e.target === hintDrawer) closeHintDrawer();
      });
    }
    $("#btnAbout").onclick = () => openAbout();
    $("#aboutClose").onclick = () => closeAbout();
    $("#btnAgeBadge").onclick = () => openAbout();
    $("#btnSplashAbout").onclick = () => openAbout();
    const btnCodex = $("#btnCodex");
    if (btnCodex) btnCodex.onclick = () => openCodex("lore");
    const btnSplashCodex = $("#btnSplashCodex");
    if (btnSplashCodex) btnSplashCodex.onclick = () => openCodex("lore");
    const btnSplashPrologue = $("#btnSplashPrologue");
    if (btnSplashPrologue) {
      btnSplashPrologue.onclick = () => openPrologue({ replay: true });
    }
    const btnAboutPrologue = $("#btnAboutPrologue");
    if (btnAboutPrologue) {
      btnAboutPrologue.onclick = () => {
        closeAbout();
        openPrologue({ replay: true });
      };
    }
    const btnAboutCodex = $("#btnAboutCodex");
    if (btnAboutCodex) {
      btnAboutCodex.onclick = () => {
        closeAbout();
        openCodex("lore");
      };
    }
    const btnAboutEnding = $("#btnAboutEnding");
    if (btnAboutEnding) {
      btnAboutEnding.onclick = () => {
        closeAbout();
        if (narrativeFlags.endingSeen || domainComplete(loadProgress(), BASE_LEVEL_IDS)) {
          openEnding({ replay: true });
        } else {
          showBanner(I18n.t("ui.banner.endingAboutGate"), "ok", { key: "ui.banner.endingAboutGate" });
        }
      };
    }
    const btnAnonDiagCopy = $("#btnAnonDiagCopy");
    if (btnAnonDiagCopy) {
      btnAnonDiagCopy.onclick = () => {
        copyAnonDiagSummary();
      };
    }
    const reducedMotionToggle = $("#reducedMotionToggle");
    if (reducedMotionToggle) {
      reducedMotionToggle.addEventListener("change", () => {
        setReducedMotion(!!reducedMotionToggle.checked);
        AudioFX.play("sfx_ui_tap", "ok", { gain: 0.35 });
      });
    }
    const btnSaveExportJson = $("#btnSaveExportJson");
    if (btnSaveExportJson) {
      btnSaveExportJson.onclick = () => {
        const json = exportSaveJson();
        downloadTextFile("astral-workshop-save.json", json);
        setSaveStatus(I18n.t("ui.save.exportOk"), "ok");
        showBanner(I18n.t("ui.save.exportOk"), "ok", { key: "ui.save.exportOk" });
      };
    }
    const btnSaveExportCode = $("#btnSaveExportCode");
    if (btnSaveExportCode) {
      btnSaveExportCode.onclick = () => {
        openShortcodeModal("export", exportSaveShortcode(), "save");
      };
    }
    const btnSaveImportJson = $("#btnSaveImportJson");
    const saveImportFile = $("#saveImportFile");
    if (btnSaveImportJson && saveImportFile) {
      btnSaveImportJson.onclick = () => saveImportFile.click();
      saveImportFile.addEventListener("change", async () => {
        const file = saveImportFile.files && saveImportFile.files[0];
        saveImportFile.value = "";
        if (!file) return;
        try {
          const text = await file.text();
          await applyImportedSave(text);
        } catch (_) {
          setSaveStatus(I18n.t("ui.save.importFail"), "deadlock");
          showBanner(I18n.t("ui.save.importFail"), "deadlock", { key: "ui.save.importFail" });
        }
      });
    }
    const btnSaveImportCode = $("#btnSaveImportCode");
    if (btnSaveImportCode) {
      btnSaveImportCode.onclick = () => openShortcodeModal("import", "", "save");
    }
    const btnSaveReset = $("#btnSaveReset");
    if (btnSaveReset) btnSaveReset.onclick = () => openSaveResetConfirm();
    const btnSaveResetCancel = $("#btnSaveResetCancel");
    if (btnSaveResetCancel) btnSaveResetCancel.onclick = () => closeSaveResetConfirm();
    const btnSaveResetConfirm = $("#btnSaveResetConfirm");
    if (btnSaveResetConfirm) {
      btnSaveResetConfirm.onclick = () => {
        resetSave(localStorage, { keepLocale: true, keepPrivacy: true });
        narrativeFlags = loadFlags();
        reducedMotion = readReducedMotion();
        syncReducedMotionUI();
        closeSaveResetConfirm();
        refreshLocalizedUI();
        refreshSplashCta();
        setSaveStatus(I18n.t("ui.save.resetOk"), "ok");
        showBanner(I18n.t("ui.save.resetOk"), "ok", { key: "ui.save.resetOk" });
      };
    }
    const btnAnonDiagToggle = $("#btnAnonDiagToggle");
    const anonDiagPreview = $("#anonDiagPreview");
    if (btnAnonDiagToggle && anonDiagPreview) {
      btnAnonDiagToggle.onclick = () => {
        refreshAnonDiagPreview();
        anonDiagPreview.open = !anonDiagPreview.open;
        btnAnonDiagToggle.setAttribute("aria-expanded", anonDiagPreview.open ? "true" : "false");
        btnAnonDiagToggle.textContent = anonDiagPreview.open ? I18n.t("ui.banner.diagCollapse") : I18n.t("ui.about.diagPreview");
        AudioFX.play("sfx_ui_tap", "ok", { gain: 0.35 });
      };
      anonDiagPreview.addEventListener("toggle", () => {
        btnAnonDiagToggle.setAttribute("aria-expanded", anonDiagPreview.open ? "true" : "false");
        btnAnonDiagToggle.textContent = anonDiagPreview.open ? I18n.t("ui.banner.diagCollapse") : I18n.t("ui.about.diagPreview");
        if (anonDiagPreview.open) refreshAnonDiagPreview();
      });
    }
    const codexClose = $("#codexClose");
    if (codexClose) codexClose.onclick = () => closeCodex();
    document.querySelectorAll("[data-codex-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        codexTab = btn.getAttribute("data-codex-tab") || "lore";
        renderCodex();
        wakeBoard("ui");
      });
    });
    const btnCodexPrologue = $("#btnCodexPrologue");
    if (btnCodexPrologue) {
      btnCodexPrologue.onclick = () => {
        closeCodex();
        openPrologue({ replay: true });
      };
    }
    const btnCodexCeremony = $("#btnCodexCeremony");
    if (btnCodexCeremony) {
      btnCodexCeremony.onclick = () => {
        const seen = Object.keys(narrativeFlags.ceremonies || {}).filter((k) => narrativeFlags.ceremonies[k]);
        if (!seen.length) {
          showBanner(I18n.t("ui.banner.ceremonyGate"), "ok", { key: "ui.banner.ceremonyGate" });
          return;
        }
        closeCodex();
        openCeremony(seen[seen.length - 1], { replay: true });
      };
    }
    const btnCodexEnding = $("#btnCodexEnding");
    if (btnCodexEnding) {
      btnCodexEnding.onclick = () => {
        if (!(narrativeFlags.endingSeen || domainComplete(loadProgress(), BASE_LEVEL_IDS))) {
          showBanner(I18n.t("ui.banner.endingGate"), "ok", { key: "ui.banner.endingGate" });
          return;
        }
        closeCodex();
        openEnding({ replay: true });
      };
    }
    const btnProloguePrev = $("#btnProloguePrev");
    if (btnProloguePrev) btnProloguePrev.onclick = () => prologuePrev();
    const btnPrologueNext = $("#btnPrologueNext");
    if (btnPrologueNext) btnPrologueNext.onclick = () => prologueNext();
    const btnPrologueSkip = $("#btnPrologueSkip");
    if (btnPrologueSkip) btnPrologueSkip.onclick = () => closePrologue({ skipped: true });
    const btnCeremonySkip = $("#btnCeremonySkip");
    if (btnCeremonySkip) btnCeremonySkip.onclick = () => closeCeremony({ skipped: true });
    const btnEndingSkip = $("#btnEndingSkip");
    if (btnEndingSkip) btnEndingSkip.onclick = () => closeEnding({ skipped: true });
    const btnEndingCodex = $("#btnEndingCodex");
    if (btnEndingCodex) {
      btnEndingCodex.onclick = () => {
        closeEnding({ skipped: false });
        openCodex("achievements");
      };
    }
    const btnExitConfirm = $("#btnExitConfirm");
    if (btnExitConfirm) btnExitConfirm.onclick = () => confirmExitAction();
    const btnExitCancel = $("#btnExitCancel");
    if (btnExitCancel) btnExitCancel.onclick = () => closeExitConfirm();
    const btnPrivacyAccept = $("#btnPrivacyAccept");
    if (btnPrivacyAccept) {
      btnPrivacyAccept.onclick = () => {
        setPrivacyAck();
        closePrivacyConsent();
        // Privacy must finish first; then optional first-run prologue on the cover.
        maybeOfferPrologue();
      };
    }
    const btnPrivacyDetails = $("#btnPrivacyDetails");
    if (btnPrivacyDetails) {
      btnPrivacyDetails.onclick = () => { openAbout(); };
    }
    $("#btnSplashChart").onclick = () => { hideSplash(); openStarChart(); };
    bindCoverPlay();
    const btnSplashDaily = $("#btnSplashDaily");
    if (btnSplashDaily) btnSplashDaily.onclick = () => openDailyOverlay();
    const btnSplashEditor = $("#btnSplashEditor");
    if (btnSplashEditor) btnSplashEditor.onclick = () => openEditor();
    $("#btnStarChart").onclick = () => { void returnToStarChart(); };
    $("#btnCloseChart").onclick = () => closeStarChart();
    const btnChartEditor = $("#btnChartEditor");
    if (btnChartEditor) btnChartEditor.onclick = () => openEditor();
    const btnChartDaily = $("#btnChartDaily");
    if (btnChartDaily) btnChartDaily.onclick = () => openDailyOverlay();
    $("#btnContinue").onclick = () => { dailyPlayingDate = null; loadLevel(nextRecommendedId()); };
    $("#btnNextLevel").onclick = async () => {
      dailyPlayingDate = null;
      const idx = LEVEL_IDS.indexOf(currentId);
      const next = idx >= 0 && idx < LEVEL_IDS.length - 1 ? LEVEL_IDS[idx + 1] : nextRecommendedId();
      if (portalMayShowAds() && sectorsDiffer(currentId, next)) {
        // Await the ad before any level change. Do not markBusy during this
        // window; a later scene dissolve must wait until the await returns
        // and must not hold the governor busy while the ad is in flight.
        // Commercial breaks are limited to a domain change. Same-domain
        // next-level and in-level play do not interrupt.
        await PortalSDK.requestCommercialBreak();
      }
      await loadLevel(next);
      syncPortalGameplay();
    };
    $("#btnBackChart").onclick = () => { hideWin(); void returnToStarChart(); };
    const btnShareCard = $("#btnShareCard");
    if (btnShareCard) {
      btnShareCard.onclick = () => {
        const payload = buildSharePayloadFromClear(currentId, lastClearPatch, {
          date: dailyPlayingDate || ShareCard.localDateKey(),
          domain: dailyPlayingDate ? I18n.t("ui.daily.domainDated", { date: dailyPlayingDate }) : undefined,
        });
        openShareCardPreview(payload);
      };
    }
    const btnReplayClear = $("#btnReplayClear");
    if (btnReplayClear) btnReplayClear.onclick = () => openReplayFromClear();
    const btnReplayPlay = $("#btnReplayPlay");
    if (btnReplayPlay) btnReplayPlay.onclick = () => replayCtrl.togglePlay();
    const btnReplayBack = $("#btnReplayBack");
    if (btnReplayBack) btnReplayBack.onclick = () => replayCtrl.stepBack();
    const btnReplayFwd = $("#btnReplayFwd");
    if (btnReplayFwd) btnReplayFwd.onclick = () => replayCtrl.stepForward();
    const btnReplaySpeed = $("#btnReplaySpeed");
    if (btnReplaySpeed) btnReplaySpeed.onclick = () => replayCtrl.toggleSpeed();
    const btnReplayClose = $("#btnReplayClose");
    if (btnReplayClose) btnReplayClose.onclick = () => replayCtrl.close();

    const btnEditorClose = $("#btnEditorClose");
    if (btnEditorClose) btnEditorClose.onclick = () => closeEditor();
    const btnEditorUndo = $("#btnEditorUndo");
    if (btnEditorUndo) btnEditorUndo.onclick = () => editorUndo();
    const btnEditorRedo = $("#btnEditorRedo");
    if (btnEditorRedo) btnEditorRedo.onclick = () => editorRedo();
    const btnEditorBuiltins = $("#btnEditorBuiltins");
    if (btnEditorBuiltins) btnEditorBuiltins.onclick = () => openBuiltinDrawer();
    const btnBuiltinClose = $("#btnBuiltinClose");
    if (btnBuiltinClose) btnBuiltinClose.onclick = () => closeBuiltinDrawer();
    const btnEditorResize = $("#btnEditorResize");
    if (btnEditorResize) {
      btnEditorResize.onclick = () => {
        const w = parseInt($("#editorWidth")?.value || "7", 10);
        const h = parseInt($("#editorHeight")?.value || "5", 10);
        editorDraft = LevelEditor.resize(editorDraft, w, h);
        commitEditorHistory();
        drawEditorCanvas();
      };
    }
    const editorCanvas = $("#editorCanvas");
    if (editorCanvas) {
      let painting = false;
      editorCanvas.addEventListener("pointerdown", (e) => {
        painting = true;
        editorCanvas.setPointerCapture(e.pointerId);
        editorPaintAt(e.clientX, e.clientY);
      });
      editorCanvas.addEventListener("pointermove", (e) => {
        if (!painting) return;
        editorPaintAt(e.clientX, e.clientY);
      });
      editorCanvas.addEventListener("pointerup", () => { painting = false; });
      editorCanvas.addEventListener("pointercancel", () => { painting = false; });
    }

    const btnDailyClose = $("#btnDailyClose");
    if (btnDailyClose) btnDailyClose.onclick = () => closeDailyOverlay();
    const btnDailyPlay = $("#btnDailyPlay");
    if (btnDailyPlay) btnDailyPlay.onclick = () => playDailyChallenge();
    const btnDailyShare = $("#btnDailyShare");
    if (btnDailyShare) {
      btnDailyShare.onclick = () => {
        const today = DailyChallenge.localDateKey();
        const store = DailyChallenge.loadStore();
        const entry = store.clears[today];
        const challenge = DailyChallenge.challengeForDate(today);
        if (!entry) return;
        openShareCardPreview(buildSharePayloadFromClear(challenge.levelId, {
          bestSteps: entry.steps,
          lastClearSteps: entry.steps,
          stars: StarRating.computeStars(entry.steps, entry.minSteps || 0),
          lastClearStars: StarRating.computeStars(entry.steps, entry.minSteps || 0),
          clearMode: entry.clearMode || "solo",
          minStepsAtClear: entry.minSteps || 0,
        }, { date: today, domain: I18n.t("ui.daily.domainDated", { date: today }), levelName: challenge.title }));
      };
    }
    const btnDailyPrev = $("#btnDailyPrevMonth");
    if (btnDailyPrev) {
      btnDailyPrev.onclick = () => {
        dailyCalMonth -= 1;
        if (dailyCalMonth < 1) { dailyCalMonth = 12; dailyCalYear -= 1; }
        renderDailyOverlay();
      };
    }
    const btnDailyNext = $("#btnDailyNextMonth");
    if (btnDailyNext) {
      btnDailyNext.onclick = () => {
        dailyCalMonth += 1;
        if (dailyCalMonth > 12) { dailyCalMonth = 1; dailyCalYear += 1; }
        renderDailyOverlay();
      };
    }
    const btnShareCardClose = $("#btnShareCardClose");
    if (btnShareCardClose) btnShareCardClose.onclick = () => closeShareCardPreview();
    const btnShareCardSave = $("#btnShareCardSave");
    if (btnShareCardSave) {
      btnShareCardSave.onclick = () => exportShareCard(shareCardPayload);
    }
    const btnShareCardAgain = $("#btnShareCardAgain");
    if (btnShareCardAgain) {
      btnShareCardAgain.onclick = () => {
        if (shareCardPayload) openShareCardPreview(shareCardPayload);
      };
    }
    const btnEditorVerify = $("#btnEditorVerify");
    if (btnEditorVerify) btnEditorVerify.onclick = () => runEditorVerify();
    const btnEditorPlay = $("#btnEditorPlay");
    if (btnEditorPlay) {
      btnEditorPlay.onclick = async () => {
        const packed = LevelEditor.toJSON(editorDraft);
        if (!packed.validation.ok) {
          const status = $("#editorStatus");
          if (status) status.textContent = packed.validation.errors.join("；");
          return;
        }
        closeEditor();
        hideSplash();
        await loadLevelFromObject(packed.level, { id: "custom_draft", custom: true });
      };
    }
    const btnEditorExport = $("#btnEditorExport");
    if (btnEditorExport) {
      btnEditorExport.onclick = () => {
        try {
          const packed = LevelEditor.toJSON(editorDraft);
          if (!packed.validation.ok) throw new Error(packed.validation.errors.join("；"));
          const code = ShortCode.encodeLevel(packed.level);
          openShortcodeModal("export", code);
        } catch (e) {
          const status = $("#editorStatus");
          if (status) status.textContent = I18n.t("ui.editor.exportFailStatus", { error: e.message || e });
        }
      };
    }
    const btnEditorImport = $("#btnEditorImport");
    if (btnEditorImport) btnEditorImport.onclick = () => openShortcodeModal("import", "");
    const btnShortcodeClose = $("#btnShortcodeClose");
    if (btnShortcodeClose) btnShortcodeClose.onclick = () => closeShortcodeModal();
    const btnShortcodeCopy = $("#btnShortcodeCopy");
    if (btnShortcodeCopy) {
      btnShortcodeCopy.onclick = async () => {
        const area = $("#shortcodeText");
        const text = area ? area.value : "";
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
          } else if (area) {
            area.select();
            document.execCommand("copy");
          }
          showBanner(I18n.t("ui.banner.copied"), "ok", { key: "ui.banner.copied" });
        } catch (_) {
          showBanner(I18n.t("ui.banner.copyFail"), "deadlock", { key: "ui.banner.copyFail" });
        }
      };
    }
    const btnShortcodeApply = $("#btnShortcodeApply");
    if (btnShortcodeApply) {
      btnShortcodeApply.onclick = async () => {
        const area = $("#shortcodeText");
        const err = $("#shortcodeError");
        if (shortcodeKind === "save") {
          const ok = await applyImportedSave(area ? area.value : "");
          if (!ok) {
            if (err) { err.hidden = false; err.textContent = I18n.t("ui.save.importFail"); }
            return;
          }
          closeShortcodeModal();
          return;
        }
        const decoded = ShortCode.tryDecode(area ? area.value : "");
        if (!decoded.ok) {
          if (err) { err.hidden = false; err.textContent = I18n.t("ui.banner.shortcodeInvalidDetail", { error: decoded.error }); }
          return;
        }
        editorDraft = LevelEditor.cloneLevel(decoded.level);
        editorDraft.level_id = "custom_import";
        closeShortcodeModal();
        closeEditor();
        hideSplash();
        await loadLevelFromObject(editorDraft, { id: "custom_import", custom: true });
        showBanner(I18n.t("ui.banner.importedCustom"), "ok", { key: "ui.banner.importedCustom" });
      };
    }

    $("#btnSwitch").onclick = () => {
      if (heroCount(state) <= 1) return;
      apply("SwapActiveHero");
    };
    $("#btnContext").onclick = () => {
      const token = $("#btnContext").dataset.action;
      if (token && !$("#btnContext").hidden) apply(token);
    };
    const altContext = $("#btnContextAlt");
    if (altContext) {
      altContext.onclick = () => {
        const token = altContext.dataset.action;
        if (token && !altContext.hidden) apply(token);
      };
    }
    const dismissCoach = $("#btnSwipeCoachDismiss");
    if (dismissCoach) {
      dismissCoach.onclick = () => {
        swipeCoachDismissed = true;
        syncSwipeCoach();
      };
    }

    const undoBtn = $("#btnUndo");
    undoBtn.onclick = () => doUndo();
    const startUndoHold = (e) => {
      e.preventDefault();
      doUndo();
      undoHoldTimer = setInterval(() => doUndo(), 90);
    };
    const stopUndoHold = () => { clearInterval(undoHoldTimer); undoHoldTimer = null; };
    undoBtn.addEventListener("mousedown", startUndoHold);
    undoBtn.addEventListener("touchstart", startUndoHold, { passive: false });
    undoBtn.addEventListener("mouseup", stopUndoHold);
    undoBtn.addEventListener("mouseleave", stopUndoHold);
    undoBtn.addEventListener("touchend", stopUndoHold);
    undoBtn.addEventListener("touchcancel", stopUndoHold);

    const resetBtn = $("#btnReset");
    const startHold = (e) => { e.preventDefault(); beginResetHold("pointer"); };
    const endHold = () => { if (resetHold.source === "pointer") cancelResetHold(); };
    resetBtn.addEventListener("mousedown", startHold);
    resetBtn.addEventListener("touchstart", startHold, { passive: false });
    resetBtn.addEventListener("mouseup", endHold);
    resetBtn.addEventListener("mouseleave", endHold);
    resetBtn.addEventListener("touchend", endHold);
    resetBtn.addEventListener("touchcancel", endHold);
    resetBtn.addEventListener("click", (e) => e.preventDefault());

    window.addEventListener("keydown", (e) => {
      // QA-B3: never swallow typing keys inside form controls / contenteditable.
      const typingEl = e.target || document.activeElement;
      if (isTypingTarget(typingEl)) return;
      // Desktop convenience: H toggles hint drawer; Enter confirms Splash or Next puzzle.
      if ((e.key === "h" || e.key === "H") && isOverlayOpen("#hintDrawer")) {
        e.preventDefault();
        closeHintDrawer();
        return;
      }
      if (e.key === "Enter") {
        const snap = navSnapshot();
        const otherOpen = (allowKey) => Object.entries(snap).some(([k, v]) => v && k !== "inPlay" && k !== allowKey);
        if (snap.splashVisible && !otherOpen("splashVisible")) {
          e.preventDefault();
          queueCoverPlay();
          return;
        }
        if (snap.winOverlay && !otherOpen("winOverlay")) {
          e.preventDefault();
          const nextBtn = $("#btnNextLevel");
          if (nextBtn) nextBtn.click();
          return;
        }
      }
      // QA-B3: any open overlay/dialog must not drive the board underneath.
      // Escape is handled by a dedicated listener (handleBackPress).
      if (isBlockingOverlayOpen()) return;

      const map = {
        ArrowUp: "N", w: "N", W: "N",
        ArrowDown: "S", s: "S", S: "S",
        ArrowLeft: "W", a: "W", A: "W",
        ArrowRight: "E", d: "E", D: "E",
      };
      if (map[e.key]) { e.preventDefault(); requestMove(map[e.key]); }
      else if (e.key === "Tab") {
        // Only intercept Tab while actively playing a multi-hero board with no overlays
        // (cover / star chart / dialogs keep normal a11y focus traversal).
        const snap = navSnapshot();
        const playOk = !!(snap.inPlay && !snap.splashVisible && !snap.starChart);
        if (playOk && heroCount(state) > 1) {
          e.preventDefault();
          apply("SwapActiveHero");
        }
      }
      else if (e.key === " ") { e.preventDefault(); apply("Wait"); }
      else if (e.key === "e" || e.key === "E") apply("ActivateMirror");
      else if (e.key === "z" || e.key === "Z" || e.key === "u" || e.key === "U" || e.key === "Backspace") {
        if (e.key === "Backspace") e.preventDefault();
        doUndo();
      }
      else if (e.key === "h" || e.key === "H") {
        const snap = navSnapshot();
        if (snap.inPlay && !snap.splashVisible && !snap.starChart && !snap.winOverlay) {
          e.preventDefault();
          showLevelWhisper(currentId);
          openHintDrawer();
        }
      }
      else if (e.key === "r" || e.key === "R") {
        if (e.repeat) return;
        e.preventDefault();
        beginResetHold("keyboard");
      }
      else if (e.key === "m" || e.key === "M") AudioFX.toggleMute();
    });
    window.addEventListener("keyup", (e) => {
      if ((e.key === "r" || e.key === "R") && resetHold.source === "keyboard") cancelResetHold();
    });

    let pointers = new Map();
    let swipeOrigin = null;
    canvas.addEventListener("pointerdown", (e) => {
      hideNarrativeBubble();
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) swipeOrigin = { x: e.clientX, y: e.clientY, t: Date.now() };
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    canvas.addEventListener("pointerup", (e) => {
      const start = swipeOrigin;
      pointers.delete(e.pointerId);
      if (pointers.size === 0 && start) {
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        const dist = Math.hypot(dx, dy);
        // M3-QA-2: only ≥28px swipes move. <28px (incl. <15px taps) never mis-step.
        // Mouse desktop may still click-to-pathfind; touch/pen must not.
        if (dist >= SWIPE_MIN) {
          if (Math.abs(dx) > Math.abs(dy)) requestMove(dx > 0 ? "E" : "W");
          else requestMove(dy > 0 ? "S" : "N");
        } else if (
          e.pointerType === "mouse" &&
          dist < 8 &&
          Date.now() - start.t < 400
        ) {
          const rect = canvas.getBoundingClientRect();
          const x = Math.floor(((e.clientX - rect.left) * canvas.width / rect.width / cam.scale - ISLAND.left) / cell);
          const y = Math.floor(((e.clientY - rect.top) * canvas.height / rect.height / cam.scale - ISLAND.top) / cell);
          const stepTok = pathfindStep(x, y);
          if (stepTok) requestMove(stepTok);
        }
        swipeOrigin = null;
      }
    });
    canvas.addEventListener("pointercancel", () => {
      pointers.clear();
      swipeOrigin = null;
    });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      cam.scale *= e.deltaY > 0 ? 0.92 : 1.08;
      cam.scale = Math.min(2.4, Math.max(0.35, cam.scale));
      wakeBoard("camera");
      draw();
    }, { passive: false });
    canvas.addEventListener("pointerdown", () => wakeBoard("input"), { passive: true });
  }


  function showGamepadToast(showGuide) {
    const el = $("#gamepadToast");
    if (!el) return;
    I18n.applyDom(el);
    el.hidden = !showGuide;
    if (gamepadToastTimer) clearTimeout(gamepadToastTimer);
    if (showGuide) {
      gamepadToastTimer = setTimeout(() => {
        el.hidden = true;
        wakeBoard("ui");
      }, 5200);
    }
    wakeBoard("ui");
  }

  function closeGamepadToast() {
    const el = $("#gamepadToast");
    if (el) el.hidden = true;
    if (gamepadToastTimer) {
      clearTimeout(gamepadToastTimer);
      gamepadToastTimer = 0;
    }
  }

  function focusableOverlayControls() {
    const top = dialogFocusStack[dialogFocusStack.length - 1];
    let root = top && top.el && top.el.isConnected ? top.el : null;
    if (root) {
      const phase = root.dataset.overlayPhase || "";
      if (phase === "exit" || phase === "hidden") root = null;
    }
    if (!root) {
      const splash = $("#splash");
      if (splash && !splash.hidden) root = splash;
    }
    if (!root) return [];
    return [...root.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")]
      .filter((el) => !el.disabled && el.offsetParent !== null);
  }

  function moveOverlayFocus(dir) {
    const list = focusableOverlayControls();
    if (!list.length) return;
    gamepadFocusIndex = Math.max(0, Math.min(list.length - 1, gamepadFocusIndex));
    const delta = dir === "E" || dir === "S" ? 1 : -1;
    gamepadFocusIndex = (gamepadFocusIndex + delta + list.length) % list.length;
    list[gamepadFocusIndex].focus();
  }

  function cycleZoneTab(delta) {
    const tabs = [...document.querySelectorAll("#zoneTabs .touch-target, #codex .zone-tab")];
    if (!tabs.length) return;
    let idx = tabs.findIndex((t) => t.classList.contains("active") || t.getAttribute("aria-selected") === "true");
    if (idx < 0) idx = 0;
    idx = (idx + delta + tabs.length) % tabs.length;
    tabs[idx].click();
  }

  function handleGamepadAction(action) {
    wakeBoard("input");
    const overlayOpen = (() => {
      const s = navSnapshot();
      return Object.entries(s).some(([k, v]) => v && k !== "inPlay");
    })();

    if (action.startsWith("move-")) {
      const dir = action.slice(5).toUpperCase();
      requestMove(dir);
      return;
    }
    if (action.startsWith("focus-")) {
      moveOverlayFocus(action.slice(6).toUpperCase());
      return;
    }
    if (action === "confirm") {
      if (overlayOpen) {
        const list = focusableOverlayControls();
        const active = document.activeElement;
        if (active && list.includes(active)) active.click();
        else if (list[0]) list[0].click();
      }
      return;
    }
    if (action === "back") {
      if (overlayOpen) handleBackPress();
      else doUndo();
      return;
    }
    if (action === "special") {
      if ($("#btnContext") && !$("#btnContext").hidden) $("#btnContext").click();
      else if (heroCount(state) > 1) apply("SwapActiveHero");
      return;
    }
    if (action === "special-alt") {
      const alt = $("#btnContextAlt");
      if (alt && !alt.hidden) alt.click();
      return;
    }
    if (action === "hint") {
      const btn = $("#btnHint");
      if (btn) btn.click();
      return;
    }
    if (action === "shoulder-l") {
      cycleZoneTab(-1);
      return;
    }
    if (action === "shoulder-r") {
      if (overlayOpen) cycleZoneTab(1);
      else beginResetHold("pointer");
      setTimeout(() => cancelResetHold(), RESET_HOLD_MS + 40);
      return;
    }
    if (action === "menu") {
      const chart = $("#starChart");
      if (chart && overlayLogicallyOpen(chart, { mode: "class" })) handleBackPress();
      else {
        const btn = $("#btnStarChart") || $("#btnSplashChart");
        if (btn) btn.click();
      }
    }
  }

  function syncLocaleButtons() {
    const cur = I18n.getLocale();
    document.querySelectorAll(".locale-btn[data-locale]").forEach((btn) => {
      const on = btn.getAttribute("data-locale") === cur;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function measureGlyphTextWidth(el) {
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const w = range.getBoundingClientRect().width;
      range.detach?.();
      if (w > 0) return w;
    } catch (_) {}
    return el.scrollWidth;
  }

  function fitSealGlyphs() {
    ["#btnHint .wood-seal-glyph", "#btnCodex .wood-seal-glyph"].forEach((sel) => {
      const el = document.querySelector(sel);
      if (!el) return;
      el.style.fontSize = "";
      el.style.transform = "";
      el.style.width = "auto";
      el.style.maxWidth = "90%";
      el.style.padding = "0";
      el.style.whiteSpace = "nowrap";
      const parent = el.parentElement;
      if (!parent) return;
      // Inscribe text in the brass circle (diameter ≈ clientWidth).
      const max = Math.max(10, parent.clientWidth * 0.72);
      let size = parseFloat(getComputedStyle(el).fontSize) || 10;
      for (let i = 0; i < 28 && measureGlyphTextWidth(el) > max && size > 5; i++) {
        size -= 0.35;
        el.style.fontSize = size + "px";
      }
      const tw = measureGlyphTextWidth(el);
      if (tw > max) {
        const scale = Math.max(0.68, max / tw);
        el.style.transform = "scale(" + scale.toFixed(3) + ")";
        el.style.transformOrigin = "center center";
      }
    });
  }

  function repaintNarrativeForLocale() {
    const el = $("#narrativeBubble");
    const wasVisible = !!(el && !el.hidden);
    const kind = lastNarrativeKind;
    hideNarrativeBubble();
    if (!wasVisible && !kind) return;
    if (!currentId) return;
    const sector = Narrative.sectorIdFromLevel(currentId);
    const worldCopy = sector === "hidden"
      ? Narrative.localizeWorld("hidden")
      : Narrative.worldCopy(world);
    if (kind === "sector") {
      showNarrativeBubble({
        speaker: worldCopy.name,
        text: worldCopy.enter,
        portraitKey: null,
        kind: "sector",
      });
      return;
    }
    if (kind === "clear") {
      showNarrativeBubble({
        speaker: worldCopy.name,
        text: worldCopy.clear,
        kind: "clear",
      });
      return;
    }
    const copy = Narrative.levelCopy(currentId);
    if (copy && copy.whisper) {
      showNarrativeBubble({ speaker: copy.speaker, text: deviceWhisper(currentId, copy.whisper), kind: "whisper" });
    }
  }

  function refreshLocalizedUI() {
    I18n.applyDocument(document);
    syncLocaleButtons();
    refreshSplashCta();
    try { updateHud(); } catch (_) {}
    try { fitSealGlyphs(); } catch (_) {}
    try { repaintNarrativeForLocale(); } catch (_) {}
    try { repaintBannerForLocale(); } catch (_) {}
    try {
      // Always rebuild zone-tab labels so a later chart open is not stale after locale switch.
      renderStarChart();
    } catch (_) {}
    try {
      if ($("#codex")?.classList.contains("open")) renderCodex();
    } catch (_) {}
    try {
      if ($("#dailyOverlay") && !$("#dailyOverlay").hidden) renderDailyOverlay();
    } catch (_) {}
    try {
      if ($("#prologue")?.classList.contains("open")) paintProloguePage();
    } catch (_) {}
    try {
      if ($("#ceremony")?.classList.contains("open") && ceremonyDomainId) paintCeremony(ceremonyDomainId, false);
    } catch (_) {}
    try {
      if ($("#ending")?.classList.contains("open")) {
        const title = $("#endingTitle");
        const lead = $("#endingLead");
        const body = $("#endingBody");
        const ending = localizeEndingCard();
        if (title) title.textContent = ending.title;
        if (lead) lead.textContent = ending.lead;
        if (body) body.textContent = ending.body;
      }
    } catch (_) {}
    try { updateContextButton(); } catch (_) {}
    try { syncSwipeCoach(); } catch (_) {}
    try {
      if ($("#winOverlay") && !$("#winOverlay").hidden) paintClearInsight();
    } catch (_) {}
    try {
      // F-I6-01: while hint stays open, refresh top whisper + revealed tiers in the new locale.
      // refreshHintDrawer already uses deviceWhisper and respects hintMaxRevealed.
      if (hintActive || ($("#hintDrawer") && !$("#hintDrawer").hidden)) {
        const whisperEl = $("#hintLevelWhisper");
        const copy = Narrative.levelCopy(currentId);
        if (whisperEl) {
          if (copy && copy.whisper) {
            whisperEl.hidden = false;
            whisperEl.textContent = deviceWhisper(currentId, copy.whisper);
          } else {
            whisperEl.hidden = true;
            whisperEl.textContent = "";
          }
        }
        refreshHintDrawer();
      }
    } catch (_) {}
    wakeBoard("ui");
  }

  function setAppLocale(locale) {
    I18n.setLocale(locale);
    refreshLocalizedUI();
    return I18n.getLocale();
  }

  function loop(t, mode) {
    animT = t;
    syncBoardBusyFlags();
    // Idle mode freezes the last frame (no redraw) unless a wake forced a draw.
    if (mode === "idle") return;
    draw();
  }

  function startSplashDust() {
    const c = $("#splashDust");
    if (!c) return;
    const dctx = c.getContext("2d");
    const stars = [];
    const resize = () => {
      const r = c.parentElement.getBoundingClientRect();
      c.width = Math.max(1, Math.floor(r.width));
      c.height = Math.max(1, Math.floor(r.height));
      if (!stars.length) {
        const n = Math.min(90, Math.floor((c.width * c.height) / 14000));
        for (let i = 0; i < n; i++) {
          stars.push({
            x: Math.random() * c.width,
            y: Math.random() * c.height,
            r: 0.4 + Math.random() * 1.4,
            a: 0.15 + Math.random() * 0.55,
            vx: (Math.random() - 0.5) * 0.12,
            vy: -0.02 - Math.random() * 0.08,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
    };
    resize();
    window.addEventListener("resize", resize);
    let frame = 0;
    const visible = () => !$("#splash").hidden && !document.hidden && !still();
    const tick = (t) => {
      frame = 0;
      if (!visible()) return;
      dctx.clearRect(0, 0, c.width, c.height);
      stars.forEach((s) => {
        s.x += s.vx;
        s.y += s.vy;
        if (s.y < -4) { s.y = c.height + 4; s.x = Math.random() * c.width; }
        if (s.x < -4) s.x = c.width + 4;
        if (s.x > c.width + 4) s.x = -4;
        const tw = 0.55 + 0.45 * Math.sin(t * 0.002 + s.phase);
        dctx.beginPath();
        dctx.fillStyle = `rgba(255, 210, 140, ${s.a * tw})`;
        dctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        dctx.fill();
      });
      frame = requestAnimationFrame(tick);
    };
    syncSplashDust = () => {
      if (visible() && !frame) frame = requestAnimationFrame(tick);
      else if (!visible()) { cancelAnimationFrame(frame); frame = 0; dctx.clearRect(0, 0, c.width, c.height); }
    };
    new MutationObserver(syncSplashDust).observe($("#splash"), { attributes: true, attributeFilter: ["hidden"] });
    syncSplashDust();
  }

  async function main() {
    bindCoverPlay();
    watchNarrativeCover();
    await PortalSDK.init({
      onAudioSuspend: (reason, on) => {
        AudioDirector.setSystemSuspended(reason, on);
        // PortalSDK raises adInFlight before this callback and clears it
        // before the matching unsuspend. wake() is not a busy owner: while
        // the ad is in flight shouldSleep cancels queued frames; when the
        // await ends, the same wake resumes them.
        if (reason === "ad") renderGov.wake("ad");
      },
    });
    I18n.init({ portalMode: PortalSDK.isPortal() });
    applyPortalChrome();
    reducedMotion = readReducedMotion();
    syncReducedMotionUI();
    I18n.onChange(() => refreshLocalizedUI());
    refreshLocalizedUI();
    window.addEventListener("resize", () => {
      try { fitSealGlyphs(); } catch (_) {}
    });
    requestAnimationFrame(() => {
      try { fitSealGlyphs(); } catch (_) {}
    });
    await AssetLoader.init();
    await loadM7Index();
    applyPlayBackground();
    AudioDirector.init(AssetLoader);
    AudioFX.setScene("cover");
    if (DEBUG_MODE) {
      const eng = $("#engineMode");
      if (eng) eng.textContent = "WASM";
    }
    refreshSplashCta();
    syncPrivacyPolicyLink();
    bindControls();
    bindLocaleButtons();
    const gpClose = $("#btnGamepadToastClose");
    if (gpClose) gpClose.onclick = () => closeGamepadToast();
    gamepadCtl.startListening(window);
    startSplashDust();
    const skipPrivacy = (() => {
      if (PortalSDK.isPortal()) return true;
      try { return new URLSearchParams(location.search).get("skip_privacy") === "1"; }
      catch (_) { return false; }
    })();
    if (PortalSDK.isPortal() && !hasPrivacyAck()) {
      setPrivacyAck();
    }
    if (!skipPrivacy && !hasPrivacyAck()) {
      openPrivacyConsent();
    } else if (!skipPrivacy) {
      // Returning player with privacy already acked — still offer unread prologue once.
      maybeOfferPrologue();
    }
    const stage = $("#starStage");
    if (stage && typeof ResizeObserver !== "undefined") {
      let roTimer = 0;
      new ResizeObserver(() => {
        if (!overlayLogicallyOpen($("#starChart"), { mode: "class" })) return;
        clearTimeout(roTimer);
        roTimer = setTimeout(() => renderStarChart(), 40);
      }).observe(stage);
    }
    hiddenPreviewUnlocked = readHiddenPreviewFlag();
    await bootWasm();
    // Warm-load recommended level under the splash so "开始探索" enters instantly.
    await loadLevel(nextRecommendedId());
    coverWarmupDone = true;
    PortalSDK.loadingFinished();
    if (coverPlayQueued) await beginCoverPlay();
    if (!PortalSDK.isPortal() && !IS_CURATED_DEMO && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
    historyBridge.beginSession();
    historyBridge.pushLayer("root");
    window.addEventListener("popstate", (ev) => {
      historyBridge.onPopState(ev, handleBackPress);
    });
    window.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        handleBackPress();
      }
    });
    document.addEventListener("visibilitychange", () => {
      AudioDirector.setSystemSuspended("visibility", !!document.hidden);
      syncPortalGameplay();
      wakeBoard("visibility");
      syncSplashDust();
    });
    systemMotion.addEventListener("change", () => { reducedMotion = readReducedMotion(); syncReducedMotionUI(); });
    navigator.connection?.addEventListener("change", syncReducedMotionUI);
    const powerToggle = $("#lowPowerToggle");
    powerToggle.checked = lowPower;
    powerToggle.addEventListener("change", () => {
      lowPower = powerToggle.checked;
      try { localStorage.setItem("astral_low_power_v1", lowPower ? "1" : "0"); } catch (_) {}
      syncReducedMotionUI();
    });
    (async () => {
      try {
        const Cap = window.Capacitor;
        if (!Cap) return;
        let App = Cap.Plugins && Cap.Plugins.App;
        if (!App) {
          try {
            const mod = await import("@capacitor/app");
            App = mod.App;
          } catch (_) {
            return;
          }
        }
        if (App && typeof App.addListener === "function") {
          App.addListener("backButton", () => {
            handleBackPress();
          });
        }
      } catch (_) {}
    })();
    renderGov.start(loop);
    bindHiddenInert();
    window.addEventListener("resize", () => {
      fitCamera();
      wakeBoard("camera");
      draw();
    });
    // Keep the cover up unless an early tap already asked to enter.
    if (!splashDismissed && !coverPlayQueued) {
      const splash = $("#splash");
      if (splash) splash.hidden = false;
    }
  }

  // Read-only test/screenshot hooks (preview/hints stay pure; applyToken uses live WASM for demos).
  window.__ASTRAL_PORTAL_SDK__ = PortalSDK;
  window.__ASTRAL_M1__ = {
    CausalPreview,
    HintEngine,
    getState: () => state,
    getLevelMeta: () => levelMeta,
    getInputHistory: () => inputHistory.slice(),
    getHintsUsed: () => hintsUsedThisAttempt,
    getHintMaxRevealed: () => hintMaxRevealed,
    openHintDrawer,
    closeHintDrawer,
    narrativeHold: () => ({
      paused: bubblePaused,
      remainMs: Math.round(bubbleRemainMs),
      kind: lastNarrativeKind,
    }),
    revealHintTier,
    refreshHintDrawer,
    loadProgress,
    saveProgress,
    renderStarChart,
    openStarChart,
    closeStarChart,
    loadLevel: (id) => loadLevel(id),
    applyToken: (t) => apply(t, { silent: true }),
    currentId: () => currentId,
    hiddenWorldUnlocked,
    hiddenAccessOpen,
    baseClearedCount,
    hiddenClearedCount,
    setHiddenPreview: (on) => {
      hiddenPreviewUnlocked = !!on;
      writeHiddenPreviewFlag(hiddenPreviewUnlocked);
      renderStarChart();
    },
    openHiddenChart: () => {
      hiddenPreviewUnlocked = true;
      writeHiddenPreviewFlag(true);
      chartZone = "hidden";
      void returnToStarChart();
      renderStarChart();
    },
  };
  window.__ASTRAL_M4__ = {
    HIDDEN_LEVEL_IDS,
    SECTOR_GATE_IDS,
    hiddenWorldUnlocked,
    hiddenAccessOpen,
    openHiddenChart: () => window.__ASTRAL_M1__.openHiddenChart(),
  };
  window.__ASTRAL_M3__ = {
    StarRating,
    ShortCode,
    LevelEditor,
    ReplayViewer,
    replayCtrl,
    openEditor,
    closeEditor,
    openShortcodeModal,
    closeShortcodeModal,
    openReplayFromClear,
    openReplayForLevel,
    runEditorVerify,
    loadLevelFromObject,
    getModule: () => Module,
    getLevelJson: () => levelJson,
    getLastClearPatch: () => lastClearPatch,
    setEditorDraft: (lv) => {
      editorDraft = LevelEditor.cloneLevel(lv);
      editorHistory.reset(editorDraft);
      drawEditorCanvas();
    },
    getEditorDraft: () => LevelEditor.cloneLevel(editorDraft),
    drawEditorCanvas,
    editorUndo,
    editorRedo,
    openBuiltinDrawer,
    closeBuiltinDrawer,
    hideSplash: () => {
      const s = $("#splash");
      if (s) s.hidden = true;
      splashDismissed = true;
    },
    isCoverWarm: () => coverWarmupDone,
    coverPlayQueued: () => coverPlayQueued,
  };
  window.__ASTRAL_M2__ = {
    AudioDirector,
    openAudioPanel: () => {
      const panel = $("#audioPanel");
      const backdrop = $("#audioPanelBackdrop");
      const btn = $("#btnMute");
      if (!panel) return;
      presentOverlay(panel, "class");
      if (backdrop) presentOverlay(backdrop, "hidden");
      if (btn) btn.setAttribute("aria-expanded", "true");
      historyBridge.pushLayer("audioPanel");
      activateDialogFocus(panel);
      wakeBoard("ui");
      AudioDirector.syncUI();
    },
    closeAudioPanel: () => {
      const panel = $("#audioPanel");
      const backdrop = $("#audioPanelBackdrop");
      const btn = $("#btnMute");
      if (panel) dismissOverlay(panel, "class");
      if (backdrop) {
        overlayMotion.close(backdrop, { mode: "hidden" });
        backdrop.classList.remove("open");
      }
      if (btn) btn.setAttribute("aria-expanded", "false");
      wakeBoard("ui");
    },
    syncAdaptiveBgm,
    hideSplash,
    sceneFromWorld: (w, o) => AudioDirector.sceneFromWorld(w, o),
    getAudio: () => ({
      muted: AudioDirector.muted,
      bgmVolume: AudioDirector.bgmVolume,
      sfxVolume: AudioDirector.sfxVolume,
      trackId: AudioDirector.trackId,
      scene: AudioDirector.scene,
    }),
  };

  window.__ASTRAL_PR_A__ = {
    decideBack,
    navSnapshot,
    handleBackPress,
    openExitConfirm,
    closeExitConfirm,
    confirmExitAction,
    getLastBackDecision: () => lastBackDecision,
    renderGov,
    wakeBoard,
    syncBoardBusyFlags,
    getPowerMetrics: () => renderGov.getMetrics(),
    getStepCount: () => stepCount,
    getStateHash: () => (state && state.hash) || (Module && Module.currentHash && Module.currentHash()) || "",
    getReducedMotion: () => !!reducedMotion,
    setReducedMotion,
    motionFxProbe,
    activateDialogFocus,
    deactivateDialogFocus,
    releaseAllDialogFocus,
    getDialogFocusTop: () => {
      const top = dialogFocusStack[dialogFocusStack.length - 1];
      return top && top.el ? (top.el.id || top.el.getAttribute("role") || "") : "";
    },
    /** Arm transient FX so QA can assert reduced-motion suppression. */
    armMotionFxForQa({ shakeMs, mirrorMs, winBloomMs } = {}) {
      if (shakeMs) shake = { t0: performance.now(), dur: shakeMs };
      if (mirrorMs) mirrorFlashUntil = performance.now() + mirrorMs;
      if (winBloomMs) winBloomUntil = performance.now() + winBloomMs;
      return motionFxProbe();
    },
    /** Test helper: strip transient FX so idle governor can settle. */
    forceQuietBoard() {
      heroAction.clear();
      juice.clear();
      shake = null;
      rejectFlash = null;
      mirrorFlashUntil = 0;
      winBloomUntil = 0;
      dustPuffs.length = 0;
      snapMotion();
      hintActive = false;
      hideNarrativeBubble();
      hideWin();
      pendingPostClearFlow = false;
      closePrologue({ skipped: true });
      closeCeremony({ skipped: true });
      closeEnding({ skipped: true });
      closeCodex();
      [
        "motion", "juice", "dust", "shake", "mirror", "winBloom", "reject",
        "resetHold", "replay", "hintPreview", "narrative", "input", "ui", "camera", "visibility",
        "prologue", "ceremony", "ending",
      ].forEach((k) => renderGov.clearBusy(k));
      syncBoardBusyFlags();
    },
  };

  window.__ASTRAL_PR_B__ = {
    PrbCodex,
    openPrologue,
    closePrologue,
    openCeremony,
    closeCeremony,
    openEnding,
    closeEnding,
    openCodex,
    closeCodex,
    renderCodex,
    getFlags: () => Object.assign({}, narrativeFlags, {
      ceremonies: Object.assign({}, narrativeFlags.ceremonies),
    }),
    setFlags: (patch) => {
      narrativeFlags = Object.assign({}, narrativeFlags, patch || {});
      if (patch && patch.ceremonies) {
        narrativeFlags.ceremonies = Object.assign({}, patch.ceremonies);
      }
      persistNarrativeFlags();
      return narrativeFlags;
    },
    evalContext,
    evaluateLore: () => evaluateLore(evalContext()),
    evaluateAchievements: () => evaluateAchievements(evalContext()),
    maybeTriggerNarrativeAfterClear,
    DOMAIN_MAP,
    PROLOGUE_PAGES,
    DOMAIN_CEREMONIES,
    ENDING_CARD,
  };

  window.__ASTRAL_PR_C__ = {
    ShareCard,
    DailyChallenge,
    BUILTIN_CHALLENGES,
    findBuiltin,
    openDailyOverlay,
    closeDailyOverlay,
    playDailyChallenge,
    renderDailyOverlay,
    openShareCardPreview,
    closeShareCardPreview,
    exportShareCard,
    buildSharePayloadFromClear,
    openBuiltinDrawer,
    closeBuiltinDrawer,
    getDailyPlayingDate: () => dailyPlayingDate,
    setDailyPlayingDate: (d) => { dailyPlayingDate = d || null; },
    getEditorHistory: () => ({
      canUndo: editorHistory.canUndo(),
      canRedo: editorHistory.canRedo(),
      depth: editorHistory.depth(),
      size: editorHistory.size(),
    }),
  };

  function qaShowLevelWhisper(levelId) {
    const id = levelId || currentId;
    if (!id) return false;
    const copy = Narrative.levelCopy(id);
    if (copy && copy.whisper) {
      showNarrativeBubble({ speaker: copy.speaker, text: deviceWhisper(id, copy.whisper), kind: "whisper" });
      return true;
    }
    const sector = Narrative.sectorIdFromLevel(id);
    const worldCopy = sector === "hidden"
      ? Narrative.localizeWorld("hidden")
      : Narrative.worldCopy(world);
    showNarrativeBubble({
      speaker: worldCopy.name,
      text: worldCopy.enter,
      portraitKey: null,
      kind: "sector",
    });
    return true;
  }

  window.__ASTRAL_Q3__ = {
    isPrimaryTouch,
    isDesktopPointer,
    north01GuideKey,
    fitCamera,
    syncShellCovered,
    syncAriaHiddenInert,
    openCodex,
    closeCodex,
    openAbout,
    closeAbout,
    openPrologue,
    closePrologue,
    showWin,
    hideWin,
    campaignLabel,
    buildSharePayloadFromClear,
  };

  window.__ASTRAL_Q2__ = {
    IS_CURATED_DEMO,
    requestMove,
    getMoveBuffer: () => moveBuffer,
    moveLockArmed: () => moveLockArmed,
    moveAnimPending,
    cancelMoveLock,
    getAppliedMoves: () => appliedMoves.slice(),
    starNodeLabel,
    levelIds: () => LEVEL_IDS.slice(),
    doReset,
    doUndo,
    pullCoachShown: () => pullCoachShown,
    hintsUsed: () => hintsUsedThisAttempt,
    still: () => still(),
    bootLocale: () => document.documentElement.getAttribute("data-boot-locale"),
    bootReady: () => document.documentElement.getAttribute("data-astral-boot"),
  };

  window.__ASTRAL_PR_F__ = {
    I18n,
    LOCALE_IDS,
    LOCALE_STORAGE_KEY,
    setAppLocale,
    refreshLocalizedUI,
    fitSealGlyphs,
    qaShowLevelWhisper,
    getLocale: () => I18n.getLocale(),
    gamepad: gamepadCtl,
    handleGamepadAction,
    showGamepadToast,
    closeGamepadToast,
    createGamepadController,
    isEngineReady: () => !!(Module && typeof Module.applyToken === "function"),
  };

  window.__ASTRAL_PR_D__ = {
    AnonDiag,
    DIAG_KEY,
    APP_VERSION,
    loadDiagStats,
    saveDiagStats,
    bumpDiag,
    buildAnonDiagSummary,
    refreshAnonDiagPreview,
    copyAnonDiagSummary,
    openAbout,
    playHarmonyOverlay: (opts) => AudioFX.playHarmonyOverlay(opts),
    HARMONY_SFX: AudioDirector.HARMONY_SFX,
  };

  main().catch((err) => {
    console.error(err);
    showBanner(I18n.t("ui.banner.bootFail", { error: err.message }), undefined, { key: "ui.banner.bootFail", vars: { error: err.message } });
  });
})();
