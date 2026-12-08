/**
 * PR-C — offline deterministic Daily Star Chart challenge + streak calendar.
 * Same YYYY-MM-DD → same challenge on every device (hash into a fixed level pool).
 */
import { I18n } from "./i18n.js";

export const DailyChallenge = (() => {
  const STORAGE_KEY = "astral_workshop_daily_v1";
  const DOMAIN_LABEL_KEYS = Object.freeze({
    north: "ui.chart.zoneNorth",
    east: "ui.chart.zoneEast",
    south: "ui.chart.zoneSouth",
    west: "ui.chart.zoneWest",
    seam: "ui.chart.zoneSeam",
    hidden: "ui.chart.zoneHidden",
    custom: "ui.daily.title",
  });
  function domainLabelOf(prop) {
    const key = DOMAIN_LABEL_KEYS[prop];
    return key ? I18n.t(key) : prop;
  }
  const DOMAIN_LABELS = new Proxy({}, {
    get(_target, prop) {
      if (typeof prop !== "string") return undefined;
      if (!(prop in DOMAIN_LABEL_KEYS)) return undefined;
      return domainLabelOf(prop);
    },
    ownKeys() { return Reflect.ownKeys(DOMAIN_LABEL_KEYS); },
    getOwnPropertyDescriptor(_target, prop) {
      if (!(prop in DOMAIN_LABEL_KEYS)) return undefined;
      return { configurable: true, enumerable: true, value: domainLabelOf(prop) };
    },
    has(_target, prop) { return prop in DOMAIN_LABEL_KEYS; },
  });

  /** Campaign pool used for deterministic daily mapping (order is part of the contract). */
  const DEFAULT_POOL = Object.freeze([
    "north_01", "north_02", "north_03", "north_04", "north_05", "north_06", "north_07", "north_08", "north_09",
    "east_01", "east_02", "east_03", "east_04", "east_05", "east_06", "east_07", "east_08",
    "east_09", "east_10", "east_11", "east_12", "east_13", "east_14", "east_15", "east_16", "east_17", "east_18",
    "south_01", "south_02", "south_03", "south_04", "south_05", "south_06",
    "south_07", "south_08", "south_09", "south_10", "south_11", "south_12", "south_13", "south_14",
    "west_01", "west_02", "west_03", "west_04", "west_05", "west_06",
    "west_07", "west_08", "west_09", "west_10", "west_11", "west_12", "west_13", "west_14",
    "hxm_01", "hxm_02", "hxm_03", "hxm_04", "hxm_05", "hxm_06", "hxm_07", "hxm_08", "hxm_09", "hxm_10", "hxm_11",
    "fusion_m2_01", "fusion_m2_02", "fusion_m2_03", "fusion_m2_04", "fusion_m2_05", "fusion_m2_06",
    "fusion_m2_07", "fusion_m2_08", "fusion_m2_09", "fusion_m2_10", "fusion_m2_11", "fusion_m2_12", "fusion_m2_13", "fusion_m2_14",
  ]);

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function localDateKey(d = new Date()) {
    const y = d.getFullYear();
    const m = pad2(d.getMonth() + 1);
    const day = pad2(d.getDate());
    return y + "-" + m + "-" + day;
  }

  function parseDateKey(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
    if (!m) return null;
    return { y: +m[1], m: +m[2], d: +m[3], key: m[0] };
  }

  function addDays(key, delta) {
    const p = parseDateKey(key);
    if (!p) return null;
    const dt = new Date(p.y, p.m - 1, p.d);
    dt.setDate(dt.getDate() + (delta | 0));
    return localDateKey(dt);
  }

  /** FNV-1a 32-bit over UTF-8-ish char codes — deterministic across JS engines. */
  function hashDate(dateKey) {
    const s = String(dateKey || "");
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function domainOfLevelId(levelId) {
    const id = String(levelId || "");
    if (id.indexOf("north") === 0) return "north";
    if (id.indexOf("east") === 0) return "east";
    if (id.indexOf("south") === 0) return "south";
    if (id.indexOf("west") === 0) return "west";
    if (id.indexOf("hidden") === 0) return "hidden";
    if (id.indexOf("hxm") === 0 || id.indexOf("fusion") === 0) return "seam";
    return "custom";
  }

  function challengeForDate(dateKey, pool = DEFAULT_POOL) {
    const key = String(dateKey || localDateKey());
    if (!parseDateKey(key)) throw new Error("bad_date");
    const list = Array.isArray(pool) && pool.length ? pool : DEFAULT_POOL;
    const idx = hashDate(key) % list.length;
    const levelId = list[idx];
    return {
      date: key,
      index: idx,
      levelId,
      domain: domainOfLevelId(levelId),
      domainLabel: DOMAIN_LABELS[domainOfLevelId(levelId)] || DOMAIN_LABELS.custom,
      title: I18n.t("ui.daily.challengeTitle", { date: key }, "每日星盘 · " + key),
    };
  }

  function emptyStore() {
    return { version: 1, clears: {}, meta: { createdAt: localDateKey() } };
  }

  function loadStore(storage = typeof localStorage !== "undefined" ? localStorage : null) {
    if (!storage) return emptyStore();
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return emptyStore();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return emptyStore();
      return {
        version: 1,
        clears: parsed.clears && typeof parsed.clears === "object" ? parsed.clears : {},
        meta: parsed.meta && typeof parsed.meta === "object" ? parsed.meta : {},
      };
    } catch (_) {
      return emptyStore();
    }
  }

  function saveStore(store, storage = typeof localStorage !== "undefined" ? localStorage : null) {
    if (!storage) return false;
    const payload = {
      version: 1,
      clears: (store && store.clears) || {},
      meta: Object.assign({}, (store && store.meta) || {}, { updatedAt: localDateKey() }),
    };
    try {
      storage.setItem(STORAGE_KEY + ".tmp", JSON.stringify(payload));
      storage.setItem(STORAGE_KEY, storage.getItem(STORAGE_KEY + ".tmp"));
      storage.removeItem(STORAGE_KEY + ".tmp");
      return true;
    } catch (_) {
      return false;
    }
  }

  function recordClear(dateKey, result, storage = typeof localStorage !== "undefined" ? localStorage : null) {
    const key = String(dateKey || localDateKey());
    const store = loadStore(storage);
    const prev = store.clears[key] || null;
    const steps = Math.max(0, (result && result.steps) | 0);
    const minSteps = Math.max(0, (result && result.minSteps) | 0);
    const clearMode = result && result.clearMode === "hinted" ? "hinted" : "solo";
    const optimal = minSteps > 0 ? steps <= minSteps : !!(result && result.optimal);
    const solo = clearMode === "solo";
    const next = {
      levelId: (result && result.levelId) || (prev && prev.levelId) || "",
      steps: prev && prev.steps != null ? Math.min(prev.steps | 0, steps) : steps,
      minSteps: minSteps || (prev && prev.minSteps) || 0,
      optimal: !!(optimal || (prev && prev.optimal)),
      solo: !!(solo || (prev && prev.solo)),
      clearMode: solo || (prev && prev.clearMode === "solo") ? "solo" : "hinted",
      clearedAt: (prev && prev.clearedAt) || key,
    };
    // Upgrade hinted→solo if a later solo clear lands.
    if (solo) next.clearMode = "solo";
    store.clears[key] = next;
    saveStore(store, storage);
    return { store, entry: next };
  }

  function isCleared(store, dateKey) {
    const e = store && store.clears && store.clears[dateKey];
    return !!(e && (e.steps != null || e.clearMode));
  }

  /**
   * Current streak ending at `today` (inclusive). Breaks on any missing clear day.
   * Longest streak scans all cleared dates chronologically.
   */
  function computeStreak(store, today = localDateKey()) {
    const clears = (store && store.clears) || {};
    let current = 0;
    let cursor = today;
    // If today not cleared, streak may still count through yesterday.
    if (!isCleared(store, cursor)) {
      cursor = addDays(today, -1);
    }
    while (cursor && isCleared(store, cursor)) {
      current += 1;
      cursor = addDays(cursor, -1);
    }

    const keys = Object.keys(clears).filter((k) => parseDateKey(k) && isCleared(store, k)).sort();
    let longest = 0;
    let run = 0;
    let prev = null;
    for (const k of keys) {
      if (prev && addDays(prev, 1) === k) run += 1;
      else run = 1;
      if (run > longest) longest = run;
      prev = k;
    }
    return { current, longest, todayCleared: isCleared(store, today), totalClears: keys.length };
  }

  function daysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  /** month is 1–12. Returns cells for a Sunday-start calendar grid. */
  function calendarMonth(year, month, store) {
    const y = year | 0;
    const m = month | 0;
    const dim = daysInMonth(y, m);
    const firstDow = new Date(y, m - 1, 1).getDay(); // 0=Sun
    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push({ empty: true });
    for (let d = 1; d <= dim; d++) {
      const key = y + "-" + pad2(m) + "-" + pad2(d);
      const entry = store && store.clears ? store.clears[key] : null;
      const lit = !!(entry && (entry.steps != null || entry.clearMode));
      cells.push({
        empty: false,
        day: d,
        date: key,
        lit,
        optimal: !!(entry && entry.optimal),
        solo: !!(entry && (entry.solo || entry.clearMode === "solo")),
        entry: entry || null,
      });
    }
    while (cells.length % 7 !== 0) cells.push({ empty: true });
    return { year: y, month: m, daysInMonth: dim, cells };
  }

  function monthLabel(year, month) {
    return I18n.t("ui.daily.monthLabel", { year, month }, year + "年" + month + "月");
  }

  return {
    STORAGE_KEY,
    DEFAULT_POOL,
    DOMAIN_LABELS,
    localDateKey,
    parseDateKey,
    addDays,
    hashDate,
    domainOfLevelId,
    challengeForDate,
    emptyStore,
    loadStore,
    saveStore,
    recordClear,
    isCleared,
    computeStreak,
    calendarMonth,
    monthLabel,
    daysInMonth,
  };
})();

export default DailyChallenge;
