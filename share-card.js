import { I18n } from "./i18n.js";
/**
 * PR-C — offline watermark-free victory share card (Canvas PNG).
 * Bright watercolor parchment look, soft-ink #4A3828 strokes, no CDN fonts.
 */
export const ShareCard = (() => {
  const WIDTH = 1080;
  const HEIGHT = 1350;
  const INK = "#4A3828";
  const INK_DEEP = "#2E241C";
  const INK_SOFT = "#6A5A4B";
  const PARCHMENT = "#F6EEDB";
  const PARCHMENT_DEEP = "#E8D4A8";
  const GILT = "#D4A143";
  const GILT_HI = "#F5DE9E";
  const SKY = "#7FB8D8";
  const PEACH = "#F4C2B0";
  const CELADON = "#6FA9A5";
  const FONT_STACK =
    '"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","WenQuanYi Micro Hei","Droid Sans Fallback",serif';

  function normalizePayload(raw) {
    const o = raw || {};
    const stars = Math.max(0, Math.min(3, o.stars | 0));
    return {
      title: String(o.title || I18n.t("meta.title")),
      levelName: String(o.levelName || o.levelId || I18n.t("ui.share.defaultLevel")),
      levelId: String(o.levelId || ""),
      domain: String(o.domain || I18n.t("ui.share.defaultWorld")),
      steps: Math.max(0, o.steps | 0),
      minSteps: Math.max(0, o.minSteps | 0),
      stars,
      clearMode: o.clearMode === "hinted" ? "hinted" : "solo",
      date: String(o.date || localDateKey()),
      bestSteps: o.bestSteps != null ? (o.bestSteps | 0) : null,
    };
  }

  let nowProvider = () => new Date();

  function localDateKey(d) {
    const when = d instanceof Date && !Number.isNaN(d.getTime()) ? d : nowProvider();
    const y = when.getFullYear();
    const m = String(when.getMonth() + 1).padStart(2, "0");
    const day = String(when.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function setNow(fn) {
    nowProvider = typeof fn === "function" ? fn : () => new Date();
  }

  function starsGlyph(n) {
    let out = "";
    for (let i = 1; i <= 3; i++) out += i <= n ? "★" : "☆";
    return out;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function paintWash(ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    g.addColorStop(0, SKY);
    g.addColorStop(0.35, PEACH);
    g.addColorStop(0.62, "#FFF4DC");
    g.addColorStop(1, PARCHMENT_DEEP);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Soft watercolor clouds (no images, no watermark).
    ctx.fillStyle = "rgba(255,249,236,0.55)";
    for (const [cx, cy, rx, ry] of [
      [180, 160, 220, 70],
      [520, 110, 260, 80],
      [900, 180, 200, 64],
      [300, 1180, 280, 90],
      [820, 1220, 240, 70],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function paintCardShell(ctx) {
    const pad = 54;
    roundRect(ctx, pad, pad + 40, WIDTH - pad * 2, HEIGHT - pad * 2 - 60, 36);
    const g = ctx.createLinearGradient(0, pad, 0, HEIGHT - pad);
    g.addColorStop(0, "rgba(255,250,236,0.97)");
    g.addColorStop(1, "rgba(246,238,219,0.96)");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Inner gilt rule
    roundRect(ctx, pad + 18, pad + 58, WIDTH - pad * 2 - 36, HEIGHT - pad * 2 - 96, 28);
    ctx.strokeStyle = "rgba(212,161,67,0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function fillText(ctx, text, x, y, opts = {}) {
    ctx.fillStyle = opts.color || INK_DEEP;
    ctx.font = (opts.weight ? opts.weight + " " : "") + (opts.size || 42) + "px " + FONT_STACK;
    ctx.textAlign = opts.align || "center";
    ctx.textBaseline = opts.baseline || "middle";
    ctx.fillText(text, x, y);
  }

  function renderToContext(ctx, rawPayload) {
    const p = normalizePayload(rawPayload);
    paintWash(ctx);
    paintCardShell(ctx);

    fillText(ctx, p.title, WIDTH / 2, 180, { size: 36, color: INK_SOFT, weight: "600" });
    fillText(ctx, I18n.t("ui.share.aligned"), WIDTH / 2, 270, { size: 72, weight: "700" });

    // Domain capsule
    const domainY = 360;
    ctx.fillStyle = "rgba(111,169,165,0.22)";
    roundRect(ctx, WIDTH / 2 - 210, domainY - 34, 420, 68, 34);
    ctx.fill();
    ctx.strokeStyle = CELADON;
    ctx.lineWidth = 2;
    roundRect(ctx, WIDTH / 2 - 210, domainY - 34, 420, 68, 34);
    ctx.stroke();
    fillText(ctx, p.domain, WIDTH / 2, domainY, { size: 34, color: INK });

    fillText(ctx, p.levelName, WIDTH / 2, 470, { size: 56, weight: "700" });
    if (p.levelId) {
      fillText(ctx, p.levelId, WIDTH / 2, 530, { size: 28, color: INK_SOFT });
    }

    // Stars
    fillText(ctx, starsGlyph(p.stars), WIDTH / 2, 640, {
      size: 84,
      color: GILT,
      weight: "700",
    });

    const modeLabel = p.clearMode === "hinted" ? I18n.t("ui.share.hinted") : I18n.t("ui.share.solo");
    fillText(ctx, modeLabel, WIDTH / 2, 730, {
      size: 40,
      color: p.clearMode === "hinted" ? INK_SOFT : "#3d9a6a",
      weight: "700",
    });

    const optLine = p.minSteps > 0
      ? I18n.t("ui.share.stepsWithMin", { steps: p.steps, min: p.minSteps },
        "本局 " + p.steps + " 步 · 最优 " + p.minSteps + " 步")
      : I18n.t("ui.share.stepsLine", { steps: p.steps }, "本局 " + p.steps + " 步");
    fillText(ctx, optLine, WIDTH / 2, 820, { size: 38 });

    if (p.bestSteps != null && p.bestSteps !== p.steps) {
      fillText(ctx, I18n.t("ui.share.bestLine", { steps: p.bestSteps }, "最佳纪录 " + p.bestSteps + " 步"), WIDTH / 2, 880, {
        size: 30,
        color: INK_SOFT,
      });
    }

    // Date plaque
    ctx.fillStyle = "rgba(212,161,67,0.18)";
    roundRect(ctx, WIDTH / 2 - 180, 980, 360, 70, 18);
    ctx.fill();
    ctx.strokeStyle = GILT;
    ctx.lineWidth = 2;
    roundRect(ctx, WIDTH / 2 - 180, 980, 360, 70, 18);
    ctx.stroke();
    fillText(ctx, I18n.t("ui.share.dateLine", { date: p.date }, "通关日期 " + p.date), WIDTH / 2, 1015, { size: 30, color: INK });

    fillText(ctx, I18n.t("ui.share.footer"), WIDTH / 2, 1140, {
      size: 26,
      color: INK_SOFT,
    });

    // Tiny celadon corner seals (decorative, not a third-party watermark)
    ctx.fillStyle = "rgba(111,169,165,0.35)";
    ctx.beginPath();
    ctx.arc(160, 1180, 18, 0, Math.PI * 2);
    ctx.arc(WIDTH - 160, 1180, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(160, 1180, 18, 0, Math.PI * 2);
    ctx.arc(WIDTH - 160, 1180, 18, 0, Math.PI * 2);
    ctx.stroke();

    return p;
  }

  function createCanvas(doc = typeof document !== "undefined" ? document : null) {
    if (typeof OffscreenCanvas !== "undefined" && !doc) {
      return new OffscreenCanvas(WIDTH, HEIGHT);
    }
    if (!doc || typeof doc.createElement !== "function") {
      throw new Error("canvas_unavailable");
    }
    const c = doc.createElement("canvas");
    c.width = WIDTH;
    c.height = HEIGHT;
    return c;
  }

  function render(payload, canvas) {
    const c = canvas || createCanvas();
    c.width = WIDTH;
    c.height = HEIGHT;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("no_2d_context");
    const normalized = renderToContext(ctx, payload);
    return { canvas: c, payload: normalized, width: WIDTH, height: HEIGHT };
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
      if (canvas.convertToBlob) {
        canvas.convertToBlob({ type: "image/png" }).then(resolve, reject);
        return;
      }
      if (typeof canvas.toBlob === "function") {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("empty_blob"))), "image/png");
        return;
      }
      try {
        const url = canvas.toDataURL("image/png");
        const bin = atob(url.split(",")[1] || "");
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve(new Blob([bytes], { type: "image/png" }));
      } catch (e) {
        reject(e);
      }
    });
  }

  async function exportPNG(payload, opts = {}) {
    const { canvas, width, height } = render(payload, opts.canvas);
    const blob = await canvasToBlob(canvas);
    if (!blob || !blob.size) throw new Error("empty_png");
    const dataUrl = typeof canvas.toDataURL === "function"
      ? canvas.toDataURL("image/png")
      : null;
    return { blob, dataUrl, width, height, bytes: blob.size };
  }

  function triggerDownload(blob, filename) {
    const name = filename || ("astral-clear-" + localDateKey() + ".png");
    if (typeof document === "undefined") return { ok: false, reason: "no_document" };
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return { ok: true, filename: name };
  }

  async function shareOrDownload(payload, opts = {}) {
    const exported = await exportPNG(payload, opts);
    const filename = opts.filename || ("astral-clear-" + (payload && payload.date ? payload.date : localDateKey()) + ".png");
    if (opts.preferShare !== false && typeof navigator !== "undefined" && navigator.share && navigator.canShare) {
      try {
        const file = new File([exported.blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: I18n.t("ui.share.cardTitle"),
            text: I18n.t("ui.share.cardText"),
          });
          return { ...exported, method: "share", filename };
        }
      } catch (e) {
        if (e && e.name === "AbortError") return { ...exported, method: "share-abort", filename };
      }
    }
    triggerDownload(exported.blob, filename);
    return { ...exported, method: "download", filename };
  }

  return {
    WIDTH,
    HEIGHT,
    INK,
    FONT_STACK,
    normalizePayload,
    localDateKey,
    setNow,
    starsGlyph,
    render,
    exportPNG,
    triggerDownload,
    shareOrDownload,
    createCanvas,
  };
})();

export default ShareCard;
