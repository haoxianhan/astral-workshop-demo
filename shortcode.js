/**
 * Milestone 3 — offline short-code share for custom levels.
 * Versioned compact binary → base64url with CRC32 checksum.
 */
export const ShortCode = (() => {
  const MAGIC0 = 0x41; // 'A'
  const MAGIC1 = 0x57; // 'W'
  const VERSION = 1;

  const TILE_TO_CODE = {
    floor: 0, wall: 1, water: 2, goal: 3, bridge: 4,
    sunken_bridge: 5, gate_closed: 6, gate_open: 7, phase_wall: 8,
  };
  const CODE_TO_TILE = [
    "floor", "wall", "water", "goal", "bridge",
    "sunken_bridge", "gate_closed", "gate_open", "phase_wall",
  ];
  const KIND_TO_CODE = {
    hero: 0, box: 1, mirror: 2, lily_pad: 3, skipping_stone: 4, beam_emitter: 5,
  };
  const CODE_TO_KIND = ["hero", "box", "mirror", "lily_pad", "skipping_stone", "beam_emitter"];
  const DIR_TO_CODE = { N: 0, S: 1, E: 2, W: 3, none: 4, None: 4, "": 4 };
  const CODE_TO_DIR = ["N", "S", "E", "W", "none"];

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function dirCode(d) {
    if (d == null || d === "") return 4;
    const k = String(d);
    return DIR_TO_CODE[k] != null ? DIR_TO_CODE[k] : 4;
  }

  function toBase64Url(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = typeof btoa === "function"
      ? btoa(bin)
      : Buffer.from(bytes).toString("base64");
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function fromBase64Url(str) {
    const s = String(str || "").trim().replace(/-/g, "+").replace(/_/g, "/");
    const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
    const b64 = s + pad;
    const bin = typeof atob === "function"
      ? atob(b64)
      : Buffer.from(b64, "base64").toString("binary");
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function encodeLevel(levelObj) {
    if (!levelObj || !levelObj.grid) throw new Error("bad_level");
    const w = levelObj.grid.width | 0;
    const h = levelObj.grid.height | 0;
    if (w < 3 || h < 3 || w > 16 || h > 16) throw new Error("grid_size");
    const cells = w * h;
    const tiles = levelObj.tiles || [];
    if (tiles.length !== cells) throw new Error("tiles_len");

    const entities = levelObj.entities || [];
    if (entities.length > 64) throw new Error("too_many_entities");

    const body = [];
    body.push(MAGIC0, MAGIC1, VERSION, 0);
    body.push(w & 0xff, h & 0xff);

    const seams = levelObj.seams || {};
    const vx = seams.vertical_x == null ? 255 : (seams.vertical_x & 0xff);
    const hy = seams.horizontal_y == null ? 255 : (seams.horizontal_y & 0xff);
    body.push(vx, hy);

    for (let i = 0; i < cells; i++) {
      const t = tiles[i];
      const code = TILE_TO_CODE[t];
      if (code == null) throw new Error("bad_tile:" + t);
      body.push(code);
    }

    const currents = levelObj.currents || [];
    const hasCurrents = currents.some((c) => c && c !== "none" && c !== "None");
    body.push(hasCurrents ? 1 : 0);
    if (hasCurrents) {
      for (let i = 0; i < cells; i++) body.push(dirCode(currents[i]));
    }

    body.push(entities.length & 0xff);
    for (const e of entities) {
      const kind = KIND_TO_CODE[e.kind];
      if (kind == null) throw new Error("bad_kind:" + e.kind);
      body.push(kind, e.x & 0xff, e.y & 0xff);
      let flags = 0;
      if (e.is_active) flags |= 1;
      if (e.pushable) flags |= 2;
      const canPull = !!(e.pullable || (e.capabilities && e.capabilities.can_pull));
      const canSwap = !!(e.swappable || (e.capabilities && e.capabilities.can_swap));
      if (canPull) flags |= 4;
      if (canSwap) flags |= 8;
      if (e.mirror_fixed === false) flags |= 16;
      body.push(flags);
      body.push(dirCode(e.arm_a), dirCode(e.arm_b), dirCode(e.pad_drift), dirCode(e.beam_dir));
      // Preserve push_strength 0 (puller artisans); only default when field is absent.
      let push = 0;
      if (e.capabilities && e.capabilities.push_strength != null) {
        push = e.capabilities.push_strength | 0;
      } else if (e.kind === "hero") {
        push = 1;
      }
      body.push(push & 0xff);
      body.push((e.beam_color || e.beam || 0) & 0xff);
    }

    const payload = new Uint8Array(body);
    const sum = crc32(payload);
    const out = new Uint8Array(payload.length + 4);
    out.set(payload, 0);
    out[payload.length] = (sum >>> 24) & 0xff;
    out[payload.length + 1] = (sum >>> 16) & 0xff;
    out[payload.length + 2] = (sum >>> 8) & 0xff;
    out[payload.length + 3] = sum & 0xff;
    return "AW1." + toBase64Url(out);
  }

  function decodeLevel(code) {
    const raw = String(code || "").trim();
    if (!raw) throw new Error("empty");
    let payloadStr = raw;
    if (raw.startsWith("AW1.")) payloadStr = raw.slice(4);
    else if (raw.startsWith("AW1")) payloadStr = raw.slice(3).replace(/^\./, "");

    const bytes = fromBase64Url(payloadStr);
    if (bytes.length < 12) throw new Error("too_short");
    const sumGot =
      ((bytes[bytes.length - 4] << 24) |
        (bytes[bytes.length - 3] << 16) |
        (bytes[bytes.length - 2] << 8) |
        bytes[bytes.length - 1]) >>> 0;
    const payload = bytes.subarray(0, bytes.length - 4);
    if (crc32(payload) !== sumGot) throw new Error("checksum");

    let i = 0;
    if (payload[i++] !== MAGIC0 || payload[i++] !== MAGIC1) throw new Error("magic");
    const ver = payload[i++];
    if (ver !== VERSION) throw new Error("version");
    i++; // flags
    const w = payload[i++];
    const h = payload[i++];
    if (w < 3 || h < 3 || w > 16 || h > 16) throw new Error("grid_size");
    const cells = w * h;
    const vx = payload[i++];
    const hy = payload[i++];

    const tiles = [];
    for (let c = 0; c < cells; c++) {
      const code = payload[i++];
      const name = CODE_TO_TILE[code];
      if (!name) throw new Error("bad_tile_code");
      tiles.push(name);
    }

    const hasCurrents = payload[i++] === 1;
    const currents = [];
    if (hasCurrents) {
      for (let c = 0; c < cells; c++) {
        const d = CODE_TO_DIR[payload[i++]] || "none";
        currents.push(d);
      }
    }

    const nEnt = payload[i++];
    const entities = [];
    for (let e = 0; e < nEnt; e++) {
      const kind = CODE_TO_KIND[payload[i++]];
      const x = payload[i++];
      const y = payload[i++];
      const flags = payload[i++];
      const arm_a = CODE_TO_DIR[payload[i++]];
      const arm_b = CODE_TO_DIR[payload[i++]];
      const pad_drift = CODE_TO_DIR[payload[i++]];
      const beam_dir = CODE_TO_DIR[payload[i++]];
      const push = payload[i++];
      const beam = payload[i++];
      if (!kind) throw new Error("bad_kind_code");
      const ent = { id: e + 1, kind, x, y };
      if (kind === "hero") {
        ent.is_active = !!(flags & 1) || e === 0;
        ent.capabilities = {
          // Keep explicit 0 (pull-only artisan); absent legacy bytes already defaulted at encode.
          push_strength: push,
          can_pull: !!(flags & 4),
          can_swap: !!(flags & 8),
        };
      } else if (kind === "box") {
        ent.pushable = true;
        ent.pullable = !!(flags & 4);
        ent.swappable = !!(flags & 8);
      } else if (kind === "mirror") {
        ent.mirror_fixed = !(flags & 16);
        ent.arm_a = arm_a === "none" ? "E" : arm_a;
        ent.arm_b = arm_b === "none" ? "S" : arm_b;
        ent.pushable = !!(flags & 2);
      } else if (kind === "lily_pad") {
        ent.pad_drift = pad_drift === "none" ? "E" : pad_drift;
      } else if (kind === "beam_emitter") {
        ent.beam_dir = beam_dir === "none" ? "E" : beam_dir;
        ent.beam_color = beam || 1;
      } else if (kind === "skipping_stone") {
        ent.pushable = true;
      }
      entities.push(ent);
    }

    // Ensure one active hero
    const heroes = entities.filter((e) => e.kind === "hero");
    if (heroes.length) {
      if (!heroes.some((h) => h.is_active)) heroes[0].is_active = true;
    }

    const level = {
      schema_version: 1,
      rule_version: "m0-v1.0",
      level_id: "custom_import",
      world_or_fusion: "clockwork_north",
      grid: { width: w, height: h, wrap_edges: false },
      seams: {
        vertical_x: vx === 255 ? null : vx,
        horizontal_y: hy === 255 ? null : hy,
      },
      tiles,
      entities,
      intended_mechanisms: ["push_single"],
      golden_solution: [],
      originality_checked: true,
      verification: { min_steps: 0, solver_status: "ugc_unverified", final_state_hash: "0" },
    };
    if (hasCurrents) level.currents = currents;
    return level;
  }

  function tryDecode(code) {
    try {
      return { ok: true, level: decodeLevel(code) };
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  }

  return {
    VERSION,
    encodeLevel,
    decodeLevel,
    tryDecode,
  };
})();

export default ShortCode;
