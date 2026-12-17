const TAU = Math.PI * 2;
const INK = "#4A3828",
  GILT = "#D4A143",
  PALE = "#F5DE9E",
  JADE = "#6FA9A5";
const vectors = [
  [0, -1],
  [0, 1],
  [1, 0],
  [-1, 0],
];
const dirs = ["N", "S", "E", "W"];

export function resolveHeroSprite({ sprite, face, action, won, isClone, hasAsset }) {
  const west = face === "w";
  if (isClone) {
    const shimmer = "characters/fx_yinying_shimmer.webp";
    return { key: hasAsset(shimmer) ? shimmer : "characters/fx_yinying.png", flipX: west };
  }
  const base = sprite.startsWith("m7-unified/") ? sprite.slice("m7-unified/".length) : sprite;
  if (won || ["push", "pull", "swap"].includes(action)) {
    const pose = won ? "cheer" : action;
    const key = base + "_" + pose + ".webp";
    if (hasAsset(key)) return { key, flipX: !won && west };
  }
  const direction = west ? "e" : face;
  const directional = base + "_" + direction + ".webp";
  const key = (direction === "e" || direction === "n") && hasAsset(directional) ? directional : base + ".png";
  return { key, flipX: !won && west };
}

export function isSlottedBox(entity, state) {
  return entity.kind === 1 && state.tiles[entity.y * state.width + entity.x] === 3;
}

export function detectHeroAction(hero, before, after, token) {
  if (!["N", "E", "S", "W"].includes(token)) return null;
  const previous = before.entities.find(entity => entity.id === hero.id);
  const sameCell = (a, b) => a.x === b.x && a.y === b.y;
  if (!previous || sameCell(previous, hero)) return null;
  for (const target of before.entities) {
    if (target.id === hero.id) continue;
    const next = after.entities.find(entity => entity.id === target.id);
    if (next && sameCell(target, next)) continue;
    if (sameCell(target, hero)) {
      if (previous.swap && next && sameCell(next, previous)) return "swap";
      if ([1, 2, 4].includes(target.kind)) return "push";
    }
    if (previous.pull && next && sameCell(next, previous) && [1, 2, 4].includes(target.kind)) return "pull";
  }
  return null;
}

export function drawControlRing(ctx, cx, cy, cell, time) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(cell, cell * .36);
  ctx.lineWidth = .033;
  ctx.strokeStyle = "rgba(92,66,30,.65)";
  ctx.beginPath();
  ctx.arc(0, 0, .435, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = .021;
  ctx.strokeStyle = GILT;
  ctx.stroke();
  ctx.rotate(time * .00017);
  ctx.beginPath();
  for (let tick = 0; tick < 12; tick++) {
    ctx.moveTo(tick % 3 === 0 ? .335 : .385, 0);
    ctx.lineTo(.445, 0);
    ctx.rotate(TAU / 12);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawMirrorLink(ctx, from, to, cell, time) {
  const ax = (from.x + .5) * cell, ay = (from.y + .55) * cell;
  const dx = (to.x - from.x) * cell, dy = (to.y - from.y) * cell;
  const bx = ax + dx, by = ay + dy;
  ctx.save();
  ctx.lineCap = "round";
  ctx.setLineDash([]);
  // Soft storybook light-thread (no editor-style dashes).
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineWidth = cell * .078;
  ctx.strokeStyle = "rgba(120, 168, 196, 0.18)";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineWidth = cell * .038;
  ctx.strokeStyle = "rgba(186, 220, 232, 0.55)";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineWidth = cell * .016;
  ctx.strokeStyle = "rgba(248, 252, 255, 0.92)";
  ctx.stroke();
  // Quiet traveling gleam along the thread.
  const pulse = stillish(time);
  for (const offset of [.22, .58, .88]) {
    const progress = (pulse + offset) % 1;
    const gx = ax + dx * progress, gy = ay + dy * progress;
    const rad = cell * (0.022 + 0.01 * Math.sin(pulse * Math.PI * 2 + offset * 6));
    const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad * 2.4);
    glow.addColorStop(0, "rgba(255, 252, 245, 0.95)");
    glow.addColorStop(0.45, "rgba(210, 236, 245, 0.45)");
    glow.addColorStop(1, "rgba(210, 236, 245, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(gx, gy, rad * 2.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
function stillish(time) {
  return time ? (time * .00022) % 1 : 0.18;
}

export function computeDeadWallMask(width, height, tiles) {
  const hidden = new Uint8Array(width * height).fill(1);
  const frontier = [];
  for (let index = 0; index < hidden.length; index++) {
    if (tiles[index] !== 1 && tiles[index] !== 8) frontier.push(index);
  }
  for (const index of frontier) {
    const x = index % width,
      y = Math.floor(index / width);
    for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
      hidden.fill(0, ny * width + Math.max(0, x - 1), ny * width + Math.min(width, x + 2));
    }
  }
  return hidden;
}

export function waterBanks(width, height, tiles, x, y) {
  if (tiles[y * width + x] !== 2) return 0;
  return (
    (y === 0 || tiles[(y - 1) * width + x] !== 2 ? 1 : 0) |
    (x === width - 1 || tiles[y * width + x + 1] !== 2 ? 2 : 0) |
    (y === height - 1 || tiles[(y + 1) * width + x] !== 2 ? 4 : 0) |
    (x === 0 || tiles[y * width + x - 1] !== 2 ? 8 : 0)
  );
}

export function paintOrder(entities) {
  const layer = (kind) => (kind === 0 ? 2 : kind === 3 || kind === 4 ? 0 : 1);
  return [...entities].sort((a, b) => layer(a.kind) - layer(b.kind) || a.y - b.y);
}

export function boardGeometry(state, cell) {
  const { width, height, tiles } = state;
  const hidden = computeDeadWallMask(width, height, tiles);
  const water = new Path2D(),
    banks = [],
    shores = [],
    rows = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (tiles[idx] === 2) {
        let end = x + 1;
        if (x === 0 || tiles[idx - 1] !== 2) {
          while (end < width && tiles[y * width + end] === 2) end++;
          water.rect(x * cell, y * cell, (end - x) * cell, cell);
          rows.push(y);
        }
        const bits = waterBanks(width, height, tiles, x, y);
        if (bits) banks.push({ x: x * cell, y: y * cell, bits });
      }
      if (hidden[idx] || (y + 1 < height && !hidden[idx + width])) continue;
      const last = shores.at(-1);
      if (last && last.row === y && last.end === x) last.end++;
      else shores.push({ start: x, end: x + 1, row: y });
    }
  }
  return {
    hidden,
    water,
    banks,
    shores,
    rows: [...new Set(rows)],
    width: width * cell,
    height: height * cell,
    cell,
  };
}

function stroke(ctx, color, width, ...coords) {
  ctx.beginPath();
  ctx.moveTo(coords[0], coords[1]);
  for (let i = 2; i < coords.length; i += 2) ctx.lineTo(coords[i], coords[i + 1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function ellipse(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}
function twinkle(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y - 1, x + r * 0.68, y);
  ctx.quadraticCurveTo(x, y + 1, x, y + r);
  ctx.quadraticCurveTo(x, y + 1, x - r * 0.68, y);
  ctx.quadraticCurveTo(x, y - 1, x, y - r);
  ctx.fillStyle = color;
  ctx.fill();
}

export function beamRoutes(state, wrap) {
  const runs = [];
  for (const emitter of state.entities.filter((e) => e.kind === 5)) {
    let x = emitter.x,
      y = emitter.y,
      dir = dirs.indexOf(emitter.beam_dir);
    const seen = new Set();
    let points = [[x + 0.5, y + 0.5]];
    for (let n = 0; n < 128 && dir >= 0; n++) {
      const key = (y * state.width + x) * 4 + dir;
      if (seen.has(key)) break;
      seen.add(key);
      const [dx, dy] = vectors[dir];
      let nx = x + dx,
        ny = y + dy;
      const outside = nx < 0 || nx >= state.width || ny < 0 || ny >= state.height;
      if (outside && !wrap) break;
      nx = (nx + state.width) % state.width;
      ny = (ny + state.height) % state.height;
      if (!(state.beams[ny * state.width + nx] & emitter.beam)) break;
      if (outside) {
        points.push([x + 0.5 + dx * 0.5, y + 0.5 + dy * 0.5]);
        runs.push({ bits: emitter.beam, points });
        points = [[nx + 0.5 - dx * 0.5, ny + 0.5 - dy * 0.5]];
      }
      points.push([nx + 0.5, ny + 0.5]);
      x = nx;
      y = ny;
      const mirror = state.entities.find((e) => e.x === x && e.y === y && e.kind === 2);
      if (mirror) {
        const a = mirror.arm_a,
          b = mirror.arm_b,
          inc = dir ^ 1;
        dir = inc === a ? b : inc === b ? a : dir === a ? b : dir === b ? a : -1;
        if (dir > 3) break;
      } else if (state.tiles[ny * state.width + nx] === 8 && !(state.beams[ny * state.width + nx] & 4)) break;
    }
    if (points.length > 1) runs.push({ bits: emitter.beam, points });
  }
  return runs;
}

export function drawRays(ctx, runs, cell, time, palette, sprites, image) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const { bits, points } of runs) {
    const path = new Path2D();
    points.forEach(([x, y], i) => (i ? path.lineTo(x * cell, y * cell) : path.moveTo(x * cell, y * cell)));
    for (const sigil of sprites.filter((item) => item.bit & bits)) {
      const pal = palette[sigil.bit];
      ctx.save();
      ctx.strokeStyle = INK;
      ctx.globalAlpha = 0.73;
      ctx.lineWidth = cell * 0.135;
      ctx.stroke(path);
      ctx.globalCompositeOperation = "screen";
      ctx.strokeStyle = sigil.bit === 1 ? GILT : pal.hex;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = cell * 0.28;
      ctx.stroke(path);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.97;
      ctx.strokeStyle = pal.hex;
      ctx.lineWidth = cell * 0.085;
      ctx.stroke(path);
      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([cell * 0.17, cell * 0.24]);
      ctx.lineDashOffset = -time * 0.033;
      ctx.stroke(path);
      ctx.restore();
      const art = image(sigil.spr);
      for (let i = 1; i < points.length; i++) {
        const [x, y] = points[i],
          cx = x * cell,
          cy = y * cell;
        if (i % 2 === 1 || points.length < 3) {
          if (art) ctx.drawImage(art, cx - cell * 0.17, cy - cell * 0.17, cell * 0.34, cell * 0.34);
          else {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.beginPath();
            const sides = [6, 3, 2, 4, 5, 8][Math.log2(sigil.bit)];
            if (sides === 2) ctx.ellipse(0, 0, cell * 0.11, cell * 0.055, -0.7, 0, TAU);
            else
              for (let j = 0; j < sides; j++) {
                const a = (j * TAU) / sides - Math.PI / 2;
                ctx.lineTo(Math.cos(a) * cell * 0.105, Math.sin(a) * cell * 0.105);
              }
            ctx.closePath();
            ctx.fillStyle = pal.hex;
            ctx.fill();
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
          }
        }
        const f = (time * 0.00036 + i * 0.31) % 1,
          prev = points[i - 1];
        ellipse(
          ctx,
          (prev[0] + (x - prev[0]) * f) * cell,
          (prev[1] + (y - prev[1]) * f) * cell - 4 - Math.sin(i + time * 0.002) * 2,
          1.3,
          1.3,
          PALE,
        );
      }
      for (const [x, y] of [points[0], points.at(-1)])
        twinkle(ctx, x * cell, y * cell, cell * (0.13 + 0.035 * Math.sin(time * 0.004)), pal.core);
    }
  }
  ctx.restore();
}

export function drawRipple(ctx, x, y, r, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "#E9E7C8";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.44, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

export function drawMirrorLight(ctx, x, y, cell, time, pulse, rotation) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  const offset = Math.sin(time * 0.0018) * cell * 0.12;
  stroke(
    ctx,
    "rgba(255,249,236,.68)",
    2,
    -cell * 0.21,
    -cell * 0.12 + offset,
    -cell * 0.14,
    -cell * 0.2 + offset,
  );
  twinkle(
    ctx,
    -cell * 0.18,
    -cell * 0.14 + offset,
    cell * (0.045 + 0.02 * Math.sin(time * 0.002)),
    "#FFF9EC",
  );
  ctx.restore();
  if (pulse > 0) drawRipple(ctx, x, y, cell * (0.24 + 0.54 * (1 - pulse)), pulse * 0.86);
}

/** J1: one clear burst draws WIN_BURST_WAVES × WIN_BURST_SPARKS sparks (≤12). */
export const WIN_BURST_WAVES = 3;
export const WIN_BURST_SPARKS = 4;

export function createJuice() {
  const effects = [];
  function add(type, from, to, start, ms) {
    effects.push({ type, from, to, start, ms });
    if (effects.length > 48) effects.shift();
  }
  function draw(ctx, cell, now) {
    for (let i = effects.length - 1; i >= 0; i--)
      if (now - effects[i].start >= effects[i].ms) effects.splice(i, 1);
    ctx.save();
    for (const { type, from, to, start, ms } of effects) {
      const u = (now - start) / ms;
      if (u < 0) continue;
      const ax = (from.x + 0.5) * cell,
        ay = (from.y + 0.5) * cell,
        bx = (to.x + 0.5) * cell,
        by = (to.y + 0.5) * cell;
      ctx.globalAlpha = 1 - u;
      if (type === "handoff") {
        const arc = (t) => ({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t - cell * 2.7 * t * (1 - t) });
        ctx.beginPath();
        for (let j = 0; j <= 12; j++) {
          const p = arc(Math.max(0, u - (12 - j) * 0.023));
          if (j) ctx.lineTo(p.x, p.y);
          else ctx.moveTo(p.x, p.y);
        }
        ctx.strokeStyle = GILT;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        const head = arc(u);
        twinkle(ctx, head.x, head.y, cell * 0.15, PALE);
      } else if (type === "rewind") {
        for (let j = 0; j < 3; j++) {
          const t = Math.min(1, u * 0.7 + j * 0.13);
          ctx.globalAlpha = (1 - u) * (0.23 - j * 0.042);
          ellipse(ctx, ax + (bx - ax) * t, ay + (by - ay) * t, cell * 0.21, cell * 0.31, JADE);
        }
      } else if (type === "goal") {
        drawRipple(ctx, bx, by, cell * (0.18 + 0.48 * u), 1 - u);
        twinkle(ctx, bx, by - cell * 0.25, cell * 0.16 * (1 - u), PALE);
      } else if (type === "win") {
        for (let wave = 0; wave < WIN_BURST_WAVES; wave++) {
          const t = (u - wave * 0.2) / 0.6;
          if (t < 0 || t >= 1) continue;
          const color = [GILT, JADE, "#E7A150"][wave],
            r = cell * (0.18 + 1.15 * t),
            xx = bx + (wave - 1) * cell * 0.55;
          let last = null;
          ctx.globalAlpha = (1 - t) * 0.92;
          for (let j = 0; j < WIN_BURST_SPARKS; j++) {
            const angle = (j * TAU) / WIN_BURST_SPARKS + wave * 0.7,
              px = xx + Math.cos(angle) * r,
              py = by + Math.sin(angle) * r * 0.72 - cell * 0.36 + cell * 0.28 * t * t;
            if (last && j % 3 !== 0) stroke(ctx, color, 0.8, last[0], last[1], px, py);
            twinkle(ctx, px, py, cell * 0.07 * (1 - t) + 0.9, color);
            last = [px, py];
          }
        }
      }
    }
    ctx.restore();
  }
  return {
    add,
    draw,
    active: (now) => effects.some((e) => now >= e.start && now < e.start + e.ms),
    clear: () => {
      effects.length = 0;
    },
  };
}
function paintStorybookIslandEdge(ctx, geo, depth) {
  const { cell } = geo;
  ctx.save();
  for (const run of geo.shores) {
    const x = run.start * cell;
    const end = run.end * cell;
    const top = (run.row + 1) * cell;
    const span = Math.max(1, end - x);
    const mid = (x + end) / 2;
    ctx.save();
    ctx.translate(mid, top + depth * 1.02);
    ctx.scale(span * 0.72, Math.max(8, depth * 0.22));
    const ink = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    ink.addColorStop(0, "rgba(74,56,40,0.42)");
    ink.addColorStop(0.55, "rgba(74,56,40,0.18)");
    ink.addColorStop(1, "rgba(74,56,40,0)");
    ellipse(ctx, 0, 0, 1, 1, ink);
    ctx.restore();
    ctx.strokeStyle = "rgba(245, 222, 158, 0.72)";
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(x, top + 0.8);
    ctx.lineTo(end, top + 0.8);
    ctx.stroke();
    ctx.strokeStyle = "rgba(74, 56, 40, 0.30)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, top + 2.5);
    ctx.lineTo(end, top + 2.5);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawIsland(ctx, geo, depth, image) {
  const { cell, width, height } = geo;
  const skirt = image("tiles/island_skirt_south.webp"),
    moss = image("tiles/decal_moss_01.webp"),
    lamp = image("tiles/prop_lamp_post.webp");
  ctx.save();
  for (const [cy, rx, ry, tint] of [
    [height + depth * 0.79, 0.53, depth * 0.23, "rgba(127,184,216,0.22)"],
    [height + depth * 0.79, 0.47, depth * 0.17, "rgba(107,83,64,0.28)"],
    [height + depth * 0.76, 0.49, depth * 0.11, "rgba(111,169,165,0.16)"],
  ]) {
    ctx.save();
    ctx.translate(width / 2, cy);
    ctx.scale(width * rx, ry);
    const fog = ctx.createRadialGradient(0, 0, 0.2, 0, 0, 1);
    fog.addColorStop(0, tint);
    fog.addColorStop(1, "transparent");
    ellipse(ctx, 0, 0, 1, 1, fog);
    ctx.restore();
  }
  for (const run of geo.shores) {
    const x = run.start * cell,
      end = run.end * cell,
      top = (run.row + 1) * cell,
      span = end - x;
    if (skirt) {
      // Keep sculpted floating cliff proportions natural on wide spans by segmenting into ~2:1 rock lobes.
      const segs = Math.max(1, Math.round(span / Math.max(cell * 2.2, depth * 2.1)));
      const segW = span / segs;
      for (let s = 0; s < segs; s++) {
        ctx.drawImage(skirt, x + s * segW, top, segW + (s < segs - 1 ? 1 : 0), depth);
      }
    } else {
      const stone = ctx.createLinearGradient(0, top, 0, top + depth);
      for (const [at, color] of [
        [0, "#C8C5A3"],
        [0.09, "#8BB6A9"],
        [0.16, "#537F79"],
        [0.25, "#BAAC8D"],
        [0.56, "#A69173"],
        [0.78, "#739991"],
        [1, "#527A76"],
      ])
        stone.addColorStop(at, color);
      ctx.beginPath();
      ctx.moveTo(x, top - 1);
      ctx.lineTo(end, top - 1);
      ctx.lineTo(end - 2, top + depth * 0.61);
      const chunks = Math.max(2, Math.ceil(span / (cell * 0.76)));
      for (let j = chunks; j >= 0; j--)
        ctx.lineTo(
          x + 2 + ((span - 4) * j) / chunks,
          top + depth * (0.79 + 0.14 * Math.sin(j * 4.2 + run.row) ** 2),
        );
      ctx.closePath();
      ctx.fillStyle = stone;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.save();
      ctx.clip();
      for (let j = 0; j < chunks; j++) {
        const left = x + (j * span) / chunks,
          cw = span / chunks,
          mid = left + cw * 0.5;
        ctx.beginPath();
        ctx.moveTo(left + cw * 0.1, top + depth * 0.21);
        ctx.lineTo(mid + cw * 0.17, top + depth * 0.5);
        ctx.lineTo(left + cw * 0.28, top + depth * 0.84);
        ctx.lineTo(left + cw * 0.04, top + depth * 0.69);
        ctx.closePath();
        ctx.fillStyle = j % 3 === 0 ? "rgba(218,202,162,.35)" : "rgba(94,117,105,.24)";
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(mid, top + depth * 0.91);
        ctx.lineTo(left + cw * 0.84, top + depth * 0.53);
        ctx.lineTo(left + cw, top + depth * 0.86);
        ctx.closePath();
        ctx.fillStyle = "rgba(74,56,40,.16)";
        ctx.fill();
        stroke(
          ctx,
          "rgba(74,56,40,.44)",
          1.3,
          left + 3,
          top + depth * 0.19,
          left + cw * 0.13,
          top + depth * 0.49,
          left - cw * 0.08,
          top + depth * 0.92,
        );
        ctx.beginPath();
        ctx.moveTo(left + 4, top + depth * 0.34);
        ctx.quadraticCurveTo(mid, top + depth * 0.73, left + cw - 3, top + depth * 0.34);
        ctx.strokeStyle = "rgba(245,222,158,.74)";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        if (j % 2 === 0) twinkle(ctx, mid, top + depth * 0.43, Math.min(cw * 0.12, depth * 0.12), PALE);
      }
      stroke(ctx, PALE, 2, x, top + depth * 0.09, end, top + depth * 0.09);
      ctx.restore();
    }
    if (!moss) {
      for (let col = run.start; col < run.end; col += 3) {
        const mx = (col + 0.3) * cell;
        for (let j = 0; j < 4; j++) {
          const vx = mx + j * cell * 0.055,
            len = depth * (0.19 + 0.17 * Math.sin(j + col) ** 2);
          stroke(ctx, "#587F70", 1.4, vx, top, vx + 2, top + len * 0.6, vx - 1, top + len);
          ellipse(ctx, vx + 1, top + len * 0.68, 2.4, 1.2, "#8BAA87");
        }
      }
    }
    if (!lamp && run.end - run.start >= 3) {
      for (const lx of [x + 4, end - 4]) {
        stroke(ctx, INK, 2.4, lx, top - 7, lx, top + 5);
        ellipse(ctx, lx, top - 7, 3.8, 4.2, GILT);
        twinkle(ctx, lx, top - 8, 3, PALE);
      }
    }
  }
  paintStorybookIslandEdge(ctx, geo, depth);
  ctx.restore();
}

export function drawIslandAccents(ctx, geo, depth, image) {
  const { cell } = geo;
  const moss = image("tiles/decal_moss_01.webp"),
    lamp = image("tiles/prop_lamp_post.webp");
  if (!moss && !lamp) return;
  ctx.save();
  for (const run of geo.shores) {
    const x = run.start * cell,
      end = run.end * cell,
      top = (run.row + 1) * cell;
    if (moss) {
      for (let col = run.start; col < run.end; col += 3) {
        const mx = (col + 0.35) * cell;
        ctx.drawImage(moss, mx - cell * 0.28, top - cell * 0.14, cell * 0.62, cell * 0.6);
      }
    }
    if (lamp && run.end - run.start >= 3) {
      for (const lx of [x + cell * 0.24, end - cell * 0.24]) {
        const sz = cell * 0.62;
        ctx.drawImage(lamp, lx - sz * 0.5, top - sz * 0.86, sz, sz);
      }
    }
  }
  ctx.restore();
}

export function drawCanal(ctx, geo, time) {
  if (!geo.rows.length) return;
  const { cell, width, height } = geo;
  ctx.save();
  ctx.clip(geo.water);
  const waterTile = geo.waterTile;
  if (waterTile && waterTile.width) {
    // I3: keep water_deep.png. Sample the mid band (skip darker frame)
    // and stretch one strip per canal row — no horizontal tile joins.
    const tw = Math.max(1, waterTile.width);
    const th = Math.max(1, waterTile.height);
    const insetX = Math.max(18, Math.round(tw * 0.12));
    const srcX = insetX;
    const srcW = Math.max(1, tw - insetX * 2);
    const srcY = Math.floor(th * 0.26);
    const srcH = Math.max(1, Math.floor(th * 0.48));
    // One continuous strip per canal row — no horizontal tile joins.
    for (const row of geo.rows) {
      const y = row * cell;
      ctx.drawImage(waterTile, srcX, srcY, srcW, srcH, -2, y, width + 4, cell + 1);
    }
    // Light cool wash — depth without hardening joins into blocks.
    const wash = ctx.createLinearGradient(0, 0, width * 0.28, height);
    wash.addColorStop(0, "rgba(68, 110, 130, 0.16)");
    wash.addColorStop(0.55, "rgba(80, 140, 155, 0.09)");
    wash.addColorStop(1, "rgba(40, 78, 98, 0.2)");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);
  } else {
    const deep = ctx.createLinearGradient(0, 0, width * 0.28, height);
    deep.addColorStop(0, "#609CAC");
    deep.addColorStop(0.52, "#69ACBD");
    deep.addColorStop(1, "#447F9A");
    ctx.fillStyle = deep;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const row of geo.rows)
    for (let j = 0; j < 4; j++) {
      const phase = time * 0.00064 + j * 2.7 + row,
        y = (row + (j + 0.6) / 4.3) * cell;
      ctx.beginPath();
      for (let x = -cell; x <= width + cell; x += cell / 10) {
        const yy =
          y +
          cell * (0.037 * Math.sin((x / cell) * 3.2 + phase) + 0.026 * Math.cos((x / cell) * 5.7 - phase));
        if (x === -cell) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = j % 2 ? "#F5DE9E" : "#FFF9EC";
      ctx.globalAlpha = 0.14 + 0.03 * Math.sin(phase);
      ctx.lineWidth = j % 2 ? 1.5 : 0.85;
      ctx.setLineDash([cell * 0.4, cell * 0.21, cell * 0.08, cell * 0.23]);
      ctx.lineDashOffset = -time * 0.008 - j * 9;
      ctx.stroke();
    }
  ctx.restore();
  // Bank darkening / stone lip — stronger shade on the canal wall face.
  for (const { x, y, bits } of geo.banks) {
    const sides = [
      [1, x, y, x + cell, y + cell * 0.22, x, y + 1, x + cell, y + 1],
      [2, x + cell - cell * 0.22, y, x + cell, y + cell, x + cell - 1, y, x + cell - 1, y + cell],
      [4, x, y + cell - cell * 0.22, x + cell, y + cell, x, y + cell - 1, x + cell, y + cell - 1],
      [8, x, y, x + cell * 0.22, y + cell, x + 1, y, x + 1, y + cell],
    ];
    for (const [bit, sx, sy, ex, ey, x1, y1, x2, y2] of sides)
      if (bits & bit) {
        // I3: bank shade fades away from the bank, perpendicular to it, so a
        // run of cells along one bank keeps the same brightness along the canal.
        // (The old endpoints ran left-to-right / top-to-bottom inside each cell.)
        let gx0 = sx, gy0 = sy, gx1 = ex, gy1 = ey;
        if (bit === 1) { gx0 = x; gy0 = y; gx1 = x; gy1 = y + cell * 0.28; }
        else if (bit === 4) { gx0 = x; gy0 = y + cell; gx1 = x; gy1 = y + cell * 0.72; }
        else if (bit === 2) { gx0 = x + cell; gy0 = y; gx1 = x + cell * 0.72; gy1 = y; }
        else if (bit === 8) { gx0 = x; gy0 = y; gx1 = x + cell * 0.28; gy1 = y; }
        const shade = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
        shade.addColorStop(0, "rgba(42, 34, 28, 0.55)");
        shade.addColorStop(0.55, "rgba(42, 34, 28, 0.22)");
        shade.addColorStop(1, "rgba(42, 34, 28, 0)");
        ctx.fillStyle = shade;
        if (bit === 1) ctx.fillRect(x, y, cell, cell * 0.28);
        else if (bit === 4) ctx.fillRect(x, y + cell * 0.72, cell, cell * 0.28);
        else if (bit === 2) ctx.fillRect(x + cell * 0.72, y, cell * 0.28, cell);
        else ctx.fillRect(x, y, cell * 0.28, cell);
        stroke(ctx, "rgba(40, 30, 22, 0.62)", bit === 1 || bit === 4 ? 7 : 5, x1, y1, x2, y2);
        stroke(ctx, "rgba(74,56,40,.50)", bit === 1 ? 10 : 5, x1, y1, x2, y2);
        stroke(ctx, "#6E8F82", bit === 1 ? 4 : 2.5, x1, y1, x2, y2);
        stroke(ctx, "#CFBE98", 1.2, x1, y1, x2, y2);
        stroke(
          ctx,
          "rgba(74,56,40,.55)",
          1,
          (x1 + x2) / 2,
          (y1 + y2) / 2,
          (x1 + x2) / 2 + (bit === 2 || bit === 8 ? 3 : 0),
          (y1 + y2) / 2 + (bit === 1 || bit === 4 ? 3 : 0),
        );
      }
  }
  ctx.restore();
}
