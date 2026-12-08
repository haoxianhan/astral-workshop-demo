/**
 * PR-F — offline type-safe i18n (zh-CN / zh-TW / en / ja).
 * Zero CDN. Preference persists in localStorage; first visit uses navigator.language.
 */
import { catalog as zhCN } from "./i18n/locales/zh-CN.js";
import { catalog as zhTW } from "./i18n/locales/zh-TW.js";
import { catalog as en } from "./i18n/locales/en.js";
import { catalog as ja } from "./i18n/locales/ja.js";

export const LOCALE_IDS = Object.freeze(["zh-CN", "zh-TW", "en", "ja"]);
export const DEFAULT_LOCALE = "zh-CN";
export const LOCALE_STORAGE_KEY = "astral_workshop_locale_v1";

const CATALOGS = Object.freeze({
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ja,
});

/** @type {ReadonlyArray<{id:string,labelKey:string}>} */
export const LOCALE_OPTIONS = Object.freeze([
  { id: "zh-CN", labelKey: "ui.lang.zhCN" },
  { id: "zh-TW", labelKey: "ui.lang.zhTW" },
  { id: "en", labelKey: "ui.lang.en" },
  { id: "ja", labelKey: "ui.lang.ja" },
]);

/**
 * @param {string|null|undefined} raw
 * @param {typeof LOCALE_IDS[number]} [fallback]
 * @returns {typeof LOCALE_IDS[number]}
 */
export function normalizeLocale(raw, fallback = DEFAULT_LOCALE) {
  const fb = LOCALE_IDS.includes(fallback) ? fallback : DEFAULT_LOCALE;
  const s = String(raw || "").trim().replace(/_/g, "-");
  if (!s) return fb;
  if (LOCALE_IDS.includes(s)) return s;
  const lower = s.toLowerCase();
  if (lower === "zh-tw" || lower === "zh-hk" || lower === "zh-mo" || lower.startsWith("zh-hant")) {
    return "zh-TW";
  }
  if (lower === "zh" || lower === "zh-cn" || lower === "zh-sg" || lower.startsWith("zh-hans")) {
    return "zh-CN";
  }
  if (lower.startsWith("ja")) return "ja";
  if (lower.startsWith("en")) return "en";
  return fb;
}

/**
 * @param {string|null|undefined} navLang
 * @param {{getItem?:Function}|null} storage
 * @param {{fallback?: typeof LOCALE_IDS[number], portalMode?: boolean}|null} [opts]
 */
export function detectLocale(navLang, storage = null, opts = null) {
  const fallback = opts && opts.fallback
    ? opts.fallback
    : (opts && opts.portalMode ? "en" : DEFAULT_LOCALE);
  try {
    const saved = storage && typeof storage.getItem === "function"
      ? storage.getItem(LOCALE_STORAGE_KEY)
      : null;
    if (saved) return normalizeLocale(saved, fallback);
  } catch (_) {}
  return normalizeLocale(navLang || fallback, fallback);
}

function flatten(obj, prefix = "", out = {}) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return out;
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? prefix + "." + k : k;
    if (v != null && typeof v === "object" && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

const FLAT = Object.fromEntries(
  LOCALE_IDS.map((id) => [id, flatten(CATALOGS[id])])
);

/**
 * @param {string} template
 * @param {Record<string, string|number>|null|undefined} vars
 */
export function interpolate(template, vars) {
  const s = String(template ?? "");
  if (!vars) return s;
  return s.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) => {
    if (Object.prototype.hasOwnProperty.call(vars, name)) return String(vars[name]);
    return "{" + name + "}";
  });
}

function createI18n() {
  /** @type {typeof LOCALE_IDS[number]} */
  let locale = DEFAULT_LOCALE;
  const listeners = new Set();

  function catalog() {
    return CATALOGS[locale] || CATALOGS[DEFAULT_LOCALE];
  }

  function flat() {
    return FLAT[locale] || FLAT[DEFAULT_LOCALE];
  }

  /**
   * @param {string} key
   * @param {Record<string, string|number>|null} [vars]
   * @param {string} [fallback]
   */
  function t(key, vars = null, fallback = "") {
    const table = flat();
    let val = table[key];
    if (val == null || val === "") {
      const base = FLAT[DEFAULT_LOCALE][key];
      val = base != null && base !== "" ? base : (fallback !== undefined ? fallback : key);
    }
    return interpolate(val, vars);
  }

  function has(key) {
    const v = flat()[key];
    return v != null && String(v) !== "";
  }

  function level(id) {
    const lid = String(id || "");
    return {
      title: t(`levels.${lid}.title`, null, lid),
      whisper: t(`levels.${lid}.whisper`, null, ""),
      speaker: t(`levels.${lid}.speaker`, null, ""),
      speakerId: t(`levels.${lid}.speakerId`, null, "cheng"),
    };
  }

  function getNested(path) {
    const parts = String(path || "").split(".").filter(Boolean);
    let cur = catalog();
    for (const p of parts) {
      if (!cur || typeof cur !== "object") return undefined;
      cur = cur[p];
    }
    return cur;
  }

  function persist(storage) {
    if (!storage || typeof storage.setItem !== "function") return;
    try {
      storage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch (_) {}
  }

  function applyDocument(doc = typeof document !== "undefined" ? document : null) {
    if (!doc) return;
    const htmlLang = t("meta.htmlLang", null, locale);
    if (doc.documentElement) doc.documentElement.lang = htmlLang;
    if (doc.title !== undefined) doc.title = t("meta.title");
    applyDom(doc);
  }

  /**
   * Apply data-i18n / data-i18n-attr / data-i18n-html / data-i18n-placeholder markers.
   * @param {ParentNode|Document|Element} root
   */
  function applyDom(root) {
    if (!root || typeof root.querySelectorAll !== "function") return;
    root.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (!key) return;
      const text = t(key);
      if (el.hasAttribute("data-i18n-html")) el.innerHTML = text;
      else el.textContent = text;
    });
    root.querySelectorAll("[data-i18n-attr]").forEach((el) => {
      const spec = el.getAttribute("data-i18n-attr") || "";
      spec.split(";").forEach((pair) => {
        const trimmed = pair.trim();
        if (!trimmed) return;
        const idx = trimmed.indexOf(":");
        if (idx < 0) return;
        const attr = trimmed.slice(0, idx).trim();
        const key = trimmed.slice(idx + 1).trim();
        if (attr && key) el.setAttribute(attr, t(key));
      });
    });
    root.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (key) el.setAttribute("placeholder", t(key));
    });
  }

  function setLocale(next, opts = {}) {
    const normalized = normalizeLocale(next);
    const changed = normalized !== locale;
    locale = normalized;
    if (opts.persist !== false) {
      persist(opts.storage ?? (typeof localStorage !== "undefined" ? localStorage : null));
    }
    if (opts.applyDocument !== false) applyDocument(opts.document);
    if (changed || opts.force) {
      listeners.forEach((fn) => {
        try { fn(locale); } catch (_) {}
      });
    }
    return locale;
  }

  function init(opts = {}) {
    const storage = opts.storage ?? (typeof localStorage !== "undefined" ? localStorage : null);
    const portalFlag = opts.portalMode ?? (
      typeof window !== "undefined" && !!window.__ASTRAL_PORTAL__ && window.__ASTRAL_PORTAL__ !== "none"
    );
    const fallback = opts.fallback ?? (portalFlag ? "en" : DEFAULT_LOCALE);
    const nav = opts.navigatorLanguage
      ?? (typeof navigator !== "undefined" ? navigator.language : fallback);
    locale = detectLocale(nav, storage, { fallback, portalMode: portalFlag });
    if (opts.applyDocument !== false) applyDocument(opts.document);
    return locale;
  }

  function onChange(fn) {
    if (typeof fn !== "function") return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  /** Flattened key list for a locale (tests). */
  function keysOf(id = locale) {
    return Object.keys(FLAT[normalizeLocale(id)] || {});
  }

  function placeholdersOf(id = locale) {
    const out = {};
    const table = FLAT[normalizeLocale(id)] || {};
    for (const [k, v] of Object.entries(table)) {
      if (typeof v !== "string") continue;
      const found = [...v.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((x) => x[1]).sort();
      if (found.length) out[k] = found;
    }
    return out;
  }

  return {
    LOCALE_IDS,
    DEFAULT_LOCALE,
    LOCALE_STORAGE_KEY,
    LOCALE_OPTIONS,
    normalizeLocale,
    detectLocale,
    interpolate,
    t,
    has,
    level,
    getNested,
    getLocale: () => locale,
    setLocale,
    init,
    onChange,
    applyDocument,
    applyDom,
    catalog,
    keysOf,
    placeholdersOf,
    /** @internal test helper */
    _flat: () => flat(),
    _catalogs: CATALOGS,
  };
}

export const I18n = createI18n();
export default I18n;
