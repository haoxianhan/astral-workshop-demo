/**
 * Wave 4 — Unified H5 Portal SDK adapter (none / poki / crazygames / itch).
 * Safe offline default ("none"): zero network calls, zero behavioral change for
 * TapTap / standalone / Capacitor builds.
 * In portal builds, bridges lifecycle, audio mute-on-ad, midgame breaks, and
 * rewarded hint breaks with strict Poki & CrazyGames QA invariants.
 */

export const PORTAL_PLATFORMS = Object.freeze(["none", "poki", "crazygames", "itch"]);
export const DEFAULT_COMMERCIAL_COOLDOWN_MS = 180_000;
export const DEFAULT_COMMERCIAL_MIN_CLEARS = 3;

function normalizePlatform(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "poki" || s === "crazygames" || s === "itch") return s;
  return "none";
}

function withTimeout(promise, ms, fallbackVal) {
  let timer = 0;
  return Promise.race([
    Promise.resolve(promise).catch(() => fallbackVal),
    new Promise((resolve) => {
      timer = setTimeout(() => resolve(fallbackVal), ms);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * Create a PortalSDK instance bound to a host global object (window in browser, mock in tests).
 * @param {{ win?: any, now?: () => number, commercialCooldownMs?: number, commercialMinClears?: number }} [opts]
 */
export function createPortalSDK(opts = {}) {
  const getWin = () => opts.win ?? (typeof window !== "undefined" ? window : null);
  const nowFn = typeof opts.now === "function" ? opts.now : () => Date.now();
  const commercialCooldownMs = opts.commercialCooldownMs ?? DEFAULT_COMMERCIAL_COOLDOWN_MS;
  const commercialMinClears = opts.commercialMinClears ?? DEFAULT_COMMERCIAL_MIN_CLEARS;

  let initialized = false;
  let sdkReady = false;
  let loadingDone = false;
  let gameplayActive = false;
  let adInFlight = false;
  let clearsCount = 0;
  let lastCommercialAt = 0;
  /** @type {(reason: string, suspended: boolean) => void} */
  let audioSuspendCb = () => {};

  function detectPlatform() {
    const w = getWin();
    if (!w) return "none";
    if (w.__ASTRAL_PORTAL__) return normalizePlatform(w.__ASTRAL_PORTAL__);
    try {
      const search = w.location && typeof w.location.search === "string" ? w.location.search : "";
      if (search) {
        const q = new URLSearchParams(search).get("portal");
        if (q) return normalizePlatform(q);
      }
    } catch (_) {}
    return "none";
  }

  function isPortal() {
    return detectPlatform() !== "none";
  }

  function hasAds() {
    const p = detectPlatform();
    return p === "poki" || p === "crazygames";
  }

  function setAudioSuspended(on) {
    try {
      audioSuspendCb("ad", !!on);
    } catch (_) {}
  }

  async function init(cfg = {}) {
    if (cfg && typeof cfg.onAudioSuspend === "function") {
      audioSuspendCb = cfg.onAudioSuspend;
    }
    const platform = detectPlatform();
    if (initialized) return { platform, ready: sdkReady };
    initialized = true;
    const w = getWin();

    if (platform === "poki") {
      const sdk = w && w.PokiSDK;
      if (sdk && typeof sdk.init === "function") {
        const ok = await withTimeout(
          sdk.init().then(() => true).catch(() => false),
          4000,
          false,
        );
        sdkReady = !!ok;
      } else {
        sdkReady = false;
      }
      return { platform, ready: sdkReady };
    }

    if (platform === "crazygames") {
      const sdk = w && w.CrazyGames && w.CrazyGames.SDK;
      if (sdk && typeof sdk.init === "function") {
        const ok = await withTimeout(
          sdk.init().then(() => true).catch(() => false),
          4000,
          false,
        );
        sdkReady = !!ok;
        try {
          sdk.game && typeof sdk.game.loadingStart === "function" && sdk.game.loadingStart();
        } catch (_) {}
      } else {
        sdkReady = false;
      }
      return { platform, ready: sdkReady };
    }

    sdkReady = platform === "itch";
    return { platform, ready: sdkReady };
  }

  function loadingFinished() {
    if (loadingDone) return;
    loadingDone = true;
    const platform = detectPlatform();
    const w = getWin();
    if (platform === "poki") {
      try {
        w && w.PokiSDK && typeof w.PokiSDK.gameLoadingFinished === "function" && w.PokiSDK.gameLoadingFinished();
      } catch (_) {}
    } else if (platform === "crazygames") {
      try {
        const g = w && w.CrazyGames && w.CrazyGames.SDK && w.CrazyGames.SDK.game;
        g && typeof g.loadingStop === "function" && g.loadingStop();
      } catch (_) {}
    }
  }

  function gameplayStart() {
    if (gameplayActive || adInFlight) return false;
    gameplayActive = true;
    const platform = detectPlatform();
    const w = getWin();
    if (platform === "poki") {
      try {
        w && w.PokiSDK && typeof w.PokiSDK.gameplayStart === "function" && w.PokiSDK.gameplayStart();
      } catch (_) {}
    } else if (platform === "crazygames") {
      try {
        const g = w && w.CrazyGames && w.CrazyGames.SDK && w.CrazyGames.SDK.game;
        g && typeof g.gameplayStart === "function" && g.gameplayStart();
      } catch (_) {}
    }
    return true;
  }

  function gameplayStop() {
    if (!gameplayActive) return false;
    gameplayActive = false;
    const platform = detectPlatform();
    const w = getWin();
    if (platform === "poki") {
      try {
        w && w.PokiSDK && typeof w.PokiSDK.gameplayStop === "function" && w.PokiSDK.gameplayStop();
      } catch (_) {}
    } else if (platform === "crazygames") {
      try {
        const g = w && w.CrazyGames && w.CrazyGames.SDK && w.CrazyGames.SDK.game;
        g && typeof g.gameplayStop === "function" && g.gameplayStop();
      } catch (_) {}
    }
    return true;
  }

  function happyTime() {
    const platform = detectPlatform();
    const w = getWin();
    if (platform === "crazygames") {
      try {
        const g = w && w.CrazyGames && w.CrazyGames.SDK && w.CrazyGames.SDK.game;
        g && typeof g.happytime === "function" && g.happytime();
      } catch (_) {}
    }
  }

  function recordLevelClear() {
    clearsCount += 1;
    return clearsCount;
  }

  function canRequestCommercialBreak(now = nowFn()) {
    if (!hasAds() || adInFlight) return false;
    if (clearsCount < commercialMinClears) return false;
    if (lastCommercialAt > 0 && now - lastCommercialAt < commercialCooldownMs) return false;
    return true;
  }

  async function requestCommercialBreak(callOpts = {}) {
    const now = callOpts.now ?? nowFn();
    const force = !!callOpts.force;
    if (!hasAds()) return { shown: false, reason: "no_ads" };
    if (adInFlight) return { shown: false, reason: "busy" };
    if (!force && !canRequestCommercialBreak(now)) {
      return { shown: false, reason: "cooldown" };
    }

    const platform = detectPlatform();
    const w = getWin();
    // Flag before stop/suspend so shouldSleep is true when the audio callback
    // wakes the governor. Clear the flag in finally before unsuspend, still
    // before the caller is allowed to change levels.
    adInFlight = true;
    gameplayStop();
    setAudioSuspended(true);
    try {
      if (platform === "poki") {
        const sdk = w && w.PokiSDK;
        if (!sdk || typeof sdk.commercialBreak !== "function") {
          return { shown: false, reason: "sdk_missing" };
        }
        await withTimeout(
          sdk.commercialBreak(() => setAudioSuspended(true)),
          30_000,
          null,
        );
        lastCommercialAt = now;
        return { shown: true, reason: "completed" };
      }

      if (platform === "crazygames") {
        const adApi = w && w.CrazyGames && w.CrazyGames.SDK && w.CrazyGames.SDK.ad;
        if (!adApi || typeof adApi.requestAd !== "function") {
          return { shown: false, reason: "sdk_missing" };
        }
        const ok = await withTimeout(
          new Promise((resolve) => {
            try {
              adApi.requestAd("midgame", {
                adStarted: () => setAudioSuspended(true),
                adFinished: () => resolve(true),
                adError: () => resolve(false),
              });
            } catch (_) {
              resolve(false);
            }
          }),
          30_000,
          false,
        );
        if (ok) lastCommercialAt = now;
        return { shown: !!ok, reason: ok ? "completed" : "unavailable" };
      }
      return { shown: false, reason: "no_ads" };
    } finally {
      adInFlight = false;
      setAudioSuspended(false);
    }
  }

  async function requestRewardedBreak() {
    if (!hasAds()) {
      return { granted: true, skipped: false, reason: "no_ads" };
    }
    if (adInFlight) {
      return { granted: false, skipped: false, reason: "busy" };
    }

    const platform = detectPlatform();
    const w = getWin();
    // Same order as the commercial break: flag, stop play, suspend audio, then await.
    adInFlight = true;
    gameplayStop();
    setAudioSuspended(true);
    try {
      if (platform === "poki") {
        const sdk = w && w.PokiSDK;
        if (!sdk || typeof sdk.rewardedBreak !== "function") {
          return { granted: false, skipped: false, reason: "unavailable" };
        }
        const res = await withTimeout(
          sdk.rewardedBreak(() => setAudioSuspended(true)),
          60_000,
          false,
        );
        return res
          ? { granted: true, skipped: false, reason: "rewarded" }
          : { granted: false, skipped: true, reason: "dismissed" };
      }

      if (platform === "crazygames") {
        const adApi = w && w.CrazyGames && w.CrazyGames.SDK && w.CrazyGames.SDK.ad;
        if (!adApi || typeof adApi.requestAd !== "function") {
          return { granted: false, skipped: false, reason: "unavailable" };
        }
        const res = await withTimeout(
          new Promise((resolve) => {
            try {
              adApi.requestAd("rewarded", {
                adStarted: () => setAudioSuspended(true),
                adFinished: () => resolve("rewarded"),
                adError: () => resolve("unavailable"),
              });
            } catch (_) {
              resolve("unavailable");
            }
          }),
          60_000,
          "unavailable",
        );
        return res === "rewarded"
          ? { granted: true, skipped: false, reason: "rewarded" }
          : { granted: false, skipped: false, reason: "unavailable" };
      }
      return { granted: true, skipped: false, reason: "no_ads" };
    } finally {
      adInFlight = false;
      setAudioSuspended(false);
    }
  }

  function isAdInFlight() {
    return adInFlight;
  }

  function snapshot() {
    return {
      platform: detectPlatform(),
      isPortal: isPortal(),
      hasAds: hasAds(),
      initialized,
      sdkReady,
      loadingDone,
      gameplayActive,
      adInFlight,
      clearsCount,
      lastCommercialAt,
    };
  }

  return {
    detectPlatform,
    getPlatform: detectPlatform,
    isPortal,
    hasAds,
    init,
    loadingFinished,
    gameplayStart,
    gameplayStop,
    happyTime,
    recordLevelClear,
    canRequestCommercialBreak,
    requestCommercialBreak,
    requestRewardedBreak,
    isAdInFlight,
    snapshot,
  };
}

export const PortalSDK = createPortalSDK();
export default PortalSDK;
