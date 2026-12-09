/**
 * PR-B — narrative flags, prologue pages, domain ceremonies, ending, codex lore & achievements.
 * Pure display-layer helpers (no core/ mutation). Progress is read from the live save map.
 * PR-F: localized titles/bodies via offline I18n.
 */
import { Narrative } from "./narrative.js";
import { I18n } from "./i18n.js";

export const PRB_FLAGS_KEY = "astral_workshop_narrative_flags_v1";

export const PROLOGUE_PAGES = Object.freeze([
  {
    id: "disorder",
    title: "星盘失序",
    body: "流星夜过，四页星图自己翻乱。北页齿轮、东页镜子、南页潮水、西页虹光——灯一盏盏暗下去。",
    art: "m6-storybook/cover_storybook.webp",
  },
  {
    id: "apprentice",
    title: "观星学徒",
    body: "小观星学徒阿澄提着还没熄的暖铜星灯，带着素铃与霓儿，顺着星页折痕往前走。",
    art: "m6-storybook/bg_play_storybook.webp",
  },
  {
    id: "workshop",
    title: "踏入工坊",
    body: "一格一格，把走散的星辰请回原位。灯亮一盏，这张星图就能再被读下去。",
    art: "m6-storybook/bg_starchart_parchment.webp",
  },
]);

export const DOMAIN_CEREMONIES = Object.freeze({
  north: {
    id: "north",
    title: "北域星座点亮",
    subtitle: "齿轮工坊",
    line: "灯火重新咬合。工坊又听得见自己的心跳。",
    art: "m6-storybook/bg_play_storybook.webp",
  },
  east: {
    id: "east",
    title: "东域星座点亮",
    subtitle: "水银镜厅",
    line: "银影叠回本人，厅里只留下一痕月白。",
    art: "m6-storybook/bg_play_east.webp",
  },
  south: {
    id: "south",
    title: "南域星座点亮",
    subtitle: "潮汐浮萍渠",
    line: "荷舟轻轻靠岸。这一拍，刚刚好。",
    art: "m6-storybook/bg_play_south.webp",
  },
  west: {
    id: "west",
    title: "西域星座点亮",
    subtitle: "棱镜光室",
    line: "虹门应声打开，光路自己把路认了回来。",
    art: "m6-storybook/bg_play_west.webp",
  },
  seam: {
    id: "seam",
    title: "星图接缝点亮",
    subtitle: "终章·星页接缝",
    line: "折痕抚平了一点。两页星图，重新能对上。",
    art: "m6-storybook/bg_starchart_parchment.webp",
  },
  hidden: {
    id: "hidden",
    title: "秘星点亮",
    subtitle: "隐藏星象",
    line: "四页星图重新能读，秘星也归了位。",
    art: "m6-storybook/bg_starchart_parchment.webp",
  },
});

export const ENDING_CARD = Object.freeze({
  title: "星盘复明",
  lead: "星页接缝上那一回乘潮唤镜，把折开的两页又对上了。",
  body: "漂到镜子认得到的格子，再唤一声。那一回跨界之后，四页星图重新摊开。阿澄放下暖铜星灯，素铃的铃收回银线，霓儿的星纱也安静下来。星盘阁的灯，一夜都没再灭。",
  art: "m6-storybook/cover_storybook.webp",
});

/** Lore entries revealed as the player advances. */
export const LORE_ENTRIES = Object.freeze([
  {
    id: "cheng",
    kind: "character",
    title: "阿澄 · 小观星学徒",
    unlock: { type: "always" },
    portrait: "m7-unified/portraits/portrait_cheng.png",
    body: "话少，不着急。习惯先把路推平，再一步一步把星箱请回归星座。",
  },
  {
    id: "suling",
    kind: "character",
    title: "素铃 · 牵星星灯灵",
    unlock: { type: "level_cleared", levelId: "north_03" },
    portrait: "m7-unified/portraits/portrait_suling.png",
    body: "细心念旧。身后的东西她总要牵回身边，前方受阻时便停住，不肯硬挤。",
  },
  {
    id: "ni",
    kind: "character",
    title: "霓儿 · 轻灵星使",
    unlock: { type: "level_cleared", levelId: "north_04" },
    portrait: "m7-unified/portraits/portrait_ni.png",
    body: "古灵精怪，爱走捷径。绕远的路她看一眼就不走，眨眼便与邻座对调。",
  },
  {
    id: "man",
    kind: "character",
    title: "小满 · 同行学徒",
    unlock: { type: "level_cleared", levelId: "north_08" },
    portrait: "m7-unified/portraits/portrait_man.png",
    body: "短兜帽与更小的铜灯。稍怯，站上归星座前会先看阿澄一眼。",
  },
  {
    id: "yinying",
    kind: "character",
    title: "银影 · 镜中影",
    unlock: { type: "level_cleared", levelId: "east_07" },
    portrait: "m7-unified/portraits/portrait_yinying.png",
    body: "对岸的另一个自己。重叠时化作一缕银光回家，不是可切换的第四位伙伴。",
  },
  {
    id: "lamp",
    kind: "relic",
    title: "暖铜星灯",
    unlock: { type: "level_cleared", levelId: "north_01" },
    portrait: null,
    body: "阿澄身前那盏不易熄的灯。灯亮一盏，星图就能再读下去。",
  },
  {
    id: "bell",
    kind: "relic",
    title: "牵星铃",
    unlock: { type: "level_cleared", levelId: "north_03" },
    portrait: null,
    body: "素铃腰间的银色小铃。牵星时，铃与星箱之间拉出一根极细银线。",
  },
  {
    id: "north_world",
    kind: "sector",
    title: "北·齿轮工坊",
    unlock: { type: "domain_complete", domainId: "north" },
    portrait: null,
    body: "午前工坊，温暖、稳、有手作痕迹。铜齿轮轻轻点头，星灯重新咬合。",
  },
  {
    id: "east_world",
    kind: "sector",
    title: "东·水银镜厅",
    unlock: { type: "domain_complete", domainId: "east" },
    portrait: null,
    body: "两臂镜子不转，只肯对望。影会走，人也走。",
  },
  {
    id: "south_world",
    kind: "sector",
    title: "南·潮汐浮萍渠",
    unlock: { type: "domain_complete", domainId: "south" },
    portrait: null,
    body: "渠水有自己的节拍。踩上荷舟，先听一听潮。",
  },
  {
    id: "west_world",
    kind: "sector",
    title: "西·棱镜光室",
    unlock: { type: "domain_complete", domainId: "west" },
    portrait: null,
    body: "六缕光各有颜色，也各有形状。把门请开就好。",
  },
  {
    id: "seam_world",
    kind: "sector",
    title: "星图接缝",
    unlock: { type: "domain_complete", domainId: "seam" },
    portrait: null,
    body: "星图在这里折过。一页过不去的，翻到背面看看。",
  },
  {
    id: "hidden_world",
    kind: "sector",
    title: "秘星·隐藏星象",
    unlock: { type: "domain_complete", domainId: "hidden" },
    portrait: null,
    body: "折痕之外，还有一页没写进目录的星象。",
  },
  {
    id: "astrolabe",
    kind: "relic",
    title: "复明的星盘",
    unlock: { type: "ending" },
    portrait: null,
    body: "四页星图重新摊开。星盘阁的灯，一夜都没再灭。",
  },
]);

/**
 * Achievement definitions. `check(ctx)` receives a frozen evaluation context.
 * @typedef {Object} AchCtx
 * @property {Record<string, any>} progress
 * @property {string[]} baseIds
 * @property {string[]} hiddenIds
 * @property {string[]} allIds
 * @property {Record<string, string[]>} domains  domainId → level ids
 * @property {object} flags
 */
export const ACHIEVEMENTS = Object.freeze([
  {
    id: "first_light",
    title: "第一盏灯",
    desc: "独立或提示通关任意一关",
    glyph: "✦",
    check: (ctx) => ctx.allIds.some((id) => ctx.progress[id]?.cleared),
  },
  {
    id: "solo_clear",
    title: "灯不求人",
    desc: "任意一关独立通关（未用提示）",
    glyph: "◎",
    check: (ctx) => ctx.allIds.some((id) => ctx.progress[id]?.cleared && ctx.progress[id]?.clearMode === "solo"),
  },
  {
    id: "perfect_steps",
    title: "最优星轨",
    desc: "任意一关达成全 3 星最优步",
    glyph: "★",
    check: (ctx) => ctx.allIds.some((id) => (ctx.progress[id]?.stars | 0) >= 3),
  },
  {
    id: "no_hint_ten",
    title: "十盏独行",
    desc: "累计 10 关独立通关",
    glyph: "十",
    check: (ctx) => ctx.allIds.filter((id) => ctx.progress[id]?.cleared && ctx.progress[id]?.clearMode === "solo").length >= 10,
  },
  {
    id: "domain_north",
    title: "北域全通",
    desc: "点亮北·齿轮工坊全部关卡",
    glyph: "北",
    check: (ctx) => domainComplete(ctx.progress, ctx.domains.north),
  },
  {
    id: "domain_east",
    title: "东域全通",
    desc: "点亮东·水银镜厅全部关卡",
    glyph: "东",
    check: (ctx) => domainComplete(ctx.progress, ctx.domains.east),
  },
  {
    id: "domain_south",
    title: "南域全通",
    desc: "点亮南·潮汐浮萍渠全部关卡",
    glyph: "南",
    check: (ctx) => domainComplete(ctx.progress, ctx.domains.south),
  },
  {
    id: "domain_west",
    title: "西域全通",
    desc: "点亮西·棱镜光室全部关卡",
    glyph: "西",
    check: (ctx) => domainComplete(ctx.progress, ctx.domains.west),
  },
  {
    id: "domain_seam",
    title: "接缝全通",
    desc: "点亮星图接缝全部关卡",
    glyph: "缝",
    check: (ctx) => domainComplete(ctx.progress, ctx.domains.seam),
  },
  {
    id: "mainline_clear",
    title: "星盘复明",
    desc: "完成全部 80 道主线关卡",
    glyph: "盘",
    check: (ctx) => domainComplete(ctx.progress, ctx.baseIds),
  },
  {
    id: "hidden_unlock",
    title: "秘星启封",
    desc: "通关五扇门后解锁秘星（或预览）",
    glyph: "秘",
    check: (ctx) => {
      const gates = ["north_09", "east_18", "south_14", "west_14", "fusion_m2_14"];
      return gates.every((id) => ctx.progress[id]?.cleared) || !!ctx.flags?.hiddenPreview;
    },
  },
  {
    id: "domain_hidden",
    title: "秘星全通",
    desc: "点亮全部 20 道秘星关卡",
    glyph: "隐",
    check: (ctx) => domainComplete(ctx.progress, ctx.domains.hidden || ctx.hiddenIds),
  },
  {
    id: "all_clear",
    title: "满图星辉",
    desc: "通关全部 100 关",
    glyph: "辉",
    check: (ctx) => domainComplete(ctx.progress, ctx.allIds),
  },
  {
    id: "prologue_reader",
    title: "翻开序章",
    desc: "读完或回看过绘本序章",
    glyph: "页",
    check: (ctx) => !!ctx.flags?.prologueSeen,
  },
]);

export function defaultFlags() {
  return {
    prologueSeen: false,
    ceremonies: {},
    endingSeen: false,
    loreRead: {},
    hiddenPreview: false,
  };
}

export function loadFlags(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  const base = defaultFlags();
  if (!storage) return base;
  try {
    const raw = storage.getItem(PRB_FLAGS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    return {
      prologueSeen: !!parsed.prologueSeen,
      ceremonies: Object.assign({}, parsed.ceremonies || {}),
      endingSeen: !!parsed.endingSeen,
      loreRead: Object.assign({}, parsed.loreRead || {}),
      hiddenPreview: !!parsed.hiddenPreview,
    };
  } catch (_) {
    return base;
  }
}

export function saveFlags(flags, storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage) return flags;
  try {
    storage.setItem(PRB_FLAGS_KEY, JSON.stringify(flags));
  } catch (_) {}
  return flags;
}

export function domainComplete(progress, ids) {
  if (!ids || !ids.length) return false;
  return ids.every((id) => progress && progress[id] && progress[id].cleared);
}

export function domainJustCompleted(progress, ids, clearedLevelId) {
  if (!ids || ids.indexOf(clearedLevelId) < 0) return false;
  return domainComplete(progress, ids);
}

export function findPendingCeremony(progress, domains, flags) {
  const order = ["north", "east", "south", "west", "seam", "hidden"];
  for (const id of order) {
    const ids = domains[id];
    if (!ids || !ids.length) continue;
    if (!domainComplete(progress, ids)) continue;
    if (flags.ceremonies && flags.ceremonies[id]) continue;
    return id;
  }
  return null;
}

export function shouldShowEnding(progress, baseIds, flags) {
  if (flags.endingSeen) return false;
  return domainComplete(progress, baseIds);
}

export function isLoreUnlocked(entry, ctx) {
  const u = entry.unlock || { type: "always" };
  if (u.type === "always") return true;
  if (u.type === "level_cleared") return !!(ctx.progress[u.levelId] && ctx.progress[u.levelId].cleared);
  if (u.type === "domain_complete") return domainComplete(ctx.progress, ctx.domains[u.domainId] || []);
  if (u.type === "ending") return domainComplete(ctx.progress, ctx.baseIds) || !!ctx.flags.endingSeen;
  return false;
}

export function localizeProloguePages() {
  return PROLOGUE_PAGES.map((p) => ({
    ...p,
    title: I18n.t(`prologue.${p.id}.title`, null, p.title),
    body: I18n.t(`prologue.${p.id}.body`, null, p.body),
  }));
}

export function localizeCeremony(domainId) {
  const base = DOMAIN_CEREMONIES[domainId] || DOMAIN_CEREMONIES.north;
  const id = base.id;
  return {
    ...base,
    title: I18n.t(`ceremony.${id}.title`, null, base.title),
    subtitle: I18n.t(`ceremony.${id}.subtitle`, null, base.subtitle),
    line: I18n.t(`ceremony.${id}.line`, null, base.line),
  };
}

export function localizeEndingCard() {
  return {
    ...ENDING_CARD,
    title: I18n.t("ending.title", null, ENDING_CARD.title),
    lead: I18n.t("ending.lead", null, ENDING_CARD.lead),
    body: I18n.t("ending.body", null, ENDING_CARD.body),
  };
}

export function evaluateLore(ctx) {
  return LORE_ENTRIES.map((entry) => {
    const unlocked = isLoreUnlocked(entry, ctx);
    return {
      ...entry,
      title: I18n.t(`lore.${entry.id}.title`, null, entry.title),
      body: I18n.t(`lore.${entry.id}.body`, null, entry.body),
      unlocked,
      read: !!(ctx.flags.loreRead && ctx.flags.loreRead[entry.id]),
    };
  });
}

export function evaluateAchievements(ctx) {
  return ACHIEVEMENTS.map((a) => {
    let unlocked = false;
    try {
      unlocked = !!a.check(ctx);
    } catch (_) {
      unlocked = false;
    }
    return {
      id: a.id,
      title: I18n.t(`achievements.${a.id}.title`, null, a.title),
      desc: I18n.t(`achievements.${a.id}.desc`, null, a.desc),
      glyph: I18n.t(`achievements.${a.id}.glyph`, null, a.glyph),
      unlocked,
    };
  });
}

export function buildEvalContext({ progress, baseIds, hiddenIds, domains, flags }) {
  const allIds = []
    .concat(baseIds || [])
    .concat(hiddenIds || [])
    .filter((id, i, arr) => arr.indexOf(id) === i);
  return Object.freeze({
    progress: progress || {},
    baseIds: baseIds || [],
    hiddenIds: hiddenIds || [],
    allIds,
    domains: domains || {},
    flags: flags || defaultFlags(),
    Narrative,
  });
}

export const PrbCodex = {
  PRB_FLAGS_KEY,
  PROLOGUE_PAGES,
  DOMAIN_CEREMONIES,
  ENDING_CARD,
  LORE_ENTRIES,
  ACHIEVEMENTS,
  defaultFlags,
  loadFlags,
  saveFlags,
  domainComplete,
  domainJustCompleted,
  findPendingCeremony,
  shouldShowEnding,
  isLoreUnlocked,
  evaluateLore,
  evaluateAchievements,
  buildEvalContext,
  localizeProloguePages,
  localizeCeremony,
  localizeEndingCard,
};

export default PrbCodex;
