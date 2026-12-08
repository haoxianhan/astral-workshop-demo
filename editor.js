import { I18n } from "./i18n.js";
/**
 * Milestone 3 + PR-C Pro — picture-book offline level editor helpers.
 * Undo/Redo stack, full N/E/S/W tiles+entities, crease (seam) + currents editing.
 * Builds valid level JSON matching core schema; does not touch WASM itself.
 */
export const LevelEditor = (() => {
  const TILES = [
    "floor", "wall", "water", "goal", "bridge", "sunken_bridge",
    "gate_closed", "gate_open", "phase_wall",
  ];
  const ENTITIES = ["hero", "box", "mirror", "lily_pad", "skipping_stone", "beam_emitter"];
  const CURRENT_DIRS = ["N", "S", "E", "W", "none"];
  const TOOL_SEAM_V = "seam_v";
  const TOOL_SEAM_H = "seam_h";
  const TOOL_CURRENT = "current";
  const MAX_HISTORY = 80;

  const PALETTE_KEYS = Object.freeze({
    floor: "ui.palette.floor", wall: "ui.palette.wall", water: "ui.palette.water", goal: "ui.palette.goal", bridge: "ui.palette.bridge",
    sunken_bridge: "ui.palette.sunken_bridge", gate_closed: "ui.palette.gate_closed", gate_open: "ui.palette.gate_open", phase_wall: "ui.palette.phase_wall",
    hero: "ui.palette.hero", box: "ui.palette.box", mirror: "ui.palette.mirror", lily_pad: "ui.palette.lily_pad",
    skipping_stone: "ui.palette.skipping_stone", beam_emitter: "ui.palette.beam_emitter", erase: "ui.palette.erase",
    seam_v: "ui.palette.seam_v", seam_h: "ui.palette.seam_h", current: "ui.palette.current",
  });
  const PALETTE_LABELS = new Proxy({}, {
    get(_t, prop) {
      if (typeof prop !== "string") return undefined;
      const key = PALETTE_KEYS[prop];
      return key ? I18n.t(key) : prop;
    },
  });

  const DOMAIN_GROUP_DEFS = Object.freeze([
    {
      id: "north",
      labelKey: "ui.palette.domainNorth",
      brushes: ["floor", "wall", "goal", "hero", "box", "erase"],
    },
    {
      id: "east",
      labelKey: "ui.palette.domainEast",
      brushes: ["floor", "wall", "goal", "hero", "mirror", "box", "erase"],
    },
    {
      id: "south",
      labelKey: "ui.palette.domainSouth",
      brushes: ["floor", "wall", "water", "bridge", "sunken_bridge", "goal", "hero", "lily_pad", "skipping_stone", "current", "erase"],
    },
    {
      id: "west",
      labelKey: "ui.palette.domainWest",
      brushes: ["floor", "wall", "goal", "gate_closed", "gate_open", "phase_wall", "hero", "beam_emitter", "box", "erase"],
    },
    {
      id: "seam",
      labelKey: "ui.palette.domainSeam",
      brushes: ["seam_v", "seam_h", "floor", "wall", "goal", "hero", "erase"],
    },
  ]);
  const DOMAIN_GROUPS = DOMAIN_GROUP_DEFS.map((g) => new Proxy(g, {
    get(target, prop) {
      if (prop === "label") return I18n.t(target.labelKey);
      return target[prop];
    },
  }));

  function blankLevel(w, h) {
    const width = Math.max(3, Math.min(16, w | 0));
    const height = Math.max(3, Math.min(16, h | 0));
    const tiles = [];
    const currents = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const edge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
        tiles.push(edge ? "wall" : "floor");
        currents.push("none");
      }
    }
    return {
      schema_version: 1,
      rule_version: "m0-v1.0",
      level_id: "custom_draft",
      world_or_fusion: "clockwork_north",
      grid: { width, height, wrap_edges: false },
      seams: { vertical_x: null, horizontal_y: null },
      tiles,
      currents,
      entities: [],
      intended_mechanisms: ["push_single"],
      golden_solution: [],
      originality_checked: true,
      verification: { min_steps: 0, solver_status: "ugc_draft", final_state_hash: "0" },
    };
  }

  function cloneLevel(level) {
    return JSON.parse(JSON.stringify(level));
  }

  function ensureCurrents(level) {
    const cells = level.grid.width * level.grid.height;
    if (!Array.isArray(level.currents) || level.currents.length !== cells) {
      level.currents = new Array(cells).fill("none");
    }
    return level;
  }

  function idx(level, x, y) {
    return y * level.grid.width + x;
  }

  function setTile(level, x, y, tile) {
    if (x < 0 || y < 0 || x >= level.grid.width || y >= level.grid.height) return level;
    level.tiles[idx(level, x, y)] = tile;
    if (tile === "wall") {
      level.entities = level.entities.filter((e) => !(e.x === x && e.y === y));
      ensureCurrents(level);
      level.currents[idx(level, x, y)] = "none";
    }
    return level;
  }

  function setCurrent(level, x, y, dir) {
    if (x < 0 || y < 0 || x >= level.grid.width || y >= level.grid.height) return level;
    ensureCurrents(level);
    const d = CURRENT_DIRS.indexOf(dir) >= 0 ? dir : "none";
    level.currents[idx(level, x, y)] = d;
    return level;
  }

  function cycleCurrent(level, x, y) {
    ensureCurrents(level);
    const cur = level.currents[idx(level, x, y)] || "none";
    const i = CURRENT_DIRS.indexOf(cur);
    const next = CURRENT_DIRS[(i + 1) % CURRENT_DIRS.length];
    return setCurrent(level, x, y, next);
  }

  function setSeam(level, axis, value) {
    if (!level.seams) level.seams = { vertical_x: null, horizontal_y: null };
    if (axis === "v" || axis === "vertical_x") {
      if (value == null || value < 1 || value >= level.grid.width - 1) level.seams.vertical_x = null;
      else level.seams.vertical_x = value | 0;
    } else if (axis === "h" || axis === "horizontal_y") {
      if (value == null || value < 1 || value >= level.grid.height - 1) level.seams.horizontal_y = null;
      else level.seams.horizontal_y = value | 0;
    }
    return level;
  }

  function toggleSeamAt(level, axis, cell) {
    if (!level.seams) level.seams = { vertical_x: null, horizontal_y: null };
    if (axis === "v") {
      const cur = level.seams.vertical_x;
      level.seams.vertical_x = cur === cell ? null : cell;
      if (level.seams.vertical_x != null &&
          (level.seams.vertical_x < 1 || level.seams.vertical_x >= level.grid.width - 1)) {
        level.seams.vertical_x = null;
      }
    } else {
      const cur = level.seams.horizontal_y;
      level.seams.horizontal_y = cur === cell ? null : cell;
      if (level.seams.horizontal_y != null &&
          (level.seams.horizontal_y < 1 || level.seams.horizontal_y >= level.grid.height - 1)) {
        level.seams.horizontal_y = null;
      }
    }
    return level;
  }

  function entityAt(level, x, y) {
    return (level.entities || []).find((e) => e.x === x && e.y === y) || null;
  }

  function removeEntityAt(level, x, y) {
    level.entities = (level.entities || []).filter((e) => !(e.x === x && e.y === y));
    return level;
  }

  function nextId(level) {
    let m = 0;
    for (const e of level.entities || []) m = Math.max(m, e.id | 0);
    return m + 1;
  }

  function makeEntity(kind, x, y, id) {
    const base = { id, kind, x, y };
    if (kind === "hero") {
      return Object.assign(base, {
        is_active: true,
        capabilities: { push_strength: 1, can_pull: false, can_swap: false },
      });
    }
    if (kind === "box") {
      return Object.assign(base, { pushable: true, pullable: true, swappable: true });
    }
    if (kind === "mirror") {
      return Object.assign(base, { mirror_fixed: true, arm_a: "E", arm_b: "S", pushable: false });
    }
    if (kind === "lily_pad") {
      return Object.assign(base, { pad_drift: "E" });
    }
    if (kind === "beam_emitter") {
      return Object.assign(base, { beam_dir: "E", beam_color: 1 });
    }
    if (kind === "skipping_stone") {
      return Object.assign(base, { pushable: true });
    }
    return base;
  }

  function placeEntity(level, kind, x, y) {
    if (x < 0 || y < 0 || x >= level.grid.width || y >= level.grid.height) return level;
    const tile = level.tiles[idx(level, x, y)];
    if (tile === "wall") return level;
    removeEntityAt(level, x, y);
    if (kind === "hero") {
      for (const e of level.entities) {
        if (e.kind === "hero") e.is_active = false;
      }
    }
    level.entities.push(makeEntity(kind, x, y, nextId(level)));
    return level;
  }

  const DIR_CYCLE = ["N", "E", "S", "W"];

  function rotateEntityProps(level, x, y) {
    const e = entityAt(level, x, y);
    if (!e) return level;
    if (e.kind === "mirror") {
      const ia = DIR_CYCLE.indexOf(e.arm_a);
      const ib = DIR_CYCLE.indexOf(e.arm_b);
      e.arm_a = DIR_CYCLE[(ia + 1) % 4];
      e.arm_b = DIR_CYCLE[(ib + 1) % 4];
    } else if (e.kind === "lily_pad") {
      const i = DIR_CYCLE.indexOf(e.pad_drift || "E");
      e.pad_drift = DIR_CYCLE[(i + 1) % 4];
    } else if (e.kind === "beam_emitter") {
      const i = DIR_CYCLE.indexOf(e.beam_dir || "E");
      e.beam_dir = DIR_CYCLE[(i + 1) % 4];
      e.beam_color = ((e.beam_color || 1) % 6) + 1;
    } else if (e.kind === "hero" && e.capabilities) {
      const p = (e.capabilities.push_strength | 0) || 1;
      e.capabilities.push_strength = p >= 3 ? 1 : p + 1;
      e.capabilities.can_pull = !e.capabilities.can_pull;
    }
    return level;
  }

  function resize(level, w, h) {
    const next = blankLevel(w, h);
    const mw = Math.min(level.grid.width, next.grid.width);
    const mh = Math.min(level.grid.height, next.grid.height);
    ensureCurrents(level);
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        next.tiles[idx(next, x, y)] = level.tiles[idx(level, x, y)];
        next.currents[idx(next, x, y)] = level.currents[idx(level, x, y)] || "none";
      }
    }
    next.entities = (level.entities || []).filter(
      (e) => e.x > 0 && e.y > 0 && e.x < next.grid.width - 1 && e.y < next.grid.height - 1
    );
    for (let x = 0; x < next.grid.width; x++) {
      next.tiles[idx(next, x, 0)] = "wall";
      next.tiles[idx(next, x, next.grid.height - 1)] = "wall";
    }
    for (let y = 0; y < next.grid.height; y++) {
      next.tiles[idx(next, 0, y)] = "wall";
      next.tiles[idx(next, next.grid.width - 1, y)] = "wall";
    }
    if (level.seams) {
      next.seams = {
        vertical_x:
          level.seams.vertical_x != null &&
          level.seams.vertical_x > 0 &&
          level.seams.vertical_x < next.grid.width - 1
            ? level.seams.vertical_x
            : null,
        horizontal_y:
          level.seams.horizontal_y != null &&
          level.seams.horizontal_y > 0 &&
          level.seams.horizontal_y < next.grid.height - 1
            ? level.seams.horizontal_y
            : null,
      };
    }
    next.world_or_fusion = level.world_or_fusion || next.world_or_fusion;
    next.level_id = level.level_id || next.level_id;
    return next;
  }

  function validateDraft(level) {
    const errors = [];
    if (!level || !level.grid) errors.push(I18n.t("ui.editor.errMissingGrid"));
    const heroes = (level.entities || []).filter((e) => e.kind === "hero");
    if (!heroes.length) errors.push(I18n.t("ui.editor.errNeedHero"));
    const goals = (level.tiles || []).filter((t) => t === "goal").length;
    if (!goals) errors.push(I18n.t("ui.editor.errNeedGoal"));
    const cells = level.grid.width * level.grid.height;
    if ((level.tiles || []).length !== cells) errors.push(I18n.t("ui.editor.errTileMismatch"));
    return { ok: errors.length === 0, errors };
  }

  function toJSON(level) {
    const v = validateDraft(level);
    const out = cloneLevel(level);
    if (!out.level_id) out.level_id = "custom_draft";
    ensureCurrents(out);
    const heroes = out.entities.filter((e) => e.kind === "hero");
    if (heroes.length) {
      heroes.forEach((h, i) => { h.is_active = i === 0 ? true : !!h.is_active; });
      if (!heroes.some((h) => h.is_active)) heroes[0].is_active = true;
    }
    out.verification = out.verification || {
      min_steps: 0, solver_status: "ugc_draft", final_state_hash: "0",
    };
    // Drop all-none currents to keep shortcodes compact when unused.
    const hasCurrent = out.currents.some((c) => c && c !== "none" && c !== "None");
    if (!hasCurrent) delete out.currents;
    return { level: out, validation: v, text: JSON.stringify(out) };
  }

  /**
   * Apply a brush stroke. Returns true if the level mutated.
   */
  function applyBrush(level, brush, x, y, opts = {}) {
    const before = JSON.stringify(level);
    if (brush === "erase") {
      removeEntityAt(level, x, y);
      if (x > 0 && y > 0 && x < level.grid.width - 1 && y < level.grid.height - 1) {
        setTile(level, x, y, "floor");
        setCurrent(level, x, y, "none");
      }
    } else if (brush === TOOL_SEAM_V) {
      toggleSeamAt(level, "v", x);
    } else if (brush === TOOL_SEAM_H) {
      toggleSeamAt(level, "h", y);
    } else if (brush === TOOL_CURRENT || brush.indexOf("current_") === 0) {
      if (brush === TOOL_CURRENT) cycleCurrent(level, x, y);
      else setCurrent(level, x, y, brush.slice("current_".length));
    } else if (TILES.indexOf(brush) >= 0) {
      setTile(level, x, y, brush);
    } else if (ENTITIES.indexOf(brush) >= 0) {
      if (opts.rotateExisting && entityAt(level, x, y) && entityAt(level, x, y).kind === brush) {
        rotateEntityProps(level, x, y);
      } else {
        placeEntity(level, brush, x, y);
      }
    }
    return JSON.stringify(level) !== before;
  }

  function createHistory(initial, limit = MAX_HISTORY) {
    let stack = [cloneLevel(initial)];
    let cursor = 0;
    return {
      snapshot(level) {
        const next = cloneLevel(level);
        stack = stack.slice(0, cursor + 1);
        stack.push(next);
        if (stack.length > limit) {
          stack.shift();
        } else {
          cursor += 1;
        }
        return cursor;
      },
      undo() {
        if (cursor <= 0) return null;
        cursor -= 1;
        return cloneLevel(stack[cursor]);
      },
      redo() {
        if (cursor >= stack.length - 1) return null;
        cursor += 1;
        return cloneLevel(stack[cursor]);
      },
      canUndo() { return cursor > 0; },
      canRedo() { return cursor < stack.length - 1; },
      depth() { return cursor; },
      size() { return stack.length; },
      reset(level) {
        stack = [cloneLevel(level)];
        cursor = 0;
      },
      current() { return cloneLevel(stack[cursor]); },
    };
  }

  function allBrushes() {
    return [
      ...TILES,
      ...ENTITIES,
      TOOL_SEAM_V,
      TOOL_SEAM_H,
      TOOL_CURRENT,
      "erase",
    ];
  }

  return {
    TILES,
    ENTITIES,
    CURRENT_DIRS,
    TOOL_SEAM_V,
    TOOL_SEAM_H,
    TOOL_CURRENT,
    PALETTE_LABELS,
    DOMAIN_GROUPS,
    blankLevel,
    cloneLevel,
    ensureCurrents,
    setTile,
    setCurrent,
    cycleCurrent,
    setSeam,
    toggleSeamAt,
    placeEntity,
    removeEntityAt,
    entityAt,
    rotateEntityProps,
    resize,
    validateDraft,
    toJSON,
    applyBrush,
    createHistory,
    allBrushes,
  };
})();

export default LevelEditor;
