/**
 * CaseFile v3.0 Organic Foley & Room-Acoustic Audio Engine (Pure Float32 DSP + Live Web Audio)
 *
 * Features:
 * - Round-robin micro-varied organic procedural foley (pitch +/-6%, speed +/-8%, gain +/-1.5 dB)
 *   for all 30 locked contract FOLEY_KINDS plus extended v2/v3 physical classes & aliases
 *   (warm pink/brown noise, <= 5.5 kHz low-pass shelving, finger/paper thump body, and wood/cork/
 *   cardboard/plastic/metal modal resonances — zero harsh synthetic static).
 * - Fast deterministic pure-Float32 Detective Room Impulse Response & Convolution Engine
 *   (`buildRoomIR` + `applyRoomReverb`): 9 physically spaced early wall/desk/ceiling reflections
 *   (4–42 ms, stereo-decorrelated L/R) + warm low-pass-damped short wood/plaster tail (~0.32s RT60,
 *   rolled off above 3.2 kHz), convolved cleanly via exact Radix-2 FFT overlap-add.
 * - 3D stereo panning mapped from board X ([-8, 8] -> [-0.65, 0.65]) with dynamic pan sweep on
 *   'string_stretch', 'rubber_band_snap'/'rubber_snap', 'twine_pull', and 'chain_rattle', plus
 *   distance-scaled detective room wet mix (14–28%).
 * - Procedural room tones ('lamp_hum', 'tape_hiss', 'night_office', 'distant_rain', 'clock_tick', 'none').
 * - Diegetic archive audio filters ('telephone', 'cassette', 'police_radio').
 * - Pure Float32 offline mixing + 16-bit PCM WAV encoder (works identically in Node.js and browsers).
 */

import { FOLEY_KINDS as CONTRACT_FOLEY_KINDS } from './case-contract.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** Re-exported 30 locked CaseFile foley classes from case-contract.js (unchanged for contract compatibility). */
export const FOLEY_KINDS = CONTRACT_FOLEY_KINDS;

/** Convenience aliases mapping common naming variants to canonical foley classes. */
export const FOLEY_ALIASES = Object.freeze({
  pin_slam: 'pin_tack',
  grease_pencil: 'wax_pencil',
  black_marker: 'marker_stroke',
  pen_write: 'pen_scratch',
  string_wrap: 'pin_wrap',
  rubber_snap: 'rubber_band_snap',
  evidence_bag: 'plastic_bag_crinkle',
  stapler_click: 'staple_click',
  paperclip_slide: 'paperclip_snap',
  dossier_flip: 'page_flip',
  page_turn: 'page_flip',
  cord_cut: 'string_cut',
  scissors_snip: 'string_cut',
  pin_pull: 'unpin_pull',
  pin_remove: 'unpin_pull',
  tape_deck: 'cassette_click',
  cassette_insert: 'cassette_click',
});

/** Extended specialized physical foley names supported alongside the 30 contract FOLEY_KINDS. */
export const EXTENDED_FOLEY_KINDS = Object.freeze([
  'folder_heavy_drop',
  'paper_thin_slide',
  'newsprint_tear',
  'paper_crumple',
  'postit_peel',
  'shutter_flash',
  'typewriter_bell',
  'page_flip',
  'string_cut',
  'unpin_pull',
  'cassette_click',
]);

const DYNAMIC_PAN_KINDS = new Set([
  'string_stretch',
  'rubber_band_snap',
  'twine_pull',
  'chain_rattle',
]);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(...parts) {
  let h = 0x811c9dc5;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
  }
  return h >>> 0;
}

export function noiseGen(seed) {
  let s = (seed | 0) || 0x2545f491;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s | 0) / 2147483648;
  };
}

/** Organic pink noise shaper (Paul Kellet 3-pole approximation) for natural acoustic warmth. */
function makePinkNoise(white) {
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  return () => {
    const w = white();
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    return (b0 + b1 + b2 + w * 0.1848) * 0.28;
  };
}

/** Smooth leaky-integrator brown noise shaper for warm air displacement and paper/finger body. */
function makeBrownNoise(white) {
  let acc = 0;
  return () => {
    acc = acc * 0.968 + white() * 0.145;
    return clamp(acc * 1.35, -1, 1);
  };
}

/** RBJ biquad filter ('lp' | 'hp' | 'bp'). */
export class Biquad {
  constructor(type, f, q, sr) {
    const w0 = (2 * Math.PI * clamp(f, 20, sr * 0.45)) / sr;
    const cs = Math.cos(w0);
    const al = Math.sin(w0) / (2 * Math.max(0.1, q));
    const a0 = 1 + al;
    let b0;
    let b1;
    let b2;
    if (type === 'lp') {
      b0 = (1 - cs) / 2;
      b1 = 1 - cs;
      b2 = b0;
    } else if (type === 'hp') {
      b0 = (1 + cs) / 2;
      b1 = -(1 + cs);
      b2 = b0;
    } else {
      b0 = al;
      b1 = 0;
      b2 = -al;
    }
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = (-2 * cs) / a0;
    this.a2 = (1 - al) / a0;
    this.x1 = 0;
    this.x2 = 0;
    this.y1 = 0;
    this.y2 = 0;
  }

  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/** Enveloped noise crackle grain with soft organic onset. */
export function grain(buf, sr, noise, t, amp, tau) {
  const i0 = Math.floor(t * sr);
  const n = buf.length;
  if (i0 < 0 || i0 + 4 >= n) return;
  const d = Math.exp(-1 / Math.max(1, tau * sr));
  const end = Math.min(n, i0 + Math.ceil(tau * sr * 5.5) + 4);
  let e = amp;
  for (let i = i0, j = 0; i < end; i++, j++) {
    const fade = j === 0 ? 0.15 : j === 1 ? 0.5 : j === 2 ? 0.85 : 1;
    buf[i] += noise() * e * fade;
    e *= d;
  }
}

/** Add a damped physical modal burst (wood, cork, metal, brass) into buf at start time t0. */
function addModalHit(buf, sr, t0, modes) {
  const i0 = Math.floor(t0 * sr);
  const n = buf.length;
  if (i0 < 0 || i0 >= n) return;
  for (let m = 0; m < modes.length; m++) {
    const [freq, amp, tau, phase = 0] = modes[m];
    if (freq > sr * 0.44 || amp === 0) continue;
    const len = Math.min(n - i0, Math.ceil(tau * sr * 6.0) + 4);
    const w = (2 * Math.PI * freq) / sr;
    const dec = Math.exp(-1 / Math.max(1, tau * sr));
    let env = amp;
    for (let j = 0; j < len; j++) {
      const att = j < 8 ? j / 8 : 1;
      buf[i0 + j] += Math.sin(w * j + phase) * env * att;
      env *= dec;
    }
  }
}

/** Smooth attack/tail fade, gentle warm saturation, and peak normalization (~0.90 peak). */
export function finish(out, sr, { attack = 0.002, tailFrom = 0.8, peakTarget = 0.9 } = {}) {
  const n = out.length;
  const na = Math.max(1, Math.round(attack * sr));
  for (let i = 0; i < na && i < n; i++) {
    const u = i / na;
    out[i] *= u * u * (3 - 2 * u);
  }
  const f0 = Math.floor(tailFrom * n);
  const nf = Math.max(1, n - f0);
  for (let i = f0; i < n; i++) {
    const u = 1 - (i - f0) / nf;
    out[i] *= u * u * (3 - 2 * u);
  }
  // Remove any tiny DC offset for clean click-free mixing
  let mean = 0;
  for (let i = 0; i < n; i++) {
    const v = Number.isFinite(out[i]) ? out[i] : 0;
    out[i] = v;
    mean += v;
  }
  mean /= Math.max(1, n);
  let peak = 1e-9;
  for (let i = 0; i < n; i++) {
    const v = out[i] - mean;
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  const g = peakTarget / peak;
  for (let i = 0; i < n; i++) {
    out[i] = Math.tanh(out[i] * g * 1.04);
  }
  return out;
}

/** Map corkboard world X [-8, 8] into restrained documentary stereo pan [-0.65, 0.65]. */
export function boardXToPan(x, boardWidth = 16) {
  const half = Math.max(0.5, boardWidth / 2);
  return clamp((x / half) * 0.65, -0.65, 0.65);
}

/** Compute round-robin micro-variation factors (pitch +/-6%, speed +/-8%, gain +/-1.5 dB). */
function roundRobinVariation(kind, seed, rrIndex = 0) {
  const r = mulberry32(hashSeed(kind, seed, rrIndex));
  const rrOffsets = [-0.85, 0.45, -0.25, 0.85];
  const slot = rrOffsets[Math.abs(rrIndex) % rrOffsets.length];
  const pitchMix = clamp(slot * 0.65 + (r() * 2 - 1) * 0.35, -1, 1);
  const speedMix = clamp(-slot * 0.55 + (r() * 2 - 1) * 0.45, -1, 1);
  const gainDb = clamp((r() * 2 - 1) * 1.5, -1.5, 1.5);
  return {
    pitchScale: 1 + pitchMix * 0.06,
    speedScale: 1 + speedMix * 0.08,
    gainScale: Math.pow(10, gainDb / 20),
    rng: r,
  };
}

/** Resolve convenience aliases to their canonical foley class name. */
export function normalizeFoleyKind(kind) {
  if (typeof kind !== 'string') return 'paper_rustle';
  return Object.prototype.hasOwnProperty.call(FOLEY_ALIASES, kind) ? FOLEY_ALIASES[kind] : kind;
}

/**
 * Synthesize one micro-varied organic documentary foley buffer (mono Float32Array).
 * Covers all 30 locked FOLEY_KINDS, extended v2 classes, and aliases with warm physical DSP.
 */
export function synthFoley(kind, { seed = 407, sr = 48000, duration = null, distance = 0, rrIndex = 0 } = {}) {
  const k = normalizeFoleyKind(kind);
  const { pitchScale, speedScale, gainScale, rng } = roundRobinVariation(k, seed, rrIndex);
  const white = noiseGen((rng() * 4294967296) | 0);
  const pink = makePinkNoise(white);
  const brown = makeBrownNoise(white);
  const airCut = clamp(1 - distance * 0.038, 0.45, 1.0);
  const p = pitchScale;

  let buf;
  let baseLevel = 0.52;

  switch (k) {
    case 'pin_tack': {
      const dur = 0.092 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bpHead = new Biquad('bp', 2450 * p * airCut, 1.7, sr);
      const bpCork = new Biquad('bp', 1180 * p * airCut, 1.1, sr);
      const lpWarm = new Biquad('lp', 4200 * airCut, 0.7, sr);
      const tmp = new Float32Array(n);
      grain(tmp, sr, pink, 0.0005, 0.95, 0.0022);
      grain(tmp, sr, pink, 0.0035, 0.45, 0.0055);
      addModalHit(buf, sr, 0.001, [
        [124 * p, 0.62, 0.017, 0],
        [208 * p, 0.34, 0.011, 0.5],
        [490 * p, 0.14, 0.006, 1.2],
      ]);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const click = bpHead.run(tmp[i]) * 1.15;
        const crunch = bpCork.run(pink() * Math.exp(-t / 0.012)) * 0.62;
        buf[i] = lpWarm.run(buf[i] + click + crunch);
      }
      finish(buf, sr, { attack: 0.0008, tailFrom: 0.66 });
      baseLevel = 0.58;
      break;
    }

    case 'pin_bounce': {
      const dur = 0.165 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bpHead = new Biquad('bp', 2650 * p * airCut, 1.8, sr);
      const lpWarm = new Biquad('lp', 4600 * airCut, 0.7, sr);
      const tmp = new Float32Array(n);
      const t1 = 0.002;
      const t2 = 0.044 * speedScale;
      const t3 = 0.078 * speedScale;
      // Primary cork hit + 2 diminishing cork rebounds as needle seats
      grain(tmp, sr, pink, t1, 0.95, 0.0022);
      grain(tmp, sr, pink, t2, 0.52, 0.0018);
      grain(tmp, sr, pink, t3, 0.28, 0.0016);
      addModalHit(buf, sr, t1, [
        [130 * p, 0.58, 0.016, 0],
        [235 * p, 0.28, 0.01, 0.4],
      ]);
      addModalHit(buf, sr, t2, [
        [152 * p, 0.34, 0.012, 0.2],
        [295 * p, 0.18, 0.007, 1.1],
      ]);
      addModalHit(buf, sr, t3, [
        [168 * p, 0.2, 0.01, 0.5],
      ]);
      for (let i = 0; i < n; i++) {
        buf[i] = lpWarm.run(buf[i] + bpHead.run(tmp[i]) * 1.1);
      }
      finish(buf, sr, { attack: 0.001, tailFrom: 0.72 });
      baseLevel = 0.56;
      break;
    }

    case 'folder_heavy_drop': {
      const dur = (duration ?? 0.21) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const lpAir = new Biquad('lp', 1050 * airCut, 0.7, sr);
      const bpCard = new Biquad('bp', 520 * p * airCut, 0.9, sr);
      const tmp = new Float32Array(n);
      grain(tmp, sr, pink, 0.001, 1.0, 0.012);
      grain(tmp, sr, pink, 0.022 * speedScale, 0.42, 0.015);
      addModalHit(buf, sr, 0.001, [
        [86 * p, 0.78, 0.036, 0],
        [148 * p, 0.45, 0.022, 0.6],
        [265 * p, 0.2, 0.014, 1.3],
      ]);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const air = lpAir.run(tmp[i] + pink() * Math.exp(-t / 0.03) * 0.45);
        const card = bpCard.run(tmp[i]) * 0.55;
        buf[i] = buf[i] + air * 0.68 + card;
      }
      finish(buf, sr, { attack: 0.0015, tailFrom: 0.68 });
      baseLevel = 0.64;
      break;
    }

    case 'folder_open': {
      const dur = (duration ?? 0.26) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bp = new Biquad('bp', 1120 * p * airCut, 0.7, sr);
      const lp = new Biquad('lp', 2250 * airCut, 0.68, sr);
      const hp = new Biquad('hp', 175, 0.7, sr);
      for (let g = 0; g < 26; g++) {
        grain(buf, sr, pink, 0.008 + rng() * dur * 0.82, 0.22 + rng() * 0.34, 0.0022);
      }
      addModalHit(buf, sr, 0.01, [
        [142 * p, 0.16, 0.035, 0],
        [240 * p, 0.09, 0.024, 0.8],
      ]);
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const swell = Math.sin(Math.PI * Math.pow(u, 0.78));
        const body = pink() * swell * 0.6;
        buf[i] = hp.run(lp.run(bp.run(buf[i] + body)));
      }
      finish(buf, sr, { attack: 0.008, tailFrom: 0.78 });
      baseLevel = 0.44;
      break;
    }

    case 'folder_slide': {
      const dur = (duration ?? 0.34) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const lp = new Biquad('lp', 1850 * airCut, 0.68, sr);
      const hp = new Biquad('hp', 260, 0.7, sr);
      let prev = 0;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const env = Math.sin(Math.PI * u) * (0.72 + 0.28 * Math.sin(u * 24 + 0.5));
        const x = pink();
        const friction = (x - prev * 0.42) * env;
        prev = x;
        buf[i] = hp.run(lp.run(friction));
      }
      finish(buf, sr, { attack: 0.014, tailFrom: 0.75 });
      baseLevel = 0.36;
      break;
    }

    case 'paper_thin_slide': {
      const dur = (duration ?? 0.24) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 480, 0.7, sr);
      const lp = new Biquad('lp', Math.min(5500, 2950 * airCut), 0.68, sr);
      let prev = 0;
      addModalHit(buf, sr, 0.004, [
        [158 * p, 0.14, 0.015, 0],
      ]);
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const env = Math.sin(Math.PI * Math.pow(u, 0.85)) * (0.8 + 0.2 * Math.sin(u * 32));
        const x = pink() * 0.82 + brown() * 0.26;
        const friction = (x - prev * 0.44) * env;
        prev = x;
        buf[i] = buf[i] * 0.35 + lp.run(hp.run(friction));
      }
      finish(buf, sr, { attack: 0.008, tailFrom: 0.76 });
      baseLevel = 0.32;
      break;
    }

    case 'paper_slap': {
      const dur = 0.115 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bp = new Biquad('bp', 1180 * p * airCut, 0.82, sr);
      const lp = new Biquad('lp', Math.min(5500, 2450 * airCut), 0.65, sr);
      const tmp = new Float32Array(n);
      grain(tmp, sr, pink, 0.001, 0.95, 0.0048);
      grain(tmp, sr, pink, 0.009, 0.45, 0.0068);
      addModalHit(buf, sr, 0.001, [
        [132 * p, 0.44, 0.02, 0],
        [204 * p, 0.38, 0.014, 0.4],
        [330 * p, 0.14, 0.009, 0.9],
      ]);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const airPuff = brown() * Math.exp(-t / 0.026) * 0.34;
        buf[i] += lp.run(bp.run(tmp[i] + pink() * Math.exp(-t / 0.022) * 0.32) + airPuff);
      }
      finish(buf, sr, { attack: 0.0012, tailFrom: 0.66 });
      baseLevel = 0.5;
      break;
    }

    case 'paper_rustle': {
      const dur = (duration ?? 0.24) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 380, 0.7, sr);
      const lp = new Biquad('lp', Math.min(5500, 3050 * airCut), 0.68, sr);
      const bodyTmp = new Float32Array(n);
      addModalHit(bodyTmp, sr, 0.006, [
        [162 * p, 0.18, 0.018, 0],
        [285 * p, 0.09, 0.012, 0.6],
      ]);
      for (let g = 0; g < 38; g++) {
        const gt = 0.004 + rng() * Math.max(0.02, dur - 0.016);
        grain(buf, sr, pink, gt, 0.18 + rng() * 0.42, 0.0011 + rng() * 0.0016);
      }
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const swell = Math.sin(Math.PI * u);
        const bed = (pink() * 0.11 + brown() * 0.14) * swell;
        buf[i] = lp.run(hp.run(buf[i] + bed)) + bodyTmp[i] * 0.48;
      }
      finish(buf, sr, { attack: 0.005, tailFrom: 0.76 });
      baseLevel = 0.34;
      break;
    }

    case 'newsprint_tear': {
      const dur = (duration ?? 0.34) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 540, 0.7, sr);
      const bp = new Biquad('bp', 1680 * p * airCut, 0.9, sr);
      const lp = new Biquad('lp', Math.min(5500, 3550 * airCut), 0.68, sr);
      const rips = 64;
      for (let g = 0; g < rips; g++) {
        const u = g / rips;
        const gt = 0.006 + u * (dur - 0.025) + (rng() - 0.5) * 0.005;
        const arc = 0.45 + 0.55 * Math.sin(Math.PI * u);
        grain(buf, sr, pink, gt, (0.28 + rng() * 0.44) * arc, 0.0009 + rng() * 0.0013);
      }
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const x = buf[i] + (pink() * 0.14 + brown() * 0.12) * Math.sin(Math.PI * u);
        buf[i] = lp.run(hp.run(x * 0.62 + bp.run(x) * 0.65));
      }
      finish(buf, sr, { attack: 0.004, tailFrom: 0.82 });
      baseLevel = 0.42;
      break;
    }

    case 'paper_crumple': {
      const dur = (duration ?? 0.38) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 320, 0.7, sr);
      const bpBody = new Biquad('bp', 780 * p * airCut, 0.95, sr);
      const bpCrisp = new Biquad('bp', 2350 * p * airCut, 1.3, sr);
      const lp = new Biquad('lp', Math.min(5500, 3700 * airCut), 0.7, sr);
      const bodyTmp = new Float32Array(n);
      addModalHit(bodyTmp, sr, 0.008, [
        [185 * p, 0.2, 0.016, 0],
      ]);
      for (let g = 0; g < 62; g++) {
        const cluster = Math.floor(rng() * 4) / 4;
        const gt = clamp(cluster * dur * 0.82 + rng() * dur * 0.16, 0.003, dur - 0.015);
        grain(buf, sr, pink, gt, 0.25 + rng() * 0.52, 0.0014 + rng() * 0.0022);
      }
      for (let i = 0; i < n; i++) {
        const x = buf[i] + brown() * 0.08;
        buf[i] = lp.run(hp.run(bpBody.run(x) * 0.78 + bpCrisp.run(x) * 0.72)) + bodyTmp[i] * 0.45;
      }
      finish(buf, sr, { attack: 0.006, tailFrom: 0.78 });
      baseLevel = 0.4;
      break;
    }

    case 'postit_peel': {
      const dur = (duration ?? 0.22) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 680, 0.7, sr);
      const lp = new Biquad('lp', Math.min(5500, 3300 * airCut), 0.72, sr);
      for (let g = 0; g < 36; g++) {
        const u = g / 36;
        const gt = 0.006 + u * dur * 0.72 + rng() * 0.004;
        grain(buf, sr, pink, gt, (0.18 + rng() * 0.26) * (0.4 + 0.6 * u), 0.0007 + rng() * 0.0009);
      }
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const airLift = (pink() * 0.15 + brown() * 0.14) * Math.sin(Math.PI * clamp((u - 0.22) / 0.78, 0, 1));
        buf[i] = lp.run(hp.run(buf[i] + airLift));
      }
      finish(buf, sr, { attack: 0.008, tailFrom: 0.76 });
      baseLevel = 0.3;
      break;
    }

    case 'receipt_flutter': {
      const dur = (duration ?? 0.28) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 520, 0.7, sr);
      const lp = new Biquad('lp', Math.min(5500, 3150 * airCut), 0.68, sr);
      const bodyTmp = new Float32Array(n);
      addModalHit(bodyTmp, sr, 0.008, [
        [210 * p, 0.16, 0.014, 0],
      ]);
      for (let g = 0; g < 22; g++) {
        grain(buf, sr, pink, 0.01 + rng() * (dur - 0.025), 0.14 + rng() * 0.22, 0.0014);
      }
      const flHz = 14 * p;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const u = i / n;
        const flutter = 0.5 + 0.5 * Math.sin(2 * Math.PI * flHz * t);
        const env = Math.sin(Math.PI * u) * (0.45 + 0.55 * flutter);
        buf[i] = lp.run(hp.run((buf[i] * 0.55 + pink() * 0.26 + brown() * 0.2) * env)) + bodyTmp[i] * 0.4;
      }
      finish(buf, sr, { attack: 0.01, tailFrom: 0.74 });
      baseLevel = 0.28;
      break;
    }

    case 'highlighter': {
      const dur = (duration ?? 0.36) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bpBody = new Biquad('bp', 620 * p * airCut, 1.0, sr);
      const bp1 = new Biquad('bp', 1360 * p * airCut, 1.4, sr);
      const bp2 = new Biquad('bp', 2180 * p * airCut, 1.65, sr);
      const lp = new Biquad('lp', Math.min(5500, 2950 * airCut), 0.68, sr);
      const hp = new Biquad('hp', 340, 0.7, sr);
      const bodyTmp = new Float32Array(n);
      addModalHit(bodyTmp, sr, 0.004, [
        [176 * p, 0.18, 0.014, 0],
      ]);
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const stroke = Math.sin(Math.PI * clamp(u * 1.04, 0, 1)) * (0.84 + 0.16 * Math.sin(u * 30));
        const x = pink() * 0.85 + brown() * 0.24;
        buf[i] = lp.run(hp.run(bpBody.run(x) * 0.46 + bp1.run(x) * 0.68 + bp2.run(x) * 0.3)) * stroke + bodyTmp[i] * 0.36;
      }
      finish(buf, sr, { attack: 0.012, tailFrom: 0.82 });
      baseLevel = 0.29;
      break;
    }

    case 'wax_pencil': {
      const dur = (duration ?? 0.42) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bp = new Biquad('bp', 940 * p * airCut, 1.2, sr);
      const lp = new Biquad('lp', Math.min(5500, 1950 * airCut), 0.68, sr);
      for (let g = 0; g < 54; g++) {
        grain(buf, sr, pink, (g / 54) * dur * 0.92, 0.14 + rng() * 0.22, 0.0016);
      }
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const pressure = 0.55 + 0.45 * Math.sin(Math.PI * u);
        buf[i] = lp.run(bp.run(buf[i] + pink() * 0.34 + brown() * 0.16)) * pressure;
      }
      finish(buf, sr, { attack: 0.008, tailFrom: 0.82 });
      baseLevel = 0.32;
      break;
    }

    case 'marker_stroke': {
      const dur = (duration ?? 0.38) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bp1 = new Biquad('bp', 890 * p * airCut, 1.25, sr);
      const bp2 = new Biquad('bp', 1680 * p * airCut, 1.8, sr);
      const lp = new Biquad('lp', Math.min(5500, 2650 * airCut), 0.68, sr);
      const bodyTmp = new Float32Array(n);
      addModalHit(bodyTmp, sr, 0.004, [
        [165 * p, 0.16, 0.014, 0],
      ]);
      for (let g = 0; g < 32; g++) {
        grain(buf, sr, pink, 0.01 + (g / 32) * (dur - 0.03), 0.1 + rng() * 0.15, 0.0022);
      }
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const env = Math.sin(Math.PI * Math.pow(u, 0.9)) * (0.78 + 0.22 * Math.sin(u * 26));
        const x = buf[i] + pink() * 0.48 + brown() * 0.18;
        buf[i] = lp.run(bp1.run(x) * 0.76 + bp2.run(x) * 0.42) * env + bodyTmp[i] * 0.35;
      }
      finish(buf, sr, { attack: 0.008, tailFrom: 0.8 });
      baseLevel = 0.34;
      break;
    }

    case 'pen_scratch': {
      const dur = (duration ?? 0.34) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bp1 = new Biquad('bp', 1950 * p * airCut, 1.55, sr);
      const bp2 = new Biquad('bp', 3150 * p * airCut, 1.9, sr);
      const lp = new Biquad('lp', Math.min(5500, 3850 * airCut), 0.68, sr);
      const hp = new Biquad('hp', 620, 0.7, sr);
      const bodyTmp = new Float32Array(n);
      addModalHit(bodyTmp, sr, 0.005, [
        [225 * p, 0.16, 0.012, 0],
      ]);
      for (let g = 0; g < 44; g++) {
        const gt = 0.006 + (g / 44) * (dur - 0.02) + (rng() - 0.5) * 0.003;
        grain(buf, sr, pink, gt, 0.16 + rng() * 0.26, 0.0009 + rng() * 0.0011);
      }
      for (let i = 0; i < n; i++) {
        const u = i / n;
        // Natural micro-syllable cadence of handwriting/underlining with warm paper backing
        const cadence = 0.55 + 0.45 * Math.sin(u * Math.PI * 5.0);
        const x = buf[i] + pink() * 0.18 + brown() * 0.09;
        buf[i] = lp.run(hp.run(bp1.run(x) * 0.68 + bp2.run(x) * 0.34)) * cadence + bodyTmp[i] * 0.42;
      }
      finish(buf, sr, { attack: 0.005, tailFrom: 0.82 });
      baseLevel = 0.28;
      break;
    }

    case 'stamp_thump': {
      const dur = 0.135 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const lp = new Biquad('lp', 1350 * airCut, 0.75, sr);
      const tmp = new Float32Array(n);
      grain(tmp, sr, pink, 0.0006, 0.95, 0.0038);
      grain(tmp, sr, pink, 0.052 * speedScale, 0.26, 0.0022);
      addModalHit(buf, sr, 0.001, [
        [98 * p, 0.82, 0.026, 0],
        [185 * p, 0.34, 0.015, 0.4],
        [330 * p, 0.18, 0.01, 1.0],
      ]);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const dropF = 112 * p * Math.exp(-t * 15) + 52;
        const sub = Math.sin(2 * Math.PI * dropF * t) * Math.exp(-t / 0.024) * 0.52;
        buf[i] = buf[i] * 0.72 + sub + lp.run(tmp[i]) * 0.55;
      }
      finish(buf, sr, { attack: 0.001, tailFrom: 0.7 });
      baseLevel = 0.66;
      break;
    }

    case 'pin_wrap': {
      const dur = (duration ?? 0.14) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bpFiber = new Biquad('bp', 1480 * p * airCut, 1.35, sr);
      const bpPin = new Biquad('bp', 3300 * p * airCut, 2.6, sr);
      const tmp = new Float32Array(n);
      grain(tmp, sr, pink, 0.015, 0.45, 0.004);
      grain(tmp, sr, white, 0.048 * speedScale, 0.3, 0.0012);
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const env = Math.sin(Math.PI * u) * (0.7 + 0.3 * Math.sin(u * 18));
        buf[i] = bpFiber.run(tmp[i] + pink() * 0.42 * env) + bpPin.run(tmp[i]) * 0.38;
      }
      finish(buf, sr, { attack: 0.006, tailFrom: 0.75 });
      baseLevel = 0.3;
      break;
    }

    case 'string_stretch': {
      const dur = (duration ?? 0.62) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 420, 0.7, sr);
      const lp = new Biquad('lp', 2650 * airCut, 0.72, sr);
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const tensionF = lerp(175, 345, u) * p;
        ph += (2 * Math.PI * tensionF) / sr;
        const env = Math.sin(Math.PI * Math.pow(u, 0.76)) * (0.78 + 0.22 * Math.sin(u * 38));
        const fiber = pink() * 0.7 + Math.sin(ph) * 0.1;
        buf[i] = lp.run(hp.run(fiber)) * env;
      }
      finish(buf, sr, { attack: 0.016, tailFrom: 0.84 });
      baseLevel = 0.28;
      break;
    }

    case 'string_twang': {
      const dur = 0.24 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const lp = new Biquad('lp', 1650 * airCut, 0.7, sr);
      const f0 = 132 * p;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const env = Math.exp(-t / 0.058);
        const pitchDrop = 1 + 0.04 * Math.exp(-t / 0.018);
        const s1 = Math.sin(2 * Math.PI * f0 * pitchDrop * t);
        const s2 = Math.sin(2 * Math.PI * f0 * 2.01 * t) * 0.38 * Math.exp(-t / 0.028);
        const buzz = pink() * Math.exp(-t / 0.014) * 0.32;
        buf[i] = lp.run((s1 + s2) * env + buzz);
      }
      finish(buf, sr, { attack: 0.001, tailFrom: 0.74 });
      baseLevel = 0.44;
      break;
    }

    case 'rubber_band_snap': {
      const dur = (duration ?? 0.19) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bpSnap = new Biquad('bp', 1950 * p * airCut, 1.3, sr);
      const lp = new Biquad('lp', 3400 * airCut, 0.7, sr);
      const tmp = new Float32Array(n);
      grain(tmp, sr, white, 0.0005, 1.0, 0.0016);
      grain(tmp, sr, pink, 0.004, 0.65, 0.004);
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        // Snappy high-tension elastic pitch sweep down from ~255 Hz to ~118 Hz
        const f = (118 + 140 * Math.exp(-t / 0.018)) * p;
        ph += (2 * Math.PI * f) / sr;
        const env = Math.exp(-t / 0.042);
        const body = (Math.sin(ph) + 0.48 * Math.sin(2.03 * ph) * Math.exp(-t / 0.02) + 0.22 * Math.sin(3.1 * ph) * Math.exp(-t / 0.012)) * env;
        buf[i] = lp.run(body * 0.85 + bpSnap.run(tmp[i]) * 0.95);
      }
      finish(buf, sr, { attack: 0.0006, tailFrom: 0.7 });
      baseLevel = 0.54;
      break;
    }

    case 'twine_pull': {
      const dur = (duration ?? 0.56) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 380, 0.7, sr);
      const bp = new Biquad('bp', 1240 * p * airCut, 0.85, sr);
      const lp = new Biquad('lp', 2350 * airCut, 0.72, sr);
      for (let g = 0; g < 55; g++) {
        grain(buf, sr, pink, 0.01 + (g / 55) * (dur - 0.03), 0.14 + rng() * 0.26, 0.0018);
      }
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const env = Math.sin(Math.PI * Math.pow(u, 0.8)) * (0.72 + 0.28 * Math.sin(u * 48));
        const x = (buf[i] + pink() * 0.45) * env;
        buf[i] = lp.run(hp.run(x * 0.55 + bp.run(x) * 0.65));
      }
      finish(buf, sr, { attack: 0.014, tailFrom: 0.82 });
      baseLevel = 0.34;
      break;
    }

    case 'chain_rattle': {
      const dur = (duration ?? 0.42) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 1400, 0.7, sr);
      const lp = new Biquad('lp', 6400 * airCut, 0.7, sr);
      const clinks = 14;
      for (let c = 0; c < clinks; c++) {
        const u = c / clinks;
        const ct = 0.006 + u * dur * 0.72 + rng() * 0.012;
        const decayAmp = (1 - u * 0.68) * (0.45 + rng() * 0.55);
        const fBase = (2400 + rng() * 1400) * p;
        addModalHit(buf, sr, ct, [
          [fBase, 0.38 * decayAmp, 0.014, rng() * 6],
          [fBase * 1.57, 0.24 * decayAmp, 0.01, rng() * 6],
          [fBase * 2.21, 0.14 * decayAmp, 0.007, rng() * 6],
        ]);
        grain(buf, sr, white, ct, 0.18 * decayAmp, 0.0008);
      }
      for (let i = 0; i < n; i++) {
        buf[i] = lp.run(hp.run(buf[i]));
      }
      finish(buf, sr, { attack: 0.002, tailFrom: 0.78 });
      baseLevel = 0.42;
      break;
    }

    case 'plastic_bag_crinkle': {
      const dur = (duration ?? 0.36) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 880, 0.72, sr);
      const bpCrinkle = new Biquad('bp', 2950 * p * airCut, 1.25, sr);
      const lp = new Biquad('lp', Math.min(5500, 4450 * airCut), 0.68, sr);
      const bodyTmp = new Float32Array(n);
      addModalHit(bodyTmp, sr, 0.008, [
        [172 * p, 0.22, 0.018, 0],
        [310 * p, 0.11, 0.012, 0.5],
      ]);
      for (let g = 0; g < 64; g++) {
        const gt = 0.005 + rng() * Math.max(0.02, dur - 0.02);
        grain(buf, sr, pink, gt, 0.22 + rng() * 0.46, 0.00065 + rng() * 0.00105);
      }
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const airPuff = (brown() * 0.22 + pink() * 0.1) * Math.sin(Math.PI * u);
        const x = buf[i];
        buf[i] = lp.run(hp.run(x * 0.56 + bpCrinkle.run(x) * 0.72)) + airPuff * 0.4 + bodyTmp[i] * 0.38;
      }
      finish(buf, sr, { attack: 0.005, tailFrom: 0.78 });
      baseLevel = 0.38;
      break;
    }

    case 'metal_clink': {
      const dur = 0.22 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const lp = new Biquad('lp', 6200 * airCut, 0.7, sr);
      const f0 = 1860 * p;
      addModalHit(buf, sr, 0.001, [
        [f0, 0.55, 0.048, 0],
        [f0 * 1.61, 0.38, 0.032, 0.9],
        [f0 * 2.38, 0.22, 0.02, 1.7],
        [f0 * 3.12, 0.12, 0.012, 2.4],
      ]);
      // Secondary settling tap inside plastic bag / against board
      addModalHit(buf, sr, 0.028 * speedScale, [
        [f0 * 1.04, 0.28, 0.034, 0.4],
        [f0 * 1.66, 0.18, 0.022, 1.2],
      ]);
      grain(buf, sr, white, 0.001, 0.25, 0.0008);
      for (let i = 0; i < n; i++) {
        buf[i] = lp.run(buf[i]);
      }
      finish(buf, sr, { attack: 0.0008, tailFrom: 0.74 });
      baseLevel = 0.44;
      break;
    }

    case 'tape_rip': {
      const dur = (duration ?? 0.29) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 860, 0.7, sr);
      const bp = new Biquad('bp', 2450 * p * airCut, 1.3, sr);
      const lp = new Biquad('lp', Math.min(5500, 4350 * airCut), 0.68, sr);
      for (let g = 0; g < 58; g++) {
        const u = g / 58;
        const gt = 0.006 + u * dur * 0.78;
        grain(buf, sr, pink, gt, (0.24 + rng() * 0.36) * (0.45 + 0.55 * u), 0.0008 + rng() * 0.0007);
      }
      // Crisp final snap-tear off roll with slight matte paper backing body
      grain(buf, sr, pink, dur * 0.8, 0.95, 0.0022);
      for (let i = 0; i < n; i++) {
        const x = buf[i] + brown() * 0.06;
        buf[i] = lp.run(hp.run(x * 0.55 + bp.run(x) * 0.76));
      }
      finish(buf, sr, { attack: 0.004, tailFrom: 0.84 });
      baseLevel = 0.42;
      break;
    }

    case 'tape_press': {
      const dur = (duration ?? 0.24) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bp = new Biquad('bp', 780 * p * airCut, 0.9, sr);
      const lp = new Biquad('lp', 1650 * airCut, 0.7, sr);
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const env = Math.sin(Math.PI * u) * (0.75 + 0.25 * Math.sin(u * 20));
        buf[i] = lp.run(bp.run(pink())) * env;
      }
      finish(buf, sr, { attack: 0.014, tailFrom: 0.75 });
      baseLevel = 0.3;
      break;
    }

    case 'paperclip_snap': {
      const dur = 0.14 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 950, 0.7, sr);
      const lp = new Biquad('lp', 5600 * airCut, 0.7, sr);
      // Brief paper edge slide into crisp spring-wire clamp
      for (let i = 0; i < Math.floor(0.035 * sr) && i < n; i++) {
        const u = i / (0.035 * sr);
        buf[i] += pink() * Math.sin(Math.PI * u) * 0.28;
      }
      const snapT = 0.028 * speedScale;
      grain(buf, sr, white, snapT, 0.78, 0.001);
      addModalHit(buf, sr, snapT, [
        [2350 * p, 0.42, 0.015, 0],
        [4180 * p, 0.26, 0.01, 0.8],
      ]);
      for (let i = 0; i < n; i++) {
        buf[i] = lp.run(hp.run(buf[i]));
      }
      finish(buf, sr, { attack: 0.002, tailFrom: 0.7 });
      baseLevel = 0.45;
      break;
    }

    case 'staple_click': {
      const dur = 0.135 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bpSteel = new Biquad('bp', 3100 * p * airCut, 2.0, sr);
      const lp = new Biquad('lp', 4800 * airCut, 0.7, sr);
      const tmp = new Float32Array(n);
      const tPress = 0.001;
      const tPunch = 0.022 * speedScale;
      const tReturn = 0.062 * speedScale;
      grain(tmp, sr, white, tPress, 0.4, 0.001);
      grain(tmp, sr, white, tPunch, 1.0, 0.0018);
      grain(tmp, sr, white, tReturn, 0.55, 0.0013);
      addModalHit(buf, sr, tPunch, [
        [185 * p, 0.62, 0.016, 0],
        [460 * p, 0.28, 0.01, 0.6],
        [2850 * p, 0.22, 0.008, 1.1],
      ]);
      addModalHit(buf, sr, tReturn, [
        [340 * p, 0.24, 0.01, 0.3],
        [2400 * p, 0.16, 0.007, 1.4],
      ]);
      for (let i = 0; i < n; i++) {
        buf[i] = lp.run(buf[i] + bpSteel.run(tmp[i]) * 0.9);
      }
      finish(buf, sr, { attack: 0.0006, tailFrom: 0.7 });
      baseLevel = 0.54;
      break;
    }

    case 'board_flip': {
      const dur = (duration ?? 1.25) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const lpWhoosh = new Biquad('lp', 680 * airCut, 0.72, sr);
      const hpWhoosh = new Biquad('hp', 58, 0.7, sr);
      const bpCreak = new Biquad('bp', 280 * p * airCut, 3.2, sr);
      let brown = 0;
      let creakPh = 0;

      // Heavy wooden air displacement + wood/metal hinge creak during rotation
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const airEnv = Math.pow(Math.sin(Math.PI * clamp(u / 0.85, 0, 1)), 1.35);
        brown = brown * 0.965 + white() * 0.16;
        const air = hpWhoosh.run(lpWhoosh.run(brown * 1.15 + pink() * 0.32)) * airEnv;

        // Subtle organic stick-slip wooden hinge creak around u in [0.18, 0.62]
        let creak = 0;
        if (u > 0.15 && u < 0.66) {
          const cu = (u - 0.15) / 0.51;
          const cEnv = Math.sin(Math.PI * cu) * (0.5 + 0.5 * Math.sin(cu * Math.PI * 7.0));
          const cFreq = lerp(220, 315, cu) * p;
          creakPh += (2 * Math.PI * cFreq) / sr;
          creak = bpCreak.run(Math.sin(creakPh) + 0.4 * Math.sin(2.04 * creakPh) + pink() * 0.2) * cEnv * 0.16;
        }
        buf[i] = air * 0.78 + creak;
      }

      // Heavy mechanical latch clunk as board locks into its new face (~82% of duration)
      const latchT = dur * 0.82;
      const latchTmp = new Float32Array(n);
      grain(latchTmp, sr, pink, latchT, 0.95, 0.005);
      grain(latchTmp, sr, white, latchT + 0.012, 0.55, 0.0018);
      addModalHit(buf, sr, latchT, [
        [76 * p, 0.88, 0.048, 0],
        [156 * p, 0.48, 0.028, 0.5],
        [310 * p, 0.24, 0.018, 1.1],
        [1420 * p, 0.22, 0.014, 1.9],
      ]);
      const lpLatch = new Biquad('lp', 2800 * airCut, 0.75, sr);
      for (let i = Math.max(0, Math.floor(latchT * sr) - 4); i < n; i++) {
        buf[i] += lpLatch.run(latchTmp[i]) * 0.68;
      }
      finish(buf, sr, { attack: 0.02, tailFrom: 0.92 });
      baseLevel = 0.64;
      break;
    }

    case 'board_latch': {
      const dur = 0.18 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bpMetal = new Biquad('bp', 2150 * p * airCut, 2.2, sr);
      const tmp = new Float32Array(n);
      grain(tmp, sr, white, 0.001, 0.85, 0.0016);
      grain(tmp, sr, pink, 0.006, 0.75, 0.005);
      addModalHit(buf, sr, 0.002, [
        [84 * p, 0.82, 0.038, 0],
        [172 * p, 0.44, 0.022, 0.5],
        [1980 * p, 0.26, 0.016, 1.2],
        [3350 * p, 0.16, 0.01, 2.1],
      ]);
      for (let i = 0; i < n; i++) {
        buf[i] += bpMetal.run(tmp[i]) * 0.65;
      }
      finish(buf, sr, { attack: 0.001, tailFrom: 0.74 });
      baseLevel = 0.6;
      break;
    }

    case 'lens_snap': {
      const dur = 0.095 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bpRing = new Biquad('bp', 1950 * p * airCut, 2.1, sr);
      const tmp = new Float32Array(n);
      // Brief precision gear turn + crisp anodized aluminum barrel stop
      for (let i = 0; i < Math.floor(0.024 * sr) && i < n; i++) {
        const u = i / (0.024 * sr);
        tmp[i] += pink() * Math.sin(Math.PI * u) * 0.35;
      }
      const clickT = 0.022 * speedScale;
      grain(tmp, sr, white, clickT, 0.9, 0.0012);
      addModalHit(buf, sr, clickT, [
        [290 * p, 0.36, 0.012, 0],
        [2150 * p, 0.28, 0.01, 0.7],
        [3550 * p, 0.15, 0.007, 1.5],
      ]);
      for (let i = 0; i < n; i++) {
        buf[i] += bpRing.run(tmp[i]) * 0.75;
      }
      finish(buf, sr, { attack: 0.001, tailFrom: 0.7 });
      baseLevel = 0.48;
      break;
    }

    case 'shutter_click': {
      const dur = 0.078 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bp1 = new Biquad('bp', 3100 * p * airCut, 1.9, sr);
      const bp2 = new Biquad('bp', 1850 * p * airCut, 1.6, sr);
      const tmp = new Float32Array(n);
      grain(tmp, sr, white, 0.0005, 0.95, 0.0013);
      grain(tmp, sr, white, 0.021 * speedScale, 0.72, 0.0015);
      addModalHit(buf, sr, 0.001, [
        [240 * p, 0.32, 0.009, 0],
        [1520 * p, 0.16, 0.007, 0.5],
      ]);
      for (let i = 0; i < n; i++) {
        buf[i] += bp1.run(tmp[i]) * 0.72 + bp2.run(tmp[i]) * 0.55;
      }
      finish(buf, sr, { attack: 0.0006, tailFrom: 0.66 });
      baseLevel = 0.52;
      break;
    }

    case 'shutter_flash': {
      const dur = (duration ?? 0.58) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bp1 = new Biquad('bp', 3100 * p * airCut, 1.9, sr);
      const bp2 = new Biquad('bp', 1800 * p * airCut, 1.6, sr);
      const lpFlash = new Biquad('lp', 2400 * airCut, 0.75, sr);
      const tmp = new Float32Array(n);
      // Vintage mechanical shutter click + soft xenon bulb pop
      grain(tmp, sr, white, 0.0006, 0.95, 0.0013);
      grain(tmp, sr, pink, 0.008, 0.62, 0.0045);
      grain(tmp, sr, white, 0.022 * speedScale, 0.68, 0.0015);
      addModalHit(buf, sr, 0.001, [
        [230 * p, 0.34, 0.01, 0],
        [1480 * p, 0.15, 0.008, 0.4],
      ]);
      // Faint nostalgic rising flash-capacitor recharge whine (1.35 kHz -> 5.4 kHz)
      let capPh = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        let cap = 0;
        if (t > 0.035) {
          const u = clamp((t - 0.035) / Math.max(0.1, dur - 0.035), 0, 1);
          const f = lerp(1350, 5400, Math.pow(u, 0.72)) * p;
          capPh += (2 * Math.PI * f) / sr;
          const env = Math.sin(Math.PI * Math.pow(u, 0.65)) * 0.048 * airCut;
          cap = Math.sin(capPh) * env;
        }
        buf[i] += bp1.run(tmp[i]) * 0.68 + bp2.run(tmp[i]) * 0.52 + lpFlash.run(tmp[i]) * 0.25 + cap;
      }
      finish(buf, sr, { attack: 0.0006, tailFrom: 0.82 });
      baseLevel = 0.54;
      break;
    }

    case 'typewriter_key': {
      const dur = 0.07 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bp = new Biquad('bp', 3500 * p * airCut, 2.2, sr);
      const tmp = new Float32Array(n);
      grain(tmp, sr, white, 0.0004, 0.95, 0.0014);
      grain(tmp, sr, pink, 0.008, 0.36, 0.0014);
      addModalHit(buf, sr, 0.001, [
        [248 * p, 0.56, 0.01, 0],
        [1880 * p, 0.14, 0.011, 0.7],
      ]);
      for (let i = 0; i < n; i++) {
        buf[i] += bp.run(tmp[i]) * 0.85;
      }
      finish(buf, sr, { attack: 0.0005, tailFrom: 0.68 });
      baseLevel = 0.45;
      break;
    }

    case 'typewriter_bell': {
      const dur = 0.46 * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const lp = new Biquad('lp', 7200 * airCut, 0.7, sr);
      const f0 = 2160 * p;
      addModalHit(buf, sr, 0.001, [
        [f0, 0.68, 0.14, 0],
        [f0 * 2.02, 0.28, 0.075, 0.7],
        [f0 * 3.01, 0.12, 0.04, 1.3],
      ]);
      grain(buf, sr, white, 0.0005, 0.22, 0.0008);
      for (let i = 0; i < n; i++) {
        buf[i] = lp.run(buf[i]);
      }
      finish(buf, sr, { attack: 0.0006, tailFrom: 0.76 });
      baseLevel = 0.44;
      break;
    }

    case 'page_flip': {
      // Crisp curved heavy-sheet page turn whoosh + natural paper stack settle
      const dur = (duration ?? 0.33) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const hp = new Biquad('hp', 220, 0.7, sr);
      const bpAir = new Biquad('bp', 960 * p * airCut, 0.85, sr);
      const bpFlex = new Biquad('bp', 2150 * p * airCut, 1.2, sr);
      const lp = new Biquad('lp', Math.min(5500, 3650 * airCut), 0.68, sr);
      const tmp = new Float32Array(n);
      const body = new Float32Array(n);
      // Finger lift & edge catch
      addModalHit(body, sr, 0.008, [
        [172 * p, 0.2, 0.016, 0],
      ]);
      for (let g = 0; g < 28; g++) {
        const gt = 0.01 + (g / 28) * (dur * 0.68) + rng() * 0.006;
        grain(tmp, sr, pink, gt, 0.16 + rng() * 0.28, 0.0016 + rng() * 0.0016);
      }
      // Heavy sheet settle onto dossier stack
      const settleT = dur * 0.68;
      grain(tmp, sr, pink, settleT, 0.72, 0.0055);
      addModalHit(body, sr, settleT, [
        [136 * p, 0.42, 0.022, 0],
        [248 * p, 0.22, 0.015, 0.6],
      ]);
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const arcWhoosh = Math.pow(Math.sin(Math.PI * clamp(u / 0.78, 0, 1)), 1.25);
        const air = (brown() * 0.56 + pink() * 0.38) * arcWhoosh;
        const x = tmp[i] + air;
        buf[i] = lp.run(hp.run(bpAir.run(x) * 0.82 + bpFlex.run(tmp[i]) * 0.54)) + body[i] * 0.62;
      }
      finish(buf, sr, { attack: 0.008, tailFrom: 0.82 });
      baseLevel = 0.46;
      break;
    }

    case 'string_cut': {
      // Sharp metallic scissor-blade snip + damped slack cord release
      const dur = (duration ?? 0.28) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bpShear = new Biquad('bp', 3150 * p * airCut, 1.8, sr);
      const lp = new Biquad('lp', Math.min(5500, 4950 * airCut), 0.7, sr);
      const lpCord = new Biquad('lp', 2100 * airCut, 0.72, sr);
      const tmp = new Float32Array(n);
      const tSnip = 0.048 * speedScale;
      // Brief steel blade glide into sharp snip closure
      for (let i = 0; i < Math.min(n, Math.floor(tSnip * sr)); i++) {
        const u = i / Math.max(1, tSnip * sr);
        tmp[i] += pink() * u * u * 0.42;
      }
      grain(tmp, sr, pink, tSnip, 1.0, 0.0014);
      grain(tmp, sr, white, tSnip + 0.001, 0.48, 0.0009);
      addModalHit(buf, sr, tSnip, [
        [410 * p, 0.32, 0.013, 0],
        [1940 * p, 0.46, 0.018, 0.4],
        [3360 * p, 0.32, 0.012, 1.1],
        [4780 * p, 0.16, 0.008, 1.8],
      ]);
      // Damped slack cord release & brief yarn brush after the snip
      const tCord = tSnip + 0.012;
      let cordPh = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        let cord = 0;
        if (t >= tCord) {
          const dt = t - tCord;
          const f = (86 + 130 * Math.exp(-dt / 0.014)) * p;
          cordPh += (2 * Math.PI * f) / sr;
          const cEnv = Math.exp(-dt / 0.034);
          cord = lpCord.run((Math.sin(cordPh) * 0.55 + pink() * 0.36 * Math.exp(-dt / 0.022)) * cEnv);
        }
        buf[i] = lp.run(buf[i] + bpShear.run(tmp[i]) * 0.92) + cord * 0.52;
      }
      finish(buf, sr, { attack: 0.0015, tailFrom: 0.76 });
      baseLevel = 0.54;
      break;
    }

    case 'unpin_pull': {
      // Cork friction squeak-pop as pin extracts + light paper corner lift
      const dur = (duration ?? 0.22) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bpCork = new Biquad('bp', 1420 * p * airCut, 1.45, sr);
      const hpPaper = new Biquad('hp', 420, 0.7, sr);
      const lp = new Biquad('lp', Math.min(5500, 3550 * airCut), 0.7, sr);
      const tmp = new Float32Array(n);
      const popT = 0.046 * speedScale;
      // Tight needle-in-cork extraction rub + micro-pop
      let sqPh = 0;
      for (let i = 0; i < Math.min(n, Math.floor(popT * sr)); i++) {
        const u = i / Math.max(1, popT * sr);
        const sqF = lerp(1480, 2240, u) * p;
        sqPh += (2 * Math.PI * sqF) / sr;
        const env = Math.sin(Math.PI * u);
        tmp[i] += (Math.sin(sqPh) * 0.24 + pink() * 0.58) * env;
      }
      grain(tmp, sr, pink, popT, 0.88, 0.0028);
      addModalHit(buf, sr, popT, [
        [275 * p, 0.44, 0.014, 0],
        [610 * p, 0.26, 0.01, 0.7],
        [1180 * p, 0.14, 0.007, 1.4],
      ]);
      // Light paper lift & settle rustle after pin frees the sheet
      const paperTmp = new Float32Array(n);
      for (let g = 0; g < 18; g++) {
        const gt = popT + 0.012 + rng() * Math.max(0.02, dur - popT - 0.03);
        grain(paperTmp, sr, pink, gt, 0.14 + rng() * 0.22, 0.0014);
      }
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        let lift = 0;
        if (t > popT) {
          const u = clamp((t - popT) / Math.max(0.02, dur - popT), 0, 1);
          lift = hpPaper.run(paperTmp[i] + (pink() * 0.16 + brown() * 0.18) * Math.sin(Math.PI * u));
        }
        buf[i] = lp.run(buf[i] + bpCork.run(tmp[i]) * 0.82 + lift * 0.65);
      }
      finish(buf, sr, { attack: 0.002, tailFrom: 0.74 });
      baseLevel = 0.46;
      break;
    }

    case 'cassette_click': {
      // Tactile plastic cassette deck mechanical double-clack + brief tape capstan motor whir
      const dur = (duration ?? 0.44) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const bpPlastic = new Biquad('bp', 1850 * p * airCut, 1.55, sr);
      const bpMotor = new Biquad('bp', 1180 * p * airCut, 1.4, sr);
      const lp = new Biquad('lp', Math.min(5500, 3850 * airCut), 0.7, sr);
      const tmp = new Float32Array(n);
      const tClack1 = 0.003;
      const tClack2 = 0.042 * speedScale;
      const tMotor = 0.092 * speedScale;
      grain(tmp, sr, pink, tClack1, 0.85, 0.0022);
      grain(tmp, sr, pink, tClack2, 1.0, 0.0026);
      grain(tmp, sr, white, tClack2 + 0.001, 0.36, 0.001);
      addModalHit(buf, sr, tClack1, [
        [172 * p, 0.56, 0.017, 0],
        [435 * p, 0.34, 0.011, 0.4],
        [1240 * p, 0.24, 0.009, 1.2],
      ]);
      addModalHit(buf, sr, tClack2, [
        [148 * p, 0.72, 0.022, 0],
        [390 * p, 0.44, 0.014, 0.6],
        [1140 * p, 0.34, 0.011, 1.3],
        [2420 * p, 0.22, 0.008, 2.0],
      ]);
      let motorPh = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        let whir = 0;
        if (t >= tMotor) {
          const u = clamp((t - tMotor) / Math.max(0.05, dur - tMotor), 0, 1);
          const mEnv = Math.sin(Math.PI * Math.pow(u, 0.62)) * 0.28;
          const mFreq = lerp(92, 168, 1 - Math.exp(-u * 5.2)) * p;
          motorPh += (2 * Math.PI * mFreq) / sr;
          const hum = Math.sin(motorPh) * 0.55 + Math.sin(2.0 * motorPh) * 0.28 + Math.sin(3.01 * motorPh) * 0.14;
          const brush = bpMotor.run(pink() * 0.45 + brown() * 0.25);
          whir = (hum * 0.48 + brush * 0.52) * mEnv;
        }
        buf[i] = lp.run(buf[i] * 0.85 + bpPlastic.run(tmp[i]) * 0.78 + whir);
      }
      finish(buf, sr, { attack: 0.0012, tailFrom: 0.8 });
      baseLevel = 0.52;
      break;
    }

    case 'camera_whoosh':
    default: {
      const dur = (duration ?? 0.34) * speedScale;
      const n = Math.ceil(dur * sr);
      buf = new Float32Array(n);
      const lp = new Biquad('lp', 860 * p * airCut, 0.7, sr);
      const hp = new Biquad('hp', 78, 0.7, sr);
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const env = Math.pow(Math.sin(Math.PI * u), 1.35);
        buf[i] = hp.run(lp.run(brown() + pink() * 0.28)) * env;
      }
      finish(buf, sr, { attack: 0.025, tailFrom: 0.72 });
      baseLevel = 0.38;
      break;
    }
  }

  return {
    buf,
    level: baseLevel * gainScale,
    sampleRate: sr,
  };
}

// ---------------------------------------------------------------------------
// Detective Room Impulse Response & Fast Pure-Float32 FFT Convolution Engine
// ---------------------------------------------------------------------------

/** In-place iterative Radix-2 Cooley-Tukey FFT (`inverse = false` forward, `true` inverse). */
function fftRadix2(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  const sign = inverse ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const ang = (sign * 2 * Math.PI) / len;
    const wStepR = Math.cos(ang);
    const wStepI = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wr = 1;
      let wi = 0;
      for (let j = 0; j < half; j++) {
        const idx1 = i + j;
        const idx2 = idx1 + half;
        const vr = re[idx2] * wr - im[idx2] * wi;
        const vi = re[idx2] * wi + im[idx2] * wr;
        re[idx2] = re[idx1] - vr;
        im[idx2] = im[idx1] - vi;
        re[idx1] += vr;
        im[idx1] += vi;
        const nextR = wr * wStepR - wi * wStepI;
        wi = wr * wStepI + wi * wStepR;
        wr = nextR;
      }
    }
  }
  if (inverse) {
    const invN = 1 / n;
    for (let i = 0; i < n; i++) {
      re[i] *= invN;
      im[i] *= invN;
    }
  }
}

const _roomIrSpectrumCache = new Map();

/**
 * Build a deterministic pure-Float32 Detective Room Impulse Response (`buildRoomIR`).
 * Combines 9 physically spaced early wall/desk/ceiling reflections (4–42 ms, slightly
 * stereo-decorrelated L/R) plus a warm low-pass-damped short wood/plaster diffuse tail
 * (~0.32s RT60, rolled off above 3.2 kHz so it never sounds metallic or boomy).
 *
 * @param {number} sr - Sample rate (default 48000)
 * @param {{ seed?: number, rt60?: number, dampingHz?: number, roomSize?: number, earlyGain?: number, tailGain?: number }} opts
 * @returns {{ irL: Float32Array, irR: Float32Array, sampleRate: number, length: number, rt60: number, earlyReflections: Array<object> }}
 */
export function buildRoomIR(
  sr = 48000,
  {
    seed = 407,
    rt60 = 0.32,
    dampingHz = 3100,
    roomSize = 1.0,
    earlyGain = 0.72,
    tailGain = 0.36,
  } = {}
) {
  const safeSr = Math.max(8000, Math.round(Number.isFinite(sr) ? sr : 48000));
  const safeRt60 = clamp(Number.isFinite(rt60) ? rt60 : 0.32, 0.14, 0.85);
  const safeDamp = clamp(Number.isFinite(dampingHz) ? dampingHz : 3100, 1200, 3200);
  const safeSize = clamp(Number.isFinite(roomSize) ? roomSize : 1.0, 0.65, 1.5);

  const dur = Math.max(0.22, safeRt60 * 1.06);
  const n = Math.max(64, Math.ceil(dur * safeSr));
  const irL = new Float32Array(n);
  const irR = new Float32Array(n);

  // 9 physically spaced early reflections (4–42 ms): desk, board frame, ceiling, plaster walls, cabinet, corners
  // [timeMs, amp, stereoBias (-1..+1), itdMs (L/R micro-decorrelation)]
  const rawEarly = [
    [4.4, 0.34, -0.22, 0.35],
    [7.8, 0.27, 0.38, -0.48],
    [11.6, 0.23, -0.14, 0.62],
    [15.9, 0.2, -0.52, -0.75],
    [20.3, 0.18, 0.54, 0.82],
    [25.4, 0.15, -0.44, -0.95],
    [30.8, 0.13, 0.46, 1.05],
    [36.1, 0.1, -0.28, -0.88],
    [41.5, 0.085, 0.32, 1.15],
  ];

  const earlyReflections = [];
  for (let i = 0; i < rawEarly.length; i++) {
    const [ms, amp, bias, itdMs] = rawEarly[i];
    const baseMs = clamp(ms * safeSize, 3.8, 44.0);
    const delayLSec = Math.max(0.003, (baseMs - itdMs * 0.5) * 0.001);
    const delayRSec = Math.max(0.003, (baseMs + itdMs * 0.5) * 0.001);
    const idxL = Math.round(delayLSec * safeSr);
    const idxR = Math.round(delayRSec * safeSr);
    const sign = i % 2 === 0 ? 1 : -1;
    const gL = sign * amp * earlyGain * (1 - bias * 0.35);
    const gR = sign * amp * earlyGain * (1 + bias * 0.35);
    // Warm 3-tap micro-LP kernel [0.25, 0.5, 0.25] per reflection for wood/plaster absorption
    if (idxL > 1 && idxL + 1 < n) {
      irL[idxL - 1] += gL * 0.25;
      irL[idxL] += gL * 0.5;
      irL[idxL + 1] += gL * 0.25;
    }
    if (idxR > 1 && idxR + 1 < n) {
      irR[idxR - 1] += gR * 0.25;
      irR[idxR] += gR * 0.5;
      irR[idxR + 1] += gR * 0.25;
    }
    earlyReflections.push({
      delayL: delayLSec,
      delayR: delayRSec,
      gainL: gL,
      gainR: gR,
    });
  }

  // Warm low-pass-damped short wood/plaster diffuse tail (~0.32s RT60, rolled off above <= 3.2 kHz)
  const decayRate = 6.907755 / safeRt60; // exact -60 dB at t = rt60
  const tailStart = Math.round(0.014 * safeSr);
  const tailRamp = Math.max(1, Math.round(0.024 * safeSr));
  const chs = [irL, irR];

  for (let ch = 0; ch < 2; ch++) {
    const white = noiseGen(hashSeed('detective_room_ir', seed, ch));
    const pink = makePinkNoise(white);
    const lp1 = new Biquad('lp', safeDamp, 0.65, safeSr);
    const lp2 = new Biquad('lp', Math.min(2650, safeDamp * 0.84), 0.62, safeSr);
    const hp = new Biquad('hp', 115, 0.7, safeSr);
    const d = chs[ch];

    for (let i = tailStart; i < n; i++) {
      const t = i / safeSr;
      const ramp = i < tailStart + tailRamp ? (i - tailStart) / tailRamp : 1;
      const env = Math.exp(-decayRate * t) * ramp * ramp;
      // Progressive HF air/plaster absorption over time
      const raw = hp.run(lp1.run(pink()));
      const warmTail = lp2.run(raw);
      const blend = clamp(t / safeRt60, 0, 1);
      const sample = lerp(raw, warmTail, 0.35 + blend * 0.65);
      d[i] += sample * tailGain * 0.14 * env;
    }

    // Smooth cosine fade-out on final 25 ms
    const fadeN = Math.min(Math.floor(n * 0.25), Math.round(0.025 * safeSr));
    for (let i = 0; i < fadeN; i++) {
      const u = i / fadeN;
      d[n - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * u);
    }
  }

  // Normalize IR to predictable acoustic energy (~1.0 RMS-matched gain for natural wetAmount 0.14..0.28)
  let energy = 1e-9;
  for (let i = 0; i < n; i++) {
    energy += irL[i] * irL[i] + irR[i] * irR[i];
  }
  const norm = 0.92 / Math.sqrt(energy * 0.5);
  for (let i = 0; i < n; i++) {
    irL[i] *= norm;
    irR[i] *= norm;
  }

  return {
    irL,
    irR,
    sampleRate: safeSr,
    length: n,
    rt60: safeRt60,
    earlyReflections,
  };
}

function getCachedIrSpectrum(sr, opts = {}) {
  if (opts.ir && opts.ir.irL && opts.ir.irR) {
    const irL = opts.ir.irL;
    const irR = opts.ir.irR;
    const m = irL.length;
    let fftSize = 2048;
    while (fftSize < m * 2) fftSize <<= 1;
    const blockSize = fftSize - m + 1;
    const hLr = new Float32Array(fftSize);
    const hLi = new Float32Array(fftSize);
    const hRr = new Float32Array(fftSize);
    const hRi = new Float32Array(fftSize);
    hLr.set(irL);
    hRr.set(irR);
    fftRadix2(hLr, hLi, false);
    fftRadix2(hRr, hRi, false);
    return { fftSize, blockSize, m, hLr, hLi, hRr, hRi };
  }

  const seed = opts.seed ?? 407;
  const rt60 = opts.rt60 ?? 0.32;
  const dampingHz = opts.dampingHz ?? 3100;
  const roomSize = opts.roomSize ?? 1.0;
  const key = `${sr}|${seed}|${rt60}|${dampingHz}|${roomSize}`;
  if (_roomIrSpectrumCache.has(key)) return _roomIrSpectrumCache.get(key);

  const ir = buildRoomIR(sr, { seed, rt60, dampingHz, roomSize });
  const m = ir.length;
  let fftSize = 2048;
  while (fftSize < m * 2) fftSize <<= 1;
  const blockSize = fftSize - m + 1;
  const hLr = new Float32Array(fftSize);
  const hLi = new Float32Array(fftSize);
  const hRr = new Float32Array(fftSize);
  const hRi = new Float32Array(fftSize);
  hLr.set(ir.irL);
  hRr.set(ir.irR);
  fftRadix2(hLr, hLi, false);
  fftRadix2(hRr, hRi, false);

  const entry = { fftSize, blockSize, m, hLr, hLi, hRr, hRi };
  if (_roomIrSpectrumCache.size > 16) _roomIrSpectrumCache.clear();
  _roomIrSpectrumCache.set(key, entry);
  return entry;
}

function convolveChannelOverlapAdd(src, out, hRe, hIm, fftSize, blockSize) {
  const n = src.length;
  const xRe = new Float32Array(fftSize);
  const xIm = new Float32Array(fftSize);

  for (let offset = 0; offset < n; offset += blockSize) {
    const chunkLen = Math.min(blockSize, n - offset);
    // Skip completely silent blocks for instant performance on sparse foley stems
    let active = false;
    for (let i = 0; i < chunkLen; i++) {
      if (Math.abs(src[offset + i]) > 1e-8) {
        active = true;
        break;
      }
    }
    if (!active) continue;

    xRe.fill(0);
    xIm.fill(0);
    for (let i = 0; i < chunkLen; i++) {
      xRe[i] = src[offset + i];
    }

    fftRadix2(xRe, xIm, false);

    for (let i = 0; i < fftSize; i++) {
      const ar = xRe[i];
      const ai = xIm[i];
      const br = hRe[i];
      const bi = hIm[i];
      xRe[i] = ar * br - ai * bi;
      xIm[i] = ar * bi + ai * br;
    }

    fftRadix2(xRe, xIm, true);

    const writeEnd = Math.min(n, offset + fftSize);
    for (let i = offset, j = 0; i < writeEnd; i++, j++) {
      out[i] += xRe[j];
    }
  }
}

/**
 * Apply deterministic pure-Float32 Detective Room Convolution Reverb (`applyRoomReverb`)
 * to stereo Float32 buffers `(bufL, bufR)`.
 *
 * @param {Float32Array} bufL
 * @param {Float32Array} bufR
 * @param {number} sr - Sample rate (default 48000)
 * @param {number} wetAmount - Wet reverb mix in [0, 1] (default 0.22)
 * @param {{ seed?: number, rt60?: number, dampingHz?: number, roomSize?: number, ir?: object, wetOnly?: boolean }} opts
 * @returns {[Float32Array, Float32Array]}
 */
export function applyRoomReverb(bufL, bufR, sr = 48000, wetAmount = 0.22, opts = {}) {
  const n = bufL?.length ?? 0;
  const wet = clamp(Number.isFinite(wetAmount) ? wetAmount : 0.22, 0, 1);
  if (n === 0) return [new Float32Array(0), new Float32Array(0)];

  if (wet <= 1e-5) {
    if (opts.wetOnly) return [new Float32Array(n), new Float32Array(n)];
    return [new Float32Array(bufL), new Float32Array(bufR)];
  }

  const { fftSize, blockSize, hLr, hLi, hRr, hRi } = getCachedIrSpectrum(sr, opts);
  const convL = new Float32Array(n);
  const convR = new Float32Array(n);

  convolveChannelOverlapAdd(bufL, convL, hLr, hLi, fftSize, blockSize);
  convolveChannelOverlapAdd(bufR, convR, hRr, hRi, fftSize, blockSize);

  // Gentle cross-bleed (12%) between L/R reflections so room feels cohesive without collapsing stereo pan
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  if (opts.wetOnly) {
    for (let i = 0; i < n; i++) {
      outL[i] = (convL[i] * 0.88 + convR[i] * 0.12) * wet;
      outR[i] = (convR[i] * 0.88 + convL[i] * 0.12) * wet;
    }
    return [outL, outR];
  }

  const dry = 1 - wet * 0.35;
  for (let i = 0; i < n; i++) {
    const rL = convL[i] * 0.88 + convR[i] * 0.12;
    const rR = convR[i] * 0.88 + convL[i] * 0.12;
    outL[i] = bufL[i] * dry + rL * wet;
    outR[i] = bufR[i] * dry + rR * wet;
  }
  return [outL, outR];
}

/** Generate a stereo detective-room impulse response as [Float32Array, Float32Array] (compat wrapper). */
export function makeDarkRoomIR(sr = 48000, seed = 7) {
  const { irL, irR } = buildRoomIR(sr, { seed });
  return [irL, irR];
}

/**
 * Render deterministic ambient room tone ('lamp_hum' | 'tape_hiss' | 'night_office' | 'distant_rain' | 'clock_tick' | 'none').
 */
export function renderRoomTone(kind = 'lamp_hum', durationSec = 5, sr = 48000, seed = 407) {
  const n = Math.max(1, Math.ceil(Math.max(0.05, durationSec) * sr));
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  if (kind === 'none') {
    return {
      sampleRate: sr,
      length: n,
      numberOfChannels: 2,
      channels: [L, R],
      getChannelData(ch) {
        return this.channels[ch];
      },
    };
  }

  const nL = noiseGen(hashSeed('roomL', kind, seed));
  const nR = noiseGen(hashSeed('roomR', kind, seed));
  const rng = mulberry32(hashSeed('roomRng', kind, seed));

  if (kind === 'lamp_hum') {
    const lpL = new Biquad('lp', 680, 0.7, sr);
    const lpR = new Biquad('lp', 680, 0.7, sr);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const flicker = 0.92 + 0.08 * Math.sin(2 * Math.PI * 0.37 * t + 0.4 * Math.sin(2 * Math.PI * 1.9 * t));
      const hum =
        (Math.sin(2 * Math.PI * 60 * t) * 0.038 +
          Math.sin(2 * Math.PI * 120 * t) * 0.022 +
          Math.sin(2 * Math.PI * 180 * t) * 0.008) *
        flicker;
      L[i] = hum + lpL.run(nL()) * 0.012;
      R[i] = hum + lpR.run(nR()) * 0.012;
    }
  } else if (kind === 'tape_hiss') {
    const bpL = new Biquad('bp', 2200, 0.55, sr);
    const bpR = new Biquad('bp', 2200, 0.55, sr);
    const lpL = new Biquad('lp', 4800, 0.7, sr);
    const lpR = new Biquad('lp', 4800, 0.7, sr);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const wow = 1 + 0.08 * Math.sin(2 * Math.PI * 0.45 * t);
      L[i] = lpL.run(bpL.run(nL())) * 0.028 * wow + nL() * 0.004;
      R[i] = lpR.run(bpR.run(nR())) * 0.028 * wow + nR() * 0.004;
    }
  } else if (kind === 'night_office') {
    const lpL = new Biquad('lp', 320, 0.7, sr);
    const lpR = new Biquad('lp', 320, 0.7, sr);
    let bL = 0;
    let bR = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      bL = bL * 0.97 + nL() * 0.04;
      bR = bR * 0.97 + nR() * 0.04;
      const ballast = Math.sin(2 * Math.PI * 58 * t) * 0.008;
      L[i] = lpL.run(bL) * 0.65 + ballast;
      R[i] = lpR.run(bR) * 0.65 + ballast;
    }
  } else if (kind === 'distant_rain') {
    const lpL = new Biquad('lp', 1800, 0.65, sr);
    const lpR = new Biquad('lp', 1800, 0.65, sr);
    const hpL = new Biquad('hp', 240, 0.7, sr);
    const hpR = new Biquad('hp', 240, 0.7, sr);
    const drops = Math.ceil(durationSec * 14);
    for (let k = 0; k < drops; k++) {
      const dt = rng() * Math.max(0.05, durationSec - 0.03);
      const ch = rng() < 0.5 ? L : R;
      grain(ch, sr, nL, dt, 0.015 + rng() * 0.02, 0.003);
    }
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const swell = 0.85 + 0.15 * Math.sin(2 * Math.PI * 0.14 * t);
      L[i] = hpL.run(lpL.run(L[i] + nL() * 0.022)) * swell;
      R[i] = hpR.run(lpR.run(R[i] + nR() * 0.022)) * swell;
    }
  } else if (kind === 'clock_tick') {
    const lpL = new Biquad('lp', 360, 0.7, sr);
    const lpR = new Biquad('lp', 360, 0.7, sr);
    const bpTick = new Biquad('bp', 2400, 2.2, sr);
    const tickTmp = new Float32Array(n);
    const totalTicks = Math.floor(durationSec);
    for (let sec = 0; sec <= totalTicks; sec++) {
      const idx = Math.round((sec + 0.12) * sr);
      if (idx + 8 < n) {
        const amp = sec % 2 === 0 ? 0.075 : 0.052;
        grain(tickTmp, sr, nL, idx / sr, amp, 0.0018);
      }
    }
    for (let i = 0; i < n; i++) {
      const tick = bpTick.run(tickTmp[i]);
      const airL = lpL.run(nL()) * 0.012;
      const airR = lpR.run(nR()) * 0.012;
      L[i] = airL + tick * 0.75;
      R[i] = airR + tick * 0.45;
    }
  }

  const fade = Math.min(Math.floor(n / 4), Math.round(0.04 * sr));
  for (let i = 0; i < fade; i++) {
    const u = i / fade;
    L[i] *= u;
    R[i] *= u;
    L[n - 1 - i] *= u;
    R[n - 1 - i] *= u;
  }

  return {
    sampleRate: sr,
    length: n,
    numberOfChannels: 2,
    channels: [L, R],
    getChannelData(ch) {
      return this.channels[ch];
    },
  };
}

function processDiegeticMono(samples, sr, kind) {
  const n = samples.length;
  const out = new Float32Array(n);
  const noise = noiseGen(hashSeed('diegetic', kind, n));

  let hpHz = 360;
  let lpHz = 3100;
  let drive = 1.6;
  let hissAmp = 0.008;
  let wowDepth = 0;

  if (kind === 'cassette') {
    hpHz = 160;
    lpHz = 4600;
    drive = 1.35;
    hissAmp = 0.016;
    wowDepth = 0.06;
  } else if (kind === 'police_radio') {
    hpHz = 480;
    lpHz = 2650;
    drive = 2.4;
    hissAmp = 0.028;
  }

  const hp = new Biquad('hp', hpHz, 0.85, sr);
  const lp1 = new Biquad('lp', lpHz, 0.85, sr);
  const lp2 = new Biquad('lp', lpHz, 0.7, sr);
  const bpSquelch = new Biquad('bp', 1750, 1.4, sr);

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const x = Number.isFinite(samples[i]) ? samples[i] : 0;
    const mod = wowDepth > 0 ? 1 + wowDepth * Math.sin(2 * Math.PI * 1.4 * t) : 1;
    let y = lp2.run(lp1.run(hp.run(x))) * mod;
    y = Math.tanh(y * drive) / Math.tanh(drive);
    y += bpSquelch.run(noise()) * hissAmp;
    out[i] = y;
  }

  const clickAmp = kind === 'police_radio' ? 0.22 : 0.14;
  grain(out, sr, noise, 0.002, clickAmp, 0.003);
  if (n / sr > 0.06) {
    grain(out, sr, noise, n / sr - 0.024, clickAmp * 0.9, 0.0035);
  }
  if (kind === 'police_radio' && n / sr > 0.12) {
    const chirpStart = Math.max(0, Math.floor((n / sr - 0.08) * sr));
    const chirpLen = Math.min(n - chirpStart, Math.round(0.045 * sr));
    for (let j = 0; j < chirpLen; j++) {
      const env = Math.sin((Math.PI * j) / chirpLen);
      out[chirpStart + j] += Math.sin((2 * Math.PI * 1480 * j) / sr) * env * 0.09;
    }
  }

  for (let i = 0; i < n; i++) {
    out[i] = clamp(out[i], -0.98, 0.98);
  }
  return out;
}

/**
 * Apply diegetic archive playback processing ('telephone' | 'cassette' | 'police_radio').
 * Accepts either a mono Float32Array or an array of channels Float32Array[].
 */
export function applyDiegeticFx(samples, sr = 48000, kind = 'telephone') {
  if (Array.isArray(samples)) {
    return samples.map((ch) => processDiegeticMono(ch, sr, kind));
  }
  return processDiegeticMono(samples, sr, kind);
}

/**
 * Render foley events offline using pure Float32 DSP (works identically in Node.js and browsers).
 * events: [{ t, kind, pan, panFrom, panTo, x, fromX, toX, distance, gain, duration, seed }]
 */
export function renderFoleyOffline(
  events = [],
  durationSec = 10,
  { sampleRate = 48000, boardWidth = 16, falloff = 9, volume = 1, seed = 407, from = 0 } = {}
) {
  const start = Math.max(0, Number(from) || 0);
  const dur = Math.max(0.1, Number(durationSec) || 10);
  const totalSec = start + dur;
  const totalN = Math.max(1, Math.ceil(totalSec * sampleRate));

  const dryL = new Float32Array(totalN);
  const dryR = new Float32Array(totalN);
  const wetInL = new Float32Array(totalN);
  const wetInR = new Float32Array(totalN);

  const rrCounts = new Map();
  const sorted = [...(Array.isArray(events) ? events : [])].sort((a, b) => (a.t ?? 0) - (b.t ?? 0));

  for (let idx = 0; idx < sorted.length; idx++) {
    const ev = sorted[idx];
    if (!ev || !Number.isFinite(ev.t) || ev.t < 0 || ev.t >= totalSec) continue;
    const kind = normalizeFoleyKind(ev.kind || 'paper_rustle');
    const rr = rrCounts.get(kind) ?? 0;
    rrCounts.set(kind, rr + 1);

    const distance = Math.max(0, Number.isFinite(ev.distance) ? ev.distance : 0);
    const distAtten = 1 / (1 + Math.pow(distance / falloff, 2));
    if (distAtten < 0.02) continue;

    const evSeed = Number.isInteger(ev.seed) ? ev.seed : hashSeed(kind, seed, idx);
    const { buf, level } = synthFoley(kind, {
      seed: evSeed,
      sr: sampleRate,
      duration: ev.duration ?? null,
      distance,
      rrIndex: rr,
    });

    const userGain = Number.isFinite(ev.gain) ? ev.gain : 1.0;
    const totalGain = level * distAtten * userGain * volume;

    // Distance-scaled detective room convolution reverb wet mix (14–28%)
    const wetShare = clamp(0.14 + (distance / (falloff * 1.35)) * 0.14, 0.14, 0.28);
    const dryShare = 1 - wetShare * 0.35;

    let panStart = Number.isFinite(ev.pan) ? ev.pan : ev.x != null ? boardXToPan(ev.x, boardWidth) : 0;
    let panEnd = panStart;
    if (DYNAMIC_PAN_KINDS.has(kind)) {
      if (Number.isFinite(ev.panFrom) && Number.isFinite(ev.panTo)) {
        panStart = ev.panFrom;
        panEnd = ev.panTo;
      } else if (Number.isFinite(ev.fromX) && Number.isFinite(ev.toX)) {
        panStart = boardXToPan(ev.fromX, boardWidth);
        panEnd = boardXToPan(ev.toX, boardWidth);
      }
    }
    panStart = clamp(panStart, -0.65, 0.65);
    panEnd = clamp(panEnd, -0.65, 0.65);

    const i0 = Math.floor(ev.t * sampleRate);
    const len = buf.length;
    for (let j = 0; j < len && i0 + j < totalN; j++) {
      const u = len > 1 ? j / (len - 1) : 0;
      const pan = lerp(panStart, panEnd, u);
      const angle = ((pan + 1) * Math.PI) / 4;
      const gL = Math.cos(angle);
      const gR = Math.sin(angle);
      const s = buf[j] * totalGain;
      dryL[i0 + j] += s * gL * dryShare;
      dryR[i0 + j] += s * gR * dryShare;
      wetInL[i0 + j] += s * gL * wetShare;
      wetInR[i0 + j] += s * gR * wetShare;
    }
  }

  const [revL, revR] = applyRoomReverb(wetInL, wetInR, sampleRate, 1.0, {
    seed,
    rt60: 0.32,
    dampingHz: 3100,
    wetOnly: true,
  });

  const outN = Math.max(1, Math.ceil(dur * sampleRate));
  const startIdx = Math.min(totalN - 1, Math.round(start * sampleRate));
  const outL = new Float32Array(outN);
  const outR = new Float32Array(outN);

  for (let i = 0; i < outN && startIdx + i < totalN; i++) {
    const l = dryL[startIdx + i] + revL[startIdx + i];
    const r = dryR[startIdx + i] + revR[startIdx + i];
    outL[i] = Math.tanh(Number.isFinite(l) ? l : 0) * 0.96;
    outR[i] = Math.tanh(Number.isFinite(r) ? r : 0) * 0.96;
  }

  if (start > 0) {
    const fadeN = Math.min(outN, Math.round(0.015 * sampleRate));
    for (let i = 0; i < fadeN; i++) {
      const u = i / fadeN;
      outL[i] *= u;
      outR[i] *= u;
    }
  }

  return {
    sampleRate,
    length: outN,
    numberOfChannels: 2,
    channels: [outL, outR],
    getChannelData(ch) {
      return this.channels[ch];
    },
  };
}

/**
 * Encode Float32 channels or an AudioBuffer-like object into 16-bit PCM RIFF/WAVE bytes.
 * Supports both encodeWav16(audioBuffer) and encodeWav16(channels, sampleRate).
 */
export function encodeWav16(channelsOrBuffer, sampleRate = 48000) {
  let chs;
  let sr = sampleRate;
  let len;

  if (Array.isArray(channelsOrBuffer)) {
    chs = channelsOrBuffer;
    len = chs[0]?.length ?? 0;
  } else if (channelsOrBuffer instanceof Float32Array) {
    chs = [channelsOrBuffer];
    len = channelsOrBuffer.length;
  } else if (channelsOrBuffer && typeof channelsOrBuffer === 'object') {
    sr = channelsOrBuffer.sampleRate || sampleRate;
    const numCh = channelsOrBuffer.numberOfChannels || channelsOrBuffer.channels?.length || 1;
    chs =
      channelsOrBuffer.channels ||
      Array.from({ length: numCh }, (_, c) => channelsOrBuffer.getChannelData(c));
    len = channelsOrBuffer.length ?? chs[0]?.length ?? 0;
  } else {
    throw new TypeError('encodeWav16 expects Float32Array[] or an AudioBuffer-like object.');
  }

  const numCh = Math.max(1, chs.length);
  const dataBytes = len * numCh * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, numCh, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * numCh * 2, true);
  v.setUint16(32, numCh * 2, true);
  v.setUint16(34, 16, true);
  writeStr(36, 'data');
  v.setUint32(40, dataBytes, true);

  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const raw = chs[c]?.[i];
      const s = clamp(Number.isFinite(raw) ? raw : 0, -1, 1);
      v.setInt16(off, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
      off += 2;
    }
  }
  return new Uint8Array(buf);
}

/**
 * Live Web Audio foley + room-tone player for interactive browser preview.
 */
export class CaseSound {
  constructor({ falloff = 9, boardWidth = 16, volume = 1, maxVoices = 12, seed = 407 } = {}) {
    this.falloff = falloff;
    this.boardWidth = boardWidth;
    this.volume = volume;
    this.maxVoices = maxVoices;
    this.seed = seed;
    this.ctx = null;
    this.master = null;
    this.dryBus = null;
    this.wetBus = null;
    this.muted = false;
    this.voices = [];
    this.rrCounts = new Map();
    this.roomNode = null;
  }

  unlock(sharedCtx = null) {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return null;
      this.ctx = sharedCtx || (() => {
        try {
          return new AC({ sampleRate: 48000, latencyHint: 'interactive' });
        } catch {
          return new AC();
        }
      })();

      this.dryBus = this.ctx.createGain();
      this.wetBus = this.ctx.createGain();
      const conv = this.ctx.createConvolver();
      conv.normalize = false;
      const { irL, irR } = buildRoomIR(this.ctx.sampleRate, { seed: this.seed });
      const irBuf = this.ctx.createBuffer(2, irL.length, this.ctx.sampleRate);
      irBuf.getChannelData(0).set(irL);
      irBuf.getChannelData(1).set(irR);
      conv.buffer = irBuf;

      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 1.0;

      const shaper = this.ctx.createWaveShaper();
      const curve = new Float32Array(2049);
      for (let i = 0; i < curve.length; i++) {
        const x = (i / 1024 - 1) * 1.5;
        curve[i] = Math.tanh(x) * 0.96;
      }
      shaper.curve = curve;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;

      this.dryBus.connect(shaper);
      this.wetBus.connect(conv);
      conv.connect(wetGain);
      wetGain.connect(shaper);
      shaper.connect(this.master);
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  setMuted(m) {
    this.muted = Boolean(m);
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  play(kind, { pan = null, x = null, panFrom = null, panTo = null, distance = 0, duration = null, gain = 1, seed = null } = {}) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return false;
    const now = this.ctx.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
    if (this.voices.length >= this.maxVoices) return false;

    const k = normalizeFoleyKind(kind);
    const rr = this.rrCounts.get(k) ?? 0;
    this.rrCounts.set(k, rr + 1);

    const distAtten = 1 / (1 + Math.pow(Math.max(0, distance) / this.falloff, 2));
    if (distAtten < 0.02) return false;

    const { buf, level } = synthFoley(k, {
      seed: seed ?? hashSeed(k, this.seed, rr),
      sr: this.ctx.sampleRate,
      duration,
      distance,
      rrIndex: rr,
    });

    const ab = this.ctx.createBuffer(1, buf.length, this.ctx.sampleRate);
    ab.getChannelData(0).set(buf);
    const src = this.ctx.createBufferSource();
    src.buffer = ab;

    const panner = this.ctx.createStereoPanner();
    const p0 = clamp(
      panFrom ?? pan ?? (x != null ? boardXToPan(x, this.boardWidth) : 0),
      -0.65,
      0.65
    );
    panner.pan.setValueAtTime(p0, now);
    if (DYNAMIC_PAN_KINDS.has(k) && panTo != null) {
      panner.pan.linearRampToValueAtTime(clamp(panTo, -0.65, 0.65), now + ab.duration);
    }

    const wetShare = clamp(0.14 + (distance / (this.falloff * 1.35)) * 0.14, 0.14, 0.28);
    const gDry = this.ctx.createGain();
    const gWet = this.ctx.createGain();
    const total = level * distAtten * gain;
    gDry.gain.value = total * (1 - wetShare * 0.35);
    gWet.gain.value = total * wetShare;

    src.connect(panner);
    panner.connect(gDry);
    panner.connect(gWet);
    gDry.connect(this.dryBus);
    gWet.connect(this.wetBus);
    src.start(now + 0.004);

    this.voices.push({ src, end: now + ab.duration + 0.02 });
    return true;
  }

  startRoomTone(kind = 'lamp_hum', { gain = 0.28, seed = this.seed } = {}) {
    this.stopRoomTone();
    if (!this.ctx || kind === 'none') return;
    const rt = renderRoomTone(kind, 6.0, this.ctx.sampleRate, seed);
    const ab = this.ctx.createBuffer(2, rt.length, this.ctx.sampleRate);
    ab.getChannelData(0).set(rt.channels[0]);
    ab.getChannelData(1).set(rt.channels[1]);
    const src = this.ctx.createBufferSource();
    src.buffer = ab;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.dryBus);
    src.start();
    this.roomNode = { src, gain: g };
  }

  stopRoomTone() {
    if (this.roomNode) {
      try {
        this.roomNode.src.stop();
      } catch {
        // already stopped
      }
      this.roomNode = null;
    }
  }

  stopAll() {
    this.stopRoomTone();
    for (const v of this.voices) {
      try {
        v.src.stop();
      } catch {
        // already stopped
      }
    }
    this.voices = [];
  }
}
