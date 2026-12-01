/**
 * CaseFile 2D Procedural Texture & Evidence Print Engine
 * Pure Canvas 2D / DOM ES module — zero external dependencies, deterministic by seed,
 * full UTF-8 Turkish / Latin-Extended support via local offline OFL fonts.
 */

// ---------------------------------------------------------------------------
// Global Print Telemetry & Scaling
// ---------------------------------------------------------------------------

let _printScale = 1;
let _onPrint = null;

/**
 * Sets the global resolution multiplier for procedural textures and evidence prints.
 * @param {number} s
 */
export function setPrintScale(s) {
  if (typeof s === 'number' && Number.isFinite(s) && s > 0) {
    _printScale = Math.max(0.25, Math.min(4, s));
  }
  return _printScale;
}

/**
 * Returns the active global print scale multiplier.
 * @returns {number}
 */
export function getPrintScale() {
  return _printScale;
}

/**
 * Registers a print telemetry callback invoked after every texture or card print:
 * cb(elapsedMs, widthPx, heightPx, label)
 * @param {((ms: number, widthPx: number, heightPx: number, label?: string) => void) | null} cb
 */
export function onPrint(cb) {
  _onPrint = typeof cb === 'function' ? cb : null;
}

function _emitPrint(t0, w, h, label) {
  if (_onPrint) {
    const dt = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    _onPrint(dt, w, h, label);
  }
}

function _now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG
// ---------------------------------------------------------------------------

/**
 * Mulberry32 fast deterministic 32-bit PRNG returning values in [0, 1).
 * @param {number} seed
 * @returns {() => number}
 */
export function mulberry32(seed = 407) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Hashes a string or number deterministically into an unsigned 32-bit integer seed.
 * @param {string|number} input
 * @param {number} baseSeed
 * @returns {number}
 */
export function hashSeed(input, baseSeed = 2166136261) {
  if (typeof input === 'number' && Number.isFinite(input)) {
    let x = (input | 0) ^ (baseSeed | 0);
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    return (x ^ (x >>> 16)) >>> 0;
  }
  const str = String(input ?? '');
  let h = baseSeed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------------------------------------------------------------------------
// Font Readiness & UTF-8 Text Wrapping
// ---------------------------------------------------------------------------

const REQUIRED_FONT_SPECS = [
  '400 24px "CaseTypewriter"',
  '400 24px "CaseNews"',
  '700 24px "CaseNews"',
  '400 24px "CaseHand"',
  '400 24px "CaseUI"',
  '700 24px "CaseUI"',
];

const TURKISH_PROBE = 'CaseFile ğĞşŞıİöÖüÜçÇ 0123456789';

/**
 * Awaits document.fonts.ready and forces rasterization of all bundled offline fonts
 * including Turkish Latin-Extended glyphs before returning.
 * @returns {Promise<void>}
 */
export async function waitForFonts() {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.all(
      REQUIRED_FONT_SPECS.map((spec) =>
        document.fonts.load(spec, TURKISH_PROBE).catch(() => null)
      )
    );
  } catch {
    // Ignore individual font load rejections and still await ready
  }
  await document.fonts.ready;
}

/**
 * Wraps UTF-8 text (including Turkish Latin-Extended glyphs) cleanly within maxWidth.
 * Preserves explicit newline characters and breaks oversized tokens by character.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} maxWidth
 * @returns {string[]}
 */
export function wrapText(ctx, text, maxWidth) {
  const str = String(text ?? '');
  if (!str) return [];
  const paragraphs = str.split(/\r?\n/);
  const lines = [];
  const limit = Math.max(12, maxWidth);

  for (const para of paragraphs) {
    if (para.trim() === '') {
      lines.push('');
      continue;
    }
    const words = para.trim().split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= limit) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current);
        current = '';
      }
      if (ctx.measureText(word).width <= limit) {
        current = word;
      } else {
        let chunk = '';
        for (const ch of Array.from(word)) {
          const next = chunk + ch;
          if (ctx.measureText(next).width > limit && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = next;
          }
        }
        current = chunk;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawWrappedLines(ctx, lines, x, y, lineHeight, maxLines = Infinity, align = 'left') {
  const count = Math.min(lines.length, maxLines);
  ctx.textAlign = align;
  for (let i = 0; i < count; i++) {
    ctx.fillText(lines[i], x, y + i * lineHeight);
  }
  return count;
}

// ---------------------------------------------------------------------------
// Canvas & Color Helpers
// ---------------------------------------------------------------------------

function makeCanvas(w, h, readFrequently = false) {
  const cw = Math.max(2, Math.round(w));
  const ch = Math.max(2, Math.round(h));
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(cw, ch);
  }
  throw new Error('CaseFile casekit-2d requires a browser Canvas or OffscreenCanvas environment.');
}

function getCtx(canvas, readFrequently = false) {
  return canvas.getContext('2d', readFrequently ? { willReadFrequently: true } : undefined);
}

function hexToRgb(hex) {
  const clean = String(hex || '#000000').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r, g, b) {
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${cl(r)}${cl(g)}${cl(b)}`;
}

function mixHex(a, b, t) {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

function rgba(hex, alpha) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function resolveCanvasDims(opts, defaultWorldW, defaultWorldH, defaultPpu = 220) {
  const scale = opts.scale ?? _printScale;
  const ppu = (opts.pxPerUnit ?? defaultPpu) * scale;
  if (Number.isFinite(opts.width) && Number.isFinite(opts.height)) {
    return {
      W: Math.max(32, Math.round(opts.width * (opts.scale ?? 1))),
      H: Math.max(32, Math.round(opts.height * (opts.scale ?? 1))),
      ppu,
    };
  }
  const sizeArr = Array.isArray(opts.size) && opts.size.length === 2 ? opts.size : [defaultWorldW, defaultWorldH];
  const worldW = Math.max(0.2, Number(sizeArr[0]) || defaultWorldW);
  const worldH = Math.max(0.2, Number(sizeArr[1]) || defaultWorldH);
  const maxPx = (opts.maxPx ?? 1800) * scale;
  const rawW = worldW * ppu;
  const rawH = worldH * ppu;
  const cap = Math.min(1, maxPx / Math.max(rawW, rawH));
  return {
    W: Math.max(32, Math.round(rawW * cap)),
    H: Math.max(32, Math.round(rawH * cap)),
    ppu: ppu * cap,
  };
}

function mergeEvidenceOpts(opts = {}) {
  const content = opts.content && typeof opts.content === 'object' ? opts.content : {};
  return { ...content, ...opts };
}

// ---------------------------------------------------------------------------
// Noise & Paper Substrate Helpers
// ---------------------------------------------------------------------------

function tileValueNoise(size, cells, r) {
  const lat = new Float32Array(cells * cells);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(size * size);
  const s = cells / size;
  for (let y = 0; y < size; y++) {
    const fy = y * s;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % cells) * cells;
    const r1 = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < size; x++) {
      const fx = x * s;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const c0 = x0 % cells;
      const c1 = (x0 + 1) % cells;
      const a = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * sx;
      const b = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * sx;
      out[y * size + x] = a + (b - a) * sy;
    }
  }
  return out;
}

function heightToNormalCanvas(heightField, w, h, strength = 2.2) {
  const c = makeCanvas(w, h, true);
  const g = getCtx(c, true);
  const img = g.createImageData(w, h);
  const d = img.data;
  const at = (x, y) => heightField[((y + h) % h) * w + ((x + w) % w)];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx =
        (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) -
        (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy =
        (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) -
        (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      let nx = -dx * strength;
      let ny = dy * strength;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const p = (y * w + x) * 4;
      d[p] = clamp255((nx * 0.5 + 0.5) * 255);
      d[p + 1] = clamp255((ny * 0.5 + 0.5) * 255);
      d[p + 2] = clamp255((nz * 0.5 + 0.5) * 255);
      d[p + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function paintPaperSubstrate(ctx, w, h, {
  baseColor = '#f2ebd9',
  seed = 101,
  mottle = 0.055,
  grain = 0.035,
  fibres = 0.9,
  specks = 0.8,
  vignette = 0.14,
} = {}) {
  const r = mulberry32(seed);
  const [br, bg, bb] = hexToRgb(baseColor);
  const img = ctx.createImageData(w, h);
  const d = img.data;

  // Fast coarse grid bilinear noise for paper pulp mottle
  const gw = 16;
  const gh = 16;
  const lat = new Float32Array(gw * gh);
  for (let i = 0; i < lat.length; i++) lat[i] = r() - 0.5;

  const invW = gw / w;
  const invH = gh / h;
  for (let y = 0; y < h; y++) {
    const fy = y * invH;
    const y0 = Math.floor(fy) % gh;
    const y1 = (y0 + 1) % gh;
    const ty = fy - Math.floor(fy);
    const sy = ty * ty * (3 - 2 * ty);
    const nxY = (y / h - 0.5) * 2;

    for (let x = 0; x < w; x++) {
      const fx = x * invW;
      const x0 = Math.floor(fx) % gw;
      const x1 = (x0 + 1) % gw;
      const tx = fx - Math.floor(fx);
      const sx = tx * tx * (3 - 2 * tx);

      const a = lat[y0 * gw + x0] + (lat[y0 * gw + x1] - lat[y0 * gw + x0]) * sx;
      const b = lat[y1 * gw + x0] + (lat[y1 * gw + x1] - lat[y1 * gw + x0]) * sx;
      const pulp = a + (b - a) * sy;

      const nxX = (x / w - 0.5) * 2;
      const edgeDark = vignette * Math.pow(clamp(Math.hypot(nxX, nxY) * 0.72, 0, 1), 2.1);
      const mod = 1 + pulp * mottle * 2 + (r() - 0.5) * grain * 2 - edgeDark;

      const p = (y * w + x) * 4;
      d[p] = clamp255(br * mod);
      d[p + 1] = clamp255(bg * mod);
      d[p + 2] = clamp255(bb * (mod - 0.004));
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle paper fibers
  const fibreCount = Math.round(((w * h) / 480) * fibres);
  ctx.save();
  ctx.lineCap = 'round';
  const lightStroke = rgba(mixHex(baseColor, '#ffffff', 0.65), 0.22);
  const darkStroke = rgba(mixHex(baseColor, '#3b2814', 0.48), 0.12);
  for (let i = 0; i < fibreCount; i++) {
    const x = r() * w;
    const y = r() * h;
    const ang = r() * Math.PI * 2;
    const len = 3 + r() * 14 * (Math.min(w, h) / 400);
    const bend = (r() - 0.5) * len * 0.45;
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;
    ctx.strokeStyle = r() < 0.68 ? lightStroke : darkStroke;
    ctx.lineWidth = 0.5 + r() * 0.85;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * 0.5 - dy * 0.2, y + dy * 0.5 + dx * 0.2 + bend * 0.3, x + dx, y + dy);
    ctx.stroke();
  }

  // Tiny organic pulp inclusions / dust specks
  const speckCount = Math.round(((w * h) / 9000) * specks);
  for (let i = 0; i < speckCount; i++) {
    ctx.fillStyle = r() < 0.75
      ? rgba(mixHex(baseColor, '#2e1d0e', 0.62), 0.14 + r() * 0.18)
      : rgba('#fffdf6', 0.28);
    ctx.beginPath();
    ctx.ellipse(r() * w, r() * h, 0.5 + r() * 1.1, 0.4 + r() * 0.7, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Surface Material Texture Generators (Board Surfaces, Wall, Plastic, Wood, Cords)
// ---------------------------------------------------------------------------

function drawWrappedJaggedChip(ctx, x, y, rx, ry, rot, sides, wobbleSeed, texSize) {
  const bound = Math.max(rx, ry) * 1.45;
  const xOffs = [0];
  const yOffs = [0];
  if (x < bound) xOffs.push(texSize);
  else if (x > texSize - bound) xOffs.push(-texSize);
  if (y < bound) yOffs.push(texSize);
  else if (y > texSize - bound) yOffs.push(-texSize);

  const verts = [];
  for (let k = 0; k < sides; k++) {
    const a = (k / sides) * Math.PI * 2 + Math.sin(k * 2.1 + wobbleSeed) * 0.18;
    const radMod = 0.62 + 0.56 * (0.5 + 0.5 * Math.sin(a * 3.3 + wobbleSeed) * Math.cos(a * 2.1 - wobbleSeed * 0.8));
    verts.push([Math.cos(a) * rx * radMod, Math.sin(a) * ry * radMod]);
  }

  for (const ox of xOffs) {
    for (const oy of yOffs) {
      ctx.save();
      ctx.translate(x + ox, y + oy);
      ctx.rotate(rot);
      ctx.beginPath();
      const n = verts.length;
      ctx.moveTo(verts[0][0], verts[0][1]);
      for (let k = 1; k < n; k++) {
        ctx.lineTo(verts[k][0], verts[k][1]);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

/**
 * Generates seamless ultra-fine pressed natural corkboard PBR textures:
 * 4-6x finer jagged fibrous wood-chip granules, tight micro-pitted dark crevices,
 * subtle warm ochre mottling, subtle roasted edge patina, dead-matte roughness
 * (0.92-0.97), realistic tiny pinhole clusters, and crisp micro-relief normal map
 * (zero oversized circular leopard/terrazzo blotches).
 * @param {number} [seed=42]
 * @param {number} [size=1024]
 * @returns {{ mapCanvas: HTMLCanvasElement, normalCanvas: HTMLCanvasElement, roughnessCanvas: HTMLCanvasElement }}
 */
export function makeCorkTextures(seed = 42, size = 1024) {
  const t0 = _now();
  const texSize = Math.max(128, Math.round(size * Math.min(1.5, _printScale)));
  const r = mulberry32(hashSeed(seed, 0x434f524b));
  const scale = texSize / 1024;

  // Multi-frequency seamless noise for natural warm ochre variation & fibrous micro-grain
  const mottleCoarse = tileValueNoise(texSize, 6, r);
  const mottleMed = tileValueNoise(texSize, 18, r);
  const grainMid = tileValueNoise(texSize, Math.min(110, Math.round(texSize * 0.16)), r);
  const fineNoise = tileValueNoise(texSize, Math.min(256, Math.round(texSize * 0.36)), r);
  const microNoise = tileValueNoise(texSize, Math.min(420, Math.round(texSize * 0.58)), r);

  const mapCanvas = makeCanvas(texSize, texSize, true);
  const mapCtx = getCtx(mapCanvas, true);
  const heightCanvas = makeCanvas(texSize, texSize, true);
  const heightCtx = getCtx(heightCanvas, true);

  // Subtle warm pressed-cork base fill
  mapCtx.fillStyle = '#ad7e50';
  mapCtx.fillRect(0, 0, texSize, texSize);
  heightCtx.fillStyle = '#828282';
  heightCtx.fillRect(0, 0, texSize, texSize);

  // Tightly harmonized natural fine-pressed cork bark chip palette (low-contrast ochre/umber)
  const chipPalette = [
    '#b58657',
    '#be9060',
    '#a3754a',
    '#c69a6a',
    '#9a6d43',
    '#b18253',
    '#c19464',
    '#a97a4e',
    '#91653d',
  ];

  // Pass 1: Dense fine angular pressed cork chips (4-6x finer than legacy blotches)
  const chipCount = Math.round(3200 * scale * scale + 500);
  for (let i = 0; i < chipCount; i++) {
    const x = r() * texSize;
    const y = r() * texSize;
    const rx = (2.1 + r() * 3.8) * scale;
    const ry = rx * (0.36 + r() * 0.56);
    const rot = r() * Math.PI * 2;
    const sides = 5 + ((r() * 3) | 0);
    const col = chipPalette[(r() * chipPalette.length) | 0];
    const wob = r() * 62.8;
    const hByte = clamp255(112 + r() * 32);

    mapCtx.fillStyle = rgba(col, 0.50 + r() * 0.30);
    drawWrappedJaggedChip(mapCtx, x, y, rx, ry, rot, sides, wob, texSize);

    heightCtx.fillStyle = `rgba(${hByte},${hByte},${hByte},0.46)`;
    drawWrappedJaggedChip(heightCtx, x, y, rx, ry, rot, sides, wob, texSize);
  }

  // Pass 2: Ultra-fine fibrous wood-chip slivers & toasted bark flecks
  const sliverCount = Math.round(4800 * scale * scale + 750);
  for (let i = 0; i < sliverCount; i++) {
    const x = r() * texSize;
    const y = r() * texSize;
    const rx = (0.95 + r() * 2.15) * scale;
    const ry = rx * (0.28 + r() * 0.52);
    const rot = r() * Math.PI * 2;
    const pick = r();
    const col = pick < 0.16
      ? '#7c5330'
      : pick > 0.87
        ? '#cfa575'
        : chipPalette[(r() * chipPalette.length) | 0];
    const wob = r() * 62.8;
    const hByte = clamp255(106 + r() * 44);

    mapCtx.fillStyle = rgba(col, 0.44 + r() * 0.34);
    drawWrappedJaggedChip(mapCtx, x, y, rx, ry, rot, 5, wob, texSize);

    if ((i & 1) === 0) {
      heightCtx.fillStyle = `rgba(${hByte},${hByte},${hByte},0.36)`;
      drawWrappedJaggedChip(heightCtx, x, y, rx, ry, rot, 5, wob, texSize);
    }
  }

  // Pass 3: Tight micro-pitted dark crevices & natural bark lenticel fissures
  const pitCount = Math.round(1150 * scale * scale + 200);
  for (let i = 0; i < pitCount; i++) {
    const x = r() * texSize;
    const y = r() * texSize;
    const rx = (0.8 + r() * 2.0) * scale;
    const ry = (0.35 + r() * 0.82) * scale;
    const rot = r() * Math.PI * 2;
    const wob = r() * 62.8;

    mapCtx.fillStyle = rgba('#492d17', 0.24 + r() * 0.26);
    drawWrappedJaggedChip(mapCtx, x, y, rx, ry, rot, 5, wob, texSize);

    heightCtx.fillStyle = 'rgba(42,42,42,0.58)';
    drawWrappedJaggedChip(heightCtx, x, y, rx, ry, rot, 5, wob, texSize);
  }

  const mapImg = mapCtx.getImageData(0, 0, texSize, texSize);
  const md = mapImg.data;
  const heightImg = heightCtx.getImageData(0, 0, texSize, texSize);
  const hd = heightImg.data;

  const roughCanvas = makeCanvas(texSize, texSize, true);
  const roughCtx = getCtx(roughCanvas, true);
  const roughImg = roughCtx.createImageData(texSize, texSize);
  const rd = roughImg.data;

  const heightField = new Float32Array(texSize * texSize);

  for (let y = 0; y < texSize; y++) {
    // Subtle seamless warm edge patina wave (keeps tileable continuity without seams)
    const py = Math.abs(y / texSize - 0.5) * 2;
    const yPatina = Math.pow(py, 2.4) * 0.032;
    for (let x = 0; x < texSize; x++) {
      const i = y * texSize + x;
      const p = i * 4;
      const px = Math.abs(x / texSize - 0.5) * 2;
      const edgePatina = 1 - (yPatina + Math.pow(px, 2.4) * 0.028) * (0.65 + mottleCoarse[i] * 0.7);

      const ochreVar = 0.94 + mottleCoarse[i] * 0.095 + (mottleMed[i] - 0.5) * 0.055;
      const crevice = fineNoise[i] < 0.20 ? smoothstep(0.20, 0.03, fineNoise[i]) : 0;
      const microCrevice = microNoise[i] < 0.14 ? smoothstep(0.14, 0.02, microNoise[i]) : 0;
      const fiberGrit = (grainMid[i] - 0.5) * 0.065 + (microNoise[i] - 0.5) * 0.075 + (r() - 0.5) * 0.024;
      const shadeMul = ochreVar * edgePatina * (1 - crevice * 0.19 - microCrevice * 0.13) * (1 + fiberGrit);

      // Subtle warm ochre hue shift across mottle patches
      const warmShift = (mottleCoarse[i] - 0.5) * 0.035;
      md[p] = clamp255(md[p] * shadeMul * (1 + warmShift));
      md[p + 1] = clamp255(md[p + 1] * shadeMul);
      md[p + 2] = clamp255(md[p + 2] * shadeMul * (0.985 - warmShift * 0.6));
      md[p + 3] = 255;

      const granH = hd[p] / 255;
      heightField[i] =
        0.48 * granH +
        0.22 * fineNoise[i] +
        0.20 * microNoise[i] +
        0.10 * grainMid[i] -
        crevice * 0.18 -
        microCrevice * 0.12;

      // Dead-matte pressed cork roughness: 0.92 - 0.97
      const roughNorm = 0.92 + (1 - granH) * 0.022 + (1 - microNoise[i]) * 0.018 + crevice * 0.015;
      const roughVal = clamp255(clamp(roughNorm, 0.92, 0.972) * 255);
      rd[p] = roughVal;
      rd[p + 1] = roughVal;
      rd[p + 2] = roughVal;
      rd[p + 3] = 255;
    }
  }

  // Stamp realistic tiny historical thumbtack pinhole clusters (wrapped toroidally)
  const clusterCount = Math.max(4, Math.round((texSize / 512) * 7));
  const pinholes = [];
  for (let c = 0; c < clusterCount; c++) {
    const bx = r() * texSize;
    const by = r() * texSize;
    const holesInCluster = 3 + ((r() * 4) | 0);
    for (let k = 0; k < holesInCluster; k++) {
      const ang = r() * Math.PI * 2;
      const spread = (3 + r() * 14) * scale;
      pinholes.push([
        (bx + Math.cos(ang) * spread + texSize) % texSize,
        (by + Math.sin(ang) * spread + texSize) % texSize,
        (0.75 + r() * 0.85) * scale,
        0.46 + r() * 0.40,
      ]);
    }
  }
  for (const [cxF, cyF, rad, depth] of pinholes) {
    const cx = Math.round(cxF);
    const cy = Math.round(cyF);
    const rMax = Math.ceil(rad * 2.4);
    for (let dy = -rMax; dy <= rMax; dy++) {
      const y = (cy + dy + texSize) % texSize;
      for (let dx = -rMax; dx <= rMax; dx++) {
        const x = (cx + dx + texSize) % texSize;
        const dist = Math.hypot(dx, dy);
        if (dist > rMax) continue;
        const idx = y * texSize + x;
        const p = idx * 4;
        const inner = 1 - smoothstep(0, rad, dist);
        const rim = Math.exp(-Math.pow((dist - rad * 1.28) / (rad * 0.42), 2));
        const dark = 1 - inner * 0.66 * depth;
        const rimLight = 1 + rim * 0.07;
        md[p] = clamp255(md[p] * dark * rimLight);
        md[p + 1] = clamp255(md[p + 1] * dark * rimLight);
        md[p + 2] = clamp255(md[p + 2] * dark * rimLight);
        heightField[idx] = heightField[idx] - inner * 0.58 * depth + rim * 0.07;
        const rv = clamp255(rd[p] + inner * 14);
        rd[p] = rv;
        rd[p + 1] = rv;
        rd[p + 2] = rv;
      }
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, texSize, texSize, 1.05);

  _emitPrint(t0, texSize, texSize, 'makeCorkTextures');
  return { mapCanvas, normalCanvas, roughnessCanvas: roughCanvas };
}

function makeDarkFeltTextures(seed = 42, size = 1024) {
  const t0 = _now();
  const texSize = Math.max(128, Math.round(size * Math.min(1.5, _printScale)));
  const r = mulberry32(hashSeed(seed, 0x46454c54));
  const scale = texSize / 1024;

  const mottleCoarse = tileValueNoise(texSize, 8, r);
  const mottleMed = tileValueNoise(texSize, 28, r);
  const woolFine = tileValueNoise(texSize, Math.min(220, Math.round(texSize * 0.34)), r);
  const woolMicro = tileValueNoise(texSize, Math.min(380, Math.round(texSize * 0.54)), r);

  const mapCanvas = makeCanvas(texSize, texSize, true);
  const mapCtx = getCtx(mapCanvas, true);
  const mapImg = mapCtx.createImageData(texSize, texSize);
  const md = mapImg.data;

  const roughCanvas = makeCanvas(texSize, texSize, true);
  const roughCtx = getCtx(roughCanvas, true);
  const roughImg = roughCtx.createImageData(texSize, texSize);
  const rd = roughImg.data;

  const heightField = new Float32Array(texSize * texSize);
  const [br, bg, bb] = hexToRgb('#1d2825');

  for (let i = 0; i < texSize * texSize; i++) {
    const p = i * 4;
    const nap = 0.88 + mottleCoarse[i] * 0.16 + (mottleMed[i] - 0.5) * 0.08;
    const fuzz = (woolFine[i] - 0.5) * 0.11 + (woolMicro[i] - 0.5) * 0.14 + (r() - 0.5) * 0.04;
    const mul = nap * (1 + fuzz);

    md[p] = clamp255(br * mul);
    md[p + 1] = clamp255(bg * mul);
    md[p + 2] = clamp255(bb * mul);
    md[p + 3] = 255;

    heightField[i] = 0.45 * woolFine[i] + 0.40 * woolMicro[i] + 0.15 * mottleMed[i];

    // Dead-matte felt roughness: 0.95 - 0.99
    const rVal = clamp255((0.95 + (1 - woolMicro[i]) * 0.04) * 255);
    rd[p] = rVal; rd[p + 1] = rVal; rd[p + 2] = rVal; rd[p + 3] = 255;
  }
  mapCtx.putImageData(mapImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  // Fine brushed wool micro-fibers (wrapped seamlessly)
  mapCtx.save();
  mapCtx.lineCap = 'round';
  const fiberCount = Math.round(5200 * scale * scale + 900);
  const woolColors = [
    'rgba(52, 70, 64, 0.24)',
    'rgba(40, 56, 51, 0.22)',
    'rgba(18, 25, 23, 0.26)',
    'rgba(74, 92, 86, 0.14)',
  ];
  for (let i = 0; i < fiberCount; i++) {
    const x = r() * texSize;
    const y = r() * texSize;
    const ang = r() * Math.PI * 2;
    const len = (2.8 + r() * 7.5) * scale;
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;
    const bend = (r() - 0.5) * len * 0.55;
    mapCtx.strokeStyle = woolColors[(r() * woolColors.length) | 0];
    mapCtx.lineWidth = (0.45 + r() * 0.7) * scale;

    for (const ox of x < len ? [0, texSize] : x > texSize - len ? [0, -texSize] : [0]) {
      for (const oy of y < len ? [0, texSize] : y > texSize - len ? [0, -texSize] : [0]) {
        mapCtx.beginPath();
        mapCtx.moveTo(x + ox, y + oy);
        mapCtx.quadraticCurveTo(x + ox + dx * 0.5 - dy * 0.25, y + oy + dy * 0.5 + bend * 0.35, x + ox + dx, y + oy + dy);
        mapCtx.stroke();
      }
    }
  }

  // Subtle chalk smudge streaks & dusty handling haze
  const smudgeCount = Math.max(6, Math.round(12 * scale));
  for (let i = 0; i < smudgeCount; i++) {
    const sx = r() * texSize;
    const sy = r() * texSize;
    const ang = -0.35 + (r() - 0.5) * 0.9;
    const rx = (55 + r() * 140) * scale;
    const ry = (12 + r() * 34) * scale;
    for (const ox of sx < rx ? [0, texSize] : sx > texSize - rx ? [0, -texSize] : [0]) {
      for (const oy of sy < rx ? [0, texSize] : sy > texSize - rx ? [0, -texSize] : [0]) {
        mapCtx.save();
        mapCtx.translate(sx + ox, sy + oy);
        mapCtx.rotate(ang);
        const g = mapCtx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
        g.addColorStop(0, `rgba(206, 216, 210, ${(0.032 + r() * 0.035).toFixed(3)})`);
        g.addColorStop(0.65, 'rgba(186, 198, 192, 0.015)');
        g.addColorStop(1, 'rgba(186, 198, 192, 0)');
        mapCtx.fillStyle = g;
        mapCtx.scale(1, ry / rx);
        mapCtx.beginPath();
        mapCtx.arc(0, 0, rx, 0, Math.PI * 2);
        mapCtx.fill();
        mapCtx.restore();
      }
    }
  }
  mapCtx.restore();

  const normalCanvas = heightToNormalCanvas(heightField, texSize, texSize, 0.78);
  _emitPrint(t0, texSize, texSize, 'makeBoardSurfaceTextures:dark-felt');
  return { mapCanvas, normalCanvas, roughnessCanvas: roughCanvas, surface: 'dark-felt' };
}

function makeSlateBoardTextures(seed = 42, size = 1024) {
  const t0 = _now();
  const texSize = Math.max(128, Math.round(size * Math.min(1.5, _printScale)));
  const r = mulberry32(hashSeed(seed, 0x534c4154));
  const scale = texSize / 1024;

  const cloudCoarse = tileValueNoise(texSize, 6, r);
  const cloudMed = tileValueNoise(texSize, 20, r);
  const grainFine = tileValueNoise(texSize, Math.min(180, Math.round(texSize * 0.28)), r);

  const mapCanvas = makeCanvas(texSize, texSize, true);
  const mapCtx = getCtx(mapCanvas, true);
  const mapImg = mapCtx.createImageData(texSize, texSize);
  const md = mapImg.data;

  const roughCanvas = makeCanvas(texSize, texSize, true);
  const roughCtx = getCtx(roughCanvas, true);
  const roughImg = roughCtx.createImageData(texSize, texSize);
  const rd = roughImg.data;

  const heightField = new Float32Array(texSize * texSize);
  const [br, bg, bb] = hexToRgb('#1e242b');

  // Horizontal brushed slate/steel grain LUT per row
  const rowBrush = new Float32Array(texSize);
  for (let y = 0; y < texSize; y++) {
    rowBrush[y] = (r() - 0.5) * 0.055;
  }

  for (let y = 0; y < texSize; y++) {
    const brush = rowBrush[y];
    for (let x = 0; x < texSize; x++) {
      const i = y * texSize + x;
      const p = i * 4;
      const slateCloud = 0.90 + cloudCoarse[i] * 0.16 + (cloudMed[i] - 0.5) * 0.07;
      const chalkHaze = Math.max(0, cloudCoarse[i] - 0.54) * 14;
      const micro = (grainFine[i] - 0.5) * 0.05 + brush + (r() - 0.5) * 0.018;
      const mul = slateCloud * (1 + micro);

      md[p] = clamp255(br * mul + chalkHaze * 0.92);
      md[p + 1] = clamp255(bg * mul + chalkHaze * 0.96);
      md[p + 2] = clamp255(bb * mul + chalkHaze);
      md[p + 3] = 255;

      heightField[i] = 0.45 * grainFine[i] + 0.35 * cloudMed[i] + 0.20 * (0.5 + brush * 4);

      // Matte architectural slate/magnetic steel: 0.58 - 0.78 (chalkier areas slightly rougher)
      const roughNorm = clamp(0.60 + (1 - grainFine[i]) * 0.08 + (chalkHaze / 14) * 0.14, 0.56, 0.84);
      const rVal = clamp255(roughNorm * 255);
      rd[p] = rVal; rd[p + 1] = rVal; rd[p + 2] = rVal; rd[p + 3] = 255;
    }
  }
  mapCtx.putImageData(mapImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  // Subtle horizontal brushed-steel micro-streaks
  mapCtx.save();
  const streakCount = Math.round(420 * scale);
  for (let i = 0; i < streakCount; i++) {
    const sy = r() * texSize;
    const sx = r() * texSize;
    const len = (40 + r() * 180) * scale;
    mapCtx.strokeStyle = r() < 0.55 ? 'rgba(195, 210, 224, 0.028)' : 'rgba(8, 11, 14, 0.055)';
    mapCtx.lineWidth = (0.6 + r() * 0.9) * scale;
    mapCtx.beginPath();
    mapCtx.moveTo(sx, sy);
    mapCtx.lineTo(sx + len, sy + (r() - 0.5) * 1.5 * scale);
    mapCtx.stroke();
  }

  // Faint architectural technical grid etch (seamless divisor of texSize)
  const majorDivs = 4;
  const minorDivs = 16;
  const minorStep = texSize / minorDivs;
  mapCtx.strokeStyle = 'rgba(156, 178, 198, 0.048)';
  mapCtx.lineWidth = Math.max(0.7, 0.9 * scale);
  for (let k = 0; k < minorDivs; k++) {
    const pos = Math.round(k * minorStep) + 0.5;
    mapCtx.beginPath();
    mapCtx.moveTo(pos, 0); mapCtx.lineTo(pos, texSize);
    mapCtx.moveTo(0, pos); mapCtx.lineTo(texSize, pos);
    mapCtx.stroke();
  }
  const majorStep = texSize / majorDivs;
  mapCtx.strokeStyle = 'rgba(176, 198, 218, 0.088)';
  mapCtx.lineWidth = Math.max(1.0, 1.2 * scale);
  for (let k = 0; k < majorDivs; k++) {
    const pos = Math.round(k * majorStep) + 0.5;
    mapCtx.beginPath();
    mapCtx.moveTo(pos, 0); mapCtx.lineTo(pos, texSize);
    mapCtx.moveTo(0, pos); mapCtx.lineTo(texSize, pos);
    mapCtx.stroke();
  }
  // Technical crosshair ticks at major grid intersections
  const tick = 6 * scale;
  mapCtx.strokeStyle = 'rgba(202, 218, 232, 0.14)';
  for (let gx = 0; gx < majorDivs; gx++) {
    for (let gy = 0; gy < majorDivs; gy++) {
      const cx = gx * majorStep;
      const cy = gy * majorStep;
      mapCtx.beginPath();
      mapCtx.moveTo(cx - tick, cy); mapCtx.lineTo(cx + tick, cy);
      mapCtx.moveTo(cx, cy - tick); mapCtx.lineTo(cx, cy + tick);
      mapCtx.stroke();
    }
  }

  // Subtle dusty chalk wipe marks & ghost eraser drag arcs
  const wipeCount = Math.max(8, Math.round(14 * scale));
  for (let i = 0; i < wipeCount; i++) {
    const wx = r() * texSize;
    const wy = r() * texSize;
    const rad = (50 + r() * 145) * scale;
    const ang = (r() - 0.5) * 0.7;
    for (const ox of wx < rad ? [0, texSize] : wx > texSize - rad ? [0, -texSize] : [0]) {
      for (const oy of wy < rad ? [0, texSize] : wy > texSize - rad ? [0, -texSize] : [0]) {
        mapCtx.save();
        mapCtx.translate(wx + ox, wy + oy);
        mapCtx.rotate(ang);
        const g = mapCtx.createRadialGradient(0, 0, rad * 0.05, 0, 0, rad);
        g.addColorStop(0, `rgba(218, 226, 234, ${(0.036 + r() * 0.036).toFixed(3)})`);
        g.addColorStop(0.6, 'rgba(205, 215, 225, 0.014)');
        g.addColorStop(1, 'rgba(205, 215, 225, 0)');
        mapCtx.fillStyle = g;
        mapCtx.scale(1.35, 0.42);
        mapCtx.beginPath();
        mapCtx.arc(0, 0, rad, 0, Math.PI * 2);
        mapCtx.fill();
        mapCtx.restore();
      }
    }
  }
  mapCtx.restore();

  const normalCanvas = heightToNormalCanvas(heightField, texSize, texSize, 0.56);
  _emitPrint(t0, texSize, texSize, 'makeBoardSurfaceTextures:slate-board');
  return { mapCanvas, normalCanvas, roughnessCanvas: roughCanvas, surface: 'slate-board' };
}

/**
 * Generates multi-surface board PBR textures for CaseFile v3.0 `BOARD_SURFACES`:
 * - `'fine-cork'`: ultra-fine pressed natural cork (delegates to upgraded `makeCorkTextures`)
 * - `'dark-felt'`: deep charcoal/forest detective felt with fine wool micro-fibers & chalk smudges
 * - `'slate-board'`: matte dark architectural slate/magnetic steel with brushed grain, grid etch & chalk wipes
 * @param {'fine-cork'|'dark-felt'|'slate-board'} [surface='fine-cork']
 * @param {{ seed?: number, size?: number } | number} [opts]
 * @returns {{ mapCanvas: HTMLCanvasElement, normalCanvas: HTMLCanvasElement, roughnessCanvas: HTMLCanvasElement, surface: string }}
 */
export function makeBoardSurfaceTextures(surface = 'fine-cork', opts = {}) {
  const o = typeof opts === 'number' ? { seed: opts } : (opts && typeof opts === 'object' ? opts : {});
  const seed = o.seed ?? 42;
  const size = o.size ?? 1024;
  if (surface === 'dark-felt') {
    return makeDarkFeltTextures(seed, size);
  }
  if (surface === 'slate-board') {
    return makeSlateBoardTextures(seed, size);
  }
  const cork = makeCorkTextures(seed, size);
  return { ...cork, surface: 'fine-cork' };
}

/**
 * Generates subtle painted-plaster detective room wall albedo, bump, normal & roughness maps
 * so the background wall behind the board has real architectural depth and bounce-light texture.
 * @param {string} [wallColorHex='#152229']
 * @param {number | { seed?: number, size?: number }} [seed=42]
 * @param {number} [size=512]
 * @returns {{ mapCanvas: HTMLCanvasElement, bumpCanvas: HTMLCanvasElement, normalCanvas: HTMLCanvasElement, roughnessCanvas: HTMLCanvasElement }}
 */
export function makePlasterWallTextures(wallColorHex = '#152229', seed = 42, size = 512) {
  const t0 = _now();
  const isObj = seed && typeof seed === 'object';
  const resolvedSeed = isObj ? (seed.seed ?? 42) : (seed ?? 42);
  const resolvedSize = isObj ? (seed.size ?? size) : size;
  const texSize = Math.max(128, Math.round(resolvedSize * Math.min(1.5, _printScale)));
  const r = mulberry32(hashSeed(String(wallColorHex), resolvedSeed + 0x504c5354));
  const [br, bg, bb] = hexToRgb(wallColorHex || '#152229');

  const trowelBroad = tileValueNoise(texSize, 6, r);
  const plasterMed = tileValueNoise(texSize, 18, r);
  const stippleFine = tileValueNoise(texSize, Math.min(128, Math.round(texSize * 0.30)), r);
  const gritMicro = tileValueNoise(texSize, Math.min(220, Math.round(texSize * 0.48)), r);

  const mapCanvas = makeCanvas(texSize, texSize, true);
  const mapCtx = getCtx(mapCanvas, true);
  const mapImg = mapCtx.createImageData(texSize, texSize);
  const md = mapImg.data;

  const bumpCanvas = makeCanvas(texSize, texSize, true);
  const bumpCtx = getCtx(bumpCanvas, true);
  const bumpImg = bumpCtx.createImageData(texSize, texSize);
  const bd = bumpImg.data;

  const roughCanvas = makeCanvas(texSize, texSize, true);
  const roughCtx = getCtx(roughCanvas, true);
  const roughImg = roughCtx.createImageData(texSize, texSize);
  const rd = roughImg.data;

  const heightField = new Float32Array(texSize * texSize);

  for (let i = 0; i < texSize * texSize; i++) {
    const p = i * 4;
    // Gentle hand-troweled limewash / matte painted plaster undulation
    const hVal = clamp(
      0.42 * trowelBroad[i] +
      0.26 * plasterMed[i] +
      0.20 * stippleFine[i] +
      0.12 * gritMicro[i],
      0,
      1
    );
    heightField[i] = hVal;

    const shade = 0.86 + trowelBroad[i] * 0.20 + (plasterMed[i] - 0.5) * 0.08 + (stippleFine[i] - 0.5) * 0.05 + (r() - 0.5) * 0.02;
    const lift = Math.max(0, trowelBroad[i] - 0.62) * 8;
    md[p] = clamp255(br * shade + lift * 0.7);
    md[p + 1] = clamp255(bg * shade + lift * 0.85);
    md[p + 2] = clamp255(bb * shade + lift);
    md[p + 3] = 255;

    const bVal = clamp255(hVal * 255);
    bd[p] = bVal; bd[p + 1] = bVal; bd[p + 2] = bVal; bd[p + 3] = 255;

    // Flat/eggshell matte painted plaster roughness: 0.84 - 0.94
    const rVal = clamp255(clamp(0.84 + (1 - hVal) * 0.08 + (1 - gritMicro[i]) * 0.02, 0.83, 0.95) * 255);
    rd[p] = rVal; rd[p + 1] = rVal; rd[p + 2] = rVal; rd[p + 3] = 255;
  }

  mapCtx.putImageData(mapImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  // Subtle plaster trowel sweep arcs in albedo for atmospheric depth
  mapCtx.save();
  const sweepCount = Math.round(18 * (texSize / 512));
  for (let i = 0; i < sweepCount; i++) {
    const cx = r() * texSize;
    const cy = r() * texSize;
    const rad = (50 + r() * 110) * (texSize / 512);
    const startA = r() * Math.PI * 2;
    mapCtx.strokeStyle = r() < 0.5 ? 'rgba(255, 252, 245, 0.024)' : 'rgba(0, 0, 0, 0.045)';
    mapCtx.lineWidth = (6 + r() * 14) * (texSize / 512);
    mapCtx.lineCap = 'round';
    mapCtx.beginPath();
    mapCtx.arc(cx, cy, rad, startA, startA + 0.6 + r() * 0.9);
    mapCtx.stroke();
  }
  mapCtx.restore();

  const normalCanvas = heightToNormalCanvas(heightField, texSize, texSize, 0.95);
  _emitPrint(t0, texSize, texSize, 'makePlasterWallTextures');
  return { mapCanvas, bumpCanvas, normalCanvas, roughnessCanvas: roughCanvas };
}

/**
 * Generates realistic crinkled polyethylene bag normal, roughness, bump & sheen maps
 * (diagonal tension creases + soft fold ridges) for `evidence_bag`.
 * @param {number | { seed?: number, size?: number }} [seed=42]
 * @param {number} [size=512]
 * @returns {{ mapCanvas: HTMLCanvasElement, bumpCanvas: HTMLCanvasElement, normalCanvas: HTMLCanvasElement, roughnessCanvas: HTMLCanvasElement }}
 */
export function makePlasticCrinkleTexture(seed = 42, size = 512) {
  const t0 = _now();
  const isObj = seed && typeof seed === 'object';
  const resolvedSeed = isObj ? (seed.seed ?? 42) : (seed ?? 42);
  const resolvedSize = isObj ? (seed.size ?? size) : size;
  const texSize = Math.max(128, Math.round(resolvedSize * Math.min(1.5, _printScale)));
  const r = mulberry32(hashSeed('plastic-crinkle', resolvedSeed));

  const pillowNoise = tileValueNoise(texSize, 5, r);
  const foldNoise = tileValueNoise(texSize, 14, r);
  const microRipple = tileValueNoise(texSize, Math.min(64, Math.round(texSize * 0.16)), r);

  // Pre-generate deterministic diagonal tension crease lines (soft V-ridges + specular folds)
  const creaseCount = 18;
  const creases = [];
  for (let i = 0; i < creaseCount; i++) {
    const cx = r();
    const cy = r();
    const baseAng = (i % 2 === 0 ? -0.68 : 0.58) + (r() - 0.5) * 0.52;
    const len = 0.28 + r() * 0.58;
    const width = 0.012 + r() * 0.028;
    const amp = (0.14 + r() * 0.24) * (r() < 0.5 ? 1 : -1);
    creases.push({
      cx,
      cy,
      dx: Math.cos(baseAng),
      dy: Math.sin(baseAng),
      nx: -Math.sin(baseAng),
      ny: Math.cos(baseAng),
      halfLen: len * 0.5,
      width,
      amp,
    });
  }

  const mapCanvas = makeCanvas(texSize, texSize, true);
  const mapCtx = getCtx(mapCanvas, true);
  const mapImg = mapCtx.createImageData(texSize, texSize);
  const md = mapImg.data;

  const bumpCanvas = makeCanvas(texSize, texSize, true);
  const bumpCtx = getCtx(bumpCanvas, true);
  const bumpImg = bumpCtx.createImageData(texSize, texSize);
  const bd = bumpImg.data;

  const roughCanvas = makeCanvas(texSize, texSize, true);
  const roughCtx = getCtx(roughCanvas, true);
  const roughImg = roughCtx.createImageData(texSize, texSize);
  const rd = roughImg.data;

  const heightField = new Float32Array(texSize * texSize);

  for (let y = 0; y < texSize; y++) {
    const v = y / texSize;
    for (let x = 0; x < texSize; x++) {
      const u = x / texSize;
      const i = y * texSize + x;

      // Soft pillowy bag swell + gentle ridge folding
      const ridge = 1 - Math.abs(foldNoise[i] * 2 - 1);
      let hVal = 0.42 + (pillowNoise[i] - 0.5) * 0.24 + (ridge - 0.5) * 0.20 + (microRipple[i] - 0.5) * 0.06;
      let stress = 0;

      // Accumulate diagonal tension crease ridges & valleys
      for (let c = 0; c < creaseCount; c++) {
        const cr = creases[c];
        const rx = u - cr.cx;
        const ry = v - cr.cy;
        const along = rx * cr.dx + ry * cr.dy;
        if (Math.abs(along) > cr.halfLen) continue;
        const perp = rx * cr.nx + ry * cr.ny;
        const absP = Math.abs(perp);
        if (absP > cr.width * 2.6) continue;
        const endFade = smoothstep(cr.halfLen, cr.halfLen * 0.25, Math.abs(along));
        const profile = Math.exp(-Math.pow(absP / cr.width, 1.55)) * endFade;
        // Sharp pinched crease ridge with adjacent subtle trough
        const signedWave = (1 - Math.min(1, absP / (cr.width * 1.4))) * Math.cos((perp / cr.width) * 1.35);
        hVal += cr.amp * profile * (0.65 + 0.35 * signedWave);
        stress += profile * Math.abs(cr.amp);
      }

      hVal = clamp(hVal, 0, 1);
      heightField[i] = hVal;

      const p = i * 4;
      const sheen = clamp(216 + hVal * 32 + stress * 38, 190, 255);
      md[p] = clamp255(sheen * 0.96);
      md[p + 1] = clamp255(sheen * 0.985);
      md[p + 2] = clamp255(sheen);
      md[p + 3] = 255;

      const bVal = clamp255(hVal * 255);
      bd[p] = bVal; bd[p + 1] = bVal; bd[p + 2] = bVal; bd[p + 3] = 255;

      // Clear glossy polyethylene (0.14-0.24) with slightly frosted micro-stretched creases (up to 0.42)
      const roughNorm = clamp(0.15 + (1 - ridge) * 0.06 + Math.min(0.22, stress * 0.55) + microRipple[i] * 0.03, 0.12, 0.44);
      const rVal = clamp255(roughNorm * 255);
      rd[p] = rVal; rd[p + 1] = rVal; rd[p + 2] = rVal; rd[p + 3] = 255;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, texSize, texSize, 2.25);

  _emitPrint(t0, texSize, texSize, 'makePlasticCrinkleTexture');
  return { mapCanvas, bumpCanvas, normalCanvas, roughnessCanvas: roughCanvas };
}

/**
 * Generates dark walnut frame grain textures (albedo, tangent-space normal, roughness).
 * @param {number} [seed=7]
 * @param {number} [size=512]
 * @returns {{ mapCanvas: HTMLCanvasElement, normalCanvas: HTMLCanvasElement, roughnessCanvas: HTMLCanvasElement, canvas: HTMLCanvasElement }}
 */
export function makeWoodTexture(seed = 7, size = 512) {
  const t0 = _now();
  const texSize = Math.max(128, Math.round(size * Math.min(1.5, _printScale)));
  const r = mulberry32(hashSeed(seed, 0x574f4f44));

  const warp = tileValueNoise(texSize, 8, r);
  const fine = tileValueNoise(texSize, 48, r);
  const streak = tileValueNoise(texSize, Math.min(128, texSize >> 2), r);

  const mapCanvas = makeCanvas(texSize, texSize, true);
  const mapCtx = getCtx(mapCanvas, true);
  const mapImg = mapCtx.createImageData(texSize, texSize);
  const md = mapImg.data;

  const roughCanvas = makeCanvas(texSize, texSize, true);
  const roughCtx = getCtx(roughCanvas, true);
  const roughImg = roughCtx.createImageData(texSize, texSize);
  const rd = roughImg.data;

  const heightField = new Float32Array(texSize * texSize);
  const darkWalnut = hexToRgb('#1a0f09');
  const midWalnut = hexToRgb('#2d1b11');
  const warmWalnut = hexToRgb('#432818');

  for (let y = 0; y < texSize; y++) {
    const ny = y / texSize;
    for (let x = 0; x < texSize; x++) {
      const nx = x / texSize;
      const i = y * texSize + x;
      // Elongated wood rings along Y with gentle organic cathedral warp
      const ringCoord =
        nx * 16.0 +
        Math.sin(ny * Math.PI * 2) * 1.4 +
        (warp[i] - 0.5) * 3.8 +
        (fine[i] - 0.5) * 0.6;
      const ring = 0.5 + 0.5 * Math.sin(ringCoord * Math.PI);
      const crispRing = Math.pow(ring, 1.5);

      // Fine vertical open wood pores
      const pore = streak[i] < 0.16 && fine[i] < 0.42 ? 1 : 0;
      const tone = crispRing * 0.72 + fine[i] * 0.28;

      let cr, cg, cb;
      if (tone < 0.5) {
        const k = tone * 2;
        cr = darkWalnut[0] + (midWalnut[0] - darkWalnut[0]) * k;
        cg = darkWalnut[1] + (midWalnut[1] - darkWalnut[1]) * k;
        cb = darkWalnut[2] + (midWalnut[2] - darkWalnut[2]) * k;
      } else {
        const k = (tone - 0.5) * 2;
        cr = midWalnut[0] + (warmWalnut[0] - midWalnut[0]) * k;
        cg = midWalnut[1] + (warmWalnut[1] - midWalnut[1]) * k;
        cb = midWalnut[2] + (warmWalnut[2] - midWalnut[2]) * k;
      }

      const poreShade = pore ? 0.68 : 1.0;
      const p = i * 4;
      md[p] = clamp255(cr * poreShade);
      md[p + 1] = clamp255(cg * poreShade);
      md[p + 2] = clamp255(cb * poreShade);
      md[p + 3] = 255;

      heightField[i] = crispRing * 0.45 + fine[i] * 0.3 - pore * 0.45;
      const roughVal = clamp255(118 + (1 - crispRing) * 38 + pore * 65);
      rd[p] = roughVal;
      rd[p + 1] = roughVal;
      rd[p + 2] = roughVal;
      rd[p + 3] = 255;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  const normalCanvas = heightToNormalCanvas(heightField, texSize, texSize, 2.0);

  _emitPrint(t0, texSize, texSize, 'makeWoodTexture');
  return { mapCanvas, normalCanvas, roughnessCanvas: roughCanvas, canvas: mapCanvas };
}

const CONNECTION_NAMED_HEX = Object.freeze({
  red: '#a8161a',
  white: '#d8d4c8',
  yellow: '#c9a227',
  blue: '#274c77',
  black: '#1f1d1b',
  tan: '#b69770',
  silver: '#9ea4aa',
});

function resolveConnHex(color, fallback = '#a8161a') {
  if (typeof color !== 'string' || !color.trim()) return fallback;
  const trimmed = color.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) return trimmed;
  const key = trimmed.toLowerCase();
  return CONNECTION_NAMED_HEX[key] || fallback;
}

/**
 * Generates tileable PBR textures for all 4 CaseFile connection materials
 * (`yarn`, `rubber_band`, `twine`, `chain`) and all 3 v3.0 styles
 * (`solid`, `conflict`, `dashed`):
 * - `'conflict'`: high-contrast braided crimson/amber warning weave
 * - `'dashed'`: segmented dashed cord pattern with crisp dark intervals
 * @param {'yarn'|'rubber_band'|'twine'|'chain'} [material='yarn']
 * @param {string} [color='#a8161a']
 * @param {{ seed?: number, width?: number, height?: number, style?: 'solid'|'conflict'|'dashed' }} [opts]
 * @returns {{ mapCanvas: HTMLCanvasElement, bumpCanvas: HTMLCanvasElement, normalCanvas: HTMLCanvasElement, roughnessCanvas: HTMLCanvasElement, canvas: HTMLCanvasElement, material: string, color: string, style: string }}
 */
export function makeConnectionTexture(material = 'yarn', color = null, opts = {}) {
  const t0 = _now();
  const mat = ['yarn', 'rubber_band', 'twine', 'chain'].includes(material) ? material : 'yarn';
  const style = ['solid', 'conflict', 'dashed'].includes(opts.style) ? opts.style : 'solid';
  const defaultByMat = {
    yarn: '#a8161a',
    rubber_band: '#c49a6c',
    twine: '#b69770',
    chain: '#9ea4aa',
  };
  const resolvedHex = resolveConnHex(color, style === 'conflict' ? '#b01419' : defaultByMat[mat]);
  const seed = opts.seed ?? 19;
  const w = Math.max(64, Math.round((opts.width ?? 256) * Math.min(1.5, _printScale)));
  const h = Math.max(64, Math.round((opts.height ?? 128) * Math.min(1.5, _printScale)));
  const r = mulberry32(hashSeed(`${mat}:${style}:${resolvedHex}`, seed));

  const [br, bg, bb] = hexToRgb(resolvedHex);
  const conflictRed = hexToRgb('#b6141a');
  const conflictAmber = hexToRgb('#eda726');
  const mapCanvas = makeCanvas(w, h, true);
  const mapCtx = getCtx(mapCanvas, true);
  const mapImg = mapCtx.createImageData(w, h);
  const md = mapImg.data;

  const bumpCanvas = makeCanvas(w, h, true);
  const bumpCtx = getCtx(bumpCanvas, true);
  const bumpImg = bumpCtx.createImageData(w, h);
  const bd = bumpImg.data;

  const roughCanvas = makeCanvas(w, h, true);
  const roughCtx = getCtx(roughCanvas, true);
  const roughImg = roughCtx.createImageData(w, h);
  const rd = roughImg.data;

  const heightField = new Float32Array(w * h);

  // Helper that applies conflict crimson/amber braided warning weave or dashed modulation
  const applyStyleColor = (u, v, baseR, baseG, baseB, lum, specAdd, hVal) => {
    let cr = baseR * lum + specAdd;
    let cg = baseG * lum + specAdd * 0.85;
    let cb = baseB * lum + specAdd * 0.78;
    if (style === 'conflict') {
      // Interlocking high-contrast diagonal crimson + amber warning braid
      const braidPhase = Math.sin((u * 6 + v * 1.5) * Math.PI * 2);
      const amberMix = smoothstep(-0.18, 0.22, braidPhase);
      const seamDark = 1 - Math.exp(-Math.pow(braidPhase / 0.18, 2)) * 0.34;
      const mixR = conflictRed[0] + (conflictAmber[0] - conflictRed[0]) * amberMix;
      const mixG = conflictRed[1] + (conflictAmber[1] - conflictRed[1]) * amberMix;
      const mixB = conflictRed[2] + (conflictAmber[2] - conflictRed[2]) * amberMix;
      const cLum = (0.48 + hVal * 0.68) * seamDark;
      cr = mixR * cLum + specAdd * 0.8;
      cg = mixG * cLum + specAdd * 0.72;
      cb = mixB * cLum + specAdd * 0.45;
    } else if (style === 'dashed') {
      // Crisp repeating dash / dark-gap pattern along cord length
      const seg = (u * 5) % 1;
      const dashMask = smoothstep(0.04, 0.11, seg) * (1 - smoothstep(0.56, 0.64, seg));
      const gapLum = 0.14;
      const factor = gapLum + dashMask * (1 - gapLum);
      cr *= factor;
      cg *= factor;
      cb *= factor;
    }
    return [clamp255(cr), clamp255(cg), clamp255(cb)];
  };

  if (mat === 'rubber_band') {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      const edgeLip = Math.sin(v * Math.PI);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const extrudeLine = 0.5 + 0.5 * Math.sin(v * Math.PI * 12 + Math.sin(u * Math.PI * 4) * 0.2);
        const micro = (r() - 0.5) * 0.045;
        const hVal = clamp(0.46 + edgeLip * 0.14 + extrudeLine * 0.08 + micro, 0, 1);
        heightField[y * w + x] = hVal;

        const lum = 0.84 + hVal * 0.24;
        const powder = Math.pow(1 - edgeLip, 2) * 14;
        const p = (y * w + x) * 4;
        const [cr, cg, cb] = applyStyleColor(u, v, br, bg, bb, lum, powder, hVal);
        md[p] = cr;
        md[p + 1] = cg;
        md[p + 2] = cb;
        md[p + 3] = 255;

        const bVal = clamp255(hVal * 255);
        bd[p] = bVal; bd[p + 1] = bVal; bd[p + 2] = bVal; bd[p + 3] = 255;

        const rVal = clamp255((0.54 + (1 - hVal) * 0.14) * 255);
        rd[p] = rVal; rd[p + 1] = rVal; rd[p + 2] = rVal; rd[p + 3] = 255;
      }
    }
    mapCtx.putImageData(mapImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const normalCanvas = heightToNormalCanvas(heightField, w, h, 0.85);
    _emitPrint(t0, w, h, `makeConnectionTexture:rubber_band:${style}`);
    return { mapCanvas, bumpCanvas, normalCanvas, roughnessCanvas: roughCanvas, canvas: mapCanvas, material: mat, color: resolvedHex, style };
  }

  if (mat === 'twine') {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const twistA = Math.sin((u * 10 + v * 3) * Math.PI * 2);
        const twistB = Math.sin((u * 10 + v * 3 + 0.33) * Math.PI * 2);
        const strand = Math.max(twistA * 0.5 + 0.5, twistB * 0.5 + 0.5);
        const fiber = 0.5 + 0.5 * Math.sin((u * 38 + v * 11) * Math.PI * 2 + twistA * 1.3);
        const speck = r() < 0.08 ? -0.22 : r() > 0.93 ? 0.14 : (r() - 0.5) * 0.18;

        const hVal = clamp(0.18 + strand * 0.56 + fiber * 0.24 + speck * 0.45, 0, 1);
        heightField[y * w + x] = hVal;

        const lum = 0.44 + hVal * 0.72 + speck * 0.3;
        const p = (y * w + x) * 4;
        const [cr, cg, cb] = applyStyleColor(u, v, br, bg * 0.96, bb * 0.86, lum, 0, hVal);
        md[p] = cr;
        md[p + 1] = cg;
        md[p + 2] = cb;
        md[p + 3] = 255;

        const bVal = clamp255(hVal * 255);
        bd[p] = bVal; bd[p + 1] = bVal; bd[p + 2] = bVal; bd[p + 3] = 255;

        const rVal = clamp255((0.93 + (1 - hVal) * 0.06) * 255);
        rd[p] = rVal; rd[p + 1] = rVal; rd[p + 2] = rVal; rd[p + 3] = 255;
      }
    }
    mapCtx.putImageData(mapImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);

    mapCtx.save();
    mapCtx.lineCap = 'round';
    const strayCount = Math.round((w * h) / 110);
    const strawLight = rgba(style === 'conflict' ? '#f5c768' : mixHex(resolvedHex, '#f2e4c2', 0.45), 0.26);
    const strawDark = rgba(style === 'conflict' ? '#4a0709' : mixHex(resolvedHex, '#3a2410', 0.65), 0.26);
    for (let i = 0; i < strayCount; i++) {
      const x = r() * w;
      const y = r() * h;
      const len = 5 + r() * 14;
      const ang = 0.28 + (r() - 0.5) * 0.55;
      mapCtx.strokeStyle = r() < 0.52 ? strawLight : strawDark;
      mapCtx.lineWidth = 0.65 + r() * 0.85;
      mapCtx.beginPath();
      mapCtx.moveTo(x, y);
      mapCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      mapCtx.stroke();
    }
    mapCtx.restore();

    const normalCanvas = heightToNormalCanvas(heightField, w, h, 2.8);
    _emitPrint(t0, w, h, `makeConnectionTexture:twine:${style}`);
    return { mapCanvas, bumpCanvas, normalCanvas, roughnessCanvas: roughCanvas, canvas: mapCanvas, material: mat, color: resolvedHex, style };
  }

  if (mat === 'chain') {
    const linkPairs = 8;
    for (let y = 0; y < h; y++) {
      const v = y / h;
      const dv = (v - 0.5) * 2;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const cell = u * linkPairs;
        const idx = Math.floor(cell);
        const lu = (cell - idx) - 0.5;
        const isFlat = (idx & 1) === 0;

        let linkH;
        if (isFlat) {
          const ringDist = Math.abs(Math.hypot(lu * 1.9, dv * 1.15) - 0.62);
          linkH = smoothstep(0.32, 0.04, ringDist);
        } else {
          const barDist = Math.abs(dv);
          const cap = smoothstep(0.55, 0.22, Math.abs(lu));
          linkH = smoothstep(0.38, 0.05, barDist) * cap;
        }
        const bevel = Math.pow(clamp(linkH, 0, 1), 0.72);
        const microScratch = (r() - 0.5) * 0.04;
        const hVal = clamp(0.10 + bevel * 0.88 + microScratch, 0, 1);
        heightField[y * w + x] = hVal;

        const spec = Math.pow(bevel, 3.2) * 78;
        const lum = 0.24 + bevel * 0.92;
        const p = (y * w + x) * 4;
        const [cr, cg, cb] = applyStyleColor(u, v, br, bg, bb, lum, spec, hVal);
        md[p] = cr;
        md[p + 1] = cg;
        md[p + 2] = cb;
        md[p + 3] = 255;

        const bVal = clamp255(hVal * 255);
        bd[p] = bVal; bd[p + 1] = bVal; bd[p + 2] = bVal; bd[p + 3] = 255;

        const rVal = clamp255((0.68 - bevel * 0.44) * 255);
        rd[p] = rVal; rd[p + 1] = rVal; rd[p + 2] = rVal; rd[p + 3] = 255;
      }
    }
    mapCtx.putImageData(mapImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const normalCanvas = heightToNormalCanvas(heightField, w, h, 3.1);
    _emitPrint(t0, w, h, `makeConnectionTexture:chain:${style}`);
    return { mapCanvas, bumpCanvas, normalCanvas, roughnessCanvas: roughCanvas, canvas: mapCanvas, material: mat, color: resolvedHex, style };
  }

  // Default: 'yarn' (braided wool)
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const diagA = Math.sin((u * 8 + v * 2) * Math.PI * 2);
      const diagB = Math.sin((u * 8 - v * 2 + 0.35) * Math.PI * 2);
      const ply = Math.max(diagA * 0.5 + 0.5, diagB * 0.5 + 0.5);
      const strand = 0.5 + 0.5 * Math.sin((u * 24 + v * 6) * Math.PI * 2 + diagA * 0.9);
      const fuzz = (r() - 0.5) * 0.14;

      const hVal = clamp(0.25 + ply * 0.52 + strand * 0.23 + fuzz, 0, 1);
      heightField[y * w + x] = hVal;

      const lum = 0.42 + hVal * 0.72;
      const highlight = Math.pow(hVal, 3) * 26;
      const p = (y * w + x) * 4;
      const [cr, cg, cb] = applyStyleColor(u, v, br, bg, bb, lum, highlight, hVal);
      md[p] = cr;
      md[p + 1] = cg;
      md[p + 2] = cb;
      md[p + 3] = 255;

      const bVal = clamp255(hVal * 255);
      bd[p] = bVal; bd[p + 1] = bVal; bd[p + 2] = bVal; bd[p + 3] = 255;

      const rVal = clamp255((0.91 + (1 - hVal) * 0.06) * 255);
      rd[p] = rVal; rd[p + 1] = rVal; rd[p + 2] = rVal; rd[p + 3] = 255;
    }
  }

  mapCtx.putImageData(mapImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  mapCtx.save();
  mapCtx.lineCap = 'round';
  const fuzzCount = Math.round((w * h) / 140);
  const lightWool = rgba(style === 'conflict' ? '#ffd36b' : mixHex(resolvedHex, '#ffd8d0', 0.42), 0.18);
  const darkWool = rgba(style === 'conflict' ? '#3a0407' : mixHex(resolvedHex, '#1c0406', 0.65), 0.22);
  for (let i = 0; i < fuzzCount; i++) {
    const x = r() * w;
    const y = r() * h;
    const len = 4 + r() * 10;
    const ang = 0.22 + (r() - 0.5) * 0.42;
    mapCtx.strokeStyle = r() < 0.55 ? lightWool : darkWool;
    mapCtx.lineWidth = 0.7 + r() * 0.8;
    mapCtx.beginPath();
    mapCtx.moveTo(x, y);
    mapCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    mapCtx.stroke();
  }
  mapCtx.restore();

  const normalCanvas = heightToNormalCanvas(heightField, w, h, 2.4);
  _emitPrint(t0, w, h, `makeConnectionTexture:yarn:${style}`);
  return { mapCanvas, bumpCanvas, normalCanvas, roughnessCanvas: roughCanvas, canvas: mapCanvas, material: mat, color: resolvedHex, style };
}

/**
 * Generates tileable braided diagonal wool yarn albedo + bump + normal + roughness textures.
 * Preserved as a backward-compatible alias to `makeConnectionTexture('yarn', color, opts)`.
 * @param {string} [color='#a8161a']
 * @param {{ seed?: number, width?: number, height?: number }} [opts]
 */
export function makeYarnTexture(color = '#a8161a', opts = {}) {
  return makeConnectionTexture('yarn', color, opts);
}

// ---------------------------------------------------------------------------
// Unified Physical Darkroom Pipeline: developPhoto(src, opts)
// ---------------------------------------------------------------------------

function loadImageElement(srcUrl) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image loading from URL requires a browser DOM environment.'));
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(new Error(`Failed to load photo asset: ${srcUrl} (${err?.type || 'error'})`));
    img.src = srcUrl;
  });
}

function drawCoverFit(ctx, src, targetW, targetH) {
  const sw = src.naturalWidth || src.videoWidth || src.width || targetW;
  const sh = src.naturalHeight || src.videoHeight || src.height || targetH;
  const scale = Math.max(targetW / sw, targetH / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = (targetW - dw) * 0.5;
  const dy = (targetH - dh) * 0.5;
  ctx.drawImage(src, dx, dy, dw, dh);
}

function drawCautionTape(ctx, w, h, text = 'CRIME SCENE — DO NOT CROSS', seed = 407) {
  const r = mulberry32(hashSeed(text, seed + 91));
  ctx.save();
  const angle = -0.14 + (r() - 0.5) * 0.1;
  ctx.translate(w * 0.5, h * 0.82);
  ctx.rotate(angle);

  const tapeW = w * 1.45;
  const tapeH = Math.max(22, Math.round(h * 0.105));

  // Drop shadow under physical adhesive tape
  ctx.fillStyle = 'rgba(8, 6, 4, 0.45)';
  ctx.fillRect(-tapeW * 0.5, -tapeH * 0.5 + 3, tapeW, tapeH);

  // Translucent yellow polypropylene tape base
  const grad = ctx.createLinearGradient(-tapeW * 0.5, -tapeH * 0.5, tapeW * 0.5, tapeH * 0.5);
  grad.addColorStop(0, '#d8aa1e');
  grad.addColorStop(0.38, '#ebc22e');
  grad.addColorStop(0.62, '#e2b624');
  grad.addColorStop(1, '#cfa11b');
  ctx.fillStyle = grad;
  ctx.fillRect(-tapeW * 0.5, -tapeH * 0.5, tapeW, tapeH);

  // Subtle crinkle sheen lines
  ctx.strokeStyle = 'rgba(255, 250, 210, 0.25)';
  ctx.lineWidth = 1;
  for (let i = -tapeW * 0.45; i < tapeW * 0.45; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, -tapeH * 0.5);
    ctx.lineTo(i + (r() - 0.5) * 18, tapeH * 0.5);
    ctx.stroke();
  }

  // Top & bottom black warning border rules
  ctx.fillStyle = '#141310';
  ctx.fillRect(-tapeW * 0.5, -tapeH * 0.5, tapeW, Math.max(2, tapeH * 0.11));
  ctx.fillRect(-tapeW * 0.5, tapeH * 0.5 - Math.max(2, tapeH * 0.11), tapeW, Math.max(2, tapeH * 0.11));

  // Repeated bold stencil lettering
  const fontSize = Math.max(10, Math.round(tapeH * 0.54));
  ctx.font = `700 ${fontSize}px "CaseUI", sans-serif`;
  ctx.fillStyle = '#151411';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const phrase = `  ${text.toUpperCase()}   • `;
  const pw = Math.max(40, ctx.measureText(phrase).width);
  for (let x = -tapeW * 0.5; x < tapeW * 0.5; x += pw) {
    ctx.fillText(phrase, x, 1);
  }
  ctx.restore();
}

function developLoadedImage(srcElement, opts = {}) {
  const t0 = _now();
  const style = opts.style ?? 'polaroid';
  const seed = opts.seed ?? 407;
  const r = mulberry32(hashSeed(style, seed));

  const srcW = srcElement.naturalWidth || srcElement.videoWidth || srcElement.width || 512;
  const srcH = srcElement.naturalHeight || srcElement.videoHeight || srcElement.height || 512;
  const w = Math.max(32, Math.round(opts.width ?? srcW));
  const h = Math.max(32, Math.round(opts.height ?? srcH));

  const c = makeCanvas(w, h, true);
  const ctx = getCtx(c, true);
  drawCoverFit(ctx, srcElement, w, h);

  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;

  const isHalftone = style === 'newsprint_halftone';
  const isSurv = style === 'surveillance';
  const isArchival = style === 'archival_gloss';

  const contrast = opts.contrast ?? (isHalftone ? 1.38 : isSurv ? 1.24 : isArchival ? 1.18 : 1.12);
  const sepiaAmt = opts.sepia ?? (isHalftone ? 0.18 : isSurv ? 0.0 : isArchival ? 0.14 : 0.34);
  const grainAmt = opts.grain ?? (isHalftone ? 0.055 : isSurv ? 0.085 : isArchival ? 0.032 : 0.048);

  // Halftone screening setup (45 deg angled dots)
  const dotPitch = Math.max(3.4, 4.4 * (opts.scale ?? _printScale) * (w / 420));
  const cos45 = 0.70710678;
  const sin45 = 0.70710678;

  for (let y = 0; y < h; y++) {
    const ny = (y / h - 0.5) * 2;
    const scanline = isSurv ? ((y & 1) === 0 ? 1.04 : 0.76) : 1.0;

    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      const nx = (x / w - 0.5) * 2;

      let pr = d[p] / 255;
      let pg = d[p + 1] / 255;
      let pb = d[p + 2] / 255;

      // Darkroom monochrome luminance
      let lum = pr * 0.299 + pg * 0.587 + pb * 0.114;

      // Film characteristic S-curve
      lum = clamp((lum - 0.5) * contrast + 0.5, 0, 1);
      lum = lum * lum * (3 - 2 * lum) * 0.35 + lum * 0.65;

      // Natural darkroom vignette
      const rad = Math.hypot(nx * 0.92, ny * 0.92);
      const vigStrength = isSurv ? 0.44 : isHalftone ? 0.16 : 0.34;
      const vig = 1 - vigStrength * Math.pow(clamp(rad * 0.78, 0, 1), 2.1);

      // Film grain
      const grain = (r() - 0.5) * grainAmt * 2;
      lum = clamp(lum * vig + grain, 0, 1);

      if (isHalftone) {
        // Newsprint 45-deg halftone screen with lifted midtone clarity, paper tooth & warm ink bleed
        const pressLum = clamp(Math.pow(clamp(lum, 0, 1), 0.78) * 0.94 + 0.05, 0, 1);
        const rx = (x * cos45 + y * sin45) / dotPitch;
        const ry = (-x * sin45 + y * cos45) / dotPitch;
        const fx = (rx - Math.floor(rx)) - 0.5;
        const fy = (ry - Math.floor(ry)) - 0.5;
        const dist = Math.hypot(fx, fy) * 1.42;
        const inkRadius = Math.sqrt(clamp(1 - pressLum, 0, 1)) * 0.94;
        const dotCov = smoothstep(inkRadius - 0.17, inkRadius + 0.17, dist);
        // Newsprint paper stock #dfd5be to dark press ink #1b1814
        const tooth = (r() - 0.5) * 9;
        const tone = dotCov * 0.84 + pressLum * 0.16;
        d[p] = clamp255(27 + tone * (223 - 27) + tooth);
        d[p + 1] = clamp255(24 + tone * (213 - 24) + tooth);
        d[p + 2] = clamp255(20 + tone * (190 - 20) + tooth);
        d[p + 3] = 255;
        continue;
      }

      if (isSurv) {
        // Cool CCTV monochrome phosphor tint with subtle scanlines
        const sl = lum * scanline;
        d[p] = clamp255((sl * 0.80 + 0.03) * 255);
        d[p + 1] = clamp255((sl * 0.96 + 0.05) * 255);
        d[p + 2] = clamp255((sl * 0.88 + 0.04) * 255);
        d[p + 3] = 255;
        continue;
      }

      if (isArchival) {
        // Crisp silver-gelatin archival print with deep charcoal blacks & subtle selenium warmth
        const lifted = 0.035 + lum * 0.92;
        const blendR = pr * 0.22 + lifted * 0.78;
        const blendG = pg * 0.22 + lifted * 0.78;
        const blendB = pb * 0.22 + lifted * 0.78;
        d[p] = clamp255((blendR * (1 - sepiaAmt) + lifted * 1.03 * sepiaAmt) * 255);
        d[p + 1] = clamp255((blendG * (1 - sepiaAmt) + lifted * 0.98 * sepiaAmt) * 255);
        d[p + 2] = clamp255((blendB * (1 - sepiaAmt) + lifted * 0.91 * sepiaAmt) * 255);
        d[p + 3] = 255;
        continue;
      }

      // Default 'polaroid': lifted warm-olive darks, vintage faded saturation & amber highlights
      const satKeep = 0.36;
      const lifted = 0.055 + lum * 0.88;
      const sr = (pr * satKeep + lifted * (1 - satKeep));
      const sg = (pg * satKeep + lifted * (1 - satKeep));
      const sb = (pb * satKeep + lifted * (1 - satKeep));

      const warmR = lifted * 1.07 + 0.025;
      const warmG = lifted * 0.99 + 0.018;
      const warmB = lifted * 0.83 + 0.008;

      d[p] = clamp255((sr * (1 - sepiaAmt) + warmR * sepiaAmt) * 255);
      d[p + 1] = clamp255((sg * (1 - sepiaAmt) + warmG * sepiaAmt) * 255);
      d[p + 2] = clamp255((sb * (1 - sepiaAmt) + warmB * sepiaAmt) * 255);
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Micro emulsion scratches and chemical dust flecks
  if (opts.scratches !== false && !isHalftone) {
    ctx.save();
    const scratchCount = isSurv ? 4 : isArchival ? 5 : 9;
    for (let i = 0; i < scratchCount; i++) {
      const sx = r() * w;
      const sy = r() * h;
      const len = (10 + r() * 44) * (w / 512);
      const ang = (r() < 0.7 ? Math.PI * 0.5 : 0) + (r() - 0.5) * 0.35;
      ctx.strokeStyle = r() < 0.65 ? 'rgba(245, 236, 215, 0.16)' : 'rgba(20, 16, 12, 0.14)';
      ctx.lineWidth = 0.6 + r() * 0.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Surveillance OSD overlay (REC badge & monospace timecode)
  if (isSurv) {
    ctx.save();
    const fs = Math.max(10, Math.round(h * 0.052));
    ctx.font = `400 ${fs}px "CaseTypewriter", monospace`;
    ctx.fillStyle = 'rgba(218, 246, 232, 0.86)';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(opts.cameraLabel || 'CAM-04  CH-B', Math.round(w * 0.05), Math.round(h * 0.05));

    // Red/bright recording dot
    ctx.fillStyle = 'rgba(235, 78, 68, 0.88)';
    ctx.beginPath();
    ctx.arc(w * 0.86, h * 0.072, fs * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(218, 246, 232, 0.86)';
    ctx.textAlign = 'right';
    ctx.fillText('REC', w * 0.95, Math.round(h * 0.05));

    ctx.textBaseline = 'bottom';
    ctx.fillText(opts.timestamp || '1994-11-14  03:14:22', w * 0.95, h * 0.955);
    ctx.restore();
  }

  // Optional CRIME SCENE caution tape overlay
  if (opts.cautionTape) {
    drawCautionTape(ctx, w, h, opts.cautionText || 'CRIME SCENE — DO NOT CROSS', seed);
  }

  _emitPrint(t0, w, h, `developPhoto:${style}`);
  return c;
}

/**
 * Unified physical darkroom/aging pipeline that every photo (procedural, local, or AI)
 * passes through. Returns a Canvas synchronously for Canvas/ImageBitmap/loaded Image
 * inputs, or a Promise<Canvas> when passed a URL string or unloaded Image.
 * @param {HTMLCanvasElement|OffscreenCanvas|ImageBitmap|HTMLImageElement|string} src
 * @param {object} [opts]
 * @returns {HTMLCanvasElement | Promise<HTMLCanvasElement>}
 */
export function developPhoto(src, opts = {}) {
  if (typeof src === 'string') {
    return loadImageElement(src).then((img) => developLoadedImage(img, opts));
  }
  if (typeof HTMLImageElement !== 'undefined' && src instanceof HTMLImageElement && !src.complete) {
    return new Promise((resolve, reject) => {
      src.addEventListener('load', () => resolve(developLoadedImage(src, opts)), { once: true });
      src.addEventListener('error', () => reject(new Error('Failed to load HTMLImageElement for developPhoto.')), { once: true });
    });
  }
  return developLoadedImage(src, opts);
}

// ---------------------------------------------------------------------------
// High-Craft Procedural Darkroom Chiaroscuro Imagery: generateNoirPhoto
// ---------------------------------------------------------------------------

function paintDarkroomBokehAndGrain(ctx, w, h, r, { bokehCount = 12, tone = '#e8dec6', grainAmp = 14 } = {}) {
  ctx.save();
  // Soft out-of-focus optical bokeh circles
  for (let i = 0; i < bokehCount; i++) {
    const bx = r() * w;
    const by = r() * h * 0.85;
    const br = (0.025 + r() * 0.085) * Math.min(w, h);
    const alpha = 0.03 + r() * 0.075;
    const g = ctx.createRadialGradient(bx, by, br * 0.15, bx, by, br);
    g.addColorStop(0, rgba(tone, alpha * 0.72));
    g.addColorStop(0.76, rgba(tone, alpha));
    g.addColorStop(0.92, rgba(tone, alpha * 1.15));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Authentic 35mm darkroom silver-gelatin grain pass
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() + r() - 1) * grainAmp;
    d[i] = clamp255(d[i] + n);
    d[i + 1] = clamp255(d[i + 1] + n * 0.98);
    d[i + 2] = clamp255(d[i + 2] + n * 0.94);
  }
  ctx.putImageData(img, 0, 0);
}

function paintVenetianBackdrop(ctx, w, h, r, { angle = -0.24, slats = 9, wallTone = '#181e22', beamTone = '#8a806c', frosted = false } = {}) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#090c0f');
  bg.addColorStop(0.48, wallTone);
  bg.addColorStop(1, '#06080a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (frosted) {
    // Ribbed frosted glass architectural window glow
    const glow = ctx.createRadialGradient(w * 0.52, h * 0.40, w * 0.04, w * 0.50, h * 0.44, w * 0.68);
    glow.addColorStop(0, rgba(beamTone, 0.78));
    glow.addColorStop(0.42, rgba(beamTone, 0.36));
    glow.addColorStop(0.82, rgba(wallTone, 0.16));
    glow.addColorStop(1, 'rgba(5, 7, 9, 0.92)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical fluted glass ribs
    const ribs = 26;
    const ribW = w / ribs;
    for (let i = 0; i < ribs; i++) {
      const rx = i * ribW;
      const rg = ctx.createLinearGradient(rx, 0, rx + ribW, 0);
      rg.addColorStop(0, 'rgba(0,0,0,0.16)');
      rg.addColorStop(0.45, 'rgba(255,250,238,0.08)');
      rg.addColorStop(1, 'rgba(0,0,0,0.14)');
      ctx.fillStyle = rg;
      ctx.fillRect(rx, 0, ribW, h);
    }
  } else {
    // Diagonal Venetian-blind light slits
    ctx.save();
    ctx.translate(w * 0.5, h * 0.44);
    ctx.rotate(angle);
    const spanW = w * 1.65;
    const bandH = (h * 1.35) / (slats * 2);
    for (let i = -slats; i <= slats; i++) {
      const y = i * bandH * 2;
      const g = ctx.createLinearGradient(-spanW * 0.42, y, spanW * 0.42, y);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.28, rgba(beamTone, 0.34));
      g.addColorStop(0.52, rgba(beamTone, 0.56));
      g.addColorStop(0.82, rgba(beamTone, 0.14));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-spanW * 0.5, y, spanW, bandH * 0.78);
    }
    ctx.restore();
  }

  // Subtle architectural glass / plaster grain
  ctx.save();
  for (let i = 0; i < 380; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  ctx.restore();
}

function strokePhotographicRim(ctx, drawPathFn, w, rimColor = '#efe5cf') {
  // Soft atmospheric halation aura behind sharp edge
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = rgba(rimColor, 0.18);
  ctx.lineWidth = Math.max(4.5, w * 0.024);
  drawPathFn();
  ctx.stroke();

  // Mid silver-gelatin edge bloom
  ctx.strokeStyle = rgba(rimColor, 0.46);
  ctx.lineWidth = Math.max(2.0, w * 0.010);
  drawPathFn();
  ctx.stroke();

  // Razor-crisp optical rim highlight
  ctx.strokeStyle = rgba('#fffaf0', 0.88);
  ctx.lineWidth = Math.max(1.0, w * 0.0042);
  drawPathFn();
  ctx.stroke();
  ctx.restore();
}

function drawNoirSuspectMale(ctx, w, h, r) {
  // High-contrast backlit trenchcoat & fedora silhouette against Venetian blinds (zero cartoon face)
  paintVenetianBackdrop(ctx, w, h, r, { angle: -0.22, slats: 8, wallTone: '#1b2024', beamTone: '#b6a88c' });

  const halo = ctx.createRadialGradient(w * 0.34, h * 0.30, w * 0.02, w * 0.44, h * 0.42, w * 0.64);
  halo.addColorStop(0, 'rgba(244, 234, 210, 0.52)');
  halo.addColorStop(0.45, 'rgba(150, 140, 122, 0.18)');
  halo.addColorStop(1, 'rgba(6, 7, 9, 0.84)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.52;
  ctx.save();

  // Unified sculpted chiaroscuro silhouette: broad trenchcoat shoulders, upturned collar, 3/4 jawline, angled fedora
  const buildSilhouette = () => {
    ctx.beginPath();
    ctx.moveTo(w * 0.04, h * 1.02);
    ctx.bezierCurveTo(w * 0.08, h * 0.74, w * 0.19, h * 0.64, cx - w * 0.21, h * 0.60);
    // Upturned left trenchcoat collar peak
    ctx.lineTo(cx - w * 0.18, h * 0.49);
    ctx.lineTo(cx - w * 0.11, h * 0.51);
    // Lower jaw & 3/4 cheek profile disappearing under fedora brim
    ctx.quadraticCurveTo(cx - w * 0.125, h * 0.45, cx - w * 0.115, h * 0.39);
    ctx.lineTo(cx - w * 0.125, h * 0.34);
    // Left angled fedora brim tip
    ctx.quadraticCurveTo(cx - w * 0.24, h * 0.33, cx - w * 0.26, h * 0.305);
    ctx.quadraticCurveTo(cx - w * 0.21, h * 0.275, cx - w * 0.125, h * 0.265);
    // Fedora pinched crown
    ctx.bezierCurveTo(cx - w * 0.11, h * 0.16, cx - w * 0.04, h * 0.14, cx + w * 0.02, h * 0.155);
    ctx.bezierCurveTo(cx + w * 0.09, h * 0.145, cx + w * 0.135, h * 0.19, cx + w * 0.145, h * 0.275);
    // Right fedora brim
    ctx.quadraticCurveTo(cx + w * 0.24, h * 0.295, cx + w * 0.255, h * 0.33);
    ctx.quadraticCurveTo(cx + w * 0.20, h * 0.355, cx + w * 0.12, h * 0.36);
    // Back of head / ear / neck into right collar
    ctx.bezierCurveTo(cx + w * 0.13, h * 0.43, cx + w * 0.11, h * 0.49, cx + w * 0.13, h * 0.51);
    ctx.lineTo(cx + w * 0.19, h * 0.50);
    ctx.lineTo(cx + w * 0.22, h * 0.60);
    ctx.bezierCurveTo(w * 0.83, h * 0.65, w * 0.93, h * 0.76, w * 0.97, h * 1.02);
    ctx.closePath();
  };

  buildSilhouette();
  const silGrad = ctx.createLinearGradient(w * 0.15, h * 0.2, w * 0.85, h * 0.95);
  silGrad.addColorStop(0, '#131314');
  silGrad.addColorStop(0.28, '#09090a');
  silGrad.addColorStop(1, '#040405');
  ctx.fillStyle = silGrad;
  ctx.fill();

  // Subtle darkroom edge falloff inside coat lapel fold (no face features!)
  ctx.strokeStyle = 'rgba(215, 204, 182, 0.14)';
  ctx.lineWidth = Math.max(1.2, w * 0.005);
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.18, h * 0.50);
  ctx.quadraticCurveTo(cx - w * 0.10, h * 0.68, cx - w * 0.02, h * 0.84);
  ctx.stroke();

  // Sharp photographic rim-light along left fedora crown, brim, jaw edge, collar, and shoulder
  strokePhotographicRim(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(cx + w * 0.01, h * 0.154);
    ctx.bezierCurveTo(cx - w * 0.05, h * 0.142, cx - w * 0.11, h * 0.17, cx - w * 0.124, h * 0.266);
    ctx.quadraticCurveTo(cx - w * 0.21, h * 0.276, cx - w * 0.258, h * 0.305);
  }, w, '#f0e4ca');

  strokePhotographicRim(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.122, h * 0.345);
    ctx.quadraticCurveTo(cx - w * 0.126, h * 0.43, cx - w * 0.112, h * 0.506);
  }, w, '#e8dcc2');

  strokePhotographicRim(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.18, h * 0.492);
    ctx.lineTo(cx - w * 0.21, h * 0.60);
    ctx.bezierCurveTo(w * 0.19, h * 0.642, w * 0.10, h * 0.74, w * 0.055, h * 0.96);
  }, w, '#dfd2b8');

  // Atmospheric backlit cigarette smoke curl
  ctx.strokeStyle = 'rgba(235, 226, 208, 0.15)';
  ctx.lineWidth = Math.max(2.2, w * 0.012);
  ctx.beginPath();
  ctx.moveTo(w * 0.24, h * 0.96);
  ctx.bezierCurveTo(w * 0.16, h * 0.76, w * 0.30, h * 0.58, w * 0.20, h * 0.36);
  ctx.bezierCurveTo(w * 0.14, h * 0.24, w * 0.25, h * 0.14, w * 0.19, h * 0.04);
  ctx.stroke();
  ctx.restore();

  paintDarkroomBokehAndGrain(ctx, w, h, r, { bokehCount: 10, tone: '#ebe0c8', grainAmp: 15 });
}

function drawNoirSuspectFemale(ctx, w, h, r) {
  // Dramatic frosted-glass backlit near-profile silhouette with sculpted wavy hair & silver rim light
  paintVenetianBackdrop(ctx, w, h, r, { wallTone: '#1b1f25', beamTone: '#c6baa4', frosted: true });

  const halo = ctx.createRadialGradient(w * 0.66, h * 0.34, w * 0.02, w * 0.56, h * 0.42, w * 0.62);
  halo.addColorStop(0, 'rgba(248, 240, 222, 0.54)');
  halo.addColorStop(0.45, 'rgba(155, 148, 136, 0.16)');
  halo.addColorStop(1, 'rgba(6, 8, 11, 0.86)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.47;
  ctx.save();

  // Sculpted female near-profile silhouette: flowing wavy hair, refined profile contour, high tailored collar
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * 1.02);
  ctx.bezierCurveTo(w * 0.12, h * 0.76, w * 0.22, h * 0.66, cx - w * 0.14, h * 0.61);
  // Flowing back hair cascading over left shoulder
  ctx.bezierCurveTo(cx - w * 0.22, h * 0.52, cx - w * 0.22, h * 0.34, cx - w * 0.14, h * 0.22);
  // Crown of swept hair
  ctx.bezierCurveTo(cx - w * 0.06, h * 0.13, cx + w * 0.07, h * 0.135, cx + w * 0.125, h * 0.23);
  // Subtle near-profile brow, nose bridge, chin silhouette facing right light source
  ctx.quadraticCurveTo(cx + w * 0.145, h * 0.275, cx + w * 0.138, h * 0.31);
  ctx.quadraticCurveTo(cx + w * 0.165, h * 0.355, cx + w * 0.155, h * 0.382);
  ctx.quadraticCurveTo(cx + w * 0.135, h * 0.405, cx + w * 0.142, h * 0.43);
  ctx.quadraticCurveTo(cx + w * 0.142, h * 0.468, cx + w * 0.112, h * 0.49);
  // Throat curve into sculpted high coat collar
  ctx.quadraticCurveTo(cx + w * 0.085, h * 0.535, cx + w * 0.11, h * 0.575);
  ctx.lineTo(cx + w * 0.18, h * 0.555);
  ctx.lineTo(cx + w * 0.21, h * 0.64);
  ctx.bezierCurveTo(w * 0.78, h * 0.69, w * 0.87, h * 0.79, w * 0.91, h * 1.02);
  ctx.closePath();

  const silGrad = ctx.createLinearGradient(w * 0.8, h * 0.2, w * 0.15, h * 0.95);
  silGrad.addColorStop(0, '#141315');
  silGrad.addColorStop(0.28, '#09090b');
  silGrad.addColorStop(1, '#040405');
  ctx.fillStyle = silGrad;
  ctx.fill();

  // Sharp photographic silver rim-light along right profile (hair wave, forehead, nose ridge, chin, collar)
  strokePhotographicRim(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(cx + w * 0.02, h * 0.142);
    ctx.bezierCurveTo(cx + w * 0.09, h * 0.15, cx + w * 0.13, h * 0.21, cx + w * 0.14, h * 0.305);
    ctx.quadraticCurveTo(cx + w * 0.165, h * 0.355, cx + w * 0.154, h * 0.382);
    ctx.quadraticCurveTo(cx + w * 0.135, h * 0.406, cx + w * 0.142, h * 0.432);
    ctx.quadraticCurveTo(cx + w * 0.140, h * 0.468, cx + w * 0.112, h * 0.49);
  }, w, '#f6ebd4');

  strokePhotographicRim(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(cx + w * 0.18, h * 0.556);
    ctx.lineTo(cx + w * 0.21, h * 0.64);
    ctx.bezierCurveTo(w * 0.77, h * 0.69, w * 0.86, h * 0.79, w * 0.895, h * 0.98);
  }, w, '#e6dac4');

  // Subtle stray backlit hair highlights
  ctx.strokeStyle = 'rgba(246, 236, 214, 0.28)';
  ctx.lineWidth = Math.max(0.8, w * 0.0028);
  for (let i = 0; i < 4; i++) {
    const off = i * w * 0.012;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.10 - off * 0.4, h * 0.20 + off * 0.3);
    ctx.bezierCurveTo(cx - w * 0.22 - off * 0.5, h * 0.34, cx - w * 0.21 - off * 0.3, h * 0.48, cx - w * 0.15, h * 0.59);
    ctx.stroke();
  }
  ctx.restore();

  paintDarkroomBokehAndGrain(ctx, w, h, r, { bokehCount: 15, tone: '#f2e8d4', grainAmp: 14 });
}

function drawNoirSuspectElder(ctx, w, h, r) {
  // Somber backlit overcoat silhouette against tall frosted archive window & light shafts (zero cartoon face)
  paintVenetianBackdrop(ctx, w, h, r, { wallTone: '#171716', beamTone: '#b0a690', frosted: true });

  // Diagonal dusty window shafts
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const x0 = w * (0.14 + i * 0.24);
    const shaft = ctx.createLinearGradient(x0, 0, x0 + w * 0.22, h);
    shaft.addColorStop(0, 'rgba(238, 228, 206, 0.18)');
    shaft.addColorStop(0.6, 'rgba(210, 200, 182, 0.06)');
    shaft.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + w * 0.12, 0);
    ctx.lineTo(x0 + w * 0.36, h);
    ctx.lineTo(x0 + w * 0.18, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const cx = w * 0.50;
  ctx.save();

  // Slightly stooped heavy wool overcoat & scholarly silhouette
  ctx.beginPath();
  ctx.moveTo(w * 0.06, h * 1.02);
  ctx.bezierCurveTo(w * 0.10, h * 0.72, w * 0.22, h * 0.60, cx - w * 0.17, h * 0.55);
  ctx.lineTo(cx - w * 0.14, h * 0.47);
  ctx.quadraticCurveTo(cx - w * 0.10, h * 0.45, cx - w * 0.115, h * 0.37);
  // Cranium with wispy swept back hair profile
  ctx.bezierCurveTo(cx - w * 0.135, h * 0.26, cx - w * 0.095, h * 0.175, cx - w * 0.005, h * 0.17);
  ctx.bezierCurveTo(cx + w * 0.085, h * 0.17, cx + w * 0.135, h * 0.24, cx + w * 0.125, h * 0.34);
  ctx.quadraticCurveTo(cx + w * 0.14, h * 0.38, cx + w * 0.122, h * 0.42);
  ctx.quadraticCurveTo(cx + w * 0.115, h * 0.47, cx + w * 0.13, h * 0.49);
  ctx.lineTo(cx + w * 0.17, h * 0.55);
  ctx.bezierCurveTo(w * 0.79, h * 0.61, w * 0.90, h * 0.72, w * 0.94, h * 1.02);
  ctx.closePath();

  const silGrad = ctx.createLinearGradient(w * 0.2, h * 0.16, w * 0.8, h);
  silGrad.addColorStop(0, '#131211');
  silGrad.addColorStop(0.35, '#080809');
  silGrad.addColorStop(1, '#040404');
  ctx.fillStyle = silGrad;
  ctx.fill();

  // Backlit silver-hair crown rim halo & overcoat shoulder rim light
  strokePhotographicRim(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.118, h * 0.33);
    ctx.bezierCurveTo(cx - w * 0.132, h * 0.24, cx - w * 0.088, h * 0.176, cx - w * 0.005, h * 0.17);
    ctx.bezierCurveTo(cx + w * 0.068, h * 0.17, cx + w * 0.11, h * 0.21, cx + w * 0.122, h * 0.28);
  }, w, '#f2ead8');

  strokePhotographicRim(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.14, h * 0.472);
    ctx.lineTo(cx - w * 0.17, h * 0.55);
    ctx.bezierCurveTo(w * 0.22, h * 0.60, w * 0.11, h * 0.72, w * 0.072, h * 0.96);
  }, w, '#dcd2be');
  ctx.restore();

  paintDarkroomBokehAndGrain(ctx, w, h, r, { bokehCount: 9, tone: '#e8e0ce', grainAmp: 15 });
}

function drawNoirSilhouette(ctx, w, h, r) {
  // Dramatic backlit corridor doorway silhouette in trenchcoat & fedora
  ctx.fillStyle = '#060709';
  ctx.fillRect(0, 0, w, h);

  // Luminous tall frosted/blinds-lit doorway frame
  const doorX = w * 0.22;
  const doorY = h * 0.08;
  const doorW = w * 0.56;
  const doorH = h * 0.80;

  ctx.save();
  ctx.beginPath();
  ctx.rect(doorX, doorY, doorW, doorH);
  ctx.clip();

  const doorGrad = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.04, w * 0.5, h * 0.44, doorW * 0.85);
  doorGrad.addColorStop(0, '#ebe0c8');
  doorGrad.addColorStop(0.42, '#a39986');
  doorGrad.addColorStop(0.82, '#3a3b3e');
  doorGrad.addColorStop(1, '#121417');
  ctx.fillStyle = doorGrad;
  ctx.fillRect(doorX, doorY, doorW, doorH);

  // Venetian blinds shadow bars across upper glass transom
  ctx.fillStyle = 'rgba(10, 12, 14, 0.36)';
  for (let i = 0; i < 11; i++) {
    ctx.fillRect(doorX, doorY + i * (doorH * 0.048), doorW, doorH * 0.018);
  }
  ctx.restore();

  // Floor light spill from doorway
  const spill = ctx.createLinearGradient(w * 0.5, doorY + doorH, w * 0.5, h);
  spill.addColorStop(0, 'rgba(210, 198, 174, 0.34)');
  spill.addColorStop(1, 'rgba(8, 10, 12, 0)');
  ctx.fillStyle = spill;
  ctx.beginPath();
  ctx.moveTo(doorX, doorY + doorH);
  ctx.lineTo(doorX + doorW, doorY + doorH);
  ctx.lineTo(w * 0.94, h);
  ctx.lineTo(w * 0.06, h);
  ctx.closePath();
  ctx.fill();

  // Dark silhouetted figure centered inside doorway light
  const cx = w * 0.50;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.16, h * 0.92);
  ctx.bezierCurveTo(cx - w * 0.16, h * 0.62, cx - w * 0.14, h * 0.48, cx - w * 0.075, h * 0.44);
  ctx.lineTo(cx - w * 0.06, h * 0.38);
  ctx.quadraticCurveTo(cx - w * 0.14, h * 0.37, cx - w * 0.15, h * 0.345);
  ctx.quadraticCurveTo(cx - w * 0.10, h * 0.325, cx - w * 0.065, h * 0.32);
  ctx.bezierCurveTo(cx - w * 0.06, h * 0.255, cx - w * 0.02, h * 0.245, cx + w * 0.01, h * 0.25);
  ctx.bezierCurveTo(cx + w * 0.05, h * 0.25, cx + w * 0.07, h * 0.28, cx + w * 0.075, h * 0.32);
  ctx.quadraticCurveTo(cx + w * 0.13, h * 0.33, cx + w * 0.145, h * 0.355);
  ctx.quadraticCurveTo(cx + w * 0.10, h * 0.375, cx + w * 0.06, h * 0.38);
  ctx.lineTo(cx + w * 0.075, h * 0.44);
  ctx.bezierCurveTo(cx + w * 0.145, h * 0.48, cx + w * 0.165, h * 0.62, cx + w * 0.165, h * 0.92);
  ctx.closePath();
  ctx.fillStyle = '#050607';
  ctx.fill();

  // Long forward cast shadow on corridor floor
  ctx.fillStyle = 'rgba(4, 5, 7, 0.78)';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.13, doorY + doorH);
  ctx.lineTo(cx + w * 0.13, doorY + doorH);
  ctx.lineTo(cx + w * 0.26, h);
  ctx.lineTo(cx - w * 0.28, h);
  ctx.closePath();
  ctx.fill();

  // Crisp halation rim along doorway-backlit shoulders & hat
  strokePhotographicRim(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.145, h * 0.345);
    ctx.quadraticCurveTo(cx - w * 0.09, h * 0.325, cx - w * 0.065, h * 0.32);
    ctx.bezierCurveTo(cx - w * 0.06, h * 0.255, cx, h * 0.242, cx + w * 0.072, h * 0.32);
    ctx.quadraticCurveTo(cx + w * 0.125, h * 0.33, cx + w * 0.142, h * 0.354);
  }, w, '#f5ecd8');

  strokePhotographicRim(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.155, h * 0.72);
    ctx.bezierCurveTo(cx - w * 0.155, h * 0.56, cx - w * 0.135, h * 0.475, cx - w * 0.075, h * 0.44);
  }, w, '#e8dcc4');
  ctx.restore();

  paintDarkroomBokehAndGrain(ctx, w, h, r, { bokehCount: 8, tone: '#f2e8d2', grainAmp: 16 });
}

function drawShadowProfile(ctx, w, h, r) {
  // Stark high-contrast darkroom side-profile silhouette against luminous frosted Venetian wall
  paintVenetianBackdrop(ctx, w, h, r, { angle: -0.16, slats: 7, wallTone: '#252624', beamTone: '#d6cbb4' });

  // Strong bright rear-wall backlight pool behind profile nose/brow
  const wallLight = ctx.createRadialGradient(w * 0.64, h * 0.42, w * 0.03, w * 0.58, h * 0.44, w * 0.62);
  wallLight.addColorStop(0, 'rgba(250, 242, 224, 0.74)');
  wallLight.addColorStop(0.46, 'rgba(176, 166, 148, 0.32)');
  wallLight.addColorStop(1, 'rgba(7, 8, 10, 0.88)');
  ctx.fillStyle = wallLight;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  // Pure anatomically sculpted left-to-right human side profile (zero cartoon internal eyes/mouth!)
  ctx.beginPath();
  ctx.moveTo(w * 0.02, h * 1.02);
  ctx.lineTo(w * 0.02, h * 0.66);
  ctx.bezierCurveTo(w * 0.12, h * 0.60, w * 0.22, h * 0.54, w * 0.25, h * 0.47);
  // Back of head & hair crown
  ctx.bezierCurveTo(w * 0.18, h * 0.36, w * 0.20, h * 0.19, w * 0.35, h * 0.14);
  ctx.bezierCurveTo(w * 0.48, h * 0.10, w * 0.59, h * 0.16, w * 0.615, h * 0.27);
  // Forehead -> subtle brow ridge -> bridge & nose tip -> philtrum -> lips contour -> chin
  ctx.quadraticCurveTo(w * 0.628, h * 0.315, w * 0.618, h * 0.34);
  ctx.lineTo(w * 0.668, h * 0.415);
  ctx.quadraticCurveTo(w * 0.674, h * 0.435, w * 0.635, h * 0.448);
  ctx.quadraticCurveTo(w * 0.648, h * 0.472, w * 0.632, h * 0.492);
  ctx.quadraticCurveTo(w * 0.640, h * 0.512, w * 0.624, h * 0.525);
  ctx.quadraticCurveTo(w * 0.634, h * 0.562, w * 0.598, h * 0.585);
  // Under-chin & throat into crisp upturned collar
  ctx.quadraticCurveTo(w * 0.545, h * 0.592, w * 0.52, h * 0.63);
  ctx.lineTo(w * 0.555, h * 0.67);
  ctx.bezierCurveTo(w * 0.64, h * 0.72, w * 0.72, h * 0.84, w * 0.76, h * 1.02);
  ctx.closePath();

  const profGrad = ctx.createLinearGradient(w * 0.66, h * 0.35, w * 0.18, h * 0.75);
  profGrad.addColorStop(0, '#111112');
  profGrad.addColorStop(0.18, '#060607');
  profGrad.addColorStop(1, '#030304');
  ctx.fillStyle = profGrad;
  ctx.fill();

  // Razor-sharp photographic silver rim-light tracing the exact side-profile edge
  strokePhotographicRim(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(w * 0.55, h * 0.142);
    ctx.quadraticCurveTo(w * 0.605, h * 0.18, w * 0.615, h * 0.27);
    ctx.quadraticCurveTo(w * 0.628, h * 0.315, w * 0.618, h * 0.34);
    ctx.lineTo(w * 0.668, h * 0.415);
    ctx.quadraticCurveTo(w * 0.674, h * 0.435, w * 0.635, h * 0.448);
    ctx.quadraticCurveTo(w * 0.648, h * 0.472, w * 0.632, h * 0.492);
    ctx.quadraticCurveTo(w * 0.640, h * 0.512, w * 0.624, h * 0.525);
    ctx.quadraticCurveTo(w * 0.634, h * 0.562, w * 0.598, h * 0.585);
    ctx.quadraticCurveTo(w * 0.545, h * 0.592, w * 0.52, h * 0.63);
  }, w, '#faf0da');
  ctx.restore();

  paintDarkroomBokehAndGrain(ctx, w, h, r, { bokehCount: 11, tone: '#f0e6d0', grainAmp: 15 });
}

function paintDarkroomVignette(ctx, w, h, strength = 0.55) {
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.58);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(0.68, `rgba(6,7,9,${(strength * 0.28).toFixed(3)})`);
  vig.addColorStop(1, `rgba(4,5,7,${strength.toFixed(3)})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

function drawNoirDepotNight(ctx, w, h, r) {
  // Atmospheric silver-gelatin nocturnal railway terminal with iron trusswork, distant platform pillars,
  // wet tarmac specular streaks, sodium lamp halation, locomotive steam, and 35mm film grain.
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.66);
  sky.addColorStop(0, '#070a0e');
  sky.addColorStop(0.45, '#19222b');
  sky.addColorStop(0.85, '#343e46');
  sky.addColorStop(1, '#585d5c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const vpX = w * 0.52;
  const vpY = h * 0.53;

  // Distant terminal glass-arch backlight glow (gives strong horizon tonal separation)
  const archGlow = ctx.createRadialGradient(vpX, vpY - h * 0.04, w * 0.02, vpX, vpY, w * 0.52);
  archGlow.addColorStop(0, 'rgba(232, 224, 204, 0.58)');
  archGlow.addColorStop(0.38, 'rgba(148, 156, 162, 0.24)');
  archGlow.addColorStop(1, 'rgba(8, 11, 14, 0)');
  ctx.fillStyle = archGlow;
  ctx.fillRect(0, 0, w, h * 0.65);

  ctx.save();
  // Vaulted iron arch station canopy trusses + secondary steel purlins receding in perspective
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const rad = w * (0.68 - t * 0.46);
    ctx.strokeStyle = `rgba(10, 13, 16, ${(0.92 - t * 0.35).toFixed(2)})`;
    ctx.lineWidth = Math.max(1.5, w * (0.024 - t * 0.015));
    ctx.beginPath();
    ctx.arc(vpX, vpY + h * 0.05, rad, Math.PI * 1.03, Math.PI * 1.97);
    ctx.stroke();

    // Rim specular glint on underside of closest iron ribs
    if (i < 3) {
      ctx.strokeStyle = 'rgba(220, 212, 194, 0.20)';
      ctx.lineWidth = Math.max(1, w * 0.004);
      ctx.beginPath();
      ctx.arc(vpX, vpY + h * 0.056, rad - w * 0.006, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  }

  // Perspective cast-iron platform support columns along right boarding platform
  for (let i = 0; i < 5; i++) {
    const k = Math.pow(i / 4.4, 1.35);
    const px = vpX + w * (0.10 + k * 0.34);
    const pyTop = vpY - h * (0.10 + k * 0.42);
    const pyBot = vpY + h * (0.02 + k * 0.32);
    const pw = Math.max(2.5, w * (0.008 + k * 0.024));
    ctx.fillStyle = '#090c0f';
    ctx.fillRect(px - pw * 0.5, pyTop, pw, pyBot - pyTop);
    ctx.fillStyle = 'rgba(218, 210, 192, 0.22)';
    ctx.fillRect(px - pw * 0.5, pyTop, Math.max(1, pw * 0.16), pyBot - pyTop);
  }

  // Wet stone platform & rain-soaked ballast bed
  const ground = ctx.createLinearGradient(0, vpY, 0, h);
  ground.addColorStop(0, '#2a3238');
  ground.addColorStop(0.32, '#171d22');
  ground.addColorStop(1, '#07090b');
  ctx.fillStyle = ground;
  ctx.fillRect(0, vpY, w, h - vpY);

  // Glowing vintage overhead station lamps with real optical film halation + wet specular streaks
  const lamps = [
    [w * 0.24, h * 0.28, w * 0.28, 1.0],
    [w * 0.38, h * 0.39, w * 0.19, 0.85],
    [w * 0.47, h * 0.45, w * 0.12, 0.68],
    [w * 0.74, h * 0.32, w * 0.26, 0.95],
    [w * 0.64, h * 0.41, w * 0.16, 0.78],
  ];
  for (const [lx, ly, lr, inten] of lamps) {
    // Film halation outer bloom
    const halo = ctx.createRadialGradient(lx, ly, 1.5, lx, ly, lr);
    halo.addColorStop(0, `rgba(255, 244, 218, ${(0.96 * inten).toFixed(2)})`);
    halo.addColorStop(0.08, `rgba(246, 212, 152, ${(0.62 * inten).toFixed(2)})`);
    halo.addColorStop(0.28, `rgba(210, 178, 128, ${(0.22 * inten).toFixed(2)})`);
    halo.addColorStop(0.65, `rgba(145, 160, 172, ${(0.07 * inten).toFixed(2)})`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();

    // Vertical wet-tarmac specular reflection column broken into rain ripples
    const refGrad = ctx.createLinearGradient(lx, vpY, lx, h);
    refGrad.addColorStop(0, `rgba(244, 218, 168, ${(0.32 * inten).toFixed(2)})`);
    refGrad.addColorStop(0.55, `rgba(215, 195, 158, ${(0.14 * inten).toFixed(2)})`);
    refGrad.addColorStop(1, 'rgba(215, 195, 158, 0)');
    ctx.fillStyle = refGrad;
    for (let s = 0; s < 14; s++) {
      const sy = vpY + (h - vpY) * (s / 14);
      const sw = lr * (0.14 + (s / 14) * 0.26) * (0.7 + r() * 0.5);
      ctx.fillRect(lx - sw * 0.5 + (r() - 0.5) * 4, sy, sw, Math.max(1.5, (h - vpY) / 28));
    }
  }

  // Stationary dark passenger carriage on left siding with bevel roof highlight
  ctx.fillStyle = '#090c10';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.22);
  ctx.lineTo(w * 0.36, h * 0.46);
  ctx.lineTo(w * 0.36, h * 0.62);
  ctx.lineTo(0, h * 0.86);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(224, 216, 198, 0.28)';
  ctx.lineWidth = Math.max(1, w * 0.004);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.22); ctx.lineTo(w * 0.36, h * 0.46);
  ctx.stroke();

  // Warm lit carriage windows casting faint light onto wet ties
  for (let i = 0; i < 5; i++) {
    const k = i / 5;
    const wx = w * (0.03 + k * 0.26);
    const wy = h * (0.34 + k * 0.14);
    const ww = w * (0.044 - k * 0.024);
    const wh = h * (0.115 - k * 0.062);
    ctx.fillStyle = `rgba(242, 202, 134, ${(0.48 - k * 0.18).toFixed(2)})`;
    ctx.fillRect(wx, wy, ww, wh);
    // Window mullion bar
    ctx.fillStyle = 'rgba(12, 14, 16, 0.65)';
    ctx.fillRect(wx + ww * 0.46, wy, Math.max(1, ww * 0.08), wh);
  }

  // Steel rails converging to vanishing point catching bright specular edge glints
  for (const offset of [-0.38, -0.15, 0.15, 0.38]) {
    ctx.strokeStyle = 'rgba(232, 236, 238, 0.66)';
    ctx.lineWidth = Math.max(1.4, w * 0.0055);
    ctx.beginPath();
    ctx.moveTo(vpX + offset * w * 0.06, vpY + 2);
    ctx.lineTo(vpX + offset * w * 1.12, h);
    ctx.stroke();
  }

  // Perspective wooden sleepers with wet sheen
  ctx.strokeStyle = 'rgba(10, 12, 15, 0.78)';
  for (let i = 1; i <= 16; i++) {
    const t = Math.pow(i / 16, 1.85);
    const y = vpY + t * (h - vpY);
    const hw = w * (0.04 + t * 0.46);
    ctx.lineWidth = Math.max(1, t * w * 0.013);
    ctx.beginPath();
    ctx.moveTo(vpX - hw, y);
    ctx.lineTo(vpX + hw, y);
    ctx.stroke();
  }

  // Rolling locomotive steam & mist plumes along horizon
  for (let i = 0; i < 6; i++) {
    const sx = w * (0.12 + i * 0.16 + (r() - 0.5) * 0.06);
    const sy = vpY + (r() - 0.5) * h * 0.10;
    const sr = w * (0.12 + r() * 0.16);
    const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    sg.addColorStop(0, 'rgba(205, 212, 218, 0.22)');
    sg.addColorStop(1, 'rgba(165, 178, 188, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
  }

  // Distant silhouetted trenchcoat figure standing under platform mist + rim highlight
  const fx = w * 0.60;
  const fy = h * 0.65;
  ctx.fillStyle = '#07090b';
  ctx.beginPath();
  ctx.moveTo(fx - w * 0.025, fy + h * 0.07);
  ctx.bezierCurveTo(fx - w * 0.023, fy - h * 0.02, fx - w * 0.019, fy - h * 0.06, fx - w * 0.009, fy - h * 0.074);
  ctx.quadraticCurveTo(fx - w * 0.014, fy - h * 0.105, fx, fy - h * 0.108);
  ctx.quadraticCurveTo(fx + w * 0.014, fy - h * 0.104, fx + w * 0.009, fy - h * 0.074);
  ctx.bezierCurveTo(fx + w * 0.020, fy - h * 0.058, fx + w * 0.024, fy - h * 0.015, fx + w * 0.026, fy + h * 0.07);
  ctx.closePath();
  ctx.fill();
  // Cast shadow on wet platform
  ctx.fillStyle = 'rgba(4, 6, 8, 0.62)';
  ctx.beginPath();
  ctx.moveTo(fx - w * 0.024, fy + h * 0.068);
  ctx.lineTo(fx + w * 0.025, fy + h * 0.068);
  ctx.lineTo(fx - w * 0.10, h * 0.92);
  ctx.lineTo(fx - w * 0.17, h * 0.90);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  paintDarkroomVignette(ctx, w, h, 0.52);
  paintDarkroomBokehAndGrain(ctx, w, h, r, { bokehCount: 7, tone: '#efe4cc', grainAmp: 13 });
}

function drawNoirCrimeScene(ctx, w, h, r) {
  // Atmospheric darkroom silver-gelatin crime scene photograph:
  // deep perspective wet urban alley, masonry walls, distant silhouetted doorway/archway,
  // overhead streetlight halation, rain-wet tarmac specular streaks, grounded forensic props & grain.
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
  sky.addColorStop(0, '#07090d');
  sky.addColorStop(0.55, '#19222b');
  sky.addColorStop(1, '#39434d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h * 0.56);

  const vpX = w * 0.52;
  const vpY = h * 0.44;

  // Wet tarmac street surface receding into fog
  const street = ctx.createLinearGradient(0, vpY, 0, h);
  street.addColorStop(0, '#2a3138');
  street.addColorStop(0.32, '#171c22');
  street.addColorStop(0.72, '#101418');
  street.addColorStop(1, '#07090b');
  ctx.fillStyle = street;
  ctx.fillRect(0, vpY, w, h - vpY);

  // Distant silhouetted alley archway & backlit doorway at vanishing point
  const archW = w * 0.24;
  const archH = h * 0.26;
  const backGlow = ctx.createRadialGradient(vpX, vpY - archH * 0.18, 2, vpX, vpY, w * 0.34);
  backGlow.addColorStop(0, 'rgba(235, 228, 210, 0.62)');
  backGlow.addColorStop(0.42, 'rgba(150, 162, 174, 0.22)');
  backGlow.addColorStop(1, 'rgba(8, 10, 14, 0)');
  ctx.fillStyle = backGlow;
  ctx.fillRect(0, 0, w, h * 0.66);

  ctx.save();
  // Perspective left & right brick masonry alley facades with recessed architectural bays
  const leftWallG = ctx.createLinearGradient(0, 0, vpX - archW * 0.45, 0);
  leftWallG.addColorStop(0, '#090b0f');
  leftWallG.addColorStop(0.65, '#181e24');
  leftWallG.addColorStop(1, '#2a3138');
  ctx.fillStyle = leftWallG;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(vpX - archW * 0.42, vpY - archH * 0.55);
  ctx.lineTo(vpX - archW * 0.42, vpY + h * 0.06);
  ctx.lineTo(0, h * 0.84);
  ctx.closePath();
  ctx.fill();

  const rightWallG = ctx.createLinearGradient(w, 0, vpX + archW * 0.45, 0);
  rightWallG.addColorStop(0, '#07090c');
  rightWallG.addColorStop(0.65, '#13181e');
  rightWallG.addColorStop(1, '#242b32');
  ctx.fillStyle = rightWallG;
  ctx.beginPath();
  ctx.moveTo(w, 0);
  ctx.lineTo(vpX + archW * 0.42, vpY - archH * 0.58);
  ctx.lineTo(vpX + archW * 0.42, vpY + h * 0.06);
  ctx.lineTo(w, h * 0.88);
  ctx.closePath();
  ctx.fill();

  // Subtle perspective architectural pilasters, brick courses & distant barred alley windows
  ctx.strokeStyle = 'rgba(210, 216, 222, 0.12)';
  ctx.lineWidth = Math.max(1, w * 0.003);
  for (let i = 1; i <= 5; i++) {
    const k = Math.pow(i / 5.2, 1.35);
    const lx = (vpX - archW * 0.42) * (1 - k);
    const lyTop = (vpY - archH * 0.55) * (1 - k);
    const lyBot = (vpY + h * 0.06) + (h * 0.84 - (vpY + h * 0.06)) * k;
    ctx.beginPath(); ctx.moveTo(lx, lyTop); ctx.lineTo(lx, lyBot); ctx.stroke();

    // Recessed dark doorway & faintly lit transom on left building
    if (i === 2 || i === 4) {
      const dw = w * (0.026 + k * 0.045);
      const dh = (lyBot - lyTop) * 0.46;
      ctx.fillStyle = 'rgba(5, 7, 9, 0.72)';
      ctx.fillRect(lx, lyBot - dh, dw, dh);
      if (i === 2) {
        ctx.fillStyle = 'rgba(232, 212, 168, 0.34)';
        ctx.fillRect(lx + dw * 0.14, lyBot - dh * 1.18, dw * 0.72, dh * 0.14);
      }
    }

    const rx = (vpX + archW * 0.42) + (w - (vpX + archW * 0.42)) * k;
    const ryTop = (vpY - archH * 0.58) * (1 - k);
    const ryBot = (vpY + h * 0.06) + (h * 0.88 - (vpY + h * 0.06)) * k;
    ctx.beginPath(); ctx.moveTo(rx, ryTop); ctx.lineTo(rx, ryBot); ctx.stroke();
  }

  // Overhead wall-mounted alley streetlamp with authentic film halation
  const lampX = w * 0.30;
  const lampY = h * 0.20;
  const halation = ctx.createRadialGradient(lampX, lampY, 2, lampX, lampY, w * 0.36);
  halation.addColorStop(0, 'rgba(255, 248, 228, 0.96)');
  halation.addColorStop(0.08, 'rgba(240, 222, 184, 0.56)');
  halation.addColorStop(0.28, 'rgba(192, 198, 206, 0.20)');
  halation.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halation;
  ctx.beginPath(); ctx.arc(lampX, lampY, w * 0.36, 0, Math.PI * 2); ctx.fill();

  // Forensic camera flash pool across wet foreground tarmac
  const flashPool = ctx.createRadialGradient(w * 0.48, h * 0.72, w * 0.03, w * 0.48, h * 0.72, w * 0.52);
  flashPool.addColorStop(0, 'rgba(244, 238, 224, 0.52)');
  flashPool.addColorStop(0.42, 'rgba(164, 174, 182, 0.22)');
  flashPool.addColorStop(1, 'rgba(8, 10, 12, 0)');
  ctx.fillStyle = flashPool;
  ctx.fillRect(0, h * 0.44, w, h * 0.56);

  // Rain-wet tarmac specular streaks & curb reflections (photographic wet pavement sheen)
  for (let i = 0; i < 36; i++) {
    const py = h * (0.48 + r() * 0.49);
    const depth = (py - h * 0.46) / (h * 0.54);
    const px = w * (0.16 + r() * 0.68);
    const sw = w * (0.04 + r() * 0.16) * (0.45 + depth * 0.85);
    const sh = Math.max(1.2, h * (0.003 + r() * 0.008) * (0.5 + depth));
    const g = ctx.createLinearGradient(px - sw * 0.5, py, px + sw * 0.5, py);
    g.addColorStop(0, 'rgba(225, 232, 238, 0)');
    g.addColorStop(0.5, `rgba(232, 236, 240, ${(0.08 + r() * 0.16).toFixed(3)})`);
    g.addColorStop(1, 'rgba(225, 232, 238, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - sw * 0.5, py, sw, sh);
  }

  // Wet stone curb edges converging toward vanishing point
  ctx.strokeStyle = 'rgba(220, 226, 232, 0.24)';
  ctx.lineWidth = Math.max(1.5, w * 0.005);
  ctx.beginPath();
  ctx.moveTo(w * 0.06, h); ctx.lineTo(vpX - archW * 0.34, vpY + h * 0.05);
  ctx.moveTo(w * 0.94, h); ctx.lineTo(vpX + archW * 0.34, vpY + h * 0.05);
  ctx.stroke();

  // Fallen weathered leather satchel & evidence scale bar on wet asphalt
  ctx.save();
  ctx.translate(w * 0.42, h * 0.69);
  ctx.rotate(-0.14);
  ctx.fillStyle = 'rgba(4, 5, 7, 0.72)';
  ctx.beginPath(); ctx.ellipse(4, 9, w * 0.072, h * 0.036, 0, 0, Math.PI * 2); ctx.fill();
  const bagG = ctx.createLinearGradient(-w * 0.06, -h * 0.035, w * 0.06, h * 0.035);
  bagG.addColorStop(0, '#3a342e');
  bagG.addColorStop(0.45, '#1d1916');
  bagG.addColorStop(1, '#0c0a09');
  ctx.fillStyle = bagG;
  ctx.fillRect(-w * 0.062, -h * 0.034, w * 0.124, h * 0.068);
  ctx.strokeStyle = 'rgba(224, 216, 200, 0.42)';
  ctx.lineWidth = Math.max(1, w * 0.003);
  ctx.strokeRect(-w * 0.062, -h * 0.034, w * 0.124, h * 0.068);
  // Brass clasp glint
  ctx.fillStyle = 'rgba(232, 212, 162, 0.76)';
  ctx.fillRect(-w * 0.010, -h * 0.006, w * 0.020, h * 0.012);
  ctx.restore();

  // Grounded subtle forensic evidence placards (darkroom muted ochre, small perspective scale, never cartoon triangles)
  const markers = [
    [w * 0.31, h * 0.79, w * 0.044, '1'],
    [w * 0.56, h * 0.73, w * 0.036, '2'],
    [w * 0.66, h * 0.64, w * 0.028, '3'],
  ];
  for (const [mx, my, mw, num] of markers) {
    const mh = mw * 0.88;
    // Soft wet contact shadow
    ctx.fillStyle = 'rgba(4, 5, 7, 0.68)';
    ctx.beginPath();
    ctx.ellipse(mx + mw * 0.14, my + mh * 0.38, mw * 0.62, mh * 0.22, 0.08, 0, Math.PI * 2);
    ctx.fill();
    // Lit front face (muted photographic yellow-ochre)
    const fg = ctx.createLinearGradient(mx - mw * 0.4, my - mh * 0.45, mx + mw * 0.4, my + mh * 0.4);
    fg.addColorStop(0, '#dfc060');
    fg.addColorStop(1, '#a98a36');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(mx - mw * 0.44, my + mh * 0.36);
    ctx.lineTo(mx - mw * 0.18, my - mh * 0.46);
    ctx.lineTo(mx + mw * 0.28, my - mh * 0.42);
    ctx.lineTo(mx + mw * 0.42, my + mh * 0.36);
    ctx.closePath();
    ctx.fill();
    // Shaded side fold
    ctx.fillStyle = '#5c4b1e';
    ctx.beginPath();
    ctx.moveTo(mx + mw * 0.28, my - mh * 0.42);
    ctx.lineTo(mx + mw * 0.56, my + mh * 0.28);
    ctx.lineTo(mx + mw * 0.42, my + mh * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#151310';
    ctx.font = `700 ${Math.max(8, Math.round(mw * 0.52))}px "CaseUI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(num, mx + mw * 0.02, my + mh * 0.02);
  }

  // Fine oblique rain streaks catching streetlight halation
  ctx.strokeStyle = 'rgba(226, 234, 240, 0.20)';
  ctx.lineWidth = Math.max(0.7, w * 0.002);
  for (let i = 0; i < 140; i++) {
    const rx = r() * w;
    const ry = r() * h;
    const len = (8 + r() * 22) * (h / 512);
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - len * 0.22, ry + len);
    ctx.stroke();
  }
  ctx.restore();

  paintDarkroomVignette(ctx, w, h, 0.56);
  paintDarkroomBokehAndGrain(ctx, w, h, r, { bokehCount: 10, tone: '#e8e0ce', grainAmp: 15 });
}

function drawNoirFreightYard(ctx, w, h, r) {
  // High-angle silver-gelatin nocturnal freight yard with sodium floodlight halation,
  // steel gantry crane silhouette, wet ballast specular streaks, weathered boxcars & 35mm grain.
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#0a0e13');
  base.addColorStop(0.5, '#182028');
  base.addColorStop(1, '#0b0f13');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Overhead floodlight tower pool with optical halation
  const flood = ctx.createRadialGradient(w * 0.18, h * 0.16, w * 0.02, w * 0.44, h * 0.50, w * 0.88);
  flood.addColorStop(0, 'rgba(248, 238, 212, 0.68)');
  flood.addColorStop(0.24, 'rgba(202, 198, 184, 0.30)');
  flood.addColorStop(0.58, 'rgba(98, 114, 128, 0.14)');
  flood.addColorStop(1, 'rgba(6, 8, 10, 0.88)');
  ctx.fillStyle = flood;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  // Wet gravel & tarmac glint streaks between yard tracks
  for (let i = 0; i < 42; i++) {
    const gx = r() * w;
    const gy = r() * h;
    ctx.fillStyle = `rgba(218, 224, 230, ${(0.04 + r() * 0.08).toFixed(3)})`;
    ctx.fillRect(gx, gy, (14 + r() * 48) * (w / 512), Math.max(1, h * 0.004));
  }

  for (let row = 0; row < 5; row++) {
    const y0 = h * (0.14 + row * 0.19);
    const y1 = h * (0.04 + row * 0.19);
    ctx.strokeStyle = 'rgba(16, 18, 22, 0.84)';
    ctx.lineWidth = Math.max(1.5, w * 0.005);
    for (let s = 0; s <= 28; s++) {
      const k = s / 28;
      const sx = k * w;
      const sy = y0 + (y1 - y0) * k;
      ctx.beginPath();
      ctx.moveTo(sx - 2, sy - h * 0.028);
      ctx.lineTo(sx + 2, sy + h * 0.028);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(222, 228, 234, 0.58)';
    ctx.lineWidth = Math.max(1.1, w * 0.0038);
    for (const off of [-0.018, 0.018]) {
      ctx.beginPath();
      ctx.moveTo(0, y0 + off * h);
      ctx.lineTo(w, y1 + off * h);
      ctx.stroke();
    }
  }

  const cars = [
    [0.12, 0.23, 0.29, 0.098],
    [0.45, 0.19, 0.27, 0.098],
    [0.22, 0.57, 0.35, 0.108],
    [0.62, 0.51, 0.26, 0.108],
  ];
  for (const [cx, cy, cw, ch] of cars) {
    ctx.save();
    ctx.translate(cx * w, cy * h);
    ctx.rotate(-0.09);
    ctx.fillStyle = 'rgba(4, 6, 8, 0.78)';
    ctx.fillRect(w * 0.022, h * 0.026, cw * w, ch * h * 1.38);
    const rg = ctx.createLinearGradient(0, 0, 0, ch * h);
    rg.addColorStop(0, '#72787e');
    rg.addColorStop(0.45, '#43494f');
    rg.addColorStop(1, '#1a1e22');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, cw * w, ch * h);
    // Roof catwalk spine highlight
    ctx.fillStyle = 'rgba(224, 228, 232, 0.24)';
    ctx.fillRect(0, ch * h * 0.42, cw * w, ch * h * 0.14);
    ctx.strokeStyle = 'rgba(14, 16, 20, 0.52)';
    ctx.lineWidth = 1;
    for (let x = 6; x < cw * w; x += 11) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ch * h); ctx.stroke();
    }
    ctx.restore();
  }

  // Overhead steel gantry truss shadow cutting diagonally across yard
  ctx.strokeStyle = 'rgba(6, 8, 10, 0.82)';
  ctx.lineWidth = Math.max(3, w * 0.012);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.08); ctx.lineTo(w, h * 0.34);
  ctx.moveTo(0, h * 0.14); ctx.lineTo(w, h * 0.40);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.2, w * 0.004);
  for (let i = 0; i < 12; i++) {
    const k0 = i / 12;
    const k1 = (i + 1) / 12;
    ctx.beginPath();
    ctx.moveTo(k0 * w, h * (0.08 + k0 * 0.26));
    ctx.lineTo(k1 * w, h * (0.14 + k1 * 0.26));
    ctx.stroke();
  }

  // Signal lamps with film halation bloom
  for (const [sx, sy, col] of [[w * 0.42, h * 0.42, '#f5c258'], [w * 0.78, h * 0.34, '#e65040']]) {
    const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, w * 0.065);
    g.addColorStop(0, '#fff4dc');
    g.addColorStop(0.22, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, w * 0.065, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  paintDarkroomVignette(ctx, w, h, 0.54);
  paintDarkroomBokehAndGrain(ctx, w, h, r, { bokehCount: 6, tone: '#e4ded0', grainAmp: 14 });
}

function drawMotionBlurredFigure(ctx, x, y, w, h, dir = 1) {
  // Realistic motion-blurred hooded/coated CCTV figure silhouette (multi-ghost shutter smear, zero cartoon head)
  const ghosts = [
    { ox: -dir * w * 0.028, alpha: 0.14 },
    { ox: -dir * w * 0.015, alpha: 0.28 },
    { ox: -dir * w * 0.006, alpha: 0.48 },
    { ox: 0, alpha: 0.88 },
  ];
  for (const g of ghosts) {
    ctx.save();
    ctx.translate(x + g.ox, y);
    ctx.fillStyle = `rgba(6, 9, 10, ${g.alpha})`;
    ctx.beginPath();
    ctx.moveTo(-w * 0.042, h * 0.14);
    ctx.bezierCurveTo(-w * 0.046, h * 0.01, -w * 0.036, -h * 0.08, -w * 0.018, -h * 0.115);
    ctx.bezierCurveTo(-w * 0.022, -h * 0.165, -w * 0.005, -h * 0.185, w * 0.010, -h * 0.180);
    ctx.bezierCurveTo(w * 0.024, -h * 0.172, w * 0.026, -h * 0.135, w * 0.020, -h * 0.112);
    ctx.bezierCurveTo(w * 0.042, -h * 0.082, w * 0.048, h * 0.01, w * 0.046, h * 0.13);
    // Mid-stride legs
    ctx.lineTo(w * 0.056, h * 0.27);
    ctx.lineTo(w * 0.022, h * 0.27);
    ctx.lineTo(w * 0.006, h * 0.15);
    ctx.lineTo(-w * 0.014, h * 0.275);
    ctx.lineTo(-w * 0.046, h * 0.275);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function applyCctvOpticsAndOsd(ctx, w, h, r, { cameraLabel = 'CAM-02  CORRIDOR-N', timestamp = '1994-11-14  03:14:22', osd = true } = {}) {
  // Authentic wide-angle CCTV radial barrel lens distortion + interlaced scanlines + VHS roll noise + vignette
  const srcImg = ctx.getImageData(0, 0, w, h);
  const sd = srcImg.data;
  const outImg = ctx.createImageData(w, h);
  const d = outImg.data;
  const k1 = 0.085;
  const jitterBandY = Math.round(h * (0.26 + r() * 0.48));

  for (let y = 0; y < h; y++) {
    const ny = (y / h - 0.5) * 2;
    const scan = (y & 1) === 0 ? 1.04 : 0.84;
    const rollBar = Math.sin((y / h) * Math.PI * 6 + 1.1) * 0.028;
    const bandDist = Math.abs(y - jitterBandY);
    const vhsJitter = bandDist < 6 ? Math.sin(y * 1.9) * (6 - bandDist) * 0.65 : 0;
    const vhsNoiseBoost = bandDist < 5 ? 0.08 : 0;

    for (let x = 0; x < w; x++) {
      const nx = (x / w - 0.5) * 2;
      const rad2 = nx * nx + ny * ny;
      // Wide-angle 2.8mm security lens barrel warp
      const warp = 1 - k1 * rad2;
      const sx = clamp(Math.round(((nx * warp) * 0.5 + 0.5) * (w - 1) + vhsJitter), 0, w - 1);
      const sy = clamp(Math.round(((ny * warp) * 0.5 + 0.5) * (h - 1)), 0, h - 1);
      const sp = (sy * w + sx) * 4;
      const lum = (sd[sp] * 0.299 + sd[sp + 1] * 0.587 + sd[sp + 2] * 0.114) / 255;

      const barrelVig = clamp(1 - 0.40 * Math.pow(rad2 * 0.56, 1.38), 0.18, 1.0);
      const n = (r() - 0.5) * (0.105 + vhsNoiseBoost);
      const v = clamp(lum * scan * barrelVig + rollBar + n, 0, 1);

      const p = (y * w + x) * 4;
      d[p] = clamp255(v * 214 + 5);
      d[p + 1] = clamp255(v * 234 + 7);
      d[p + 2] = clamp255(v * 222 + 6);
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(outImg, 0, 0);

  if (osd) {
    ctx.save();
    const fs = Math.max(10, Math.round(h * 0.044));
    ctx.font = `400 ${fs}px "CaseTypewriter", monospace`;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.fillRect(w * 0.04, h * 0.045, w * 0.54, fs * 1.35);
    ctx.fillRect(w * 0.44, h * 0.905, w * 0.52, fs * 1.35);

    ctx.fillStyle = 'rgba(226, 242, 234, 0.90)';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(cameraLabel, Math.round(w * 0.052), Math.round(h * 0.052));

    ctx.textAlign = 'right';
    ctx.fillText('● REC', Math.round(w * 0.95), Math.round(h * 0.052));

    ctx.textBaseline = 'bottom';
    ctx.fillText(timestamp, Math.round(w * 0.95), Math.round(h * 0.955));

    // Minimal corner reticle brackets
    ctx.strokeStyle = 'rgba(216, 232, 224, 0.34)';
    ctx.lineWidth = Math.max(1, w * 0.003);
    const b = Math.min(w, h) * 0.045;
    const m = Math.min(w, h) * 0.032;
    ctx.beginPath();
    ctx.moveTo(m, m + b); ctx.lineTo(m, m); ctx.lineTo(m + b, m);
    ctx.moveTo(w - m - b, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + b);
    ctx.moveTo(m, h - m - b); ctx.lineTo(m, h - m); ctx.lineTo(m + b, h - m);
    ctx.moveTo(w - m - b, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - b);
    ctx.stroke();
    ctx.restore();
  }
}

function drawCctvCorridor(ctx, w, h, r, opts = {}) {
  // High-angle wide-lens architectural CCTV corridor with tiled masonry walls, overhead conduits,
  // distant silhouetted security doorframe, wet linoleum floor specular streaks, and lens optics.
  ctx.fillStyle = '#090c0e';
  ctx.fillRect(0, 0, w, h);

  const vpX = w * 0.54;
  const vpY = h * 0.43;
  const endW = w * 0.17;
  const endH = h * 0.25;

  // Ceiling slab
  const ceilG = ctx.createLinearGradient(0, 0, 0, vpY - endH * 0.5);
  ceilG.addColorStop(0, '#0d1113');
  ceilG.addColorStop(1, '#293235');
  ctx.fillStyle = ceilG;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w, 0);
  ctx.lineTo(vpX + endW * 0.5, vpY - endH * 0.5);
  ctx.lineTo(vpX - endW * 0.5, vpY - endH * 0.5);
  ctx.closePath();
  ctx.fill();

  // Left & right institutional concrete corridor walls
  const leftG = ctx.createLinearGradient(0, 0, vpX - endW * 0.5, 0);
  leftG.addColorStop(0, '#121619');
  leftG.addColorStop(0.6, '#222a2d');
  leftG.addColorStop(1, '#343e41');
  ctx.fillStyle = leftG;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(vpX - endW * 0.5, vpY - endH * 0.5);
  ctx.lineTo(vpX - endW * 0.5, vpY + endH * 0.5); ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  const rightG = ctx.createLinearGradient(w, 0, vpX + endW * 0.5, 0);
  rightG.addColorStop(0, '#0c1012');
  rightG.addColorStop(0.6, '#1a2023');
  rightG.addColorStop(1, '#293235');
  ctx.fillStyle = rightG;
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(vpX + endW * 0.5, vpY - endH * 0.5);
  ctx.lineTo(vpX + endW * 0.5, vpY + endH * 0.5); ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Distant silhouetted steel security doorframe & illuminated wire-glass transom at corridor end
  const dx = vpX - endW * 0.5;
  const dy = vpY - endH * 0.5;
  ctx.fillStyle = '#14191c';
  ctx.fillRect(dx, dy, endW, endH);
  ctx.fillStyle = 'rgba(218, 232, 224, 0.52)';
  ctx.fillRect(dx + endW * 0.16, dy + endH * 0.10, endW * 0.68, endH * 0.24);
  ctx.strokeStyle = '#0c1012';
  ctx.lineWidth = Math.max(1.2, w * 0.004);
  ctx.strokeRect(dx + endW * 0.14, dy + endH * 0.08, endW * 0.72, endH * 0.90);
  // Subtle glowing EXIT placard above distant doorframe
  ctx.fillStyle = 'rgba(244, 248, 244, 0.82)';
  ctx.fillRect(vpX - endW * 0.18, dy - endH * 0.12, endW * 0.36, endH * 0.075);

  // Damp linoleum/concrete corridor floor with perspective center tile seams
  const floorG = ctx.createLinearGradient(0, vpY + endH * 0.5, 0, h);
  floorG.addColorStop(0, '#364144');
  floorG.addColorStop(0.45, '#1b2224');
  floorG.addColorStop(1, '#0a0d0f');
  ctx.fillStyle = floorG;
  ctx.beginPath();
  ctx.moveTo(vpX - endW * 0.5, vpY + endH * 0.5);
  ctx.lineTo(vpX + endW * 0.5, vpY + endH * 0.5);
  ctx.lineTo(w, h); ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  // Perspective structural pillars, wall dado rails, recessed doorways & ceiling conduits
  ctx.strokeStyle = 'rgba(10, 14, 15, 0.60)';
  ctx.lineWidth = Math.max(1.2, w * 0.0045);
  for (let i = 1; i <= 6; i++) {
    const k = Math.pow(i / 6.2, 1.48);
    const lx = (vpX - endW * 0.5) * (1 - k);
    const rx = (vpX + endW * 0.5) + (w - (vpX + endW * 0.5)) * k;
    const ty = (vpY - endH * 0.5) * (1 - k);
    const by = (vpY + endH * 0.5) + (h - (vpY + endH * 0.5)) * k;
    ctx.strokeRect(lx, ty, rx - lx, by - ty);

    // Subtle concrete wall pillar bevel shadow
    const pilW = Math.max(2, (rx - lx) * 0.022);
    ctx.fillStyle = 'rgba(7, 10, 12, 0.36)';
    ctx.fillRect(lx, ty, pilW, by - ty);
    ctx.fillRect(rx - pilW, ty, pilW, by - ty);

    // Recessed institutional doorway shadows alternating left/right
    if (i === 2 || i === 4) {
      ctx.fillStyle = 'rgba(6, 8, 9, 0.64)';
      ctx.fillRect(lx + pilW, ty + (by - ty) * 0.14, (rx - lx) * 0.048, (by - ty) * 0.86);
    } else if (i === 3 || i === 5) {
      ctx.fillStyle = 'rgba(6, 8, 9, 0.56)';
      ctx.fillRect(rx - pilW - (rx - lx) * 0.045, ty + (by - ty) * 0.16, (rx - lx) * 0.045, (by - ty) * 0.84);
    }
  }

  // Horizontal perspective wall dado rail & ceiling conduit pipes
  ctx.strokeStyle = 'rgba(8, 11, 13, 0.45)';
  ctx.lineWidth = Math.max(1.2, w * 0.004);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.52); ctx.lineTo(dx, vpY + endH * 0.04);
  ctx.moveTo(w, h * 0.52); ctx.lineTo(dx + endW, vpY + endH * 0.04);
  ctx.moveTo(w * 0.24, 0); ctx.lineTo(vpX - endW * 0.22, dy);
  ctx.moveTo(w * 0.78, 0); ctx.lineTo(vpX + endW * 0.22, dy);
  ctx.stroke();

  // Ceiling overhead fluorescent strip fixtures with real optical bloom & wet floor reflection streaks
  for (const depth of [0.14, 0.40, 0.74]) {
    const ty = (vpY - endH * 0.5) * (1 - depth);
    const fx = vpX + (w * 0.5 - vpX) * depth;
    const fw = w * (0.045 + depth * 0.15);
    const fh = Math.max(3, h * (0.008 + depth * 0.016));

    const bloom = ctx.createRadialGradient(fx, ty + fh, 2, fx, ty + fh, fw * 1.55);
    bloom.addColorStop(0, 'rgba(238, 250, 244, 0.92)');
    bloom.addColorStop(0.24, 'rgba(186, 210, 200, 0.34)');
    bloom.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(fx - fw * 1.6, ty - fw * 0.8, fw * 3.2, fw * 2.4);

    ctx.fillStyle = 'rgba(248, 254, 250, 0.95)';
    ctx.fillRect(fx - fw * 0.5, ty, fw, fh);

    const fy = (vpY + endH * 0.5) + (h - (vpY + endH * 0.5)) * depth;
    const ref = ctx.createRadialGradient(fx, fy, 2, fx, fy, fw * 1.35);
    ref.addColorStop(0, 'rgba(218, 236, 228, 0.32)');
    ref.addColorStop(0.55, 'rgba(180, 204, 196, 0.10)');
    ref.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ref;
    ctx.beginPath();
    ctx.ellipse(fx, fy, fw * 1.05, fw * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Motion-blurred dark figure walking down corridor + long directional floor shadow
  const figX = vpX - w * 0.03;
  const figY = vpY + h * 0.14;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
  ctx.beginPath();
  ctx.moveTo(figX - w * 0.036, figY + h * 0.25);
  ctx.lineTo(figX + w * 0.042, figY + h * 0.25);
  ctx.lineTo(figX - w * 0.16, h);
  ctx.lineTo(figX - w * 0.34, h);
  ctx.closePath();
  ctx.fill();

  drawMotionBlurredFigure(ctx, figX, figY, w, h, 1);
  ctx.restore();

  applyCctvOpticsAndOsd(ctx, w, h, r, {
    cameraLabel: opts.cameraLabel || 'CAM-02  CORRIDOR-N',
    timestamp: opts.timestamp || '1994-11-14  03:14:22',
    osd: opts.osd !== false,
  });
}

function drawNoirSurveillanceStill(ctx, w, h, r, opts = {}) {
  // High-angle wide CCTV depot / loading-bay architecture with concrete pillars, steel roll-up shutter,
  // backlit open bay door, wet tarmac reflections, motion-blurred suspect & wide-angle CCTV optics.
  ctx.fillStyle = '#090c0e';
  ctx.fillRect(0, 0, w, h);

  // Corrugated steel warehouse wall & concrete lintel
  const wallG = ctx.createLinearGradient(0, 0, w, h * 0.65);
  wallG.addColorStop(0, '#14191b');
  wallG.addColorStop(0.55, '#293236');
  wallG.addColorStop(1, '#101416');
  ctx.fillStyle = wallG;
  ctx.fillRect(0, 0, w, h * 0.60);

  // Vertical corrugated siding ribs + horizontal steel girts
  ctx.strokeStyle = 'rgba(8, 10, 12, 0.34)';
  ctx.lineWidth = Math.max(1, w * 0.004);
  for (let x = 0; x < w; x += Math.max(7, w * 0.024)) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h * 0.58); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(210, 224, 220, 0.09)';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.16); ctx.lineTo(w, h * 0.16);
  ctx.moveTo(0, h * 0.58); ctx.lineTo(w, h * 0.58);
  ctx.stroke();

  // Structural concrete bay columns flanking loading door
  ctx.fillStyle = '#111618';
  ctx.fillRect(w * 0.39, 0, w * 0.045, h * 0.59);
  ctx.fillRect(w * 0.68, 0, w * 0.045, h * 0.59);
  ctx.fillStyle = 'rgba(220, 234, 228, 0.14)';
  ctx.fillRect(w * 0.432, 0, Math.max(1, w * 0.006), h * 0.58);

  // Open freight bay doorway backlighting + raised corrugated roll-up shutter top edge
  ctx.fillStyle = '#2d373a';
  ctx.fillRect(w * 0.435, h * 0.17, w * 0.245, h * 0.41);
  // Distant misty yard crane/vehicle silhouette outside open doorway
  ctx.fillStyle = 'rgba(18, 24, 26, 0.58)';
  ctx.fillRect(w * 0.45, h * 0.38, w * 0.11, h * 0.16);
  ctx.fillRect(w * 0.58, h * 0.42, w * 0.09, h * 0.12);

  const bayLight = ctx.createRadialGradient(w * 0.56, h * 0.28, w * 0.02, w * 0.56, h * 0.40, w * 0.44);
  bayLight.addColorStop(0, 'rgba(238, 250, 244, 0.88)');
  bayLight.addColorStop(0.32, 'rgba(176, 200, 192, 0.32)');
  bayLight.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bayLight;
  ctx.fillRect(0, 0, w, h);

  // Partially lowered ribbed steel roll-up shutter slats at top of doorway
  ctx.fillStyle = '#14191c';
  ctx.fillRect(w * 0.435, h * 0.17, w * 0.245, h * 0.07);
  ctx.strokeStyle = 'rgba(215, 228, 224, 0.18)';
  for (let sy = h * 0.18; sy < h * 0.24; sy += Math.max(3, h * 0.014)) {
    ctx.beginPath(); ctx.moveTo(w * 0.435, sy); ctx.lineTo(w * 0.68, sy); ctx.stroke();
  }

  // Wet concrete apron floor with expansion joints & specular light spill
  const floorG = ctx.createLinearGradient(0, h * 0.56, 0, h);
  floorG.addColorStop(0, '#2e373a');
  floorG.addColorStop(0.48, '#171e20');
  floorG.addColorStop(1, '#080b0c');
  ctx.fillStyle = floorG;
  ctx.fillRect(0, h * 0.57, w, h * 0.43);

  ctx.fillStyle = 'rgba(222, 238, 230, 0.24)';
  ctx.beginPath();
  ctx.moveTo(w * 0.435, h * 0.575);
  ctx.lineTo(w * 0.68, h * 0.575);
  ctx.lineTo(w * 0.84, h);
  ctx.lineTo(w * 0.20, h);
  ctx.closePath();
  ctx.fill();

  // Rain-wet tarmac specular streaks across concrete loading apron
  for (let i = 0; i < 22; i++) {
    const py = h * (0.60 + r() * 0.36);
    const px = w * (0.20 + r() * 0.64);
    ctx.fillStyle = `rgba(228, 240, 234, ${(0.05 + r() * 0.11).toFixed(3)})`;
    ctx.fillRect(px, py, w * (0.04 + r() * 0.12), Math.max(1, h * 0.005));
  }

  // Foreground steel security bollard / shipping crate silhouette with subtle rim catch-light
  ctx.fillStyle = '#090c0e';
  ctx.fillRect(w * 0.06, h * 0.52, w * 0.14, h * 0.28);
  ctx.strokeStyle = 'rgba(210, 224, 218, 0.18)';
  ctx.lineWidth = Math.max(1, w * 0.003);
  ctx.strokeRect(w * 0.06, h * 0.52, w * 0.14, h * 0.28);

  // Motion-blurred suspect crossing loading doorway + long cast shadow
  const sx = w * 0.52;
  const sy = h * 0.52;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.60)';
  ctx.beginPath();
  ctx.moveTo(sx - w * 0.04, sy + h * 0.24);
  ctx.lineTo(sx + w * 0.04, sy + h * 0.24);
  ctx.lineTo(sx - w * 0.22, h);
  ctx.lineTo(sx - w * 0.36, h);
  ctx.closePath();
  ctx.fill();

  drawMotionBlurredFigure(ctx, sx, sy, w, h, -1);

  applyCctvOpticsAndOsd(ctx, w, h, r, {
    cameraLabel: opts.cameraLabel || 'CAM-04  DEPOT-BAY',
    timestamp: opts.timestamp || '1994-11-14  02:58:09',
    osd: opts.osd !== false,
  });
}

/**
 * Generates high-craft procedural darkroom chiaroscuro imagery for all 10 PHOTO_PRESETS.
 * Zero cartoon faces: all portrait/figure presets render photographic backlit silhouettes
 * with rim lighting, optical bokeh, and 35mm darkroom grain; CCTV presets render wide
 * corridor/depot footage with scanlines, barrel vignette, motion blur, and monochrome OSD.
 * @param {'crime_scene'|'suspect_male'|'suspect_female'|'suspect_elder'|'depot_night'|'freight_yard'|'surveillance_still'|'noir_silhouette'|'shadow_profile'|'cctv_corridor'} preset
 * @param {number} [w=512]
 * @param {number} [h=512]
 * @param {number} [seed=407]
 * @param {{ osd?: boolean, cameraLabel?: string, timestamp?: string }} [opts]
 * @returns {HTMLCanvasElement}
 */
export function generateNoirPhoto(preset = 'crime_scene', w = 512, h = 512, seed = 407, opts = {}) {
  const t0 = _now();
  const cw = Math.max(64, Math.round(w));
  const ch = Math.max(64, Math.round(h));
  const c = makeCanvas(cw, ch, true);
  const ctx = getCtx(c, true);
  const r = mulberry32(hashSeed(preset, seed));

  switch (preset) {
    case 'suspect_male':
      drawNoirSuspectMale(ctx, cw, ch, r);
      break;
    case 'suspect_female':
      drawNoirSuspectFemale(ctx, cw, ch, r);
      break;
    case 'suspect_elder':
      drawNoirSuspectElder(ctx, cw, ch, r);
      break;
    case 'noir_silhouette':
      drawNoirSilhouette(ctx, cw, ch, r);
      break;
    case 'shadow_profile':
      drawShadowProfile(ctx, cw, ch, r);
      break;
    case 'depot_night':
      drawNoirDepotNight(ctx, cw, ch, r);
      break;
    case 'freight_yard':
      drawNoirFreightYard(ctx, cw, ch, r);
      break;
    case 'cctv_corridor':
      drawCctvCorridor(ctx, cw, ch, r, opts);
      break;
    case 'surveillance_still':
      drawNoirSurveillanceStill(ctx, cw, ch, r, opts);
      break;
    case 'crime_scene':
    default:
      drawNoirCrimeScene(ctx, cw, ch, r);
      break;
  }

  _emitPrint(t0, cw, ch, `generateNoirPhoto:${preset}`);
  return c;
}

// ---------------------------------------------------------------------------
// Physical Paper Wear Imperfections: applyPaperWear
// ---------------------------------------------------------------------------

/**
 * Applies authentic physical paper imperfections (`ev.wear`) deterministically:
 * - `creaseCount` (0..3): fold creases (shadow ridge + paper highlight lip)
 * - `crinkle` (0..1): subtle diagonal paper rumple facets & handling shadows
 * - `stains` (0..1): faint coffee-cup capillary rings, warm age smudges, foxing spots
 * - `dogEar` (0..1): folded corner triangle with cast shadow & pale underside flap
 * - `stapleMarks` (boolean): twin corner staple pinholes & oxidized staple impression
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w
 * @param {number} h
 * @param {{ crinkle?: number, dogEar?: number, stains?: number, stapleMarks?: boolean, creaseCount?: number } | null} wear
 * @param {number} [seed=407]
 * @param {{ paperColor?: string, corner?: 'br'|'tr' }} [opts]
 */
export function applyPaperWear(ctx, w, h, wear, seed = 407, opts = {}) {
  if (!wear || typeof wear !== 'object') return;
  const r = mulberry32(hashSeed('wear', seed));
  const s = Math.min(w, h) / 420;
  const crinkle = clamp(Number(wear.crinkle) || 0, 0, 1);
  const dogEar = clamp(Number(wear.dogEar) || 0, 0, 1);
  const stains = clamp(Number(wear.stains) || 0, 0, 1);
  const stapleMarks = Boolean(wear.stapleMarks);
  const creaseCount = clamp(Math.round(Number(wear.creaseCount) || 0), 0, 3);

  ctx.save();

  // 1. Fold creases (horizontal / tri-fold / center vertical)
  if (creaseCount > 0) {
    const drawFold = (x0, y0, x1, y1, bandPx) => {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const g = ctx.createLinearGradient(
        x0 - nx * bandPx, y0 - ny * bandPx,
        x0 + nx * bandPx, y0 + ny * bandPx
      );
      g.addColorStop(0, 'rgba(54, 38, 20, 0)');
      g.addColorStop(0.42, 'rgba(54, 38, 20, 0.14)');
      g.addColorStop(0.50, 'rgba(34, 24, 14, 0.20)');
      g.addColorStop(0.58, 'rgba(255, 252, 242, 0.34)');
      g.addColorStop(1, 'rgba(255, 252, 242, 0)');

      ctx.strokeStyle = g;
      ctx.lineWidth = bandPx * 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      const midX = (x0 + x1) * 0.5 + nx * (r() - 0.5) * 3 * s;
      const midY = (y0 + y1) * 0.5 + ny * (r() - 0.5) * 3 * s;
      ctx.quadraticCurveTo(midX, midY, x1, y1);
      ctx.stroke();
    };

    const band = Math.max(4, 7.5 * s);
    if (creaseCount === 1) {
      const y = h * (0.48 + (r() - 0.5) * 0.05);
      drawFold(0, y, w, y + (r() - 0.5) * 6 * s, band);
    } else {
      const yA = h * (0.33 + (r() - 0.5) * 0.03);
      const yB = h * (0.67 + (r() - 0.5) * 0.03);
      drawFold(0, yA, w, yA + (r() - 0.5) * 5 * s, band);
      drawFold(0, yB, w, yB + (r() - 0.5) * 5 * s, band);
      if (creaseCount >= 3) {
        const xC = w * (0.50 + (r() - 0.5) * 0.04);
        drawFold(xC, 0, xC + (r() - 0.5) * 5 * s, h, band * 0.9);
      }
    }
  }

  // 2. Crinkle crease shadows & light facets
  if (crinkle > 0.01) {
    const lines = Math.round(5 + crinkle * 18);
    ctx.lineCap = 'round';
    for (let i = 0; i < lines; i++) {
      const x0 = r() * w;
      const y0 = r() * h;
      const len = (24 + r() * 92) * s;
      const ang = r() * Math.PI * 2;
      const x1 = x0 + Math.cos(ang) * len;
      const y1 = y0 + Math.sin(ang) * len;
      const cx = (x0 + x1) * 0.5 + (r() - 0.5) * 16 * s;
      const cy = (y0 + y1) * 0.5 + (r() - 0.5) * 16 * s;
      const alpha = (0.04 + r() * 0.09) * crinkle;

      ctx.strokeStyle = `rgba(48, 34, 18, ${alpha.toFixed(3)})`;
      ctx.lineWidth = (1.1 + r() * 2.2) * s;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 251, 240, ${(alpha * 1.45).toFixed(3)})`;
      ctx.lineWidth = (0.7 + r() * 1.2) * s;
      ctx.beginPath();
      ctx.moveTo(x0 + 1.3 * s, y0 + 1.2 * s);
      ctx.quadraticCurveTo(cx + 1.3 * s, cy + 1.2 * s, x1 + 1.3 * s, y1 + 1.2 * s);
      ctx.stroke();
    }
  }

  // 3. Faint coffee rings, water tide marks & warm age handling smudges
  if (stains > 0.01) {
    const ringCount = stains > 0.55 ? 2 : 1;
    for (let i = 0; i < ringCount; i++) {
      const rx = w * (0.18 + r() * 0.64);
      const ry = h * (0.18 + r() * 0.64);
      const rad = (24 + r() * 34) * s;
      const aBase = (0.07 + r() * 0.08) * stains;

      // Soft interior tint
      const fillG = ctx.createRadialGradient(rx, ry, rad * 0.1, rx, ry, rad);
      fillG.addColorStop(0, `rgba(116, 74, 34, ${(aBase * 0.25).toFixed(3)})`);
      fillG.addColorStop(0.84, `rgba(116, 74, 34, ${(aBase * 0.45).toFixed(3)})`);
      fillG.addColorStop(0.95, `rgba(92, 54, 22, ${(aBase * 1.25).toFixed(3)})`);
      fillG.addColorStop(1, 'rgba(92, 54, 22, 0)');
      ctx.fillStyle = fillG;
      ctx.beginPath();
      ctx.ellipse(rx, ry, rad, rad * (0.92 + r() * 0.14), r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();

      // Broken capillary rim arc
      ctx.strokeStyle = `rgba(88, 50, 20, ${(aBase * 1.35).toFixed(3)})`;
      ctx.lineWidth = (1.2 + r() * 1.6) * s;
      const startA = r() * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(rx, ry, rad * 0.94, startA, startA + Math.PI * (1.1 + r() * 0.65));
      ctx.stroke();
    }

    // Handling smudges & tiny foxing age specks
    const smudgeCount = Math.round(3 + stains * 8);
    for (let i = 0; i < smudgeCount; i++) {
      const sx = r() * w;
      const sy = r() * h;
      const sr = (8 + r() * 28) * s;
      const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, sr);
      sg.addColorStop(0, `rgba(96, 68, 36, ${(0.045 * stains).toFixed(3)})`);
      sg.addColorStop(1, 'rgba(96, 68, 36, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Tiny silver/oxidized staple impression & twin pinholes in upper-left
  if (stapleMarks) {
    ctx.save();
    ctx.translate(w * 0.095, h * 0.068);
    ctx.rotate(-0.46 + (r() - 0.5) * 0.14);
    const halfSpan = Math.max(7, 11 * s);

    // Subtle oxidized halo & paper indentation
    ctx.strokeStyle = 'rgba(110, 74, 38, 0.24)';
    ctx.lineWidth = Math.max(2.6, 3.6 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-halfSpan, 0);
    ctx.lineTo(halfSpan, 0);
    ctx.stroke();

    // Twin puncture pinholes
    ctx.fillStyle = 'rgba(28, 22, 16, 0.78)';
    for (const px of [-halfSpan, halfSpan]) {
      ctx.beginPath();
      ctx.arc(px, 0, Math.max(1.2, 1.8 * s), 0, Math.PI * 2);
      ctx.fill();
    }

    // Silver-gray staple crown bar + bright top edge highlight
    ctx.strokeStyle = 'rgba(136, 140, 146, 0.82)';
    ctx.lineWidth = Math.max(1.4, 2.0 * s);
    ctx.beginPath();
    ctx.moveTo(-halfSpan, 0);
    ctx.lineTo(halfSpan, 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 236, 240, 0.65)';
    ctx.lineWidth = Math.max(0.6, 0.85 * s);
    ctx.beginPath();
    ctx.moveTo(-halfSpan + 1, -0.6 * s);
    ctx.lineTo(halfSpan - 1, -0.6 * s);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Folded dog-ear corner shading (bottom-right by default)
  if (dogEar > 0.01) {
    const fold = (14 + dogEar * 34) * s;
    const isTop = opts.corner === 'tr';
    const underside = mixHex(opts.paperColor || '#efe6d2', '#fffdf8', 0.38);

    ctx.save();
    if (!isTop) {
      // Soft shadow cast under folded corner
      ctx.fillStyle = 'rgba(28, 19, 10, 0.26)';
      ctx.beginPath();
      ctx.moveTo(w - fold * 1.12, h);
      ctx.lineTo(w, h - fold * 1.12);
      ctx.lineTo(w - fold * 0.92, h - fold * 0.92);
      ctx.closePath();
      ctx.fill();

      // Darken exposed triangle behind missing corner tip
      ctx.fillStyle = 'rgba(32, 22, 14, 0.34)';
      ctx.beginPath();
      ctx.moveTo(w - fold, h);
      ctx.lineTo(w, h);
      ctx.lineTo(w, h - fold);
      ctx.closePath();
      ctx.fill();

      // Folded-back pale corner triangle
      const flapG = ctx.createLinearGradient(w - fold, h - fold, w - fold * 0.2, h - fold * 0.2);
      flapG.addColorStop(0, mixHex(underside, '#bda888', 0.22));
      flapG.addColorStop(0.55, underside);
      flapG.addColorStop(1, mixHex(underside, '#8a7354', 0.25));
      ctx.fillStyle = flapG;
      ctx.beginPath();
      ctx.moveTo(w - fold, h);
      ctx.lineTo(w, h - fold);
      ctx.lineTo(w - fold * 0.86, h - fold * 0.86);
      ctx.closePath();
      ctx.fill();

      // Crisp diagonal crease highlight
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.55)';
      ctx.lineWidth = Math.max(1, 1.3 * s);
      ctx.beginPath();
      ctx.moveTo(w - fold, h);
      ctx.lineTo(w, h - fold);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(28, 19, 10, 0.24)';
      ctx.beginPath();
      ctx.moveTo(w - fold * 1.1, 0);
      ctx.lineTo(w, fold * 1.1);
      ctx.lineTo(w - fold * 0.9, fold * 0.9);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(32, 22, 14, 0.34)';
      ctx.beginPath();
      ctx.moveTo(w - fold, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, fold);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = underside;
      ctx.beginPath();
      ctx.moveTo(w - fold, 0);
      ctx.lineTo(w, fold);
      ctx.lineTo(w - fold * 0.86, fold * 0.86);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Organic Slow Stroke-by-Stroke Pen & Stamp Annotation Engine
// ---------------------------------------------------------------------------

const HIGHLIGHTER_PALETTE = Object.freeze({
  yellow: '#ffe438',
  pink: '#ff70a8',
  green: '#6ce26e',
  blue: '#58c4ff',
});

const GREASE_PENCIL_PALETTE = Object.freeze({
  red: '#9e1318',
  crimson: '#891014',
  white: '#ebe6da',
  yellow: '#cfa628',
  blue: '#22497a',
});

const PEN_PALETTE = Object.freeze({
  navy: '#192c56',
  blue: '#1c3e7a',
  black: '#181716',
  red: '#a61a1e',
});

function formatStampLabel(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  // Preserve Turkish dotted/dotless I casing when Turkish diacritics are present
  if (/[ğşıöüçĞŞİÖÜÇ]/.test(raw)) {
    return raw.toLocaleUpperCase('tr-TR');
  }
  return raw.toUpperCase();
}

function defaultStampColor(label) {
  const upper = label.toUpperCase();
  if (/INNOCENT|VERIFIED|SOLVED|APPROVED|MASUM|DOĞRULANDI|ÇÖZÜLDÜ/.test(upper)) {
    return '#1d6138';
  }
  if (/CLOSED|ARCHIVE|KAPANDI|ARŞİV/.test(upper)) {
    return '#1e3052';
  }
  return '#a8181b';
}

function handEase(p) {
  const t = clamp(p, 0, 1);
  // Organic human stroke tempo: gentle pickup, steady glide, soft settle
  return t * t * (3 - 2 * t) * 0.72 + t * 0.28;
}

function drawRubberStamp(ctx, text, cx, cy, sizeScale, angleRad, progress = 1, seed = 17, colorOverride = null) {
  if (progress <= 0 || !text) return;
  const p = clamp(progress, 0, 1);
  const label = formatStampLabel(text);
  if (!label) return;
  const r = mulberry32(hashSeed(label, seed));
  const inkHex = colorOverride || defaultStampColor(label);

  const fs = Math.max(14, Math.round(28 * sizeScale));
  // Measure text on main ctx to size scratch stamp canvas cleanly
  ctx.save();
  ctx.font = `700 ${fs}px "CaseUI", sans-serif`;
  const tw = ctx.measureText(label).width;
  ctx.restore();

  const boxW = tw + fs * 1.15;
  const boxH = fs * 1.68;
  const pad = Math.ceil(fs * 0.45);
  const sw = Math.max(32, Math.ceil(boxW + pad * 2));
  const sh = Math.max(32, Math.ceil(boxH + pad * 2));

  // Render on an isolated scratch canvas so porous destination-out ink blotching
  // never erases underlying highlighter or pen strokes on overlayCanvas!
  const scratch = makeCanvas(sw, sh, true);
  const sCtx = getCtx(scratch, true);
  sCtx.save();
  sCtx.translate(sw * 0.5, sh * 0.5);

  // Subtle uneven ink-pad density gradient (heavier rim pressure, slightly drier middle)
  const inkGrad = sCtx.createLinearGradient(-boxW * 0.5, -boxH * 0.5, boxW * 0.5, boxH * 0.5);
  inkGrad.addColorStop(0, rgba(inkHex, 0.94));
  inkGrad.addColorStop(0.45, rgba(inkHex, 0.78));
  inkGrad.addColorStop(0.75, rgba(inkHex, 0.92));
  inkGrad.addColorStop(1, rgba(inkHex, 0.84));

  sCtx.strokeStyle = inkGrad;
  sCtx.fillStyle = inkGrad;
  sCtx.lineWidth = Math.max(2.2, fs * 0.125);
  sCtx.strokeRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);
  sCtx.lineWidth = Math.max(1, fs * 0.052);
  sCtx.strokeRect(-boxW * 0.5 + fs * 0.17, -boxH * 0.5 + fs * 0.17, boxW - fs * 0.34, boxH - fs * 0.34);

  sCtx.font = `700 ${fs}px "CaseUI", sans-serif`;
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.fillText(label, 0, 1);

  // Porous rubber-ink pad distress & uneven dry-ink micro-blotches
  sCtx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 64; i++) {
    sCtx.fillStyle = `rgba(0,0,0,${(0.18 + r() * 0.48).toFixed(2)})`;
    sCtx.beginPath();
    sCtx.ellipse(
      (r() - 0.5) * boxW * 1.02,
      (r() - 0.5) * boxH * 1.02,
      (0.5 + r() * 1.8) * sizeScale,
      (0.4 + r() * 1.2) * sizeScale,
      r() * Math.PI,
      0,
      Math.PI * 2
    );
    sCtx.fill();
  }
  sCtx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  const slam = 1 + (1 - smoothstep(0, 0.32, p)) * 0.15;
  ctx.scale(slam, slam);
  ctx.globalAlpha = smoothstep(0, 0.22, p) * 0.88;
  ctx.drawImage(scratch, -sw * 0.5, -sh * 0.5);
  ctx.restore();
}

function strokeProgressivePolyline(ctx, pts, progress) {
  if (pts.length < 2 || progress <= 0) return;
  const p = clamp(progress, 0, 1);
  const segCount = pts.length - 1;
  const exact = p * segCount;
  const full = Math.floor(exact);
  const frac = exact - full;

  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i <= Math.min(full, segCount); i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  if (full < segCount && frac > 1e-4) {
    const a = pts[full];
    const b = pts[full + 1];
    ctx.lineTo(a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac);
  }
  ctx.stroke();
}

function buildWobblySegment(x0, y0, x1, y1, steps, amp, seed) {
  const r = mulberry32(seed);
  const ph1 = r() * Math.PI * 2;
  const ph2 = r() * Math.PI * 2;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const wob =
      Math.sin(u * Math.PI * 2.4 + ph1) * amp * 0.65 +
      Math.sin(u * Math.PI * 7.5 + ph2) * amp * 0.25 +
      (r() - 0.5) * amp * 0.22;
    pts.push([x0 + dx * u + nx * wob, y0 + dy * u + ny * wob]);
  }
  return pts;
}

function strokeWaxPath(ctx, pts, progress, colorHex, width, seed) {
  if (pts.length < 2 || progress <= 0) return;
  const p = clamp(progress, 0, 1);
  const r = mulberry32(seed + 41);
  const segCount = pts.length - 1;
  const exact = p * segCount;
  const full = Math.floor(exact);
  const frac = exact - full;

  // Build progressive point sequence up to current animated head
  const active = [];
  for (let i = 0; i <= Math.min(full, segCount); i++) {
    active.push(pts[i]);
  }
  if (full < segCount && frac > 1e-4) {
    const a = pts[full];
    const b = pts[full + 1];
    active.push([a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac]);
  }
  if (active.length < 2) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Authentic waxy chinagraph pencil: uneven hand pressure, organic entry/exit taper,
  // micro-skip gaps revealing paper grain underneath, and dry outer drag filaments.
  const total = active.length - 1;
  const strands = [
    { off: 0, wMul: 0.62, aMul: 0.78, skipThresh: 0.14 },
    { off: -0.34, wMul: 0.36, aMul: 0.54, skipThresh: 0.28 },
    { off: 0.32, wMul: 0.34, aMul: 0.48, skipThresh: 0.32 },
    { off: 0.62, wMul: 0.20, aMul: 0.28, skipThresh: 0.48 },
  ];

  for (let i = 0; i < total; i++) {
    const [x0, y0] = active[i];
    const [x1, y1] = active[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 0.05) continue;
    const nx = -dy / len;
    const ny = dx / len;

    // Normalized position along full planned stroke for organic double-pass taper
    const u = i / Math.max(1, segCount);
    const entryTaper = smoothstep(0.0, 0.09, u);
    const exitTaper = 1 - smoothstep(0.86, 1.0, u) * 0.58;
    const handPressure = clamp(
      (0.72 + 0.28 * Math.sin(u * Math.PI * 3.7 + seed * 0.13) + 0.14 * Math.cos(u * Math.PI * 9.1 - seed * 0.07)) *
      (0.45 + 0.55 * entryTaper) *
      exitTaper,
      0.24,
      1.12
    );

    // Sub-step long segments so paper tooth micro-skips look crisp even on straight lines
    const subSteps = Math.max(1, Math.min(6, Math.ceil(len / Math.max(3, width * 0.9))));
    for (let sIdx = 0; sIdx < subSteps; sIdx++) {
      const t0 = sIdx / subSteps;
      const t1 = (sIdx + 1) / subSteps;
      const sx0 = x0 + dx * t0;
      const sy0 = y0 + dy * t0;
      const sx1 = x0 + dx * t1;
      const sy1 = y0 + dy * t1;

      for (let st = 0; st < strands.length; st++) {
        const strand = strands[st];
        const grainRoll = r();
        // Micro-skip gap revealing paper tooth underneath when pressure dips
        const effectiveSkip = strand.skipThresh + (1 - handPressure) * 0.24;
        if (grainRoll < effectiveSkip) continue;

        const jitter = (r() - 0.5) * width * 0.24;
        const lat = strand.off * width * (0.75 + handPressure * 0.35) + jitter;
        const alpha = clamp(strand.aMul * handPressure * (0.68 + grainRoll * 0.42), 0.12, 0.88);
        const lw = Math.max(0.8, width * strand.wMul * (0.76 + handPressure * 0.38));

        ctx.strokeStyle = rgba(colorHex, Number(alpha.toFixed(3)));
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(sx0 + nx * lat, sy0 + ny * lat);
        ctx.lineTo(sx1 + nx * (lat + (r() - 0.5) * width * 0.12), sy1 + ny * (lat + (r() - 0.5) * width * 0.12));
        ctx.stroke();
      }
    }

    // Sparse waxy chinagraph crumb specks along higher-pressure areas
    if ((i & 1) === 0 && handPressure > 0.65 && r() < 0.36) {
      ctx.fillStyle = rgba(colorHex, Number((0.36 + r() * 0.30).toFixed(2)));
      ctx.beginPath();
      ctx.arc(
        x0 + (r() - 0.5) * width * 1.45,
        y0 + (r() - 0.5) * width * 1.45,
        width * (0.10 + r() * 0.14),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }
  ctx.restore();
}

function strokeMarkerPath(ctx, pts, progress, colorHex, width, seed) {
  if (pts.length < 2 || progress <= 0) return;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  // Broad alcohol-marker main sweep
  ctx.strokeStyle = rgba(colorHex, 0.92);
  ctx.lineWidth = width;
  strokeProgressivePolyline(ctx, pts, progress);

  // Subtle internal felt chisel fiber streaks
  ctx.strokeStyle = rgba(mixHex(colorHex, '#403d38', 0.35), 0.28);
  ctx.lineWidth = Math.max(1, width * 0.22);
  const shifted = pts.map(([x, y], idx) => [x, y + Math.sin(idx * 0.9 + seed) * width * 0.18]);
  strokeProgressivePolyline(ctx, shifted, progress);
  ctx.restore();
}

function strokePenPath(ctx, pts, progress, colorHex, width) {
  if (pts.length < 2 || progress <= 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = rgba(colorHex, 0.90);
  ctx.lineWidth = width;
  strokeProgressivePolyline(ctx, pts, progress);
  ctx.restore();
}

function resolveAnnotationRect(ann, layout, idx = 0) {
  const { W, H, s = 1, lineRects = [], defaultRect, photoRect, titleRect } = layout;

  if (Array.isArray(ann.box) && ann.box.length === 4) {
    const [bx, by, bw, bh] = ann.box;
    const normalized = Math.max(Math.abs(bx), Math.abs(by), Math.abs(bw), Math.abs(bh)) <= 1.5;
    return normalized
      ? { x: bx * W, y: by * H, w: bw * W, h: bh * H }
      : { x: bx, y: by, w: bw, h: bh };
  }

  if (ann.targetLine !== null && ann.targetLine !== undefined) {
    if (Number.isInteger(ann.targetLine) && lineRects[ann.targetLine]) {
      return { ...lineRects[ann.targetLine] };
    }
    if (typeof ann.targetLine === 'string' && ann.targetLine.trim()) {
      const needle = ann.targetLine.trim().toLowerCase();
      if (needle === 'photo' && photoRect) return { ...photoRect };
      if ((needle === 'title' || needle === 'headline') && titleRect) return { ...titleRect };
      const match = lineRects.find((lr) => lr.text && lr.text.toLowerCase().includes(needle));
      if (match) return { ...match };
    }
  }

  if (defaultRect) {
    const yShift = (idx % 3) * (10 * s);
    return { x: defaultRect.x, y: clamp(defaultRect.y + yShift, H * 0.08, H * 0.82), w: defaultRect.w, h: defaultRect.h };
  }

  return { x: W * 0.14, y: H * (0.42 + (idx % 3) * 0.11), w: W * 0.70, h: Math.max(18 * s, H * 0.07) };
}

function drawHighlighterStroke(ctx, rect, progress, colorHex, s, seed) {
  const p = handEase(progress);
  if (p <= 0) return;
  const r = mulberry32(seed + 11);
  const sw = rect.w * p;
  const slant = Math.min(rect.h * 0.24, 5 * s);
  const steps = 18;

  ctx.save();
  const topPts = [];
  const botPts = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = rect.x + sw * u;
    const wob = Math.sin(u * Math.PI * 3.1 + seed) * 1.4 * s + (r() - 0.5) * 0.9 * s;
    topPts.push([x + slant * 0.5, rect.y + wob]);
    botPts.push([x - slant * 0.5, rect.y + rect.h + wob]);
  }

  const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  grad.addColorStop(0, rgba(colorHex, 0.36));
  grad.addColorStop(0.5, rgba(colorHex, 0.48));
  grad.addColorStop(1, rgba(colorHex, 0.34));
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(topPts[0][0], topPts[0][1]);
  for (let i = 1; i < topPts.length; i++) ctx.lineTo(topPts[i][0], topPts[i][1]);
  for (let i = botPts.length - 1; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
  ctx.closePath();
  ctx.fill();

  // Felt chisel-tip ink pooling at stroke start & active nib tip
  ctx.fillStyle = rgba(colorHex, 0.24);
  ctx.beginPath();
  ctx.moveTo(rect.x + slant * 0.5, rect.y);
  ctx.lineTo(rect.x + slant * 0.5 + 3.2 * s, rect.y);
  ctx.lineTo(rect.x - slant * 0.5 + 3.2 * s, rect.y + rect.h);
  ctx.lineTo(rect.x - slant * 0.5, rect.y + rect.h);
  ctx.closePath();
  ctx.fill();

  if (sw > 6 * s) {
    ctx.beginPath();
    ctx.moveTo(rect.x + sw + slant * 0.5 - 3 * s, rect.y);
    ctx.lineTo(rect.x + sw + slant * 0.5, rect.y);
    ctx.lineTo(rect.x + sw - slant * 0.5, rect.y + rect.h);
    ctx.lineTo(rect.x + sw - slant * 0.5 - 3 * s, rect.y + rect.h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSingleAnnotation(ctx, ann, progress, layout, idx = 0) {
  if (progress <= 0) return;
  const { W, H, s = 1, seed = 407 } = layout;
  const type = ann.type || 'highlighter';
  const shape = ann.shape || (type === 'stamp' ? 'stamp' : type === 'black_marker' ? 'redact' : 'highlight');
  const annSeed = hashSeed(ann.id || `${type}:${shape}:${idx}`, seed + idx * 37);
  const r = mulberry32(annSeed);
  const rect = resolveAnnotationRect(ann, layout, idx);
  const p = clamp(progress, 0, 1);

  // Stamp tool
  if (type === 'stamp' || shape === 'stamp') {
    const label = ann.text || 'CONFIDENTIAL';
    const cx = ann.box ? rect.x + rect.w * 0.5 : W * (0.64 + (r() - 0.5) * 0.10);
    const cy = ann.box ? rect.y + rect.h * 0.5 : H * (0.74 + (r() - 0.5) * 0.08);
    const angle = -0.19 + (r() - 0.5) * 0.14;
    const stampCol = ann.color ? (PEN_PALETTE[ann.color] || GREASE_PENCIL_PALETTE[ann.color] || ann.color) : null;
    drawRubberStamp(ctx, label, cx, cy, s, angle, p, annSeed, stampCol);
    return;
  }

  // Highlighter tool
  if (type === 'highlighter' && (shape === 'highlight' || shape === 'underline')) {
    const colKey = String(ann.color || 'yellow').toLowerCase();
    const hex = HIGHLIGHTER_PALETTE[colKey] || (colKey.startsWith('#') ? colKey : HIGHLIGHTER_PALETTE.yellow);
    const hRect = shape === 'underline'
      ? { x: rect.x, y: rect.y + rect.h * 0.68, w: rect.w, h: Math.max(5 * s, rect.h * 0.34) }
      : rect;
    drawHighlighterStroke(ctx, hRect, p, hex, s, annSeed);
    return;
  }

  // Resolve ink color & stroke engine for grease_pencil / black_marker / pen
  const rawCol = String(ann.color || '').toLowerCase();
  let hex;
  let width;
  let drawStroke;
  if (type === 'grease_pencil') {
    hex = GREASE_PENCIL_PALETTE[rawCol] || (rawCol.startsWith('#') ? rawCol : GREASE_PENCIL_PALETTE.red);
    width = Math.max(2.6, 4.4 * s);
    drawStroke = (pts, segP, subSeed = annSeed) => strokeWaxPath(ctx, pts, segP, hex, width, subSeed);
  } else if (type === 'black_marker') {
    hex = rawCol.startsWith('#') ? rawCol : '#141312';
    width = Math.max(4.5, 9.0 * s);
    drawStroke = (pts, segP, subSeed = annSeed) => strokeMarkerPath(ctx, pts, segP, hex, width, subSeed);
  } else {
    // 'pen' (or fallback)
    hex = PEN_PALETTE[rawCol] || (rawCol.startsWith('#') ? rawCol : PEN_PALETTE.navy);
    width = Math.max(1.4, 2.2 * s);
    drawStroke = (pts, segP) => strokePenPath(ctx, pts, segP, hex, width);
  }

  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.5;
  const rx = Math.max(14 * s, rect.w * 0.56);
  const ry = Math.max(12 * s, rect.h * 0.72);

  switch (shape) {
    case 'circle': {
      // Organic hand-drawn chinagraph loop with subtle double-pass overlap & drift
      const totalPts = 84;
      const pts = [];
      const startAng = -Math.PI * 0.68 + (r() - 0.5) * 0.36;
      const sweep = Math.PI * (2.28 + r() * 0.18);
      const driftX = (r() - 0.5) * rx * 0.14;
      const driftY = (r() - 0.5) * ry * 0.14;
      for (let i = 0; i <= totalPts; i++) {
        const u = i / totalPts;
        const ang = startAng + u * sweep;
        const radialExpand = 1 + (u - 0.5) * 0.08 + Math.sin(u * 9.5 + annSeed) * 0.048 + (r() - 0.5) * 0.026;
        const cxShift = cx + driftX * Math.max(0, u - 0.72) * 2.2;
        const cyShift = cy + driftY * Math.max(0, u - 0.72) * 2.2;
        pts.push([cxShift + Math.cos(ang) * rx * radialExpand, cyShift + Math.sin(ang) * ry * radialExpand]);
      }
      drawStroke(pts, handEase(p), annSeed);
      break;
    }

    case 'cross': {
      const halfW = Math.max(14 * s, rect.w * 0.44);
      const halfH = Math.max(14 * s, rect.h * 0.52);
      const s1 = buildWobblySegment(cx - halfW, cy - halfH, cx + halfW, cy + halfH, 24, 2.8 * s, annSeed + 1);
      const s2 = buildWobblySegment(cx + halfW, cy - halfH, cx - halfW, cy + halfH, 24, 2.8 * s, annSeed + 2);
      const p1 = handEase(clamp(p / 0.46, 0, 1));
      const p2 = handEase(clamp((p - 0.54) / 0.46, 0, 1));
      if (p1 > 0) drawStroke(s1, p1, annSeed + 1);
      if (p2 > 0) drawStroke(s2, p2, annSeed + 2);
      break;
    }

    case 'redact': {
      const barH = Math.max(12 * s, rect.h * 1.06);
      const barP = handEase(p);
      const passCount = barH > 26 * s ? 2 : 1;
      for (let k = 0; k < passCount; k++) {
        const yPass = passCount === 1 ? cy : rect.y + barH * (0.28 + k * 0.44);
        const passP = passCount === 1
          ? barP
          : clamp((barP - k * 0.44) / 0.56, 0, 1);
        if (passP <= 0) continue;
        const pts = buildWobblySegment(rect.x - 3 * s, yPass, rect.x + rect.w + 3 * s, yPass, 26, 1.3 * s, annSeed + k * 13);
        strokeMarkerPath(ctx, pts, passP, hex, passCount === 1 ? barH : barH * 0.62, annSeed + k * 13);
      }
      break;
    }

    case 'strikeout': {
      const isTall = rect.h > rect.w * 0.45;
      const x0 = rect.x - 4 * s;
      const x1 = rect.x + rect.w + 4 * s;
      const y0 = isTall ? rect.y + rect.h * 0.85 : cy + 2.5 * s;
      const y1 = isTall ? rect.y + rect.h * 0.15 : cy - 2.5 * s;
      const pts = buildWobblySegment(x0, y0, x1, y1, 28, 2.6 * s, annSeed + 7);
      drawStroke(pts, handEase(p), annSeed + 7);
      break;
    }

    case 'underline': {
      const yLine = rect.y + rect.h + 2.5 * s;
      const s1 = buildWobblySegment(rect.x - 2 * s, yLine, rect.x + rect.w + 2 * s, yLine - 1 * s, 28, 1.9 * s, annSeed + 3);
      const p1 = handEase(clamp(p / 0.72, 0, 1));
      drawStroke(s1, p1, annSeed + 3);
      if (p > 0.76 && rect.w > 70 * s) {
        const p2 = handEase(clamp((p - 0.76) / 0.24, 0, 1));
        const s2 = buildWobblySegment(rect.x + rect.w * 0.08, yLine + 4.2 * s, rect.x + rect.w * 0.88, yLine + 3.2 * s, 20, 1.4 * s, annSeed + 4);
        drawStroke(s2, p2, annSeed + 4);
      }
      break;
    }

    case 'bracket': {
      const leftSide = rect.x > W * 0.16;
      const bx = leftSide ? rect.x - 8 * s : rect.x + rect.w + 8 * s;
      const dir = leftSide ? 1 : -1;
      const arm = 8 * s;
      const pts = [
        [bx + dir * arm, rect.y - 2 * s],
        [bx + dir * 1.5 * s, rect.y],
        ...buildWobblySegment(bx, rect.y + 2 * s, bx, rect.y + rect.h - 2 * s, 16, 1.4 * s, annSeed + 5),
        [bx + dir * 1.5 * s, rect.y + rect.h],
        [bx + dir * arm, rect.y + rect.h + 2 * s],
      ];
      drawStroke(pts, handEase(p), annSeed + 5);
      break;
    }

    case 'arrow': {
      // Curved shaft pointing into the target from the margin
      const fromRight = cx > W * 0.5;
      const sx = clamp(fromRight ? rect.x + rect.w + 38 * s : rect.x - 38 * s, 14 * s, W - 14 * s);
      const sy = clamp(cy - 26 * s, 18 * s, H - 18 * s);
      const ex = fromRight ? rect.x + rect.w * 0.82 : rect.x + rect.w * 0.18;
      const ey = cy;
      const ctrlX = (sx + ex) * 0.5;
      const ctrlY = Math.min(sy, ey) - 16 * s;
      const shaftPts = [];
      for (let i = 0; i <= 26; i++) {
        const u = i / 26;
        const iu = 1 - u;
        const x = iu * iu * sx + 2 * iu * u * ctrlX + u * u * ex;
        const y = iu * iu * sy + 2 * iu * u * ctrlY + u * u * ey;
        shaftPts.push([x, y]);
      }
      const pShaft = handEase(clamp(p / 0.68, 0, 1));
      drawStroke(shaftPts, pShaft, annSeed + 9);

      if (p > 0.68) {
        const last = shaftPts[shaftPts.length - 1];
        const prev = shaftPts[shaftPts.length - 3];
        const ang = Math.atan2(last[1] - prev[1], last[0] - prev[0]);
        const headLen = Math.max(10 * s, width * 3.4);
        const w1 = [last[0] - Math.cos(ang - 0.55) * headLen, last[1] - Math.sin(ang - 0.55) * headLen];
        const w2 = [last[0] - Math.cos(ang + 0.55) * headLen, last[1] - Math.sin(ang + 0.55) * headLen];
        const pH1 = handEase(clamp((p - 0.68) / 0.16, 0, 1));
        const pH2 = handEase(clamp((p - 0.84) / 0.16, 0, 1));
        drawStroke([last, w1], pH1, annSeed + 10);
        if (pH2 > 0) drawStroke([last, w2], pH2, annSeed + 11);
      }
      break;
    }

    case 'question': {
      const qR = Math.max(14 * s, Math.min(rect.w, rect.h) * 0.42);
      const curvePts = [];
      for (let i = 0; i <= 28; i++) {
        const u = i / 28;
        if (u < 0.72) {
          const a = Math.PI * 1.12 + (u / 0.72) * Math.PI * 1.38;
          curvePts.push([cx + Math.cos(a) * qR * 0.75, cy - qR * 0.45 + Math.sin(a) * qR * 0.68]);
        } else {
          const v = (u - 0.72) / 0.28;
          curvePts.push([cx + (1 - v) * qR * 0.14, cy + qR * 0.18 + v * qR * 0.52]);
        }
      }
      const pCurve = handEase(clamp(p / 0.82, 0, 1));
      drawStroke(curvePts, pCurve, annSeed + 12);
      if (p > 0.84) {
        const dotP = clamp((p - 0.84) / 0.16, 0, 1);
        ctx.save();
        ctx.fillStyle = rgba(hex, 0.90 * dotP);
        ctx.beginPath();
        ctx.arc(cx, cy + qR * 1.05, Math.max(2.2, width * 0.65), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'margin_note': {
      const noteText = String(ann.text || 'CHECK!').trim();
      if (!noteText) break;
      const fs = Math.max(12, Math.round(18 * s));
      const tilt = -0.05 + (r() - 0.5) * 0.08;
      const nx = ann.box ? rect.x : clamp(rect.x + rect.w * 0.55, W * 0.08, W * 0.68);
      const ny = ann.box ? rect.y : clamp(rect.y - 6 * s, H * 0.08, H * 0.85);
      const maxW = Math.max(90 * s, ann.box ? rect.w : W - nx - 14 * s);

      ctx.save();
      ctx.translate(nx, ny);
      ctx.rotate(tilt);
      ctx.font = `400 ${fs}px "CaseHand", cursive`;
      ctx.fillStyle = rgba(hex, 0.92);
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      const lines = wrapText(ctx, noteText, maxW);
      const lineH = fs * 1.22;
      const totalChars = Math.max(1, lines.reduce((acc, l) => acc + l.length, 0));
      let remaining = Math.ceil(handEase(p) * totalChars);

      for (let i = 0; i < lines.length && i < 4 && remaining > 0; i++) {
        const seg = lines[i].slice(0, remaining);
        ctx.fillText(seg, 0, i * lineH);
        remaining -= lines[i].length;
      }
      ctx.restore();
      break;
    }

    case 'highlight':
    default: {
      drawHighlighterStroke(ctx, rect, p, hex, s, annSeed);
      break;
    }
  }
}

/**
 * Renders an array of CaseFile v2.0 `ev.annotations[]` progressively onto a Canvas 2D
 * context at timeline timestamp `time` (seconds) with organic slow hand-wobble stroke physics.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array<object>} annotations
 * @param {number} time
 * @param {{ W?: number, H?: number, width?: number, height?: number, s?: number, lineRects?: Array<object>, defaultRect?: object, photoRect?: object, titleRect?: object, seed?: number }} [layout]
 * @returns {number} Number of active annotations drawn at `time`
 */
export function drawAnnotations(ctx, annotations, time, layout = {}) {
  if (!ctx || !Array.isArray(annotations) || annotations.length === 0) return 0;
  const W = layout.W ?? layout.width ?? ctx.canvas?.width ?? 512;
  const H = layout.H ?? layout.height ?? ctx.canvas?.height ?? 512;
  const s = layout.s ?? Math.min(W, H) / 460;
  const resolvedLayout = { ...layout, W, H, s };
  const t = Number(time) || 0;
  let activeCount = 0;

  for (let i = 0; i < annotations.length; i++) {
    const ann = annotations[i];
    if (!ann || typeof ann !== 'object') continue;
    const startAt = Number(ann.startAt) || 0;
    const dur = Math.max(0.05, Number(ann.duration) || 0.8);
    if (t < startAt) continue;
    const p = clamp((t - startAt) / dur, 0, 1);
    if (p <= 0) continue;
    drawSingleAnnotation(ctx, ann, p, resolvedLayout, i);
    activeCount += 1;
  }
  return activeCount;
}

function createAnnotationOverlay(opts, layout, legacyDrawers = {}) {
  const { W, H } = layout;
  const overlayCanvas = makeCanvas(W, H, true);
  const oCtx = getCtx(overlayCanvas, true);
  const annotations = Array.isArray(opts.annotations) ? opts.annotations : [];

  let legacyHighlightP = 0;
  let legacyCircleP = 0;
  let legacyStampP = 0;
  let legacyRouteP = opts.animateRoute ? 0 : 0;
  let manualHighlight = false;
  let manualCircle = false;
  let manualStamp = false;
  let manualRoute = false;
  let currentTime = -1;
  let lastKey = '';

  const stampText = opts.stampText || 'CONFIDENTIAL';

  const drawAll = () => {
    oCtx.clearRect(0, 0, W, H);
    if (legacyHighlightP > 0 && typeof legacyDrawers.drawHighlight === 'function') {
      legacyDrawers.drawHighlight(oCtx, legacyHighlightP);
    }
    if (legacyRouteP > 0 && typeof legacyDrawers.drawRoute === 'function') {
      legacyDrawers.drawRoute(oCtx, legacyRouteP);
    }
    if (legacyCircleP > 0) {
      if (typeof legacyDrawers.drawCircle === 'function') {
        legacyDrawers.drawCircle(oCtx, legacyCircleP);
      } else {
        drawSingleAnnotation(oCtx, { type: 'grease_pencil', shape: 'circle', color: 'red' }, legacyCircleP, layout, 91);
      }
    }
    if (legacyStampP > 0 && stampText) {
      if (typeof legacyDrawers.drawStamp === 'function') {
        legacyDrawers.drawStamp(oCtx, legacyStampP);
      } else {
        drawRubberStamp(
          oCtx,
          stampText,
          W * (opts.stampX ?? 0.67),
          H * (opts.stampY ?? 0.78),
          layout.s,
          opts.stampAngle ?? -0.20,
          legacyStampP,
          (layout.seed ?? 407) + 31
        );
      }
    }
    if (currentTime >= 0 && annotations.length > 0) {
      drawAnnotations(oCtx, annotations, currentTime, layout);
    }
  };

  const computeKey = () => {
    const annParts = annotations.map((ann) => {
      if (currentTime < 0) return '0';
      const startAt = Number(ann.startAt) || 0;
      const dur = Math.max(0.05, Number(ann.duration) || 0.8);
      return String(Math.round(clamp((currentTime - startAt) / dur, 0, 1) * 240));
    });
    return `${Math.round(legacyHighlightP * 200)}:${Math.round(legacyCircleP * 200)}:${Math.round(legacyStampP * 120)}:${Math.round(legacyRouteP * 200)}|${annParts.join(',')}`;
  };

  const updateAnnotations = (time) => {
    const t = Number(time);
    if (!Number.isFinite(t)) return false;
    currentTime = t;

    if (!manualHighlight && opts.highlightAt != null) {
      legacyHighlightP = clamp((t - opts.highlightAt) / Math.max(0.05, opts.highlightDur ?? 1.0), 0, 1);
    }
    if (!manualCircle && opts.circleAt != null) {
      legacyCircleP = clamp((t - opts.circleAt) / Math.max(0.05, opts.circleDur ?? 0.9), 0, 1);
    }
    if (!manualStamp && opts.stampAt != null) {
      legacyStampP = clamp((t - opts.stampAt) / 0.22, 0, 1);
    }
    if (!manualRoute && opts.animateRoute && opts.highlightAt != null) {
      legacyRouteP = clamp((t - opts.highlightAt) / Math.max(0.05, opts.highlightDur ?? 1.0), 0, 1);
    }

    const key = computeKey();
    if (key === lastKey) return false;
    lastKey = key;
    drawAll();
    return true;
  };

  const updateHighlight = (progress) => {
    manualHighlight = true;
    const next = clamp(Number(progress) || 0, 0, 1);
    if (Math.abs(next - legacyHighlightP) < 1e-4) return false;
    legacyHighlightP = next;
    lastKey = computeKey();
    drawAll();
    return true;
  };

  const updateCircle = (progress) => {
    manualCircle = true;
    const next = clamp(Number(progress) || 0, 0, 1);
    if (Math.abs(next - legacyCircleP) < 1e-4) return false;
    legacyCircleP = next;
    lastKey = computeKey();
    drawAll();
    return true;
  };

  const updateStamp = (progress) => {
    manualStamp = true;
    const next = clamp(Number(progress) || 0, 0, 1);
    if (Math.abs(next - legacyStampP) < 1e-4) return false;
    legacyStampP = next;
    lastKey = computeKey();
    drawAll();
    return true;
  };

  const updateRoute = (progress) => {
    manualRoute = true;
    const next = clamp(Number(progress) || 0, 0, 1);
    if (Math.abs(next - legacyRouteP) < 1e-4) return false;
    legacyRouteP = next;
    lastKey = computeKey();
    drawAll();
    return true;
  };

  const clearOverlay = () => {
    legacyHighlightP = 0;
    legacyCircleP = 0;
    legacyStampP = 0;
    legacyRouteP = 0;
    lastKey = '';
    oCtx.clearRect(0, 0, W, H);
  };

  return {
    overlayCanvas,
    updateAnnotations,
    updateHighlight,
    updateCircle,
    updateStamp,
    updateRoute,
    clearOverlay,
  };
}

// ---------------------------------------------------------------------------
// Evidence Print Factories (All 10 CaseFile v2.0 Types)
// ---------------------------------------------------------------------------

/**
 * Prints a physical Manila Dossier Folder (outer buff kraft cover + inner pocket + index tab).
 * @param {object} [opts]
 */
export function printManilaFolder(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 2.8, 2.1, 220);
  const seed = hashSeed(o.id || o.docket || o.title || 'folder', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = W / 560;

  const coverCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(coverCanvas, true);
  const tabH = Math.round(H * 0.11);
  const bodyY = tabH * 0.78;

  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(4 * s, bodyY);
  ctx.lineTo(W * 0.56, bodyY);
  ctx.quadraticCurveTo(W * 0.585, 2 * s, W * 0.61, 2 * s);
  ctx.lineTo(W * 0.91, 2 * s);
  ctx.quadraticCurveTo(W * 0.94, 2 * s, W * 0.96, bodyY);
  ctx.lineTo(W - 3 * s, bodyY);
  ctx.lineTo(W - 3 * s, H - 3 * s);
  ctx.lineTo(4 * s, H - 3 * s);
  ctx.closePath();
  ctx.clip();

  const folderBase = o.folderColor || '#d6b67d';
  paintPaperSubstrate(ctx, W, H, {
    baseColor: folderBase,
    seed,
    mottle: 0.075,
    grain: 0.04,
    fibres: 1.5,
    specks: 1.2,
    vignette: 0.10,
  });

  // Left spine fold crease
  const spineGrad = ctx.createLinearGradient(0, 0, 26 * s, 0);
  spineGrad.addColorStop(0, 'rgba(62, 38, 16, 0.36)');
  spineGrad.addColorStop(0.45, 'rgba(255, 240, 205, 0.18)');
  spineGrad.addColorStop(1, 'rgba(62, 38, 16, 0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 26 * s, H);

  // Subtle coffee ring / handling smudge when no explicit wear disables it
  if (!o.wear) {
    ctx.strokeStyle = 'rgba(92, 56, 26, 0.13)';
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.ellipse(W * 0.78, H * 0.77, 46 * s, 43 * s, 0.2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Index tab text
  ctx.fillStyle = '#25190d';
  ctx.font = `700 ${Math.max(10, Math.round(14 * s))}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatStampLabel(o.tabLabel || o.docket || 'FILE #407'), W * 0.76, tabH * 0.44);

  // Front printed dossier label frame
  const boxX = W * 0.14;
  const boxY = H * 0.26;
  const boxW = W * 0.72;
  const boxH = H * 0.46;
  ctx.fillStyle = 'rgba(244, 236, 214, 0.64)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = '#3a2917';
  ctx.lineWidth = 1.6 * s;
  ctx.strokeRect(boxX, boxY, boxW, boxH);
  ctx.lineWidth = 0.8 * s;
  ctx.strokeRect(boxX + 4 * s, boxY + 4 * s, boxW - 8 * s, boxH - 8 * s);

  ctx.fillStyle = '#22170d';
  ctx.font = `700 ${Math.max(11, Math.round(15 * s))}px "CaseUI", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(formatStampLabel(o.header || 'INVESTIGATION DOSSIER'), boxX + 16 * s, boxY + 14 * s);

  ctx.font = `400 ${Math.max(11, Math.round(14 * s))}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#3d2c1b';
  ctx.fillText(`REF: ${o.docket || 'CF-1994-07'}`, boxX + 16 * s, boxY + 38 * s);

  ctx.strokeStyle = 'rgba(58, 41, 23, 0.45)';
  ctx.beginPath();
  ctx.moveTo(boxX + 14 * s, boxY + 62 * s);
  ctx.lineTo(boxX + boxW - 14 * s, boxY + 62 * s);
  ctx.stroke();

  ctx.fillStyle = '#18110a';
  const titleFont = Math.max(13, Math.round(20 * s));
  ctx.font = `400 ${titleFont}px "CaseTypewriter", monospace`;
  const titleLines = wrapText(ctx, o.title || 'CASE ARCHIVE', boxW - 32 * s);
  drawWrappedLines(ctx, titleLines, boxX + 16 * s, boxY + 74 * s, titleFont * 1.28, 3);

  if (o.subtitle) {
    const subFont = Math.max(10, Math.round(13 * s));
    ctx.font = `400 ${subFont}px "CaseHand", cursive`;
    ctx.fillStyle = '#4a3520';
    const subLines = wrapText(ctx, o.subtitle, boxW - 32 * s);
    drawWrappedLines(ctx, subLines, boxX + 16 * s, boxY + boxH - 46 * s, subFont * 1.2, 2);
  }

  // Static cover stamp when no animated stampAt is scheduled
  if ((o.stampText || o.classification) && o.stampAt == null) {
    drawRubberStamp(ctx, o.stampText || o.classification, W * 0.70, H * 0.76, s * 0.85, -0.18 + (r() - 0.5) * 0.08, 1, seed);
  }

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: folderBase });
  }
  ctx.restore();

  // Inner pocket leaf (for hinged 2-leaf folder opening)
  const pocketCanvas = makeCanvas(W, H, true);
  const pCtx = getCtx(pocketCanvas, true);
  pCtx.save();
  pCtx.beginPath();
  pCtx.rect(3 * s, bodyY, W - 6 * s, H - bodyY - 3 * s);
  pCtx.clip();

  paintPaperSubstrate(pCtx, W, H, {
    baseColor: mixHex(folderBase, '#f1dec0', 0.24),
    seed: seed + 17,
    mottle: 0.065,
    grain: 0.036,
    fibres: 1.3,
    specks: 1.0,
    vignette: 0.09,
  });

  const sheetX = W * 0.09;
  const sheetY = bodyY + H * 0.08;
  const sheetW = W * 0.82;
  const sheetH = H * 0.52;
  pCtx.fillStyle = 'rgba(20, 12, 6, 0.24)';
  pCtx.fillRect(sheetX + 3 * s, sheetY + 3 * s, sheetW, sheetH);
  pCtx.fillStyle = '#efe7d2';
  pCtx.fillRect(sheetX, sheetY, sheetW, sheetH);

  pCtx.fillStyle = '#24201b';
  const noteFs = Math.max(10, Math.round(13 * s));
  pCtx.font = `400 ${noteFs}px "CaseTypewriter", monospace`;
  const innerBody = o.notes || o.body || (Array.isArray(o.lines) ? o.lines.join('\n') : 'Chain-of-custody enclosure verified.');
  const innerLines = wrapText(pCtx, innerBody, sheetW - 28 * s);
  drawWrappedLines(pCtx, innerLines, sheetX + 14 * s, sheetY + 18 * s, noteFs * 1.35, 7);

  pCtx.fillStyle = mixHex(folderBase, '#ebd2a8', 0.10);
  pCtx.beginPath();
  pCtx.moveTo(0, H * 0.44);
  pCtx.lineTo(W, H * 0.54);
  pCtx.lineTo(W, H);
  pCtx.lineTo(0, H);
  pCtx.closePath();
  pCtx.fill();
  pCtx.strokeStyle = 'rgba(255, 244, 222, 0.42)';
  pCtx.lineWidth = 1.4 * s;
  pCtx.beginPath();
  pCtx.moveTo(0, H * 0.44 + 1.5 * s);
  pCtx.lineTo(W, H * 0.54 + 1.5 * s);
  pCtx.stroke();
  pCtx.strokeStyle = 'rgba(64, 42, 18, 0.30)';
  pCtx.lineWidth = 1.2 * s;
  pCtx.beginPath();
  pCtx.moveTo(0, H * 0.44);
  pCtx.lineTo(W, H * 0.54);
  pCtx.stroke();
  pCtx.restore();

  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    titleRect: { x: boxX + 12 * s, y: boxY + 70 * s, w: boxW - 24 * s, h: titleFont * 1.6 },
    defaultRect: { x: boxX + 12 * s, y: boxY + 70 * s, w: boxW - 24 * s, h: titleFont * 1.6 },
  });

  _emitPrint(t0, W, H, 'printManilaFolder');
  return {
    canvas: coverCanvas,
    baseCanvas: coverCanvas,
    coverCanvas,
    pocketCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints an aged typewriter dossier document with wear imperfections and live
 * progressive highlighter, pen, marker, grease pencil & rubber stamp overlays.
 * @param {object} [opts]
 */
export function printTypedDocument(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 2.2, 2.85, 240);
  const seed = hashSeed(o.id || o.title || 'typed_document', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = W / 460;

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  const paperBase = o.paperColor || '#f2ebd9';

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.05,
    grain: 0.032,
    fibres: 0.85,
    specks: 0.9,
    vignette: 0.14,
  });

  // Default subtle midpoint fold crease if no explicit wear.creaseCount is provided
  if (!o.wear || o.wear.creaseCount === undefined) {
    const crease = ctx.createLinearGradient(0, H * 0.49, 0, H * 0.515);
    crease.addColorStop(0, 'rgba(65, 48, 28, 0)');
    crease.addColorStop(0.45, 'rgba(65, 48, 28, 0.12)');
    crease.addColorStop(0.55, 'rgba(255, 252, 242, 0.25)');
    crease.addColorStop(1, 'rgba(65, 48, 28, 0)');
    ctx.fillStyle = crease;
    ctx.fillRect(0, H * 0.49, W, H * 0.025);
  }

  const padX = Math.round(W * 0.095);
  const usableW = W - padX * 2;
  let y = Math.round(H * 0.08);

  // Header classification & agency title
  ctx.fillStyle = '#221f1c';
  const hdrFs = Math.max(10, Math.round(13 * s));
  ctx.font = `700 ${hdrFs}px "CaseUI", sans-serif`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(formatStampLabel(o.agency || o.header || 'MUNICIPAL CRIMINAL INVESTIGATION BUREAU'), padX, y);

  ctx.font = `400 ${Math.max(9, Math.round(11 * s))}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(String(o.docket || o.caseNo || 'CASE #407-B'), W - padX, y + 1 * s);
  y += hdrFs * 1.9;

  // Double horizontal header rule
  ctx.strokeStyle = '#2c2721';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(W - padX, y);
  ctx.stroke();
  ctx.lineWidth = 0.7 * s;
  ctx.beginPath();
  ctx.moveTo(padX, y + 3.5 * s);
  ctx.lineTo(W - padX, y + 3.5 * s);
  ctx.stroke();
  y += 14 * s;

  // Metadata lines (DATE / SUBJECT)
  const metaFs = Math.max(9, Math.round(12 * s));
  ctx.font = `400 ${metaFs}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'left';
  const metaEntries = [
    `DATE:    ${o.date || '14 NOV 1994'}`,
    `SUBJECT: ${o.title || o.subject || 'INCIDENT DEPOSITION'}`,
  ];
  const titleY0 = y + metaFs * 1.4;
  for (const mLine of metaEntries) {
    const wrapped = wrapText(ctx, mLine, usableW);
    for (const wl of wrapped) {
      ctx.fillText(wl, padX, y);
      y += metaFs * 1.4;
    }
  }
  const titleRect = { x: padX, y: titleY0, w: usableW, h: metaFs * 1.4 };
  y += 10 * s;

  // Body paragraphs + track bounding boxes for highlighter & v2 annotations
  const bodyFs = Math.max(10, Math.round(13.5 * s));
  const lineH = bodyFs * 1.56;
  ctx.font = `400 ${bodyFs}px "CaseTypewriter", monospace`;
  const bodyText =
    o.body ||
    (Array.isArray(o.paragraphs) && o.paragraphs.length ? o.paragraphs.join('\n\n') : '') ||
    (Array.isArray(o.lines) && o.lines.length ? o.lines.join('\n') : '') ||
    'At 03:14 hours, freight dispatch logged an unscheduled halt at North Junction. Witness testimony confirms a locked satchel was transferred prior to departure.';
  const bodyLines = wrapText(ctx, bodyText, usableW);

  const lineRects = [];
  const maxBodyY = H * 0.83;
  for (let i = 0; i < bodyLines.length && y + lineH < maxBodyY; i++) {
    const line = bodyLines[i];
    if (line.length > 0) {
      ctx.fillStyle = r() < 0.25 ? '#2d2823' : '#1d1a16';
      ctx.fillText(line, padX, y);
      const lw = ctx.measureText(line).width;
      lineRects.push({
        text: line,
        x: padX - 2 * s,
        y: y - 1.5 * s,
        w: lw + 5 * s,
        h: bodyFs * 1.24,
      });
    }
    y += lineH;
  }

  // Footer signature line
  ctx.strokeStyle = 'rgba(40, 34, 28, 0.55)';
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.moveTo(padX, H * 0.89);
  ctx.lineTo(padX + usableW * 0.48, H * 0.89);
  ctx.stroke();

  if (o.signature || o.author) {
    ctx.fillStyle = '#1d2842';
    ctx.font = `400 ${Math.max(12, Math.round(18 * s))}px "CaseHand", cursive`;
    ctx.fillText(o.signature || o.author, padX + 8 * s, H * 0.845);
  }

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: paperBase });
  }

  // Determine legacy highlight target lines
  let targetRects = [];
  if (Array.isArray(o.highlightLines) && o.highlightLines.length > 0) {
    targetRects = o.highlightLines.map((idx) => lineRects[idx]).filter(Boolean);
  } else if (typeof o.highlightText === 'string' && o.highlightText.trim()) {
    const needle = o.highlightText.trim().toLowerCase();
    targetRects = lineRects.filter((lr) => lr.text.toLowerCase().includes(needle));
  }
  if (targetRects.length === 0 && lineRects.length > 0) {
    const mid = Math.min(lineRects.length - 1, Math.max(0, Math.floor(lineRects.length * 0.45)));
    targetRects = lineRects.slice(mid, Math.min(lineRects.length, mid + 2));
  }

  const hlColor = HIGHLIGHTER_PALETTE[String(o.highlightColor || 'yellow').toLowerCase()] || HIGHLIGHTER_PALETTE.yellow;
  const overlay = createAnnotationOverlay(
    o,
    {
      W,
      H,
      s,
      seed,
      lineRects,
      titleRect,
      defaultRect: targetRects[0] || { x: padX, y: H * 0.46, w: usableW * 0.85, h: bodyFs * 1.3 },
    },
    {
      drawHighlight: (oCtx, prog) => {
        const total = targetRects.length;
        if (total === 0) return;
        const scaled = prog * total;
        for (let i = 0; i < total; i++) {
          const segP = clamp(scaled - i, 0, 1);
          if (segP <= 0) break;
          drawHighlighterStroke(oCtx, targetRects[i], segP, hlColor, s, seed + i * 19);
        }
      },
    }
  );

  _emitPrint(t0, W, H, 'printTypedDocument');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a vintage newspaper clipping with serrated torn bottom edge alpha mask,
 * masthead, headline, multi-column body, halftone photo inset, wear, and live annotations.
 * @param {object} [opts]
 */
export function printNewspaperClipping(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 2.5, 2.9, 240);
  const seed = hashSeed(o.id || o.headline || 'newspaper', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = W / 500;

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  const paperBase = o.paperColor || '#dfd5be';

  // Build serrated torn-paper clip path (rough deckle edges + serrated bottom tear)
  const tearPts = [];
  const steps = 64;
  const tearBaseY = H * 0.91;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = W * (1 - u);
    const tooth = Math.sin(u * Math.PI * 19 + seed) * 5.5 * s + (r() - 0.5) * 9.5 * s;
    const arch = Math.sin(u * Math.PI) * 14 * s;
    tearPts.push([x, clamp(tearBaseY + tooth - arch * 0.45, H * 0.80, H - 3 * s)]);
  }

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(3 * s, 3 * s);
  ctx.lineTo(W - 3 * s, 3 * s);
  for (let y = 12 * s; y < tearPts[0][1]; y += 14 * s) {
    ctx.lineTo(W - 2 * s - r() * 2.5 * s, y);
  }
  for (const [tx, ty] of tearPts) {
    ctx.lineTo(tx, ty);
  }
  for (let y = tearPts[tearPts.length - 1][1]; y > 12 * s; y -= 14 * s) {
    ctx.lineTo(2 * s + r() * 2.5 * s, y);
  }
  ctx.closePath();
  ctx.clip();

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.065,
    grain: 0.048,
    fibres: 1.1,
    specks: 1.4,
    vignette: 0.16,
  });

  const padX = Math.round(W * 0.065);
  const innerW = W - padX * 2;
  let y = Math.round(H * 0.048);

  // Masthead
  ctx.fillStyle = '#1a1815';
  const mastFs = Math.max(12, Math.round(19 * s));
  ctx.font = `700 ${mastFs}px "CaseNews", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(formatStampLabel(o.masthead || 'THE METROPOLITAN CHRONICLE'), W * 0.5, y);
  y += mastFs * 1.35;

  // Date & Volume bar
  ctx.strokeStyle = '#221f1b';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(W - padX, y); ctx.stroke();
  const dateFs = Math.max(8, Math.round(10 * s));
  ctx.font = `400 ${dateFs}px "CaseNews", serif`;
  ctx.textAlign = 'left';
  ctx.fillText(o.edition || 'VOL. XLII — NO. 114', padX, y + 3 * s);
  ctx.textAlign = 'right';
  ctx.fillText(o.date || 'NOVEMBER 14, 1994', W - padX, y + 3 * s);
  y += dateFs * 1.75;
  ctx.lineWidth = 0.8 * s;
  ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(W - padX, y); ctx.stroke();
  y += 10 * s;

  // Bold Headline
  const headFs = Math.max(15, Math.round(27 * s));
  ctx.font = `700 ${headFs}px "CaseNews", serif`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#151310';
  const headLines = wrapText(ctx, o.headline || o.title || 'MYSTERY FREIGHT VANISHES NEAR PIER 4', innerW);
  const headY0 = y;
  const drawnHead = drawWrappedLines(ctx, headLines, padX, y, headFs * 1.12, 3);
  y += drawnHead * headFs * 1.12 + 6 * s;
  const headY1 = y;

  if (o.subhead || o.subtitle) {
    const subFs = Math.max(10, Math.round(13 * s));
    ctx.font = `400 ${subFs}px "CaseNews", serif`;
    ctx.fillStyle = '#2d2924';
    const subLines = wrapText(ctx, o.subhead || o.subtitle, innerW);
    const drawnSub = drawWrappedLines(ctx, subLines, padX, y, subFs * 1.25, 2);
    y += drawnSub * subFs * 1.25 + 8 * s;
  }

  ctx.strokeStyle = 'rgba(30, 27, 22, 0.55)';
  ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(W - padX, y); ctx.stroke();
  y += 10 * s;

  const colGap = 14 * s;
  const colW = (innerW - colGap) * 0.5;
  const col1X = padX;
  const col2X = padX + colW + colGap;

  // Inset halftone photo
  const photoW = Math.round(colW);
  const photoH = Math.round(photoW * 0.72);
  const rawPhoto = o.photo || o.image || generateNoirPhoto(o.photoPreset || 'depot_night', photoW, photoH, seed + 5, { osd: false });
  const halftonePhoto = developLoadedImage(rawPhoto, {
    style: 'newsprint_halftone',
    width: photoW,
    height: photoH,
    seed: seed + 5,
    scale: opts.scale ?? _printScale,
  });
  ctx.drawImage(halftonePhoto, col2X, y, photoW, photoH);
  ctx.strokeStyle = '#26231e';
  ctx.lineWidth = 1 * s;
  ctx.strokeRect(col2X, y, photoW, photoH);
  const photoRect = { x: col2X, y, w: photoW, h: photoH };

  const capFs = Math.max(8, Math.round(9.5 * s));
  ctx.font = `400 ${capFs}px "CaseNews", serif`;
  ctx.fillStyle = '#332f29';
  const capLines = wrapText(ctx, o.caption || 'Archive photograph taken shortly after midnight.', photoW);
  const capCount = drawWrappedLines(ctx, capLines, col2X, y + photoH + 4 * s, capFs * 1.25, 2);

  const bodyFs = Math.max(9, Math.round(11.5 * s));
  const bodyLH = bodyFs * 1.38;
  ctx.font = `400 ${bodyFs}px "CaseNews", serif`;
  ctx.fillStyle = '#1e1c18';
  const articleBody =
    o.body ||
    (Array.isArray(o.columns) && o.columns.length ? o.columns.join('\n\n') : '') ||
    (Array.isArray(o.paragraphs) && o.paragraphs.length ? o.paragraphs.join('\n\n') : '') ||
    'Investigators cordoned off the north siding before dawn after stationmasters reported missing customs seals. No conductor logs matched the midnight departure.';
  const bodyLines = wrapText(ctx, articleBody, colW);

  const lineRects = [];
  const maxY = tearBaseY - 18 * s;
  let lineIdx = 0;
  let y1 = y;
  while (lineIdx < bodyLines.length && y1 + bodyLH < maxY) {
    const txt = bodyLines[lineIdx++];
    ctx.fillText(txt, col1X, y1);
    if (txt) lineRects.push({ text: txt, x: col1X, y: y1, w: ctx.measureText(txt).width, h: bodyFs * 1.22 });
    y1 += bodyLH;
  }

  let y2 = y + photoH + 4 * s + capCount * capFs * 1.25 + 8 * s;
  while (lineIdx < bodyLines.length && y2 + bodyLH < maxY) {
    const txt = bodyLines[lineIdx++];
    ctx.fillText(txt, col2X, y2);
    if (txt) lineRects.push({ text: txt, x: col2X, y: y2, w: ctx.measureText(txt).width, h: bodyFs * 1.22 });
    y2 += bodyLH;
  }

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: paperBase, corner: 'tr' });
  }

  // Pale deckle edge lip along the serrated tear
  ctx.strokeStyle = 'rgba(247, 240, 224, 0.55)';
  ctx.lineWidth = 2.5 * s;
  ctx.beginPath();
  tearPts.forEach(([tx, ty], i) => (i ? ctx.lineTo(tx, ty) : ctx.moveTo(tx, ty)));
  ctx.stroke();
  ctx.restore();

  // Target ellipse for legacy wax circle
  let cx = W * 0.50;
  let cy = (headY0 + headY1) * 0.5;
  let rx = innerW * 0.48;
  let ry = Math.max(28 * s, (headY1 - headY0) * 0.65);

  if (o.circleTarget === 'photo') {
    cx = col2X + photoW * 0.5;
    cy = y + photoH * 0.5;
    rx = photoW * 0.55;
    ry = photoH * 0.56;
  } else if (Array.isArray(o.circleTarget) && o.circleTarget.length === 4) {
    cx = o.circleTarget[0] * W;
    cy = o.circleTarget[1] * H;
    rx = o.circleTarget[2] * W;
    ry = o.circleTarget[3] * H;
  }

  const titleRect = { x: padX, y: headY0, w: innerW, h: Math.max(24 * s, headY1 - headY0) };
  const overlay = createAnnotationOverlay(
    o,
    { W, H, s, seed, lineRects, titleRect, photoRect, defaultRect: titleRect },
    {
      drawCircle: (oCtx, prog) => {
        const wr = mulberry32(seed + 99);
        const totalPts = 84;
        const pts = [];
        for (let i = 0; i <= totalPts; i++) {
          const u = i / totalPts;
          const ang = -Math.PI * 0.70 + u * Math.PI * 2.34;
          const wobble = 1 + (u - 0.5) * 0.07 + Math.sin(u * 11 + seed) * 0.046 + (wr() - 0.5) * 0.028;
          pts.push([cx + Math.cos(ang) * rx * wobble, cy + Math.sin(ang) * ry * wobble]);
        }
        strokeWaxPath(oCtx, pts, handEase(prog), GREASE_PENCIL_PALETTE.red, Math.max(2.6, 4.3 * s), seed + 99);
      },
    }
  );

  _emitPrint(t0, W, H, 'printNewspaperClipping');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateCircle: overlay.updateCircle,
    updateHighlight: overlay.updateHighlight,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a thick cream Polaroid print with inner bevel shadow, darkroom-developed photo,
 * handwritten CaseHand caption & date stamp, optional wear, and live annotation overlay.
 * @param {object} [opts]
 */
export function printPolaroid(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 1.85, 2.22, 240);
  const seed = hashSeed(o.id || o.caption || o.photoPreset || 'polaroid', o.seed ?? 407);
  const s = W / 380;

  const canvas = makeCanvas(W, H, true);
  const ctx = getCtx(canvas, true);
  const frameBase = o.frameColor || '#f4efe4';

  paintPaperSubstrate(ctx, W, H, {
    baseColor: frameBase,
    seed,
    mottle: 0.025,
    grain: 0.02,
    fibres: 0.35,
    specks: 0.3,
    vignette: 0.08,
  });

  ctx.strokeStyle = 'rgba(255, 253, 248, 0.7)';
  ctx.lineWidth = 1.5 * s;
  ctx.strokeRect(1 * s, 1 * s, W - 2 * s, H - 2 * s);
  ctx.strokeStyle = 'rgba(72, 58, 42, 0.25)';
  ctx.lineWidth = 1 * s;
  ctx.strokeRect(0.5 * s, 0.5 * s, W - 1 * s, H - 1 * s);

  const margin = Math.round(W * 0.072);
  const photoW = W - margin * 2;
  const photoH = Math.round(H * 0.71);
  const photoX = margin;
  const photoY = margin;

  const photoStyle = o.photoStyle || 'polaroid';
  const rawPhoto =
    o.photo ||
    o.image ||
    generateNoirPhoto(o.photoPreset || 'crime_scene', photoW, photoH, seed, {
      osd: photoStyle !== 'surveillance',
      cameraLabel: o.cameraLabel,
      timestamp: o.timestamp,
    });
  const developed = developLoadedImage(rawPhoto, {
    style: photoStyle,
    width: photoW,
    height: photoH,
    seed,
    scale: opts.scale ?? _printScale,
    cautionTape: Boolean(o.cautionTape),
    cautionText: o.cautionText,
    cameraLabel: o.cameraLabel,
    timestamp: o.timestamp,
  });
  ctx.drawImage(developed, photoX, photoY, photoW, photoH);

  // Recessed inner bevel shadow
  ctx.save();
  ctx.strokeStyle = 'rgba(18, 14, 10, 0.52)';
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.moveTo(photoX, photoY + photoH);
  ctx.lineTo(photoX, photoY);
  ctx.lineTo(photoX + photoW, photoY);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 252, 245, 0.65)';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(photoX + photoW, photoY);
  ctx.lineTo(photoX + photoW, photoY + photoH);
  ctx.lineTo(photoX, photoY + photoH);
  ctx.stroke();

  const sheen = ctx.createLinearGradient(photoX, photoY, photoX + photoW, photoY + photoH);
  sheen.addColorStop(0, 'rgba(255, 252, 244, 0.08)');
  sheen.addColorStop(0.45, 'rgba(255, 252, 244, 0)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.05)');
  ctx.fillStyle = sheen;
  ctx.fillRect(photoX, photoY, photoW, photoH);
  ctx.restore();

  // Handwritten caption on thick lower chin
  const chinTop = photoY + photoH + 10 * s;
  const capFs = Math.max(12, Math.round(21 * s));
  ctx.fillStyle = '#1b1d28';
  ctx.font = `400 ${capFs}px "CaseHand", cursive`;
  ctx.textBaseline = 'top';
  const captionText = o.caption || o.title || 'Exhibit A — 03:14';
  const capLines = wrapText(ctx, captionText, photoW - 6 * s);
  drawWrappedLines(ctx, capLines, W * 0.5, chinTop, capFs * 1.15, 2, 'center');

  if (o.date) {
    const dateFs = Math.max(8, Math.round(10 * s));
    ctx.font = `400 ${dateFs}px "CaseTypewriter", monospace`;
    ctx.fillStyle = 'rgba(65, 52, 40, 0.72)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(String(o.date), W - margin, H - margin * 0.45);
  }

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: frameBase });
  }

  const photoRect = { x: photoX + photoW * 0.14, y: photoY + photoH * 0.14, w: photoW * 0.72, h: photoH * 0.72 };
  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    photoRect,
    titleRect: { x: margin, y: chinTop, w: photoW, h: capFs * 1.5 },
    defaultRect: photoRect,
  });

  _emitPrint(t0, W, H, 'printPolaroid');
  return {
    canvas,
    baseCanvas: canvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateCircle: overlay.updateCircle,
    updateHighlight: overlay.updateHighlight,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a Post-it sticky note supporting all 6 CaseFile v2.0 `POSTIT_COLORS`
 * (`yellow`, `pink`, `red`, `blue`, `green`, `orange`) plus legacy aliases (`canary`, `coral`, `cream`)
 * with adhesive strip shadow, CaseHand ink, wear, and live annotation overlay.
 * @param {object} [opts]
 */
export function printStickyNote(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 1.15, 1.15, 256);
  const seed = hashSeed(o.id || o.text || o.note || 'sticky', o.seed ?? 407);
  const s = W / 280;

  const palette = {
    yellow: '#f4dd6b',
    canary: '#f4dd6b',
    pink: '#f3a6b8',
    red: '#e8867c',
    coral: '#e8867c',
    blue: '#a4cde8',
    green: '#b7df9b',
    orange: '#f6b472',
    cream: '#f5ecc8',
  };
  const colorChoice = String(o.postitColor || o.color || 'yellow').trim().toLowerCase();
  const baseColor = palette[colorChoice] || (colorChoice.startsWith('#') ? colorChoice : palette.yellow);

  const canvas = makeCanvas(W, H, true);
  const ctx = getCtx(canvas, true);

  // Smooth matte uncoated bond paper (zero heavy burlap/crosshatch weave)
  paintPaperSubstrate(ctx, W, H, {
    baseColor,
    seed,
    mottle: 0.015,
    grain: 0.010,
    fibres: 0.08,
    specks: 0.05,
    vignette: 0.045,
  });

  // Soft translucent adhesive top edge & subtle glue-line transition
  const stripH = Math.round(H * 0.155);
  const stripGrad = ctx.createLinearGradient(0, 0, 0, stripH);
  stripGrad.addColorStop(0, 'rgba(72, 56, 26, 0.11)');
  stripGrad.addColorStop(0.76, 'rgba(72, 56, 26, 0.045)');
  stripGrad.addColorStop(0.95, 'rgba(72, 56, 26, 0.065)');
  stripGrad.addColorStop(1, 'rgba(72, 56, 26, 0)');
  ctx.fillStyle = stripGrad;
  ctx.fillRect(0, 0, W, stripH);

  ctx.strokeStyle = 'rgba(255, 252, 238, 0.24)';
  ctx.lineWidth = Math.max(0.8, 1.0 * s);
  ctx.beginPath();
  ctx.moveTo(0, stripH);
  ctx.lineTo(W, stripH);
  ctx.stroke();

  // Gentle soft curl light lift along bottom unglued edge
  const liftGrad = ctx.createLinearGradient(0, H * 0.70, 0, H);
  liftGrad.addColorStop(0, 'rgba(255, 253, 240, 0)');
  liftGrad.addColorStop(1, 'rgba(255, 253, 240, 0.14)');
  ctx.fillStyle = liftGrad;
  ctx.fillRect(0, H * 0.70, W, H * 0.30);

  const text = String(o.text ?? o.body ?? o.title ?? '?').trim();
  const isSymbol = text.length <= 2;
  const lineRects = [];

  ctx.save();
  if (isSymbol) {
    const symFs = Math.round(Math.min(W, H) * 0.56);
    ctx.font = `700 ${symFs}px "CaseHand", cursive`;
    ctx.fillStyle = text === '?' ? '#8f1619' : '#1b2238';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, W * 0.5, H * 0.54);
  } else {
    const pad = Math.round(W * 0.11);
    const fs = Math.max(13, Math.round(23 * s));
    ctx.font = `400 ${fs}px "CaseHand", cursive`;
    ctx.fillStyle = o.inkColor || '#1a2136';
    ctx.textBaseline = 'top';
    const lines = wrapText(ctx, text, W - pad * 2);
    const lineH = fs * 1.24;
    const count = Math.min(lines.length, 6);
    for (let i = 0; i < count; i++) {
      const ly = stripH + 8 * s + i * lineH;
      ctx.fillText(lines[i], pad, ly);
      lineRects.push({ text: lines[i], x: pad, y: ly, w: ctx.measureText(lines[i]).width, h: fs * 1.15 });
    }
  }
  ctx.restore();

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: baseColor });
  }

  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    lineRects,
    defaultRect: lineRects[0] || { x: W * 0.16, y: H * 0.30, w: W * 0.68, h: H * 0.42 },
  });

  _emitPrint(t0, W, H, 'printStickyNote');
  return {
    canvas,
    baseCanvas: canvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateCircle: overlay.updateCircle,
    updateHighlight: overlay.updateHighlight,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a crisp matte index card with bold crimson '?' emblem, CaseTypewriter subtitle,
 * wear support, and live annotation overlay.
 * @param {object} [opts]
 */
export function printMysteryCard(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 1.5, 1.9, 256);
  const seed = hashSeed(o.id || o.subtitle || 'mystery_card', o.seed ?? 407);
  const s = W / 340;

  const canvas = makeCanvas(W, H, true);
  const ctx = getCtx(canvas, true);
  const paperBase = o.paperColor || '#f3ede0';

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.032,
    grain: 0.025,
    fibres: 0.65,
    specks: 0.5,
    vignette: 0.12,
  });

  const m = Math.round(W * 0.075);
  ctx.strokeStyle = 'rgba(138, 22, 26, 0.42)';
  ctx.lineWidth = 1.4 * s;
  ctx.strokeRect(m, m, W - m * 2, H - m * 2);
  ctx.strokeStyle = 'rgba(42, 34, 28, 0.24)';
  ctx.lineWidth = 0.8 * s;
  ctx.strokeRect(m + 4 * s, m + 4 * s, W - (m + 4 * s) * 2, H - (m + 4 * s) * 2);

  ctx.strokeStyle = 'rgba(168, 22, 26, 0.55)';
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.moveTo(m + 10 * s, H * 0.19);
  ctx.lineTo(W - m - 10 * s, H * 0.19);
  ctx.stroke();

  ctx.fillStyle = '#332b24';
  ctx.font = `700 ${Math.max(9, Math.round(11 * s))}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatStampLabel(o.header || 'UNIDENTIFIED LINK'), W * 0.5, H * 0.135);

  const qFs = Math.round(Math.min(W, H) * 0.44);
  ctx.font = `700 ${qFs}px "CaseNews", serif`;
  ctx.fillStyle = o.accentColor || '#a8161a';
  ctx.fillText(o.symbol || '?', W * 0.5, H * 0.48);

  const subText = o.subtitle || o.title || 'MOTIVE UNKNOWN';
  const subFs = Math.max(10, Math.round(13.5 * s));
  ctx.font = `400 ${subFs}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#1e1a16';
  ctx.textBaseline = 'top';
  const subLines = wrapText(ctx, subText, W - m * 2 - 20 * s);
  drawWrappedLines(ctx, subLines, W * 0.5, H * 0.72, subFs * 1.3, 3, 'center');

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: paperBase });
  }

  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    titleRect: { x: m + 8 * s, y: H * 0.70, w: W - (m + 8 * s) * 2, h: subFs * 2.2 },
    defaultRect: { x: W * 0.22, y: H * 0.28, w: W * 0.56, h: H * 0.38 },
  });

  _emitPrint(t0, W, H, 'printMysteryCard');
  return {
    canvas,
    baseCanvas: canvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateCircle: overlay.updateCircle,
    updateHighlight: overlay.updateHighlight,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a vintage rail/city blueprint or archival cartographic schematic with grid,
 * stations, compass rose, wear, red-pen route + X markers, and live annotations.
 * @param {object} [opts]
 */
export function printMapSchematic(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 3.0, 2.2, 240);
  const seed = hashSeed(o.id || o.title || 'map_schematic', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = W / 640;

  const isBlueprint = o.style === 'blueprint' || o.mapStyle === 'blueprint';
  const bgCol = isBlueprint ? '#12263b' : '#e7ddc5';
  const gridCol = isBlueprint ? 'rgba(138, 194, 232, 0.20)' : 'rgba(68, 52, 34, 0.18)';
  const inkCol = isBlueprint ? '#dceef9' : '#251d15';
  const muteCol = isBlueprint ? 'rgba(186, 222, 244, 0.55)' : 'rgba(65, 50, 34, 0.55)';
  const redCol = isBlueprint ? '#e64b43' : '#b2191c';

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);

  paintPaperSubstrate(ctx, W, H, {
    baseColor: bgCol,
    seed,
    mottle: 0.045,
    grain: 0.03,
    fibres: isBlueprint ? 0.35 : 0.9,
    specks: isBlueprint ? 0.25 : 0.8,
    vignette: 0.16,
  });

  const pad = Math.round(W * 0.06);
  const mapX = pad;
  const mapY = pad;
  const mapW = W - pad * 2;
  const mapH = H - pad * 2;

  ctx.strokeStyle = inkCol;
  ctx.lineWidth = 1.6 * s;
  ctx.strokeRect(mapX, mapY, mapW, mapH);
  ctx.lineWidth = 0.7 * s;
  ctx.strokeRect(mapX + 4 * s, mapY + 4 * s, mapW - 8 * s, mapH - 8 * s);

  const cols = 6;
  const rows = 4;
  ctx.strokeStyle = gridCol;
  ctx.lineWidth = 1 * s;
  ctx.fillStyle = muteCol;
  const gridFs = Math.max(8, Math.round(10 * s));
  ctx.font = `400 ${gridFs}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let c = 1; c < cols; c++) {
    const gx = mapX + (mapW * c) / cols;
    ctx.beginPath(); ctx.moveTo(gx, mapY); ctx.lineTo(gx, mapY + mapH); ctx.stroke();
    ctx.fillText(String.fromCharCode(64 + c), gx - mapW / (cols * 2), mapY - 9 * s);
  }
  ctx.fillText(String.fromCharCode(64 + cols), mapX + mapW - mapW / (cols * 2), mapY - 9 * s);

  for (let rw = 1; rw < rows; rw++) {
    const gy = mapY + (mapH * rw) / rows;
    ctx.beginPath(); ctx.moveTo(mapX, gy); ctx.lineTo(mapX + mapW, gy); ctx.stroke();
    ctx.fillText(String(rw), mapX - 10 * s, gy - mapH / (rows * 2));
  }
  ctx.fillText(String(rows), mapX - 10 * s, mapY + mapH - mapH / (rows * 2));

  ctx.save();
  ctx.beginPath();
  ctx.rect(mapX + 5 * s, mapY + 5 * s, mapW - 10 * s, mapH - 10 * s);
  ctx.clip();

  ctx.strokeStyle = isBlueprint ? 'rgba(116, 184, 224, 0.35)' : 'rgba(84, 110, 118, 0.35)';
  ctx.lineWidth = 14 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(mapX - 10 * s, mapY + mapH * 0.78);
  ctx.bezierCurveTo(mapX + mapW * 0.28, mapY + mapH * 0.62, mapX + mapW * 0.56, mapY + mapH * 0.88, mapX + mapW + 10 * s, mapY + mapH * 0.65);
  ctx.stroke();

  ctx.strokeStyle = muteCol;
  ctx.lineWidth = 0.8 * s;
  for (let i = 0; i < 8; i++) {
    const ry = mapY + mapH * (0.16 + i * 0.10);
    ctx.beginPath();
    ctx.moveTo(mapX + 10 * s, ry + (r() - 0.5) * 18 * s);
    ctx.lineTo(mapX + mapW - 10 * s, ry + (r() - 0.5) * 18 * s);
    ctx.stroke();
  }

  const defaultStations = [
    { name: 'NORTH DEPOT', x: 0.18, y: 0.34, xMark: false },
    { name: 'YARD SWITCH 4', x: 0.46, y: 0.46, xMark: false },
    { name: 'PIER 4 SIDING', x: 0.78, y: 0.28, xMark: true },
  ];
  const stations = Array.isArray(o.stations) && o.stations.length >= 2 ? o.stations : defaultStations;

  const stPts = stations.map((st) => [mapX + st.x * mapW, mapY + st.y * mapH]);
  ctx.strokeStyle = inkCol;
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  stPts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();

  for (let i = 0; i < stPts.length - 1; i++) {
    const [ax, ay] = stPts[i];
    const [bx, by] = stPts[i + 1];
    const dist = Math.hypot(bx - ax, by - ay);
    const nx = -(by - ay) / (dist || 1);
    const ny = (bx - ax) / (dist || 1);
    const stepsN = Math.max(4, Math.floor(dist / (10 * s)));
    ctx.lineWidth = 1.1 * s;
    for (let k = 1; k < stepsN; k++) {
      const u = k / stepsN;
      const sx = ax + (bx - ax) * u;
      const sy = ay + (by - ay) * u;
      ctx.beginPath();
      ctx.moveTo(sx - nx * 4 * s, sy - ny * 4 * s);
      ctx.lineTo(sx + nx * 4 * s, sy + ny * 4 * s);
      ctx.stroke();
    }
  }

  const lblFs = Math.max(9, Math.round(11.5 * s));
  ctx.font = `700 ${lblFs}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  stations.forEach((st, idx) => {
    const [px, py] = stPts[idx];
    ctx.fillStyle = bgCol;
    ctx.beginPath(); ctx.arc(px, py, 5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 1.8 * s;
    ctx.stroke();
    ctx.fillStyle = inkCol;
    ctx.fillText(String(st.name || `POINT ${idx + 1}`), px + 9 * s, py - 9 * s);
  });

  const cartW = Math.min(mapW * 0.44, 240 * s);
  const cartH = 44 * s;
  ctx.fillStyle = isBlueprint ? 'rgba(14, 32, 52, 0.90)' : 'rgba(235, 224, 198, 0.92)';
  ctx.fillRect(mapX + 12 * s, mapY + 12 * s, cartW, cartH);
  ctx.strokeStyle = inkCol;
  ctx.lineWidth = 1.2 * s;
  ctx.strokeRect(mapX + 12 * s, mapY + 12 * s, cartW, cartH);
  ctx.fillStyle = inkCol;
  ctx.font = `700 ${Math.max(10, Math.round(12 * s))}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'left';
  ctx.fillText(formatStampLabel(o.title || 'TRANSIT CORRIDOR MAP'), mapX + 20 * s, mapY + 26 * s);
  ctx.font = `400 ${Math.max(8, Math.round(9.5 * s))}px "CaseTypewriter", monospace`;
  ctx.fillText(o.scaleLabel || 'SCALE 1:25,000', mapX + 20 * s, mapY + 42 * s);

  const crX = mapX + 36 * s;
  const crY = mapY + mapH - 36 * s;
  ctx.strokeStyle = inkCol;
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath(); ctx.arc(crX, crY, 16 * s, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(crX, crY - 22 * s); ctx.lineTo(crX, crY + 22 * s);
  ctx.moveTo(crX - 18 * s, crY); ctx.lineTo(crX + 18 * s, crY);
  ctx.stroke();
  ctx.font = `700 ${Math.max(8, Math.round(10 * s))}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('N', crX, crY - 28 * s);

  const drawRedRoute = (targetCtx, progress = 1) => {
    const p = clamp(progress, 0, 1);
    if (p <= 0) return;
    const routePts = Array.isArray(o.route) && o.route.length >= 2
      ? o.route.map(([rx, ry]) => [mapX + rx * mapW, mapY + ry * mapH])
      : stPts;

    targetCtx.save();
    targetCtx.strokeStyle = redCol;
    targetCtx.lineWidth = 3.2 * s;
    targetCtx.lineCap = 'round';
    targetCtx.setLineDash([8 * s, 6 * s]);

    const segs = routePts.length - 1;
    const scaled = p * segs;
    targetCtx.beginPath();
    targetCtx.moveTo(routePts[0][0], routePts[0][1]);
    for (let i = 0; i < segs; i++) {
      const segP = clamp(scaled - i, 0, 1);
      if (segP <= 0) break;
      const [ax, ay] = routePts[i];
      const [bx, by] = routePts[i + 1];
      targetCtx.lineTo(ax + (bx - ax) * segP, ay + (by - ay) * segP);
    }
    targetCtx.stroke();
    targetCtx.setLineDash([]);

    if (p > 0.72) {
      const xAlpha = smoothstep(0.72, 1.0, p);
      targetCtx.globalAlpha = xAlpha;
      targetCtx.lineWidth = 3.5 * s;
      stations.forEach((st, idx) => {
        if (!st.xMark && idx !== stations.length - 1) return;
        const [mx, my] = stPts[idx];
        const xr = 12 * s;
        targetCtx.beginPath();
        targetCtx.moveTo(mx - xr, my - xr);
        targetCtx.lineTo(mx + xr, my + xr);
        targetCtx.moveTo(mx + xr, my - xr);
        targetCtx.lineTo(mx - xr, my + xr);
        targetCtx.stroke();
      });
    }
    targetCtx.restore();
  };

  if (!o.animateRoute) {
    drawRedRoute(ctx, 1);
  }
  ctx.restore();

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: bgCol });
  }

  const lastSt = stPts[stPts.length - 1] || [W * 0.7, H * 0.35];
  const overlay = createAnnotationOverlay(
    o,
    {
      W,
      H,
      s,
      seed,
      defaultRect: { x: lastSt[0] - 42 * s, y: lastSt[1] - 28 * s, w: 84 * s, h: 56 * s },
    },
    { drawRoute: drawRedRoute }
  );

  _emitPrint(t0, W, H, 'printMapSchematic');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateRoute: overlay.updateRoute,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a narrow thermal / cash-register receipt with serrated zig-zag top & bottom
 * tear alpha masks, faded monospace itemized lines, total, barcode, paper wear, and live annotations.
 * @param {object} [opts]
 */
export function printReceipt(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 1.15, 2.55, 260);
  const seed = hashSeed(o.id || o.merchant || o.title || 'receipt', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = W / 300;

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  const paperBase = o.paperColor || '#efeee8';

  // Serrated thermal printer tear at top and bottom
  const teeth = 26;
  const toothH = Math.max(4, 7.5 * s);
  const topY = toothH + 2 * s;
  const botY = H - toothH - 2 * s;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(2 * s, topY);
  for (let i = 1; i <= teeth; i++) {
    const x = 2 * s + ((W - 4 * s) * i) / teeth;
    const y = (i & 1) === 1 ? topY - toothH * (0.72 + r() * 0.28) : topY + (r() - 0.5) * 1.5 * s;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W - 2 * s, botY);
  for (let i = teeth - 1; i >= 0; i--) {
    const x = 2 * s + ((W - 4 * s) * i) / teeth;
    const y = (i & 1) === 1 ? botY + toothH * (0.72 + r() * 0.28) : botY + (r() - 0.5) * 1.5 * s;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.clip();

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.032,
    grain: 0.028,
    fibres: 0.35,
    specks: 0.45,
    vignette: 0.10,
  });

  // Faint vertical thermal roller feed streaks
  ctx.fillStyle = 'rgba(130, 128, 122, 0.045)';
  for (let i = 0; i < 6; i++) {
    const fx = W * (0.1 + i * 0.16 + (r() - 0.5) * 0.03);
    ctx.fillRect(fx, 0, (1.5 + r() * 3) * s, H);
  }

  const padX = Math.round(W * 0.09);
  const innerW = W - padX * 2;
  let y = Math.round(topY + 14 * s);

  // Store / merchant header
  const storeFs = Math.max(11, Math.round(15 * s));
  ctx.fillStyle = 'rgba(34, 34, 38, 0.86)';
  ctx.font = `700 ${storeFs}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const merchant = formatStampLabel(o.merchant || o.store || o.title || 'HARBOR PROVISIONS');
  const merchLines = wrapText(ctx, merchant, innerW);
  const mCount = drawWrappedLines(ctx, merchLines, W * 0.5, y, storeFs * 1.2, 2, 'center');
  y += mCount * storeFs * 1.2 + 4 * s;

  const subFs = Math.max(8, Math.round(10 * s));
  ctx.font = `400 ${subFs}px "CaseTypewriter", monospace`;
  ctx.fillStyle = 'rgba(48, 48, 52, 0.78)';
  ctx.fillText(String(o.address || 'PIER 4 ACCESS RD'), W * 0.5, y);
  y += subFs * 1.4;
  ctx.fillText(String(o.register || 'REG #03   CHK 4072'), W * 0.5, y);
  y += subFs * 1.5;
  ctx.fillText(String(o.date || '14/11/1994  02:47'), W * 0.5, y);
  y += subFs * 1.6;

  // Dashed divider
  const dashLine = '------------------------';
  ctx.fillText(dashLine, W * 0.5, y);
  y += subFs * 1.5;

  // Itemized lines
  const itemFs = Math.max(9, Math.round(11 * s));
  const itemLH = itemFs * 1.52;
  ctx.font = `400 ${itemFs}px "CaseTypewriter", monospace`;

  const defaultItems = [
    { label: 'DIESEL FUEL 20L', price: '18.40' },
    { label: 'HEAVY PADLOCK', price: '12.50' },
    { label: 'TORCH BATTERY', price: '4.90' },
    { label: 'BLACK TAPE', price: '3.20' },
  ];
  const rawItems = Array.isArray(o.items) && o.items.length
    ? o.items
    : Array.isArray(o.lines) && o.lines.length
      ? o.lines.map((ln) => (typeof ln === 'string' ? { label: ln, price: '' } : ln))
      : defaultItems;

  const lineRects = [];
  for (let i = 0; i < rawItems.length && y + itemLH < botY - 88 * s; i++) {
    const it = rawItems[i];
    const lbl = typeof it === 'string' ? it : String(it.label || it.name || it.item || '');
    const price = typeof it === 'string' ? '' : String(it.price ?? it.amount ?? '');
    // Thermal ink slight fade variance per line
    ctx.fillStyle = `rgba(36, 36, 40, ${(0.70 + r() * 0.18).toFixed(2)})`;
    ctx.textAlign = 'left';
    ctx.fillText(lbl, padX, y);
    if (price) {
      ctx.textAlign = 'right';
      ctx.fillText(price, W - padX, y);
    }
    lineRects.push({ text: `${lbl} ${price}`.trim(), x: padX - 2 * s, y: y - 1 * s, w: innerW + 4 * s, h: itemFs * 1.25 });
    y += itemLH;
  }

  y += 4 * s;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(48, 48, 52, 0.72)';
  ctx.font = `400 ${subFs}px "CaseTypewriter", monospace`;
  ctx.fillText(dashLine, W * 0.5, y);
  y += subFs * 1.4;

  // Bold TOTAL line
  const totFs = Math.max(10, Math.round(13.5 * s));
  ctx.font = `700 ${totFs}px "CaseTypewriter", monospace`;
  ctx.fillStyle = 'rgba(24, 24, 28, 0.90)';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL', padX, y);
  ctx.textAlign = 'right';
  const totalVal = String(o.total || '$39.00');
  ctx.fillText(totalVal, W - padX, y);
  const totalRect = { text: `TOTAL ${totalVal}`, x: padX - 3 * s, y: y - 2 * s, w: innerW + 6 * s, h: totFs * 1.32 };
  lineRects.push(totalRect);
  y += totFs * 1.65;

  // Payment method
  ctx.font = `400 ${subFs}px "CaseTypewriter", monospace`;
  ctx.fillStyle = 'rgba(45, 45, 50, 0.74)';
  ctx.textAlign = 'left';
  ctx.fillText(String(o.payment || 'CASH TENDERED'), padX, y);
  y += subFs * 2.0;

  // Thermal barcode strip near bottom
  const bcH = Math.min(28 * s, Math.max(14 * s, botY - y - 18 * s));
  if (bcH >= 12 * s) {
    const bcW = innerW * 0.76;
    const bcX = (W - bcW) * 0.5;
    let bx = bcX;
    ctx.fillStyle = 'rgba(36, 36, 40, 0.72)';
    while (bx < bcX + bcW) {
      const bw = (1 + ((r() * 3) | 0)) * s;
      if (r() < 0.56) ctx.fillRect(bx, y, bw, bcH);
      bx += bw + (1.2 + r() * 1.5) * s;
    }
  }

  // Apply explicit wear or subtle natural thermal-receipt pocket crinkle
  applyPaperWear(ctx, W, H, o.wear || { crinkle: 0.32, creaseCount: 1, stains: 0.12 }, seed, { paperColor: paperBase });
  ctx.restore();

  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    lineRects,
    titleRect: totalRect,
    defaultRect: totalRect,
  });

  _emitPrint(t0, W, H, 'printReceipt');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a transparent forensic evidence-bag graphic overlay (`evidence_bag`) with
 * delicate polyethylene crinkle sheen, tamper-seal warning header, crisp opaque white
 * chain-of-custody label block (leaving the middle bag window clear for the 3D prop),
 * and live annotation overlay.
 * @param {object} [opts]
 */
export function printEvidenceBagLabel(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 1.85, 2.35, 250);
  const seed = hashSeed(o.id || o.itemNo || o.title || 'evidence_bag', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = W / 420;

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  ctx.clearRect(0, 0, W, H);

  // Subtle side heat-seal seams & top ziplock red/blue grip track lines
  ctx.save();
  ctx.strokeStyle = 'rgba(235, 244, 250, 0.24)';
  ctx.lineWidth = Math.max(1.5, 3 * s);
  ctx.strokeRect(6 * s, 6 * s, W - 12 * s, H - 12 * s);

  const zipY = H * 0.105;
  ctx.fillStyle = 'rgba(182, 28, 32, 0.72)';
  ctx.fillRect(8 * s, zipY, W - 16 * s, Math.max(3, 4.5 * s));
  ctx.fillStyle = 'rgba(236, 246, 252, 0.35)';
  ctx.fillRect(8 * s, zipY + 5 * s, W - 16 * s, Math.max(2, 2.5 * s));

  // Top translucent tamper warning band printed onto plastic
  ctx.fillStyle = 'rgba(182, 24, 28, 0.78)';
  const warnFs = Math.max(9, Math.round(11.5 * s));
  ctx.font = `700 ${warnFs}px "CaseUI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatStampLabel(o.sealText || 'FORENSIC EVIDENCE — DO NOT TAMPER'), W * 0.5, zipY + 18 * s);

  // Subtle translucent polyethylene diagonal plastic specular crease highlights
  for (let i = 0; i < 9; i++) {
    const x0 = r() * W;
    const y0 = H * (0.16 + r() * 0.55);
    const len = (40 + r() * 110) * s;
    const ang = -0.65 + (r() - 0.5) * 0.8;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(255, 255, 255, 0)');
    g.addColorStop(0.5, `rgba(244, 250, 255, ${(0.07 + r() * 0.11).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = (2.5 + r() * 5.5) * s;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  // Opaque white forensic chain-of-custody label strip in lower third
  // (keeps center viewing window completely transparent for the 3D prop inside!)
  const lblX = Math.round(W * 0.085);
  const lblW = W - lblX * 2;
  const lblH = Math.round(H * 0.34);
  const lblY = Math.round(H * 0.60);

  ctx.fillStyle = 'rgba(248, 246, 240, 0.96)';
  ctx.fillRect(lblX, lblY, lblW, lblH);
  ctx.strokeStyle = '#1d1c1a';
  ctx.lineWidth = 1.6 * s;
  ctx.strokeRect(lblX, lblY, lblW, lblH);

  // Crimson/charcoal header bar inside custody label
  const hdrH = Math.round(lblH * 0.22);
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(lblX, lblY, lblW, hdrH);
  ctx.fillStyle = '#a8181b';
  ctx.fillRect(lblX, lblY + hdrH - 3 * s, lblW, 3 * s);

  const tagFs = Math.max(9, Math.round(12 * s));
  ctx.font = `700 ${tagFs}px "CaseUI", sans-serif`;
  ctx.fillStyle = '#f5f2ea';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatStampLabel(o.header || 'CHAIN OF CUSTODY'), lblX + 10 * s, lblY + hdrH * 0.48);

  ctx.textAlign = 'right';
  ctx.font = `700 ${Math.max(9, Math.round(11 * s))}px "CaseTypewriter", monospace`;
  ctx.fillText(String(o.itemNo || o.exhibit || 'EX-01'), lblX + lblW - 10 * s, lblY + hdrH * 0.48);

  // Ruled custody fields
  const fieldFs = Math.max(9, Math.round(11 * s));
  const rowY0 = lblY + hdrH + 10 * s;
  const rowStep = (lblH - hdrH - 16 * s) / 3.4;
  const fields = [
    ['CASE:', String(o.caseNo || o.docket || 'CF-407')],
    ['ITEM:', String(o.title || o.label || o.item || (o.bagProp ? o.bagProp.replace(/_/g, ' ').toUpperCase() : 'RECOVERED EXHIBIT'))],
    ['DATE:', String(o.date || '14 NOV 1994')],
  ];

  const lineRects = [];
  ctx.textBaseline = 'top';
  for (let i = 0; i < fields.length; i++) {
    const ry = rowY0 + i * rowStep;
    const [k, v] = fields[i];
    ctx.font = `700 ${fieldFs}px "CaseUI", sans-serif`;
    ctx.fillStyle = '#2b2824';
    ctx.textAlign = 'left';
    ctx.fillText(k, lblX + 10 * s, ry);

    ctx.font = i === 1 ? `400 ${Math.max(10, Math.round(13.5 * s))}px "CaseHand", cursive` : `400 ${fieldFs}px "CaseTypewriter", monospace`;
    ctx.fillStyle = '#182442';
    ctx.fillText(v, lblX + 58 * s, ry - (i === 1 ? 2 * s : 0));

    ctx.strokeStyle = 'rgba(40, 38, 34, 0.30)';
    ctx.lineWidth = 0.8 * s;
    ctx.beginPath();
    ctx.moveTo(lblX + 10 * s, ry + rowStep * 0.78);
    ctx.lineTo(lblX + lblW - 10 * s, ry + rowStep * 0.78);
    ctx.stroke();

    lineRects.push({ text: `${k} ${v}`, x: lblX + 8 * s, y: ry - 2 * s, w: lblW - 16 * s, h: rowStep * 0.82 });
  }

  // Officer initials / notes line
  const noteY = rowY0 + 3 * rowStep;
  ctx.font = `400 ${Math.max(8, Math.round(9.5 * s))}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#38342e';
  ctx.textAlign = 'left';
  ctx.fillText(String(o.officer || o.notes || 'SEALED — EVIDENCE LOCKER'), lblX + 10 * s, noteY);
  ctx.restore();

  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    lineRects,
    titleRect: { x: lblX, y: lblY, w: lblW, h: lblH },
    defaultRect: lineRects[1] || { x: lblX, y: lblY, w: lblW, h: lblH },
  });

  _emitPrint(t0, W, H, 'printEvidenceBagLabel');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a translucent jagged-torn beige crepe masking tape strip texture.
 * Works both as a standalone `tape_strip` evidence item (with optional CaseHand label)
 * and as a raw reusable torn masking-tape fastener texture.
 * @param {object} [opts]
 */
export function printMaskingTape(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 1.6, 0.36, 260);
  const seed = hashSeed(o.id || o.text || o.label || 'masking_tape', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = Math.min(W / 320, H / 72);

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  ctx.clearRect(0, 0, W, H);

  const baseHex = o.color || '#dfd0a8';
  const [br, bg, bb] = hexToRgb(baseHex);
  const tearDepth = Math.max(8, Math.min(W * 0.08, 18 * s));
  const steps = 16;

  // Jagged torn left & right tape ends + slightly imperfect crepe top/bottom edges
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(tearDepth * 0.5, 2 * s);
  for (let i = 1; i < 20; i++) {
    const x = tearDepth * 0.5 + ((W - tearDepth) * i) / 20;
    ctx.lineTo(x, 2 * s + (r() - 0.5) * 1.4 * s);
  }
  ctx.lineTo(W - tearDepth * 0.5, 2 * s);
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const x = W - tearDepth * (0.15 + r() * 0.85);
    const y = 2 * s + (H - 4 * s) * u;
    ctx.lineTo(x, y);
  }
  for (let i = 19; i >= 1; i--) {
    const x = tearDepth * 0.5 + ((W - tearDepth) * i) / 20;
    ctx.lineTo(x, H - 2 * s + (r() - 0.5) * 1.4 * s);
  }
  for (let i = steps - 1; i >= 0; i--) {
    const u = i / steps;
    const x = tearDepth * (0.15 + r() * 0.85);
    const y = 2 * s + (H - 4 * s) * u;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.clip();

  // Translucent crepe paper base fill
  const tapeGrad = ctx.createLinearGradient(0, 0, 0, H);
  tapeGrad.addColorStop(0, `rgba(${br},${bg},${bb},0.78)`);
  tapeGrad.addColorStop(0.18, `rgba(${clamp255(br + 8)},${clamp255(bg + 6)},${clamp255(bb + 4)},0.86)`);
  tapeGrad.addColorStop(0.82, `rgba(${br},${bg},${bb},0.85)`);
  tapeGrad.addColorStop(1, `rgba(${clamp255(br - 12)},${clamp255(bg - 12)},${clamp255(bb - 10)},0.76)`);
  ctx.fillStyle = tapeGrad;
  ctx.fillRect(0, 0, W, H);

  // Fine crepe micro-corrugation texture ridges across tape width
  const ribStep = Math.max(2, 3.2 * s);
  for (let x = 0; x < W; x += ribStep) {
    const a = 0.04 + r() * 0.08;
    ctx.strokeStyle = r() < 0.52 ? `rgba(255, 250, 232, ${a.toFixed(3)})` : `rgba(105, 82, 46, ${(a * 0.85).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.8, 1.1 * s);
    ctx.beginPath();
    ctx.moveTo(x + (r() - 0.5) * 2 * s, 0);
    ctx.lineTo(x + (r() - 0.5) * 3 * s, H);
    ctx.stroke();
  }

  // Optional handwritten label on tape strip
  const labelText = String(o.text ?? o.label ?? o.title ?? '').trim();
  if (labelText) {
    const fs = Math.max(11, Math.round(H * 0.48));
    ctx.font = `400 ${fs}px "CaseHand", cursive`;
    ctx.fillStyle = o.inkColor || 'rgba(26, 28, 42, 0.88)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, W * 0.5, H * 0.52, W - tearDepth * 2.4);
  }
  ctx.restore();

  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s: Math.max(0.5, s),
    seed,
    defaultRect: { x: tearDepth, y: H * 0.18, w: W - tearDepth * 2, h: H * 0.64 },
  });

  _emitPrint(t0, W, H, 'printMaskingTape');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

// ---------------------------------------------------------------------------
// CaseFile v3.0 P2 Evidence Print Generators (8 New Evidence Types)
// ---------------------------------------------------------------------------

/**
 * Prints a forensic telecom HTS call detail table (`call_log`):
 * caller, callee, timestamp, duration, cell-tower ID, highlighted suspicious rows,
 * tractor-feed dot-matrix ledger styling, wear, and live annotations.
 * @param {object} [opts]
 */
export function printCallLog(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 2.35, 2.85, 240);
  const seed = hashSeed(o.id || o.subscriber || o.title || 'call_log', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = W / 500;

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  const paperBase = o.paperColor || '#eeece2';

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.038,
    grain: 0.028,
    fibres: 0.55,
    specks: 0.55,
    vignette: 0.11,
  });

  // Subtle dot-matrix left/right tractor-feed edge perforation holes
  ctx.save();
  const perfMargin = 14 * s;
  ctx.fillStyle = 'rgba(42, 38, 32, 0.24)';
  ctx.strokeStyle = 'rgba(255, 253, 246, 0.55)';
  ctx.lineWidth = 0.8 * s;
  for (let py = 24 * s; py < H - 18 * s; py += 26 * s) {
    for (const px of [perfMargin, W - perfMargin]) {
      ctx.beginPath();
      ctx.arc(px, py, 4.2 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  // Faint perforation tear guide rules
  ctx.strokeStyle = 'rgba(92, 88, 78, 0.22)';
  ctx.setLineDash([3 * s, 4 * s]);
  ctx.beginPath();
  ctx.moveTo(perfMargin * 2.0, 0); ctx.lineTo(perfMargin * 2.0, H);
  ctx.moveTo(W - perfMargin * 2.0, 0); ctx.lineTo(W - perfMargin * 2.0, H);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const padX = Math.round(W * 0.088);
  const innerW = W - padX * 2;
  let y = Math.round(H * 0.055);

  // Dark forensic telecom header strip
  const hdrH = Math.round(36 * s);
  ctx.fillStyle = '#1b2229';
  ctx.fillRect(padX, y, innerW, hdrH);
  ctx.fillStyle = '#9e181c';
  ctx.fillRect(padX, y + hdrH - 3.5 * s, innerW, 3.5 * s);

  ctx.fillStyle = '#f2efe6';
  ctx.font = `700 ${Math.max(10, Math.round(13.5 * s))}px "CaseUI", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(formatStampLabel(o.carrier || o.agency || o.header || 'TELECOM HTS — CALL DETAIL RECORD'), padX + 10 * s, y + hdrH * 0.46);

  ctx.font = `400 ${Math.max(8, Math.round(10 * s))}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(String(o.warrant || o.docket || 'HTS-407-B'), padX + innerW - 10 * s, y + hdrH * 0.46);
  y += hdrH + 10 * s;

  // Subscriber & IMEI metadata box
  const metaFs = Math.max(8.5, Math.round(10.5 * s));
  ctx.font = `400 ${metaFs}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#24211d';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  const metaLeft = [
    `SUBSCRIBER: ${o.subscriber || o.title || 'K. DEMİREL'}`,
    `MSISDN:     ${o.number || o.phone || '+90 532 407 19 94'}`,
  ];
  const metaRight = [
    `IMEI:   ${o.imei || '354892041190407'}`,
    `PERIOD: ${o.period || o.date || '13–14 NOV 1994'}`,
  ];
  const titleRect = { x: padX, y, w: innerW, h: metaFs * 2.8 };
  for (let i = 0; i < 2; i++) {
    ctx.textAlign = 'left';
    ctx.fillText(metaLeft[i], padX + 4 * s, y + i * metaFs * 1.42);
    ctx.textAlign = 'right';
    ctx.fillText(metaRight[i], padX + innerW - 4 * s, y + i * metaFs * 1.42);
  }
  y += metaFs * 3.2;

  // Table column layout: CALLER | CALLEE | TIMESTAMP | DUR | CELL TOWER
  const colSpecs = [
    { label: 'CALLER', x: 0.0, w: 0.22, align: 'left' },
    { label: 'CALLEE', x: 0.22, w: 0.22, align: 'left' },
    { label: 'TIMESTAMP', x: 0.44, w: 0.22, align: 'left' },
    { label: 'DUR', x: 0.66, w: 0.11, align: 'right' },
    { label: 'CELL TOWER', x: 0.79, w: 0.21, align: 'left' },
  ];

  const thH = Math.round(22 * s);
  ctx.fillStyle = '#d7d8cc';
  ctx.fillRect(padX, y, innerW, thH);
  ctx.strokeStyle = '#2a2824';
  ctx.lineWidth = 1.2 * s;
  ctx.strokeRect(padX, y, innerW, thH);

  const thFs = Math.max(8, Math.round(9.5 * s));
  ctx.font = `700 ${thFs}px "CaseUI", sans-serif`;
  ctx.fillStyle = '#1b1a18';
  ctx.textBaseline = 'middle';
  for (const col of colSpecs) {
    ctx.textAlign = col.align;
    const tx = col.align === 'right' ? padX + (col.x + col.w) * innerW - 4 * s : padX + col.x * innerW + 4 * s;
    ctx.fillText(col.label, tx, y + thH * 0.52);
  }
  y += thH;

  const defaultCalls = [
    { caller: '532-407-1994', callee: '533-812-0041', timestamp: '13.11 21:08:14', duration: '01:42', tower: 'IST-KAD-04' },
    { caller: '532-407-1994', callee: '542-901-7712', timestamp: '13.11 22:45:03', duration: '00:54', tower: 'IST-BES-11' },
    { caller: '532-407-1994', callee: '212-555-0198', timestamp: '14.11 01:17:49', duration: '04:18', tower: 'TR-PIER-04', suspicious: true },
    { caller: '542-901-7712', callee: '532-407-1994', timestamp: '14.11 02:39:11', duration: '00:29', tower: 'TR-PIER-04', suspicious: true },
    { caller: '532-407-1994', callee: '212-555-0198', timestamp: '14.11 03:12:06', duration: '02:05', tower: 'TR-YARD-09', suspicious: true },
    { caller: '532-407-1994', callee: '533-812-0041', timestamp: '14.11 06:51:33', duration: '01:11', tower: 'IST-KAD-02' },
    { caller: '535-204-8810', callee: '532-407-1994', timestamp: '14.11 08:14:22', duration: '00:38', tower: 'IST-KAD-02' },
    { caller: '532-407-1994', callee: '535-204-8810', timestamp: '14.11 09:02:47', duration: '03:20', tower: 'IST-SIS-07' },
  ];
  const rawCalls = Array.isArray(o.calls) && o.calls.length
    ? o.calls
    : Array.isArray(o.rows) && o.rows.length
      ? o.rows
      : Array.isArray(o.records) && o.records.length
        ? o.records
        : defaultCalls;

  const rowFs = Math.max(8, Math.round(9.8 * s));
  const rowH = Math.max(22 * s, rowFs * 2.35);
  const maxTableY = H - 62 * s;
  const lineRects = [];
  let flaggedCount = 0;

  for (let i = 0; i < rawCalls.length && y + rowH < maxTableY; i++) {
    const rec = typeof rawCalls[i] === 'string'
      ? { caller: rawCalls[i], callee: '', timestamp: '', duration: '', tower: '' }
      : (rawCalls[i] || {});
    const isSuspicious = Boolean(rec.suspicious || rec.flagged || rec.highlight);
    if (isSuspicious) flaggedCount++;

    // Alternating greenbar tint or crimson/amber alert highlight for suspicious calls
    if (isSuspicious) {
      ctx.fillStyle = 'rgba(202, 54, 42, 0.14)';
      ctx.fillRect(padX, y, innerW, rowH);
      ctx.fillStyle = '#9e1318';
      ctx.fillRect(padX, y, 4 * s, rowH);
    } else if ((i & 1) === 1) {
      ctx.fillStyle = 'rgba(136, 156, 134, 0.11)';
      ctx.fillRect(padX, y, innerW, rowH);
    }

    ctx.strokeStyle = 'rgba(54, 52, 46, 0.22)';
    ctx.lineWidth = 0.7 * s;
    ctx.beginPath();
    ctx.moveTo(padX, y + rowH);
    ctx.lineTo(padX + innerW, y + rowH);
    ctx.stroke();

    const vals = [
      String(rec.caller ?? rec.from ?? ''),
      String(rec.callee ?? rec.to ?? ''),
      String(rec.timestamp ?? rec.time ?? ''),
      String(rec.duration ?? rec.dur ?? ''),
      String(rec.tower ?? rec.cell ?? rec.cellId ?? ''),
    ];

    ctx.font = `${isSuspicious ? 700 : 400} ${rowFs}px "CaseTypewriter", monospace`;
    ctx.fillStyle = isSuspicious ? '#6e1014' : '#22201c';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < colSpecs.length; c++) {
      const col = colSpecs[c];
      ctx.textAlign = col.align;
      const tx = col.align === 'right' ? padX + (col.x + col.w) * innerW - 4 * s : padX + col.x * innerW + (c === 0 && isSuspicious ? 7 * s : 4 * s);
      const maxColW = col.w * innerW - 8 * s;
      ctx.fillText(vals[c], tx, y + rowH * 0.52, maxColW);
    }

    lineRects.push({
      text: vals.filter(Boolean).join(' '),
      x: padX,
      y: y + 1 * s,
      w: innerW,
      h: rowH - 2 * s,
      flagged: isSuspicious,
    });
    y += rowH;
  }

  // Vertical subtle column grid lines
  ctx.strokeStyle = 'rgba(54, 52, 46, 0.18)';
  ctx.lineWidth = 0.7 * s;
  for (let c = 1; c < colSpecs.length; c++) {
    const vx = padX + colSpecs[c].x * innerW;
    ctx.beginPath();
    ctx.moveTo(vx, titleRect.y + titleRect.h + 4 * s);
    ctx.lineTo(vx, y);
    ctx.stroke();
  }

  // Footer forensic summary
  const footY = H - 44 * s;
  ctx.strokeStyle = '#2a2824';
  ctx.lineWidth = 1.1 * s;
  ctx.beginPath(); ctx.moveTo(padX, footY); ctx.lineTo(padX + innerW, footY); ctx.stroke();
  ctx.font = `400 ${Math.max(8, Math.round(9.2 * s))}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#36322b';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`RECORDS: ${lineRects.length}   FLAGGED: ${flaggedCount}`, padX + 2 * s, footY + 7 * s);
  ctx.textAlign = 'right';
  ctx.fillText(String(o.footer || `AUTH: ${Math.floor(100000 + r() * 899999)}-HTS`), padX + innerW - 2 * s, footY + 7 * s);

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: paperBase });
  }

  const flaggedRect = lineRects.find((lr) => lr.flagged) || lineRects[Math.min(2, Math.max(0, lineRects.length - 1))];
  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    lineRects,
    titleRect,
    defaultRect: flaggedRect || { x: padX, y: H * 0.42, w: innerW, h: rowH },
  });

  _emitPrint(t0, W, H, 'printCallLog');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a forensic SMS / messaging / email transcript sheet (`chat_printout`)
 * with device extraction header, sender/timestamp headers, alternating message blocks,
 * Turkish UTF-8 wrapping, wear, and live annotations.
 * @param {object} [opts]
 */
export function printChatPrintout(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 2.2, 2.85, 240);
  const seed = hashSeed(o.id || o.thread || o.title || 'chat_printout', o.seed ?? 407);
  const s = W / 470;

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  const paperBase = o.paperColor || '#f2f0ea';

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.028,
    grain: 0.022,
    fibres: 0.35,
    specks: 0.30,
    vignette: 0.09,
  });

  const padX = Math.round(W * 0.08);
  const innerW = W - padX * 2;
  let y = Math.round(H * 0.055);

  // Forensic digital extraction header bar
  const hdrH = Math.round(34 * s);
  ctx.fillStyle = '#1d242c';
  ctx.fillRect(padX, y, innerW, hdrH);
  ctx.fillStyle = '#486b8a';
  ctx.fillRect(padX, y + hdrH - 3 * s, innerW, 3 * s);

  ctx.fillStyle = '#f3f2ed';
  ctx.font = `700 ${Math.max(10, Math.round(13 * s))}px "CaseUI", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(formatStampLabel(o.platform || o.header || 'FORENSIC MESSAGE TRANSCRIPT'), padX + 10 * s, y + hdrH * 0.48);

  ctx.font = `400 ${Math.max(8, Math.round(9.5 * s))}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(String(o.exhibit || o.docket || 'EXT-MSG-04'), padX + innerW - 10 * s, y + hdrH * 0.48);
  y += hdrH + 9 * s;

  // Device & Thread metadata
  const metaFs = Math.max(8.5, Math.round(10 * s));
  ctx.font = `400 ${metaFs}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#30343a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`THREAD: ${o.thread || o.title || 'ENCRYPTED CHAT — DOCK #4'}`, padX, y);
  y += metaFs * 1.38;
  ctx.fillText(`DEVICE: ${o.device || 'HANDSET #02'}   DATE: ${o.date || '14 NOV 1994'}`, padX, y);
  const titleRect = { x: padX, y: y - metaFs * 1.4, w: innerW, h: metaFs * 2.8 };
  y += metaFs * 1.7;

  ctx.strokeStyle = 'rgba(34, 42, 52, 0.35)';
  ctx.lineWidth = 1.1 * s;
  ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(padX + innerW, y); ctx.stroke();
  y += 12 * s;

  const defaultMessages = [
    { sender: 'S. KAYA', time: '02:14', text: 'Depo kapısındaki nöbet değişimi tamamlandı mı? Çıkış temiz olmalı.', side: 'left' },
    { sender: 'K. DEMİREL', time: '02:16', text: 'Kamera 04 kör noktada. Vagon mührü 02:45 gibi açılacak.', side: 'right', flagged: true },
    { sender: 'S. KAYA', time: '02:19', text: 'Anahtarı iskele dolabına bırak, kayıt defterine imza atma.', side: 'left' },
    { sender: 'K. DEMİREL', time: '02:51', text: 'İşlem tamam. Transfer fişini imha ettim, kuzey hattından ayrılıyorum.', side: 'right', flagged: true },
    { sender: 'S. KAYA', time: '03:04', text: 'Bu numarayı sabaha kadar kapat.', side: 'left' },
  ];
  const rawMsgs = Array.isArray(o.messages) && o.messages.length
    ? o.messages
    : Array.isArray(o.entries) && o.entries.length
      ? o.entries
      : Array.isArray(o.lines) && o.lines.length
        ? o.lines.map((ln, idx) => (typeof ln === 'string' ? { sender: idx % 2 === 0 ? 'SENDER A' : 'SENDER B', time: `02:${10 + idx * 4}`, text: ln, side: idx % 2 === 0 ? 'left' : 'right' } : ln))
        : defaultMessages;

  const senderFs = Math.max(8, Math.round(9.5 * s));
  const msgFs = Math.max(9.5, Math.round(11.5 * s));
  const msgLH = msgFs * 1.36;
  const maxBodyY = H - 46 * s;
  const lineRects = [];

  for (let i = 0; i < rawMsgs.length; i++) {
    const m = typeof rawMsgs[i] === 'string' ? { sender: 'UNKNOWN', time: '', text: rawMsgs[i], side: i % 2 === 0 ? 'left' : 'right' } : (rawMsgs[i] || {});
    const isRight = m.outgoing === true || m.side === 'right' || (m.incoming !== true && m.side !== 'left' && (i & 1) === 1);
    const isFlagged = Boolean(m.flagged || m.suspicious || m.highlight);

    const bubbleW = innerW * 0.80;
    const bubbleX = isRight ? padX + innerW - bubbleW : padX;
    const padInner = 9 * s;

    ctx.font = `400 ${msgFs}px "CaseTypewriter", monospace`;
    const bodyText = String(m.text ?? m.body ?? m.message ?? '');
    const wrapped = wrapText(ctx, bodyText, bubbleW - padInner * 2).slice(0, 4);
    const blockH = padInner * 1.5 + senderFs * 1.45 + wrapped.length * msgLH + 6 * s;
    if (y + blockH > maxBodyY) break;

    // Subtle forensic printout message block background + left/right accent bar
    ctx.fillStyle = isFlagged
      ? 'rgba(182, 34, 38, 0.11)'
      : isRight
        ? 'rgba(222, 214, 196, 0.56)'
        : 'rgba(216, 224, 232, 0.54)';
    ctx.fillRect(bubbleX, y, bubbleW, blockH);

    ctx.strokeStyle = isFlagged ? 'rgba(158, 22, 26, 0.55)' : 'rgba(54, 62, 72, 0.28)';
    ctx.lineWidth = 0.9 * s;
    ctx.strokeRect(bubbleX, y, bubbleW, blockH);

    ctx.fillStyle = isFlagged ? '#9e1318' : isRight ? '#5a4a36' : '#354f68';
    ctx.fillRect(isRight ? bubbleX + bubbleW - 3.5 * s : bubbleX, y, 3.5 * s, blockH);

    // Sender & timestamp header row
    const hdrY = y + 6 * s;
    ctx.font = `700 ${senderFs}px "CaseUI", sans-serif`;
    ctx.fillStyle = isFlagged ? '#851317' : '#242930';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(String(m.sender || m.from || (isRight ? 'TARGET' : 'CONTACT')), bubbleX + padInner, hdrY);

    ctx.font = `400 ${senderFs}px "CaseTypewriter", monospace`;
    ctx.fillStyle = '#545860';
    ctx.textAlign = 'right';
    ctx.fillText(String(m.time || m.timestamp || ''), bubbleX + bubbleW - padInner, hdrY);

    // Body text lines
    ctx.font = `400 ${msgFs}px "CaseTypewriter", monospace`;
    ctx.fillStyle = '#1b1d20';
    ctx.textAlign = 'left';
    const textY = hdrY + senderFs * 1.5;
    for (let li = 0; li < wrapped.length; li++) {
      ctx.fillText(wrapped[li], bubbleX + padInner, textY + li * msgLH);
    }

    lineRects.push({
      text: `${m.sender || ''} ${bodyText}`.trim(),
      x: bubbleX,
      y,
      w: bubbleW,
      h: blockH,
      flagged: isFlagged,
    });
    y += blockH + 9 * s;
  }

  // Forensic integrity footer
  const footY = H - 30 * s;
  ctx.strokeStyle = 'rgba(40, 44, 52, 0.35)';
  ctx.lineWidth = 0.8 * s;
  ctx.beginPath(); ctx.moveTo(padX, footY); ctx.lineTo(padX + innerW, footY); ctx.stroke();
  ctx.font = `400 ${Math.max(7.5, Math.round(8.8 * s))}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#4a4e56';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(o.footer || 'LOG INTEGRITY: VERIFIED • READ-ONLY EXTRACTION'), padX, footY + 6 * s);

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: paperBase });
  }

  const flaggedRect = lineRects.find((lr) => lr.flagged) || lineRects[Math.min(1, Math.max(0, lineRects.length - 1))];
  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    lineRects,
    titleRect,
    defaultRect: flaggedRect || { x: padX, y: H * 0.38, w: innerW, h: 48 * s },
  });

  _emitPrint(t0, W, H, 'printChatPrintout');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a financial bank statement / wire transfer ledger (`bank_statement`)
 * with institutional crest, account/IBAN header, date/description/debit/credit columns,
 * flagged transfers, closing balance box, wear, and live annotations.
 * @param {object} [opts]
 */
export function printBankStatement(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 2.35, 2.9, 240);
  const seed = hashSeed(o.id || o.account || o.iban || o.title || 'bank_statement', o.seed ?? 407);
  const s = W / 500;

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  const paperBase = o.paperColor || '#f4f0e6';

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.036,
    grain: 0.024,
    fibres: 0.48,
    specks: 0.42,
    vignette: 0.11,
  });

  const padX = Math.round(W * 0.075);
  const innerW = W - padX * 2;
  let y = Math.round(H * 0.055);

  // Institutional dark navy header + subtle gold ledger trim
  const hdrH = Math.round(42 * s);
  ctx.fillStyle = '#182638';
  ctx.fillRect(padX, y, innerW, hdrH);
  ctx.fillStyle = '#b4924c';
  ctx.fillRect(padX, y + hdrH - 3.5 * s, innerW, 3.5 * s);

  // Minimal institutional geometric crest
  const cx = padX + 20 * s;
  const cy = y + hdrH * 0.47;
  ctx.strokeStyle = '#d9bf82';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath(); ctx.arc(cx, cy, 10 * s, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 5 * s, cy + 4 * s); ctx.lineTo(cx, cy - 6 * s); ctx.lineTo(cx + 5 * s, cy + 4 * s); ctx.closePath(); ctx.stroke();

  ctx.fillStyle = '#f5f1e6';
  ctx.font = `700 ${Math.max(10, Math.round(14 * s))}px "CaseNews", serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(formatStampLabel(o.bank || o.institution || 'CONTINENTAL COMMERCIAL BANK'), padX + 38 * s, y + hdrH * 0.36);

  ctx.font = `400 ${Math.max(8, Math.round(9.5 * s))}px "CaseUI", sans-serif`;
  ctx.fillStyle = '#d6ceb8';
  ctx.fillText(formatStampLabel(o.header || 'STATEMENT OF ACCOUNT — WIRE TRANSFER LEDGER'), padX + 38 * s, y + hdrH * 0.72);
  y += hdrH + 10 * s;

  // Account / IBAN summary frame
  const acctBoxH = Math.round(52 * s);
  ctx.fillStyle = 'rgba(224, 218, 202, 0.45)';
  ctx.fillRect(padX, y, innerW, acctBoxH);
  ctx.strokeStyle = 'rgba(24, 38, 56, 0.35)';
  ctx.lineWidth = 1 * s;
  ctx.strokeRect(padX, y, innerW, acctBoxH);

  const metaFs = Math.max(8.5, Math.round(10 * s));
  ctx.font = `400 ${metaFs}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#1e2024';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(`HOLDER: ${o.holder || o.accountHolder || o.title || 'NORTH LINE HOLDINGS LTD.'}`, padX + 8 * s, y + 7 * s);
  ctx.fillText(`IBAN:   ${o.iban || o.account || 'TR42 0006 4000 0011 4079 1994 02'}`, padX + 8 * s, y + 23 * s);
  ctx.fillText(`PERIOD: ${o.period || o.date || '01 NOV 1994 — 30 NOV 1994'}`, padX + 8 * s, y + 38 * s);
  ctx.textAlign = 'right';
  ctx.fillText(`CCY: ${o.currency || 'USD'}`, padX + innerW - 8 * s, y + 7 * s);
  ctx.fillText(`BIC: ${o.swift || 'CCBKTRIS'}`, padX + innerW - 8 * s, y + 38 * s);
  const titleRect = { x: padX, y, w: innerW, h: acctBoxH };
  y += acctBoxH + 12 * s;

  // Ledger table headers: DATE | DESCRIPTION | DEBIT | CREDIT
  const cols = [
    { label: 'DATE', x: 0.0, w: 0.18, align: 'left' },
    { label: 'DESCRIPTION / WIRE REF', x: 0.18, w: 0.46, align: 'left' },
    { label: 'DEBIT', x: 0.64, w: 0.18, align: 'right' },
    { label: 'CREDIT', x: 0.82, w: 0.18, align: 'right' },
  ];

  const thH = Math.round(22 * s);
  ctx.fillStyle = '#243447';
  ctx.fillRect(padX, y, innerW, thH);
  ctx.fillStyle = '#f2eee4';
  ctx.font = `700 ${Math.max(8, Math.round(9.5 * s))}px "CaseUI", sans-serif`;
  ctx.textBaseline = 'middle';
  for (const c of cols) {
    ctx.textAlign = c.align;
    const tx = c.align === 'right' ? padX + (c.x + c.w) * innerW - 5 * s : padX + c.x * innerW + 5 * s;
    ctx.fillText(c.label, tx, y + thH * 0.52);
  }
  y += thH;

  const defaultTx = [
    { date: '02 NOV', description: 'OPENING BALANCE FORWARD', debit: '', credit: '142,500.00' },
    { date: '06 NOV', description: 'HARBOR STORAGE LEASE #407', debit: '8,400.00', credit: '' },
    { date: '09 NOV', description: 'FREIGHT CUSTOMS CLEARING', debit: '3,250.00', credit: '' },
    { date: '13 NOV', description: 'SWIFT WIRE — OFFSHORE SHELL #88', debit: '94,000.00', credit: '', flagged: true },
    { date: '14 NOV', description: 'CASHIER CHECK — BEARER NO. 4072', debit: '22,500.00', credit: '', flagged: true },
    { date: '15 NOV', description: 'INBOUND WIRE — VARDAR MARITIME', debit: '', credit: '18,200.00' },
    { date: '19 NOV', description: 'RAIL SIDING SURCHARGE', debit: '1,180.00', credit: '' },
  ];
  const rawTx = Array.isArray(o.transactions) && o.transactions.length
    ? o.transactions
    : Array.isArray(o.rows) && o.rows.length
      ? o.rows
      : Array.isArray(o.entries) && o.entries.length
        ? o.entries
        : defaultTx;

  const rowFs = Math.max(8.5, Math.round(10 * s));
  const rowH = Math.max(24 * s, rowFs * 2.5);
  const maxTableY = H - 84 * s;
  const lineRects = [];

  for (let i = 0; i < rawTx.length && y + rowH < maxTableY; i++) {
    const tx = typeof rawTx[i] === 'string'
      ? { date: '', description: rawTx[i], debit: '', credit: '' }
      : (rawTx[i] || {});
    const isFlagged = Boolean(tx.flagged || tx.suspicious || tx.highlight);

    if (isFlagged) {
      ctx.fillStyle = 'rgba(188, 34, 38, 0.13)';
      ctx.fillRect(padX, y, innerW, rowH);
      ctx.fillStyle = '#9e1318';
      ctx.fillRect(padX, y, 4 * s, rowH);
    } else if ((i & 1) === 1) {
      ctx.fillStyle = 'rgba(24, 38, 56, 0.045)';
      ctx.fillRect(padX, y, innerW, rowH);
    }

    ctx.strokeStyle = 'rgba(34, 46, 62, 0.20)';
    ctx.lineWidth = 0.7 * s;
    ctx.beginPath(); ctx.moveTo(padX, y + rowH); ctx.lineTo(padX + innerW, y + rowH); ctx.stroke();

    const debitStr = tx.debit !== undefined && tx.debit !== '' ? String(tx.debit) : (tx.type === 'debit' && tx.amount ? String(tx.amount) : '');
    const creditStr = tx.credit !== undefined && tx.credit !== '' ? String(tx.credit) : (tx.type === 'credit' && tx.amount ? String(tx.amount) : '');
    const vals = [
      String(tx.date ?? ''),
      String(tx.description ?? tx.desc ?? tx.ref ?? ''),
      debitStr,
      creditStr,
    ];

    ctx.font = `${isFlagged ? 700 : 400} ${rowFs}px "CaseTypewriter", monospace`;
    ctx.textBaseline = 'middle';
    for (let c = 0; c < cols.length; c++) {
      const col = cols[c];
      ctx.textAlign = col.align;
      ctx.fillStyle = isFlagged ? '#751014' : c === 2 && debitStr ? '#4a1f1c' : c === 3 && creditStr ? '#18442a' : '#202226';
      const txX = col.align === 'right' ? padX + (col.x + col.w) * innerW - 5 * s : padX + col.x * innerW + (c === 0 && isFlagged ? 8 * s : 5 * s);
      ctx.fillText(vals[c], txX, y + rowH * 0.52, col.w * innerW - 10 * s);
    }

    lineRects.push({
      text: vals.filter(Boolean).join(' '),
      x: padX,
      y: y + 1 * s,
      w: innerW,
      h: rowH - 2 * s,
      flagged: isFlagged,
    });
    y += rowH;
  }

  // Closing Balance summary box
  const sumY = H - 72 * s;
  const sumH = 44 * s;
  ctx.fillStyle = 'rgba(24, 38, 56, 0.08)';
  ctx.fillRect(padX, sumY, innerW, sumH);
  ctx.strokeStyle = '#182638';
  ctx.lineWidth = 1.2 * s;
  ctx.strokeRect(padX, sumY, innerW, sumH);

  ctx.font = `700 ${Math.max(9.5, Math.round(11.5 * s))}px "CaseUI", sans-serif`;
  ctx.fillStyle = '#182638';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('CLOSING LEDGER BALANCE', padX + 10 * s, sumY + sumH * 0.36);

  ctx.font = `700 ${Math.max(10.5, Math.round(13.5 * s))}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(String(o.closingBalance || o.balance || '$31,370.00'), padX + innerW - 10 * s, sumY + sumH * 0.36);

  ctx.font = `400 ${Math.max(7.5, Math.round(8.8 * s))}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#4a4c52';
  ctx.textAlign = 'left';
  ctx.fillText(String(o.auditNote || 'CERTIFIED ARCHIVE EXTRACT — FINANCIAL CRIMES UNIT'), padX + 10 * s, sumY + sumH * 0.76);

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: paperBase });
  }

  const flaggedRect = lineRects.find((lr) => lr.flagged) || lineRects[Math.min(3, Math.max(0, lineRects.length - 1))];
  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    lineRects,
    titleRect,
    defaultRect: flaggedRect || { x: padX, y: H * 0.45, w: innerW, h: rowH },
  });

  _emitPrint(t0, W, H, 'printBankStatement');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints an archival photocopied ID / passport / deed sheet (`id_card`):
 * monochrome darkroom portrait inset, official double guilloche border, serial/MRZ lines,
 * faint photocopy scanner glass streak & edge toner dust, wear, and live annotations.
 * @param {object} [opts]
 */
export function printIdCard(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 2.55, 1.85, 250);
  const seed = hashSeed(o.id || o.idNumber || o.name || 'id_card', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = Math.min(W / 540, H / 390);

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  const paperBase = o.paperColor || '#ebe7dc';

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.042,
    grain: 0.036,
    fibres: 0.55,
    specks: 0.85,
    vignette: 0.16,
  });

  // Subtle photocopy scanner edge shadow & toner bed artifacts
  const edgeShade = ctx.createLinearGradient(0, 0, W, 0);
  edgeShade.addColorStop(0, 'rgba(18, 18, 20, 0.24)');
  edgeShade.addColorStop(0.04, 'rgba(18, 18, 20, 0)');
  edgeShade.addColorStop(0.96, 'rgba(18, 18, 20, 0)');
  edgeShade.addColorStop(1, 'rgba(18, 18, 20, 0.20)');
  ctx.fillStyle = edgeShade;
  ctx.fillRect(0, 0, W, H);

  // Slightly crooked photocopied official card frame
  const cardW = W * 0.86;
  const cardH = H * 0.80;
  const cardX = (W - cardW) * 0.5;
  const cardY = (H - cardH) * 0.48;

  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.rotate((r() - 0.5) * 0.026);
  ctx.translate(-W * 0.5, -H * 0.5);

  // Photocopied card perimeter drop edge
  ctx.fillStyle = 'rgba(26, 26, 28, 0.20)';
  ctx.fillRect(cardX + 3 * s, cardY + 3 * s, cardW, cardH);
  ctx.fillStyle = '#e5e0d4';
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Official double guilloche-inspired security border
  ctx.strokeStyle = '#252422';
  ctx.lineWidth = 2.0 * s;
  ctx.strokeRect(cardX, cardY, cardW, cardH);
  ctx.lineWidth = 0.85 * s;
  ctx.strokeRect(cardX + 5 * s, cardY + 5 * s, cardW - 10 * s, cardH - 10 * s);

  // Faint geometric security hatch pattern across card background
  ctx.strokeStyle = 'rgba(42, 42, 46, 0.065)';
  ctx.lineWidth = 0.7 * s;
  for (let gx = cardX + 10 * s; gx < cardX + cardW - 10 * s; gx += 12 * s) {
    ctx.beginPath();
    ctx.moveTo(gx, cardY + 6 * s);
    ctx.lineTo(gx, cardY + cardH - 6 * s);
    ctx.stroke();
  }

  // Official document banner bar
  const banH = Math.round(32 * s);
  ctx.fillStyle = '#232426';
  ctx.fillRect(cardX + 6 * s, cardY + 6 * s, cardW - 12 * s, banH);
  ctx.fillStyle = '#f0ece2';
  ctx.font = `700 ${Math.max(10, Math.round(13.5 * s))}px "CaseUI", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(formatStampLabel(o.docType || o.header || 'OFFICIAL IDENTITY RECORD — PHOTOCOPY'), cardX + 16 * s, cardY + 6 * s + banH * 0.52);

  ctx.font = `400 ${Math.max(8.5, Math.round(10 * s))}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(String(o.serial || o.idNumber || 'NO. 407-8814'), cardX + cardW - 16 * s, cardY + 6 * s + banH * 0.52);

  // Monochrome darkroom portrait inset (left side)
  const portX = cardX + 18 * s;
  const portY = cardY + banH + 18 * s;
  const portW = Math.round(cardW * 0.28);
  const portH = Math.round(cardH * 0.52);
  const rawPortrait = o.photo || o.image || generateNoirPhoto(o.photoPreset || 'suspect_male', portW, portH, seed + 13, { osd: false });
  const monoPortrait = developLoadedImage(rawPortrait, {
    style: 'archival_gloss',
    width: portW,
    height: portH,
    seed: seed + 13,
    contrast: 1.38,
    sepia: 0.05,
    grain: 0.065,
  });
  ctx.drawImage(monoPortrait, portX, portY, portW, portH);
  ctx.strokeStyle = '#1f1f22';
  ctx.lineWidth = 1.4 * s;
  ctx.strokeRect(portX, portY, portW, portH);

  // Official circular archival notary seal overlapping lower-right portrait corner
  const sealX = portX + portW - 4 * s;
  const sealY = portY + portH - 4 * s;
  const sealR = 22 * s;
  ctx.strokeStyle = 'rgba(42, 42, 48, 0.52)';
  ctx.lineWidth = 1.3 * s;
  ctx.beginPath(); ctx.arc(sealX, sealY, sealR, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 0.7 * s;
  ctx.beginPath(); ctx.arc(sealX, sealY, sealR * 0.76, 0, Math.PI * 2); ctx.stroke();
  ctx.font = `700 ${Math.max(6, Math.round(7.5 * s))}px "CaseUI", sans-serif`;
  ctx.fillStyle = 'rgba(38, 38, 44, 0.56)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ARCHIVE', sealX, sealY - 3 * s);
  ctx.fillText('VERIFIED', sealX, sealY + 5 * s);

  // Structured official identity fields (right side)
  const fx = portX + portW + 18 * s;
  const fw = cardX + cardW - fx - 16 * s;
  let fy = portY;
  const defaultFields = [
    ['SURNAME / SOYADI', o.surname || (o.name ? String(o.name).split(' ').slice(-1)[0] : 'DEMİREL')],
    ['GIVEN NAME / ADI', o.givenName || (o.name ? String(o.name).split(' ').slice(0, -1).join(' ') || o.name : 'KEMAL')],
    ['ID / DOC NUMBER', o.idNumber || o.serial || 'TR-407918442'],
    ['DATE OF BIRTH', o.dob || '19.04.1961'],
    ['NATIONALITY / REG', o.nationality || o.registry || 'TUR • İSTANBUL'],
    ['ISSUED / EXPIRY', `${o.issued || '12.06.1989'}  /  ${o.expiry || '12.06.1999'}`],
  ];
  const fields = Array.isArray(o.fields) && o.fields.length
    ? o.fields.map((f) => (Array.isArray(f) ? f : [String(f.label || f.key || ''), String(f.value || '')]))
    : defaultFields;

  const lblFs = Math.max(7, Math.round(8.2 * s));
  const valFs = Math.max(9.5, Math.round(12 * s));
  const fieldStep = Math.min(27 * s, (portH + 8 * s) / Math.max(4, fields.length));
  const lineRects = [];

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (let i = 0; i < fields.length && fy + fieldStep <= cardY + cardH - 52 * s; i++) {
    const [k, v] = fields[i];
    ctx.font = `700 ${lblFs}px "CaseUI", sans-serif`;
    ctx.fillStyle = '#4e4c48';
    ctx.fillText(formatStampLabel(k), fx, fy);

    ctx.font = `700 ${valFs}px "CaseTypewriter", monospace`;
    ctx.fillStyle = '#18181a';
    ctx.fillText(String(v), fx, fy + lblFs * 1.15, fw);

    ctx.strokeStyle = 'rgba(42, 42, 46, 0.22)';
    ctx.lineWidth = 0.7 * s;
    ctx.beginPath();
    ctx.moveTo(fx, fy + fieldStep - 3 * s);
    ctx.lineTo(fx + fw, fy + fieldStep - 3 * s);
    ctx.stroke();

    lineRects.push({ text: `${k} ${v}`, x: fx - 2 * s, y: fy, w: fw + 4 * s, h: fieldStep - 2 * s });
    fy += fieldStep;
  }

  // Machine Readable Zone (ICAO 2-line MRZ strip at bottom of card)
  const mrzY = cardY + cardH - 42 * s;
  ctx.fillStyle = 'rgba(210, 206, 196, 0.55)';
  ctx.fillRect(cardX + 10 * s, mrzY, cardW - 20 * s, 32 * s);
  const mrzFs = Math.max(8.5, Math.round(10.5 * s));
  ctx.font = `400 ${mrzFs}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#1d1d20';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const mrz1 = String(o.mrz1 || `IDTUR${String(o.idNumber || '407918442').replace(/[^A-Z0-9]/gi, '').toUpperCase()}<<<<<<<<<<<<<<<`).slice(0, 38);
  const mrz2 = String(o.mrz2 || `6104194M9906128TUR<<<<<<<<<<<4072`).slice(0, 38);
  ctx.fillText(mrz1, cardX + 16 * s, mrzY + 4 * s, cardW - 32 * s);
  ctx.fillText(mrz2, cardX + 16 * s, mrzY + 4 * s + mrzFs * 1.28, cardW - 32 * s);
  ctx.restore();

  // Faint vertical photocopy scanner glass streak & subtle toner dust specks across sheet
  ctx.save();
  const streakX = W * (0.28 + r() * 0.44);
  const streakG = ctx.createLinearGradient(streakX - 6 * s, 0, streakX + 6 * s, 0);
  streakG.addColorStop(0, 'rgba(30, 30, 34, 0)');
  streakG.addColorStop(0.45, 'rgba(30, 30, 34, 0.08)');
  streakG.addColorStop(0.55, 'rgba(30, 30, 34, 0.14)');
  streakG.addColorStop(1, 'rgba(30, 30, 34, 0)');
  ctx.fillStyle = streakG;
  ctx.fillRect(streakX - 6 * s, 0, 12 * s, H);

  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = `rgba(24, 24, 28, ${(0.08 + r() * 0.18).toFixed(2)})`;
    ctx.fillRect(r() * W, r() * H, (0.6 + r() * 1.5) * s, (0.6 + r() * 1.5) * s);
  }
  ctx.restore();

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: paperBase });
  }

  const photoRect = { x: portX, y: portY, w: portW, h: portH };
  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    lineRects,
    photoRect,
    titleRect: lineRects[0] || { x: fx, y: portY, w: fw, h: 28 * s },
    defaultRect: photoRect,
  });

  _emitPrint(t0, W, H, 'printIdCard');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

function traceRoundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Prints a forensic audio cassette exhibit card (`audio_cassette`):
 * detailed top-down cassette shell with dual tape reels & handwritten side label,
 * printed acoustic waveform trace with timecode grid, and timecoded transcript snippet.
 * @param {object} [opts]
 */
export function printAudioCassette(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 2.55, 1.95, 250);
  const seed = hashSeed(o.id || o.tapeId || o.title || 'audio_cassette', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = Math.min(W / 540, H / 410);

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  const paperBase = o.paperColor || '#ece5d4';

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.04,
    grain: 0.03,
    fibres: 0.65,
    specks: 0.55,
    vignette: 0.13,
  });

  const pad = Math.round(18 * s);
  const innerW = W - pad * 2;

  // --- Top Half: Physical Audio Cassette Shell Rendering ---
  const shellW = innerW * 0.94;
  const shellH = Math.round(H * 0.52);
  const shellX = (W - shellW) * 0.5;
  const shellY = pad;
  const rad = 10 * s;

  // Soft cast shadow under cassette housing
  ctx.fillStyle = 'rgba(18, 14, 10, 0.28)';
  traceRoundRect(ctx, shellX + 4 * s, shellY + 5 * s, shellW, shellH, rad);
  ctx.fill();

  // Matte charcoal-black molded cassette housing
  const bodyG = ctx.createLinearGradient(shellX, shellY, shellX, shellY + shellH);
  bodyG.addColorStop(0, '#2a2d32');
  bodyG.addColorStop(0.5, '#1b1d21');
  bodyG.addColorStop(1, '#121417');
  ctx.fillStyle = bodyG;
  traceRoundRect(ctx, shellX, shellY, shellW, shellH, rad);
  ctx.fill();
  ctx.strokeStyle = 'rgba(210, 216, 224, 0.22)';
  ctx.lineWidth = 1.2 * s;
  ctx.stroke();

  // Corner Philips screws (5 molded rivets)
  const screwPts = [
    [shellX + 12 * s, shellY + 12 * s],
    [shellX + shellW - 12 * s, shellY + 12 * s],
    [shellX + 12 * s, shellY + shellH - 12 * s],
    [shellX + shellW - 12 * s, shellY + shellH - 12 * s],
    [shellX + shellW * 0.5, shellY + shellH - 12 * s],
  ];
  for (const [sx, sy] of screwPts) {
    ctx.fillStyle = '#4f545c';
    ctx.beginPath(); ctx.arc(sx, sy, 3.6 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#111316';
    ctx.lineWidth = 1 * s;
    ctx.beginPath();
    ctx.moveTo(sx - 2 * s, sy); ctx.lineTo(sx + 2 * s, sy);
    ctx.moveTo(sx, sy - 2 * s); ctx.lineTo(sx, sy + 2 * s);
    ctx.stroke();
  }

  // Printed cream/amber cassette side-A paper label sticker
  const lblX = shellX + shellW * 0.065;
  const lblY = shellY + shellH * 0.085;
  const lblW = shellW * 0.87;
  const lblH = shellH * 0.62;
  ctx.fillStyle = '#efe5ca';
  traceRoundRect(ctx, lblX, lblY, lblW, lblH, 5 * s);
  ctx.fill();

  // Crimson & dark charcoal label header stripe
  const stripeH = lblH * 0.24;
  ctx.fillStyle = '#8f171b';
  ctx.fillRect(lblX, lblY + stripeH * 0.72, lblW, stripeH * 0.34);
  ctx.fillStyle = '#242320';
  ctx.fillRect(lblX, lblY, lblW, stripeH * 0.72);

  // Side A badge + C-60 tape code
  ctx.fillStyle = '#f3ebd8';
  ctx.font = `700 ${Math.max(8.5, Math.round(11 * s))}px "CaseUI", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(formatStampLabel(o.sideLabel || 'SIDE A  •  FORENSIC EVIDENCE TAPE'), lblX + 10 * s, lblY + stripeH * 0.36);
  ctx.textAlign = 'right';
  ctx.font = `700 ${Math.max(8, Math.round(10 * s))}px "CaseTypewriter", monospace`;
  ctx.fillText(String(o.tapeId || o.duration || 'C-60  03:14'), lblX + lblW - 10 * s, lblY + stripeH * 0.36);

  // Handwritten cassette label title
  ctx.fillStyle = '#1b2238';
  ctx.font = `400 ${Math.max(12, Math.round(18 * s))}px "CaseHand", cursive`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(o.title || o.label || 'Intercepted Wiretap — North Depot'), lblX + 12 * s, lblY + stripeH + 5 * s, lblW - 24 * s);

  // Recessed central magnetic-tape viewing window & dual toothed spool hubs
  const winW = lblW * 0.56;
  const winH = lblH * 0.44;
  const winX = shellX + (shellW - winW) * 0.5;
  const winY = lblY + lblH - winH - 6 * s;
  ctx.fillStyle = '#121316';
  traceRoundRect(ctx, winX, winY, winW, winH, 5 * s);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 214, 198, 0.35)';
  ctx.lineWidth = 1.2 * s;
  ctx.stroke();

  const reelY = winY + winH * 0.5;
  const leftReelX = winX + winW * 0.24;
  const rightReelX = winX + winW * 0.76;
  const spoolR = winH * 0.34;

  // Magnetic brown-black tape packs around reels (left thicker than right)
  for (const [rx, packR] of [[leftReelX, spoolR * 1.65], [rightReelX, spoolR * 1.25]]) {
    ctx.save();
    traceRoundRect(ctx, winX + 2, winY + 2, winW - 4, winH - 4, 4 * s);
    ctx.clip();
    ctx.fillStyle = '#2c1e16';
    ctx.beginPath(); ctx.arc(rx, reelY, packR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(92, 66, 48, 0.35)';
    ctx.lineWidth = 1 * s;
    ctx.beginPath(); ctx.arc(rx, reelY, packR * 0.85, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // White plastic toothed hub
    ctx.fillStyle = '#e5e0d2';
    ctx.beginPath(); ctx.arc(rx, reelY, spoolR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#151619';
    ctx.beginPath(); ctx.arc(rx, reelY, spoolR * 0.56, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e5e0d2';
    ctx.lineWidth = 2 * s;
    for (let t = 0; t < 6; t++) {
      const a = (t / 6) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(rx + Math.cos(a) * spoolR * 0.42, reelY + Math.sin(a) * spoolR * 0.42);
      ctx.lineTo(rx + Math.cos(a) * spoolR * 0.68, reelY + Math.sin(a) * spoolR * 0.68);
      ctx.stroke();
    }
  }

  // Bottom trapezoid tape head bridge
  const brTopW = shellW * 0.54;
  const brBotW = shellW * 0.64;
  const brH = shellH * 0.22;
  const brY = shellY + shellH - brH;
  ctx.fillStyle = '#22252a';
  ctx.beginPath();
  ctx.moveTo(shellX + (shellW - brTopW) * 0.5, brY);
  ctx.lineTo(shellX + (shellW + brTopW) * 0.5, brY);
  ctx.lineTo(shellX + (shellW + brBotW) * 0.5, shellY + shellH);
  ctx.lineTo(shellX + (shellW - brBotW) * 0.5, shellY + shellH);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 224, 232, 0.14)';
  ctx.stroke();

  // Capstan guide holes inside bridge
  ctx.fillStyle = '#0c0d10';
  for (const fx of [0.32, 0.43, 0.57, 0.68]) {
    ctx.beginPath();
    ctx.arc(shellX + shellW * fx, brY + brH * 0.58, (fx === 0.32 || fx === 0.68 ? 5.2 : 3.5) * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- Bottom Half: Printed Forensic Acoustic Waveform Trace & Transcript Snippet ---
  const waveY = shellY + shellH + 14 * s;
  const waveH = Math.round(H * 0.19);
  ctx.fillStyle = '#171c20';
  ctx.fillRect(pad, waveY, innerW, waveH);
  ctx.strokeStyle = '#2e353a';
  ctx.lineWidth = 1.1 * s;
  ctx.strokeRect(pad, waveY, innerW, waveH);

  // Subtle oscilloscope grid
  ctx.strokeStyle = 'rgba(130, 178, 166, 0.14)';
  ctx.lineWidth = 0.7 * s;
  for (let gx = 1; gx < 10; gx++) {
    const x = pad + (innerW * gx) / 10;
    ctx.beginPath(); ctx.moveTo(x, waveY); ctx.lineTo(x, waveY + waveH); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(pad, waveY + waveH * 0.5); ctx.lineTo(pad + innerW, waveY + waveH * 0.5); ctx.stroke();

  // Speech-burst waveform envelope + highlighted anomaly segment
  const bars = 96;
  const barStep = (innerW - 12 * s) / bars;
  const midY = waveY + waveH * 0.5;
  const anomStart = Math.round(bars * 0.48);
  const anomEnd = Math.round(bars * 0.72);
  for (let i = 0; i < bars; i++) {
    const u = i / bars;
    const burst =
      0.22 +
      0.55 * Math.pow(Math.max(0, Math.sin(u * Math.PI * 7.2 + seed * 0.1)), 2) +
      0.38 * Math.pow(Math.max(0, Math.sin(u * Math.PI * 19.5 - seed * 0.2)), 2);
    const amp = clamp(burst * (0.35 + r() * 0.65), 0.06, 0.92) * (waveH * 0.44);
    const isAnom = i >= anomStart && i <= anomEnd;
    ctx.fillStyle = isAnom ? 'rgba(218, 66, 62, 0.90)' : 'rgba(154, 214, 194, 0.82)';
    const bx = pad + 6 * s + i * barStep;
    ctx.fillRect(bx, midY - amp, Math.max(1.2, barStep * 0.65), amp * 2);
  }

  // Timecode tick markers
  const tcFs = Math.max(7.5, Math.round(8.5 * s));
  ctx.font = `400 ${tcFs}px "CaseTypewriter", monospace`;
  ctx.fillStyle = 'rgba(210, 232, 224, 0.78)';
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  ctx.fillText(String(o.timecodeStart || '00:00'), pad + 5 * s, waveY + waveH - 3 * s);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(242, 134, 126, 0.92)';
  ctx.fillText(String(o.timecodePeak || '00:14.2 [MATCH]'), pad + innerW * 0.60, waveY + 11 * s);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(210, 232, 224, 0.78)';
  ctx.fillText(String(o.timecodeEnd || '00:45'), pad + innerW - 5 * s, waveY + waveH - 3 * s);

  // Timecoded transcript snippet below waveform
  const trY = waveY + waveH + 8 * s;
  const trH = H - trY - pad * 0.7;
  const trFs = Math.max(9, Math.round(11 * s));
  ctx.fillStyle = 'rgba(248, 244, 234, 0.72)';
  ctx.fillRect(pad, trY, innerW, trH);
  ctx.strokeStyle = 'rgba(42, 36, 28, 0.30)';
  ctx.lineWidth = 0.9 * s;
  ctx.strokeRect(pad, trY, innerW, trH);

  ctx.font = `400 ${trFs}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#1f1c18';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const transcriptText = String(
    o.transcript ||
    o.snippet ||
    o.body ||
    '[00:14.2] "...mühür 03:14 öncesi kırıldı, kuzey hattı treni kayıt dışı çıktı..."'
  );
  const trLines = wrapText(ctx, transcriptText, innerW - 16 * s);
  const lineRects = [];
  const trLH = trFs * 1.32;
  for (let i = 0; i < Math.min(trLines.length, 3); i++) {
    const ly = trY + 7 * s + i * trLH;
    ctx.fillText(trLines[i], pad + 8 * s, ly);
    lineRects.push({ text: trLines[i], x: pad + 6 * s, y: ly - 1 * s, w: innerW - 12 * s, h: trFs * 1.25 });
  }

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: paperBase });
  }

  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    lineRects,
    titleRect: { x: lblX, y: lblY, w: lblW, h: lblH },
    defaultRect: { x: pad, y: waveY, w: innerW, h: waveH },
  });

  _emitPrint(t0, W, H, 'printAudioCassette');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a high-impact split contradiction comparison card (`contradiction_card`):
 * "STATEMENT A" vs "EVIDENCE B" divided by a bold crimson `≠` conflict seal and red verdict banner.
 * @param {object} [opts]
 */
export function printContradictionCard(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 2.8, 1.85, 250);
  const seed = hashSeed(o.id || o.verdict || o.title || 'contradiction_card', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = Math.min(W / 600, H / 395);

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  const paperBase = o.paperColor || '#f0e9d8';

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.036,
    grain: 0.024,
    fibres: 0.55,
    specks: 0.45,
    vignette: 0.12,
  });

  const pad = Math.round(16 * s);
  const innerW = W - pad * 2;

  // Outer charcoal frame
  ctx.strokeStyle = '#24201c';
  ctx.lineWidth = 2.0 * s;
  ctx.strokeRect(pad, pad, innerW, H - pad * 2);

  // Top forensic header bar
  const topH = Math.round(32 * s);
  ctx.fillStyle = '#1b1d21';
  ctx.fillRect(pad, pad, innerW, topH);
  ctx.fillStyle = '#f3eee2';
  ctx.font = `700 ${Math.max(10, Math.round(13.5 * s))}px "CaseUI", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(formatStampLabel(o.header || 'FORENSIC CONTRADICTION BRIEF'), pad + 12 * s, pad + topH * 0.52);

  ctx.font = `400 ${Math.max(8.5, Math.round(10 * s))}px "CaseTypewriter", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(String(o.docket || o.ref || 'CONFLICT #01'), pad + innerW - 12 * s, pad + topH * 0.52);

  // Bottom crimson verdict banner
  const verdH = Math.round(44 * s);
  const verdY = H - pad - verdH;
  ctx.fillStyle = '#8e1418';
  ctx.fillRect(pad, verdY, innerW, verdH);
  ctx.fillStyle = 'rgba(255, 240, 224, 0.14)';
  ctx.fillRect(pad, verdY, innerW, 2 * s);

  ctx.fillStyle = '#faf4e8';
  ctx.font = `700 ${Math.max(11, Math.round(16 * s))}px "CaseUI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const verdictStr = formatStampLabel(o.verdict || o.title || 'DIRECT ALIBI CONTRADICTION CONFIRMED');
  ctx.fillText(verdictStr, W * 0.5, verdY + verdH * 0.52, innerW - 24 * s);

  // Split panels area between header & verdict banner
  const midY = pad + topH + 10 * s;
  const midH = verdY - midY - 10 * s;
  const gapW = 24 * s;
  const colW = (innerW - 20 * s - gapW) * 0.5;
  const leftX = pad + 10 * s;
  const rightX = leftX + colW + gapW;

  const drawPanel = (px, label, source, text, hdrBg, tintBg, accentCol) => {
    ctx.fillStyle = tintBg;
    ctx.fillRect(px, midY, colW, midH);
    ctx.strokeStyle = 'rgba(36, 32, 28, 0.35)';
    ctx.lineWidth = 1.1 * s;
    ctx.strokeRect(px, midY, colW, midH);

    const pHdrH = Math.round(28 * s);
    ctx.fillStyle = hdrBg;
    ctx.fillRect(px, midY, colW, pHdrH);
    ctx.fillStyle = accentCol;
    ctx.fillRect(px, midY + pHdrH - 2.5 * s, colW, 2.5 * s);

    ctx.fillStyle = '#f5f2ea';
    ctx.font = `700 ${Math.max(9.5, Math.round(12 * s))}px "CaseUI", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatStampLabel(label), px + 10 * s, midY + pHdrH * 0.48, colW - 20 * s);

    // Source citation subline
    let ty = midY + pHdrH + 9 * s;
    ctx.font = `700 ${Math.max(8, Math.round(9.5 * s))}px "CaseTypewriter", monospace`;
    ctx.fillStyle = '#4e4840';
    ctx.textBaseline = 'top';
    ctx.fillText(String(source), px + 10 * s, ty, colW - 20 * s);
    ty += 18 * s;

    // Wrapped statement/evidence copy
    const bodyFs = Math.max(10, Math.round(12.8 * s));
    ctx.font = `400 ${bodyFs}px "CaseTypewriter", monospace`;
    ctx.fillStyle = '#1b1815';
    const lines = wrapText(ctx, text, colW - 20 * s);
    const maxL = Math.max(2, Math.floor((midY + midH - ty - 10 * s) / (bodyFs * 1.42)));
    const rects = [];
    for (let i = 0; i < Math.min(lines.length, maxL); i++) {
      const ly = ty + i * bodyFs * 1.42;
      ctx.fillText(lines[i], px + 10 * s, ly);
      rects.push({ text: lines[i], x: px + 8 * s, y: ly - 1 * s, w: colW - 16 * s, h: bodyFs * 1.25 });
    }
    return rects;
  };

  const leftRects = drawPanel(
    leftX,
    o.leftLabel || 'STATEMENT A',
    o.leftSource || o.sourceA || 'DEPOSITION • 14 NOV 09:00',
    o.statementA || o.leftText || o.claim || '"Gece 01:00 sonrası istasyona hiç uğramadım, evimdeydim."',
    '#293746',
    'rgba(244, 240, 230, 0.72)',
    '#5e7f9e'
  );
  const rightRects = drawPanel(
    rightX,
    o.rightLabel || 'EVIDENCE B',
    o.rightSource || o.sourceB || 'HTS CELL TOWER + CAM-04 • 03:14',
    o.evidenceB || o.rightText || o.contradiction || 'TR-PIER-04 baz istasyonu sinyali ve depo kamera kaydı 03:14 girişini doğruladı.',
    '#541a1d',
    'rgba(246, 232, 228, 0.78)',
    '#b82226'
  );

  // Central dashed conflict fracture line
  const centerX = W * 0.5;
  ctx.save();
  ctx.strokeStyle = 'rgba(158, 19, 24, 0.65)';
  ctx.lineWidth = 2.0 * s;
  ctx.setLineDash([6 * s, 5 * s]);
  ctx.beginPath();
  ctx.moveTo(centerX, midY - 2 * s);
  ctx.lineTo(centerX, midY + midH + 2 * s);
  ctx.stroke();
  ctx.setLineDash([]);

  // Bold crimson `≠` conflict seal stamp in center
  const sealY = midY + midH * 0.50;
  const sealR = Math.round(30 * s);
  ctx.save();
  ctx.translate(centerX, sealY);
  ctx.rotate((r() - 0.5) * 0.14);

  ctx.fillStyle = '#f6efe0';
  ctx.beginPath(); ctx.arc(0, 0, sealR + 3 * s, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#9e1318';
  ctx.beginPath(); ctx.arc(0, 0, sealR, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = '#f6efe0';
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath(); ctx.arc(0, 0, sealR - 4.5 * s, 0, Math.PI * 2); ctx.stroke();

  ctx.fillStyle = '#faf5ea';
  ctx.font = `700 ${Math.round(34 * s)}px "CaseUI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(o.conflictSymbol || '≠', 0, 1 * s);
  ctx.restore();
  ctx.restore();

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: paperBase });
  }

  const lineRects = [...leftRects, ...rightRects];
  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    lineRects,
    titleRect: { x: pad, y: verdY, w: innerW, h: verdH },
    defaultRect: { x: centerX - sealR * 1.4, y: sealY - sealR * 1.4, w: sealR * 2.8, h: sealR * 2.8 },
  });

  _emitPrint(t0, W, H, 'printContradictionCard');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a multi-fold topographical / street route map (`folded_route_map`)
 * with realistic 3x2 accordion crease shadows & highlights, grid ticks, topo contours,
 * numbered waypoints, bold crimson route path, compass rose, wear, and live route/annotations.
 * @param {object} [opts]
 */
export function printFoldedRouteMap(opts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(o, 3.1, 2.25, 240);
  const seed = hashSeed(o.id || o.title || 'folded_route_map', o.seed ?? 407);
  const r = mulberry32(seed);
  const s = W / 660;

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  const paperBase = o.paperColor || '#e8dfc7';

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.052,
    grain: 0.032,
    fibres: 0.95,
    specks: 0.85,
    vignette: 0.15,
  });

  const pad = Math.round(W * 0.052);
  const mapX = pad;
  const mapY = pad;
  const mapW = W - pad * 2;
  const mapH = H - pad * 2;

  // Cartographic double neatline border with alternating black/cream degree ticks
  ctx.strokeStyle = '#251e16';
  ctx.lineWidth = 1.6 * s;
  ctx.strokeRect(mapX, mapY, mapW, mapH);
  ctx.lineWidth = 0.8 * s;
  ctx.strokeRect(mapX + 6 * s, mapY + 6 * s, mapW - 12 * s, mapH - 12 * s);

  const tickDivsX = 12;
  const tickDivsY = 8;
  for (let i = 0; i < tickDivsX; i++) {
    if ((i & 1) === 0) {
      const tx = mapX + (mapW * i) / tickDivsX;
      const tw = mapW / tickDivsX;
      ctx.fillStyle = '#2c251c';
      ctx.fillRect(tx, mapY, tw, 5.5 * s);
      ctx.fillRect(tx, mapY + mapH - 5.5 * s, tw, 5.5 * s);
    }
  }
  for (let j = 0; j < tickDivsY; j++) {
    if ((j & 1) === 0) {
      const ty = mapY + (mapH * j) / tickDivsY;
      const th = mapH / tickDivsY;
      ctx.fillStyle = '#2c251c';
      ctx.fillRect(mapX, ty, 5.5 * s, th);
      ctx.fillRect(mapX + mapW - 5.5 * s, ty, 5.5 * s, th);
    }
  }

  // Coordinate ruler labels around perimeter
  const coordFs = Math.max(7.5, Math.round(8.8 * s));
  ctx.font = `400 ${coordFs}px "CaseTypewriter", monospace`;
  ctx.fillStyle = 'rgba(42, 34, 24, 0.72)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let c = 1; c < 6; c++) {
    const gx = mapX + (mapW * c) / 6;
    ctx.fillText(`28°${54 + c}'E`, gx, mapY - 9 * s);
  }
  for (let rw = 1; rw < 4; rw++) {
    const gy = mapY + (mapH * rw) / 4;
    ctx.fillText(`41°0${rw}'`, mapX - 15 * s, gy);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(mapX + 6 * s, mapY + 6 * s, mapW - 12 * s, mapH - 12 * s);
  ctx.clip();

  // Faint UTM coordinate grid
  ctx.strokeStyle = 'rgba(66, 54, 38, 0.16)';
  ctx.lineWidth = 0.8 * s;
  for (let c = 1; c < 6; c++) {
    const gx = mapX + (mapW * c) / 6;
    ctx.beginPath(); ctx.moveTo(gx, mapY); ctx.lineTo(gx, mapY + mapH); ctx.stroke();
  }
  for (let rw = 1; rw < 4; rw++) {
    const gy = mapY + (mapH * rw) / 4;
    ctx.beginPath(); ctx.moveTo(mapX, gy); ctx.lineTo(mapX + mapW, gy); ctx.stroke();
  }

  // Topographical elevation contour loops (soft warm sepia contour ink)
  ctx.strokeStyle = 'rgba(128, 96, 58, 0.28)';
  ctx.lineWidth = 0.9 * s;
  const hills = [
    [mapX + mapW * 0.24, mapY + mapH * 0.28, 65 * s, 42 * s],
    [mapX + mapW * 0.74, mapY + mapH * 0.62, 82 * s, 50 * s],
    [mapX + mapW * 0.56, mapY + mapH * 0.22, 54 * s, 34 * s],
  ];
  for (const [hx, hy, hrx, hry] of hills) {
    for (let ring = 1; ring <= 4; ring++) {
      const k = ring * 0.32;
      ctx.beginPath();
      for (let a = 0; a <= 36; a++) {
        const ang = (a / 36) * Math.PI * 2;
        const wob = 1 + 0.12 * Math.sin(ang * 3 + ring + seed) + 0.08 * Math.cos(ang * 5 - ring);
        const px = hx + Math.cos(ang) * hrx * k * wob;
        const py = hy + Math.sin(ang) * hry * k * wob;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Pale archival slate-blue coastal waterway / river estuary
  ctx.fillStyle = 'rgba(110, 140, 148, 0.28)';
  ctx.strokeStyle = 'rgba(66, 94, 104, 0.48)';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(mapX - 8 * s, mapY + mapH * 0.86);
  ctx.bezierCurveTo(mapX + mapW * 0.26, mapY + mapH * 0.72, mapX + mapW * 0.62, mapY + mapH * 0.94, mapX + mapW + 8 * s, mapY + mapH * 0.74);
  ctx.lineTo(mapX + mapW + 8 * s, mapY + mapH + 8 * s);
  ctx.lineTo(mapX - 8 * s, mapY + mapH + 8 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Secondary urban street network & arterial avenues
  ctx.strokeStyle = 'rgba(72, 62, 46, 0.30)';
  ctx.lineWidth = 1.0 * s;
  for (let i = 0; i < 14; i++) {
    const sy = mapY + mapH * (0.12 + (i / 14) * 0.68);
    ctx.beginPath();
    ctx.moveTo(mapX + 12 * s, sy + (r() - 0.5) * 26 * s);
    ctx.bezierCurveTo(
      mapX + mapW * 0.35, sy + (r() - 0.5) * 32 * s,
      mapX + mapW * 0.68, sy + (r() - 0.5) * 32 * s,
      mapX + mapW - 12 * s, sy + (r() - 0.5) * 26 * s
    );
    ctx.stroke();
  }
  for (let j = 0; j < 10; j++) {
    const sx = mapX + mapW * (0.10 + (j / 10) * 0.80);
    ctx.beginPath();
    ctx.moveTo(sx + (r() - 0.5) * 22 * s, mapY + 12 * s);
    ctx.lineTo(sx + (r() - 0.5) * 34 * s, mapY + mapH * 0.82);
    ctx.stroke();
  }

  // Numbered waypoints
  const defaultWaypoints = [
    { name: 'NORTH STATION', x: 0.16, y: 0.32, time: '02:14' },
    { name: 'CUSTOMS GATE', x: 0.42, y: 0.54, time: '02:39' },
    { name: 'SIGNAL BOX 7', x: 0.64, y: 0.38, time: '02:58' },
    { name: 'PIER 4 WAREHOUSE', x: 0.84, y: 0.66, time: '03:14' },
  ];
  const waypoints = Array.isArray(o.waypoints) && o.waypoints.length >= 2
    ? o.waypoints
    : Array.isArray(o.stations) && o.stations.length >= 2
      ? o.stations
      : defaultWaypoints;
  const wpPts = waypoints.map((wp) => [mapX + clamp(wp.x ?? 0.5, 0.08, 0.92) * mapW, mapY + clamp(wp.y ?? 0.5, 0.10, 0.86) * mapH]);

  const drawCrimsonRoute = (targetCtx, progress = 1) => {
    const p = clamp(progress, 0, 1);
    if (p <= 0) return;
    targetCtx.save();
    targetCtx.strokeStyle = '#9e1318';
    targetCtx.lineWidth = 3.4 * s;
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';

    const segs = wpPts.length - 1;
    const scaled = p * segs;
    targetCtx.beginPath();
    targetCtx.moveTo(wpPts[0][0], wpPts[0][1]);
    for (let i = 0; i < segs; i++) {
      const segP = clamp(scaled - i, 0, 1);
      if (segP <= 0) break;
      const [ax, ay] = wpPts[i];
      const [bx, by] = wpPts[i + 1];
      targetCtx.lineTo(ax + (bx - ax) * segP, ay + (by - ay) * segP);
    }
    targetCtx.stroke();

    // Directional chevron ticks mid-segment
    for (let i = 0; i < segs; i++) {
      if (scaled < i + 0.55) break;
      const [ax, ay] = wpPts[i];
      const [bx, by] = wpPts[i + 1];
      const mx = (ax + bx) * 0.5;
      const my = (ay + by) * 0.5;
      const ang = Math.atan2(by - ay, bx - ax);
      const hl = 7.5 * s;
      targetCtx.beginPath();
      targetCtx.moveTo(mx - Math.cos(ang - 0.55) * hl, my - Math.sin(ang - 0.55) * hl);
      targetCtx.lineTo(mx, my);
      targetCtx.lineTo(mx - Math.cos(ang + 0.55) * hl, my - Math.sin(ang + 0.55) * hl);
      targetCtx.stroke();
    }
    targetCtx.restore();
  };

  if (!o.animateRoute) {
    drawCrimsonRoute(ctx, 1);
  }

  // Render numbered waypoint pins & labels
  const lblFs = Math.max(8.5, Math.round(10.5 * s));
  waypoints.forEach((wp, idx) => {
    const [px, py] = wpPts[idx];
    const isLast = idx === waypoints.length - 1;
    ctx.fillStyle = isLast ? '#9e1318' : '#241e18';
    ctx.beginPath(); ctx.arc(px, py, 9.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f5eedc';
    ctx.lineWidth = 1.6 * s;
    ctx.stroke();

    ctx.fillStyle = '#faf5e8';
    ctx.font = `700 ${Math.max(8.5, Math.round(10 * s))}px "CaseUI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), px, py + 0.5 * s);

    // Callout label pill
    const nameStr = String(wp.name || `POINT ${idx + 1}`);
    const fullLbl = wp.time ? `${nameStr} (${wp.time})` : nameStr;
    ctx.font = `700 ${lblFs}px "CaseTypewriter", monospace`;
    const tw = ctx.measureText(fullLbl).width;
    const lx = px + 13 * s + tw > mapX + mapW - 14 * s ? px - tw - 16 * s : px + 13 * s;
    const ly = py - 14 * s;
    ctx.fillStyle = 'rgba(242, 234, 214, 0.88)';
    ctx.fillRect(lx - 3 * s, ly - 2 * s, tw + 6 * s, lblFs * 1.32);
    ctx.fillStyle = isLast ? '#7c1115' : '#1e1913';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(fullLbl, lx, ly);
  });

  // Title legend cartouche (top-left)
  const cartW = Math.min(mapW * 0.42, 232 * s);
  const cartH = 44 * s;
  ctx.fillStyle = 'rgba(240, 232, 212, 0.92)';
  ctx.fillRect(mapX + 14 * s, mapY + 14 * s, cartW, cartH);
  ctx.strokeStyle = '#251e16';
  ctx.lineWidth = 1.2 * s;
  ctx.strokeRect(mapX + 14 * s, mapY + 14 * s, cartW, cartH);
  ctx.fillStyle = '#1e1812';
  ctx.font = `700 ${Math.max(9.5, Math.round(11.8 * s))}px "CaseUI", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(formatStampLabel(o.title || 'SURVEILLANCE ROUTE MAP'), mapX + 22 * s, mapY + 21 * s, cartW - 16 * s);
  ctx.font = `400 ${Math.max(8, Math.round(9.2 * s))}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#4a3f32';
  ctx.fillText(String(o.scaleLabel || 'TOPOGRAPHIC • 1:15,000'), mapX + 22 * s, mapY + 38 * s, cartW - 16 * s);

  // Classic 8-point compass rose (bottom-left)
  const crX = mapX + 42 * s;
  const crY = mapY + mapH - 42 * s;
  const crR = 20 * s;
  ctx.strokeStyle = '#261f17';
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath(); ctx.arc(crX, crY, crR * 0.78, 0, Math.PI * 2); ctx.stroke();
  for (let d = 0; d < 4; d++) {
    const a = (d * Math.PI) / 2 - Math.PI / 2;
    ctx.fillStyle = d === 0 ? '#9e1318' : '#261f17';
    ctx.beginPath();
    ctx.moveTo(crX + Math.cos(a) * crR, crY + Math.sin(a) * crR);
    ctx.lineTo(crX + Math.cos(a + 0.32) * crR * 0.28, crY + Math.sin(a + 0.32) * crR * 0.28);
    ctx.lineTo(crX, crY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.font = `700 ${Math.max(8, Math.round(10 * s))}px "CaseUI", sans-serif`;
  ctx.fillStyle = '#9e1318';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('N', crX, crY - crR - 2 * s);
  ctx.restore();

  // Multi-fold 3x2 map accordion crease shadows & paper-fiber highlight ridges
  const drawMapCrease = (x0, y0, x1, y1, bandPx) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const g = ctx.createLinearGradient(x0 - nx * bandPx, y0 - ny * bandPx, x0 + nx * bandPx, y0 + ny * bandPx);
    g.addColorStop(0, 'rgba(42, 30, 16, 0)');
    g.addColorStop(0.38, 'rgba(42, 30, 16, 0.16)');
    g.addColorStop(0.50, 'rgba(26, 18, 10, 0.28)');
    g.addColorStop(0.58, 'rgba(255, 251, 240, 0.44)');
    g.addColorStop(1, 'rgba(255, 251, 240, 0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = bandPx * 2;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  };
  const foldBand = Math.max(6, 11 * s);
  drawMapCrease(W * 0.333, 0, W * 0.333, H, foldBand);
  drawMapCrease(W * 0.667, 0, W * 0.667, H, foldBand);
  drawMapCrease(0, H * 0.50, W, H * 0.50, foldBand);

  // Subtle fold-intersection abrasion diamond highlights
  for (const fx of [W * 0.333, W * 0.667]) {
    const abG = ctx.createRadialGradient(fx, H * 0.50, 1, fx, H * 0.50, 14 * s);
    abG.addColorStop(0, 'rgba(248, 243, 230, 0.48)');
    abG.addColorStop(1, 'rgba(248, 243, 230, 0)');
    ctx.fillStyle = abG;
    ctx.beginPath(); ctx.arc(fx, H * 0.50, 14 * s, 0, Math.PI * 2); ctx.fill();
  }

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: paperBase });
  }

  const lastWp = wpPts[wpPts.length - 1] || [W * 0.78, H * 0.62];
  const overlay = createAnnotationOverlay(
    o,
    {
      W,
      H,
      s,
      seed,
      defaultRect: { x: lastWp[0] - 46 * s, y: lastWp[1] - 32 * s, w: 92 * s, h: 64 * s },
    },
    { drawRoute: drawCrimsonRoute }
  );

  _emitPrint(t0, W, H, 'printFoldedRouteMap');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    updateAnnotations: overlay.updateAnnotations,
    updateRoute: overlay.updateRoute,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a single page (`pageIndex`) of a bound multi-page archival dossier (`multi_page_dossier`).
 * Exported directly so `casekit-3d.js` can render live flipping pages from `ev.pages[]` / `ev.content.pages[]`.
 * Features left-margin binder punch holes, `PAGE X / N`, tabbed archival header, crisp CaseTypewriter
 * body lines, optional page photo/fields/margin note, wear, and live annotation overlay.
 * @param {object} [ev]
 * @param {number} [pageIndex=0]
 * @param {object} [extraOpts]
 */
export function printDossierPage(ev = {}, pageIndex = 0, extraOpts = {}) {
  const t0 = _now();
  const o = mergeEvidenceOpts({ ...ev, ...extraOpts });
  const { W, H, ppu } = resolveCanvasDims(o, 2.35, 3.0, 240);
  const s = W / 500;

  const rawPages = Array.isArray(o.pages) && o.pages.length
    ? o.pages
    : Array.isArray(ev?.pages) && ev.pages.length
      ? ev.pages
      : Array.isArray(ev?.content?.pages) && ev.content.pages.length
        ? ev.content.pages
        : [
            {
              title: o.title || 'CASE SUMMARY & TIMELINE',
              header: o.header || 'SECTION I — OVERVIEW',
              body: o.body || 'Primary investigative brief consolidating witness statements, transit records, and physical exhibits recovered at North Junction.',
            },
            {
              title: 'CORROBORATING EXHIBITS',
              header: 'SECTION II — EVIDENCE LOG',
              body: 'Cross-reference of HTS call logs, depot CCTV stills, and financial wire transfers establishes coordinated movement between 01:15 and 03:20.',
            },
            {
              title: 'FINAL FINDINGS',
              header: 'SECTION III — CONCLUSIONS',
              body: 'All physical chain-of-custody seals remain intact. Recommend immediate prosecution referral based on direct alibi contradiction.',
            },
          ];

  const pageCount = Math.max(1, rawPages.length);
  const clampedIdx = clamp(Math.floor(Number(pageIndex) || 0), 0, pageCount - 1);
  const rawPage = rawPages[clampedIdx];
  const page = typeof rawPage === 'string' ? { body: rawPage } : (rawPage || {});
  const seed = hashSeed(`${o.id || o.docket || 'dossier'}:p${clampedIdx}`, o.seed ?? 407);
  const r = mulberry32(seed);

  const baseCanvas = makeCanvas(W, H, true);
  const ctx = getCtx(baseCanvas, true);
  const paperBase = page.paperColor || o.paperColor || '#f1ead7';

  // Stacked paper edge offset on right side to signal multi-page physical thickness
  const stackEdge = Math.round(9 * s);
  const sheetW = W - stackEdge;
  const tabH = Math.round(H * 0.065);

  ctx.clearRect(0, 0, W, H);
  for (let layer = 2; layer >= 1; layer--) {
    const lx = sheetW + layer * 3.5 * s;
    ctx.fillStyle = layer === 2 ? '#cfc5ad' : '#dfd6bf';
    ctx.fillRect(lx - 4 * s, tabH + layer * 2.5 * s, 4.5 * s, H - tabH - layer * 5 * s);
    ctx.strokeStyle = 'rgba(54, 42, 26, 0.25)';
    ctx.lineWidth = 0.8 * s;
    ctx.beginPath();
    ctx.moveTo(lx, tabH + layer * 2.5 * s);
    ctx.lineTo(lx, H - layer * 2.5 * s);
    ctx.stroke();
  }

  // Main tabbed archival page silhouette
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(2 * s, tabH);
  ctx.lineTo(sheetW * 0.06, tabH);
  ctx.quadraticCurveTo(sheetW * 0.085, 2 * s, sheetW * 0.11, 2 * s);
  ctx.lineTo(sheetW * 0.44, 2 * s);
  ctx.quadraticCurveTo(sheetW * 0.465, 2 * s, sheetW * 0.49, tabH);
  ctx.lineTo(sheetW, tabH);
  ctx.lineTo(sheetW, H - 2 * s);
  ctx.lineTo(2 * s, H - 2 * s);
  ctx.closePath();
  ctx.clip();

  paintPaperSubstrate(ctx, W, H, {
    baseColor: paperBase,
    seed,
    mottle: 0.048,
    grain: 0.03,
    fibres: 0.85,
    specks: 0.80,
    vignette: 0.13,
  });

  // Left binding spine crease shadow + red archival margin rule
  const bindW = Math.round(W * 0.115);
  const spineG = ctx.createLinearGradient(0, 0, bindW * 0.6, 0);
  spineG.addColorStop(0, 'rgba(48, 34, 18, 0.22)');
  spineG.addColorStop(1, 'rgba(48, 34, 18, 0)');
  ctx.fillStyle = spineG;
  ctx.fillRect(0, tabH, bindW * 0.6, H - tabH);

  ctx.strokeStyle = 'rgba(158, 28, 32, 0.34)';
  ctx.lineWidth = 1.1 * s;
  ctx.beginPath();
  ctx.moveTo(bindW, tabH + 8 * s);
  ctx.lineTo(bindW, H - 14 * s);
  ctx.stroke();

  // 3-hole binder punch holes along left margin
  const holeX = bindW * 0.48;
  const holeR = 8.5 * s;
  for (const hyFrac of [0.22, 0.52, 0.82]) {
    const hy = H * hyFrac;
    // Pale punch rim highlight
    ctx.strokeStyle = 'rgba(255, 252, 244, 0.65)';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath(); ctx.arc(holeX + 0.8 * s, hy + 0.8 * s, holeR + 0.8 * s, 0, Math.PI * 2); ctx.stroke();
    // Dark recessed binder hole
    const hg = ctx.createRadialGradient(holeX - 1.5 * s, hy - 1.5 * s, 1, holeX, hy, holeR);
    hg.addColorStop(0, '#3a342c');
    hg.addColorStop(0.65, '#1d1a16');
    hg.addColorStop(1, '#12100d');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(holeX, hy, holeR, 0, Math.PI * 2); ctx.fill();
  }

  // Top tab label text
  ctx.fillStyle = '#251d14';
  ctx.font = `700 ${Math.max(9, Math.round(11.5 * s))}px "CaseUI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatStampLabel(o.tabLabel || o.docket || 'CASE DOSSIER'), sheetW * 0.275, tabH * 0.54, sheetW * 0.34);

  // Content safe region
  const padX = bindW + 18 * s;
  const rightX = sheetW - 24 * s;
  const usableW = rightX - padX;
  let y = tabH + 22 * s;

  // Top-right PAGE X / N badge & archival agency header
  ctx.font = `700 ${Math.max(9.5, Math.round(11.5 * s))}px "CaseUI", sans-serif`;
  ctx.fillStyle = '#241e18';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(formatStampLabel(page.header || o.agency || o.header || 'INVESTIGATIVE ARCHIVE DOSSIER'), padX, y, usableW - 92 * s);

  const badgeText = `PAGE ${clampedIdx + 1} / ${pageCount}`;
  ctx.font = `700 ${Math.max(9, Math.round(11 * s))}px "CaseTypewriter", monospace`;
  const bw = ctx.measureText(badgeText).width + 14 * s;
  ctx.fillStyle = '#23201c';
  ctx.fillRect(rightX - bw, y - 3 * s, bw, 20 * s);
  ctx.fillStyle = '#f4eee0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, rightX - bw * 0.5, y + 7.5 * s);
  y += 26 * s;

  // Double archival header divider
  ctx.strokeStyle = '#2c251d';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(rightX, y); ctx.stroke();
  ctx.lineWidth = 0.7 * s;
  ctx.beginPath(); ctx.moveTo(padX, y + 3.5 * s); ctx.lineTo(rightX, y + 3.5 * s); ctx.stroke();
  y += 14 * s;

  // Page section title
  const titleFs = Math.max(12, Math.round(16.5 * s));
  ctx.font = `700 ${titleFs}px "CaseNews", serif`;
  ctx.fillStyle = '#171411';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const pageTitle = String(page.title || o.title || `DOSSIER SHEET ${clampedIdx + 1}`);
  const tLines = wrapText(ctx, pageTitle, usableW);
  const tDrawn = drawWrappedLines(ctx, tLines, padX, y, titleFs * 1.22, 2);
  const titleRect = { x: padX, y, w: usableW, h: tDrawn * titleFs * 1.25 };
  y += tDrawn * titleFs * 1.25 + 6 * s;

  if (page.date || o.date || page.subtitle) {
    const subFs = Math.max(8.5, Math.round(10.5 * s));
    ctx.font = `400 ${subFs}px "CaseTypewriter", monospace`;
    ctx.fillStyle = '#4c4338';
    const metaStr = [page.date || o.date, page.subtitle || o.docket].filter(Boolean).join('   •   ');
    ctx.fillText(metaStr, padX, y, usableW);
    y += subFs * 1.75;
  }

  // Optional embedded exhibit photo inset on this dossier page
  let photoRect = null;
  if (page.photoPreset || page.photo) {
    const pw = Math.round(usableW * 0.44);
    const ph = Math.round(pw * 0.72);
    const px = rightX - pw;
    const py = y;
    const rawP = page.photo || generateNoirPhoto(page.photoPreset, pw, ph, seed + 7, { osd: false });
    const devP = developLoadedImage(rawP, { style: 'archival_gloss', width: pw, height: ph, seed: seed + 7 });
    ctx.drawImage(devP, px, py, pw, ph);
    ctx.strokeStyle = '#25211c';
    ctx.lineWidth = 1.1 * s;
    ctx.strokeRect(px, py, pw, ph);
    photoRect = { x: px, y: py, w: pw, h: ph };
  }

  // Crisp CaseTypewriter body lines (wrapping around optional photo inset)
  const bodyFs = Math.max(9.5, Math.round(12.2 * s));
  const bodyLH = bodyFs * 1.52;
  ctx.font = `400 ${bodyFs}px "CaseTypewriter", monospace`;
  const pageBody =
    page.body ||
    page.text ||
    (Array.isArray(page.paragraphs) ? page.paragraphs.join('\n\n') : '') ||
    (Array.isArray(page.lines) ? page.lines.join('\n') : '') ||
    'Archive record verified and indexed under chain of custody.';

  const lineRects = [];
  const maxBodyY = H - 58 * s;
  const paragraphs = String(pageBody).split(/\r?\n/);
  for (const para of paragraphs) {
    if (y + bodyLH > maxBodyY) break;
    if (!para.trim()) {
      y += bodyLH * 0.55;
      continue;
    }
    const availW = photoRect && y < photoRect.y + photoRect.h + 8 * s ? usableW - photoRect.w - 14 * s : usableW;
    const wrapped = wrapText(ctx, para, Math.max(90 * s, availW));
    for (const ln of wrapped) {
      if (y + bodyLH > maxBodyY) break;
      ctx.fillStyle = r() < 0.22 ? '#2e2923' : '#1b1814';
      ctx.fillText(ln, padX, y);
      const lw = ctx.measureText(ln).width;
      lineRects.push({ text: ln, x: padX - 2 * s, y: y - 1.5 * s, w: lw + 4 * s, h: bodyFs * 1.24 });
      y += bodyLH;
    }
  }

  // Optional handwritten page marginalia note near footer
  if (page.note) {
    ctx.save();
    ctx.translate(padX + 6 * s, H - 50 * s);
    ctx.rotate(-0.025);
    ctx.font = `400 ${Math.max(11, Math.round(15 * s))}px "CaseHand", cursive`;
    ctx.fillStyle = '#1b2c52';
    ctx.fillText(String(page.note), 0, 0, usableW - 14 * s);
    ctx.restore();
  }

  // Archival footer rule
  ctx.strokeStyle = 'rgba(44, 36, 28, 0.35)';
  ctx.lineWidth = 0.8 * s;
  ctx.beginPath(); ctx.moveTo(padX, H - 24 * s); ctx.lineTo(rightX, H - 24 * s); ctx.stroke();
  ctx.font = `400 ${Math.max(7.5, Math.round(8.8 * s))}px "CaseTypewriter", monospace`;
  ctx.fillStyle = '#4c4438';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(o.docket || 'DOSSIER-407'), padX, H - 19 * s);
  ctx.textAlign = 'right';
  ctx.fillText(`SHEET ${clampedIdx + 1} OF ${pageCount}`, rightX, H - 19 * s);

  if (o.wear) {
    applyPaperWear(ctx, W, H, o.wear, seed, { paperColor: paperBase });
  }
  ctx.restore();

  const overlay = createAnnotationOverlay(o, {
    W,
    H,
    s,
    seed,
    lineRects,
    titleRect,
    photoRect,
    defaultRect: lineRects[Math.min(2, Math.max(0, lineRects.length - 1))] || titleRect,
  });

  _emitPrint(t0, W, H, `printDossierPage:${clampedIdx + 1}/${pageCount}`);
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    pageIndex: clampedIdx,
    pageCount,
    renderPage: (nextIdx, nextOpts = {}) => printDossierPage(ev, nextIdx, { ...extraOpts, ...nextOpts }),
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Prints a bound multi-page dossier (`multi_page_dossier`) defaulting to `opts.pageIndex ?? 0`.
 * @param {object} [opts]
 */
export function printMultiPageDossier(opts = {}) {
  return printDossierPage(opts, opts.pageIndex ?? 0, opts);
}

/**
 * Prints a transparent-alpha physical cutout prop (`cutout_prop`) extracted via `extract_cutout.py`
 * (or renders a clean archival evidence-tag silhouette fallback when no PNG is supplied).
 */
export function printCutoutProp(opts = {}) {
  const t0 = _now();
  const m = mergeEvidenceOpts(opts);
  const { W, H, ppu } = resolveCanvasDims(m, 2.0, 2.0, 260);
  const baseCanvas = makeCanvas(W, H);
  const ctx = getCtx(baseCanvas);
  ctx.clearRect(0, 0, W, H);

  const img = m.photo || m.image || null;
  if (img && (img.width || img.naturalWidth)) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const pad = Math.round(Math.min(W, H) * 0.04);
    const scale = Math.min((W - pad * 2) / iw, (H - pad * 2) / ih);
    const dw = Math.round(iw * scale);
    const dh = Math.round(ih * scale);
    const dx = Math.round((W - dw) * 0.5);
    const dy = Math.round((H - dh) * 0.5);
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    // Minimal archival metal/cardboard evidence tag silhouette fallback
    const pad = Math.round(Math.min(W, H) * 0.14);
    const tw = W - pad * 2;
    const th = H - pad * 2;
    ctx.save();
    ctx.fillStyle = '#c9b38c';
    ctx.beginPath();
    ctx.moveTo(pad + tw * 0.18, pad);
    ctx.lineTo(pad + tw * 0.82, pad);
    ctx.lineTo(pad + tw, pad + th * 0.22);
    ctx.lineTo(pad + tw, pad + th);
    ctx.lineTo(pad, pad + th);
    ctx.lineTo(pad, pad + th * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#705d3f';
    ctx.lineWidth = Math.max(2, W * 0.012);
    ctx.stroke();
    ctx.fillStyle = '#241e16';
    ctx.font = `700 ${Math.round(W * 0.08)}px "CaseTypewriter", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(m.label || m.title || 'EXHIBIT PROP').slice(0, 18), W * 0.5, H * 0.58);
    ctx.restore();
  }

  const overlay = makeEmptyOverlay(W, H);
  _emitPrint(t0, W, H, 'printCutoutProp');
  return {
    canvas: baseCanvas,
    baseCanvas,
    overlayCanvas: overlay.overlayCanvas,
    width: W,
    height: H,
    pxPerUnit: ppu,
    isTransparentCutout: true,
    updateAnnotations: overlay.updateAnnotations,
    updateHighlight: overlay.updateHighlight,
    updateCircle: overlay.updateCircle,
    updateStamp: overlay.updateStamp,
    clearOverlay: overlay.clearOverlay,
  };
}

/**
 * Convenience dispatcher that prints any of the 19 CaseFile `EVIDENCE_TYPES`.
 * @param {object} ev
 * @param {object} [extraOpts]
 */
export function printEvidence(ev = {}, extraOpts = {}) {
  const opts = { ...ev, ...extraOpts };
  switch (ev.type) {
    case 'manila_folder':
      return printManilaFolder(opts);
    case 'typed_document':
      return printTypedDocument(opts);
    case 'newspaper_clipping':
      return printNewspaperClipping(opts);
    case 'polaroid':
      return printPolaroid(opts);
    case 'sticky_note':
      return printStickyNote(opts);
    case 'mystery_card':
      return printMysteryCard(opts);
    case 'map_schematic':
      return printMapSchematic(opts);
    case 'evidence_bag':
      return printEvidenceBagLabel(opts);
    case 'receipt':
      return printReceipt(opts);
    case 'tape_strip':
      return printMaskingTape(opts);
    case 'call_log':
      return printCallLog(opts);
    case 'chat_printout':
      return printChatPrintout(opts);
    case 'bank_statement':
      return printBankStatement(opts);
    case 'id_card':
      return printIdCard(opts);
    case 'audio_cassette':
      return printAudioCassette(opts);
    case 'contradiction_card':
      return printContradictionCard(opts);
    case 'folded_route_map':
      return printFoldedRouteMap(opts);
    case 'multi_page_dossier':
      return printDossierPage(ev, extraOpts.pageIndex ?? ev.pageIndex ?? 0, extraOpts);
    case 'cutout_prop':
      return printCutoutProp(opts);
    default:
      return printTypedDocument(opts);
  }
}
