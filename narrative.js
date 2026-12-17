/**
 * M7 display-layer narrative — read-only, keyed by level_id / world.
 * Source: docs/narrative-and-characters.md (final 37,876-byte bible, §1–§4 + embedded JSON).
 * Never mutates levels/ or core/.
 * PR-F: title/whisper/speaker/world/terms resolve through offline I18n catalogs.
 */
import { I18n } from "./i18n.js";

export const Narrative = (() => {
  const CHARACTERS = {
    cheng: {
      id: "cheng",
      file_id: "char_cheng",
      mech: "push_strength",
      display_name: "阿澄",
      epithet: "小观星学徒",
      pronoun: "她",
      portrait: "m7-unified/portraits/portrait_cheng.png",
      sprite: "m7-unified/characters/char_cheng",
      // 暖铜 + 墨靛（DESIGN / narrative §2.1）
      colors: { cloak: "#3E4A63", brass: "#D4A143", brassHi: "#C58C2B", lamp: "#FFB84D", lampAlt: "#E2B659", skin: "#F0D7B4" },
    },
    suling: {
      id: "suling",
      file_id: "char_suling",
      mech: "can_pull",
      display_name: "素铃",
      epithet: "牵星星灯灵",
      pronoun: "她",
      portrait: "m7-unified/portraits/portrait_suling.png",
      sprite: "m7-unified/characters/char_suling",
      // 月银 + 湖青
      colors: { cloak: "#C9D4DE", accent: "#5CA7CC", silver: "#B8C4CE", clip: "#E8EEF2", hair: "#4A3B32", skin: "#F0D7B4" },
    },
    ni: {
      id: "ni",
      file_id: "char_ni",
      mech: "can_swap",
      display_name: "霓儿",
      epithet: "轻灵星使",
      pronoun: "她",
      portrait: "m7-unified/portraits/portrait_ni.png",
      sprite: "m7-unified/characters/char_ni",
      // 紫藤 + 薄纱 + 眨眼星屑
      colors: { cloak: "#6E5B8A", sheer: "#B9A7D1", gold: "#F5DE9E", spark: "#E2B659", hair: "#2E241C", skin: "#F0D7B4" },
    },
    man: {
      id: "man",
      file_id: "char_man",
      mech: "push_strength",
      display_name: "小满",
      epithet: "同行学徒",
      pronoun: "她",
      portrait: "m7-unified/portraits/portrait_man.png",
      sprite: "m7-unified/characters/char_man",
      // 暖褐 + 铜灯
      colors: { cloak: "#6B5340", brass: "#D4A143", lamp: "#E2B659", skin: "#F0D7B4" },
    },
    yinying: {
      id: "yinying",
      file_id: "fx_yinying",
      mech: "clone",
      display_name: "银影",
      epithet: "镜中影",
      pronoun: "那道影",
      portrait: "m7-unified/portraits/portrait_yinying.png",
      sprite: "m7-unified/characters/fx_yinying",
      // 月白水银 + 淡湖青（非实心铜金）
      colors: { wash: "rgba(232, 238, 242, 0.45)", outline: "#D7E4EA", inner: "#A9C4CE" },
    },
  };

  const TERMS = {
    hero: "星灯灵",
    goal: "归星座",
    goal_alt: "星灯台",
    push: "顶灯前行",
    pull: "牵星",
    swap: "眨眼换位",
    switch_hero: "交灯",
    seam: "星页折痕",
    seam_world: "星图接缝",
    mirror_activate: "唤镜",
    mirror_fixed: "钉镜",
    mirror_push: "走镜",
    clone: "银影",
    lily: "荷舟",
    wait: "等潮",
    pebble: "踏脚星石",
    water: "星渠",
    beam: "虹缕",
    gate: "虹门",
    prism: "折光棱",
    crate: "星箱",
    win: "灯亮了",
  };

  const WORLDS = {
    clockwork_north: {
      id: "north",
      name: "北·齿轮工坊",
      enter: "星灯熄了一角。从这间齿轮工坊，把它们请回来。",
      clear: "灯火重新咬合。工坊又听得见自己的心跳。",
      clear_alt: "一排星箱归了位，铜齿轮轻轻点了点头。",
    },
    mirror_east: {
      id: "east",
      name: "东·水银镜厅",
      enter: "两臂镜子不转，只肯对望。影会走，人也走。",
      clear: "银影叠回本人，厅里只留下一痕月白。",
      clear_alt: "对岸的自己走回来，镜子重新安静。",
    },
    tidal_south: {
      id: "south",
      name: "南·潮汐浮萍渠",
      enter: "渠水有自己的节拍。踩上荷舟，先听一听潮。",
      clear: "荷舟轻轻靠岸。这一拍，刚刚好。",
      clear_alt: "潮停在该停的地方，星灯台亮了一圈。",
    },
    prism_west: {
      id: "west",
      name: "西·棱镜光室",
      enter: "六缕光各有颜色，也各有形状。把门请开就好。",
      clear: "虹门应声打开，光路自己把路认了回来。",
      clear_alt: "颜色与纹样一并归位，光室重新通透。",
    },
    fusion: {
      id: "seam",
      name: "星图接缝",
      poetic_title: "终章·星页接缝",
      enter: "星图在这里折过。一页过不去的，翻到背面看看。",
      clear: "折痕抚平了一点。两页星图，重新能对上。",
      clear_alt: "两边的规矩握了一次手，路就通了。",
    },
    hidden: {
      id: "hidden",
      name: "秘星·隐藏星象",
      poetic_title: "外篇·秘星图",
      enter: "折痕之外，还有一页没写进目录的星象。",
      clear: "这一颗秘星也亮了。星图多了一笔温柔的旁注。",
      clear_alt: "隐藏的星线接上了。阿澄把灯又端稳了一些。",
      epilogue: "四页星图重新能读，秘星也归了位。星盘阁的灯，一夜都没再灭。",
    },
  };

  const LEVELS = {
    north_01: { title: "灯前一箱", speaker: "阿澄", whisper: "在棋盘上滑动来走：上北、下南、左西、右东。短按不会动。把眼前的星箱推开，自己站上灯台。" },
    north_02: { title: "并排前行", speaker: "阿澄", whisper: "两只箱子可以一起走，别拆开推。" },
    north_03: { title: "身后一铃", speaker: "素铃", whisper: "它不肯被推。站到箱前、背对箱子，再朝离开箱子的方向滑动一步，即可牵回来。在棋盘上滑动来走：向上是北，向下是南，向左是西，向右是东；轻点或很短的拖动不会移动。" },
    north_04: { title: "邻座对调", speaker: "霓儿", whisper: "别绕远路。和旁边的星箱换个位置就好。" },
    north_05: { title: "交灯牵箱", speaker: "阿澄", whisper: "有些路我走得动。有些箱子，得请素铃牵。" },
    north_06: { title: "三箱长队", speaker: "阿澄", whisper: "前面排成一列，我就可以一起请走。" },
    north_07: { title: "铃纱交替", speaker: "霓儿", whisper: "我能换到她到不了的地方。然后，把铃交给她。" },
    north_08: { title: "三人一列", speaker: "阿澄", whisper: "这排星箱要一起动。换位置的事，问霓儿。" },
    north_09: { title: "三灯同归", speaker: "素铃", whisper: "三个人都要站上灯台。谁也少不了。" },
    east_01: { title: "对岸请过", speaker: "阿澄", whisper: "对着镜子唤一声，人会到对岸去。" },
    east_02: { title: "箱过镜去", speaker: "阿澄", whisper: "不用自己过。让星箱先从镜子里过去。" },
    east_03: { title: "把镜推近", speaker: "阿澄", whisper: "这面镜子可以推。推到合适的地方再唤。" },
    east_04: { title: "换到对岸", speaker: "阿澄", whisper: "站在镜臂上唤一声，人会换到对岸。镜子认的是落点。" },
    east_05: { title: "移镜送箱", speaker: "阿澄", whisper: "先把镜子挪到对的位置，再请星箱过去。" },
    east_06: { title: "镜走我走", speaker: "霓儿", whisper: "镜子一挪，对岸就不一样了。慢慢试。" },
    east_07: { title: "人箱分路", speaker: "阿澄", whisper: "站在两面相对的镜子中间，会多出一个银影。银影可以走另一边，人和箱子不必同路。" },
    east_08: { title: "双箱入镜", speaker: "阿澄", whisper: "两只箱子能一起推。推到镜子认得到的地方。" },
    east_09: { title: "廊中有隙", speaker: "素铃", whisper: "长廊中间多了一道隔断。推着镜子，找准能落进井的那一格。" },
    east_10: { title: "侧廊深井", speaker: "素铃", whisper: "先绕过侧廊的缺口，再把镜子推到能唤进深井的地方。" },
    east_11: { title: "三步移镜", speaker: "霓儿", whisper: "多推两格。对岸的灯台，会跟着镜子一起认路。" },
    east_12: { title: "箱入深井", speaker: "阿澄", whisper: "先把星箱送进更深的井。镜子要推到刚好能接住它的地方。" },
    east_13: { title: "先箱后身", speaker: "霓儿", whisper: "走廊尽头还有一只星箱。先送它，再把自己唤进井里。" },
    east_14: { title: "并箱走镜", speaker: "阿澄", whisper: "两只箱子要一起请。走镜推到位，再唤。" },
    east_15: { title: "深井移影", speaker: "素铃", whisper: "井更深了。镜子要再往前挪一挪。" },
    east_16: { title: "远镜自渡", speaker: "霓儿", whisper: "先把走镜推远，再把自己请到灯台上。" },
    east_17: { title: "井底星箱", speaker: "阿澄", whisper: "灯台被星箱占着。把走镜推到它看得见的地方，一唤就换过来。" },
    east_18: { title: "镜厅收束", speaker: "阿澄", whisper: "这一厅最长。推镜、唤影，把最后一盏灯请回来。" },
    hxm_01: { title: "折痕牵回", speaker: "素铃", whisper: "箱子在折痕那一头。先过镜，再轻轻牵。" },
    hxm_02: { title: "纱过折痕", speaker: "霓儿", whisper: "折痕那头的星箱，眨眼就能跟我换过来。" },
    hxm_03: { title: "整列过页", speaker: "阿澄", whisper: "这一列星箱要一口气推下去。站稳了再唤镜，折痕会把你折到对页。" },
    hxm_04: { title: "镜过折痕", speaker: "阿澄", whisper: "把能走的镜子推过折痕，对岸的路会变。" },
    hxm_05: { title: "两页同归", speaker: "阿澄", whisper: "这一页要两个人一起走。镜子也听折痕的。" },
    hxm_06: { title: "南格牵回", speaker: "素铃", whisper: "先从南边那一格走起。折痕那头的箱子，铃能牵回来。" },
    hxm_07: { title: "折页换位", speaker: "霓儿", whisper: "多走一步再眨眼。折痕那头的星箱会跟过来。" },
    hxm_08: { title: "南岸整列", speaker: "阿澄", whisper: "从南岸推过去。这一列都要过折痕。" },
    hxm_09: { title: "南侧走镜", speaker: "阿澄", whisper: "先把走镜推到位，再站到它南边唤镜。折痕会把镜路拐到对岸。" },
    hxm_10: { title: "双灯折页", speaker: "阿澄", whisper: "两个人、两盏灯。折痕这边和那边，都要归位。" },
    hxm_11: { title: "短折过影", speaker: "素铃", whisper: "这一折很短。唤一声，人就到了那一页。" },
    south_01: { title: "踏上荷舟", speaker: "素铃", whisper: "先踏上这片荷叶，水会自己送你向前。" },
    south_02: { title: "等潮靠岸", speaker: "素铃", whisper: "别急着下。让荷舟自己漂到对岸。" },
    south_03: { title: "中流上岸", speaker: "阿澄", whisper: "灯台在中途的岸上。到了就上岸，别漂过。" },
    south_04: { title: "换叶过渠", speaker: "霓儿", whisper: "这一叶到不了。对齐的时候，换到那一叶去。" },
    south_05: { title: "一舟两人", speaker: "阿澄", whisper: "我先下船。荷舟还会再来，请她接着坐。点下方「交灯」。" },
    south_06: { title: "只等那拍", speaker: "素铃", whisper: "只有正对灯台的那一拍，可以上岸。" },
    south_07: { title: "双萍靠岸", speaker: "素铃", whisper: "两片浮萍轮流接你。等到东岸灯台亮起的那一格。" },
    south_08: { title: "长潮一拍", speaker: "阿澄", whisper: "这一渠要多等几拍。别早下，也别漂过。" },
    south_09: { title: "双叶南渡", speaker: "霓儿", whisper: "北叶到不了。对齐的时候，换到南叶去。" },
    south_10: { title: "双萍入湾", speaker: "素铃", whisper: "换萍、再换萍，停在港湾里那盏灯的正中。" },
    south_11: { title: "同舟交灯", speaker: "阿澄", whisper: "我先下船。荷舟还会漂来，请她接着坐。" },
    south_12: { title: "错拍换乘", speaker: "霓儿", whisper: "两叶错开一拍。对齐的那一瞬，换过去。" },
    south_13: { title: "长渠守拍", speaker: "素铃", whisper: "很长的一渠。只守正对灯台的那一拍。" },
    south_14: { title: "潮汐终章", speaker: "阿澄", whisper: "南渠的最后一页。换乘、等潮，把灯请回来。" },
    west_01: { title: "黄日启门", speaker: "阿澄", whisper: "黄太阳的光打到门上，门就会开。" },
    west_02: { title: "一光两门", speaker: "阿澄", whisper: "同一缕日光，要照亮两道门才过得去。" },
    west_03: { title: "橙光越水", speaker: "霓儿", whisper: "走进橙菱形的光里，可以越过没有桥的水。" },
    west_04: { title: "跃水入门", speaker: "阿澄", whisper: "先借橙光越水，再让黄日把虹门打开。" },
    west_05: { title: "同光两跃", speaker: "阿澄", whisper: "两人共用这一根橙光。点下方「交灯」，让该过的人走；我先过，再把灯交给后来的人。" },
    west_06: { title: "紫星一闪", speaker: "霓儿", whisper: "踏进紫星的光，整条路会一下子送到头。" },
    west_07: { title: "越渠双门", speaker: "阿澄", whisper: "先借橙光越水，再让同一缕黄日连开两道门。" },
    west_08: { title: "跃渠长廊", speaker: "阿澄", whisper: "越水开门之后，东边还有一段要慢慢走完的长廊。" },
    west_09: { title: "双渠启门", speaker: "阿澄", whisper: "两道橙光、一道黄门。跳过两条水渠，门才会让路。" },
    west_10: { title: "双跃启门", speaker: "阿澄", whisper: "先连跳两条水，再借黄日照亮虹门，走到灯台。" },
    west_11: { title: "同柱让路", speaker: "阿澄", whisper: "这根橙光要让给后来的人。我先过。" },
    west_12: { title: "三门紫收", speaker: "霓儿", whisper: "橙光越水，黄日开三门，最后借紫星收束到南岸。" },
    west_13: { title: "同柱双灯", speaker: "阿澄", whisper: "这根橙光要分给两个人。我先过，再换你上灯台。" },
    west_14: { title: "光室终章", speaker: "阿澄", whisper: "越水、开门、再借紫星落到南岸。西厅最后一页。" },
    fusion_m2_01: { title: "乘潮推箱", speaker: "阿澄", whisper: "先乘荷舟上岸。灯台上还压着一只星箱。" },
    fusion_m2_02: { title: "推开再跃", speaker: "阿澄", whisper: "先把堵住窄路的星箱推开，再借橙光越水。" },
    fusion_m2_03: { title: "乘潮唤镜", speaker: "素铃", whisper: "漂到镜子认得到的格子，再唤一声。" },
    fusion_m2_04: { title: "跃入镜井", speaker: "霓儿", whisper: "越水之后，要站在镜子刚好够得到的地方。" },
    fusion_m2_05: { title: "转岸越水", speaker: "阿澄", whisper: "先借荷舟转到那一岸，再找橙光越水。" },
    fusion_m2_06: { title: "转岸紫闪", speaker: "素铃", whisper: "先转过隔开的那一岸，再让紫光把你送走。" },
    fusion_m2_07: { title: "远岸清槽", speaker: "阿澄", whisper: "先把拦住荷舟的星箱推开。漂到渠尾，再把压着灯台的那只顶开。" },
    fusion_m2_08: { title: "深井橙跃", speaker: "阿澄", whisper: "窄廊里的箱子要先请开，橙光才会认路。" },
    fusion_m2_09: { title: "长潮推灯", speaker: "素铃", whisper: "潮更长了。漂上岸后，站到星箱底下，用铃把它从灯台上牵开。" },
    fusion_m2_10: { title: "光桥入井", speaker: "霓儿", whisper: "借橙光越水，停在镜子刚好对得上的那一格。" },
    fusion_m2_11: { title: "转岸长跃", speaker: "阿澄", whisper: "先借荷舟转岸，再找那缕更远的橙光。" },
    fusion_m2_12: { title: "北岸紫驰", speaker: "素铃", whisper: "从北岸走起。转过隔墙，紫光会把你送到头。" },
    fusion_m2_13: { title: "三域同潮", speaker: "阿澄", whisper: "潮、岸、橙光要接在同一条路上。别拆开想。" },
    fusion_m2_14: { title: "日门归潮", speaker: "阿澄", whisper: "黄日先把门请开。荷舟会把你送到灯台。" },
    // —— 外篇·秘星 / 隐藏星象（跨域融合挑战）——
    hidden_01: { title: "长渠换灯", speaker: "霓儿", whisper: "渠比记忆里更长。上岸后别硬推，和灯台上的星箱眨眼换个位。" },
    hidden_02: { title: "深井跃光", speaker: "阿澄", whisper: "把堵住井口的星箱请开，橙光才会认路。" },
    hidden_03: { title: "远岸唤影", speaker: "素铃", whisper: "漂到对岸，把走镜再推远一格，退回它够得着的地方再唤。" },
    hidden_04: { title: "光桥入镜", speaker: "霓儿", whisper: "借橙光越水，停在镜子刚好对得上的那一格。" },
    hidden_05: { title: "潮尽紫驰", speaker: "素铃", whisper: "荷舟送到那一岸。紫星的光会一下子送到头。" },
    hidden_06: { title: "折页牵星", speaker: "素铃", whisper: "先走到折痕这边。箱子在对面，铃能牵回来。" },
    hidden_07: { title: "双箱压灯", speaker: "阿澄", whisper: "灯台被两只星箱压着。上岸后，一口气把它们一起推开。" },
    hidden_08: { title: "移镜过页", speaker: "阿澄", whisper: "这面走镜要先推到位，折痕那头才会亮。" },
    hidden_09: { title: "换位借光", speaker: "霓儿", whisper: "别硬推。和星箱换一下，再踏进橙光。" },
    hidden_10: { title: "窄道光井", speaker: "阿澄", whisper: "北侧被墙挡住。把走镜推进橙光里，让光拐个弯，再顺着它跃过去。" },
    hidden_11: { title: "南岸登舟", speaker: "阿澄", whisper: "我在南岸。先回到荷舟上，再去找那缕橙光。" },
    hidden_12: { title: "纱过远箱", speaker: "霓儿", whisper: "折痕那头的箱子更远。眨眼换过来就好。" },
    hidden_13: { title: "日门乘潮", speaker: "阿澄", whisper: "荷舟往西漂。上岸后踏进紫光，日门会把你稳稳停在灯台上。" },
    hidden_14: { title: "秘星收束", speaker: "素铃", whisper: "这一页更长。转过岸，再借橙光，把最后一盏灯请回来。" },
    hidden_15: { title: "更远清槽", speaker: "阿澄", whisper: "渠又长了一截。上岸，再请开灯台上的星箱。" },
    hidden_16: { title: "深井再跃", speaker: "阿澄", whisper: "箱子卡得更深。请开它，橙光才会亮。" },
    hidden_17: { title: "北岸紫页", speaker: "素铃", whisper: "从北岸起程。转过岸，紫星会一下子送到头。" },
    hidden_18: { title: "窄廊光井", speaker: "霓儿", whisper: "北侧更窄。顺着橙光，走进镜井。" },
    hidden_19: { title: "潮与橙柱", speaker: "阿澄", whisper: "乘潮过折缝，再借北向橙光跃上南岸的灯台。" },
    hidden_20: { title: "百灯终注", speaker: "阿澄", whisper: "星图第一百笔。转岸、借光，把最后一盏秘星请回来。" },
  };

  const SPEAKER_TO_CHAR = {
    阿澄: "cheng", 素铃: "suling", 霓儿: "ni", 小满: "man", 银影: "yinying",
    素鈴: "suling", 霓兒: "ni", 小滿: "man", 銀影: "yinying",
    Cheng: "cheng", Suling: "suling", Ni: "ni", Man: "man", Silver: "yinying",
    アチェン: "cheng", スーリン: "suling", ニィ: "ni", シャオマン: "man", ギンエイ: "yinying",
  };

  const MECHANISM_INTRO_LEVELS = new Set([
    "north_01", "north_03", "north_04", "north_05",
    "east_01", "east_03", "east_04", "east_07",
    "south_01", "south_02",
    "west_01", "west_03", "west_06",
    "hxm_01", "fusion_m2_01",
    "hidden_01", "hidden_13",
  ]);

  const SECTOR_CLEAR_LEVELS = new Set([
    "north_09", "east_08", "east_18", "south_06", "south_14", "west_06", "west_14",
    "hxm_05", "hxm_11", "fusion_m2_06", "fusion_m2_14",
    "hidden_14", "hidden_20",
  ]);

  function worldKeyFromRaw(raw) {
    const w = String(raw || "").toLowerCase();
    if (w.indexOf("hidden") >= 0 || w.indexOf("secret") >= 0) return "hidden";
    if (w.indexOf("east") >= 0 || w.indexOf("mercury") >= 0 || w.indexOf("mirror") >= 0) return "mirror_east";
    if (w.indexOf("south") >= 0 || w.indexOf("tidal") >= 0) return "tidal_south";
    if (w.indexOf("west") >= 0 || w.indexOf("prism") >= 0) return "prism_west";
    if (w.indexOf("hxm") >= 0 || w.indexOf("fusion") >= 0 || w.indexOf("hub") >= 0 || w.indexOf("seam") >= 0) {
      return "fusion";
    }
    return "clockwork_north";
  }

  function sectorIdFromLevel(levelId) {
    const id = String(levelId || "");
    if (id.startsWith("hidden_")) return "hidden";
    if (id.startsWith("north_")) return "north";
    if (id.startsWith("east_")) return "east";
    if (id.startsWith("south_")) return "south";
    if (id.startsWith("west_")) return "west";
    return "seam";
  }

  function localizeCharacter(id) {
    const base = CHARACTERS[id];
    if (!base) return null;
    return {
      ...base,
      display_name: I18n.t(`characters.${id}.display_name`, null, base.display_name),
      epithet: I18n.t(`characters.${id}.epithet`, null, base.epithet),
      pronoun: I18n.t(`characters.${id}.pronoun`, null, base.pronoun),
    };
  }

  function localizeWorld(key) {
    const base = WORLDS[key] || WORLDS.clockwork_north;
    const id = base.id || key;
    const prefix = `worlds.${key}`;
    const out = {
      ...base,
      name: I18n.t(`${prefix}.name`, null, base.name),
      enter: I18n.t(`${prefix}.enter`, null, base.enter),
      clear: I18n.t(`${prefix}.clear`, null, base.clear),
      clear_alt: I18n.t(`${prefix}.clear_alt`, null, base.clear_alt),
    };
    if (base.poetic_title != null || I18n.has(`${prefix}.poetic_title`)) {
      out.poetic_title = I18n.t(`${prefix}.poetic_title`, null, base.poetic_title || "");
    }
    if (base.epilogue != null || I18n.has(`${prefix}.epilogue`)) {
      out.epilogue = I18n.t(`${prefix}.epilogue`, null, base.epilogue || "");
    }
    out.id = id;
    return out;
  }

  function term(key) {
    return I18n.t(`terms.${key}`, null, TERMS[key] || key);
  }

  const TERMS_I18N = new Proxy(TERMS, {
    get(target, prop) {
      if (typeof prop !== "string") return target[prop];
      if (prop in target || I18n.has(`terms.${prop}`)) return term(prop);
      return target[prop];
    },
  });

  function bubbleLineForHiddenIntro(levelId) {
    if (levelId !== "hidden_01") return null;
    const speaker = I18n.t("characters.cheng.display_name", null, "阿澄");
    const whisper = localizeWorld("hidden").enter;
    return {
      speaker,
      whisper,
      text: speaker + "：" + whisper,
    };
  }

  function epilogueLine() {
    return localizeWorld("hidden").epilogue;
  }

  function levelCopy(levelId) {
    if (I18n.has(`levels.${levelId}.title`)) {
      const row = I18n.level(levelId);
      return {
        title: row.title,
        whisper: row.whisper,
        speaker: row.speaker,
        speakerId: row.speakerId,
      };
    }
    return LEVELS[levelId] || null;
  }

  function levelTitle(levelId) {
    const c = levelCopy(levelId);
    return c ? c.title : levelId;
  }

  function worldCopy(rawWorld) {
    return localizeWorld(worldKeyFromRaw(rawWorld));
  }

  function characterForSpeaker(name) {
    let id = SPEAKER_TO_CHAR[name];
    if (!id) {
      for (const cid of Object.keys(CHARACTERS)) {
        if (I18n.t(`characters.${cid}.display_name`, null, CHARACTERS[cid].display_name) === name) {
          id = cid;
          break;
        }
      }
    }
    return id ? localizeCharacter(id) : null;
  }

  function characterForHero(entity) {
    if (!entity) return localizeCharacter("cheng");
    if (entity.pull) return localizeCharacter("suling");
    if (entity.swap) return localizeCharacter("ni");
    if (entity.push >= 2 || entity.push) return localizeCharacter("cheng");
    return localizeCharacter("cheng");
  }

  /** Dual-push levels: second push hero can be 小满. */
  function resolvePushVariant(entity, heroes) {
    if (!entity || entity.pull || entity.swap) return characterForHero(entity);
    const pushers = (heroes || []).filter((h) => h.kind === 0 && !h.pull && !h.swap);
    if (pushers.length >= 2) {
      const sorted = pushers.slice().sort((a, b) => a.id - b.id);
      if (entity.id === sorted[1].id) return localizeCharacter("man");
    }
    return localizeCharacter("cheng");
  }

  function bubbleLine(levelId) {
    const c = levelCopy(levelId);
    if (!c) return null;
    return { speaker: c.speaker, whisper: c.whisper, text: c.speaker + "：" + c.whisper };
  }

  /**
   * First line on entering a level. The level's own mechanic whisper wins
   * over the realm poem. On the first visit to a realm the poem may follow.
   */
  function resolveEnterBubble(levelId, opts) {
    const o = opts || {};
    const copy = levelCopy(levelId);
    const sector = sectorIdFromLevel(levelId);
    const world = sector === "hidden"
      ? localizeWorld("hidden")
      : localizeWorld(worldKeyFromRaw(o.worldRaw || sector));
    const poem = world && world.enter
      ? { speaker: world.name, text: world.enter }
      : null;
    if (copy && copy.whisper) {
      return {
        kind: "whisper",
        speaker: copy.speaker,
        text: copy.whisper,
        poemAfter: o.sectorSeen ? null : poem,
      };
    }
    if (!o.sectorSeen && poem) {
      return { kind: "sector", speaker: poem.speaker, text: poem.text, poemAfter: null };
    }
    return null;
  }

  return {
    CHARACTERS,
    TERMS: TERMS_I18N,
    WORLDS,
    LEVELS,
    MECHANISM_INTRO_LEVELS,
    SECTOR_CLEAR_LEVELS,
    worldKeyFromRaw,
    sectorIdFromLevel,
    levelCopy,
    levelTitle,
    worldCopy,
    characterForSpeaker,
    characterForHero,
    resolvePushVariant,
    bubbleLine,
    resolveEnterBubble,
    bubbleLineForHiddenIntro,
    epilogueLine,
    localizeCharacter,
    localizeWorld,
    term,
  };
})();

export default Narrative;
