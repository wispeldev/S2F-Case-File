/**
 * CaseFile v3.0 Semantic Auto-Layout, Multi-Lamp Track & Connection Clearance Solver
 * Pure, engine-free deterministic ES module (runs identically in Node.js and browsers).
 *
 * Responsibilities:
 *  1. Resolve board preset dimensions ('compact' | 'standard' | 'wide' | 'mega-wall') and zones.
 *  2. Auto-place evidence items that omit manual `pos` using declarative layout hints
 *     (`zone`, `cluster`, `attachTo`, `relation`, `order`) with deterministic collision avoidance
 *     while strictly preserving any manual `[x, y]` override.
 *  3. Compute multi-lamp overhead track positions for wide / mega-wall / multi-zone boards.
 *  4. Compute per-connection 3D Z clearance envelopes so cords/rubber bands/twine/chains
 *     route cleanly in front of intervening higher-Z documents without ever clipping through paper.
 */

import { BOARD_PRESETS } from './case-contract.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function hashStr(str) {
  let h = 2166136261 >>> 0;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededUnit(seed, salt = 0) {
  let a = ((seed >>> 0) + Math.imul(salt | 0, 0x9e3779b1)) >>> 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Resolves effective board dimensions from preset + explicit width/height.
 */
export function resolveBoardDimensions(board = {}) {
  const presetSpec =
    board.preset && BOARD_PRESETS[board.preset] ? BOARD_PRESETS[board.preset] : null;
  const width =
    typeof board.width === 'number' && Number.isFinite(board.width) && board.width > 0
      ? board.width
      : presetSpec?.width ?? 16;
  const height =
    typeof board.height === 'number' && Number.isFinite(board.height) && board.height > 0
      ? board.height
      : presetSpec?.height ?? 10;
  return { width, height };
}

/**
 * Computes overhead dome / gallery rail track-lamp positions for a board.
 * - compact / standard single-zone boards: 1 centered dome lamp (preserves intimate single-lamp look).
 * - wide / mega-wall or explicit `trackLamps`: 2..4 evenly spaced rail spots plus optional zone lamps.
 *
 * @param {object} board
 * @param {number[]} [baseLampPos=[0, 6.75, 3.65]]
 * @returns {Array<{ x: number, y: number, z: number, targetX: number, targetY: number, intensityScale: number, angleScale: number }>}
 */
export function computeTrackLampPositions(board = {}, baseLampPos = [0, 6.75, 3.65]) {
  const { width, height } = resolveBoardDimensions(board);
  const lampY = Math.max(baseLampPos[1] ?? 6.75, height * 0.5 + 1.65);
  const lampZ = baseLampPos[2] ?? 3.65;

  // Explicit array of [x, y, z] lamp positions
  if (Array.isArray(board.trackLamps) && board.trackLamps.length > 0) {
    const count = board.trackLamps.length;
    const scale = count === 1 ? 1.0 : clamp(1.18 / Math.pow(count, 0.42), 0.55, 0.92);
    return board.trackLamps.map((p) => ({
      x: Number(p[0]) || 0,
      y: Number(p[1]) || lampY,
      z: Number(p[2]) || lampZ,
      targetX: Number(p[0]) || 0,
      targetY: 0,
      intensityScale: scale,
      angleScale: count > 1 ? 0.88 : 1.0,
    }));
  }

  // Zones explicitly requesting dedicated lamps
  const zoneLamps = Array.isArray(board.zones)
    ? board.zones.filter((z) => z && z.lamp === true && Array.isArray(z.bounds) && z.bounds.length === 4)
    : [];
  if (zoneLamps.length > 0) {
    const count = zoneLamps.length;
    const scale = count === 1 ? 1.0 : clamp(1.18 / Math.pow(count, 0.42), 0.55, 0.92);
    return zoneLamps.map((z) => {
      const cx = (z.bounds[0] + z.bounds[2]) * 0.5;
      const cy = (z.bounds[1] + z.bounds[3]) * 0.5;
      return {
        x: +cx.toFixed(3),
        y: +lampY.toFixed(3),
        z: +lampZ.toFixed(3),
        targetX: +cx.toFixed(3),
        targetY: +(cy * 0.35).toFixed(3),
        intensityScale: scale,
        angleScale: count > 1 ? 0.86 : 1.0,
      };
    });
  }

  // Determine lamp count automatically from width / preset / explicit count
  let count = 1;
  if (typeof board.trackLamps === 'number' && Number.isFinite(board.trackLamps) && board.trackLamps >= 1) {
    count = clamp(Math.round(board.trackLamps), 1, 5);
  } else if (board.trackLamps === true || width >= 21 || board.preset === 'wide' || board.preset === 'mega-wall') {
    if (width >= 30 || board.preset === 'mega-wall') count = 3;
    else count = 2;
  }

  if (count === 1) {
    return [
      {
        x: baseLampPos[0] ?? 0,
        y: +lampY.toFixed(3),
        z: +lampZ.toFixed(3),
        targetX: 0,
        targetY: -0.15,
        intensityScale: 1.0,
        angleScale: 1.0,
      },
    ];
  }

  const span = width * 0.64;
  const scale = clamp(1.22 / Math.pow(count, 0.42), 0.58, 0.9);
  const lamps = [];
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0.5 : i / (count - 1);
    const x = -span * 0.5 + span * u;
    lamps.push({
      x: +x.toFixed(3),
      y: +lampY.toFixed(3),
      z: +lampZ.toFixed(3),
      targetX: +x.toFixed(3),
      targetY: -0.15,
      intensityScale: scale,
      angleScale: 0.86,
    });
  }
  return lamps;
}

/**
 * Ensures zones map cleanly by name/id and auto-partitions the board horizontally
 * if evidence references zone names that weren't explicitly given bounds.
 */
function buildZoneMap(board, evidence) {
  const { width, height } = resolveBoardDimensions(board);
  const padX = Math.min(1.0, width * 0.06);
  const padY = Math.min(0.85, height * 0.085);
  const map = new Map();

  if (Array.isArray(board.zones)) {
    for (const z of board.zones) {
      if (!z) continue;
      const key = z.id || z.name;
      if (key && Array.isArray(z.bounds) && z.bounds.length === 4) {
        map.set(key, { ...z, bounds: [...z.bounds] });
        if (z.name && z.name !== key) map.set(z.name, map.get(key));
      }
    }
  }

  // Discover any undeclared zone names referenced by evidence items
  const undeclared = [];
  for (const ev of evidence) {
    if (ev?.zone && !map.has(ev.zone) && !undeclared.includes(ev.zone)) {
      undeclared.push(ev.zone);
    }
  }
  if (undeclared.length > 0) {
    const usableW = Math.max(4, width - padX * 2);
    const sliceW = usableW / undeclared.length;
    const xStart = -width * 0.5 + padX;
    undeclared.forEach((name, idx) => {
      const x0 = xStart + idx * sliceW + 0.25;
      const x1 = xStart + (idx + 1) * sliceW - 0.25;
      const y0 = -height * 0.5 + padY;
      const y1 = height * 0.5 - padY;
      map.set(name, { id: name, name, bounds: [x0, y0, x1, y1] });
    });
  }

  return map;
}

function defaultBoundsFor(board) {
  const { width, height } = resolveBoardDimensions(board);
  const padX = Math.min(1.2, width * 0.075);
  const padY = Math.min(1.0, height * 0.1);
  return [-width * 0.5 + padX, -height * 0.5 + padY, width * 0.5 - padX, height * 0.5 - padY];
}

function computeRelationOffset(anchorEv, ev, relation) {
  const aw = anchorEv.size?.[0] ?? 2.2;
  const ah = anchorEv.size?.[1] ?? 2.4;
  const ew = ev.size?.[0] ?? 2.0;
  const eh = ev.size?.[1] ?? 2.0;
  const gap = 0.42;

  switch (relation) {
    case 'below':
      return [0, -(ah * 0.5 + eh * 0.5 + gap)];
    case 'above':
      return [0, ah * 0.5 + eh * 0.5 + gap];
    case 'right':
      return [aw * 0.5 + ew * 0.5 + gap, 0];
    case 'left':
      return [-(aw * 0.5 + ew * 0.5 + gap), 0];
    case 'overlap':
      return [aw * 0.34, -ah * 0.28];
    case 'near':
    default: {
      const h = hashStr(ev.id || 'ev');
      const ang = seededUnit(h, 3) * Math.PI * 2;
      const rx = (aw + ew) * 0.42 + gap;
      const ry = (ah + eh) * 0.42 + gap;
      return [Math.cos(ang) * rx, Math.sin(ang) * ry];
    }
  }
}

/**
 * Deterministic semantic layout solver.
 * Items that already provide explicit numeric `[x, y]` `pos` are NEVER moved
 * (preserving 100% backward compatibility and artistic manual overrides).
 * Items with `pos == null` (or `autoLayout: true`) are placed cleanly within their
 * zone/cluster/attachTo anchor and separated via iterative AABB collision relaxation.
 *
 * @param {object} manifest - Normalized or raw manifest (mutates a shallow clone's evidence[].pos safely).
 * @returns {{ board: object, evidence: object[], solvedCount: number, zones: object[] }}
 */
export function solveBoardLayout(manifest) {
  const board = manifest?.board ? { ...manifest.board } : {};
  const { width, height } = resolveBoardDimensions(board);
  board.width = width;
  board.height = height;

  const srcEvidence = Array.isArray(manifest?.evidence) ? manifest.evidence : [];
  const evidence = srcEvidence.map((ev) => ({
    ...ev,
    pos: Array.isArray(ev.pos) && ev.pos.length === 2 && Number.isFinite(ev.pos[0]) && Number.isFinite(ev.pos[1])
      ? [ev.pos[0], ev.pos[1]]
      : null,
  }));

  const zoneMap = buildZoneMap(board, evidence);
  const fullBounds = defaultBoundsFor(board);

  // Track which items have manual pinned positions vs solver-controlled positions
  const pinnedIds = new Set();
  const byId = new Map();
  for (const ev of evidence) {
    byId.set(ev.id, ev);
    if (ev.pos !== null && ev.autoLayout !== true) {
      pinnedIds.add(ev.id);
    }
  }

  let solvedCount = 0;

  // Group auto-placed items per (side, zone/cluster) for clean initial grid/ring placement
  const groups = new Map();
  const deferredAttach = [];

  for (const ev of evidence) {
    if (pinnedIds.has(ev.id)) continue;
    solvedCount += 1;
    if (ev.attachTo && byId.has(ev.attachTo)) {
      deferredAttach.push(ev);
      continue;
    }
    const side = ev.side || 'front';
    const key = `${side}::${ev.zone || '__board__'}::${ev.cluster || '__default__'}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(ev);
  }

  // Pass 1: Place non-attached items in clean reading-order grids inside their zone/cluster bounds
  for (const [key, items] of groups.entries()) {
    items.sort((a, b) => {
      const oa = Number.isFinite(a.order) ? a.order : a.enterAt ?? 0;
      const ob = Number.isFinite(b.order) ? b.order : b.enterAt ?? 0;
      return oa - ob || String(a.id).localeCompare(String(b.id));
    });

    const parts = key.split('::');
    const zoneName = parts[1] === '__board__' ? null : parts[1];
    const clusterName = parts[2] === '__default__' ? null : parts[2];
    const zSpec = zoneName ? zoneMap.get(zoneName) : null;
    const [x0, y0, x1, y1] = zSpec ? zSpec.bounds : fullBounds;
    const zw = Math.max(2.2, x1 - x0);
    const zh = Math.max(2.2, y1 - y0);

    // If a named cluster shares the same zone with others, offset cluster center deterministically
    let cx = (x0 + x1) * 0.5;
    let cy = (y0 + y1) * 0.5;
    let spanW = zw;
    let spanH = zh;
    if (clusterName) {
      const h = hashStr(clusterName);
      cx = x0 + zw * (0.25 + seededUnit(h, 1) * 0.5);
      cy = y0 + zh * (0.25 + seededUnit(h, 2) * 0.5);
      spanW = Math.min(zw * 0.72, 6.5);
      spanH = Math.min(zh * 0.72, 4.8);
    }

    const n = items.length;
    const cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * (spanW / Math.max(1, spanH))))));
    const rows = Math.max(1, Math.ceil(n / cols));

    items.forEach((ev, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const u = cols === 1 ? 0.5 : col / (cols - 1);
      const v = rows === 1 ? 0.5 : row / (rows - 1);
      const ew = ev.size?.[0] ?? 2.2;
      const eh = ev.size?.[1] ?? 2.4;
      const innerW = Math.max(0.5, spanW - ew);
      const innerH = Math.max(0.5, spanH - eh);
      const h = hashStr(ev.id || idx);
      const jx = (seededUnit(h, 7) - 0.5) * 0.28;
      const jy = (seededUnit(h, 11) - 0.5) * 0.24;

      const px = cx - innerW * 0.5 + u * innerW + jx;
      const py = cy + innerH * 0.5 - v * innerH + jy;
      ev.pos = [
        +clamp(px, x0 + ew * 0.5, x1 - ew * 0.5).toFixed(3),
        +clamp(py, y0 + eh * 0.5, y1 - eh * 0.5).toFixed(3),
      ];
    });
  }

  // Pass 2: Place attachTo items relative to their anchor (handles chains up to 4 hops)
  for (let pass = 0; pass < 4; pass++) {
    for (const ev of deferredAttach) {
      if (ev.pos !== null) continue;
      const anchor = byId.get(ev.attachTo);
      if (!anchor || !anchor.pos) continue;
      const [dx, dy] = computeRelationOffset(anchor, ev, ev.relation || 'near');
      const zSpec = ev.zone ? zoneMap.get(ev.zone) : null;
      const [x0, y0, x1, y1] = zSpec ? zSpec.bounds : fullBounds;
      const ew = ev.size?.[0] ?? 2.0;
      const eh = ev.size?.[1] ?? 2.0;
      ev.pos = [
        +clamp(anchor.pos[0] + dx, x0 + ew * 0.5, x1 - ew * 0.5).toFixed(3),
        +clamp(anchor.pos[1] + dy, y0 + eh * 0.5, y1 - eh * 0.5).toFixed(3),
      ];
    }
  }

  // Fallback for any unresolved cycle in attachTo
  for (const ev of evidence) {
    if (!ev.pos) ev.pos = [0, 0];
  }

  // Pass 3: Iterative AABB collision separation for auto-placed items (per board side)
  if (solvedCount > 0) {
    const pad = 0.34;
    for (let iter = 0; iter < 18; iter++) {
      let moved = false;
      for (let i = 0; i < evidence.length; i++) {
        const a = evidence[i];
        const aPinned = pinnedIds.has(a.id);
        const aSide = a.side || 'front';
        const aw = (a.size?.[0] ?? 2.0) * 0.5 + pad * 0.5;
        const ah = (a.size?.[1] ?? 2.0) * 0.5 + pad * 0.5;

        for (let j = i + 1; j < evidence.length; j++) {
          const b = evidence[j];
          const bPinned = pinnedIds.has(b.id);
          if (aPinned && bPinned) continue;
          if ((b.side || 'front') !== aSide) continue;
          // Intentional overlaps stay overlapped
          if (
            (a.relation === 'overlap' && a.attachTo === b.id) ||
            (b.relation === 'overlap' && b.attachTo === a.id)
          ) {
            continue;
          }

          const bw = (b.size?.[0] ?? 2.0) * 0.5 + pad * 0.5;
          const bh = (b.size?.[1] ?? 2.0) * 0.5 + pad * 0.5;

          const dx = b.pos[0] - a.pos[0];
          const dy = b.pos[1] - a.pos[1];
          const ox = aw + bw - Math.abs(dx);
          const oy = ah + bh - Math.abs(dy);

          if (ox > 0 && oy > 0) {
            moved = true;
            let pushX = 0;
            let pushY = 0;
            if (ox < oy) {
              const s = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
              pushX = s * ox * 0.52;
            } else {
              const s = dy === 0 ? (j % 2 === 0 ? 1 : -1) : Math.sign(dy);
              pushY = s * oy * 0.52;
            }

            if (!aPinned && !bPinned) {
              a.pos[0] -= pushX * 0.5;
              a.pos[1] -= pushY * 0.5;
              b.pos[0] += pushX * 0.5;
              b.pos[1] += pushY * 0.5;
            } else if (!aPinned) {
              a.pos[0] -= pushX;
              a.pos[1] -= pushY;
            } else if (!bPinned) {
              b.pos[0] += pushX;
              b.pos[1] += pushY;
            }
          }
        }
      }

      // Re-clamp auto-placed items inside their bounds
      for (const ev of evidence) {
        if (pinnedIds.has(ev.id)) continue;
        const zSpec = ev.zone ? zoneMap.get(ev.zone) : null;
        const [x0, y0, x1, y1] = zSpec ? zSpec.bounds : fullBounds;
        const ew = (ev.size?.[0] ?? 2.0) * 0.5;
        const eh = (ev.size?.[1] ?? 2.0) * 0.5;
        ev.pos[0] = +clamp(ev.pos[0], x0 + ew, x1 - ew).toFixed(3);
        ev.pos[1] = +clamp(ev.pos[1], y0 + eh, y1 - eh).toFixed(3);
      }

      if (!moved) break;
    }
  }

  return {
    board,
    evidence,
    solvedCount,
    zones: [...new Set(zoneMap.values())],
  };
}

/**
 * 2D segment vs Axis-Aligned Bounding Box (expanded slightly for rotation/curl margin)
 * Liang-Barsky intersection test.
 */
function segmentIntersectsBox(ax, ay, bx, by, minX, minY, maxX, maxY) {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const checks = [
    [-dx, ax - minX],
    [dx, maxX - ax],
    [-dy, ay - minY],
    [dy, maxY - ay],
  ];
  for (let i = 0; i < 4; i++) {
    const p = checks[i][0];
    const q = checks[i][1];
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

/**
 * Computes the Z-clearance envelope along a 2D span `(fromPt -> toPt)` on a given board side.
 * Ensures any yarn, rubber band, twine, or chain arches cleanly OVER the tallest intervening
 * evidence sheet, folder, or bulging evidence bag — guaranteeing zero paper-piercing clipping!
 *
 * @param {{ x: number, y: number, z: number }} fromPt
 * @param {{ x: number, y: number, z: number }} toPt
 * @param {Array<{ id: string, side?: string, pos: [number, number], size: [number, number], type?: string, topZ: number }>} items
 * @param {{ side?: string, excludeIds?: Set<string> }} [opts]
 * @returns {{ maxObstacleZ: number, clearanceZ: number, obstacleIds: string[] }}
 */
export function computeConnectionClearanceZ(fromPt, toPt, items, opts = {}) {
  const side = opts.side || 'front';
  const exclude = opts.excludeIds || new Set();
  let maxObstacleZ = Math.max(fromPt.z ?? 0, toPt.z ?? 0);
  const obstacleIds = [];

  for (const item of items || []) {
    if (!item || !item.pos || !item.size) continue;
    if ((item.side || 'front') !== side) continue;
    if (exclude.has(item.id)) continue;

    const hw = item.size[0] * 0.56 + 0.14;
    const hh = item.size[1] * 0.56 + 0.14;
    const minX = item.pos[0] - hw;
    const maxX = item.pos[0] + hw;
    const minY = item.pos[1] - hh;
    const maxY = item.pos[1] + hh;

    if (segmentIntersectsBox(fromPt.x, fromPt.y, toPt.x, toPt.y, minX, minY, maxX, maxY)) {
      const itemTop = Number.isFinite(item.topZ) ? item.topZ : 0.16;
      if (itemTop > maxObstacleZ) {
        maxObstacleZ = itemTop;
      }
      obstacleIds.push(item.id);
    }
  }

  // Clearance sits tightly proud of the tallest intervening paper/bag/curl peak (no giant floating arch)
  const clearanceZ = maxObstacleZ + 0.034;
  return { maxObstacleZ, clearanceZ, obstacleIds };
}

/**
 * Computes side-by-side world offsets `[x, y, z]` for `boards[]` (1..N independent framed boards
 * mounted along the detective room wall with realistic walnut-frame spacing).
 * Boards that already specify an explicit numeric `offset: [x, y, z]` preserve it.
 *
 * @param {Array<object>} boards
 * @param {number} [gap=1.85]
 * @returns {Array<{ id: string, width: number, height: number, offset: [number, number, number] }>}
 */
export function resolveMultiBoardOffsets(boards, gap = 1.85) {
  if (!Array.isArray(boards) || boards.length === 0) return [];
  const dims = boards.map((b, idx) => {
    const { width, height } = resolveBoardDimensions(b);
    return {
      id: b.id || `board_${idx + 1}`,
      width,
      height,
      explicitOffset:
        Array.isArray(b.offset) && b.offset.length === 3 && b.offset.every(Number.isFinite)
          ? [...b.offset]
          : null,
    };
  });

  if (dims.length === 1) {
    return [
      {
        id: dims[0].id,
        width: dims[0].width,
        height: dims[0].height,
        offset: dims[0].explicitOffset || [0, 0, 0],
      },
    ];
  }

  const totalW = dims.reduce((acc, d) => acc + d.width, 0) + gap * (dims.length - 1);
  let cursorX = -totalW * 0.5;
  return dims.map((d) => {
    const cx = cursorX + d.width * 0.5;
    cursorX += d.width + gap;
    return {
      id: d.id,
      width: d.width,
      height: d.height,
      offset: d.explicitOffset || [+cx.toFixed(3), 0, 0],
    };
  });
}

function evidenceThicknessFor(type) {
  switch (type) {
    case 'evidence_bag':
      return 0.068;
    case 'audio_cassette':
      return 0.042;
    case 'manila_folder':
      return 0.028;
    case 'multi_page_dossier':
      return 0.026;
    case 'polaroid':
      return 0.014;
    case 'tape_strip':
      return 0.006;
    default:
      return 0.011;
  }
}

/**
 * Overlap-aware flush Z-stacking per `(boardId, side)`.
 * Non-overlapping items sit physically FLUSH on the board (`z = 0.008`, <1 mm off cork),
 * while overlapping items step chronologically right on top of the underlying sheet's topZ.
 * Guarantees ZERO detached floating items during 180-degree board flips AND zero Z-fighting!
 *
 * @param {Array<object>} evidenceList
 * @returns {Map<string, number>}
 */
export function computeFlushEvidenceZ(evidenceList) {
  const zOffsetById = new Map();
  if (!Array.isArray(evidenceList) || evidenceList.length === 0) return zOffsetById;

  // Group by (boardId, side)
  const buckets = new Map();
  evidenceList.forEach((ev, origIdx) => {
    const key = `${ev.boardId || 'board_1'}::${ev.side || 'front'}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ ev, origIdx });
  });

  const FLUSH_BASE_Z = 0.008;
  const OVERLAP_GAP = 0.006;

  for (const items of buckets.values()) {
    items.sort((a, b) => {
      const behindDiff = (a.ev.behind ? -1 : 0) - (b.ev.behind ? -1 : 0);
      if (behindDiff !== 0) return behindDiff;
      const layerDiff = (a.ev.layer ?? 0) - (b.ev.layer ?? 0);
      if (layerDiff !== 0) return layerDiff;
      const enterDiff = (a.ev.enterAt ?? 0) - (b.ev.enterAt ?? 0);
      if (enterDiff !== 0) return enterDiff;
      return a.origIdx - b.origIdx;
    });

    const placed = [];
    for (let i = 0; i < items.length; i++) {
      const { ev } = items[i];
      const px = ev.pos?.[0] ?? 0;
      const py = ev.pos?.[1] ?? 0;
      // Inflate slightly for rotation angle so rotated corners never intersect earlier sheets
      const rot = Math.abs(ev.rotDeg ?? 0) * (Math.PI / 180);
      const rawW = ev.size?.[0] ?? 2.0;
      const rawH = ev.size?.[1] ?? 2.0;
      const hw = (rawW * Math.cos(rot) + rawH * Math.sin(rot)) * 0.5 + 0.06;
      const hh = (rawW * Math.sin(rot) + rawH * Math.cos(rot)) * 0.5 + 0.06;

      let baseZ = FLUSH_BASE_Z;
      for (let j = 0; j < placed.length; j++) {
        const prev = placed[j];
        const overlapsX = Math.abs(px - prev.px) < hw + prev.hw;
        const overlapsY = Math.abs(py - prev.py) < hh + prev.hh;
        if (overlapsX && overlapsY) {
          if (prev.topZ + OVERLAP_GAP > baseZ) {
            baseZ = prev.topZ + OVERLAP_GAP;
          }
        }
      }

      // Tiny deterministic micro-offset prevents coplanar Z-fighting even at touching edges
      const assignedZ = +(baseZ + (i % 7) * 0.0004).toFixed(5);
      const topZ = assignedZ + evidenceThicknessFor(ev.type);
      zOffsetById.set(ev.id, assignedZ);
      placed.push({ px, py, hw, hh, topZ });
    }
  }

  return zOffsetById;
}
