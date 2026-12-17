/**
 * 3-tier spoiler-free progressive hints driven by intended_mechanisms + golden_solution.
 * Pure helpers — no WASM / Simulation mutation.
 * Tier copy resolves through the four offline locales (zh-CN / zh-TW / en / ja).
 */
import { I18n } from "./i18n.js";

export const HintEngine = (() => {
  const MECHANISM_GLOSS = {
    move: "先把脚踩稳，再一步步挪到该去的格子。",
    push_single: "顶住眼前的星箱，慢慢请它往前挪。",
    push_multi: "排成一列的星箱，可以一口气一起请走。",
    can_pull: "有些星箱不肯被推——站到它前面，用铃轻轻牵回来。",
    can_swap: "别绕远路：走向旁边的星箱，就会和它换位。",
    swap_active_hero: "灯可以交给同伴：换一位星灯灵来走这段。",
    mirror_swap_self: "站在镜臂上唤镜，人会到对岸对称的落点。",
    mirror_swap_object: "唤镜时，对面臂上的星箱会与你对调。",
    mirror_pushable: "这面镜子能推。先把它挪到合适的地方，再唤。",
    mirror_dual_clone: "站在两面相对的镜子中间，会多出一个银影。",
    lily_pad_drift: "荷舟会顺着潮拍漂一格——踩上去，或等潮靠岸。",
    contested_pad: "两片荷叶争同一格时，这一拍谁也漂不动。",
    seam_cross: "星页折痕会改方向：过折痕时，路会转一个弯。",
    beam_orange: "走进橙菱形的光里，可以越过没有桥的水面。",
    beam_purple: "踏进紫星的光，整条路会一下子送到头。",
    beam_yellow: "黄太阳的光打到门上，虹门就会开。",
    beam_red: "红三角的光能拨动机关门。",
    beam_green: "绿叶光会让相位墙暂时让路。",
    beam_cyan: "青波光能隔空轻轻推一下。",
  };

  const TOKEN_ACTION = {
    N: { dir: "北", verb: "往北走一步", short: "北" },
    S: { dir: "南", verb: "往南走一步", short: "南" },
    E: { dir: "东", verb: "往东走一步", short: "东" },
    W: { dir: "西", verb: "往西走一步", short: "西" },
    Wait: { dir: null, verb: "等潮一拍", short: "等潮" },
    ActivateMirror: { dir: null, verb: "唤一次镜", short: "唤镜" },
    SwapActiveHero: { dir: null, verb: "把灯交给另一位同伴", short: "交灯" },
  };

  const PHASE_HINTS = {
    mirror_swap_self: "先站到镜子伸出的臂上，再唤镜落到对岸。",
    mirror_swap_object: "让星箱或自己分别占住两条镜臂，再唤镜对调。",
    mirror_pushable: "这一关要先挪镜，再唤镜——位置对了，对岸才通。",
    mirror_dual_clone: "先找到两面相对的镜子，站在它们中间再唤。",
    lily_pad_drift: "关键节点：踏上荷舟、等潮漂近、再在合适的岸格上岸。",
    can_swap: "走向旁边的星箱就会换位；用换位越过卡住的格，再把星箱请上灯台。",
    can_pull: "先走到牵得到的位置，再铃牵星箱归位。",
    push_multi: "先把星箱排成一条直线，再一口气顶过去。",
    push_single: "把挡路的星箱顶开，给归星座留出空位。",
    swap_active_hero: "这一关要换人走不同的段落——谁适合哪段路，心里有数。",
    seam_cross: "先过折痕，再按另一页的规矩处理箱子或镜子。",
    beam_orange: "先把橙光通路清出来，再借光跃过水面。",
    beam_purple: "站进紫光之前，先把朝向对准目标方向。",
    move: "把路线拆成几段：先靠近，再归位。",
  };

  // Representative long levels only. Stage goals name the mechanic
  // (交灯 / 牵箱 / 移镜 / 分路, or the light sequence) and not the move list.
  // Tier 3 stays a single golden step.
  const STAGED_APPROACHES = {
    north_05: ["s1", "s2", "s3"],
    north_07: ["s1", "s2", "s3"],
    north_08: ["s1", "s2", "s3", "s4"],
    north_09: ["s1", "s2", "s3", "s4"],
    east_17: ["s1", "s2"],
    east_18: ["s1", "s2", "s3"],
    west_08: ["s1", "s2", "s3"],
    west_09: ["s1", "s2", "s3"],
    west_12: ["s1", "s2", "s3"],
    west_14: ["s1", "s2", "s3"],
    hxm_05: ["s1", "s2", "s3"],
    fusion_m2_09: ["s1", "s2", "s3"],
  };

  const STAGED_FALLBACK = {
    north_05: [
      "交灯分两段：推箱是阿澄，牵箱是素铃。先把灯交给牵得到的那一位。",
      "素铃先把窄口里推不进去的星箱牵出来，给南边的灯台让路。",
      "牵开之后交回阿澄推一段；末段再把灯交给素铃，由她收束，两人再各自站上灯台。",
    ],
    north_07: [
      "前段是霓儿：用眨眼换到素铃走不进的格子，把挡在中间的星箱换开。",
      "交灯给素铃，用铃把星箱牵到不挡灯台的地方。",
      "还要再交灯。换位找霓儿，最后牵上灯台找素铃，轮到谁就只做她的那段。",
    ],
    north_08: [
      "交灯按阿澄、霓儿、小满这个顺序轮流。阿澄和小满推箱，眨眼只有霓儿。",
      "阿澄先把北面一列星箱顶开头。",
      "交给霓儿，把卡在墙角的箱子换到推得到的格子。",
      "再交给小满，由她把剩下的星箱顶到位，最后交回阿澄，三人各自站上东边的灯台。",
    ],
    north_09: [
      "交灯按阿澄、霓儿、素铃这个顺序轮流。推箱找阿澄，眨眼找霓儿，牵箱找素铃。",
      "前段先把灯交给霓儿，换开北面并排的星箱，再交给素铃把南边死角里的箱子牵出来。",
      "箱子松开后交回阿澄，把整列往南边三座灯台推；推到卡住就再换人。",
      "每交一次灯，只让当前这个人去站她够得着的灯台。三个人都站上才算完成。",
    ],
    east_17: [
      "移镜：灯台在井底，被星箱占着。先把走镜推到镜臂照得见那只箱子的地方，先别唤。",
      "唤镜对调：人站上镜臂再唤，星箱和你换位，你落到灯台上。",
    ],
    east_18: [
      "移镜：厅里一面钉镜、一面走镜。先把走镜推到和钉镜相对的位置。",
      "分路：站在两面镜子中间唤出银影，让银影去走你过不去的那一侧。",
      "占着灯台的星箱要请开，人再站上去。推箱和唤镜穿插着来，一次唤镜走不完这一厅。",
    ],
    west_08: [
      "先走进橙光，从没有桥的水面越过去。",
      "越水之后让黄日打开虹门，门开了再过。",
      "门后是一段往东的长廊，走到尽头的灯台即可。",
    ],
    west_09: [
      "两道橙光各管一条水渠。先跳过第一条，再跳过第二条。",
      "两条渠都过去之后，黄日才会把虹门打开。",
      "门开后沿长廊走到灯台，这一段不用再找别的光。",
    ],
    west_12: [
      "先借橙光越过第一道水。",
      "黄日连着开三道虹门。三道都过完，再往东走。",
      "最后借紫星落到南岸。踏进紫光之前，先朝它射出的方向站好。",
    ],
    west_14: [
      "先借橙光越过水面。",
      "黄日打开一道虹门。过门之后先别找灯台，灯台在更南边。",
      "最后借紫星落到南岸。踏进紫光之前，先朝南岸的方向站好。",
    ],
    hxm_05: [
      "这一页先由阿澄把眼前一列星箱理顺，再站上镜臂唤镜，顺着折痕到另一页。",
      "交灯给霓儿：另一页的窄路用眨眼换位，不要用推箱硬挤。",
      "折痕会改方向。过折痕之后按新的朝向走，两人都要回到有灯台的那一页站上去。",
    ],
    fusion_m2_09: [
      "等潮：先踏上荷舟。这段潮比较长，漂到对岸再下，不要在半途下水。",
      "牵箱：上岸后走到占着灯台的星箱外侧，用铃把它牵下来。",
      "灯台空出来，再自己站上去。",
    ],
  };

  function hintText(key, fallback) {
    return I18n.t(key, null, fallback);
  }

  function glossLine(mechanism) {
    const fallback = MECHANISM_GLOSS[mechanism];
    if (!fallback) return "";
    return hintText("hints.mech." + mechanism, fallback);
  }

  function phaseLine(mechanism) {
    const fallback = PHASE_HINTS[mechanism];
    if (!fallback) return "";
    return hintText("hints.phase." + mechanism, fallback);
  }

  function stageLine(name, fallback) {
    return hintText("hints.stage." + name, fallback);
  }

  function stagedLines(levelId) {
    const keys = STAGED_APPROACHES[levelId];
    if (!keys) return null;
    const fb = STAGED_FALLBACK[levelId] || [];
    const lines = [];
    for (let i = 0; i < keys.length; i++) {
      const line = hintText("hints.staged." + levelId + "." + keys[i], fb[i] || "");
      if (line) lines.push(line);
    }
    return lines.length ? lines : null;
  }

  function glossMechanisms(mechanisms) {
    const list = Array.isArray(mechanisms) ? mechanisms : [];
    const lines = [];
    const seen = new Set();
    for (const m of list) {
      if (!m || seen.has(m)) continue;
      seen.add(m);
      const line = glossLine(m);
      if (line) lines.push(line);
    }
    if (!lines.length) lines.push(hintText("hints.observe", "观察棋盘上的机关与同伴能力，找一条安静的路。"));
    return lines;
  }

  function tier1Text(levelMeta, narrativeWhisper) {
    const mechs = (levelMeta && levelMeta.intended_mechanisms) || [];
    const gloss = glossMechanisms(mechs);
    const whisper = narrativeWhisper ? String(narrativeWhisper).trim() : "";
    // Prefer mechanism family nudge; whisper as soft lead-in when present.
    const head = whisper || gloss[0];
    const rest = gloss.filter((g) => g !== head).slice(0, 2);
    return {
      tier: 1,
      title: hintText("hints.tierMechanism", "机制启发"),
      body: head,
      extra: rest,
      mechanisms: mechs.slice(),
    };
  }

  function tier2Text(levelMeta) {
    const mechs = (levelMeta && levelMeta.intended_mechanisms) || [];
    const golden = (levelMeta && levelMeta.golden_solution) || [];
    if (levelMeta && levelMeta.level_id === "north_01") {
      return {
        tier: 2,
        title: hintText("hints.tierStage", "阶段思路"),
        body: hintText("hints.north01.aside", "把眼前的星箱推开，自己站上灯台。"),
        extra: [],
        mechanisms: mechs.slice(),
      };
    }
    const staged = stagedLines(levelMeta && levelMeta.level_id);
    if (staged) {
      return {
        tier: 2,
        title: hintText("hints.tierStage", "阶段思路"),
        body: staged[0],
        extra: staged.slice(1),
        mechanisms: mechs.slice(),
        staged: true,
      };
    }
    const phases = [];
    for (const m of mechs) {
      const line = phaseLine(m);
      if (line && phases.indexOf(line) < 0) phases.push(line);
    }
    // Structural milestone from solution shape (no exact dump).
    const kinds = new Set(golden.map((t) => TOKEN_ACTION[t] ? t : "other"));
    if (kinds.has("ActivateMirror") && kinds.has("Wait")) {
      phases.push(stageLine("both", "这一关既要唤镜，也要等潮——分清哪一段在水上、哪一段在镜上。"));
    } else if (kinds.has("ActivateMirror")) {
      phases.push(stageLine("mirror", "中段关键：在镜臂站稳后再唤；唤完再整理落点。"));
    } else if (kinds.has("Wait")) {
      phases.push(stageLine("wait", "中段关键：耐心等潮，让荷舟漂到能上岸的那一拍。"));
    } else if (kinds.has("SwapActiveHero")) {
      phases.push(stageLine("swap", "中段关键：换人之后，用另一位的能力完成剩下的段落。"));
    }
    if (!phases.length) {
      const n = golden.length;
      if (n <= 3) phases.push(stageLine("short", "路很短：先靠近目标，再一次性归位。"));
      else if (n <= 8) phases.push(stageLine("mid", "先处理挡路的机关，再把星灯灵送上归星座。"));
      else phases.push(stageLine("long", "把长路拆成前段清障、中段调度、末段归位三段来想。"));
    }
    return {
      tier: 2,
      title: hintText("hints.tierStage", "阶段思路"),
      body: phases[0],
      extra: phases.slice(1, 3),
      mechanisms: mechs.slice(),
    };
  }

  function matchGoldenPrefix(golden, history) {
    const g = golden || [];
    const h = history || [];
    let i = 0;
    while (i < g.length && i < h.length && g[i] === h[i]) i++;
    return i;
  }

  function describeToken(token) {
    const a = TOKEN_ACTION[token];
    const verb = a
      ? hintText("hints.dirs." + token, a.verb)
      : hintText("hints.fallbackVerb", "按题面提示的那一步去做");
    return { dir: a ? a.dir : null, verb, short: a ? a.short : String(token || "?") };
  }

  /**
   * Tier 3: one concrete next-step nudge from golden_solution.
   * Uses input history prefix match; never dumps the full list.
   * @param {number} revealIndex optional override (0-based among remaining)
   */
  function tier3Text(levelMeta, inputHistory, revealIndex) {
    const golden = (levelMeta && levelMeta.golden_solution) || [];
    const matched = matchGoldenPrefix(golden, inputHistory || []);
    const remaining = golden.slice(matched);
    if (!remaining.length) {
      return {
        tier: 3,
        title: hintText("hints.tierStep", "单步指引"),
        body: hintText("hints.tier3Done", "金色路线的前缀已经对齐——看看归星座是否已亮，或轻轻撤销重试最后几步。"),
        extra: [],
        token: null,
        matched,
        remaining: 0,
      };
    }
    const idx = Math.max(0, Math.min(remaining.length - 1, revealIndex | 0));
    const token = remaining[idx];
    const desc = describeToken(token);
    let body = I18n.t("hints.nextStep", { step: desc.verb }, "下一步：" + desc.verb);
    if (idx > 0) {
      body += " " + I18n.t("hints.moreBeats", { n: idx + 1 }, "（已展开第 " + (idx + 1) + " 个后续节拍）");
    }
    return {
      tier: 3,
      title: hintText("hints.tierStep", "单步指引"),
      body,
      extra: [],
      token,
      matched,
      remaining: remaining.length,
      revealIndex: idx,
    };
  }

  function buildAllTiers(levelMeta, opts) {
    const o = opts || {};
    return {
      tier1: tier1Text(levelMeta, o.whisper),
      tier2: tier2Text(levelMeta),
      tier3: tier3Text(levelMeta, o.inputHistory || [], o.tier3Reveal || 0),
    };
  }

  /** Ensure every campaign level can produce 3 tiers without throwing. */
  function validateLevelHints(levelObj) {
    const meta = {
      intended_mechanisms: (levelObj && levelObj.intended_mechanisms) || [],
      golden_solution: (levelObj && levelObj.golden_solution) || [],
      level_id: levelObj && levelObj.level_id,
    };
    const all = buildAllTiers(meta, { whisper: "", inputHistory: [], tier3Reveal: 0 });
    const ok =
      all.tier1 && all.tier1.body &&
      all.tier2 && all.tier2.body &&
      all.tier3 && all.tier3.body;
    return { ok: !!ok, level_id: meta.level_id, mechanisms: meta.intended_mechanisms.length, golden: meta.golden_solution.length };
  }

  /**
   * Solo vs hinted clear-mode merge (backward compatible).
   * Existing saves with only `{cleared:true}` read as solo until proven hinted.
   */
  function mergeClearProgress(existing, hintsUsedThisAttempt, hash) {
    const prev = existing || {};
    const usedHints = (hintsUsedThisAttempt | 0) > 0;
    let clearMode = prev.clearMode;
    if (clearMode !== "solo" && clearMode !== "hinted") {
      // Legacy: cleared without clearMode → treat as solo (independent clear assumed).
      clearMode = prev.cleared ? "solo" : null;
    }
    if (!prev.cleared) {
      clearMode = usedHints ? "hinted" : "solo";
    } else if (!usedHints) {
      clearMode = "solo"; // re-clear without hints upgrades hinted → solo
    } else if (clearMode !== "solo") {
      clearMode = "hinted";
    }
    // already solo + used hints → stay solo
    return {
      cleared: true,
      clearMode,
      hintsUsedMax: Math.max(prev.hintsUsedMax | 0, hintsUsedThisAttempt | 0),
      hash: hash != null ? hash : prev.hash,
    };
  }

  function clearModeOf(entry) {
    if (!entry || !entry.cleared) return null;
    if (entry.clearMode === "hinted") return "hinted";
    return "solo";
  }

  return {
    MECHANISM_GLOSS,
    TOKEN_ACTION,
    glossMechanisms,
    tier1Text,
    tier2Text,
    tier3Text,
    buildAllTiers,
    validateLevelHints,
    matchGoldenPrefix,
    mergeClearProgress,
    clearModeOf,
  };
})();

export default HintEngine;
