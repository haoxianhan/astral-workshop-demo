import { I18n } from "./i18n.js";
/**
 * PR-C — 10 curated offline AW1 shortcodes (verified solvable via astral_solver / WASM).
 * Covers north / east / south / west / seam; ready for one-tap play or re-edit.
 */
export const BUILTIN_CHALLENGES = Object.freeze([
  {
    id: "builtin_north_01",
    sourceLevelId: "north_01",
    title: "北域入门·星灯初亮",
    domain: "north",
    domainLabel: "北·齿轮工坊",
    minSteps: 2,
    shortcode: "AW1.QVcBAAcE__8BAQEBAQEBAQAAAAABAQEBAwEBAQEBAQEBAQEBAAIAAQEBBAQEBAEAAQIBDgQEBAQAAOdgmng",
  },
  {
    id: "builtin_east_01",
    sourceLevelId: "east_01",
    title: "东域入门·水银立镜",
    domain: "east",
    domainLabel: "东·水银镜厅",
    minSteps: 2,
    shortcode: "AW1.QVcBAAcF__8BAQEBAQEBAQAAAAAAAQEBAQEBAQEBAAMBAQEBAQEBAQEBAQACAAMBAQQEBAQBAAIBAQACAQQEAACXt9f5",
  },
  {
    id: "builtin_south_01",
    sourceLevelId: "south_01",
    title: "南域入门·潮汐初漾",
    domain: "south",
    domainLabel: "南·潮汐浮萍渠",
    minSteps: 2,
    shortcode: "AW1.QVcBAAYD__8BAQEBAQEBAAICAwEBAQEBAQEBBAQEBAQEBAQCAgQEBAQEBAQEAgABAQEEBAQEAQADAgEABAQCBAAAm7um8g",
  },
  {
    id: "builtin_west_01",
    sourceLevelId: "west_01",
    title: "西域入门·棱镜晨光",
    domain: "west",
    domainLabel: "西·棱镜光室",
    minSteps: 4,
    shortcode: "AW1.QVcBAAcE__8BAQEBAQEBAQAAAAYAAQEBAQEBAwEBAQEBAQEBAAIAAgEBBAQEBAEABQEBAAQEBAIAAIXmNho",
  },
  {
    id: "builtin_north_03",
    sourceLevelId: "north_03",
    title: "北域进阶·双推工坊",
    domain: "north",
    domainLabel: "北·齿轮工坊",
    minSteps: 8,
    shortcode: "AW1.QVcBAAcG__8BAQEBAQEBAQAAAAEBAQEAAQABAQEBAAAAAQEBAQEBAwEBAQEBAQEBAQEAAgACAwUEBAQEAAABAwMOBAQEBAAATSkEyw",
  },
  {
    id: "builtin_east_03",
    sourceLevelId: "east_03",
    title: "东域进阶·活镜回旋",
    domain: "east",
    domainLabel: "东·水银镜厅",
    minSteps: 3,
    shortcode: "AW1.QVcBAAgF__8BAQEBAQEBAQEAAAAAAAABAQEBAQEBAQEBAQEDAQEBAQEBAQEBAQEBAAIAAQEBBAQEBAEAAgIBEgMBBAQAAC2OCEM",
  },
  {
    id: "builtin_south_02",
    sourceLevelId: "south_02",
    title: "南域进阶·浮萍航道",
    domain: "south",
    domainLabel: "南·潮汐浮萍渠",
    minSteps: 4,
    shortcode: "AW1.QVcBAAgD__8BAQEBAQEBAQEAAgICAgMBAQEBAQEBAQEBBAQEBAQEBAQEBAICAgIEBAQEBAQEBAQEAgABAQEEBAQEAQADAgEABAQCBAAAUFvejw",
  },
  {
    id: "builtin_west_02",
    sourceLevelId: "west_02",
    title: "西域进阶·双色光程",
    domain: "west",
    domainLabel: "西·棱镜光室",
    minSteps: 5,
    shortcode: "AW1.QVcBAAkD__8BAQEBAQEBAQEBAAAGAAYAAwEBAQEBAQEBAQEAAgACAQEEBAQEAQAFAQEABAQEAgAALNxq4w",
  },
  {
    id: "builtin_hxm_01",
    sourceLevelId: "hxm_01",
    title: "折痕初遇·双页对齐",
    domain: "seam",
    domainLabel: "星图接缝",
    minSteps: 7,
    shortcode: "AW1.QVcBAAcGBP8BAQEBAQEBAQAAAAABAQEBAAAAAQEBAQEBAQEBAQADAQEBAQEBAQEBAQEAAwADAQUEBAQEAAABBAEOBAQEBAAAAgEBAAIBBAQAALFHNR0",
  },
  {
    id: "builtin_fusion_m2_01",
    sourceLevelId: "fusion_m2_01",
    title: "合流试炼·星页叠合",
    domain: "seam",
    domainLabel: "星图接缝",
    minSteps: 6,
    shortcode: "AW1.QVcBAAwEBf8BAQEBAQEBAQEBAQEBAQEAAAAAAwAAAAEBAAICAgICAgICAAEBAQEBAQEBAQEBAQEBBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQCAgICAgICAgQEBAQEBAQEBAQEBAQEAwABAgEEBAQEAQABBwEOBAQEBAAAAwICAAQEAgQAAKgaf50",
  },
]);

export function findBuiltin(id) {
  return BUILTIN_CHALLENGES.find((c) => c.id === id || c.sourceLevelId === id) || null;
}

export const BuiltinChallenges = { BUILTIN_CHALLENGES, findBuiltin };
export default BuiltinChallenges;


export function localizedBuiltin(ch) {
  if (!ch) return ch;
  return {
    ...ch,
    title: I18n.t(`builtin.${ch.id}.title`, null, ch.title),
    domainLabel: I18n.t(`builtin.${ch.id}.domainLabel`, null, ch.domainLabel),
  };
}
