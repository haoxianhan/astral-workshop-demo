/**
 * Pure read-only causal previews for board mechanics.
 * Mirrors core geometry (mirror fold / lily drift / adjacent swap) without touching
 * Simulation, Undo, or StateHash. Safe to call every frame.
 */
export const CausalPreview = (() => {
  const Dir = { N: 0, S: 1, E: 2, W: 3, None: 4 };
  const Kind = { Hero: 0, Box: 1, Mirror: 2, LilyPad: 3, SkippingStone: 4, BeamEmitter: 5 };
  const Tile = { Floor: 0, Wall: 1, Water: 2, Goal: 3, Bridge: 4, SunkenBridge: 5, GateClosed: 6, GateOpen: 7, PhaseWall: 8 };

  const DIR_DELTA = {
    N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0],
    0: [0, -1], 1: [0, 1], 2: [1, 0], 3: [-1, 0],
  };
  const DIR_NAME = { 0: "N", 1: "S", 2: "E", 3: "W", N: "N", S: "S", E: "E", W: "W" };
  const OPPOSITE = { N: "S", S: "N", E: "W", W: "E", 0: 1, 1: 0, 2: 3, 3: 2 };

  function normDir(d) {
    if (d == null || d === "" || d === "none" || d === "None") return null;
    if (typeof d === "number") return DIR_NAME[d] || null;
    const s = String(d).toUpperCase();
    return s === "N" || s === "S" || s === "E" || s === "W" ? s : null;
  }

  function step(p, dir) {
    const d = DIR_DELTA[dir];
    if (!d) return { x: p.x, y: p.y };
    return { x: p.x + d[0], y: p.y + d[1] };
  }

  function rotateCw(dir) {
    return ({ N: "E", E: "S", S: "W", W: "N" })[dir] || dir;
  }
  function rotateCcw(dir) {
    return ({ N: "W", W: "S", S: "E", E: "N" })[dir] || dir;
  }

  function inBounds(state, p) {
    return p.x >= 0 && p.y >= 0 && p.x < state.width && p.y < state.height;
  }

  function tileAt(state, p) {
    if (!inBounds(state, p)) return Tile.Wall;
    return state.tiles[p.y * state.width + p.x];
  }

  function entityAt(state, p, ignoreLily) {
    for (const e of state.entities || []) {
      if (e.x === p.x && e.y === p.y) {
        if (ignoreLily && e.kind === Kind.LilyPad) continue;
        return e;
      }
    }
    return null;
  }

  function parseSeams(state, levelMeta) {
    const s = (levelMeta && levelMeta.seams) || (state && state.seams) || {};
    const vx = s.vertical_x;
    const hy = s.horizontal_y;
    return {
      vertical_x: vx == null || vx === -1 ? null : vx,
      horizontal_y: hy == null || hy === -1 ? null : hy,
    };
  }

  function crossesSeam(seams, from, to) {
    if (seams.vertical_x != null) {
      const sx = seams.vertical_x;
      return (from.x < sx && to.x >= sx) || (from.x >= sx && to.x < sx);
    }
    if (seams.horizontal_y != null) {
      const sy = seams.horizontal_y;
      return (from.y < sy && to.y >= sy) || (from.y >= sy && to.y < sy);
    }
    return false;
  }

  function seamRedirect(seams, dir) {
    if (seams.vertical_x != null) return rotateCw(dir);
    if (seams.horizontal_y != null) return rotateCcw(dir);
    return dir;
  }

  function seamTeleport(seams, from, dir) {
    const next = step(from, dir);
    if (!crossesSeam(seams, from, next)) return { pos: next, dir };
    const outDir = seamRedirect(seams, dir);
    if (seams.vertical_x != null) {
      const sx = seams.vertical_x;
      return { pos: from.x < sx ? { x: sx, y: from.y } : { x: sx - 1, y: from.y }, dir: outDir };
    }
    if (seams.horizontal_y != null) {
      const sy = seams.horizontal_y;
      return { pos: from.y < sy ? { x: from.x, y: sy } : { x: from.x, y: sy - 1 }, dir: outDir };
    }
    return { pos: next, dir };
  }

  function onMirrorArm(state, mirror, p) {
    const maxD = Math.max(state.width, state.height);
    for (const armRaw of [mirror.arm_a, mirror.arm_b]) {
      const arm = normDir(armRaw);
      if (!arm) continue;
      let cursor = { x: mirror.x, y: mirror.y };
      for (let d = 1; d <= maxD; d++) {
        const next = step(cursor, arm);
        const t = tileAt(state, next);
        if (!inBounds(state, next) || t === Tile.Wall || t === Tile.GateClosed) break;
        if (next.x === p.x && next.y === p.y) return { arm, dist: d };
        cursor = next;
      }
    }
    return null;
  }

  function mirrorCounterpart(state, seams, mirror, fromArm, dist) {
    const armA = normDir(mirror.arm_a);
    const armB = normDir(mirror.arm_b);
    const toArm = fromArm === armA ? armB : armA;
    let cursor = { x: mirror.x, y: mirror.y };
    let walk = toArm;
    for (let d = 0; d < dist; d++) {
      let next = step(cursor, walk);
      if (crossesSeam(seams, cursor, next)) {
        const tele = seamTeleport(seams, cursor, walk);
        next = tele.pos;
        walk = tele.dir;
      }
      cursor = next;
    }
    return cursor;
  }

  function landingValid(state, target) {
    if (!inBounds(state, target)) return false;
    const tt = tileAt(state, target);
    if (tt === Tile.Wall) return false;
    if (tt === Tile.Water) return false;
    return true;
  }

  /**
   * @param {object} state WASM getState() JSON
   * @param {object|null} levelMeta { seams?, padDrift?: Map|Object, wrap_edges? }
   * @returns {{ mirrors: object[], lilies: object[], swaps: object[] }}
   */
  function computeCausalPreviews(state, levelMeta) {
    const out = { mirrors: [], lilies: [], swaps: [] };
    if (!state || !state.entities) return out;
    const seams = parseSeams(state, levelMeta);
    const padDrift = (levelMeta && levelMeta.padDrift) || {};

    const hero = (state.entities || []).find((e) => e.id === state.active && e.kind === Kind.Hero);
    if (hero) {
      for (const m of state.entities) {
        if (m.kind !== Kind.Mirror) continue;
        const hit = onMirrorArm(state, m, { x: hero.x, y: hero.y });
        if (!hit) continue;
        const target = mirrorCounterpart(state, seams, m, hit.arm, hit.dist);
        const occ = entityAt(state, target, true);
        let kind = "self";
        let blocked = !landingValid(state, target);
        if (!blocked && occ && occ.id !== hero.id) {
          if (occ.kind === Kind.Mirror) blocked = true;
          else kind = "object";
        }
        out.mirrors.push({
          type: "mirror",
          mirrorId: m.id,
          from: { x: hero.x, y: hero.y },
          to: { x: target.x, y: target.y },
          apex: { x: m.x, y: m.y },
          kind,
          blocked,
          arm: hit.arm,
          dist: hit.dist,
        });
      }

      if (hero.swap) {
        for (const [dx, dy, dir] of [[0, -1, "N"], [0, 1, "S"], [1, 0, "E"], [-1, 0, "W"]]) {
          let dest = { x: hero.x + dx, y: hero.y + dy };
          let walk = dir;
          if (crossesSeam(seams, { x: hero.x, y: hero.y }, dest)) {
            const tele = seamTeleport(seams, { x: hero.x, y: hero.y }, dir);
            dest = tele.pos;
            walk = tele.dir;
          }
          const target = entityAt(state, dest, true);
          if (!target || target.kind === Kind.Mirror) continue;
          const isBox = target.kind === Kind.Box;
          const isHero = target.kind === Kind.Hero;
          if (!isBox && !isHero) continue;
          // Match core preference: swap when push cannot apply (strength<=0) or target is another hero.
          const push = hero.push | 0;
          if (isBox && push > 0) continue;
          out.swaps.push({
            type: "swap",
            from: { x: hero.x, y: hero.y },
            to: { x: dest.x, y: dest.y },
            targetId: target.id,
            dir: walk,
          });
        }
      }
    }

    // Lily next-beat positions (Stage 4 plan, contested cancel).
    const planned = [];
    for (const e of state.entities) {
      if (e.kind !== Kind.LilyPad) continue;
      let drift = normDir(padDrift[e.id] != null ? padDrift[e.id] : padDrift[String(e.id)]);
      if (!drift && state.currents) {
        drift = normDir(state.currents[e.y * state.width + e.x]);
      }
      if (!drift) continue;
      let dest = step({ x: e.x, y: e.y }, drift);
      if (levelMeta && levelMeta.wrap_edges) {
        dest = {
          x: ((dest.x % state.width) + state.width) % state.width,
          y: ((dest.y % state.height) + state.height) % state.height,
        };
      }
      if (!inBounds(state, dest) && !(levelMeta && levelMeta.wrap_edges)) continue;
      const t = tileAt(state, dest);
      if (t === Tile.Wall || t === Tile.GateClosed) continue;
      if (
        t !== Tile.Water && t !== Tile.Bridge && t !== Tile.SunkenBridge &&
        t !== Tile.Floor && t !== Tile.Goal
      ) continue;
      // Match core Stage-4: any occupant (incl. another pad) blocks planning.
      // Contested empty targets (two pads → same free cell) cancel below.
      if (entityAt(state, dest, false)) continue;
      planned.push({ padId: e.id, from: { x: e.x, y: e.y }, to: dest, drift });
    }
    for (let i = 0; i < planned.length; i++) {
      let contested = false;
      for (let j = 0; j < planned.length; j++) {
        if (i !== j && planned[i].to.x === planned[j].to.x && planned[i].to.y === planned[j].to.y) {
          contested = true;
        }
      }
      out.lilies.push({
        type: "lily",
        padId: planned[i].padId,
        from: planned[i].from,
        to: planned[i].to,
        drift: planned[i].drift,
        contested,
      });
    }

    return out;
  }

  /** Build padDrift map + seams from parsed level JSON (not from WASM state). */
  function levelMetaFromJson(levelObj) {
    if (!levelObj) return { padDrift: {}, seams: {}, wrap_edges: false };
    const padDrift = {};
    for (const e of levelObj.entities || []) {
      if (e.kind === "lily_pad" && e.pad_drift) padDrift[e.id] = e.pad_drift;
    }
    const ver = levelObj.verification || {};
    return {
      padDrift,
      seams: levelObj.seams || {},
      wrap_edges: !!(levelObj.grid && levelObj.grid.wrap_edges),
      intended_mechanisms: levelObj.intended_mechanisms || [],
      golden_solution: levelObj.golden_solution || [],
      level_id: levelObj.level_id,
      min_steps: ver.min_steps | 0,
    };
  }

  return {
    Dir,
    Kind,
    Tile,
    normDir,
    step,
    onMirrorArm,
    mirrorCounterpart,
    computeCausalPreviews,
    levelMetaFromJson,
  };
})();

export default CausalPreview;
