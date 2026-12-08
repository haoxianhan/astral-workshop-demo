/**
 * Which touch actions the context bar may offer for the level now on screen.
 * Decides from entities and intended mechanisms, never from a world-id substring.
 */
const MIRROR_MECHANISMS = Object.freeze([
  "mirror_swap_self",
  "mirror_swap_object",
  "mirror_pushable",
  "mirror_dual_clone",
]);

const TIDE_MECHANISMS = Object.freeze([
  "lily_pad_drift",
  "contested_pad",
]);

function entityKind(entity) {
  if (!entity) return "";
  const kind = entity.kind;
  if (kind === 2 || kind === "mirror") return "mirror";
  if (kind === 3 || kind === "lily_pad") return "lily_pad";
  return typeof kind === "string" ? kind : "";
}

/**
 * @param {{entities?: Array<{kind?: string|number}>, intended_mechanisms?: string[]}|null|undefined} level
 * @returns {{wait: boolean, mirror: boolean, keys: string[]}}
 */
export function contextActionsForLevel(level) {
  const entities = (level && level.entities) || [];
  const mechanisms = new Set((level && level.intended_mechanisms) || []);
  const mirror = entities.some((e) => entityKind(e) === "mirror")
    || MIRROR_MECHANISMS.some((name) => mechanisms.has(name));
  const wait = entities.some((e) => entityKind(e) === "lily_pad")
    || TIDE_MECHANISMS.some((name) => mechanisms.has(name));
  const keys = [];
  if (wait) keys.push("Wait");
  if (mirror) keys.push("ActivateMirror");
  return { wait, mirror, keys };
}

export default contextActionsForLevel;
