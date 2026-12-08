import { I18n } from "./i18n.js";
/**
 * PR-D — Anonymous play diagnostics summary (zero PII).
 * Pure functions; host supplies progress + session counters.
 * Never includes device IDs, IP, names, accounts, cookies, or precise location.
 */
export const AnonDiag = (() => {
  const VERSION = "v0.1.0";
  const FORBIDDEN_KEYS = [
    "deviceid",
    "device_id",
    "uuid",
    "udid",
    "imei",
    "idfa",
    "gaid",
    "androidid",
    "advertisingid",
    "ip",
    "ipaddress",
    "email",
    "phone",
    "name",
    "username",
    "account",
    "userid",
    "user_id",
    "cookie",
    "token",
    "auth",
    "location",
    "gps",
    "lat",
    "lon",
    "latitude",
    "longitude",
    "ssid",
    "mac",
    "fingerprint",
  ];

  function viewportClass(width, height) {
    const w = Number(width) || 0;
    const h = Number(height) || 0;
    const short = Math.min(w, h);
    const long = Math.max(w, h);
    const orient = w >= h ? "landscape" : "portrait";
    // Avoid English tokens that collide with PII scanners (e.g. "phone")
    let form = "handset";
    if (short >= 700) form = "slate";
    else if (short >= 500 && long >= 900) form = "wide-handset";
    return `${form}-${orient}`;
  }

  function domainOf(levelId) {
    const id = String(levelId || "");
    if (id.startsWith("east")) return "east";
    if (id.startsWith("south")) return "south";
    if (id.startsWith("west")) return "west";
    if (id.startsWith("hxm") || id.startsWith("fusion") || id.startsWith("hub") || id.startsWith("seam")) {
      return "seam";
    }
    if (id.startsWith("hidden") || id.startsWith("hx_")) return "hidden";
    return "north";
  }

  function sanitizeProgress(progress) {
    const out = {};
    const src = progress && typeof progress === "object" ? progress : {};
    for (const [id, entry] of Object.entries(src)) {
      if (!entry || typeof entry !== "object") continue;
      // Skip non-level keys
      if (id === "hiddenPreview" || id.indexOf(".") >= 0) continue;
      out[id] = {
        cleared: !!entry.cleared,
        clearMode: entry.clearMode === "hinted" ? "hinted" : entry.cleared ? "solo" : "—",
        bestSteps: entry.bestSteps != null ? entry.bestSteps | 0 : null,
        stars: entry.stars != null ? entry.stars | 0 : null,
        hintsUsedMax: entry.hintsUsedMax != null ? entry.hintsUsedMax | 0 : 0,
      };
    }
    return out;
  }

  function buildSummary(opts) {
    const o = opts || {};
    const progress = sanitizeProgress(o.progress);
    const levelIds = Array.isArray(o.levelIds) && o.levelIds.length
      ? o.levelIds.slice()
      : Object.keys(progress).sort();
    const diag = o.diagStats && typeof o.diagStats === "object" ? o.diagStats : {};
    const resets = diag.resets | 0;
    const stuckEvents = diag.stuckEvents | 0;
    const hintOpens = diag.hintOpens | 0;
    const version = String(o.version || VERSION);
    const platform = String(o.platform || "web-offline");
    const vp = viewportClass(o.viewportWidth, o.viewportHeight);

    let cleared = 0;
    let solo = 0;
    let hinted = 0;
    const lines = [];
    lines.push("失序的天文工坊 · 匿名卡关/步数摘要");
    lines.push("（完全匿名 · 仅在你主动点击复制时生成 · 不自动上传）");
    lines.push(`版本 ${version}`);
    lines.push(`平台 ${platform}`);
    lines.push(`视口类别 ${vp}`);
    lines.push("---");

    const byDomain = {};
    for (const id of levelIds) {
      const e = progress[id] || {};
      const dom = domainOf(id);
      byDomain[dom] = byDomain[dom] || { cleared: 0, total: 0, solo: 0, hinted: 0 };
      byDomain[dom].total += 1;
      const isCleared = !!e.cleared;
      if (isCleared) {
        cleared += 1;
        byDomain[dom].cleared += 1;
        if (e.clearMode === "hinted") {
          hinted += 1;
          byDomain[dom].hinted += 1;
        } else {
          solo += 1;
          byDomain[dom].solo += 1;
        }
      }
      const best = e.bestSteps != null ? String(e.bestSteps) : "—";
      const stars = e.stars != null ? String(e.stars) : "—";
      const mode = isCleared ? e.clearMode : "未通关";
      const hints = e.hintsUsedMax | 0;
      lines.push(
        `${id}: ${isCleared ? "已通关" : "未通关"} · 模式=${mode} · 最优步=${best} · 星=${stars} · 提示峰值=${hints}`
      );
    }

    lines.push("---");
    lines.push(`通关合计 ${cleared}/${levelIds.length}（独立 ${solo} · 提示通关 ${hinted}）`);
    const domOrder = ["north", "east", "south", "west", "seam", "hidden"];
    for (const d of domOrder) {
      const b = byDomain[d];
      if (!b) continue;
      lines.push(`分域 ${d}: ${b.cleared}/${b.total}（独立 ${b.solo} · 提示 ${b.hinted}）`);
    }
    lines.push(`卡关/死局提示次数 ${stuckEvents}`);
    lines.push(`重置次数 ${resets}`);
    lines.push(`提示面板打开次数 ${hintOpens}`);
    lines.push("---");
    lines.push("本摘要不含设备标识、网络地址、姓名、账号、浏览凭证或定位信息。");

    return lines.join("\n");
  }

  function containsForbidden(text) {
    const lower = String(text || "").toLowerCase();
    const hits = [];
    for (const key of FORBIDDEN_KEYS) {
      // word-ish boundary: forbid key=value or key: patterns, not Chinese prose
      const re = new RegExp(`(?:^|[^a-z0-9_])${key}(?:[^a-z0-9_]|$)`, "i");
      if (re.test(lower)) hits.push(key);
    }
    // Explicit PII-looking tokens
    if (/\b\d{1,3}(?:\.\d{1,3}){3}\b/.test(lower)) hits.push("ipv4-like");
    if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(lower)) hits.push("email-like");
    return hits;
  }

  function validateSummary(text) {
    const hits = containsForbidden(text);
    const okHeader = String(text).indexOf("完全匿名") >= 0;
    const okNoUpload = String(text).indexOf("不自动上传") >= 0;
    return {
      ok: hits.length === 0 && okHeader && okNoUpload,
      forbiddenHits: hits,
      okHeader,
      okNoUpload,
    };
  }

  return {
    VERSION,
    FORBIDDEN_KEYS,
    viewportClass,
    domainOf,
    sanitizeProgress,
    buildSummary,
    containsForbidden,
    validateSummary,
  };
})();

export default AnonDiag;
