// CaseFile v3.0 3D Engine Primitives & Post-Processing Pipeline (Three.js r187)
// Provides PCSS contact-hardening soft shadows (SpotLight & DirectionalLight),
// multi-surface double-sided X-axis pivoting detective board stage (fine-cork, dark-felt,
// slate-board) with plaster room wall, beveled walnut frame, matte dark iron side pivot
// brackets, glowing vintage matte-enamel dome lamp(s) + gallery track rail, rim-light,
// wall-bounce fill, beam-confined dust motes, true curved 3D evidence meshes (all 18 types
// including hinged multi_page_dossier & crinkled evidence_bag), lifecycle unpin/exit,
// entity spotlight dimming, zero-clipping clearanceZ connections with projected hover shadows,
// interlocking InstancedMesh metallic chain, conflict badge & severed cutAt animation,
// and 3-pass HalfFloatType MSAA CasePost with true rack-focus focusDist support.

import * as THREE from 'three';
import * as CaseKit2D from './casekit-2d.js';
import * as CaseMotion from './case-motion.js';
import { computeTrackLampPositions } from './case-layout.js';

const { makeCorkTextures, makeWoodTexture, makeYarnTexture, mulberry32 } = CaseKit2D;
const { YarnTensionSpring, smootherstep } = CaseMotion;

export const PIN_COLOR_HEX = Object.freeze({
  crimson: '#b51c22',
  red: '#c82026',
  brass: '#c99b3b',
  black: '#1d1f23',
  ivory: '#ece3cf',
  white: '#ece9e0',
  yellow: '#d8b434',
  blue: '#265c9a',
  green: '#2b7a4b',
});

// ---------------------------------------------------------------------------
// 1. PCSS Contact-Hardening Soft Shadows (Three r187 SpotLight & Directional)
// ---------------------------------------------------------------------------

/**
 * Patches Three.js `ShaderChunk.shadowmap_pars_fragment` so `THREE.BasicShadowMap`
 * performs PCSS (Percentage-Closer Soft Shadows) with interleaved gradient noise
 * rotation and Vogel disk blocker search + variable-width filtering.
 * Works cleanly for both SpotLight (PerspectiveCamera) and DirectionalLight (OrthographicCamera).
 */
export function enableSoftShadows(
  light,
  {
    softness = 0.22,
    maxPenumbra = 0.95,
    minPenumbra = 0.015,
    blockerSamples = 16,
    filterSamples = 24,
  } = {}
) {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (chunk.includes('casefilePCSS')) return true;

  const cam = light?.shadow?.camera;
  if (!cam) return false;

  const isPersp = Boolean(cam.isPerspectiveCamera);
  let width = 16;
  if (isPersp) {
    const targetDist = light.target
      ? light.position.distanceTo(light.target.position)
      : (cam.near + cam.far) * 0.5;
    width = 2 * Math.max(1, targetDist) * Math.tan(THREE.MathUtils.degToRad(cam.fov * 0.5));
  } else {
    width = Math.max(0.01, cam.right - cam.left);
  }

  const near = Math.max(0.01, cam.near);
  const far = Math.max(near + 0.1, cam.far);
  const f = (v) => Number(v).toFixed(6);

  const pcssGlsl = /* glsl */ `
#define CASEFILE_PCSS
#define CF_IS_PERSP ${isPersp ? 1 : 0}
#define CF_NEAR ${f(near)}
#define CF_FAR ${f(far)}
#define CF_WIDTH ${f(width)}
#define CF_SOFTNESS ${f(softness)}
#define CF_MAX_UV ${f(maxPenumbra / width)}
#define CF_MIN_UV ${f(minPenumbra / width)}
float cfIGN( vec2 p ) {
  return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) );
}
vec2 cfVogel( int i, int n, float phi ) {
  float r = sqrt( ( float( i ) + 0.5 ) / float( n ) );
  float t = float( i ) * 2.39996323 + phi;
  return vec2( cos( t ), sin( t ) ) * r;
}
float cfLinearZ( float d ) {
  #if CF_IS_PERSP == 1
    return ( CF_NEAR * CF_FAR ) / max( 1e-4, CF_FAR - d * ( CF_FAR - CF_NEAR ) );
  #else
    return CF_NEAR + d * ( CF_FAR - CF_NEAR );
  #endif
}
float casefilePCSS( sampler2D sm, vec2 uv, float zr ) {
  float phi = cfIGN( gl_FragCoord.xy ) * 6.2831853;
  float zRef = cfLinearZ( zr );
  float blk = 0.0;
  float n = 0.0;
  for ( int i = 0; i < ${blockerSamples}; i ++ ) {
    vec2 suv = clamp( uv + cfVogel( i, ${blockerSamples}, phi ) * CF_MAX_UV, vec2( 0.001 ), vec2( 0.999 ) );
    float d = textureLod( sm, suv, 0.0 ).r;
    if ( d < zr ) {
      blk += cfLinearZ( d );
      n += 1.0;
    }
  }
  if ( n < 0.5 ) return 1.0;
  float zBlk = blk / n;
  float gap = max( 0.0, zRef - zBlk );
  float rad = clamp( ( gap * CF_SOFTNESS ) / CF_WIDTH, CF_MIN_UV, CF_MAX_UV );
  float lit = 0.0;
  for ( int i = 0; i < ${filterSamples}; i ++ ) {
    vec2 suv = clamp( uv + cfVogel( i, ${filterSamples}, phi + 1.618 ) * rad, vec2( 0.001 ), vec2( 0.999 ) );
    float d = textureLod( sm, suv, 0.0 ).r;
    lit += step( zr, d );
  }
  return lit / float( ${filterSamples} );
}
`;

  const basicIdx = chunk.lastIndexOf('float getShadow( sampler2D shadowMap');
  const readStmt = 'float depth = texture2D( shadowMap, shadowCoord.xy ).r;';
  const at = basicIdx < 0 ? -1 : chunk.indexOf(readStmt, basicIdx);
  if (at < 0) {
    console.warn('casekit-3d: Three.js shadowmap_pars_fragment format changed; PCSS disabled.');
    return false;
  }

  const patched =
    chunk.slice(0, at) +
    'return mix( 1.0, casefilePCSS( shadowMap, shadowCoord.xy, shadowCoord.z ), shadowIntensity );\n' +
    chunk.slice(at);
  THREE.ShaderChunk.shadowmap_pars_fragment = patched.replace(
    '#ifdef USE_SHADOWMAP',
    '#ifdef USE_SHADOWMAP\n' + pcssGlsl
  );
  return true;
}

// ---------------------------------------------------------------------------
// 2. Helpers: Canvas -> Three Texture, Deterministic Hash & Motion Fallbacks
// ---------------------------------------------------------------------------

function hashInt(a, b) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function smoothClamp(x, a, b) {
  const t = THREE.MathUtils.clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function extractCanvas(src, preferKey = 'mapCanvas') {
  if (!src) return null;
  if (typeof HTMLCanvasElement !== 'undefined' && src instanceof HTMLCanvasElement) return src;
  if (src[preferKey]) return src[preferKey];
  if (src.canvas) return src.canvas;
  if (src.baseCanvas) return src.baseCanvas;
  if (src.map) return src.map;
  return src;
}

function makeCanvasTexture(canvas, { srgb = true, repeat = null, aniso = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = aniso;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

function makeDustSpriteCanvas(size = 64) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const half = size * 0.5;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.24, 'rgba(255, 246, 226, 0.44)');
  grad.addColorStop(0.58, 'rgba(255, 238, 206, 0.08)');
  grad.addColorStop(1.0, 'rgba(255, 238, 206, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function makeLampGlowSpriteCanvas(size = 128) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const half = size * 0.5;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 252, 238, 1.0)');
  grad.addColorStop(0.22, 'rgba(255, 232, 185, 0.78)');
  grad.addColorStop(0.52, 'rgba(255, 198, 128, 0.24)');
  grad.addColorStop(1.0, 'rgba(255, 180, 100, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function makeFallbackPlasterWallTextures(wallColorHex = '#d8d8d8', seed = 438) {
  const size = 256;
  const rnd = mulberry32(hashInt(seed, 439));
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = mapCanvas.height = size;
  const ctx = mapCanvas.getContext('2d');
  ctx.fillStyle = wallColorHex || '#d8d8d8';
  ctx.fillRect(0, 0, size, size);

  // Subtle painted-plaster trowel mottle & fine mineral tooth
  for (let i = 0; i < 240; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 10 + rnd() * 34;
    const bright = rnd() > 0.48;
    const alpha = 0.028 + rnd() * 0.036;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, bright ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`);
    grad.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 650; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const rw = 2 + rnd() * 14;
    const rh = 1 + rnd() * 6;
    const v = Math.round(112 + rnd() * 32);
    bctx.fillStyle = `rgba(${v},${v},${v},0.32)`;
    bctx.fillRect(x, y, rw, rh);
  }
  return { mapCanvas, bumpCanvas };
}

function makeFallbackSurfaceTextures(surface, seed = 42, size = 512) {
  const rnd = mulberry32(hashInt(seed, surface === 'slate-board' ? 613 : 577));
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = mapCanvas.height = size;
  const ctx = mapCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  if (surface === 'dark-felt') {
    ctx.fillStyle = '#1d2825';
    ctx.fillRect(0, 0, size, size);
    // Fine brushed wool micro-fibers & subtle matte variation
    for (let i = 0; i < 4200; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const ang = rnd() * Math.PI * 2;
      const len = 3 + rnd() * 8;
      const tone = rnd();
      ctx.strokeStyle =
        tone > 0.65
          ? 'rgba(54, 72, 66, 0.24)'
          : tone < 0.35
          ? 'rgba(12, 18, 16, 0.28)'
          : 'rgba(34, 48, 44, 0.22)';
      ctx.lineWidth = 0.8 + rnd() * 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();

      const bv = Math.round(105 + rnd() * 46);
      bctx.strokeStyle = `rgba(${bv},${bv},${bv},0.3)`;
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      bctx.stroke();
    }
    // Faint dusty chalk smudge streaks
    for (let i = 0; i < 18; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 18 + rnd() * 42;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(175, 190, 184, 0.045)');
      g.addColorStop(1, 'rgba(175, 190, 184, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  } else {
    // 'slate-board': matte dark architectural slate / magnetic steel with faint etched grid
    ctx.fillStyle = '#1e242b';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1600; i++) {
      const y = rnd() * size;
      const x = rnd() * size;
      const len = 18 + rnd() * 74;
      ctx.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.04)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + (rnd() - 0.5) * 1.4);
      ctx.stroke();
    }
    // Subtle chalk wipe smudges
    for (let i = 0; i < 24; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 24 + rnd() * 58;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(165, 178, 192, 0.04)');
      g.addColorStop(1, 'rgba(165, 178, 192, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Faint technical grid etch
    ctx.strokeStyle = 'rgba(168, 188, 208, 0.065)';
    ctx.lineWidth = 1;
    const step = size / 8;
    for (let g = 0; g <= size; g += step) {
      ctx.beginPath();
      ctx.moveTo(g + 0.5, 0);
      ctx.lineTo(g + 0.5, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g + 0.5);
      ctx.lineTo(size, g + 0.5);
      ctx.stroke();
    }
  }
  return { mapCanvas, bumpCanvas };
}

function makeFallbackPlasticCrinkleTexture(seed = 521) {
  const size = 256;
  const rnd = mulberry32(hashInt(seed, 541));
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  const ctx = bumpCanvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Diagonal polyethylene tension creases & soft crinkle fold ridges
  for (let i = 0; i < 42; i++) {
    const x0 = (rnd() - 0.2) * size;
    const y0 = (rnd() - 0.2) * size;
    const ang = (rnd() > 0.5 ? 0.55 : -0.62) + (rnd() - 0.5) * 0.45;
    const len = 65 + rnd() * 140;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;
    const w = 1.5 + rnd() * 4.5;
    ctx.strokeStyle = rnd() > 0.45 ? 'rgba(225,225,225,0.22)' : 'rgba(55,55,55,0.20)';
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(
      (x0 + x1) * 0.5 + (rnd() - 0.5) * 20,
      (y0 + y1) * 0.5 + (rnd() - 0.5) * 20,
      x1,
      y1
    );
    ctx.stroke();
  }
  const roughnessCanvas = document.createElement('canvas');
  roughnessCanvas.width = roughnessCanvas.height = size;
  const rctx = roughnessCanvas.getContext('2d');
  rctx.fillStyle = '#484848';
  rctx.fillRect(0, 0, size, size);
  rctx.globalAlpha = 0.45;
  rctx.drawImage(bumpCanvas, 0, 0);
  return { bumpCanvas, roughnessCanvas };
}

let _sharedHoverShadowTex = null;
function getHoverShadowTexture() {
  if (_sharedHoverShadowTex) return _sharedHoverShadowTex;
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0.0, 'rgba(10, 7, 5, 0.0)');
  grad.addColorStop(0.24, 'rgba(10, 7, 5, 0.36)');
  grad.addColorStop(0.5, 'rgba(8, 5, 4, 0.92)');
  grad.addColorStop(0.76, 'rgba(10, 7, 5, 0.36)');
  grad.addColorStop(1.0, 'rgba(10, 7, 5, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  _sharedHoverShadowTex = tex;
  return tex;
}

function makeConflictCordFallbackCanvas(colorHex = '#b51c22') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colorHex || '#b51c22';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#e5a324';
  const stripeW = 28;
  for (let x = -64; x < c.width + 64; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stripeW, 0);
    ctx.lineTo(x + stripeW - 36, c.height);
    ctx.lineTo(x - 36, c.height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = 0; y < c.height; y += 6) {
    ctx.fillRect(0, y, c.width, 1);
  }
  return c;
}

function makeConflictBadgeCanvas(label = '≠') {
  const text = String(label || '≠').trim() || '≠';
  const c = document.createElement('canvas');
  c.width = text.length > 3 ? 320 : 160;
  c.height = 112;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  // Dark archival crimson-bordered tag plate
  const pad = 8;
  ctx.fillStyle = '#1b1414';
  ctx.fillRect(pad, pad, c.width - pad * 2, c.height - pad * 2);
  ctx.strokeStyle = '#c82026';
  ctx.lineWidth = 7;
  ctx.strokeRect(pad + 3, pad + 3, c.width - (pad + 3) * 2, c.height - (pad + 3) * 2);
  ctx.strokeStyle = 'rgba(242, 212, 148, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad + 10, pad + 10, c.width - (pad + 10) * 2, c.height - (pad + 10) * 2);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f6e7c8';
  let fontPx = text.length <= 2 ? 58 : text.length <= 8 ? 34 : 26;
  ctx.font = `700 ${fontPx}px "CaseTypewriter", "CaseNews", Georgia, monospace`;
  const availW = c.width - 42;
  const mw = ctx.measureText(text).width;
  if (mw > availW) {
    fontPx = Math.max(16, Math.floor(fontPx * (availW / mw)));
    ctx.font = `700 ${fontPx}px "CaseTypewriter", "CaseNews", Georgia, monospace`;
  }
  ctx.fillText(text, c.width * 0.5, c.height * 0.52);
  return c;
}

function makeZoneHeaderCanvas(label, seed = 407) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  const rnd = mulberry32(hashInt(seed, 823));
  ctx.clearRect(0, 0, c.width, c.height);

  // Torn archival masking tape strip
  ctx.beginPath();
  ctx.moveTo(18, 12);
  ctx.lineTo(c.width - 18, 12);
  for (let y = 12; y <= c.height - 12; y += 6) {
    ctx.lineTo(c.width - 14 - rnd() * 12, y);
  }
  ctx.lineTo(18, c.height - 12);
  for (let y = c.height - 12; y >= 12; y -= 6) {
    ctx.lineTo(14 + rnd() * 12, y);
  }
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, 12, 0, c.height - 12);
  grad.addColorStop(0, 'rgba(226, 211, 176, 0.90)');
  grad.addColorStop(0.5, 'rgba(214, 198, 160, 0.94)');
  grad.addColorStop(1, 'rgba(202, 184, 146, 0.88)');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(154, 134, 96, 0.22)';
  ctx.lineWidth = 1;
  for (let y = 16; y < c.height - 14; y += 3) {
    ctx.beginPath();
    ctx.moveTo(18, y + (rnd() - 0.5) * 1.1);
    ctx.lineTo(c.width - 18, y + (rnd() - 0.5) * 1.1);
    ctx.stroke();
  }

  const text = String(label || '').toUpperCase();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#201b16';
  let fontPx = 30;
  ctx.font = `700 ${fontPx}px "CaseTypewriter", monospace`;
  const availW = c.width - 64;
  const mw = ctx.measureText(text).width;
  if (mw > availW) {
    fontPx = Math.max(16, Math.floor(fontPx * (availW / mw)));
    ctx.font = `700 ${fontPx}px "CaseTypewriter", monospace`;
  }
  ctx.fillText(text, c.width * 0.5, c.height * 0.52);
  return c;
}

function makeFallbackMaskingTapeCanvas(seed = 101) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  const rnd = mulberry32(hashInt(seed, 719));
  ctx.clearRect(0, 0, c.width, c.height);

  // Jagged torn ends on left & right of crepe masking tape
  ctx.beginPath();
  ctx.moveTo(14, 10);
  ctx.lineTo(c.width - 14, 10);
  for (let y = 10; y <= c.height - 10; y += 6) {
    ctx.lineTo(c.width - 12 - rnd() * 11, y);
  }
  ctx.lineTo(14, c.height - 10);
  for (let y = c.height - 10; y >= 10; y -= 6) {
    ctx.lineTo(12 + rnd() * 11, y);
  }
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, 10, 0, c.height - 10);
  grad.addColorStop(0, 'rgba(232, 216, 178, 0.84)');
  grad.addColorStop(0.5, 'rgba(222, 204, 162, 0.88)');
  grad.addColorStop(1, 'rgba(210, 190, 148, 0.82)');
  ctx.fillStyle = grad;
  ctx.fill();

  // Fine crepe horizontal fibers
  ctx.strokeStyle = 'rgba(176, 154, 114, 0.22)';
  ctx.lineWidth = 1;
  for (let y = 14; y < c.height - 12; y += 3) {
    ctx.beginPath();
    ctx.moveTo(14, y + (rnd() - 0.5) * 1.2);
    ctx.lineTo(c.width - 14, y + (rnd() - 0.5) * 1.2);
    ctx.stroke();
  }
  return c;
}

function evalPinApproachCompat(dt, { bounce = false, mass = 0.5 } = {}) {
  if (typeof CaseMotion.evalPinApproach === 'function') {
    const res = CaseMotion.evalPinApproach(dt, { bounce, mass });
    if (res && typeof res === 'object') {
      return {
        visible: res.visible !== undefined ? Boolean(res.visible) : dt >= 0,
        zOffset: res.zOffset ?? res.z ?? 0,
        yOffset: res.arcY ?? res.yOffset ?? res.y ?? 0,
        tiltX: res.tiltRad ?? res.tiltX ?? res.tilt ?? 0,
        impact: Boolean(res.impact ?? res.landed ?? dt >= 0.06),
        impactAt: res.impactAt ?? (bounce ? 0.105 : 0.055),
        progress: res.p ?? res.progress ?? THREE.MathUtils.clamp(dt / 0.1, 0, 1),
      };
    }
  }
  const clampedDt = Math.max(0, dt);
  const flightDur = bounce ? 0.105 : 0.055;
  if (clampedDt < flightDur) {
    const u = clampedDt / flightDur;
    const ease = u * u;
    const zOffset = (1 - ease) * 0.72;
    const yOffset = bounce ? Math.sin(u * Math.PI) * 0.22 : 0;
    const tiltX = bounce ? (1 - u) * 0.28 : 0;
    return { visible: dt >= 0, zOffset, yOffset, tiltX, impact: false, impactAt: flightDur, progress: u };
  }
  const postDt = clampedDt - flightDur;
  const bounceZ = bounce && postDt < 0.08
    ? Math.sin((postDt / 0.08) * Math.PI) * 0.085
    : 0;
  return { visible: true, zOffset: bounceZ, yOffset: 0, tiltX: 0, impact: true, impactAt: flightDur, progress: 1 };
}

function evalConnectionStagesCompat(conn, time, spring) {
  if (typeof CaseMotion.evalConnectionStages === 'function') {
    const st = CaseMotion.evalConnectionStages(conn, time);
    if (st && typeof st === 'object') {
      return {
        pin1P: st.pin1P ?? 1,
        pin1Impact: Boolean(st.pin1Impact ?? true),
        pin1Approach: st.pin1Approach || null,
        wrap1P: st.wrap1P ?? 0,
        stretchP: st.stretchP ?? 0,
        pin2P: st.pin2P ?? 0,
        pin2Impact: Boolean(st.pin2Impact ?? false),
        pin2Approach: st.pin2Approach || null,
        wrap2P: st.wrap2P ?? 0,
        // case-motion evalConnectionStages returns normalized vibAmp (~[-1.15, 1.15]); scale to world units
        vibAmp: (st.vibAmp ?? 0) * 0.062,
      };
    }
  }
  const drawAt = conn.drawAt ?? 0;
  const drawDur = Math.max(0.05, conn.drawDur ?? 1.0);
  const pin1At = conn.pin1At ?? drawAt;
  const wrapAt = conn.wrapAt ?? pin1At + drawDur * 0.12;
  const stretchAt = conn.stretchAt ?? pin1At + drawDur * 0.25;
  const stretchDur = Math.max(0.05, conn.stretchDur ?? drawDur * 0.65);
  const pin2At = conn.pin2At ?? stretchAt + stretchDur;

  const pin1P = THREE.MathUtils.clamp((time - pin1At) / Math.max(0.05, wrapAt - pin1At + 0.06), 0, 1);
  const wrap1P = smootherstep(wrapAt, Math.max(wrapAt + 0.04, stretchAt), time);
  const stretchP = smootherstep(stretchAt, stretchAt + stretchDur, time);
  const pin2P = THREE.MathUtils.clamp((time - pin2At) / 0.12, 0, 1);
  const wrap2P = smootherstep(pin2At + 0.05, pin2At + 0.14, time);
  const vibAmp = time >= pin2At + 0.05 && time < pin2At + 1.25
    ? spring.sample(time - (pin2At + 0.05), conn.material === 'rubber_band' ? 0.075 : 0.062)
    : 0;

  return {
    pin1P,
    pin1Impact: time >= pin1At,
    pin1Approach: null,
    wrap1P,
    stretchP,
    pin2P,
    pin2Impact: time >= pin2At,
    pin2Approach: null,
    wrap2P,
    vibAmp,
  };
}

// ---------------------------------------------------------------------------
// 3. Board Stage: Wall, Beveled Walnut Frame, Iron Side Pivot Brackets,
//    Double-Sided Corkboard, Wide Vintage Dome Lamp & Drifting Dust
// ---------------------------------------------------------------------------

function createWalnutFrame(width, height, woodTex, renderer, { doubleSided = false } = {}) {
  const group = new THREE.Group();
  group.name = 'walnut-frame';

  // Deeper, richer dark walnut frame (barD = 0.34) with ZERO corner metal plaques
  const barW = 0.48;
  const barD = 0.34;
  const lipW = 0.13;
  const lipD = 0.11;
  const outerW = width + barW * 2;
  const outerH = height + barW * 2;

  const aniso = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;
  const woodCanvas = extractCanvas(woodTex, 'mapCanvas');
  const woodNormalCanvas = woodTex?.normalCanvas || null;
  const woodRoughCanvas = woodTex?.roughnessCanvas || null;
  // ExtrudeGeometry uses world-unit UVs, so repeat < 1 produces authentic long wood grain
  const woodMap = woodCanvas ? makeCanvasTexture(woodCanvas, { srgb: true, repeat: [0.22, 0.22], aniso }) : null;
  const woodNormal = woodNormalCanvas
    ? makeCanvasTexture(woodNormalCanvas, { srgb: false, repeat: [0.22, 0.22], aniso })
    : null;

  // makeWoodTexture already bakes rich dark walnut tones (#1a0f09..#432818), so keep tint bright enough
  // not to crush diffuse to black and keep satin-matte roughness (0.84) + gentle normalScale (0.14)
  // to prevent harsh grazing specular fireflies from overhead lamp / cool room fill.
  const frameMat = new THREE.MeshStandardMaterial({
    color: '#d8c5b0',
    map: woodMap,
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.84,
    metalness: 0.02,
  });

  const bevelMat = new THREE.MeshStandardMaterial({
    color: '#9e8b77',
    map: woodMap,
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(0.1, 0.1),
    roughness: 0.9,
    metalness: 0.01,
  });

  const makeMiterRail = (x0, y0, x1, y1, ox0, oy0, ox1, oy1, depth, bevelSize = 0.028, bevelThickness = 0.032) => {
    const shape = new THREE.Shape();
    shape.moveTo(x0, y0);
    shape.lineTo(x1, y1);
    shape.lineTo(ox1, oy1);
    shape.lineTo(ox0, oy0);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness,
      bevelSize,
      bevelSegments: 3,
    });
  };

  const hw = width * 0.5;
  const hh = height * 0.5;
  const ohw = outerW * 0.5;
  const ohh = outerH * 0.5;

  const geos = [];
  const rails = [
    makeMiterRail(-hw, hh, hw, hh, -ohw, ohh, ohw, ohh, barD),
    makeMiterRail(hw, -hh, -hw, -hh, ohw, -ohh, -ohw, -ohh, barD),
    makeMiterRail(-hw, -hh, -hw, hh, -ohw, -ohh, -ohw, ohh, barD),
    makeMiterRail(hw, hh, hw, -hh, ohw, ohh, ohw, -ohh, barD),
  ];

  // Center frame around local z = 0 so both front (+0.07) and back (-0.07) cork faces sit inside a deep shadow recess
  for (const geo of rails) {
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, frameMat);
    mesh.position.z = -barD * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Deep beveled inner shadow recess trim on front face (and mirrored on back face for double-sided boards)
  const ihw = hw - lipW;
  const ihh = hh - lipW;
  const addInnerRecess = (zPos) => {
    const innerLips = [
      makeMiterRail(-ihw, ihh, ihw, ihh, -hw, hh, hw, hh, lipD, 0.014, 0.016),
      makeMiterRail(ihw, -ihh, -ihw, -ihh, hw, -hh, -hw, -hh, lipD, 0.014, 0.016),
      makeMiterRail(-ihw, -ihh, -ihw, ihh, -hw, -hh, -hw, hh, lipD, 0.014, 0.016),
      makeMiterRail(ihw, ihh, ihw, -ihh, hw, hh, hw, -hh, lipD, 0.014, 0.016),
    ];
    for (const geo of innerLips) {
      geos.push(geo);
      const mesh = new THREE.Mesh(geo, bevelMat);
      mesh.position.z = zPos;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  };

  addInnerRecess(0.055);
  if (doubleSided) {
    addInnerRecess(-0.055 - lipD);
  }

  return {
    group,
    frameMat,
    bevelMat,
    barW,
    barD,
    dispose() {
      for (const g of geos) g.dispose();
      frameMat.dispose();
      bevelMat.dispose();
      woodMap?.dispose();
      woodNormal?.dispose();
    },
  };
}

/**
 * Creates matte dark wrought-iron X-axis side pivot brackets mounted symmetrically on the
 * left and right edges of the walnut frame, with wall-anchor support arms.
 */
function createSidePivotBrackets(width, barW, pivotZ, wallZ) {
  const group = new THREE.Group();
  group.name = 'iron-pivot-brackets';

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#1e2126',
    roughness: 0.72,
    metalness: 0.56,
  });
  const boltMat = new THREE.MeshStandardMaterial({
    color: '#2d3138',
    roughness: 0.65,
    metalness: 0.68,
  });

  const geos = [];
  const axleGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.34, 14);
  axleGeo.rotateZ(Math.PI * 0.5);
  geos.push(axleGeo);

  const collarGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.11, 16);
  collarGeo.rotateZ(Math.PI * 0.5);
  geos.push(collarGeo);

  const yokeGeo = new THREE.BoxGeometry(0.11, 0.74, 0.24);
  geos.push(yokeGeo);

  const armLen = Math.max(0.28, Math.abs(pivotZ - wallZ));
  const armGeo = new THREE.BoxGeometry(0.1, 0.24, armLen);
  geos.push(armGeo);

  const wallPlateGeo = new THREE.BoxGeometry(0.24, 0.92, 0.05);
  geos.push(wallPlateGeo);

  const rivetGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.04, 10);
  rivetGeo.rotateX(Math.PI * 0.5);
  geos.push(rivetGeo);

  const outerHalfW = width * 0.5 + barW;

  for (const side of [-1, 1]) {
    const bGroup = new THREE.Group();
    const xBase = side * (outerHalfW + 0.11);

    const axle = new THREE.Mesh(axleGeo, ironMat);
    axle.position.set(side * (outerHalfW + 0.02), 0, pivotZ);
    axle.castShadow = true;
    axle.receiveShadow = true;
    bGroup.add(axle);

    const collar = new THREE.Mesh(collarGeo, boltMat);
    collar.position.set(side * (outerHalfW + 0.055), 0, pivotZ);
    collar.castShadow = true;
    bGroup.add(collar);

    const yoke = new THREE.Mesh(yokeGeo, ironMat);
    yoke.position.set(xBase + side * 0.06, 0, pivotZ);
    yoke.castShadow = true;
    yoke.receiveShadow = true;
    bGroup.add(yoke);

    // Support arm reaching back to detective room wall
    const arm = new THREE.Mesh(armGeo, ironMat);
    arm.position.set(xBase + side * 0.06, 0, (pivotZ + wallZ) * 0.5);
    arm.castShadow = true;
    bGroup.add(arm);

    const plate = new THREE.Mesh(wallPlateGeo, ironMat);
    plate.position.set(xBase + side * 0.06, 0, wallZ + 0.025);
    plate.receiveShadow = true;
    bGroup.add(plate);

    for (const ry of [-0.24, 0.24]) {
      const riv = new THREE.Mesh(rivetGeo, boltMat);
      riv.position.set(xBase + side * 0.06, ry, pivotZ + 0.12);
      bGroup.add(riv);
    }

    group.add(bGroup);
  }

  return {
    group,
    ironMat,
    dispose() {
      for (const g of geos) g.dispose();
      ironMat.dispose();
      boltMat.dispose();
    },
  };
}

/**
 * Models a wider, unmistakable vintage matte-enamel dome lamp hood with a warm
 * incandescent filament glow, inner diffuser bloom sprite, subtle gunmetal rim ring,
 * and soft Fresnel volumetric light cone.
 */
function createOverheadDomeLamp(lampPos, targetPos, lampColorHex, { beamOpacity = 0.13, hasTrackRail = false } = {}) {
  const group = new THREE.Group();
  group.name = 'overhead-dome-lamp';
  group.position.set(lampPos[0], lampPos[1], lampPos[2]);

  const dir = new THREE.Vector3(
    targetPos[0] - lampPos[0],
    targetPos[1] - lampPos[1],
    targetPos[2] - lampPos[2]
  ).normalize();
  const down = new THREE.Vector3(0, -1, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(down, dir);
  const fixture = new THREE.Group();
  fixture.quaternion.copy(quat);
  group.add(fixture);

  const geos = [];
  const mats = [];
  const texs = [];

  // Matte dark iron ceiling conduit stem (shorter clamp stem when mounted on gallery track rail)
  const stemLen = hasTrackRail ? 0.65 : 5.2;
  const stemGeo = new THREE.CylinderGeometry(0.036, 0.036, stemLen, 12);
  const stemMat = new THREE.MeshStandardMaterial({ color: '#161a1e', roughness: 0.54, metalness: 0.72 });
  geos.push(stemGeo);
  mats.push(stemMat);
  const stem = new THREE.Mesh(stemGeo, stemMat);
  stem.position.y = hasTrackRail ? 0.66 : 2.9;
  fixture.add(stem);

  // Vented top cap + weathered brass swivel collar
  const capGeo = new THREE.CylinderGeometry(0.14, 0.21, 0.22, 20);
  const capMat = new THREE.MeshStandardMaterial({ color: '#1d2429', roughness: 0.50, metalness: 0.55 });
  geos.push(capGeo);
  mats.push(capMat);
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = 0.34;
  fixture.add(cap);

  const collarGeo = new THREE.CylinderGeometry(0.095, 0.125, 0.14, 18);
  const collarMat = new THREE.MeshStandardMaterial({ color: '#8a703d', roughness: 0.42, metalness: 0.74 });
  geos.push(collarGeo);
  mats.push(collarMat);
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.position.y = 0.47;
  fixture.add(collar);

  // Wide vintage spun-metal matte-enamel dome hood (outer profile)
  const hoodPts = [
    new THREE.Vector2(0.02, 0.30),
    new THREE.Vector2(0.20, 0.27),
    new THREE.Vector2(0.46, 0.18),
    new THREE.Vector2(0.74, 0.04),
    new THREE.Vector2(0.95, -0.11),
    new THREE.Vector2(1.06, -0.24),
    new THREE.Vector2(1.09, -0.28),
    new THREE.Vector2(1.04, -0.29),
    new THREE.Vector2(0.92, -0.13),
    new THREE.Vector2(0.70, 0.01),
    new THREE.Vector2(0.42, 0.14),
    new THREE.Vector2(0.02, 0.24),
  ];
  const hoodGeo = new THREE.LatheGeometry(hoodPts, 40);
  const hoodMat = new THREE.MeshStandardMaterial({
    color: '#1e262b',
    roughness: 0.48,
    metalness: 0.46,
    side: THREE.DoubleSide,
  });
  geos.push(hoodGeo);
  mats.push(hoodMat);
  const hood = new THREE.Mesh(hoodGeo, hoodMat);
  hood.castShadow = false; // Do not occlude internal SpotLight
  fixture.add(hood);

  // Subtle rolled gunmetal rim catch-light ring around the dome skirt
  const rimGeo = new THREE.TorusGeometry(1.065, 0.025, 12, 48);
  rimGeo.rotateX(Math.PI * 0.5);
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#5a646f',
    emissive: new THREE.Color(lampColorHex),
    emissiveIntensity: 0.14,
    roughness: 0.34,
    metalness: 0.72,
  });
  geos.push(rimGeo);
  mats.push(rimMat);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.y = -0.275;
  fixture.add(rim);

  // Warm glowing inner enamel diffuser inset cleanly inside the dome mouth
  const linerPts = [
    new THREE.Vector2(0.02, 0.21),
    new THREE.Vector2(0.38, 0.12),
    new THREE.Vector2(0.66, -0.01),
    new THREE.Vector2(0.88, -0.14),
    new THREE.Vector2(0.98, -0.24),
  ];
  const linerGeo = new THREE.LatheGeometry(linerPts, 32);
  const linerMat = new THREE.MeshStandardMaterial({
    color: '#fae6c6',
    emissive: new THREE.Color(lampColorHex),
    emissiveIntensity: 0.78,
    roughness: 0.48,
    metalness: 0.04,
    side: THREE.BackSide,
  });
  geos.push(linerGeo);
  mats.push(linerMat);
  const liner = new THREE.Mesh(linerGeo, linerMat);
  fixture.add(liner);

  // Warm incandescent tungsten filament bulb visibly glowing under the bell
  const bulbGeo = new THREE.SphereGeometry(0.165, 18, 14);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fff8e6',
    emissive: new THREE.Color(lampColorHex),
    emissiveIntensity: 3.4,
    roughness: 0.18,
  });
  geos.push(bulbGeo);
  mats.push(bulbMat);
  const bulb = new THREE.Mesh(bulbGeo, bulbMat);
  bulb.position.y = -0.11;
  fixture.add(bulb);

  // Soft incandescent halo sprite tucked cleanly inside the dome mouth
  const glowTex = makeCanvasTexture(makeLampGlowSpriteCanvas(128), { srgb: true });
  texs.push(glowTex);
  const glowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: new THREE.Color(lampColorHex),
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  mats.push(glowMat);
  const glowSprite = new THREE.Sprite(glowMat);
  glowSprite.position.set(0, -0.22, 0);
  glowSprite.scale.set(1.55, 0.92, 1);
  glowSprite.renderOrder = 2;
  fixture.add(glowSprite);

  // Soft Fresnel additive volumetric light cone fading smoothly to 0 at edges & bottom
  const coneLen = 10.6;
  const coneRadius = 5.6;
  const coneGeo = new THREE.ConeGeometry(coneRadius, coneLen, 44, 1, true);
  coneGeo.translate(0, -coneLen * 0.5, 0);
  geos.push(coneGeo);

  const coneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(lampColorHex) },
      uOpacity: { value: beamOpacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float axial = smoothstep(0.0, 0.68, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
        float fresnel = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.4);
        float alpha = axial * fresnel * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });
  mats.push(coneMat);

  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.y = -0.25;
  cone.renderOrder = 2;
  fixture.add(cone);

  return {
    group,
    fixture,
    bulb,
    bulbMat,
    linerMat,
    rimMat,
    glowMat,
    cone,
    coneMat,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}

function createGalleryTrackRail(lampSpecs) {
  const group = new THREE.Group();
  group.name = 'gallery-track-rail';
  const geos = [];
  const mats = [];

  if (!Array.isArray(lampSpecs) || lampSpecs.length <= 1) {
    return { group, dispose() {} };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let railY = lampSpecs[0].y + 0.62;
  let railZ = lampSpecs[0].z;
  for (const s of lampSpecs) {
    minX = Math.min(minX, s.x);
    maxX = Math.max(maxX, s.x);
    railY = Math.max(railY, s.y + 0.62);
    railZ = s.z;
  }

  const ironMat = new THREE.MeshStandardMaterial({
    color: '#171b20',
    roughness: 0.56,
    metalness: 0.68,
  });
  const clampMat = new THREE.MeshStandardMaterial({
    color: '#2c3138',
    roughness: 0.46,
    metalness: 0.78,
  });
  mats.push(ironMat, clampMat);

  const railLen = Math.max(4, maxX - minX + 2.2);
  const railGeo = new THREE.BoxGeometry(railLen, 0.095, 0.11);
  geos.push(railGeo);
  const railBar = new THREE.Mesh(railGeo, ironMat);
  railBar.position.set((minX + maxX) * 0.5, railY, railZ);
  group.add(railBar);

  // Ceiling suspension rods at rail ends
  const rodGeo = new THREE.CylinderGeometry(0.028, 0.028, 4.6, 10);
  geos.push(rodGeo);
  for (const rx of [minX - 0.65, maxX + 0.65]) {
    const rod = new THREE.Mesh(rodGeo, ironMat);
    rod.position.set(rx, railY + 2.3, railZ);
    group.add(rod);
  }

  // Clamp collars over each track lamp
  const clampGeo = new THREE.BoxGeometry(0.24, 0.16, 0.18);
  geos.push(clampGeo);
  for (const s of lampSpecs) {
    const cl = new THREE.Mesh(clampGeo, clampMat);
    cl.position.set(s.x, railY - 0.02, railZ);
    group.add(cl);
  }

  return {
    group,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

function createDustMotes(seed, dustColorHex = '#ffdfb4', dustOpacity = 0.19, count = 110, width = 16, height = 10, lampSpecs = null) {
  const rnd = mulberry32(hashInt(seed, 911));
  const specs =
    Array.isArray(lampSpecs) && lampSpecs.length > 0
      ? lampSpecs
      : [{ x: 0, y: height * 0.5 + 1.0, z: 2.25, targetX: 0, targetY: -0.25 }];

  const totalCount = Math.min(200, Math.round(count * (1 + (specs.length - 1) * 0.35)));
  const basePos = new Float32Array(totalCount * 3);
  const pos = new Float32Array(totalCount * 3);
  const phases = new Float32Array(totalCount * 3);

  for (let i = 0; i < totalCount; i++) {
    const sp = specs[i % specs.length];
    // Confine particles strictly inside the overhead lamp beam cone, behind macro camera lenses (z in [0.55, 2.05])
    const uDepth = 0.1 + rnd() * 0.86; // 0 = near lamp mouth, 1 = lower board area
    const yTop = sp.y - 0.45;
    const yBot = -height * 0.36;
    const y = THREE.MathUtils.lerp(yTop, yBot, uDepth);

    const maxConeR = THREE.MathUtils.lerp(0.62, Math.min(3.8, width * 0.26), uDepth);
    const r = Math.sqrt(rnd()) * maxConeR;
    const ang = rnd() * Math.PI * 2;
    const cx = THREE.MathUtils.lerp(sp.x, sp.targetX ?? sp.x, uDepth * 0.6);
    const x = cx + Math.cos(ang) * r;
    const zCenter = THREE.MathUtils.lerp(Math.min(sp.z, 2.1), 1.05, uDepth);
    const z = THREE.MathUtils.clamp(zCenter + Math.sin(ang) * Math.min(0.65, r * 0.35), 0.55, 2.05);

    basePos[i * 3] = x;
    basePos[i * 3 + 1] = y;
    basePos[i * 3 + 2] = z;
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    phases[i * 3] = rnd() * Math.PI * 2;
    phases[i * 3 + 1] = 0.22 + rnd() * 0.38;
    phases[i * 3 + 2] = 0.55 + rnd() * 0.75;
  }

  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(pos, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);

  const sprite = makeCanvasTexture(makeDustSpriteCanvas(64), { srgb: true });
  const mat = new THREE.PointsMaterial({
    color: new THREE.Color(dustColorHex),
    map: sprite,
    size: 0.044, // ~45% smaller than v2 (0.08) so zero blurry white smudge dots over documents
    transparent: true,
    opacity: THREE.MathUtils.clamp(dustOpacity, 0.12, 0.24),
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'dust-motes';
  points.renderOrder = 3;

  const update = (time) => {
    for (let i = 0; i < totalCount; i++) {
      const ph = phases[i * 3];
      const sp = phases[i * 3 + 1];
      const amp = phases[i * 3 + 2];
      pos[i * 3] = basePos[i * 3] + Math.sin(time * sp + ph) * 0.12 * amp;
      pos[i * 3 + 1] = basePos[i * 3 + 1] + Math.cos(time * sp * 0.8 + ph * 1.3) * 0.14 * amp;
      pos[i * 3 + 2] = basePos[i * 3 + 2] + Math.sin(time * sp * 0.6 + ph * 0.7) * 0.06 * amp;
    }
    attr.needsUpdate = true;
  };

  return {
    points,
    mat,
    update,
    dispose() {
      geo.dispose();
      mat.dispose();
      sprite.dispose();
    },
  };
}

const BOARD_SURFACE_PROPS = Object.freeze({
  'fine-cork': { roughness: 0.93, metalness: 0.0, normalScale: 0.28, bumpScale: 0.024 },
  'dark-felt': { roughness: 0.97, metalness: 0.0, normalScale: 0.22, bumpScale: 0.022 },
  'slate-board': { roughness: 0.62, metalness: 0.12, normalScale: 0.16, bumpScale: 0.012 },
});

/**
 * Builds the physical detective board stage:
 * - Subtle textured matte plaster room wall (recessed cleanly on double-sided boards for 180° flips)
 * - `boardPivot` centered on the X-axis at `(0, 0, -0.07)` containing:
 *   * Twin-faced multi-surface board (`fine-cork`, `dark-felt`, `slate-board`)
 *   * Deep beveled dark walnut wooden frame (`barD = 0.34`, zero corner plaques)
 *   * Optional archival masking-tape/stencil zone headers on wide/mega-wall boards
 *   * `frontGroup` (at local `z = +0.07`) and `backGroup` (at local `z = -0.07`, rotated `Math.PI` around X)
 * - Static matte dark iron X-axis side pivot brackets mounted on left & right rails
 * - Glowing vintage matte-enamel dome lamp(s) + multi-lamp gallery track rail (`computeTrackLampPositions`)
 * - Deterministic beam-confined drifting 3D dust motes
 */
export function createBoardStage(renderer, opts = {}) {
  const {
    width = 16,
    height = 10,
    surface = 'fine-cork',
    presetName = null,
    board = null,
    zones = null,
    trackLamps = null,
    corkSeed = 42,
    seed = 407,
    doubleSided = false,
    hasFlips = false,
    skipWall = false,
    wallSpanWidth = null,
    preset = null,
    scene = null,
  } = opts;

  if (renderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.BasicShadowMap;
  }

  const group = new THREE.Group();
  group.name = 'board-stage';

  const corkDepth = 0.14;
  const pivotZ = -corkDepth * 0.5; // -0.07 so front board face sits exactly at world z = 0
  const allowFlip = Boolean(doubleSided || hasFlips);

  const wallColor = preset?.wallColor ?? '#152229';
  const frameColor = preset?.frameColor ?? '#3d2517';
  const lampColor = preset?.lampColor ?? '#ffd39b';
  const beamOpacity = preset?.beamOpacity ?? 0.13;
  const dustColor = preset?.dustColor ?? '#ffdfb4';
  const dustOpacity = preset?.dustOpacity ?? 0.19;
  const wallBounceIntensity = preset?.wallBounceIntensity ?? 0.52;

  const aniso = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;

  // 1. Subtle matte painted-plaster detective room wall (ZERO pitch-black void!)
  const wallZ = allowFlip ? -(height * 0.5 + 1.35) : -0.46;
  const wallW = Math.max(wallSpanWidth ? wallSpanWidth * 3.2 : width * 5.0, 76);
  const wallH = Math.max(height * 5.0, 56);
  const wallGeo = new THREE.PlaneGeometry(wallW, wallH);

  // Generate neutral light-grey plaster texture so wallMat.color controls mood color cleanly without double-darkening
  const plasterData = skipWall
    ? null
    : typeof CaseKit2D.makePlasterWallTextures === 'function'
    ? CaseKit2D.makePlasterWallTextures('#d8d8d8', seed + 31)
    : makeFallbackPlasterWallTextures('#d8d8d8', seed + 31);
  const wallRepeat = [Math.max(4, wallW / 10), Math.max(4, wallH / 10)];
  const wallMap = plasterData?.mapCanvas
    ? makeCanvasTexture(extractCanvas(plasterData, 'mapCanvas'), { srgb: true, repeat: wallRepeat, aniso })
    : null;
  const wallNormal = plasterData?.normalCanvas
    ? makeCanvasTexture(plasterData.normalCanvas, { srgb: false, repeat: wallRepeat, aniso })
    : null;
  const wallBump =
    !wallNormal && plasterData?.bumpCanvas
      ? makeCanvasTexture(plasterData.bumpCanvas, { srgb: false, repeat: wallRepeat, aniso })
      : null;

  const wallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(wallColor).multiplyScalar(1.35),
    emissive: new THREE.Color(wallColor),
    emissiveIntensity: 0.24 * Math.max(0.4, wallBounceIntensity),
    map: wallMap,
    ...(wallNormal
      ? { normalMap: wallNormal, normalScale: new THREE.Vector2(0.24, 0.24) }
      : wallBump
      ? { bumpMap: wallBump, bumpScale: 0.035 }
      : {}),
    roughness: 0.93,
    metalness: 0.02,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.name = 'detective-wall';
  wall.position.set(0, 0, wallZ);
  wall.receiveShadow = true;
  if (!skipWall) {
    group.add(wall);
  }

  // 2. X-Axis Pivoting Board Assembly
  const boardPivot = new THREE.Group();
  boardPivot.name = 'board-pivot';
  boardPivot.position.set(0, 0, pivotZ);
  group.add(boardPivot);

  // Multi-surface board textures ('fine-cork', 'dark-felt', 'slate-board')
  const surfaceKey = BOARD_SURFACE_PROPS[surface] ? surface : 'fine-cork';
  const surfProps = BOARD_SURFACE_PROPS[surfaceKey];
  let surfData = null;
  if (typeof CaseKit2D.makeBoardSurfaceTextures === 'function') {
    surfData = CaseKit2D.makeBoardSurfaceTextures(surfaceKey, { seed: corkSeed, size: 1024 });
  } else if (surfaceKey === 'fine-cork') {
    surfData = makeCorkTextures(corkSeed, 1024);
  } else {
    surfData = makeFallbackSurfaceTextures(surfaceKey, corkSeed, 512);
  }

  const corkRepeat = [Math.max(1, width / 6.4), Math.max(1, height / 6.2)];
  const corkMap = makeCanvasTexture(extractCanvas(surfData, 'mapCanvas'), { srgb: true, repeat: corkRepeat, aniso });
  const corkNormal = surfData?.normalCanvas
    ? makeCanvasTexture(surfData.normalCanvas, { srgb: false, repeat: corkRepeat, aniso })
    : null;
  const corkBump =
    !corkNormal && surfData?.bumpCanvas
      ? makeCanvasTexture(surfData.bumpCanvas, { srgb: false, repeat: corkRepeat, aniso })
      : null;
  const corkRough = surfData?.roughnessCanvas
    ? makeCanvasTexture(surfData.roughnessCanvas, { srgb: false, repeat: corkRepeat, aniso })
    : null;

  const corkGeo = new THREE.BoxGeometry(width, height, corkDepth);
  const corkMat = new THREE.MeshStandardMaterial({
    map: corkMap,
    ...(corkNormal
      ? { normalMap: corkNormal, normalScale: new THREE.Vector2(surfProps.normalScale, surfProps.normalScale) }
      : corkBump
      ? { bumpMap: corkBump, bumpScale: surfProps.bumpScale }
      : {}),
    roughnessMap: corkRough,
    roughness: surfProps.roughness,
    metalness: surfProps.metalness,
  });
  const cork = new THREE.Mesh(corkGeo, corkMat);
  cork.name = 'corkboard';
  cork.position.set(0, 0, 0); // +Z at +0.07 (world 0.0), -Z at -0.07
  cork.receiveShadow = true;
  cork.castShadow = true;
  boardPivot.add(cork);

  // Helper: map mood frameColor onto a soft tint multiplier for the pre-darkened walnut texture
  const applyFrameTint = (hex) => {
    const c = new THREE.Color(hex || '#3d2517');
    frame.frameMat.color.setRGB(
      THREE.MathUtils.clamp(0.76 + c.r * 2.2, 0.76, 1.24),
      THREE.MathUtils.clamp(0.72 + c.g * 2.2, 0.72, 1.18),
      THREE.MathUtils.clamp(0.68 + c.b * 2.0, 0.68, 1.14)
    );
    frame.bevelMat.color.copy(frame.frameMat.color).multiplyScalar(0.76);
  };

  // 3. Deep beveled dark walnut wooden frame (symmetrical front/back inside boardPivot)
  const woodTex = makeWoodTexture(seed + 17);
  const frame = createWalnutFrame(width, height, woodTex, renderer, { doubleSided: allowFlip });
  applyFrameTint(frameColor);
  boardPivot.add(frame.group);

  // Front & Back evidence/connection groups attached to boardPivot
  const frontGroup = new THREE.Group();
  frontGroup.name = 'board-front-group';
  frontGroup.position.set(0, 0, corkDepth * 0.5); // world z = 0 when angleRad = 0
  boardPivot.add(frontGroup);

  const backGroup = new THREE.Group();
  backGroup.name = 'board-back-group';
  backGroup.position.set(0, 0, -corkDepth * 0.5);
  backGroup.rotation.x = Math.PI; // When boardPivot.rotation.x = Math.PI, backGroup faces +Z upright at world z = 0!
  boardPivot.add(backGroup);

  // Optional archival masking-tape/stencil zone headers on wide / mega-wall boards
  const zoneHeaderDisposables = [];
  const boardZones = Array.isArray(zones) ? zones : Array.isArray(board?.zones) ? board.zones : [];
  const effectivePreset = presetName || board?.preset || null;
  const showZoneHeaders =
    boardZones.length > 0 && (width >= 20 || effectivePreset === 'wide' || effectivePreset === 'mega-wall');

  for (let zi = 0; zi < boardZones.length; zi++) {
    const z = boardZones[zi];
    if (!z || !Array.isArray(z.bounds) || z.bounds.length !== 4) continue;
    if (!showZoneHeaders && z.showHeader !== true) continue;
    const zLabel = z.label || z.name;
    if (!zLabel) continue;
    const [x0, y0, x1, y1] = z.bounds;
    const zW = Math.max(1.4, x1 - x0);
    const stripW = Math.min(zW * 0.68, 4.4);
    const stripH = 0.44;
    const zCanvas = makeZoneHeaderCanvas(zLabel, seed + zi * 41);
    const zTex = makeCanvasTexture(zCanvas, { srgb: true, aniso });
    const zGeo = new THREE.PlaneGeometry(stripW, stripH);
    const zMat = new THREE.MeshStandardMaterial({
      map: zTex,
      transparent: true,
      opacity: 0.94,
      roughness: 0.86,
      metalness: 0.0,
      depthWrite: false,
    });
    const zMesh = new THREE.Mesh(zGeo, zMat);
    zMesh.position.set((x0 + x1) * 0.5, Math.min(height * 0.5 - 0.36, y1 - 0.14), 0.015);
    zMesh.rotation.z = THREE.MathUtils.degToRad(((zi % 2 === 0 ? -1 : 1) * 0.8));
    zMesh.receiveShadow = true;
    const zParent = z.side === 'back' ? backGroup : frontGroup;
    zParent.add(zMesh);
    zoneHeaderDisposables.push(zGeo, zMat, zTex);
  }

  // 4. Static matte dark iron X-axis side pivot brackets
  const brackets = createSidePivotBrackets(width, frame.barW, pivotZ, wallZ);
  group.add(brackets.group);

  // 5. Overhead vintage dome lamp(s) + optional gallery track rail (via computeTrackLampPositions)
  const boardSpecForLamps = {
    ...(board || {}),
    width,
    height,
    preset: effectivePreset,
    trackLamps: trackLamps ?? board?.trackLamps ?? null,
    zones: boardZones,
  };
  const baseLampPos = preset?.lampPos ?? [0, height * 0.5 + 1.0, 2.3];
  const rawLampSpecs = computeTrackLampPositions(boardSpecForLamps, baseLampPos);

  // Position dome hoods cleanly right above the top walnut frame (clearing 180° flip arc while visible in shot_01 & shot_09)
  const visibleHoodY = height * 0.5 + 0.96;
  const lampSpecs = rawLampSpecs.map((s) => ({
    ...s,
    hoodX: s.x,
    hoodY: height <= 12 ? Math.min(s.y, visibleHoodY) : Math.min(s.y, height * 0.5 + 1.18),
    hoodZ: Math.min(s.z, 2.35),
  }));

  const hasTrackRail = lampSpecs.length > 1;
  const trackRail = createGalleryTrackRail(
    lampSpecs.map((s) => ({ x: s.hoodX, y: s.hoodY, z: s.hoodZ }))
  );
  if (hasTrackRail) group.add(trackRail.group);

  const lamps = lampSpecs.map((s) => {
    const fixture = createOverheadDomeLamp(
      [s.hoodX, s.hoodY, s.hoodZ],
      [s.targetX ?? s.x, s.targetY ?? -0.25, 0],
      lampColor,
      { beamOpacity: beamOpacity * (hasTrackRail ? 0.78 : 1.0), hasTrackRail }
    );
    group.add(fixture.group);
    return fixture;
  });
  const lamp = lamps[0];
  const lampPos = [lampSpecs[0].hoodX, lampSpecs[0].hoodY, lampSpecs[0].hoodZ];

  // 6. Beam-confined drifting 3D dust motes
  const dust = createDustMotes(
    seed,
    dustColor,
    dustOpacity,
    110,
    width,
    height,
    lampSpecs.map((s) => ({ x: s.hoodX, y: s.hoodY, z: s.hoodZ, targetX: s.targetX, targetY: s.targetY }))
  );
  group.add(dust.points);

  if (scene) scene.add(group);

  const applyPreset = (p) => {
    if (!p) return;
    if (p.wallColor) {
      wallMat.color.set(p.wallColor).multiplyScalar(1.35);
      wallMat.emissive.set(p.wallColor);
    }
    if (p.wallBounceIntensity !== undefined) {
      wallMat.emissiveIntensity = 0.24 * Math.max(0.4, p.wallBounceIntensity);
    }
    if (p.frameColor) {
      applyFrameTint(p.frameColor);
    }
    for (const lp of lamps) {
      if (p.lampColor) {
        lp.bulbMat.emissive.set(p.lampColor);
        lp.linerMat.emissive.set(p.lampColor);
        lp.rimMat.emissive.set(p.lampColor);
        lp.glowMat.color.set(p.lampColor);
        lp.coneMat.uniforms.uColor.value.set(p.lampColor);
      }
      if (p.beamOpacity !== undefined) {
        lp.coneMat.uniforms.uOpacity.value = p.beamOpacity * (hasTrackRail ? 0.78 : 1.0);
      } else if (p.lampIntensity !== undefined) {
        const k = Math.max(0.3, Math.min(1.5, p.lampIntensity / 4.8));
        lp.coneMat.uniforms.uOpacity.value = 0.12 * k * (hasTrackRail ? 0.78 : 1.0);
      }
    }
    if (p.dustColor) dust.mat.color.set(p.dustColor);
    if (p.dustOpacity !== undefined) {
      dust.mat.opacity = THREE.MathUtils.clamp(p.dustOpacity, 0.12, 0.24);
    }
  };

  return {
    group,
    boardPivot,
    frontGroup,
    backGroup,
    wall,
    wallMat,
    cork,
    corkMat,
    surface: surfaceKey,
    frame,
    brackets,
    lamp,
    lamps,
    lampSpecs,
    trackRail,
    dust,
    lampPos,
    wallZ,
    width,
    height,
    update: dust.update,
    applyPreset,
    dispose() {
      wallGeo.dispose();
      wallMat.dispose();
      wallMap?.dispose();
      wallNormal?.dispose();
      wallBump?.dispose();
      corkGeo.dispose();
      corkMat.dispose();
      corkMap.dispose();
      corkNormal?.dispose();
      corkBump?.dispose();
      corkRough?.dispose();
      for (const d of zoneHeaderDisposables) d.dispose();
      frame.dispose();
      brackets.dispose();
      trackRail.dispose();
      for (const lp of lamps) lp.dispose();
      dust.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// 4. Board Lights & Mood Interpolation (Multi-Lamp Track + Wall Bounce + Rim)
// ---------------------------------------------------------------------------

export const DEFAULT_MOOD_PRESETS = {
  'noir-tungsten': {
    wallColor: '#152229',
    frameColor: '#3d2517',
    lampColor: '#ffd39b',
    lampIntensity: 4.9,
    lampAngle: 0.94,
    lampPenumbra: 0.88,
    lampPos: [0, 6.75, 3.65],
    fillColor: '#5c7a8f',
    fillIntensity: 0.72,
    hemiSky: '#566e80',
    hemiGround: '#3e2919',
    hemiIntensity: 0.62,
    rimColor: '#84a4bc',
    rimIntensity: 0.55,
    wallBounceColor: '#c98b4e',
    wallBounceIntensity: 0.52,
    beamOpacity: 0.13,
    dustColor: '#ffdfb4',
    dustOpacity: 0.19,
    post: {
      exposure: 1.07,
      contrast: 1.07,
      saturation: 0.93,
      tint: '#fff5e8',
      shadowTint: '#1d2428',
      shadowLift: 0.042,
      vignette: 0.34,
      vignetteColor: '#070c10',
      grain: 0.006,
      grainSize: 1.5,
      ao: 0.38,
      aoTint: '#1b140e',
      chroma: 0.0009,
      sharpen: 0.26,
      bloom: 0.11,
    },
  },
  'cold-case': {
    wallColor: '#101b29',
    frameColor: '#302724',
    lampColor: '#cfe6ff',
    lampIntensity: 4.5,
    lampAngle: 0.96,
    lampPenumbra: 0.84,
    lampPos: [0, 6.75, 3.65],
    fillColor: '#6c89aa',
    fillIntensity: 0.78,
    hemiSky: '#6481a3',
    hemiGround: '#243040',
    hemiIntensity: 0.64,
    rimColor: '#98b8de',
    rimIntensity: 0.58,
    wallBounceColor: '#79a3cf',
    wallBounceIntensity: 0.48,
    beamOpacity: 0.11,
    dustColor: '#cfe4ff',
    dustOpacity: 0.15,
    post: {
      exposure: 1.05,
      contrast: 1.09,
      saturation: 0.80,
      tint: '#ebf4ff',
      shadowTint: '#101c2a',
      shadowLift: 0.038,
      vignette: 0.38,
      vignetteColor: '#050a12',
      grain: 0.0065,
      grainSize: 1.5,
      ao: 0.40,
      aoTint: '#0c1522',
      chroma: 0.0010,
      sharpen: 0.30,
      bloom: 0.10,
    },
  },
  'amber-archive': {
    wallColor: '#1f1911',
    frameColor: '#4a2c17',
    lampColor: '#ffbe6b',
    lampIntensity: 5.0,
    lampAngle: 0.90,
    lampPenumbra: 0.88,
    lampPos: [0, 6.75, 3.65],
    fillColor: '#987654',
    fillIntensity: 0.70,
    hemiSky: '#8a6e4d',
    hemiGround: '#472a15',
    hemiIntensity: 0.62,
    rimColor: '#d4a670',
    rimIntensity: 0.48,
    wallBounceColor: '#d99247',
    wallBounceIntensity: 0.56,
    beamOpacity: 0.15,
    dustColor: '#ffd392',
    dustOpacity: 0.22,
    post: {
      exposure: 1.09,
      contrast: 1.05,
      saturation: 0.96,
      tint: '#ffeed6',
      shadowTint: '#2a190d',
      shadowLift: 0.048,
      vignette: 0.32,
      vignetteColor: '#0d0804',
      grain: 0.0068,
      grainSize: 1.5,
      ao: 0.36,
      aoTint: '#23150a',
      chroma: 0.0009,
      sharpen: 0.24,
      bloom: 0.13,
    },
  },
  'night-raid': {
    wallColor: '#0c121e',
    frameColor: '#2d2422',
    lampColor: '#e2ecff',
    lampIntensity: 5.2,
    lampAngle: 0.80,
    lampPenumbra: 0.76,
    lampPos: [0, 6.75, 3.65],
    fillColor: '#4a618c',
    fillIntensity: 0.56,
    hemiSky: '#3f5278',
    hemiGround: '#1e1820',
    hemiIntensity: 0.48,
    rimColor: '#8ba8d8',
    rimIntensity: 0.62,
    wallBounceColor: '#5f7db8',
    wallBounceIntensity: 0.42,
    beamOpacity: 0.12,
    dustColor: '#dbe7ff',
    dustOpacity: 0.17,
    post: {
      exposure: 1.04,
      contrast: 1.15,
      saturation: 0.87,
      tint: '#f2f6ff',
      shadowTint: '#0c111d',
      shadowLift: 0.032,
      vignette: 0.44,
      vignetteColor: '#03050a',
      grain: 0.0072,
      grainSize: 1.5,
      ao: 0.44,
      aoTint: '#080b14',
      chroma: 0.0011,
      sharpen: 0.32,
      bloom: 0.12,
    },
  },
};

const _cA = new THREE.Color();
const _cB = new THREE.Color();

function lerpHex(aHex, bHex, k) {
  _cA.set(aHex);
  _cB.set(bHex);
  return '#' + _cA.lerp(_cB, k).getHexString();
}

function lerpNum(a, b, k) {
  return a + (b - a) * k;
}

/**
 * Creates the overhead SpotLight key(s) (2048x2048 PCSS, multi-lamp gallery track rail aware),
 * subtle room fill, hemisphere bounce, upper-side/rear metallic rim-light, and soft wall-bounce
 * wash light, plus `applyMood` and `mixMood` controllers.
 */
export function createBoardLights(scene, presetOrName = 'noir-tungsten', { presets = DEFAULT_MOOD_PRESETS, stage = null, post = null } = {}) {
  const resolve = (p) => (typeof p === 'string' ? presets[p] || presets['noir-tungsten'] : p || presets['noir-tungsten']);
  const init = resolve(presetOrName);
  const boardW = stage?.width ?? 16;
  const boardH = stage?.height ?? 10;

  const lampSpecs =
    Array.isArray(stage?.lampSpecs) && stage.lampSpecs.length > 0
      ? stage.lampSpecs
      : [
          {
            x: (stage?.lampPos || init.lampPos || [0, 6.05, 2.35])[0],
            y: (stage?.lampPos || init.lampPos || [0, 6.05, 2.35])[1],
            z: (stage?.lampPos || init.lampPos || [0, 6.05, 2.35])[2],
            hoodX: (stage?.lampPos || init.lampPos || [0, 6.05, 2.35])[0],
            hoodY: (stage?.lampPos || init.lampPos || [0, 6.05, 2.35])[1],
            hoodZ: (stage?.lampPos || init.lampPos || [0, 6.05, 2.35])[2],
            targetX: 0,
            targetY: -0.25,
            intensityScale: 1.0,
            angleScale: 1.0,
          },
        ];

  const keys = lampSpecs.map((spec, idx) => {
    const spot = new THREE.SpotLight(
      init.lampColor ?? '#ffd39b',
      (init.lampIntensity ?? 4.9) * (spec.intensityScale ?? 1.0),
      Math.max(32, Math.max(boardW, boardH) * 2.6),
      (init.lampAngle ?? 0.94) * (spec.angleScale ?? 1.0),
      init.lampPenumbra ?? 0.88,
      0.32
    );
    spot.position.set(spec.hoodX ?? spec.x, (spec.hoodY ?? spec.y) - 0.14, spec.hoodZ ?? spec.z);
    spot.target.position.set(spec.targetX ?? spec.x, spec.targetY ?? -0.25, 0);
    spot.castShadow = true;
    const mapRes = idx === 0 || lampSpecs.length <= 2 ? 2048 : 1024;
    spot.shadow.mapSize.set(mapRes, mapRes);
    spot.shadow.camera.near = 1.4;
    spot.shadow.camera.far = Math.max(28, boardH * 2.8);
    // Crisp yarn/paper contact-shadow tuning (zero shadow acne, clear floating hover shadows)
    spot.shadow.bias = -0.00018;
    spot.shadow.normalBias = 0.008;
    spot.shadow.focus = 1.0;

    if (idx === 0) {
      enableSoftShadows(spot, {
        softness: 0.22,
        maxPenumbra: 0.88,
        minPenumbra: 0.012,
        blockerSamples: 16,
        filterSamples: 24,
      });
    }
    scene.add(spot, spot.target);
    return spot;
  });

  const key = keys[0];

  const fill = new THREE.DirectionalLight(init.fillColor ?? '#5c7a8f', init.fillIntensity ?? 0.72);
  fill.position.set(3.4, 1.8, 8.8);
  fill.target.position.set(0, 0, 0);

  const hemi = new THREE.HemisphereLight(
    init.hemiSky ?? '#566e80',
    init.hemiGround ?? '#3e2919',
    init.hemiIntensity ?? 0.62
  );

  // Upper-side/rear rim-light so walnut frame bevel & matte iron side pivot brackets catch a realistic glint during 180° flips
  const rim = new THREE.DirectionalLight(init.rimColor ?? '#84a4bc', (init.rimIntensity ?? 0.55) * 1.85);
  rim.position.set(-Math.max(8.5, boardW * 0.62), Math.max(5.5, boardH * 0.58), -2.4);
  rim.target.position.set(0, 0, 0);

  // Soft wall-bounce wash light illuminating the dark teal-slate room wall & walnut frame edge shadow
  const wallBounce = new THREE.PointLight(
    init.wallBounceColor ?? '#c98b4e',
    (init.wallBounceIntensity ?? 0.52) * 2.1,
    Math.max(34, boardW * 2.5),
    0.85
  );
  wallBounce.position.set(0, boardH * 0.22, 3.6);

  scene.add(fill, fill.target, hemi, rim, rim.target, wallBounce);

  let activeMoodName = typeof presetOrName === 'string' ? presetOrName : 'noir-tungsten';

  const applyResolved = (p) => {
    const rawKey = p.lampIntensity ?? 4.9;
    const baseKeyIntensity = rawKey > 20 ? rawKey : rawKey * 2.35;
    const baseDecay = rawKey > 20 ? 2.0 : 0.16;
    const baseAngle = Math.min(1.26, (p.lampAngle ?? 0.94) * 1.18);
    const basePenumbra = Math.max(0.76, p.lampPenumbra ?? 0.88);

    keys.forEach((spot, idx) => {
      const spec = lampSpecs[idx] || lampSpecs[0];
      spot.color.set(p.lampColor ?? '#ffd39b');
      spot.intensity = baseKeyIntensity * (spec.intensityScale ?? 1.0);
      spot.decay = baseDecay;
      spot.angle = Math.min(1.28, baseAngle * (spec.angleScale ?? 1.0));
      spot.penumbra = basePenumbra;
      if (lampSpecs.length === 1 && p.lampPos) {
        const minY = stage?.height ? stage.height * 0.5 + 0.92 : p.lampPos[1];
        const maxY = stage?.height && stage.height <= 12 ? stage.height * 0.5 + 1.05 : p.lampPos[1];
        spot.position.set(
          p.lampPos[0],
          THREE.MathUtils.clamp(p.lampPos[1], minY, Math.max(minY, maxY)) - 0.14,
          Math.min(p.lampPos[2], 2.45)
        );
      }
    });

    fill.color.set(p.fillColor ?? '#5c7a8f');
    fill.intensity = (p.fillIntensity ?? 0.72) * 1.32;

    hemi.color.set(p.hemiSky ?? '#566e80');
    hemi.groundColor.set(p.hemiGround ?? '#3e2919');
    hemi.intensity = (p.hemiIntensity ?? 0.62) * 1.28;

    rim.color.set(p.rimColor ?? '#84a4bc');
    rim.intensity = (p.rimIntensity ?? 0.55) * 1.85;

    wallBounce.color.set(p.wallBounceColor ?? p.lampColor ?? '#c98b4e');
    wallBounce.intensity = (p.wallBounceIntensity ?? 0.52) * 2.1;

    if (stage?.applyPreset) stage.applyPreset(p);
    if (post && p.post) {
      Object.assign(post.o, p.post);
      post.apply();
    }
    return p;
  };

  const applyMood = (next) => {
    if (typeof next === 'string') activeMoodName = next;
    return applyResolved(resolve(next));
  };

  const mixMood = (a, b = a, k = 0) => {
    const pa = resolve(a);
    const pb = resolve(b);
    const t = THREE.MathUtils.clamp(k, 0, 1);
    if (t <= 0) return applyMood(a);
    if (t >= 1) return applyMood(b);

    const mixedPost = {};
    const postA = pa.post || {};
    const postB = pb.post || {};
    for (const keyName of Object.keys({ ...postA, ...postB })) {
      const va = postA[keyName];
      const vb = postB[keyName];
      if (typeof va === 'number' && typeof vb === 'number') {
        mixedPost[keyName] = lerpNum(va, vb, t);
      } else if (Array.isArray(va) && Array.isArray(vb)) {
        mixedPost[keyName] = va.map((x, idx) => lerpNum(x, vb[idx] ?? x, t));
      } else if (typeof va === 'string' && typeof vb === 'string' && va.startsWith('#')) {
        mixedPost[keyName] = lerpHex(va, vb, t);
      } else if (keyName === 'tint') {
        const toArr = (v) => {
          if (Array.isArray(v)) return v;
          const c = new THREE.Color(v || '#ffffff');
          return [c.r, c.g, c.b];
        };
        const aArr = toArr(va);
        const bArr = toArr(vb);
        mixedPost.tint = [lerpNum(aArr[0], bArr[0], t), lerpNum(aArr[1], bArr[1], t), lerpNum(aArr[2], bArr[2], t)];
      } else {
        mixedPost[keyName] = t < 0.5 ? va : vb;
      }
    }

    const posA = pa.lampPos || stage?.lampPos || [0, 6.75, 3.65];
    const posB = pb.lampPos || stage?.lampPos || [0, 6.75, 3.65];
    const blended = {
      wallColor: lerpHex(pa.wallColor, pb.wallColor, t),
      frameColor: lerpHex(pa.frameColor, pb.frameColor, t),
      lampColor: lerpHex(pa.lampColor, pb.lampColor, t),
      lampIntensity: lerpNum(pa.lampIntensity, pb.lampIntensity, t),
      lampAngle: lerpNum(pa.lampAngle, pb.lampAngle, t),
      lampPenumbra: lerpNum(pa.lampPenumbra, pb.lampPenumbra, t),
      lampPos: [lerpNum(posA[0], posB[0], t), lerpNum(posA[1], posB[1], t), lerpNum(posA[2], posB[2], t)],
      fillColor: lerpHex(pa.fillColor, pb.fillColor, t),
      fillIntensity: lerpNum(pa.fillIntensity, pb.fillIntensity, t),
      hemiSky: lerpHex(pa.hemiSky, pb.hemiSky, t),
      hemiGround: lerpHex(pa.hemiGround, pb.hemiGround, t),
      hemiIntensity: lerpNum(pa.hemiIntensity, pb.hemiIntensity, t),
      rimColor: lerpHex(pa.rimColor ?? '#84a4bc', pb.rimColor ?? '#84a4bc', t),
      rimIntensity: lerpNum(pa.rimIntensity ?? 0.55, pb.rimIntensity ?? 0.55, t),
      wallBounceColor: lerpHex(pa.wallBounceColor ?? '#c98b4e', pb.wallBounceColor ?? '#c98b4e', t),
      wallBounceIntensity: lerpNum(pa.wallBounceIntensity ?? 0.52, pb.wallBounceIntensity ?? 0.52, t),
      beamOpacity: lerpNum(pa.beamOpacity ?? 0.13, pb.beamOpacity ?? 0.13, t),
      dustColor: lerpHex(pa.dustColor, pb.dustColor, t),
      dustOpacity: lerpNum(pa.dustOpacity, pb.dustOpacity, t),
      post: mixedPost,
    };
    return applyResolved(blended);
  };

  applyResolved(init);

  return {
    key,
    keys,
    fill,
    hemi,
    rim,
    wallBounce,
    get mood() {
      return activeMoodName;
    },
    applyMood,
    mixMood,
  };
}

// ---------------------------------------------------------------------------
// 5. Fasteners: 9-Color Lathe Pushpin, Masking Tape, 3D Wire Paperclip, Staple
// ---------------------------------------------------------------------------

/**
 * Creates a physical pushpin with a lathe-turned glossy enamel head (`roughness: 0.22`)
 * and tapered steel needle extending into `-Z` so it casts a crisp contact shadow.
 * Supports all 9 CaseFile v2.0 `PIN_COLORS` + arbitrary hex colors + multi-slot neck extension.
 */
export function createPushpin(colorName = 'crimson', opts = {}) {
  const { scale = 1.0, needleLength = 0.14, neckExtend = 0 } = opts;
  const hex =
    PIN_COLOR_HEX[colorName] ||
    (typeof colorName === 'string' && colorName.startsWith('#') ? colorName : PIN_COLOR_HEX.crimson);
  const isBrass = colorName === 'brass';
  const ext = Math.max(0, neckExtend);

  const group = new THREE.Group();
  group.name = `pushpin-${colorName}`;

  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.044, 0.0),
    new THREE.Vector2(0.048, 0.018),
    new THREE.Vector2(0.024, 0.046),
    new THREE.Vector2(0.024, 0.074 + ext),
    new THREE.Vector2(0.056, 0.094 + ext),
    new THREE.Vector2(0.06, 0.116 + ext),
    new THREE.Vector2(0.048, 0.13 + ext),
    new THREE.Vector2(0.0, 0.134 + ext),
  ];
  const headGeo = new THREE.LatheGeometry(pts, 20);
  headGeo.rotateX(Math.PI * 0.5);

  const headMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: isBrass ? 0.28 : 0.22,
    metalness: isBrass ? 0.78 : 0.04,
    clearcoat: isBrass ? 0.24 : 0.68,
    clearcoatRoughness: 0.16,
  });

  const head = new THREE.Mesh(headGeo, headMat);
  head.castShadow = true;
  head.receiveShadow = true;
  group.add(head);

  const nLen = Math.max(0.13, needleLength);
  const needleGeo = new THREE.CylinderGeometry(0.01, 0.002, nLen, 8);
  needleGeo.rotateX(Math.PI * 0.5);
  needleGeo.translate(0, 0, -nLen * 0.46);
  const needleMat = new THREE.MeshStandardMaterial({
    color: '#c7ccd4',
    roughness: 0.24,
    metalness: 0.92,
  });
  const needle = new THREE.Mesh(needleGeo, needleMat);
  needle.castShadow = true;
  group.add(needle);

  group.scale.setScalar(scale);

  return {
    group,
    head,
    needle,
    neckLocalZ: 0.056 * scale,
    dispose() {
      headGeo.dispose();
      headMat.dispose();
      needleGeo.dispose();
      needleMat.dispose();
    },
  };
}

function createMaskingTapeFastener(w, h, seed, aniso = 4) {
  const group = new THREE.Group();
  group.name = 'fastener-masking-tape';

  const tapeCanvas =
    typeof CaseKit2D.printMaskingTape === 'function'
      ? extractCanvas(CaseKit2D.printMaskingTape({ seed, text: '' }), 'baseCanvas')
      : makeFallbackMaskingTapeCanvas(seed);
  const tapeTex = makeCanvasTexture(tapeCanvas, { srgb: true, aniso });

  const mat = new THREE.MeshStandardMaterial({
    map: tapeTex,
    transparent: true,
    opacity: 0.9,
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const stripW = Math.min(0.86, Math.max(0.52, w * 0.34));
  const stripH = 0.24;
  // Slightly arched tape strip stepping gently from cork up over paper corner
  const geo = new THREE.PlaneGeometry(stripW, stripH, 8, 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const nx = x / (stripW * 0.5);
    p.setZ(i, 0.014 * Math.cos(nx * Math.PI * 0.5));
  }
  geo.computeVertexNormals();

  const placements = [
    { x: -w * 0.42, y: h * 0.44, rot: THREE.MathUtils.degToRad(38) },
    { x: w * 0.42, y: h * 0.44, rot: THREE.MathUtils.degToRad(-35) },
  ];
  for (const pl of placements) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pl.x, pl.y, 0.012);
    mesh.rotation.z = pl.rot;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    group.add(mesh);
  }

  return {
    group,
    neckLocalZ: 0.03,
    dispose() {
      geo.dispose();
      mat.dispose();
      tapeTex.dispose();
    },
  };
}

function createPaperclipFastener(w, h) {
  const group = new THREE.Group();
  group.name = 'fastener-paperclip';

  // Authentic double-loop bent steel wire gripping top edge
  const pts = [
    new THREE.Vector3(-0.045, -0.14, 0.022),
    new THREE.Vector3(-0.045, 0.06, 0.022),
    new THREE.Vector3(-0.025, 0.12, 0.016),
    new THREE.Vector3(0.032, 0.12, 0.008),
    new THREE.Vector3(0.055, 0.06, -0.016),
    new THREE.Vector3(0.055, -0.18, -0.016),
    new THREE.Vector3(0.028, -0.22, -0.006),
    new THREE.Vector3(-0.022, -0.22, 0.016),
    new THREE.Vector3(-0.03, -0.15, 0.024),
    new THREE.Vector3(-0.03, 0.04, 0.024),
    new THREE.Vector3(0.015, 0.075, 0.024),
    new THREE.Vector3(0.036, 0.02, 0.024),
    new THREE.Vector3(0.036, -0.11, 0.024),
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.45);
  const geo = new THREE.TubeGeometry(curve, 52, 0.0105, 8, false);
  const mat = new THREE.MeshStandardMaterial({
    color: '#c9cfd8',
    roughness: 0.24,
    metalness: 0.92,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(w * 0.28, h * 0.48, 0.008);
  mesh.rotation.z = THREE.MathUtils.degToRad(-8);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  return {
    group,
    neckLocalZ: 0.035,
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

function createStapleFastener(w, h) {
  const group = new THREE.Group();
  group.name = 'fastener-staple';

  const mat = new THREE.MeshStandardMaterial({
    color: '#bfc5ce',
    roughness: 0.28,
    metalness: 0.9,
  });

  const crownGeo = new THREE.BoxGeometry(0.22, 0.022, 0.016);
  const legGeo = new THREE.BoxGeometry(0.018, 0.022, 0.05);

  const stapleHolder = new THREE.Group();
  stapleHolder.position.set(-w * 0.36, h * 0.42, 0.016);
  stapleHolder.rotation.z = THREE.MathUtils.degToRad(26);

  const crown = new THREE.Mesh(crownGeo, mat);
  crown.castShadow = true;
  stapleHolder.add(crown);

  for (const sx of [-0.1, 0.1]) {
    const leg = new THREE.Mesh(legGeo, mat);
    leg.position.set(sx, 0, -0.026);
    stapleHolder.add(leg);
  }
  group.add(stapleHolder);

  return {
    group,
    neckLocalZ: 0.032,
    dispose() {
      crownGeo.dispose();
      legGeo.dispose();
      mat.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// 6. True Curved 3D Sheet Geometry (Zero Flat Backing Poking Through Corners!)
// ---------------------------------------------------------------------------

function makePaperDeformFn(w, h, pinLocalX, pinLocalY, seed, { curlStrength = 1.0, flatTop = false, wear = null, creaseRelief = 0 } = {}) {
  const rnd = mulberry32(hashInt(seed, 313));
  const cornerCurlA = (0.022 + rnd() * 0.034) * curlStrength;
  const cornerCurlB = (0.02 + rnd() * 0.032) * curlStrength;
  const bow = (0.008 + rnd() * 0.012) * curlStrength;
  const dogEar = wear?.dogEar ?? 0;
  const crinkle = wear?.crinkle ?? 0;
  const creaseCount = wear?.creaseCount ?? 0;
  const crinklePhaseA = rnd() * Math.PI * 2;
  const crinklePhaseB = rnd() * Math.PI * 2;
  const dogCornerSign = rnd() > 0.5 ? 1 : -1;

  return (x, y) => {
    const dx = (x - pinLocalX) / Math.max(0.25, w * 0.5);
    const dy = (y - pinLocalY) / Math.max(0.25, h * 0.5);
    const dist2 = dx * dx * 0.55 + dy * dy * 0.45;
    const pinned = 1.0 - Math.exp(-dist2 * 2.8);

    const nx = x / Math.max(1e-4, w * 0.5);
    const ny = (h * 0.5 - y) / Math.max(1e-4, h); // 0 at top edge, 1 at bottom edge
    const bottomWeight = Math.pow(Math.max(0, ny), 1.6);
    const leftCurl = Math.pow(Math.max(0, -nx), 1.5) * cornerCurlA;
    const rightCurl = Math.pow(Math.max(0, nx), 1.5) * cornerCurlB;
    const centerBelly = Math.sin(Math.PI * ny) * (1.0 - nx * nx * 0.42) * bow;
    const topGuard = flatTop ? Math.min(1, ny * 3.0) : 1.0;

    let dz = pinned * topGuard * (bottomWeight * (leftCurl + rightCurl + 0.012) + centerBelly);

    // Physical dog-ear corner lift
    if (dogEar > 0.02) {
      const cX = dogCornerSign > 0 ? Math.max(0, nx - 0.55) / 0.45 : Math.max(0, -nx - 0.55) / 0.45;
      const cY = Math.max(0, ny - 0.72) / 0.28;
      dz += cX * cY * cX * cY * dogEar * 0.055;
    }

    // Subtle physical crinkle undulation
    if (crinkle > 0.02) {
      const wave =
        Math.sin(nx * 5.2 + ny * 3.7 + crinklePhaseA) * 0.5 +
        Math.cos(nx * 7.8 - ny * 6.1 + crinklePhaseB) * 0.5;
      dz += pinned * wave * crinkle * 0.014;
    }

    // Sharp fold crease ridge relief (newspaper clippings, folded letters, maps)
    const effectiveCreases = Math.max(creaseCount, creaseRelief > 0 ? 1 : 0);
    if (effectiveCreases > 0) {
      const ridgeH = Math.max(0, 1 - Math.abs(ny - 0.5) * 9.0) * (0.012 + creaseRelief * 0.012);
      dz += pinned * ridgeH;
      if (effectiveCreases >= 2) {
        const ridgeV = Math.max(0, 1 - Math.abs(nx) * 8.0) * 0.01;
        dz += pinned * ridgeV;
      }
    }

    return dz;
  };
}

/**
 * Builds a unified true 3D curved sheet BufferGeometry with front face (group 0),
 * back face (group 1), and perimeter thickness wall (group 2) all deformed together
 * by `deformFn(x, y)` so corners never separate or poke through a flat backing!
 */
export function createCurvedSheetGeometry(w, h, thickness = 0.014, deformFn = null, segX = 12, segY = 12) {
  const cols = segX + 1;
  const rows = segY + 1;
  const gridN = cols * rows;
  const t = Math.max(0.002, thickness);

  const positions = [];
  const uvs = [];
  const indices = [];

  const sampleZ = (x, y) => {
    const z = typeof deformFn === 'function' ? deformFn(x, y) : 0;
    return Number.isFinite(z) ? z : 0;
  };
  const gridZ = new Float32Array(gridN);
  const gridX = new Float32Array(gridN);
  const gridY = new Float32Array(gridN);

  for (let iy = 0; iy < rows; iy++) {
    const v = iy / segY;
    const y = (v - 0.5) * h;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / segX;
      const x = (u - 0.5) * w;
      const idx = iy * cols + ix;
      gridX[idx] = x;
      gridY[idx] = y;
      gridZ[idx] = sampleZ(x, y);
    }
  }

  // Group 0: Front face (+Z)
  for (let iy = 0; iy < rows; iy++) {
    const v = iy / segY;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / segX;
      const idx = iy * cols + ix;
      positions.push(gridX[idx], gridY[idx], gridZ[idx]);
      uvs.push(u, v);
    }
  }
  const frontStart = 0;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  const frontCount = indices.length - frontStart;

  // Group 1: Back face (-Z)
  const backVertOffset = positions.length / 3;
  for (let iy = 0; iy < rows; iy++) {
    const v = iy / segY;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / segX;
      const idx = iy * cols + ix;
      positions.push(gridX[idx], gridY[idx], gridZ[idx] - t);
      uvs.push(1 - u, v);
    }
  }
  const backStart = indices.length;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = backVertOffset + iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, d, b, a, c, d);
    }
  }
  const backCount = indices.length - backStart;

  // Group 2: Perimeter thickness wall (4 separate strips for crisp outward edge normals)
  const sideStart = indices.length;
  const addEdgeStrip = (gridIndices, reverseWinding) => {
    const stripVertStart = positions.length / 3;
    const len = gridIndices.length;
    for (let i = 0; i < len; i++) {
      const gi = gridIndices[i];
      const uEdge = i / Math.max(1, len - 1);
      // Front edge vertex
      positions.push(gridX[gi], gridY[gi], gridZ[gi]);
      uvs.push(uEdge, 1);
      // Back edge vertex
      positions.push(gridX[gi], gridY[gi], gridZ[gi] - t);
      uvs.push(uEdge, 0);
    }
    for (let i = 0; i < len - 1; i++) {
      const f0 = stripVertStart + i * 2;
      const b0 = f0 + 1;
      const f1 = f0 + 2;
      const b1 = f0 + 3;
      if (reverseWinding) {
        indices.push(f0, b0, b1, f0, b1, f1);
      } else {
        indices.push(f0, f1, b1, f0, b1, b0);
      }
    }
  };

  // Bottom edge (iy = 0, normal -Y) -> reverseWinding = true
  const bottomEdge = [];
  for (let ix = 0; ix < cols; ix++) bottomEdge.push(ix);
  addEdgeStrip(bottomEdge, true);

  // Top edge (iy = segY, normal +Y) -> reverseWinding = false
  const topEdge = [];
  for (let ix = 0; ix < cols; ix++) topEdge.push(segY * cols + ix);
  addEdgeStrip(topEdge, false);

  // Left edge (ix = 0, normal -X) -> reverseWinding = false
  const leftEdge = [];
  for (let iy = 0; iy < rows; iy++) leftEdge.push(iy * cols);
  addEdgeStrip(leftEdge, false);

  // Right edge (ix = segX, normal +X) -> reverseWinding = true
  const rightEdge = [];
  for (let iy = 0; iy < rows; iy++) rightEdge.push(iy * cols + segX);
  addEdgeStrip(rightEdge, true);

  const sideCount = indices.length - sideStart;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.addGroup(frontStart, frontCount, 0);
  geo.addGroup(backStart, backCount, 1);
  geo.addGroup(sideStart, sideCount, 2);
  geo.computeVertexNormals();
  return geo;
}

function createCurvedSurfaceGeometry(w, h, deformFn, zOffset = 0, segX = 12, segY = 12) {
  const geo = new THREE.PlaneGeometry(w, h, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const rawZ = typeof deformFn === 'function' ? deformFn(x, y) : 0;
    pos.setZ(i, (Number.isFinite(rawZ) ? rawZ : 0) + zOffset);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// 7. 3D Bulging Evidence Bag & 6 Physical Forensic Props
// ---------------------------------------------------------------------------

function createBagPropMesh(propType = 'brass_key', bagW = 2.0, bagH = 2.4) {
  const group = new THREE.Group();
  group.name = `bag-prop-${propType}`;
  const geos = [];
  const mats = [];
  const scale = Math.min(bagW, bagH) * 0.44;

  const track = (geo, mat) => {
    geos.push(geo);
    mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  if (propType === 'shell_casing') {
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d4a644', roughness: 0.24, metalness: 0.9 });
    const copperMat = new THREE.MeshStandardMaterial({ color: '#b56e43', roughness: 0.32, metalness: 0.85 });
    mats.push(brassMat, copperMat);

    const bodyGeo = new THREE.CylinderGeometry(0.11, 0.118, 0.62, 18);
    const rimGeo = new THREE.CylinderGeometry(0.132, 0.132, 0.048, 18);
    const primerGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.02, 14);
    geos.push(bodyGeo, rimGeo, primerGeo);

    const body = new THREE.Mesh(bodyGeo, brassMat);
    body.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, brassMat);
    rim.position.y = -0.29;
    const primer = new THREE.Mesh(primerGeo, copperMat);
    primer.position.y = -0.31;
    group.add(body, rim, primer);
    group.rotation.set(0.22, 0.3, -0.52);
  } else if (propType === 'microfilm') {
    const filmMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.2, metalness: 0.28 });
    const spoolMat = new THREE.MeshStandardMaterial({ color: '#393e46', roughness: 0.42, metalness: 0.6 });
    mats.push(filmMat, spoolMat);

    const rollGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.36, 22);
    rollGeo.rotateZ(Math.PI * 0.5);
    const flangeGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.025, 22);
    flangeGeo.rotateZ(Math.PI * 0.5);
    const tailGeo = new THREE.PlaneGeometry(0.68, 0.28, 8, 2);
    const tp = tailGeo.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const tx = tp.getX(i);
      tp.setZ(i, Math.sin((tx + 0.34) * 3.8) * 0.06);
    }
    tailGeo.computeVertexNormals();
    geos.push(rollGeo, flangeGeo, tailGeo);

    const roll = new THREE.Mesh(rollGeo, filmMat);
    roll.position.set(-0.18, 0.04, 0);
    const fL = new THREE.Mesh(flangeGeo, spoolMat);
    fL.position.set(-0.36, 0.04, 0);
    const fR = new THREE.Mesh(flangeGeo, spoolMat);
    fR.position.set(0.0, 0.04, 0);
    const tail = new THREE.Mesh(tailGeo, filmMat);
    tail.position.set(0.24, -0.1, 0.03);
    tail.rotation.z = -0.22;
    group.add(roll, fL, fR, tail);
  } else if (propType === 'watch') {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#bfc5cd', roughness: 0.22, metalness: 0.9 });
    const dialMat = new THREE.MeshStandardMaterial({ color: '#e9e1cf', roughness: 0.45, metalness: 0.05 });
    const handMat = new THREE.MeshStandardMaterial({ color: '#1a1c20', roughness: 0.4, metalness: 0.4 });
    const strapMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.82, metalness: 0.04 });
    mats.push(steelMat, dialMat, handMat, strapMat);

    const caseGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.09, 24);
    caseGeo.rotateX(Math.PI * 0.5);
    const dialGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.02, 24);
    dialGeo.rotateX(Math.PI * 0.5);
    const crownGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.07, 12);
    crownGeo.rotateZ(Math.PI * 0.5);
    const strapGeo = new THREE.BoxGeometry(0.22, 0.38, 0.035);
    const handAGeo = new THREE.BoxGeometry(0.022, 0.14, 0.01);
    const handBGeo = new THREE.BoxGeometry(0.11, 0.018, 0.01);
    geos.push(caseGeo, dialGeo, crownGeo, strapGeo, handAGeo, handBGeo);

    const wCase = new THREE.Mesh(caseGeo, steelMat);
    const dial = new THREE.Mesh(dialGeo, dialMat);
    dial.position.z = 0.045;
    const crown = new THREE.Mesh(crownGeo, steelMat);
    crown.position.x = 0.29;
    const strapTop = new THREE.Mesh(strapGeo, strapMat);
    strapTop.position.set(0, 0.39, -0.01);
    const strapBot = new THREE.Mesh(strapGeo, strapMat);
    strapBot.position.set(0, -0.39, -0.01);
    const handA = new THREE.Mesh(handAGeo, handMat);
    handA.position.set(-0.02, 0.05, 0.06);
    handA.rotation.z = 0.35;
    const handB = new THREE.Mesh(handBGeo, handMat);
    handB.position.set(0.05, 0.0, 0.062);
    handB.rotation.z = -0.25;
    group.add(wCase, dial, crown, strapTop, strapBot, handA, handB);
    group.rotation.z = 0.28;
  } else if (propType === 'receipt') {
    const paperMat = new THREE.MeshStandardMaterial({ color: '#ece5d6', roughness: 0.9, metalness: 0.0, side: THREE.DoubleSide });
    mats.push(paperMat);
    const slipGeo = new THREE.PlaneGeometry(0.56, 0.84, 6, 8);
    const sp = slipGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const sx = sp.getX(i);
      const sy = sp.getY(i);
      sp.setZ(i, Math.sin(sy * 5.2 + sx * 3.1) * 0.045);
    }
    slipGeo.computeVertexNormals();
    geos.push(slipGeo);
    const slip = new THREE.Mesh(slipGeo, paperMat);
    slip.castShadow = true;
    slip.rotation.z = -0.16;
    group.add(slip);
  } else if (propType === 'usb_drive') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#21262d', roughness: 0.4, metalness: 0.52 });
    const plugMat = new THREE.MeshStandardMaterial({ color: '#cfd5dd', roughness: 0.22, metalness: 0.92 });
    const ledMat = new THREE.MeshStandardMaterial({ color: '#9e2626', roughness: 0.3, metalness: 0.2 });
    mats.push(bodyMat, plugMat, ledMat);

    const bodyGeo = new THREE.BoxGeometry(0.28, 0.62, 0.11);
    const plugGeo = new THREE.BoxGeometry(0.2, 0.22, 0.065);
    const ledGeo = new THREE.BoxGeometry(0.12, 0.025, 0.015);
    geos.push(bodyGeo, plugGeo, ledGeo);

    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    const plug = new THREE.Mesh(plugGeo, plugMat);
    plug.position.y = 0.41;
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(0, -0.18, 0.058);
    group.add(body, plug, led);
    group.rotation.z = -0.34;
  } else {
    // Default: antique brass key ('brass_key') — toned down metallic glare (no laser bloom streak!)
    const brassMat = new THREE.MeshStandardMaterial({ color: '#c4963c', roughness: 0.36, metalness: 0.72 });
    mats.push(brassMat);

    const bowGeo = new THREE.TorusGeometry(0.19, 0.042, 12, 24);
    const shaftGeo = new THREE.CylinderGeometry(0.036, 0.034, 0.72, 12);
    const collarGeo = new THREE.CylinderGeometry(0.064, 0.064, 0.055, 14);
    const bitGeo = new THREE.BoxGeometry(0.18, 0.16, 0.042);
    const notchGeo = new THREE.BoxGeometry(0.09, 0.05, 0.045);
    geos.push(bowGeo, shaftGeo, collarGeo, bitGeo, notchGeo);

    const bow = new THREE.Mesh(bowGeo, brassMat);
    bow.position.y = 0.38;
    const shaft = new THREE.Mesh(shaftGeo, brassMat);
    shaft.position.y = -0.06;
    const collar = new THREE.Mesh(collarGeo, brassMat);
    collar.position.y = 0.16;
    const bit = new THREE.Mesh(bitGeo, brassMat);
    bit.position.set(0.09, -0.32, 0);
    const notch = new THREE.Mesh(notchGeo, brassMat);
    notch.position.set(0.12, -0.22, 0);
    group.add(bow, shaft, collar, bit, notch);
    group.rotation.set(0.1, 0.15, -0.38);
  }

  group.scale.setScalar(scale);
  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return {
    group,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

function createEvidenceBagGroup(ev, baseTex, w, h, seed, aniso = 4) {
  const bagGroup = new THREE.Group();
  bagGroup.name = `evidence-bag-${ev.id}`;
  const rnd = mulberry32(hashInt(seed, 521));
  const crinklePhA = rnd() * Math.PI * 2;
  const crinklePhB = rnd() * Math.PI * 2;

  const geos = [];
  const mats = [];
  const texs = [];

  // Crinkled polyethylene normal/bump + roughness maps (via v3 makePlasticCrinkleTexture with fallback)
  const crinkleData =
    typeof CaseKit2D.makePlasticCrinkleTexture === 'function'
      ? CaseKit2D.makePlasticCrinkleTexture(seed + 521)
      : makeFallbackPlasticCrinkleTexture(seed + 521);
  const crinkleNormal = crinkleData?.normalCanvas
    ? makeCanvasTexture(crinkleData.normalCanvas, { srgb: false, aniso })
    : null;
  const crinkleBump =
    !crinkleNormal && (crinkleData?.bumpCanvas || crinkleData?.mapCanvas)
      ? makeCanvasTexture(crinkleData.bumpCanvas || crinkleData.mapCanvas, { srgb: false, aniso })
      : null;
  const crinkleRough = crinkleData?.roughnessCanvas
    ? makeCanvasTexture(crinkleData.roughnessCanvas, { srgb: false, aniso })
    : null;
  if (crinkleNormal) texs.push(crinkleNormal);
  if (crinkleBump) texs.push(crinkleBump);
  if (crinkleRough) texs.push(crinkleRough);

  // Bulging 3D polyethylene pillow deformation + subtle diagonal tension highlight ridges
  const frontDeform = (x, y) => {
    const u = THREE.MathUtils.clamp((x + w * 0.5) / Math.max(1e-4, w), 0, 1);
    const v = THREE.MathUtils.clamp((y + h * 0.5) / Math.max(1e-4, h), 0, 1);
    const edgeX = Math.max(0, Math.sin(u * Math.PI));
    const zipClamp = smoothClamp(0.88 - v, 0.0, 0.22);
    const bottomClamp = smoothClamp(v, 0.0, 0.14);
    const gravityBelly = Math.pow(Math.max(0, 1 - v), 0.72);
    const bulge = Math.pow(edgeX, 1.15) * zipClamp * bottomClamp * (0.085 + 0.085 * gravityBelly);
    const diagRidge = Math.sin((u * 1.15 - v * 0.85) * 16.0 + crinklePhA) * 0.008;
    const crinkle =
      edgeX * zipClamp * 0.011 *
      (Math.sin(u * 14 + v * 9 + crinklePhA) * 0.55 + Math.cos(u * 21 - v * 13 + crinklePhB) * 0.45) +
      edgeX * zipClamp * diagRidge;
    return 0.032 + bulge + crinkle;
  };

  const backDeform = (x, y) => {
    const u = THREE.MathUtils.clamp((x + w * 0.5) / Math.max(1e-4, w), 0, 1);
    const v = THREE.MathUtils.clamp((y + h * 0.5) / Math.max(1e-4, h), 0, 1);
    const edgeX = Math.max(0, Math.sin(u * Math.PI));
    const zipClamp = smoothClamp(0.88 - v, 0.0, 0.22);
    const bottomClamp = smoothClamp(v, 0.0, 0.14);
    return 0.012 - Math.pow(edgeX, 1.2) * zipClamp * bottomClamp * 0.016;
  };

  // Back translucent frosted film
  const backGeo = createCurvedSurfaceGeometry(w, h, backDeform, 0, 14, 16);
  const backMat = new THREE.MeshPhysicalMaterial({
    color: '#dce4ea',
    transparent: true,
    opacity: 0.30,
    roughness: 0.28,
    roughnessMap: crinkleRough,
    metalness: 0.02,
    clearcoat: 0.62,
    clearcoatRoughness: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  geos.push(backGeo);
  mats.push(backMat);
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.receiveShadow = true;
  bagGroup.add(backMesh);

  // Real 3D physical forensic prop nestled in the clear center window above the lower-third custody label
  const prop = createBagPropMesh(ev.bagProp || 'brass_key', w, h);
  prop.group.position.set(0, h * 0.04, 0.068);
  bagGroup.add(prop.group);

  // Front crinkled translucent polyethylene surface with diagonal normal/roughness variation
  const frontGeo = createCurvedSurfaceGeometry(w, h, frontDeform, 0, 16, 18);
  const frontMat = new THREE.MeshPhysicalMaterial({
    color: '#eaf3fa',
    transparent: true,
    opacity: 0.25,
    roughness: 0.22,
    roughnessMap: crinkleRough,
    ...(crinkleNormal
      ? { normalMap: crinkleNormal, normalScale: new THREE.Vector2(0.32, 0.32) }
      : crinkleBump
      ? { bumpMap: crinkleBump, bumpScale: 0.022 }
      : {}),
    metalness: 0.02,
    clearcoat: 0.78,
    clearcoatRoughness: 0.24,
    reflectivity: 0.76,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  geos.push(frontGeo);
  mats.push(frontMat);
  const frontMesh = new THREE.Mesh(frontGeo, frontMat);
  frontMesh.renderOrder = 2;
  frontMesh.castShadow = true;
  bagGroup.add(frontMesh);

  // Chain-of-custody label & printed bag graphics from printEvidenceBagLabel()
  let labelMesh = null;
  if (baseTex) {
    const labelGeo = createCurvedSurfaceGeometry(w * 0.96, h * 0.96, frontDeform, 0.004, 16, 18);
    const labelMat = new THREE.MeshStandardMaterial({
      map: baseTex,
      transparent: true,
      opacity: 0.96,
      roughness: 0.44,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    geos.push(labelGeo);
    mats.push(labelMat);
    labelMesh = new THREE.Mesh(labelGeo, labelMat);
    labelMesh.renderOrder = 3;
    bagGroup.add(labelMesh);
  }

  // Red & blue interlocking ziplock seal track bars near top of bag
  const zipW = w * 0.96;
  const redBarGeo = new THREE.BoxGeometry(zipW, 0.026, 0.024);
  const blueBarGeo = new THREE.BoxGeometry(zipW, 0.022, 0.024);
  const redBarMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.34, metalness: 0.05 });
  const blueBarMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.34, metalness: 0.05 });
  geos.push(redBarGeo, blueBarGeo);
  mats.push(redBarMat, blueBarMat);

  const redBar = new THREE.Mesh(redBarGeo, redBarMat);
  redBar.position.set(0, h * 0.365, 0.032);
  redBar.castShadow = true;
  const blueBar = new THREE.Mesh(blueBarGeo, blueBarMat);
  blueBar.position.set(0, h * 0.336, 0.032);
  blueBar.castShadow = true;
  bagGroup.add(redBar, blueBar);

  // Heat-sealed side seams (left/right/bottom translucent plastic ribs)
  const seamMat = new THREE.MeshStandardMaterial({
    color: '#d8e3ec',
    transparent: true,
    opacity: 0.42,
    roughness: 0.3,
    depthWrite: false,
  });
  mats.push(seamMat);
  const sideSeamGeo = new THREE.BoxGeometry(0.035, h * 0.96, 0.016);
  const botSeamGeo = new THREE.BoxGeometry(w * 0.98, 0.035, 0.016);
  geos.push(sideSeamGeo, botSeamGeo);

  const seamL = new THREE.Mesh(sideSeamGeo, seamMat);
  seamL.position.set(-w * 0.485, 0, 0.022);
  const seamR = new THREE.Mesh(sideSeamGeo, seamMat);
  seamR.position.set(w * 0.485, 0, 0.022);
  const seamB = new THREE.Mesh(botSeamGeo, seamMat);
  seamB.position.set(0, -h * 0.485, 0.022);
  bagGroup.add(seamL, seamR, seamB);

  return {
    bagGroup,
    frontMesh,
    frontDeform,
    prop,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
      prop.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// 8. Physically Differentiated Evidence Mesh Builder (All 10 Types + Fasteners)
// ---------------------------------------------------------------------------

const TYPE_SPECS = Object.freeze({
  manila_folder: { thickness: 0.036, curl: 0.45, roughness: 0.86, clearcoat: 0.0, backingColor: '#a68247', alphaTest: 0, draftAmp: 0 },
  evidence_bag: { thickness: 0.095, curl: 0.0, roughness: 0.22, clearcoat: 0.78, backingColor: '#d0dce4', alphaTest: 0, draftAmp: 0 },
  polaroid: { thickness: 0.024, curl: 0.65, roughness: 0.30, clearcoat: 0.38, backingColor: '#ded8cb', alphaTest: 0, draftAmp: 0 },
  newspaper_clipping: { thickness: 0.011, curl: 1.15, roughness: 0.94, clearcoat: 0.0, backingColor: '#bfb59e', alphaTest: 0.52, draftAmp: 0.0025 },
  typed_document: { thickness: 0.012, curl: 1.0, roughness: 0.88, clearcoat: 0.0, backingColor: '#c9bc9f', alphaTest: 0, draftAmp: 0.0015 },
  map_schematic: { thickness: 0.016, curl: 0.88, roughness: 0.86, clearcoat: 0.0, backingColor: '#b7a98a', alphaTest: 0, draftAmp: 0.001 },
  mystery_card: { thickness: 0.022, curl: 0.55, roughness: 0.78, clearcoat: 0.06, backingColor: '#252320', alphaTest: 0, draftAmp: 0 },
  sticky_note: { thickness: 0.008, curl: 1.75, roughness: 0.88, clearcoat: 0.0, backingColor: '#d4bf63', alphaTest: 0, draftAmp: 0.0085 },
  receipt: { thickness: 0.008, curl: 1.55, roughness: 0.74, clearcoat: 0.05, backingColor: '#ded7c8', alphaTest: 0.48, draftAmp: 0.0075 },
  tape_strip: { thickness: 0.006, curl: 0.25, roughness: 0.78, clearcoat: 0.0, backingColor: '#d2be96', alphaTest: 0.1, draftAmp: 0 },
  call_log: { thickness: 0.011, curl: 1.05, roughness: 0.88, clearcoat: 0.0, backingColor: '#cfc5af', alphaTest: 0, draftAmp: 0.0018 },
  chat_printout: { thickness: 0.010, curl: 1.12, roughness: 0.86, clearcoat: 0.0, backingColor: '#d8d4ca', alphaTest: 0, draftAmp: 0.002 },
  bank_statement: { thickness: 0.012, curl: 0.95, roughness: 0.85, clearcoat: 0.0, backingColor: '#d0cbb8', alphaTest: 0, draftAmp: 0.0015 },
  id_card: { thickness: 0.022, curl: 0.32, roughness: 0.40, clearcoat: 0.30, backingColor: '#cfd2d6', alphaTest: 0, draftAmp: 0 },
  audio_cassette: { thickness: 0.058, curl: 0.06, roughness: 0.38, clearcoat: 0.24, backingColor: '#1f2227', alphaTest: 0, draftAmp: 0 },
  contradiction_card: { thickness: 0.020, curl: 0.45, roughness: 0.80, clearcoat: 0.05, backingColor: '#2a2220', alphaTest: 0, draftAmp: 0 },
  folded_route_map: { thickness: 0.015, curl: 0.85, roughness: 0.86, clearcoat: 0.0, backingColor: '#bfb294', alphaTest: 0, draftAmp: 0.001 },
  multi_page_dossier: { thickness: 0.034, curl: 0.36, roughness: 0.88, clearcoat: 0.0, backingColor: '#d5cbb6', alphaTest: 0, draftAmp: 0.0008 },
});

const _spotSlate = new THREE.Color('#2d333b');
function applySpotlightTintToGroup(rootObj, factor) {
  const f = THREE.MathUtils.clamp(factor, 0.2, 1.0);
  const desat = (1 - f) * 0.28;
  rootObj.traverse((obj) => {
    if (!obj.isMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m || !m.color || m.userData?.ignoreSpotlight) continue;
      if (!m.userData.baseColor) {
        m.userData.baseColor = m.color.clone();
      }
      m.color.copy(m.userData.baseColor).lerp(_spotSlate, desat).multiplyScalar(f);
    }
  });
}

/**
 * Builds a physical 3D evidence item on the board:
 * - True curved 3D thickness geometry (`createCurvedSheetGeometry`) across all 18 `EVIDENCE_TYPES`
 * - Crinkled bulging 3D ziplock evidence bag with 6 physical props
 * - Hinged 3D curling page-flip for `multi_page_dossier` (`pages[]` + `pageFlipAt[]`)
 * - Fastener support (`pushpin` in all 9 colors, `masking_tape`, `paperclip`, `staple`)
 * - Dynamic lifecycle (`unpinAt` / `exitAt`) and Entity Spotlight isolation (`setSpotlight`)
 * - Accurate `topZ` reporting for zero-clipping connection Z-clearance
 */
export function createEvidenceMesh(ev, printed, opts = {}) {
  const { renderer = null, seed = 407, zOffset = null, pinSlotCount = 1, photo = null } = opts;
  const aniso = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;

  const w = ev.size?.[0] ?? 2.2;
  const h = ev.size?.[1] ?? 2.8;
  const layer = ev.layer ?? 0;
  const baseZ = Number.isFinite(zOffset) ? zOffset : 0.02 + layer * 0.048;
  const spec = TYPE_SPECS[ev.type] || TYPE_SPECS.typed_document;
  const mass = ev.mass ?? 0.5;
  const fastenerType = ev.type === 'tape_strip' ? (ev.fastener && ev.fastener !== 'pushpin' ? ev.fastener : 'none') : (ev.fastener || 'pushpin');

  const root = new THREE.Group();
  root.name = `evidence-${ev.id}`;
  root.position.set(ev.pos[0], ev.pos[1], baseZ);
  root.rotation.z = THREE.MathUtils.degToRad(ev.rotDeg ?? 0);

  // Hanging pivot at the top pin anchor so evidence_bag pendulum sway & subtle draft flutter rotate naturally!
  const pinLocalX = 0;
  const pinLocalY = ev.type === 'evidence_bag' ? h * 0.445 : h * 0.465;

  const hangPivot = new THREE.Group();
  hangPivot.position.set(pinLocalX, pinLocalY, 0);
  root.add(hangPivot);

  const contentGroup = new THREE.Group();
  contentGroup.position.set(-pinLocalX, -pinLocalY, 0);
  hangPivot.add(contentGroup);

  // Fastener mounted at top anchor
  let pin = null;
  let fastener = null;
  const extraNeck = Math.max(0, (pinSlotCount - 2) * 0.015);

  if (fastenerType === 'pushpin') {
    pin = createPushpin(ev.pinColor ?? 'crimson', {
      scale: 1.05,
      needleLength: Math.max(0.14, Math.min(0.46, baseZ + 0.06)),
      neckExtend: extraNeck,
    });
    pin.group.position.set(pinLocalX, pinLocalY, ev.type === 'evidence_bag' ? 0.046 : 0.014);
    root.add(pin.group);
    fastener = pin;
  } else if (fastenerType === 'masking_tape') {
    fastener = createMaskingTapeFastener(w, h, seed + 41, aniso);
    contentGroup.add(fastener.group);
  } else if (fastenerType === 'paperclip') {
    fastener = createPaperclipFastener(w, h);
    contentGroup.add(fastener.group);
  } else if (fastenerType === 'staple') {
    fastener = createStapleFastener(w, h);
    contentGroup.add(fastener.group);
  }

  let cardMesh = null;
  let overlayMesh = null;
  let overlayTex = null;
  let folderFrontPivot = null;
  let bagBuild = null;
  let dossierFlip = null;
  let lastOverlayKey = '';
  const disposableGeos = [];
  const disposableMats = [];
  const disposableTexs = [];

  const baseCanvas = extractCanvas(printed, 'baseCanvas');
  const baseTex = baseCanvas ? makeCanvasTexture(baseCanvas, { srgb: true, aniso }) : null;

  const isPolaroid = ev.type === 'polaroid';
  const isIdCard = ev.type === 'id_card';
  const isCassette = ev.type === 'audio_cassette';
  const isManila = ev.type === 'manila_folder';
  const isBag = ev.type === 'evidence_bag';
  const isClipping = ev.type === 'newspaper_clipping';
  const isReceipt = ev.type === 'receipt';
  const isTapeStrip = ev.type === 'tape_strip';
  const isDossier = ev.type === 'multi_page_dossier';
  const isFoldedMap = ev.type === 'folded_route_map';

  if (isManila) {
    // Thick double-cardboard manila folder (0.036 back leaf + inner insert + hinged 0.022 front cover)
    const backDeform = makePaperDeformFn(w, h, pinLocalX, pinLocalY, seed + 11, {
      curlStrength: 0.35,
      wear: ev.wear,
    });
    const backGeo = createCurvedSheetGeometry(w, h, 0.036, backDeform, 10, 10);
    const backMatFront = new THREE.MeshStandardMaterial({ color: '#caa66b', roughness: 0.88, metalness: 0.0 });
    const backMatEdge = new THREE.MeshStandardMaterial({ color: '#9e7a42', roughness: 0.92, metalness: 0.0 });
    disposableGeos.push(backGeo);
    disposableMats.push(backMatFront, backMatEdge);

    const backMesh = new THREE.Mesh(backGeo, [backMatFront, backMatEdge, backMatEdge]);
    backMesh.castShadow = true;
    backMesh.receiveShadow = true;
    contentGroup.add(backMesh);

    // Inner typed dossier sheet peeking inside folder with curved thickness
    const innerDeform = makePaperDeformFn(w * 0.88, h * 0.88, 0, h * 0.4, seed + 19, { curlStrength: 0.4 });
    const innerGeo = createCurvedSheetGeometry(w * 0.88, h * 0.88, 0.012, innerDeform, 8, 8);
    const innerCanvas = printed?.pocketCanvas || printed?.innerCanvas || baseCanvas;
    const innerTex = innerCanvas && innerCanvas !== baseCanvas ? makeCanvasTexture(innerCanvas, { srgb: true, aniso }) : baseTex;
    if (innerTex && innerTex !== baseTex) disposableTexs.push(innerTex);
    const innerMat = new THREE.MeshStandardMaterial({
      color: '#f2ead9',
      map: innerTex,
      roughness: 0.9,
      metalness: 0.0,
    });
    const innerEdgeMat = new THREE.MeshStandardMaterial({ color: '#d5cab2', roughness: 0.92, metalness: 0.0 });
    disposableGeos.push(innerGeo);
    disposableMats.push(innerMat, innerEdgeMat);

    const innerMesh = new THREE.Mesh(innerGeo, [innerMat, innerEdgeMat, innerEdgeMat]);
    innerMesh.position.set(0.02, -0.02, 0.022);
    innerMesh.castShadow = true;
    innerMesh.receiveShadow = true;
    contentGroup.add(innerMesh);

    // Hinged front cover pivoted along left spine (-w/2) with true 3D curved thickness
    folderFrontPivot = new THREE.Group();
    folderFrontPivot.position.set(-w * 0.5, 0, 0.036);
    contentGroup.add(folderFrontPivot);

    const frontDeform = makePaperDeformFn(w, h, -w * 0.45, 0, seed + 29, {
      curlStrength: 0.5,
      wear: ev.wear,
    });
    const frontGeo = createCurvedSheetGeometry(w, h, 0.022, frontDeform, 10, 10);
    frontGeo.translate(w * 0.5, 0, 0);
    const frontMat = new THREE.MeshStandardMaterial({
      map: baseTex,
      color: baseTex ? '#ffffff' : '#d5b378',
      roughness: 0.86,
      metalness: 0.0,
    });
    const insideFlapMat = new THREE.MeshStandardMaterial({
      color: '#d4b680',
      roughness: 0.9,
      metalness: 0.0,
    });
    const flapEdgeMat = new THREE.MeshStandardMaterial({
      color: '#a38047',
      roughness: 0.92,
      metalness: 0.0,
    });
    disposableGeos.push(frontGeo);
    disposableMats.push(frontMat, insideFlapMat, flapEdgeMat);

    cardMesh = new THREE.Mesh(frontGeo, [frontMat, insideFlapMat, flapEdgeMat]);
    cardMesh.castShadow = true;
    cardMesh.receiveShadow = true;
    folderFrontPivot.add(cardMesh);

    // Overlay annotations on folder front cover
    if (printed?.overlayCanvas) {
      overlayTex = makeCanvasTexture(printed.overlayCanvas, { srgb: true, aniso });
      const ovGeo = createCurvedSurfaceGeometry(w, h, frontDeform, 0.004, 10, 10);
      ovGeo.translate(w * 0.5, 0, 0);
      const ovMat = new THREE.MeshBasicMaterial({
        map: overlayTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      disposableGeos.push(ovGeo);
      disposableMats.push(ovMat);
      overlayMesh = new THREE.Mesh(ovGeo, ovMat);
      overlayMesh.renderOrder = 1;
      folderFrontPivot.add(overlayMesh);
    }
  } else if (isBag) {
    // 3D bulging crinkled translucent ziplock plastic bag + physical 3D prop mesh inside
    bagBuild = createEvidenceBagGroup(ev, baseTex, w, h, seed, aniso);
    contentGroup.add(bagBuild.bagGroup);
    cardMesh = bagBuild.frontMesh;

    if (printed?.overlayCanvas) {
      overlayTex = makeCanvasTexture(printed.overlayCanvas, { srgb: true, aniso });
      const ovGeo = createCurvedSurfaceGeometry(w * 0.96, h * 0.96, bagBuild.frontDeform, 0.007, 16, 18);
      const ovMat = new THREE.MeshBasicMaterial({
        map: overlayTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      disposableGeos.push(ovGeo);
      disposableMats.push(ovMat);
      overlayMesh = new THREE.Mesh(ovGeo, ovMat);
      overlayMesh.renderOrder = 4;
      contentGroup.add(overlayMesh);
    }
  } else if (isDossier) {
    // Multi-page bound archival dossier with real hinged 3D curling page-flip at ev.pageFlipAt[]
    const rawPages = Array.isArray(ev.pages) && ev.pages.length > 0
      ? ev.pages
      : Array.isArray(ev.content?.pages) && ev.content.pages.length > 0
      ? ev.content.pages
      : null;
    const pageCount = rawPages ? rawPages.length : 1;
    const pageTextures = [];
    for (let pi = 0; pi < pageCount; pi++) {
      if (pi === 0 && baseTex) {
        pageTextures.push(baseTex);
      } else if (typeof CaseKit2D.printDossierPage === 'function') {
        const pageRes = CaseKit2D.printDossierPage(ev, pi, { seed: seed + pi * 17, photo });
        const pc = extractCanvas(pageRes, 'baseCanvas');
        if (pc) {
          const pt = makeCanvasTexture(pc, { srgb: true, aniso });
          disposableTexs.push(pt);
          pageTextures.push(pt);
        } else {
          pageTextures.push(baseTex);
        }
      } else {
        pageTextures.push(baseTex);
      }
    }

    const deformFn = makePaperDeformFn(w, h, pinLocalX, pinLocalY, seed, {
      curlStrength: spec.curl,
      wear: ev.wear,
    });
    const stackGeo = createCurvedSheetGeometry(w, h, spec.thickness, deformFn, 12, 12);
    const frontMat = new THREE.MeshStandardMaterial({
      map: pageTextures[0] || baseTex,
      color: '#ffffff',
      roughness: spec.roughness,
      metalness: 0.0,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.backingColor),
      roughness: 0.92,
      metalness: 0.0,
    });
    disposableGeos.push(stackGeo);
    disposableMats.push(frontMat, edgeMat);

    cardMesh = new THREE.Mesh(stackGeo, [frontMat, edgeMat, edgeMat]);
    cardMesh.castShadow = true;
    cardMesh.receiveShadow = true;
    contentGroup.add(cardMesh);

    // Hinged top page mesh pivoted on left binding edge (-w/2) that curls smoothly on each pageFlipAt[i]
    const flipTimes = Array.isArray(ev.pageFlipAt)
      ? ev.pageFlipAt.filter((t) => Number.isFinite(t)).sort((a, b) => a - b)
      : [];
    if (pageTextures.length > 1 && flipTimes.length > 0) {
      const flipPivot = new THREE.Group();
      flipPivot.position.set(-w * 0.5, 0, 0.012);
      flipPivot.visible = false;
      contentGroup.add(flipPivot);

      const segX = 12;
      const segY = 10;
      const flipGeo = new THREE.PlaneGeometry(w, h, segX, segY);
      flipGeo.translate(w * 0.5, 0, 0);
      const flipRestPos = new Float32Array(flipGeo.attributes.position.array);
      const flipFrontMat = new THREE.MeshStandardMaterial({
        map: pageTextures[0] || baseTex,
        color: '#ffffff',
        roughness: 0.88,
        metalness: 0.0,
        side: THREE.FrontSide,
      });
      const flipBackMat = new THREE.MeshStandardMaterial({
        color: '#dfd7c5',
        roughness: 0.92,
        metalness: 0.0,
        side: THREE.BackSide,
      });
      disposableGeos.push(flipGeo);
      disposableMats.push(flipFrontMat, flipBackMat);

      const flipFrontMesh = new THREE.Mesh(flipGeo, flipFrontMat);
      flipFrontMesh.castShadow = true;
      flipFrontMesh.receiveShadow = true;
      const flipBackMesh = new THREE.Mesh(flipGeo, flipBackMat);
      flipBackMesh.castShadow = true;
      flipBackMesh.receiveShadow = true;
      flipPivot.add(flipFrontMesh, flipBackMesh);

      dossierFlip = {
        flipPivot,
        flipGeo,
        flipRestPos,
        flipFrontMat,
        baseFrontMat: frontMat,
        pageTextures,
        flipTimes,
        w,
      };
    }

    if (printed?.overlayCanvas) {
      overlayTex = makeCanvasTexture(printed.overlayCanvas, { srgb: true, aniso });
      const ovGeo = createCurvedSurfaceGeometry(w, h, deformFn, 0.004, 12, 12);
      const ovMat = new THREE.MeshBasicMaterial({
        map: overlayTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      disposableGeos.push(ovGeo);
      disposableMats.push(ovMat);
      overlayMesh = new THREE.Mesh(ovGeo, ovMat);
      overlayMesh.renderOrder = 1;
      contentGroup.add(overlayMesh);
    }
  } else if (isClipping || isReceipt || isTapeStrip) {
    // Torn-edge or translucent alpha sheets: curved front + closely offset curved back sheet (no rectangular rim walls!)
    const deformFn = makePaperDeformFn(w, h, pinLocalX, pinLocalY, seed, {
      curlStrength: spec.curl,
      wear: ev.wear,
      creaseRelief: isClipping ? 1.0 : 0.0,
    });
    const frontGeo = createCurvedSurfaceGeometry(w, h, deformFn, 0, 12, 12);
    const mat = new THREE.MeshStandardMaterial({
      map: baseTex,
      color: '#ffffff',
      roughness: spec.roughness,
      metalness: 0.0,
      side: THREE.DoubleSide,
      ...(isTapeStrip
        ? { transparent: true, opacity: 0.88, depthWrite: false }
        : { alphaTest: spec.alphaTest || 0.5 }),
    });
    disposableGeos.push(frontGeo);
    disposableMats.push(mat);

    cardMesh = new THREE.Mesh(frontGeo, mat);
    cardMesh.castShadow = !isTapeStrip;
    cardMesh.receiveShadow = true;
    if (!isTapeStrip && baseTex) {
      cardMesh.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: baseTex,
        alphaTest: spec.alphaTest || 0.5,
      });
    }
    contentGroup.add(cardMesh);

    // Folded multi-layer newsprint second sheet peeking gently underneath for newspaper clippings
    if (isClipping) {
      const underDeform = makePaperDeformFn(w * 0.96, h * 0.96, pinLocalX, pinLocalY, seed + 77, {
        curlStrength: spec.curl * 0.82,
        creaseRelief: 0.6,
      });
      const underGeo = createCurvedSurfaceGeometry(w * 0.96, h * 0.96, underDeform, -0.011, 10, 10);
      const underMat = new THREE.MeshStandardMaterial({
        color: '#c9bfa8',
        roughness: 0.95,
        metalness: 0.0,
        side: THREE.DoubleSide,
      });
      disposableGeos.push(underGeo);
      disposableMats.push(underMat);
      const underMesh = new THREE.Mesh(underGeo, underMat);
      underMesh.rotation.z = THREE.MathUtils.degToRad(2.2);
      underMesh.position.set(0.035, -0.025, 0);
      underMesh.castShadow = true;
      underMesh.receiveShadow = true;
      contentGroup.add(underMesh);
    }

    if (printed?.overlayCanvas) {
      overlayTex = makeCanvasTexture(printed.overlayCanvas, { srgb: true, aniso });
      const ovGeo = createCurvedSurfaceGeometry(w, h, deformFn, 0.0038, 12, 12);
      const ovMat = new THREE.MeshBasicMaterial({
        map: overlayTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      disposableGeos.push(ovGeo);
      disposableMats.push(ovMat);
      overlayMesh = new THREE.Mesh(ovGeo, ovMat);
      overlayMesh.renderOrder = 1;
      contentGroup.add(overlayMesh);
    }
  } else {
    // True curved 3D volume sheet (polaroid, typed_document, map_schematic, mystery_card, sticky_note,
    // call_log, chat_printout, bank_statement, id_card, audio_cassette, contradiction_card, folded_route_map)
    const deformFn = makePaperDeformFn(w, h, pinLocalX, pinLocalY, seed, {
      curlStrength: spec.curl,
      wear: ev.wear,
      creaseRelief: isFoldedMap ? 1.15 : ev.type === 'map_schematic' ? 0.8 : 0.0,
    });
    const sheetGeo = createCurvedSheetGeometry(w, h, spec.thickness, deformFn, 12, 12);

    const usesClearcoat = isPolaroid || isIdCard || isCassette;
    const isCutout = ev.type === 'cutout_prop' || Boolean(printed?.isTransparentCutout);
    if (isCutout) {
      const cutGeo = new THREE.PlaneGeometry(w, h);
      const cutMat = new THREE.MeshStandardMaterial({
        map: baseTex,
        color: '#ffffff',
        transparent: true,
        alphaTest: 0.35,
        roughness: 0.62,
        metalness: 0.08,
        side: THREE.DoubleSide,
      });
      disposableGeos.push(cutGeo);
      disposableMats.push(cutMat);
      cardMesh = new THREE.Mesh(cutGeo, cutMat);
      cardMesh.position.z = 0.018;
      cardMesh.castShadow = true;
      cardMesh.receiveShadow = true;
      contentGroup.add(cardMesh);
    } else {
    const frontMat = usesClearcoat
      ? new THREE.MeshPhysicalMaterial({
          map: baseTex,
          color: '#ffffff',
          roughness: spec.roughness,
          metalness: isCassette ? 0.08 : 0.0,
          clearcoat: spec.clearcoat,
          clearcoatRoughness: isCassette ? 0.28 : 0.24,
        })
      : new THREE.MeshStandardMaterial({
          map: baseTex,
          color: '#ffffff',
          roughness: spec.roughness,
          metalness: 0.0,
        });

    const backColor =
      ev.type === 'sticky_note' && ev.postitColor
        ? {
            yellow: '#d8c258',
            pink: '#d48ca4',
            red: '#c25252',
            blue: '#709ec8',
            green: '#7cb57e',
            orange: '#d89252',
          }[ev.postitColor] || spec.backingColor
        : spec.backingColor;

    const edgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(backColor),
      roughness: isCassette ? 0.45 : 0.9,
      metalness: isCassette ? 0.14 : 0.0,
    });
    disposableGeos.push(sheetGeo);
    disposableMats.push(frontMat, edgeMat);

    cardMesh = new THREE.Mesh(sheetGeo, [frontMat, edgeMat, edgeMat]);
    cardMesh.castShadow = true;
    cardMesh.receiveShadow = true;
    contentGroup.add(cardMesh);
    }

    if (printed?.overlayCanvas) {
      overlayTex = makeCanvasTexture(printed.overlayCanvas, { srgb: true, aniso });
      const ovGeo = createCurvedSurfaceGeometry(w, h, deformFn, 0.0036, 12, 12);
      const ovMat = new THREE.MeshBasicMaterial({
        map: overlayTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      disposableGeos.push(ovGeo);
      disposableMats.push(ovMat);
      overlayMesh = new THREE.Mesh(ovGeo, ovMat);
      overlayMesh.renderOrder = 1;
      contentGroup.add(overlayMesh);
    }
  }

  root.traverse((obj) => {
    if (obj.isMesh) obj.userData.evidenceId = ev.id;
  });

  const draftPhase = (hashInt(seed, 887) % 1000) * 0.00628;
  const draftFreq = 1.65 + (hashInt(seed, 311) % 100) * 0.012;
  const settleSpring = new CaseMotion.PaperSettleSpring({
    mass,
    size: THREE.MathUtils.clamp(Math.max(w, h) / 4.2, 0.15, 1.0),
    jitter: ((hashInt(seed, 97) % 100) - 50) / 500,
  });

  const basePinZ = isBag ? 0.046 : isCassette ? 0.024 : 0.014;
  const pinLocalPos = new THREE.Vector3();
  const pinWorldPos = new THREE.Vector3();

  // Compute accurate physical top surface Z for zero-clipping connection clearance
  const dogEarLift = (ev.wear?.dogEar ?? 0) * 0.055;
  const localPeakZ = isBag
    ? 0.215
    : isManila
    ? 0.095 + dogEarLift
    : isCassette
    ? 0.068
    : isDossier
    ? 0.064 + dogEarLift
    : Math.max(0.045, spec.thickness + spec.curl * 0.048 + dogEarLift);
  const topZ = baseZ + localPeakZ;

  // Dynamic lifecycle unpinAt / exitAt schedule
  const hasExit = Number.isFinite(ev.exitAt) || Number.isFinite(ev.unpinAt);
  const unpinAt = hasExit
    ? Number.isFinite(ev.unpinAt)
      ? ev.unpinAt
      : Math.max(ev.enterAt ?? 0, ev.exitAt - 0.34)
    : null;
  const exitAt = hasExit
    ? Number.isFinite(ev.exitAt)
      ? ev.exitAt
      : unpinAt + 0.42
    : null;
  const exitEnd = exitAt != null ? exitAt + 0.44 : null;

  let lastSpotlightFactor = 1.0;
  const setSpotlight = (factor) => {
    const f = THREE.MathUtils.clamp(factor, 0.2, 1.0);
    if (Math.abs(f - lastSpotlightFactor) < 0.003) return;
    lastSpotlightFactor = f;
    applySpotlightTintToGroup(root, f);
  };

  const update = (time) => {
    const enterAt = ev.enterAt ?? 0;
    const visible = time >= enterAt && (exitEnd == null || time < exitEnd);
    root.visible = visible;
    if (!visible) return;

    const dtEnter = Math.max(0, time - enterAt);
    const enterStyle = ev.enterStyle || 'pin_slam';

    // Mass-differentiated paper drop & settle physics
    const massDurScale = THREE.MathUtils.clamp(0.75 + mass * 0.22, 0.72, 1.25);
    let swingZ = 0;
    let draftRotX = 0;
    let cPosX = -pinLocalX;
    let cPosY = -pinLocalY;
    let cPosZ = 0;
    let cScale = 1;

    if (enterStyle === 'pin_slam') {
      const p = Math.min(1, dtEnter / (0.28 * massDurScale));
      const settleP = typeof settleSpring.sample === 'function' ? settleSpring.sample(dtEnter) : smootherstep(0, 1, p);
      const ease = smootherstep(0, 1, p);
      const dropHeight = isManila ? 0.85 : isBag ? 0.72 : 0.58;
      const slamZ = (1 - ease) * dropHeight;
      const overshoot = (settleP - 1) * (mass > 1.0 ? 0.018 : 0.042);

      cPosZ = slamZ;
      cScale = 1 + (1 - ease) * (mass > 1.0 ? 0.035 : 0.055) + overshoot;

      if (pin) {
        const approach = evalPinApproachCompat(dtEnter, { bounce: Boolean(ev.pinBounce), mass });
        pin.group.visible = approach.visible;
        pin.group.position.set(pinLocalX, pinLocalY + approach.yOffset, basePinZ + approach.zOffset);
        pin.group.rotation.x = approach.tiltX;
      }
      if (isBag) {
        // Heavy pendulum sway when ziplock bag hangs onto pin
        swingZ = Math.sin(dtEnter * 5.2) * Math.exp(-dtEnter * 2.1) * 0.068;
      }
    } else if (enterStyle === 'slide_in') {
      const p = smootherstep(0, 0.42 * massDurScale, dtEnter);
      cPosX = -pinLocalX + (1 - p) * -0.9;
      cPosY = -pinLocalY + (1 - p) * 0.35;
      cPosZ = (1 - p) * 0.25;
      if (pin) {
        const approach = evalPinApproachCompat(Math.max(0, dtEnter - 0.18), { bounce: Boolean(ev.pinBounce), mass });
        pin.group.visible = approach.visible;
        pin.group.position.set(pinLocalX, pinLocalY + approach.yOffset, basePinZ + approach.zOffset);
        pin.group.rotation.x = approach.tiltX;
      }
    } else {
      // folder_open or authoritative heavy drop
      const p = smootherstep(0, 0.34 * massDurScale, dtEnter);
      cPosZ = (1 - p) * (isManila ? 0.48 : 0.3);
      cScale = 1 + (1 - p) * 0.025;
      if (pin) {
        const approach = evalPinApproachCompat(dtEnter, { bounce: Boolean(ev.pinBounce), mass });
        pin.group.visible = approach.visible;
        pin.group.position.set(pinLocalX, pinLocalY + approach.yOffset, basePinZ + approach.zOffset);
        pin.group.rotation.x = approach.tiltX;
      }
    }

    // Dynamic unpinAt / exitAt removal animation: pushpin pulls out along +Z, evidence lifts & slides away cleanly
    if (unpinAt != null && time >= unpinAt) {
      const pullP = smootherstep(unpinAt, unpinAt + 0.30, time);
      if (pin) {
        pin.group.visible = pullP < 0.96;
        pin.group.position.set(pinLocalX, pinLocalY + pullP * 0.08, basePinZ + pullP * 0.88);
        pin.group.rotation.x = -pullP * 0.22;
      }
      const slideStart = Math.min(exitAt, unpinAt + 0.16);
      if (time >= slideStart) {
        const exitP = smootherstep(slideStart, exitEnd, time);
        cPosZ += exitP * 0.95;
        cPosY -= exitP * 0.72;
        cPosX += exitP * 0.28;
        cScale *= Math.max(0.02, 1 - exitP * 0.25);
        draftRotX += exitP * 0.22;
        swingZ += exitP * 0.14;
      }
    }

    contentGroup.position.set(cPosX, cPosY, cPosZ);
    contentGroup.scale.setScalar(cScale);

    // Subtle organic ambient motion: heavy bag pendulum micro-sway & thin paper room-draft micro-tremor
    if (isBag) {
      swingZ += Math.sin(time * 0.88 + draftPhase) * 0.009;
    } else if (spec.draftAmp > 0) {
      draftRotX +=
        (Math.sin(time * draftFreq + draftPhase) * 0.65 + Math.sin(time * draftFreq * 1.9 + draftPhase) * 0.35) *
        spec.draftAmp *
        smoothClamp(dtEnter, 0.25, 0.9);
    }
    hangPivot.rotation.set(draftRotX, 0, swingZ);

    // Hinged manila_folder open animation (opens ~174 deg flat against the corkboard so it never sticks out on board flip)
    if (folderFrontPivot) {
      const openAt = ev.openAt ?? enterAt + 0.35;
      const openP = time >= openAt ? smootherstep(0, 0.78, time - openAt) : 0;
      folderFrontPivot.rotation.y = -openP * 3.04;
    }

    // Hinged 3D curling page-flip for multi_page_dossier
    if (dossierFlip) {
      const { flipPivot, flipGeo, flipRestPos, flipFrontMat, baseFrontMat, pageTextures, flipTimes, w: dw } = dossierFlip;
      const flipDur = 0.72;
      let activeFlipIdx = -1;
      let completedFlips = 0;

      for (let i = 0; i < flipTimes.length; i++) {
        if (time >= flipTimes[i] + flipDur) {
          completedFlips = i + 1;
        } else if (time >= flipTimes[i]) {
          activeFlipIdx = i;
          break;
        }
      }

      const maxIdx = pageTextures.length - 1;
      if (activeFlipIdx >= 0) {
        const fromIdx = Math.min(maxIdx, activeFlipIdx);
        const toIdx = Math.min(maxIdx, activeFlipIdx + 1);
        const rawP = THREE.MathUtils.clamp((time - flipTimes[activeFlipIdx]) / flipDur, 0, 1);
        const p = smootherstep(0, 1, rawP);

        if (baseFrontMat.map !== pageTextures[toIdx]) {
          baseFrontMat.map = pageTextures[toIdx];
          baseFrontMat.needsUpdate = true;
        }
        if (flipFrontMat.map !== pageTextures[fromIdx]) {
          flipFrontMat.map = pageTextures[fromIdx];
          flipFrontMat.needsUpdate = true;
        }

        flipPivot.visible = rawP < 0.96;
        flipPivot.rotation.y = -p * 2.85;

        // Dynamic parabolic paper curl during the turn
        const curlLift = Math.sin(p * Math.PI) * 0.16;
        const posAttr = flipGeo.attributes.position;
        for (let vi = 0; vi < posAttr.count; vi++) {
          const rx = flipRestPos[vi * 3];
          const u = THREE.MathUtils.clamp(rx / Math.max(1e-4, dw), 0, 1);
          posAttr.array[vi * 3 + 2] = flipRestPos[vi * 3 + 2] + Math.sin(u * Math.PI) * curlLift;
        }
        posAttr.needsUpdate = true;
        flipGeo.computeVertexNormals();
      } else {
        const settledIdx = Math.min(maxIdx, completedFlips);
        if (baseFrontMat.map !== pageTextures[settledIdx]) {
          baseFrontMat.map = pageTextures[settledIdx];
          baseFrontMat.needsUpdate = true;
        }
        flipPivot.visible = false;
      }
    }

    // Dynamic v2 annotations[] + legacy v1 highlighter / wax circle / rubber stamp overlay updates
    if (printed && overlayTex) {
      if (typeof printed.updateAnnotations === 'function') {
        const dirty = printed.updateAnnotations(time);
        if (dirty) {
          overlayTex.needsUpdate = true;
        }
      } else {
        const hProg =
          ev.highlightAt != null
            ? THREE.MathUtils.clamp((time - ev.highlightAt) / Math.max(0.05, ev.highlightDur ?? 1.0), 0, 1)
            : 0;
        const cProg =
          ev.circleAt != null
            ? THREE.MathUtils.clamp((time - ev.circleAt) / Math.max(0.05, ev.circleDur ?? 0.9), 0, 1)
            : 0;
        const sProg =
          ev.stampAt != null ? THREE.MathUtils.clamp((time - ev.stampAt) / 0.22, 0, 1) : 0;

        const key = `${Math.round(hProg * 200)}:${Math.round(cProg * 200)}:${Math.round(sProg * 100)}`;
        if (key !== lastOverlayKey) {
          lastOverlayKey = key;
          if (typeof printed.clearOverlay === 'function') printed.clearOverlay();
          else {
            const ctx = printed.overlayCanvas.getContext('2d');
            ctx?.clearRect(0, 0, printed.overlayCanvas.width, printed.overlayCanvas.height);
          }
          if (hProg > 0 && typeof printed.updateHighlight === 'function') printed.updateHighlight(hProg);
          if (hProg > 0 && typeof printed.updateRoute === 'function') printed.updateRoute(hProg);
          if (cProg > 0 && typeof printed.updateCircle === 'function') printed.updateCircle(cProg);
          if (sProg > 0 && typeof printed.updateStamp === 'function') printed.updateStamp(sProg);
          overlayTex.needsUpdate = true;
        }
      }
    }
  };

  /**
   * Returns the pin neck position in the parent board side-group's local coordinate system
   * (`frontGroup` or `backGroup`), offset along `+Z` by `slot * 0.015` for multi-connection stacking.
   */
  const getPinNeckLocalPos = (out = pinLocalPos, slot = 0) => {
    const neckZ = basePinZ + (fastener?.neckLocalZ ?? 0.056) + Math.max(0, slot) * 0.015;
    const rot = THREE.MathUtils.degToRad(ev.rotDeg ?? 0);
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const rx = pinLocalX * cosR - pinLocalY * sinR;
    const ry = pinLocalX * sinR + pinLocalY * cosR;
    out.set(ev.pos[0] + rx, ev.pos[1] + ry, baseZ + neckZ);
    return out;
  };

  const getPinNeckWorldPos = (out = pinWorldPos, slot = 0) => {
    root.updateMatrixWorld(true);
    const neckZ = basePinZ + (fastener?.neckLocalZ ?? 0.056) + Math.max(0, slot) * 0.015;
    out.set(pinLocalX, pinLocalY, neckZ);
    return root.localToWorld(out);
  };

  return {
    id: ev.id,
    ev,
    side: ev.side || 'front',
    baseZ,
    topZ,
    group: root,
    cardMesh,
    overlayMesh,
    pin,
    fastener,
    update,
    setSpotlight,
    getPinNeckLocalPos,
    getPinNeckWorldPos,
    isVisible: (t) => t >= (ev.enterAt ?? 0) && (exitEnd == null || t < exitEnd),
    dispose() {
      baseTex?.dispose();
      overlayTex?.dispose();
      fastener?.dispose?.();
      bagBuild?.dispose?.();
      for (const t of disposableTexs) t.dispose();
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// 9. 4-Stage Causal 3D Connection (Yarn, Rubber Band, Twine, Metallic Chain)
// ---------------------------------------------------------------------------

function sampleSurfaceZUnder(x, y, itemBounds, side) {
  let maxZ = 0.0;
  if (!Array.isArray(itemBounds) || itemBounds.length === 0) return maxZ;
  for (let i = 0; i < itemBounds.length; i++) {
    const it = itemBounds[i];
    if (!it || (it.side || 'front') !== side) continue;
    const hw = (it.size?.[0] ?? 2) * 0.52;
    const hh = (it.size?.[1] ?? 2) * 0.52;
    if (Math.abs(x - it.pos[0]) <= hw && Math.abs(y - it.pos[1]) <= hh) {
      const tz = Number.isFinite(it.topZ) ? it.topZ : 0.08;
      if (tz > maxZ) maxZ = tz;
    }
  }
  return maxZ;
}

function createHoverShadowRibbon(spanCurve, thickness, itemBounds, side) {
  const segs = 48;
  const positions = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const indices = [];

  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    spanCurve.getPointAt(u, pt);
    spanCurve.getTangentAt(u, tan);
    const sx = pt.x + 0.010;
    const sy = pt.y - 0.055;
    const surfaceZ = sampleSurfaceZUnder(sx, sy, itemBounds, side);
    const sz = Math.min(pt.z - 0.008, Math.max(0.004, surfaceZ + 0.0045));
    const liftAbove = Math.max(0.01, pt.z - surfaceZ);
    const halfW = thickness * 2.25 + Math.min(0.065, liftAbove * 0.24);

    // Perpendicular in XY plane
    const lenXY = Math.hypot(tan.x, tan.y) || 1;
    const nx = -tan.y / lenXY;
    const ny = tan.x / lenXY;

    const vi = i * 6;
    positions[vi] = sx + nx * halfW;
    positions[vi + 1] = sy + ny * halfW;
    positions[vi + 2] = sz;
    positions[vi + 3] = sx - nx * halfW;
    positions[vi + 4] = sy - ny * halfW;
    positions[vi + 5] = sz;

    const ui = i * 4;
    uvs[ui] = u * 6;
    uvs[ui + 1] = 0;
    uvs[ui + 2] = u * 6;
    uvs[ui + 3] = 1;
  }

  for (let i = 0; i < segs; i++) {
    const a0 = i * 2;
    const a1 = a0 + 1;
    const b0 = a0 + 2;
    const b1 = a0 + 3;
    indices.push(a0, b0, a1, a1, b0, b1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mat = new THREE.MeshBasicMaterial({
    map: getHoverShadowTexture(),
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  mat.userData.ignoreSpotlight = true;

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1;
  return { mesh, geo, mat, segs, totalIndices: indices.length };
}

function buildInterlockingChainLinks(curve, thickness, colorHex) {
  const arcLen = Math.max(0.25, curve.getLength());
  const linkR = Math.max(0.022, thickness * 1.38);
  const wireR = Math.max(0.0055, thickness * 0.34);
  const linkPitch = linkR * 1.72;
  const count = Math.max(6, Math.min(480, Math.round(arcLen / linkPitch)));

  // Elongated oval steel/silver ring link
  const linkGeo = new THREE.TorusGeometry(linkR, wireR, 8, 16);
  linkGeo.scale(1.32, 0.84, 1.0);

  const chainMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex || '#b5bcc4'),
    roughness: 0.28,
    metalness: 0.90,
  });

  const inst = new THREE.InstancedMesh(linkGeo, chainMat, count);
  inst.castShadow = true;
  inst.receiveShadow = true;

  const restPos = new Array(count);
  const restQuat = new Array(count);
  const uList = new Float32Array(count);

  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const up = new THREE.Vector3(0, 0, 1);
  const sideV = new THREE.Vector3();
  const normV = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();
  const rollQ = new THREE.Quaternion();
  const baseQ = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  const scale1 = new THREE.Vector3(1, 1, 1);

  for (let i = 0; i < count; i++) {
    const u = count <= 1 ? 0.5 : i / (count - 1);
    uList[i] = u;
    curve.getPointAt(u, pt);
    curve.getTangentAt(u, tan).normalize();

    sideV.crossVectors(up, tan);
    if (sideV.lengthSq() < 1e-5) sideV.set(1, 0, 0);
    else sideV.normalize();
    normV.crossVectors(tan, sideV).normalize();

    // Align Torus local +X (long axis) with tangent `tan`, local +Y with `sideV`, local +Z with `normV`
    rotMat.makeBasis(tan, sideV, normV);
    baseQ.setFromRotationMatrix(rotMat);
    // Alternate 0° and 90° rotation around tangent so every adjacent pair physically interlocks!
    if (i % 2 === 1) {
      rollQ.setFromAxisAngle(tan, Math.PI * 0.5);
      baseQ.premultiply(rollQ);
    }

    restPos[i] = pt.clone();
    restQuat[i] = baseQ.clone();
    m.compose(restPos[i], restQuat[i], scale1);
    inst.setMatrixAt(i, m);
  }
  inst.instanceMatrix.needsUpdate = true;

  return {
    mesh: inst,
    geo: linkGeo,
    mat: chainMat,
    count,
    restPos,
    restQuat,
    uList,
  };
}

function buildSeveredHalfTube(anchor, otherEnd, thickness, mat, spanLen) {
  const segs = 22;
  const radSegs = 8;
  const tailLen = Math.min(2.6, Math.max(0.55, spanLen * 0.44));
  const dirX = Math.sign(otherEnd.x - anchor.x) || 1;

  // Initial control points along a drooping curve; updated live after cutAt
  const initPts = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    initPts.push(new THREE.Vector3(anchor.x + dirX * u * 0.15, anchor.y - u * tailLen, anchor.z));
  }
  const initCurve = new THREE.CatmullRomCurve3(initPts);
  const geo = new THREE.TubeGeometry(initCurve, segs, thickness, radSegs, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.visible = false;

  const midDir = new THREE.Vector3().subVectors(otherEnd, anchor);
  const midPt = new THREE.Vector3().lerpVectors(anchor, otherEnd, 0.46);
  const posAttr = geo.attributes.position;
  const ringStride = radSegs + 1;
  const pt = new THREE.Vector3();
  const nextPt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  const n2 = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);

  const sampleSeveredPt = (u, dropP, swing, out) => {
    // At dropP=0 sits near original half-span; at dropP=1 hangs naturally downward from pin anchor
    const origX = THREE.MathUtils.lerp(anchor.x, midPt.x, u);
    const origY = THREE.MathUtils.lerp(anchor.y, midPt.y, u);
    const origZ = THREE.MathUtils.lerp(anchor.z, midPt.z, u) + Math.sin(Math.PI * u * 0.5) * 0.04;

    const hangAngle = swing * u;
    const droopX = anchor.x + Math.sin(hangAngle) * tailLen * u + dirX * 0.06 * Math.sin(u * Math.PI);
    const droopY = anchor.y - Math.cos(hangAngle) * tailLen * u;
    const droopZ = anchor.z + 0.015 * Math.sin(u * Math.PI);

    const w = Math.pow(dropP, 0.85);
    out.set(
      THREE.MathUtils.lerp(origX, droopX, w),
      THREE.MathUtils.lerp(origY, droopY, w),
      THREE.MathUtils.lerp(origZ, droopZ, w)
    );
    return out;
  };

  const updateSevered = (dtCut) => {
    const dropP = smootherstep(0, 0.46, dtCut);
    const swing =
      dirX * 0.24 * Math.exp(-dtCut * 2.4) * Math.sin(dtCut * 6.8 + (midDir.x > 0 ? 0.3 : 1.7));

    for (let r = 0; r <= segs; r++) {
      const u = r / segs;
      sampleSeveredPt(u, dropP, swing, pt);
      sampleSeveredPt(Math.min(1, u + 0.02), dropP, swing, nextPt);
      tan.subVectors(nextPt, pt);
      if (tan.lengthSq() < 1e-6) tan.set(0, -1, 0);
      else tan.normalize();

      n1.crossVectors(zAxis, tan);
      if (n1.lengthSq() < 1e-5) n1.set(1, 0, 0);
      else n1.normalize();
      n2.crossVectors(tan, n1).normalize();

      for (let j = 0; j < ringStride; j++) {
        const ang = (j / radSegs) * Math.PI * 2;
        const cs = Math.cos(ang) * thickness;
        const sn = Math.sin(ang) * thickness;
        const vi = (r * ringStride + j) * 3;
        posAttr.array[vi] = pt.x + n1.x * cs + n2.x * sn;
        posAttr.array[vi + 1] = pt.y + n1.y * cs + n2.y * sn;
        posAttr.array[vi + 2] = pt.z + n1.z * cs + n2.z * sn;
      }
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  };

  return { mesh, geo, updateSevered };
}

/**
 * Creates a physical 3D connection between two side-local pin neck anchors supporting:
 * - Zero paper-piercing clipping via `clearanceZ` from `computeConnectionClearanceZ`
 * - Projected floating hover-shadow ribbon + SpotLight castShadow
 * - All 4 `CONNECTION_MATERIALS`: `'yarn'`, `'rubber_band'`, `'twine'`, and interlocking
 *   alternating 90°-rotated torus-link `InstancedMesh` metallic `'chain'`
 * - `style: 'conflict'` (crimson/amber tension weave + crisp mid-span 3D badge tag) & `'dashed'`
 * - Physical `cutAt` severing animation into two drooping half-cords
 * - Entity Spotlight isolation via `setSpotlight(factor)`
 */
export function createYarnConnection(fromPos, toPos, opts = {}) {
  const {
    id = 'conn',
    color = '#a8161a',
    material = 'yarn',
    style = 'solid',
    conflictLabel = null,
    cutAt = null,
    clearanceZ = null,
    itemBounds = null,
    side = 'front',
    sag: rawSag = 0.18,
    thickness: rawThickness = 0.022,
    zLift = 0.04,
    drawAt = 0,
    drawDur = 1.0,
    pin1At,
    wrapAt,
    stretchAt,
    stretchDur,
    pin2At,
    pin2Bounce = false,
    mountPin1 = false,
    mountPin2 = false,
    pinColor = 'crimson',
    renderer = null,
  } = opts;

  const a = fromPos instanceof THREE.Vector3 ? fromPos.clone() : new THREE.Vector3(...fromPos);
  const b = toPos instanceof THREE.Vector3 ? toPos.clone() : new THREE.Vector3(...toPos);

  const isRubber = material === 'rubber_band';
  const isTwine = material === 'twine';
  const isChain = material === 'chain';
  const isConflict = style === 'conflict';

  const sag = isRubber ? Math.min(rawSag, 0.024) : isChain ? Math.max(rawSag, 0.24) : rawSag;
  const thickness = isRubber
    ? Math.min(rawThickness, 0.0135)
    : isTwine
    ? rawThickness * 0.84
    : isChain
    ? rawThickness * 0.92
    : rawThickness;

  const pts = [];
  const spanPts = [];
  const wrapRadius = 0.044;
  const wrapSteps = 10;

  // Stage 2 collar loop around Pin 1 neck
  for (let i = 0; i <= wrapSteps; i++) {
    const ang = -Math.PI * 0.6 + (i / wrapSteps) * Math.PI * 2.15;
    pts.push(
      new THREE.Vector3(
        a.x + Math.cos(ang) * wrapRadius,
        a.y + Math.sin(ang) * wrapRadius,
        a.z - 0.006 + (i / wrapSteps) * 0.01
      )
    );
  }

  // Stage 3 catenary span from Pin 1 to Pin 2 with zero-clipping clearanceZ plateau envelope
  const spanSteps = 44;
  spanPts.push(a.clone());
  for (let i = 1; i < spanSteps; i++) {
    const u = i / spanSteps;
    const p = new THREE.Vector3().lerpVectors(a, b, u);
    p.y -= 4 * sag * u * (1 - u);
    const naturalZ = p.z + Math.sin(Math.PI * u) * zLift;
    let finalZ = naturalZ;
    if (Number.isFinite(clearanceZ) && clearanceZ > p.z) {
      const plateau = Math.pow(Math.sin(Math.PI * u), 0.45);
      const clearZ = p.z + (clearanceZ - p.z) * plateau;
      finalZ = Math.max(naturalZ, clearZ);
    }
    p.z = finalZ;
    pts.push(p);
    spanPts.push(p.clone());
  }
  spanPts.push(b.clone());

  // Stage 4 collar loop around Pin 2 neck
  for (let i = 0; i <= wrapSteps; i++) {
    const ang = Math.PI * 0.4 + (i / wrapSteps) * Math.PI * 2.15;
    pts.push(
      new THREE.Vector3(
        b.x + Math.cos(ang) * wrapRadius,
        b.y + Math.sin(ang) * wrapRadius,
        b.z + 0.004 - (i / wrapSteps) * 0.01
      )
    );
  }

  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.35);
  const spanCurve = new THREE.CatmullRomCurve3(spanPts, false, 'centripetal', 0.35);
  const tubularSegments = 80;
  const radialSegments = 8;
  const geo = new THREE.TubeGeometry(curve, tubularSegments, thickness, radialSegments, false);

  const posAttr = geo.attributes.position;
  const ringStride = radialSegments + 1;
  const restPos = new Float32Array(posAttr.array.length);
  restPos.set(posAttr.array);

  const spanDir = new THREE.Vector3().subVectors(b, a).normalize();
  const vibAxis = new THREE.Vector3(-spanDir.y, spanDir.x, 0.2).normalize();

  // Material-specific texture via makeConnectionTexture (supporting style: 'conflict' / 'dashed')
  const texData =
    typeof CaseKit2D.makeConnectionTexture === 'function'
      ? CaseKit2D.makeConnectionTexture(material, color, { style })
      : isConflict
      ? { mapCanvas: makeConflictCordFallbackCanvas(color) }
      : makeYarnTexture(color);
  const aniso = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;
  const mapCanvas = isConflict && !texData?.hasConflictStyle && typeof CaseKit2D.makeConnectionTexture !== 'function'
    ? makeConflictCordFallbackCanvas(color)
    : extractCanvas(texData, 'mapCanvas');
  const bumpCanvas = texData?.bumpCanvas || texData?.normalCanvas || null;
  const spanLen = Math.max(0.5, a.distanceTo(b));
  const repX = Math.max(4, Math.round(spanLen * (isConflict ? 6 : 5)));
  const mapTex = mapCanvas ? makeCanvasTexture(mapCanvas, { srgb: true, repeat: [repX, 1], aniso }) : null;
  const bumpTex = bumpCanvas ? makeCanvasTexture(bumpCanvas, { srgb: false, repeat: [repX, 1], aniso }) : null;

  const mat = new THREE.MeshStandardMaterial({
    color: mapTex ? '#ffffff' : new THREE.Color(color),
    map: mapTex,
    bumpMap: bumpTex,
    bumpScale: isTwine ? 0.032 : isRubber ? 0.005 : 0.02,
    roughness: isRubber ? 0.42 : isTwine ? 0.96 : 0.94,
    metalness: 0.0,
    ...(isRubber ? { transparent: true, opacity: 0.88 } : {}),
  });

  const group = new THREE.Group();
  group.name = `connection-${id}`;

  const tubeMesh = new THREE.Mesh(geo, mat);
  tubeMesh.name = `yarn-${id}`;
  tubeMesh.castShadow = true;
  tubeMesh.receiveShadow = true;
  if (!isChain) {
    group.add(tubeMesh);
  }

  // Real interlocking metallic ring-link chain (NEVER a striped barber-pole tube!)
  let chainBuild = null;
  if (isChain) {
    const chainHex = color === '#a8161a' ? '#b8bfc7' : color;
    chainBuild = buildInterlockingChainLinks(curve, thickness, chainHex);
    chainBuild.mesh.name = `chain-${id}`;
    group.add(chainBuild.mesh);
  }

  // Soft projected floating hover-shadow ribbon tracking the cord over cork & intervening papers
  const hoverShadow = createHoverShadowRibbon(spanCurve, thickness, itemBounds, side);
  group.add(hoverShadow.mesh);

  // Mid-span 3D conflict badge tag (`conflictLabel || '≠'`) for style === 'conflict'
  let conflictBadge = null;
  if (isConflict) {
    const badgeCanvas = makeConflictBadgeCanvas(conflictLabel || '≠');
    const badgeTex = makeCanvasTexture(badgeCanvas, { srgb: true, aniso });
    const aspect = badgeCanvas.width / badgeCanvas.height;
    const bh = 0.34;
    const bw = Math.min(1.15, bh * aspect);
    const badgeGeo = new THREE.BoxGeometry(bw, bh, 0.022);
    const badgeFrontMat = new THREE.MeshStandardMaterial({
      map: badgeTex,
      roughness: 0.56,
      metalness: 0.06,
    });
    const badgeEdgeMat = new THREE.MeshStandardMaterial({
      color: '#6e161a',
      roughness: 0.68,
      metalness: 0.12,
    });
    const badgeMesh = new THREE.Mesh(badgeGeo, [
      badgeEdgeMat,
      badgeEdgeMat,
      badgeEdgeMat,
      badgeEdgeMat,
      badgeFrontMat,
      badgeEdgeMat,
    ]);
    const midPt = spanCurve.getPointAt(0.5);
    badgeMesh.position.set(midPt.x, midPt.y, midPt.z + 0.026);
    badgeMesh.castShadow = true;
    badgeMesh.receiveShadow = true;
    badgeMesh.visible = false;
    group.add(badgeMesh);
    conflictBadge = {
      mesh: badgeMesh,
      geo: badgeGeo,
      mats: [badgeFrontMat, badgeEdgeMat],
      tex: badgeTex,
    };
  }

  // Physical severed drooping half-cords when cutAt is specified
  let severedA = null;
  let severedB = null;
  if (Number.isFinite(cutAt)) {
    const sevMat = isChain ? chainBuild.mat : mat;
    severedA = buildSeveredHalfTube(a, b, thickness, sevMat, spanLen);
    severedB = buildSeveredHalfTube(b, a, thickness, sevMat, spanLen);
    group.add(severedA.mesh, severedB.mesh);
  }

  // Optional connection anchor pushpins when endpoint evidence used masking_tape/paperclip/staple
  let auxPin1 = null;
  let auxPin2 = null;
  if (mountPin1) {
    auxPin1 = createPushpin(pinColor, { scale: 0.92 });
    auxPin1.group.position.set(a.x, a.y, a.z - auxPin1.neckLocalZ);
    group.add(auxPin1.group);
  }
  if (mountPin2) {
    auxPin2 = createPushpin(pinColor, { scale: 0.92 });
    auxPin2.group.position.set(b.x, b.y, b.z - auxPin2.neckLocalZ);
    group.add(auxPin2.group);
  }

  const totalIndices = geo.index ? geo.index.count : posAttr.count;
  const spring =
    isRubber && typeof CaseMotion.RubberSnapSpring === 'function'
      ? new CaseMotion.RubberSnapSpring()
      : isRubber
      ? new YarnTensionSpring({ hz: 28, zeta: 0.095 })
      : new YarnTensionSpring();

  const connTiming = {
    drawAt,
    drawDur,
    pin1At,
    wrapAt,
    stretchAt,
    stretchDur,
    pin2At,
    pin2Bounce,
    material,
  };

  // Ring boundaries matching wrap1 (first ~14%), span (~72%), wrap2 (final ~14%)
  const wrap1EndRing = Math.round(tubularSegments * 0.14);
  const spanEndRing = Math.round(tubularSegments * 0.86);

  let wasRested = false;
  let chainWasRested = true;
  let lastProgress = 0;
  let lastSpotlightFactor = 1.0;

  const _tmpM = new THREE.Matrix4();
  const _tmpP = new THREE.Vector3();
  const _scale1 = new THREE.Vector3(1, 1, 1);

  const curvePointAt = (u) => curve.getPoint(THREE.MathUtils.clamp(u, 0, 1));

  const setSpotlight = (factor) => {
    const f = THREE.MathUtils.clamp(factor, 0.2, 1.0);
    if (Math.abs(f - lastSpotlightFactor) < 0.003) return;
    lastSpotlightFactor = f;
    applySpotlightTintToGroup(group, f);
  };

  const update = (time) => {
    const stages = evalConnectionStagesCompat(connTiming, time, spring);

    // Optional aux anchor pins animate on Stage 1 and Stage 4 using evalConnectionStages approaches
    if (auxPin1) {
      const app1 = stages.pin1Approach;
      if (app1) {
        auxPin1.group.visible = Boolean(app1.visible);
        if (auxPin1.group.visible) {
          auxPin1.group.position.set(a.x, a.y + (app1.arcY || 0), a.z - auxPin1.neckLocalZ + (app1.zOffset || 0));
          auxPin1.group.rotation.x = app1.tiltRad || 0;
        }
      } else {
        const p1Start = pin1At ?? drawAt;
        auxPin1.group.visible = time >= p1Start;
        if (auxPin1.group.visible) {
          const app = evalPinApproachCompat(time - p1Start, { bounce: false, mass: 0.4 });
          auxPin1.group.position.set(a.x, a.y + app.yOffset, a.z - auxPin1.neckLocalZ + app.zOffset);
          auxPin1.group.rotation.x = app.tiltX;
        }
      }
    }
    if (auxPin2) {
      const app2 = stages.pin2Approach;
      if (app2) {
        auxPin2.group.visible = Boolean(app2.visible);
        if (auxPin2.group.visible) {
          auxPin2.group.position.set(b.x, b.y + (app2.arcY || 0), b.z - auxPin2.neckLocalZ + (app2.zOffset || 0));
          auxPin2.group.rotation.x = app2.tiltRad || 0;
        }
      } else {
        const p2Start = pin2At ?? drawAt + drawDur;
        auxPin2.group.visible = time >= p2Start;
        if (auxPin2.group.visible) {
          const app = evalPinApproachCompat(time - p2Start, { bounce: Boolean(pin2Bounce), mass: 0.4 });
          auxPin2.group.position.set(b.x, b.y + app.yOffset, b.z - auxPin2.neckLocalZ + app.zOffset);
          auxPin2.group.rotation.x = app.tiltX;
        }
      }
    }

    // Physical cutAt snap into two drooping severed ends
    if (Number.isFinite(cutAt) && time >= cutAt && severedA && severedB) {
      tubeMesh.visible = false;
      if (chainBuild) chainBuild.mesh.visible = false;
      hoverShadow.mesh.visible = false;
      if (conflictBadge) conflictBadge.mesh.visible = false;
      severedA.mesh.visible = true;
      severedB.mesh.visible = true;
      const dtCut = Math.max(0, time - cutAt);
      severedA.updateSevered(dtCut);
      severedB.updateSevered(dtCut);
      lastProgress = 1;
      return 1;
    } else if (severedA && severedB) {
      severedA.mesh.visible = false;
      severedB.mesh.visible = false;
    }

    if (stages.wrap1P <= 0.001 && stages.stretchP <= 0.001 && stages.wrap2P <= 0.001) {
      tubeMesh.visible = false;
      if (chainBuild) chainBuild.mesh.visible = false;
      hoverShadow.mesh.visible = false;
      if (conflictBadge) conflictBadge.mesh.visible = false;
      geo.setDrawRange(0, 0);
      lastProgress = 0;
      return 0;
    }

    let ringsShown = 0;
    if (stages.stretchP <= 0.001) {
      ringsShown = Math.max(1, Math.round(wrap1EndRing * stages.wrap1P));
    } else if (stages.wrap2P <= 0.001) {
      ringsShown = wrap1EndRing + Math.round((spanEndRing - wrap1EndRing) * stages.stretchP);
    } else {
      ringsShown = spanEndRing + Math.round((tubularSegments - spanEndRing) * stages.wrap2P);
    }
    const normProg = ringsShown / tubularSegments;

    // Hover shadow ribbon tracks span stretchP
    if (stages.stretchP > 0.01) {
      hoverShadow.mesh.visible = true;
      const shSegs = Math.max(1, Math.round(hoverShadow.segs * stages.stretchP));
      hoverShadow.geo.setDrawRange(0, Math.min(hoverShadow.totalIndices, shSegs * 6));
    } else {
      hoverShadow.mesh.visible = false;
    }

    // Conflict badge pops in smoothly as the tension cord crosses midpoint
    if (conflictBadge) {
      if (stages.stretchP >= 0.50) {
        conflictBadge.mesh.visible = true;
        const bp = smootherstep(0.50, 0.72, stages.stretchP);
        conflictBadge.mesh.scale.setScalar(Math.max(0.01, bp));
      } else {
        conflictBadge.mesh.visible = false;
      }
    }

    const amp = stages.vibAmp || 0;

    if (isChain && chainBuild) {
      chainBuild.mesh.visible = true;
      const linksShown = Math.max(1, Math.min(chainBuild.count, Math.round(chainBuild.count * normProg)));
      chainBuild.mesh.count = linksShown;
      if (Math.abs(amp) > 1e-5) {
        for (let i = 0; i < linksShown; i++) {
          const u = chainBuild.uList[i];
          const collarFade = smoothClamp(u, 0.14, 0.24) * (1 - smoothClamp(u, 0.76, 0.86));
          const disp = Math.sin(Math.PI * u) * collarFade * amp * 0.75;
          _tmpP.copy(chainBuild.restPos[i]).addScaledVector(vibAxis, disp);
          _tmpM.compose(_tmpP, chainBuild.restQuat[i], _scale1);
          chainBuild.mesh.setMatrixAt(i, _tmpM);
        }
        chainBuild.mesh.instanceMatrix.needsUpdate = true;
        chainWasRested = false;
      } else if (!chainWasRested) {
        for (let i = 0; i < chainBuild.count; i++) {
          _tmpM.compose(chainBuild.restPos[i], chainBuild.restQuat[i], _scale1);
          chainBuild.mesh.setMatrixAt(i, _tmpM);
        }
        chainBuild.mesh.instanceMatrix.needsUpdate = true;
        chainWasRested = true;
      }
    } else {
      tubeMesh.visible = true;
      const idxCount = Math.min(totalIndices, Math.max(1, ringsShown) * radialSegments * 6);
      geo.setDrawRange(0, idxCount);

      // Stage 4 damped transverse oscillation (YarnTensionSpring or snappy RubberSnapSpring)
      if (Math.abs(amp) > 1e-5) {
        const scaledAmp = isRubber ? amp * 1.15 : amp;
        for (let r = 0; r <= tubularSegments; r++) {
          const u = r / tubularSegments;
          const collarFade = smoothClamp(u, 0.14, 0.24) * (1 - smoothClamp(u, 0.76, 0.86));
          const disp = Math.sin(Math.PI * u) * collarFade * scaledAmp;
          for (let j = 0; j < ringStride; j++) {
            const vi = (r * ringStride + j) * 3;
            posAttr.array[vi] = restPos[vi] + vibAxis.x * disp;
            posAttr.array[vi + 1] = restPos[vi + 1] + vibAxis.y * disp;
            posAttr.array[vi + 2] = restPos[vi + 2] + vibAxis.z * disp;
          }
        }
        posAttr.needsUpdate = true;
        wasRested = false;
      } else if (!wasRested) {
        posAttr.array.set(restPos);
        posAttr.needsUpdate = true;
        wasRested = true;
      }
    }

    lastProgress = normProg;
    return lastProgress;
  };

  return {
    id,
    mesh: group,
    tubeMesh,
    chainMesh: chainBuild?.mesh ?? null,
    hoverShadowMesh: hoverShadow.mesh,
    conflictBadgeMesh: conflictBadge?.mesh ?? null,
    curve,
    spring,
    material,
    style,
    get progress() {
      return Math.max(0, lastProgress);
    },
    curvePointAt,
    setSpotlight,
    update,
    dispose() {
      geo.dispose();
      mat.dispose();
      mapTex?.dispose();
      bumpTex?.dispose();
      chainBuild?.geo.dispose();
      chainBuild?.mat.dispose();
      hoverShadow.geo.dispose();
      hoverShadow.mat.dispose();
      if (conflictBadge) {
        conflictBadge.geo.dispose();
        conflictBadge.tex.dispose();
        for (const m of conflictBadge.mats) m.dispose();
      }
      severedA?.geo.dispose();
      severedB?.geo.dispose();
      auxPin1?.dispose();
      auxPin2?.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// 10. CasePost: Multi-Pass HalfFloatType MSAA Post-Processing Pipeline
//     (Border-Safe SSAO Edge Fade + Clamped Chromatic Aberration <= 1.1 px)
// ---------------------------------------------------------------------------

export const CASE_POST_DEFAULTS = Object.freeze({
  focusBand: 0.42,
  ramp: 0.85,
  maxBlur: 15,
  nearGain: 2.25,
  farGain: 1.05,
  taps: 40,
  bloom: 0.30,
  aperture: 1.0,
  ao: 0.85,
  aoRadius: 0.42,
  aoBias: 0.018,
  aoTint: '#2b1b10',
  exposure: 0.98,
  contrast: 1.10,
  saturation: 0.94,
  tint: [1.03, 0.99, 0.95],
  shadowTint: '#162028',
  shadowLift: 0.032,
  vignette: 0.34,
  vignetteColor: '#070a0d',
  grain: 0.007,
  grainSize: 1.6,
  chroma: 0.42,
  sharpen: 0.28,
});

const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const POST_COMMON = /* glsl */ `
#include <packing>
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform float uNear;
uniform float uFar;
uniform vec3 uDof;  // focusViewZ, focusBand, ramp
uniform vec3 uDof2; // maxBlurPx, nearGain, farGain
varying vec2 vUv;

float rawDepth( vec2 uv ) {
  return textureLod( tDepth, clamp( uv, vec2( 0.0005 ), vec2( 0.9995 ) ), 0.0 ).r;
}
float viewDepth( vec2 uv ) {
  return -perspectiveDepthToViewZ( rawDepth( uv ), uNear, uFar );
}
float coc( vec2 uv ) {
  float z = viewDepth( uv );
  float rel = ( z - uDof.x ) / max( 0.25, uDof.x );
  float a = clamp( ( abs( rel ) - uDof.y * 0.5 ) / max( 0.02, uDof.z ), 0.0, 1.0 );
  a = a * a * ( 3.0 - 2.0 * a ) * 0.45 + a * 0.55;
  float gain = rel < 0.0 ? uDof2.y : uDof2.z;
  return min( a * gain, 1.0 ) * uDof2.x;
}
float hash12( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}
float ign( vec2 p ) {
  return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) );
}
`;

const DOF_PASS_FRAG =
  POST_COMMON +
  /* glsl */ `
uniform float uBloom;
void main() {
  vec2 texel = 1.0 / uRes;
  vec3 base = textureLod( tColor, vUv, 0.0 ).rgb;
  float c = coc( vUv );
  if ( c < 0.55 ) {
    gl_FragColor = vec4( base, 1.0 );
    return;
  }
  float phi = hash12( gl_FragCoord.xy ) * 6.2831853;
  vec3 acc = base;
  float wsum = 1.0;
  for ( int i = 0; i < TAPS; i ++ ) {
    float tr = pow( ( float( i ) + 0.5 ) / float( TAPS ), 0.72 );
    float theta = float( i ) * 2.39996323 + phi;
    vec2 offset = vec2( cos( theta ), sin( theta ) ) * tr * c;
    vec2 suv = clamp( vUv + offset * texel, vec2( 0.001 ), vec2( 0.999 ) );
    float d = length( offset );
    float sCoc = coc( suv );
    float w = smoothstep( d - 1.1, d + 1.1, max( sCoc, c * 0.75 ) ) * pow( tr, 0.6667 );
    vec3 s = min( textureLod( tColor, suv, 0.0 ).rgb, vec3( 18.0 ) );
    float luma = dot( s, vec3( 0.2126, 0.7152, 0.0722 ) );
    w *= 1.0 + uBloom * smoothstep( 0.85, 3.5, luma ) * 2.5;
    acc += s * w;
    wsum += w;
  }
  gl_FragColor = vec4( acc / wsum, 1.0 );
}
`;

const SSAO_PASS_FRAG =
  POST_COMMON +
  /* glsl */ `
uniform mat4 uInvProj;
uniform vec2 uProjXY;
uniform vec3 uAo;      // strength, worldRadius, bias
uniform vec3 uAoTint;

vec3 viewAt( vec2 uv ) {
  vec2 cuv = clamp( uv, vec2( 0.0005 ), vec2( 0.9995 ) );
  vec4 v = uInvProj * vec4( cuv * 2.0 - 1.0, rawDepth( cuv ) * 2.0 - 1.0, 1.0 );
  return v.xyz / v.w;
}

void main() {
  vec3 col = textureLod( tColor, vUv, 0.0 ).rgb;
  if ( uAo.x <= 0.001 ) {
    gl_FragColor = vec4( col, 1.0 );
    return;
  }
  // Smoothly fade SSAO to 1.0 within 2.5% of all 4 screen borders to eliminate border seams
  float edgeDist = min( min( vUv.x, 1.0 - vUv.x ), min( vUv.y, 1.0 - vUv.y ) );
  float edgeFade = smoothstep( 0.0, 0.025, edgeDist );
  if ( edgeFade <= 0.001 ) {
    gl_FragColor = vec4( col, 1.0 );
    return;
  }
  float c = coc( vUv );
  float blurFade = smoothstep( 2.0, 8.0, c );
  if ( blurFade >= 0.99 ) {
    gl_FragColor = vec4( col, 1.0 );
    return;
  }
  vec2 texel = 1.0 / uRes;
  vec3 P = viewAt( vUv );
  if ( -P.z > uFar * 0.9 ) {
    gl_FragColor = vec4( col, 1.0 );
    return;
  }
  vec3 pr = viewAt( vUv + vec2( texel.x, 0.0 ) );
  vec3 pl = viewAt( vUv - vec2( texel.x, 0.0 ) );
  vec3 pu = viewAt( vUv + vec2( 0.0, texel.y ) );
  vec3 pd = viewAt( vUv - vec2( 0.0, texel.y ) );
  vec3 dx = abs( pr.z - P.z ) < abs( P.z - pl.z ) ? pr - P : P - pl;
  vec3 dy = abs( pu.z - P.z ) < abs( P.z - pd.z ) ? pu - P : P - pd;
  vec3 N = normalize( cross( dx, dy ) );

  float R = uAo.y;
  vec2 rUv = R * uProjXY / ( 2.0 * max( -P.z, 1e-3 ) );
  float phi = ign( gl_FragCoord.xy * 1.37 ) * 6.2831853;
  float occ = 0.0;
  for ( int i = 0; i < 12; i ++ ) {
    float r = sqrt( ( float( i ) + 0.5 ) / 12.0 );
    float t = float( i ) * 2.39996323 + phi;
    vec2 suv = vUv + vec2( cos( t ), sin( t ) ) * r * rUv;
    if ( suv.x < 0.002 || suv.x > 0.998 || suv.y < 0.002 || suv.y > 0.998 ) continue;
    vec3 v = viewAt( suv ) - P;
    float dv = dot( v, v );
    float fall = clamp( 1.0 - dv / ( R * R ), 0.0, 1.0 );
    occ += min( max( dot( v, N ) - uAo.z, 0.0 ) / ( dv + 1e-4 ) * R, 1.6 ) * fall;
  }
  float vis = clamp( 1.0 - uAo.x * occ / 12.0, 0.0, 1.0 );
  vis = mix( 1.0, vis, edgeFade );
  col *= mix( uAoTint, vec3( 1.0 ), mix( vis, 1.0, blurFade ) );
  gl_FragColor = vec4( col, 1.0 );
}
`;

const GRADE_PASS_FRAG =
  POST_COMMON +
  /* glsl */ `
uniform sampler2D tSharp;
uniform sampler2D tHud;
uniform float uHasHud;
uniform vec4 uGrade;   // exposure, contrast, saturation, shadowLift
uniform vec3 uTint;
uniform vec3 uShadowTint;
uniform vec4 uLens;    // vignette, grain, grainPx, chromaPx
uniform vec3 uVignetteColor;
uniform float uTime;
uniform float uSharpen;

vec3 aces( vec3 x ) {
  return clamp( ( x * ( 2.51 * x + 0.03 ) ) / ( x * ( 2.43 * x + 0.59 ) + 0.14 ), 0.0, 1.0 );
}
vec3 toSRGB( vec3 c ) {
  c = max( c, 0.0 );
  return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
}
float luma( vec3 c ) {
  return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
}

void main() {
  vec2 texel = 1.0 / uRes;
  vec2 d = vUv - 0.5;
  float c = coc( vUv );

  // Subtle lateral chromatic aberration strictly clamped <= 1.1 px and smoothly faded at borders
  float borderDist = min( min( vUv.x, 1.0 - vUv.x ), min( vUv.y, 1.0 - vUv.y ) );
  float caEdgeFade = smoothstep( 0.0, 0.025, borderDist );
  vec2 caPx = d * dot( d, d ) * 4.0 * min( uLens.w, 1.1 );
  float caLen = length( caPx );
  if ( caLen > 1.1 ) caPx *= 1.1 / caLen;
  vec2 ca = caPx * caEdgeFade * texel;

  vec3 col = vec3(
    texture2D( tColor, clamp( vUv + ca, 0.0005, 0.9995 ) ).r,
    texture2D( tColor, vUv ).g,
    texture2D( tColor, clamp( vUv - ca, 0.0005, 0.9995 ) ).b
  );

  // Smooth creamy bokeh gather blend
  if ( c > 2.0 ) {
    float rr = min( c * 0.18, 3.0 );
    vec3 sm = col;
    for ( int k = 0; k < 6; k ++ ) {
      float a = float( k ) * 1.0471976 + 0.5;
      sm += texture2D( tColor, clamp( vUv + vec2( cos( a ), sin( a ) ) * rr * texel, 0.001, 0.999 ) ).rgb;
    }
    col = mix( col, sm / 7.0, smoothstep( 2.0, 5.0, c ) );
  }

  // In-focus sharpen for crisp documentary typography & newsprint halftone
  if ( c < 0.7 && uSharpen > 0.0 ) {
    vec3 n =
      texture2D( tSharp, clamp( vUv + vec2( texel.x, 0.0 ), 0.001, 0.999 ) ).rgb +
      texture2D( tSharp, clamp( vUv - vec2( texel.x, 0.0 ), 0.001, 0.999 ) ).rgb +
      texture2D( tSharp, clamp( vUv + vec2( 0.0, texel.y ), 0.001, 0.999 ) ).rgb +
      texture2D( tSharp, clamp( vUv - vec2( 0.0, texel.y ), 0.001, 0.999 ) ).rgb;
    col += clamp( ( col - n * 0.25 ) * uSharpen, -0.22, 0.22 ) * ( 1.0 - c / 0.7 ) * caEdgeFade;
  }

  // ACES Filmic -> saturation -> sRGB -> contrast -> mood shadow-tint lift
  col = aces( col * uGrade.x * uTint );
  float l = luma( col );
  col = max( mix( vec3( l ), col, uGrade.z ), 0.0 );
  col = toSRGB( col );
  col = max( ( col - 0.42 ) * uGrade.y + 0.42, 0.0 );
  vec3 shadowFloor = max( uShadowTint * 0.95, vec3( 0.018 ) ) * ( uGrade.w / 0.035 );
  col = max( col, shadowFloor * 0.52 );
  col += uShadowTint * uGrade.w * 1.45 * ( 1.0 - smoothstep( 0.0, 0.45, l ) );

  // Spotlight vignette
  float vg = smoothstep( 0.36, 1.05, length( d * vec2( 1.0, 0.9 ) ) * 1.1 );
  col = mix( col, max( uVignetteColor, shadowFloor * 0.45 ), vg * uLens.x * 0.62 );

  // Subtle deterministic Kodak 35mm film grain suppressed inside heavy bokeh
  vec2 gp = floor( gl_FragCoord.xy / max( 1.0, uLens.z ) );
  float nz = hash12( gp + floor( uTime * 60.0 ) * 17.0 ) - 0.5;
  float blurSuppress = 1.0 - smoothstep( 1.2, 4.5, c );
  col += nz * uLens.y * ( 0.35 + 1.25 * sqrt( max( l, 0.0 ) ) * ( 1.0 - 0.55 * l ) ) * blurSuppress;

  col = clamp( col, 0.0, 1.0 );

  // Crisp WebGL documentary title overlay (unblurred & ungraded, captured natively by WebCodecs)
  if ( uHasHud > 0.5 ) {
    vec4 hud = texture2D( tHud, vUv );
    col = mix( col, hud.rgb, hud.a );
  }

  gl_FragColor = vec4( col, 1.0 );
}
`;

const DOF_DEBUG_FRAG =
  POST_COMMON +
  /* glsl */ `
void main() {
  float c = coc( vUv ) / max( uDof2.x, 1.0 );
  float rel = viewDepth( vUv ) - uDof.x;
  vec3 base = texture2D( tColor, vUv ).rgb * 0.28;
  vec3 overlay = vec3( rel > 0.0 ? c : 0.0, rel < 0.0 ? c : 0.0, 0.0 );
  gl_FragColor = vec4( clamp( base + overlay, 0.0, 1.0 ), 1.0 );
}
`;

function hexDisplayVec3(hex) {
  const c = new THREE.Color(hex);
  c.convertLinearToSRGB();
  return new THREE.Vector3(c.r, c.g, c.b);
}

function hexLinearVec3(hex) {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
}

/**
 * Multi-pass HalfFloatType MSAA post-processing pipeline:
 * 1) View-depth Bokeh DoF + highlight bloom
 * 2) Border-safe mood-tinted Contact SSAO
 * 3) Documentary ACES Grade + clamped CA (<= 1.1 px) + vignette + subtle 35mm grain + crisp WebGL HUD
 */
export class CasePost {
  constructor(renderer, scene, camera, opts = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.o = { ...CASE_POST_DEFAULTS, ...opts };
    this.focus = new THREE.Vector3(0, 0, 0);
    this.focusDist = null;
    this.aperture = 1.0;
    this.magnify = 1.0;
    this.bandScale = 1.0;
    this.view = 0;
    this.hudTexture = null;

    renderer.toneMapping = THREE.NoToneMapping;

    const rtOpts = {
      type: THREE.HalfFloatType,
      colorSpace: THREE.LinearSRGBColorSpace,
    };
    this.rtScene = new THREE.WebGLRenderTarget(2, 2, { ...rtOpts, samples: 4 });
    this.rtScene.depthTexture = new THREE.DepthTexture(2, 2);
    this.rtDof = new THREE.WebGLRenderTarget(2, 2, rtOpts);
    this.rtAo = new THREE.WebGLRenderTarget(2, 2, rtOpts);

    const shared = {
      tDepth: { value: this.rtScene.depthTexture },
      uRes: { value: new THREE.Vector2(2, 2) },
      uNear: { value: camera.near },
      uFar: { value: camera.far },
      uDof: { value: new THREE.Vector3(6, this.o.focusBand, this.o.ramp) },
      uDof2: { value: new THREE.Vector3(this.o.maxBlur, this.o.nearGain, this.o.farGain) },
    };

    this.dof = new THREE.ShaderMaterial({
      defines: { TAPS: this.o.taps },
      vertexShader: POST_VERT,
      fragmentShader: DOF_PASS_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...shared,
        tColor: { value: this.rtScene.texture },
        uBloom: { value: this.o.bloom },
      },
    });

    this.ssao = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: SSAO_PASS_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...shared,
        tColor: { value: this.rtDof.texture },
        uInvProj: { value: new THREE.Matrix4() },
        uProjXY: { value: new THREE.Vector2(1, 1) },
        uAo: { value: new THREE.Vector3(this.o.ao, this.o.aoRadius, this.o.aoBias) },
        uAoTint: { value: new THREE.Vector3() },
      },
    });

    this.grade = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: GRADE_PASS_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...shared,
        tColor: { value: this.rtAo.texture },
        tSharp: { value: this.rtScene.texture },
        tHud: { value: null },
        uHasHud: { value: 0 },
        uGrade: { value: new THREE.Vector4() },
        uTint: { value: new THREE.Vector3() },
        uShadowTint: { value: new THREE.Vector3() },
        uLens: { value: new THREE.Vector4() },
        uVignetteColor: { value: new THREE.Vector3() },
        uTime: { value: 0 },
        uSharpen: { value: this.o.sharpen },
      },
    });

    this.debug = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: DOF_DEBUG_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...shared,
        tColor: { value: this.rtScene.texture },
      },
    });

    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.dof);
    this.quad.frustumCulled = false;

    this._v = new THREE.Vector3();
    this._sz = new THREE.Vector2();
    this.S = 1080;

    this.apply();
    renderer.getSize(this._sz);
    if (this._sz.x > 0 && this._sz.y > 0) this.setSize(this._sz.x, this._sz.y);
  }

  setHudTexture(tex) {
    this.hudTexture = tex || null;
    this.grade.uniforms.tHud.value = this.hudTexture;
    this.grade.uniforms.uHasHud.value = this.hudTexture ? 1 : 0;
  }

  apply() {
    const o = this.o;
    this.dof.uniforms.uBloom.value = o.bloom ?? 0.30;
    this.ssao.uniforms.uAo.value.set(o.ao ?? 0.85, o.aoRadius ?? 0.42, o.aoBias ?? 0.018);
    this.ssao.uniforms.uAoTint.value.copy(hexLinearVec3(o.aoTint ?? '#2b1b10'));

    const g = this.grade.uniforms;
    g.uGrade.value.set(o.exposure ?? 0.98, o.contrast ?? 1.10, o.saturation ?? 0.94, o.shadowLift ?? 0.032);
    const tint = o.tint ?? [1.03, 0.99, 0.95];
    if (typeof tint === 'string') {
      g.uTint.value.copy(hexLinearVec3(tint));
    } else {
      g.uTint.value.set(tint[0], tint[1], tint[2]);
    }
    g.uShadowTint.value.copy(hexDisplayVec3(o.shadowTint ?? '#162028'));
    g.uVignetteColor.value.copy(hexDisplayVec3(o.vignetteColor ?? '#070a0d'));
    g.uSharpen.value = o.sharpen ?? 0.28;
  }

  setSize(w, h) {
    const pr = this.renderer.getPixelRatio();
    const W = Math.max(2, Math.round(w * pr));
    const H = Math.max(2, Math.round(h * pr));
    this.rtScene.setSize(W, H);
    this.rtDof.setSize(W, H);
    this.rtAo.setSize(W, H);
    for (const mat of [this.dof, this.ssao, this.grade, this.debug]) {
      mat.uniforms.uRes.value.set(W, H);
    }
    this.S = Math.min(W, H);
    const taps = Math.round(this.o.taps * Math.min(2.2, Math.max(1, this.S / 1080)));
    if (this.dof.defines.TAPS !== taps) {
      this.dof.defines.TAPS = taps;
      this.dof.needsUpdate = true;
    }
  }

  render(time = 0) {
    const { renderer, scene, camera, o } = this;
    const k = ((this.S || 1080) / 1080) * (this.magnify ?? 1);
    const bs = this.bandScale ?? 1;
    const ap = Math.max(0, this.aperture ?? o.aperture ?? 1.0);

    camera.updateMatrixWorld();
    const computedFocusZ = Math.max(0.1, -this._v.copy(this.focus).applyMatrix4(camera.matrixWorldInverse).z);
    const focusZ = Number.isFinite(this.focusDist) && this.focusDist > 0.1 ? this.focusDist : computedFocusZ;

    for (const mat of [this.dof, this.ssao, this.grade, this.debug]) {
      mat.uniforms.uNear.value = camera.near;
      mat.uniforms.uFar.value = camera.far;
      mat.uniforms.uDof.value.set(focusZ, o.focusBand * bs, Math.max(0.02, o.ramp * bs));
      mat.uniforms.uDof2.value.set(o.maxBlur * k * ap, o.nearGain, o.farGain);
    }

    this.ssao.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
    this.ssao.uniforms.uProjXY.value.set(
      camera.projectionMatrix.elements[0],
      camera.projectionMatrix.elements[5]
    );

    const g = this.grade.uniforms;
    const rawChroma =
      (o.chroma ?? 0.42) < 0.05 ? (o.chroma ?? 0.0012) * (this.S || 1080) * 0.45 : (o.chroma ?? 0.42) * k;
    const chromaPx = Math.min(1.1, Math.max(0, rawChroma));
    g.uLens.value.set(o.vignette, o.grain, (o.grainSize ?? 1.6) * Math.max(1, k), chromaPx);
    g.uTime.value = time;

    // 1. Render 3D scene into MSAA HalfFloatTarget
    renderer.setRenderTarget(this.rtScene);
    renderer.render(scene, camera);

    if (this.view === 1) {
      this.quad.material = this.debug;
      renderer.setRenderTarget(null);
      renderer.render(this.quad, this.quadCam);
      return;
    }

    // 2. Bokeh DoF pass
    this.quad.material = this.dof;
    renderer.setRenderTarget(this.rtDof);
    renderer.render(this.quad, this.quadCam);

    // 3. Border-safe mood-tinted Contact SSAO pass
    this.quad.material = this.ssao;
    renderer.setRenderTarget(this.rtAo);
    renderer.render(this.quad, this.quadCam);

    // 4. Documentary Grade + crisp WebGL title HUD pass
    this.quad.material = this.grade;
    renderer.setRenderTarget(null);
    renderer.render(this.quad, this.quadCam);
  }

  dispose() {
    this.rtScene.depthTexture?.dispose();
    this.rtScene.dispose();
    this.rtDof.dispose();
    this.rtAo.dispose();
    this.dof.dispose();
    this.ssao.dispose();
    this.grade.dispose();
    this.debug.dispose();
    this.quad.geometry.dispose();
  }
}
