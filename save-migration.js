/**
 * PR-J — offline save export / import / reset with schemaVersion + CRC32.
 * Covers progress, narrative flags, daily streak, audio prefs, locale, reduced-motion, privacy ack.
 * Pure display-layer helper (no core/ mutation). Failed imports never mutate storage.
 */
export const SAVE_SCHEMA_VERSION = 1;

export function normalizeProgress(raw) {
  const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
  if (!record(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([, value]) => record(value)).map(([id, value]) => {
    const entry = { ...value };
    if (!Number.isSafeInteger(entry.bestSteps) || entry.bestSteps < 0) delete entry.bestSteps;
    return [id, entry];
  }));
}
export const SAVE_BUNDLE_MAGIC = "ASTRAL_SAVE";
export const REDUCED_MOTION_KEY = "astral_workshop_reduced_motion_v1";

const KEYS = Object.freeze({
  progress: "astral_workshop_progress_v1",
  progressHiddenPreview: "astral_workshop_progress_v1.hiddenPreview",
  flags: "astral_workshop_narrative_flags_v1",
  daily: "astral_workshop_daily_v1",
  diag: "astral_workshop_diag_v1",
  locale: "astral_workshop_locale_v1",
  muted: "astral_workshop_muted_v1",
  bgmVol: "astral_workshop_bgm_vol_v1",
  sfxVol: "astral_workshop_sfx_vol_v1",
  privacyAck: "astral_workshop_privacy_ack_v1",
  reducedMotion: REDUCED_MOTION_KEY,
});

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32String(str) {
  const bytes = new TextEncoder().encode(String(str ?? ""));
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function fnv1a32(str) {
  let h = 0x811c9dc5;
  const s = String(str ?? "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function safeGet(storage, key) {
  if (!storage || typeof storage.getItem !== "function") return null;
  try { return storage.getItem(key); } catch (_) { return null; }
}

function safeSet(storage, key, value) {
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch (_) {
    return false;
  }
}

function safeRemove(storage, key) {
  if (!storage || typeof storage.removeItem !== "function") return;
  try { storage.removeItem(key); } catch (_) {}
}

function parseJson(raw, fallback) {
  if (raw == null || raw === "") return fallback;
  try { return JSON.parse(raw); } catch (_) { return fallback; }
}

function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(value[k])).join(",") + "}";
}

function collectBundle(storage) {
  const progress = parseJson(safeGet(storage, KEYS.progress), {});
  const flags = parseJson(safeGet(storage, KEYS.flags), {});
  const daily = parseJson(safeGet(storage, KEYS.daily), {});
  const diag = parseJson(safeGet(storage, KEYS.diag), {});
  return {
    magic: SAVE_BUNDLE_MAGIC,
    schemaVersion: SAVE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    progress: progress && typeof progress === "object" ? progress : {},
    flags: flags && typeof flags === "object" ? flags : {},
    daily: daily && typeof daily === "object" ? daily : {},
    diag: diag && typeof diag === "object" ? diag : {},
    prefs: {
      locale: safeGet(storage, KEYS.locale) || null,
      muted: safeGet(storage, KEYS.muted) || null,
      bgmVol: safeGet(storage, KEYS.bgmVol) || null,
      sfxVol: safeGet(storage, KEYS.sfxVol) || null,
      privacyAck: safeGet(storage, KEYS.privacyAck) || null,
      reducedMotion: safeGet(storage, KEYS.reducedMotion) || null,
      hiddenPreview: safeGet(storage, KEYS.progressHiddenPreview) || null,
    },
  };
}

function payloadForChecksum(bundle) {
  const { checksum: _c, checksumFnv: _f, ...rest } = bundle || {};
  return stableStringify(rest);
}

function attachChecksums(bundle) {
  const payload = payloadForChecksum(bundle);
  return Object.assign({}, bundle, {
    checksum: crc32String(payload).toString(16).padStart(8, "0"),
    checksumFnv: fnv1a32(payload).toString(16).padStart(8, "0"),
  });
}

function verifyChecksums(bundle) {
  if (!bundle || typeof bundle !== "object") return { ok: false, error: "not_object" };
  if (bundle.magic !== SAVE_BUNDLE_MAGIC) return { ok: false, error: "bad_magic" };
  const ver = bundle.schemaVersion | 0;
  if (ver < 1 || ver > SAVE_SCHEMA_VERSION) return { ok: false, error: "bad_schema" };
  const payload = payloadForChecksum(bundle);
  const crc = crc32String(payload).toString(16).padStart(8, "0");
  const fnv = fnv1a32(payload).toString(16).padStart(8, "0");
  const gotCrc = String(bundle.checksum || "").toLowerCase();
  const gotFnv = String(bundle.checksumFnv || "").toLowerCase();
  if (gotCrc !== crc) return { ok: false, error: "checksum" };
  if (gotFnv && gotFnv !== fnv) return { ok: false, error: "checksum_fnv" };
  return { ok: true };
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = typeof btoa === "function"
    ? btoa(bin)
    : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str) {
  const s = String(str || "").trim().replace(/-/g, "+").replace(/_/g, "/");
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const b64 = s + pad;
  const bin = typeof atob === "function"
    ? atob(b64)
    : Buffer.from(b64, "base64").toString("binary");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function exportSaveJson(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  const bundle = attachChecksums(collectBundle(storage));
  return JSON.stringify(bundle, null, 2);
}

export function exportSaveShortcode(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  const bundle = attachChecksums(collectBundle(storage));
  const compact = JSON.stringify(bundle);
  return "AWS1." + toBase64Url(compact);
}

export function parseSavePayload(raw) {
  const text = String(raw || "").trim();
  if (!text) return { ok: false, error: "empty" };
  let obj = null;
  try {
    if (text.startsWith("AWS1.")) {
      obj = JSON.parse(fromBase64Url(text.slice(5)));
    } else {
      obj = JSON.parse(text);
    }
  } catch (_) {
    return { ok: false, error: "parse" };
  }
  const check = verifyChecksums(obj);
  if (!check.ok) return check;
  return { ok: true, bundle: obj };
}

function applyPrefs(prefs, storage) {
  if (!prefs || typeof prefs !== "object") return;
  const map = [
    ["locale", KEYS.locale],
    ["muted", KEYS.muted],
    ["bgmVol", KEYS.bgmVol],
    ["sfxVol", KEYS.sfxVol],
    ["privacyAck", KEYS.privacyAck],
    ["reducedMotion", KEYS.reducedMotion],
    ["hiddenPreview", KEYS.progressHiddenPreview],
  ];
  for (const [field, key] of map) {
    if (prefs[field] == null || prefs[field] === "") continue;
    safeSet(storage, key, String(prefs[field]));
  }
}

export function importSavePayload(raw, storage = typeof localStorage !== "undefined" ? localStorage : null) {
  const parsed = parseSavePayload(raw);
  if (!parsed.ok) return parsed;
  const b = parsed.bundle;
  // Write only after full validation — never partially clobber.
  const progressJson = JSON.stringify(b.progress && typeof b.progress === "object" ? b.progress : {});
  const flagsJson = JSON.stringify(b.flags && typeof b.flags === "object" ? b.flags : {});
  const dailyJson = JSON.stringify(b.daily && typeof b.daily === "object" ? b.daily : {});
  const diagJson = JSON.stringify(b.diag && typeof b.diag === "object" ? b.diag : {});
  const ok =
    safeSet(storage, KEYS.progress + ".tmp", progressJson) &&
    safeSet(storage, KEYS.progress, progressJson) &&
    safeSet(storage, KEYS.flags, flagsJson) &&
    safeSet(storage, KEYS.daily + ".tmp", dailyJson) &&
    safeSet(storage, KEYS.daily, dailyJson);
  if (!ok) return { ok: false, error: "write_failed" };
  safeRemove(storage, KEYS.progress + ".tmp");
  safeRemove(storage, KEYS.daily + ".tmp");
  safeSet(storage, KEYS.diag, diagJson);
  applyPrefs(b.prefs, storage);
  return { ok: true, bundle: b };
}

export function resetSave(storage = typeof localStorage !== "undefined" ? localStorage : null, opts = {}) {
  const keepLocale = opts.keepLocale !== false;
  const keepPrivacy = !!opts.keepPrivacy;
  const locale = keepLocale ? safeGet(storage, KEYS.locale) : null;
  const privacy = keepPrivacy ? safeGet(storage, KEYS.privacyAck) : null;
  for (const key of Object.values(KEYS)) {
    safeRemove(storage, key);
  }
  safeRemove(storage, KEYS.progress + ".tmp");
  safeRemove(storage, KEYS.daily + ".tmp");
  if (locale) safeSet(storage, KEYS.locale, locale);
  if (privacy) safeSet(storage, KEYS.privacyAck, privacy);
  return { ok: true };
}

export function readReducedMotion(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  try {
    if (safeGet(storage, REDUCED_MOTION_KEY) === "1") return true;
    if (safeGet(storage, REDUCED_MOTION_KEY) === "0") return false;
  } catch (_) {}
  if (typeof matchMedia === "function") {
    try { return !!matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (_) {}
  }
  return false;
}

export function writeReducedMotion(on, storage = typeof localStorage !== "undefined" ? localStorage : null) {
  safeSet(storage, REDUCED_MOTION_KEY, on ? "1" : "0");
  return !!on;
}

export function applyReducedMotionClass(on, doc = typeof document !== "undefined" ? document : null) {
  if (!doc || !doc.documentElement) return;
  doc.documentElement.classList.toggle("reduced-motion", !!on);
  if (doc.body) doc.body.classList.toggle("reduced-motion", !!on);
}

export const SaveMigration = Object.freeze({
  SAVE_SCHEMA_VERSION,
  SAVE_BUNDLE_MAGIC,
  REDUCED_MOTION_KEY,
  KEYS,
  crc32String,
  fnv1a32,
  exportSaveJson,
  exportSaveShortcode,
  parseSavePayload,
  importSavePayload,
  resetSave,
  readReducedMotion,
  writeReducedMotion,
  applyReducedMotionClass,
  verifyChecksums,
  attachChecksums,
  collectBundle,
});

export default SaveMigration;
