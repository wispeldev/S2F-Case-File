/**
 * CaseFile v2.0 Minimalist Multi-Genre Documentary Score Engine (Pure Float32 DSP + Live Web Audio)
 *
 * Replaces busy looping piano lines with 7 distinct, restrained, atmospheric documentary profiles
 * mixed gently so narration and tactile foley always breathe, with smooth mid-timeline crossfades:
 *  1. 'noir-investigation'    : deep sparse warm sub-drone + very sparse low bass pulse only on tension peaks
 *  2. 'horror-dread'          : ultra-low ominous rumble, ghostly bowed metallic/string harmonics, uneasy silence pockets
 *  3. 'mystery-curiosity'     : Vox/Lemmino-style airy plucked marimba/pizzicato pulse + warm soft pad
 *  4. 'thriller-urgent'       : tight muted rhythmic low-end tick/pulse for chases, deadlines, fast reveals
 *  5. 'somber-tragic'         : slow sustained deep cello/string swells + very rare distant warm felt-piano single notes
 *  6. 'uplifting-resolution'  : warm major-7th acoustic/felt bloom + hopeful airy pad
 *  7. 'historical-archival'   : warm vintage tape-saturated analog organ/strings with gentle documentary warmth
 *
 * Explicit dramatic cues:
 * - 'music_profile' : smooth equal-power crossfade to target profile over cue.duration
 * - 'riser'         : filtered noise sweep + rising pitch swell over cue.duration
 * - 'silence_drop'  : clean gain duck to -48 dB over 40 ms with crisp recovery
 * - 'reveal_hit'    : warm 50-85 Hz cinematic sub-bass thump
 *
 * Soft tanh limiter ceiling, zero NaNs, deterministic by seed, works in both Node.js and browsers.
 */

import { MUSIC_PROFILES as CONTRACT_MUSIC_PROFILES } from './case-contract.js';
import { Biquad, hashSeed, mulberry32, noiseGen } from './case-sound.js';

export const MUSIC_PROFILES = CONTRACT_MUSIC_PROFILES;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

export function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Sample piecewise-linear tension curve [{ t, value }] at timestamp t.
 */
export function sampleTension(curve, t, totalDur = 30) {
  if (!Array.isArray(curve) || curve.length === 0) {
    const u = clamp(t / Math.max(1, totalDur), 0, 1);
    return clamp(0.18 + 0.62 * Math.sin(u * Math.PI * 0.85), 0, 1);
  }
  const pts = curve.length === 1 ? curve : [...curve].sort((a, b) => a.t - b.t);
  if (t <= pts[0].t) return clamp(pts[0].value, 0, 1);
  if (t >= pts[pts.length - 1].t) return clamp(pts[pts.length - 1].value, 0, 1);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = Math.max(1e-6, b.t - a.t);
      return clamp(lerp(a.value, b.value, (t - a.t) / span), 0, 1);
    }
  }
  return clamp(pts[pts.length - 1].value, 0, 1);
}

function normalizeProfile(name) {
  return MUSIC_PROFILES.includes(name) ? name : 'noir-investigation';
}

function addMonoPanned(L, R, buf, startIdx, gain, pan) {
  const angle = ((clamp(pan, -1, 1) + 1) * Math.PI) / 4;
  const gL = Math.cos(angle) * gain;
  const gR = Math.sin(angle) * gain;
  const i0 = Math.max(0, startIdx);
  const off = i0 - startIdx;
  const maxN = Math.min(buf.length - off, L.length - i0);
  for (let i = 0; i < maxN; i++) {
    const s = buf[i + off];
    L[i0 + i] += s * gL;
    R[i0 + i] += s * gR;
  }
}

/** Synthesize a single warm distant felt-piano note (used very rarely in somber/uplifting profiles). */
function synthDistantFeltNote(midi, sr, seed, dur = 3.2) {
  const f0 = midiToHz(midi);
  const n = Math.max(1, Math.ceil(dur * sr));
  const out = new Float32Array(n);
  const r = mulberry32(hashSeed('felt-note', midi, seed));
  const detunes = [0, 0.75, -0.65];
  const osc = [];

  for (let s = 0; s < detunes.length; s++) {
    const mult = Math.pow(2, detunes[s] / 1200);
    const sGain = s === 0 ? 0.54 : 0.23;
    for (let h = 1; h <= 4; h++) {
      const fh = f0 * mult * h * Math.sqrt(1 + 0.00016 * h * h);
      if (fh > sr * 0.4) continue;
      osc.push({
        w: (2 * Math.PI * fh) / sr,
        ph: r() * Math.PI * 2,
        env: Math.pow(h, -2.4) * sGain,
        dec: Math.exp(-1 / (Math.max(0.12, (dur * 0.42) / Math.pow(h, 0.78)) * sr)),
      });
    }
  }

  const lp = new Biquad('lp', clamp(760 + (midi - 48) * 10, 580, 1450), 0.7, sr);
  const attN = Math.max(1, Math.round(0.018 * sr));
  const tail0 = Math.floor(n * 0.8);
  let peak = 1e-6;

  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < osc.length; j++) {
      const o = osc[j];
      sum += Math.sin(o.ph) * o.env;
      o.ph += o.w;
      o.env *= o.dec;
    }
    let y = lp.run(sum);
    if (i < attN) {
      const u = i / attN;
      y *= u * u * (3 - 2 * u);
    }
    if (i >= tail0) {
      const u = 1 - (i - tail0) / Math.max(1, n - tail0);
      y *= u * u * (3 - 2 * u);
    }
    out[i] = y;
    peak = Math.max(peak, Math.abs(y));
  }

  const norm = 0.85 / peak;
  for (let i = 0; i < n; i++) out[i] *= norm;
  return out;
}

/** Synthesize a warm woody marimba / soft pizzicato pluck for 'mystery-curiosity'. */
function synthAiryPluck(midi, sr, seed, dur = 1.15) {
  const f0 = midiToHz(midi);
  const n = Math.max(1, Math.ceil(dur * sr));
  const out = new Float32Array(n);
  const lp = new Biquad('lp', clamp(f0 * 4.2, 750, 2600), 0.75, sr);
  const r = mulberry32(hashSeed('pluck', midi, seed));
  const ph1 = r() * 0.4;
  const ph2 = r() * 1.2;

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const att = smoothstep(0, 0.004, t);
    const e1 = Math.exp(-t / 0.24);
    const e2 = Math.exp(-t / 0.055);
    const e3 = Math.exp(-t / 0.018);
    // Warm marimba bar fundamental + 4th-harmonic wood overtone (subtle)
    const s =
      Math.sin(2 * Math.PI * f0 * t + ph1) * e1 +
      Math.sin(2 * Math.PI * f0 * 2.0 * t + ph2) * 0.24 * e2 +
      Math.sin(2 * Math.PI * f0 * 3.98 * t) * 0.1 * e3;
    out[i] = lp.run(s) * att;
  }
  return out;
}

/** Synthesize a deep slow bowed cello / string swell. */
function synthStringSwell(midi, sr, seed, dur = 4.6) {
  const f0 = midiToHz(midi);
  const n = Math.max(1, Math.ceil(dur * sr));
  const out = new Float32Array(n);
  const r = mulberry32(hashSeed('swell', midi, seed));
  const lp = new Biquad('lp', clamp(f0 * 3.4, 300, 1180), 0.8, sr);
  let ph1 = r() * Math.PI * 2;
  let ph2 = ph1 + 1.4;

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const vib = 1 + 0.003 * Math.sin(2 * Math.PI * 4.4 * t);
    ph1 += (2 * Math.PI * f0 * vib) / sr;
    ph2 += (2 * Math.PI * f0 * 1.0038 * vib) / sr;
    const w1 = Math.sin(ph1) + 0.36 * Math.sin(2 * ph1) + 0.14 * Math.sin(3 * ph1);
    const w2 = Math.sin(ph2) + 0.3 * Math.sin(2 * ph2) + 0.1 * Math.sin(3 * ph2);
    const bowIn = smoothstep(0, Math.min(1.1, dur * 0.32), t);
    const bowOut = 1 - smoothstep(Math.max(0.2, dur - Math.min(1.4, dur * 0.35)), dur, t);
    out[i] = lp.run((w1 + w2) * 0.34) * bowIn * bowOut;
  }
  return out;
}

/** Subtle stereo hall diffusion for documentary spaciousness. */
function applyDarkHall(L, R, sr) {
  const n = L.length;
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  const tapsL = [
    [Math.round(0.031 * sr), 0.24],
    [Math.round(0.071 * sr), 0.16],
    [Math.round(0.123 * sr), 0.1],
    [Math.round(0.187 * sr), 0.06],
  ];
  const tapsR = [
    [Math.round(0.039 * sr), 0.24],
    [Math.round(0.083 * sr), 0.16],
    [Math.round(0.137 * sr), 0.1],
    [Math.round(0.203 * sr), 0.06],
  ];
  const lpL = new Biquad('lp', 2000, 0.65, sr);
  const lpR = new Biquad('lp', 2000, 0.65, sr);

  for (let i = 0; i < n; i++) {
    let wL = 0;
    let wR = 0;
    for (let k = 0; k < tapsL.length; k++) {
      const [dL, gL] = tapsL[k];
      const [dR, gR] = tapsR[k];
      if (i >= dL) wL += R[i - dL] * gL;
      if (i >= dR) wR += L[i - dR] * gR;
    }
    outL[i] = L[i] * 0.86 + lpL.run(wL) * 0.54;
    outR[i] = R[i] * 0.86 + lpR.run(wR) * 0.54;
  }
  return [outL, outR];
}

// ---------------------------------------------------------------------------
// 7 Distinct Minimalist Documentary Profile Renderers
// ---------------------------------------------------------------------------

/**
 * 1. noir-investigation:
 * Deep sparse warm sub-drone + very sparse low bass pulse only on tension peaks.
 */
function renderNoirInvestigation(n, sr, totalSec, tensionCurve, seed) {
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const droneLpL = new Biquad('lp', 210, 0.72, sr);
  const droneLpR = new Biquad('lp', 210, 0.72, sr);
  let phD1 = 0;
  let phD2 = 0.6;
  let phA2 = 1.5;
  let phEb = 2.2;

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const tens = sampleTension(tensionCurve, t, totalSec);
    const breathe = 0.78 + 0.22 * Math.sin(2 * Math.PI * 0.075 * t);
    phD1 += (2 * Math.PI * 36.71) / sr; // D1
    phD2 += (2 * Math.PI * 73.42) / sr; // D2
    phA2 += (2 * Math.PI * 110.0) / sr; // A2
    phEb += (2 * Math.PI * 77.78) / sr; // Eb2 subtle tension shade

    const tensionColor = smoothstep(0.42, 0.85, tens) * 0.16;
    const base =
      (Math.sin(phD1) * 0.48 +
        Math.sin(phD2) * 0.34 +
        Math.sin(phA2) * 0.11 +
        Math.sin(phEb) * tensionColor) *
      breathe;
    const drift = Math.sin(2 * Math.PI * 0.06 * t) * 0.08;
    const g = 0.22 + 0.11 * tens;
    L[i] += droneLpL.run(base) * g * (1 - drift);
    R[i] += droneLpR.run(base) * g * (1 + drift);
  }

  // Very sparse low bass pulse ONLY on tension peaks (tens > 0.52)
  const stepSec = 1.45;
  for (let pT = 0.4; pT < totalSec - 0.3; pT += stepSec) {
    const tens = sampleTension(tensionCurve, pT, totalSec);
    const peakAmt = smoothstep(0.52, 0.82, tens);
    if (peakAmt < 0.03) continue;
    const f = Math.floor(pT / stepSec) % 3 === 2 ? 77.78 : 73.42; // D2 / occasional Eb2
    const i0 = Math.floor(pT * sr);
    const len = Math.min(n - i0, Math.round(0.46 * sr));
    const amp = 0.14 * peakAmt;
    for (let j = 0; j < len; j++) {
      const jt = j / sr;
      const env = smoothstep(0, 0.015, jt) * Math.exp(-jt / 0.14);
      const s = (Math.sin(2 * Math.PI * f * jt) + 0.22 * Math.sin(4 * Math.PI * f * jt)) * env * amp;
      L[i0 + j] += s;
      R[i0 + j] += s;
    }
  }

  // Rare quiet distant cello root breath every ~6.5s when tension is moderate
  const celloCache = new Map();
  const getCello = (m) => {
    if (!celloCache.has(m)) celloCache.set(m, synthStringSwell(m, sr, seed, 4.4));
    return celloCache.get(m);
  };
  const roots = [38, 45, 38, 41];
  for (let idx = 0, t = 1.6; t < totalSec - 1.5; t += 6.4, idx++) {
    const tens = sampleTension(tensionCurve, t, totalSec);
    const amt = smoothstep(0.3, 0.65, tens) * 0.1;
    if (amt > 0.01) {
      addMonoPanned(L, R, getCello(roots[idx % roots.length]), Math.floor(t * sr), amt, idx % 2 === 0 ? -0.18 : 0.18);
    }
  }

  return [L, R];
}

/**
 * 2. horror-dread:
 * Ultra-low ominous rumble, ghostly bowed metallic/string harmonics, stark uneasy silence pockets.
 */
function renderHorrorDread(n, sr, totalSec, tensionCurve, seed) {
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const noise = noiseGen(hashSeed('horror-noise', seed));
  const rumbleLp = new Biquad('lp', 95, 0.8, sr);
  const ghostBpL = new Biquad('bp', 1180, 3.4, sr);
  const ghostBpR = new Biquad('bp', 1245, 3.6, sr);

  let ph1 = 0;
  let ph2 = 1.1;
  let phH1 = 0.2;
  let phH2 = 2.0;

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const tens = sampleTension(tensionCurve, t, totalSec);

    // Uneasy silence pocket modulator: periodically recedes into stark near-silence
    const pocketWave = Math.sin(2 * Math.PI * 0.11 * t + 0.8 * Math.sin(2 * Math.PI * 0.043 * t));
    const pocket = lerp(0.14, 1.0, smoothstep(-0.55, 0.35, pocketWave));

    // Ultra-low beating ominous rumble (C1 32.7 Hz + 33.35 Hz slow interference)
    ph1 += (2 * Math.PI * 32.7) / sr;
    ph2 += (2 * Math.PI * 33.35) / sr;
    const sub = (Math.sin(ph1) * 0.55 + Math.sin(ph2) * 0.45) * 0.24;
    const airRumble = rumbleLp.run(noise()) * 0.22;
    const low = (sub + airRumble) * (0.7 + 0.45 * tens) * pocket;

    // Ghostly bowed metallic/string harmonics (uneasy minor-2nd / tritone overtones)
    const ghostAmt = smoothstep(0.28, 0.82, tens) * pocket;
    let gL = 0;
    let gR = 0;
    if (ghostAmt > 0.005) {
      const f1 = 554.37 * (1 + 0.004 * Math.sin(2 * Math.PI * 0.27 * t)); // C#5
      const f2 = 739.99 * (1 + 0.0045 * Math.cos(2 * Math.PI * 0.19 * t)); // F#5
      phH1 += (2 * Math.PI * f1) / sr;
      phH2 += (2 * Math.PI * f2) / sr;
      const swell = 0.45 + 0.55 * Math.sin(2 * Math.PI * 0.16 * t);
      const bowAir = noise() * 0.16;
      gL = (Math.sin(phH1) * 0.45 + ghostBpL.run(bowAir)) * swell * ghostAmt * 0.095;
      gR = (Math.sin(phH2) * 0.42 + ghostBpR.run(bowAir)) * swell * ghostAmt * 0.095;
    }

    L[i] = low + gL;
    R[i] = low + gR;
  }

  return [L, R];
}

/**
 * 3. mystery-curiosity:
 * Vox/Lemmino-style airy plucked marimba/pizzicato pulse + warm soft pad.
 */
function renderMysteryCuriosity(n, sr, totalSec, tensionCurve, seed) {
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const padLp = new Biquad('lp', 620, 0.7, sr);

  // Warm airy D-Dorian pad (D2, A2, E3, F3 gentle breath)
  let phD = 0;
  let phA = 0.9;
  let phE = 1.7;
  let phF = 2.4;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const tens = sampleTension(tensionCurve, t, totalSec);
    const breathe = 0.78 + 0.22 * Math.sin(2 * Math.PI * 0.11 * t);
    phD += (2 * Math.PI * 73.42) / sr;
    phA += (2 * Math.PI * 110.0) / sr;
    phE += (2 * Math.PI * 164.81) / sr;
    phF += (2 * Math.PI * 174.61) / sr;
    const pad = padLp.run(
      (Math.sin(phD) * 0.36 + Math.sin(phA) * 0.28 + Math.sin(phE) * 0.18 + Math.sin(phF) * 0.12) * breathe
    );
    const g = 0.16 + 0.08 * tens;
    L[i] = pad * g;
    R[i] = pad * g;
  }

  // Sparse airy plucked marimba/pizzicato curiosity pulse (with open rests so voiceover breathes)
  const pluckCache = new Map();
  const getPluck = (m) => {
    if (!pluckCache.has(m)) pluckCache.set(m, synthAiryPluck(m, sr, seed, 1.1));
    return pluckCache.get(m);
  };
  const stepSec = 0.375; // ~80 BPM 8th-note grid, sparsely populated
  const patterns = [
    [62, null, 69, null, 65, null, null, 67],
    [62, null, 67, null, 64, null, null, null],
    [60, null, 67, null, 65, null, 62, null],
    [62, null, 69, null, null, 72, null, null],
  ];
  const totalSteps = Math.floor((totalSec - 0.2) / stepSec);
  for (let s = 0; s < totalSteps; s++) {
    const bar = Math.floor(s / 8);
    const stepInBar = s % 8;
    const midi = patterns[bar % patterns.length][stepInBar];
    if (midi == null) continue;
    const noteT = 0.12 + s * stepSec;
    const tens = sampleTension(tensionCurve, noteT, totalSec);
    const vel = 0.1 + 0.08 * tens;
    const pan = stepInBar % 2 === 0 ? -0.22 : 0.24;
    addMonoPanned(L, R, getPluck(midi), Math.floor(noteT * sr), vel, pan);
  }

  return [L, R];
}

/**
 * 4. thriller-urgent:
 * Tight muted rhythmic low-end tick/pulse for chases, deadlines, fast reveals.
 */
function renderThrillerUrgent(n, sr, totalSec, tensionCurve, seed) {
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const noise = noiseGen(hashSeed('thriller-tick', seed));
  const droneLp = new Biquad('lp', 180, 0.75, sr);
  const tickBp = new Biquad('bp', 1450, 2.4, sr);

  // Taut low D1/A1 bed
  let phD = 0;
  let phA = 1.2;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const tens = sampleTension(tensionCurve, t, totalSec);
    phD += (2 * Math.PI * 36.71) / sr;
    phA += (2 * Math.PI * 55.0) / sr;
    const bed = droneLp.run(Math.sin(phD) * 0.52 + Math.sin(phA) * 0.24) * (0.17 + 0.12 * tens);
    L[i] = bed;
    R[i] = bed;
  }

  // Tight muted rhythmic low-end pulse + crisp wood/clock tick (108 BPM 8th-note grid)
  const stepSec = 60 / 108 / 2;
  const totalSteps = Math.floor((totalSec - 0.1) / stepSec);
  const rootSeq = [38, 38, 38, 38, 39, 39, 36, 36]; // D2 -> Eb2 -> C2
  for (let s = 0; s < totalSteps; s++) {
    const pt = 0.08 + s * stepSec;
    const tens = sampleTension(tensionCurve, pt, totalSec);
    const i0 = Math.floor(pt * sr);
    const accent = s % 4 === 0 ? 1.0 : s % 2 === 0 ? 0.65 : 0.36;
    const midi = rootSeq[Math.floor(s / 4) % rootSeq.length];
    const hz = midiToHz(midi);

    // Muted low bass pulse
    const pLen = Math.min(n - i0, Math.round(0.14 * sr));
    const amp = (0.09 + 0.12 * tens) * accent;
    for (let j = 0; j < pLen; j++) {
      const jt = j / sr;
      const env = smoothstep(0, 0.004, jt) * Math.exp(-jt / 0.042);
      const v = (Math.sin(2 * Math.PI * hz * jt) + 0.28 * Math.sin(4 * Math.PI * hz * jt)) * env * amp;
      L[i0 + j] += v;
      R[i0 + j] += v;
    }

    // Subtle tight muted rim/clock tick on alternating steps
    if (s % 2 === 0 || tens > 0.58) {
      const tLen = Math.min(n - i0, Math.round(0.028 * sr));
      const tAmp = (0.032 + 0.04 * tens) * (s % 4 === 0 ? 1.0 : 0.6);
      const pan = s % 4 === 0 ? -0.15 : 0.15;
      for (let j = 0; j < tLen; j++) {
        const jt = j / sr;
        const env = Math.exp(-jt / 0.0055);
        const tk = tickBp.run(noise() * env) * tAmp;
        L[i0 + j] += tk * (1 - pan);
        R[i0 + j] += tk * (1 + pan);
      }
    }
  }

  return [L, R];
}

/**
 * 5. somber-tragic:
 * Slow sustained deep cello/string swells + very rare distant warm felt-piano single notes.
 */
function renderSomberTragic(n, sr, totalSec, tensionCurve, seed) {
  const L = new Float32Array(n);
  const R = new Float32Array(n);

  // Subtle low warm sub foundation (A1 55 Hz)
  let phA1 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const breathe = 0.75 + 0.25 * Math.sin(2 * Math.PI * 0.065 * t);
    phA1 += (2 * Math.PI * 55.0) / sr;
    const sub = Math.sin(phA1) * 0.11 * breathe;
    L[i] = sub;
    R[i] = sub;
  }

  // Slow sustained mournful string chords (Am -> F -> Dm -> E7sus)
  const swellCache = new Map();
  const getSwell = (m) => {
    if (!swellCache.has(m)) swellCache.set(m, synthStringSwell(m, sr, seed, 5.6));
    return swellCache.get(m);
  };
  const chords = [
    [45, 52, 60], // A2 E3 C4
    [41, 48, 57], // F2 C3 A3
    [38, 45, 53], // D2 A2 F3
    [40, 47, 57], // E2 B2 A3
  ];
  for (let idx = 0, t = 0.15; t < totalSec - 0.8; t += 4.8, idx++) {
    const tens = sampleTension(tensionCurve, t, totalSec);
    const ch = chords[idx % chords.length];
    const g = 0.14 + 0.06 * tens;
    addMonoPanned(L, R, getSwell(ch[0]), Math.floor(t * sr), g, -0.18);
    addMonoPanned(L, R, getSwell(ch[1]), Math.floor((t + 0.12) * sr), g * 0.78, 0.18);
    addMonoPanned(L, R, getSwell(ch[2]), Math.floor((t + 0.28) * sr), g * 0.56, 0.06);
  }

  // Very rare distant warm felt-piano single notes (spaced ~6.4 seconds apart — NEVER a loop!)
  const feltCache = new Map();
  const getFelt = (m) => {
    if (!feltCache.has(m)) feltCache.set(m, synthDistantFeltNote(m, sr, seed, 3.6));
    return feltCache.get(m);
  };
  const lonelyNotes = [64, 60, 62, 57]; // E4, C4, D4, A3
  for (let idx = 0, t = 2.4; t < totalSec - 1.4; t += 6.4, idx++) {
    addMonoPanned(
      L,
      R,
      getFelt(lonelyNotes[idx % lonelyNotes.length]),
      Math.floor(t * sr),
      0.11,
      idx % 2 === 0 ? -0.24 : 0.24
    );
  }

  return [L, R];
}

/**
 * 6. uplifting-resolution:
 * Warm major-7th acoustic/felt bloom + hopeful airy pad for solved cases, justice, inspiration.
 */
function renderUpliftingResolution(n, sr, totalSec, tensionCurve, seed) {
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const padLpL = new Biquad('lp', 1050, 0.65, sr);
  const padLpR = new Biquad('lp', 1050, 0.65, sr);

  // Warm luminous Dmaj7 / Gmaj7 airy harmonic pad
  const chordProg = [
    [73.42, 146.83, 185.0, 220.0, 277.18], // Dmaj7 (D2 D3 F#3 A3 C#4)
    [98.0, 146.83, 196.0, 246.94, 293.66], // Gmaj7/D (G2 D3 G3 B3 D4)
    [110.0, 164.81, 220.0, 246.94, 329.63], // Asus2 (A2 E3 A3 B3 E4)
    [73.42, 146.83, 185.0, 220.0, 277.18], // Dmaj7
  ];
  const phases = [0, 0.5, 1.1, 1.9, 2.7];
  const barDur = 4.6;

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const tens = sampleTension(tensionCurve, t, totalSec);
    const barIdx = Math.floor(t / barDur);
    const barU = (t % barDur) / barDur;
    const cur = chordProg[barIdx % chordProg.length];
    const next = chordProg[(barIdx + 1) % chordProg.length];
    const xf = smoothstep(0.82, 1.0, barU);

    let sL = 0;
    let sR = 0;
    const breathe = 0.8 + 0.2 * Math.sin(2 * Math.PI * 0.1 * t);
    const weights = [0.36, 0.24, 0.18, 0.15, 0.12];
    for (let k = 0; k < 5; k++) {
      const f = lerp(cur[k], next[k], xf);
      phases[k] += (2 * Math.PI * f) / sr;
      const v = Math.sin(phases[k]) * weights[k];
      const pan = (k - 2) * 0.16;
      sL += v * (1 - pan);
      sR += v * (1 + pan);
    }
    const g = (0.18 + 0.08 * tens) * breathe;
    L[i] = padLpL.run(sL) * g;
    R[i] = padLpR.run(sR) * g;
  }

  // Gentle sparse acoustic/felt major-7th blooms (every ~4.6s)
  const feltCache = new Map();
  const getFelt = (m) => {
    if (!feltCache.has(m)) feltCache.set(m, synthDistantFeltNote(m, sr, seed, 3.0));
    return feltCache.get(m);
  };
  const blooms = [
    [62, 66, 73], // D4 F#4 C#5
    [67, 71, 74], // G4 B4 D5
    [64, 69, 71], // E4 A4 B4
    [62, 69, 73], // D4 A4 C#5
  ];
  for (let idx = 0, t = 0.6; t < totalSec - 1.2; t += barDur, idx++) {
    const notes = blooms[idx % blooms.length];
    notes.forEach((m, k) => {
      const nt = t + k * 0.42;
      if (nt < totalSec - 0.6) {
        addMonoPanned(L, R, getFelt(m), Math.floor(nt * sr), 0.085, lerp(-0.25, 0.25, k / 2));
      }
    });
  }

  return [L, R];
}

/**
 * 7. historical-archival:
 * Warm vintage tape-saturated analog organ/strings with gentle documentary warmth.
 */
function renderHistoricalArchival(n, sr, totalSec, tensionCurve, seed) {
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const noise = noiseGen(hashSeed('archival-tape', seed));
  const lpL = new Biquad('lp', 1480, 0.72, sr);
  const lpR = new Biquad('lp', 1480, 0.72, sr);
  const hpL = new Biquad('hp', 52, 0.7, sr);
  const hpR = new Biquad('hp', 52, 0.7, sr);

  // Nostalgic archival harmonium/organ chord progression (Cm -> Ab -> Eb -> Gsus)
  const chords = [
    [65.41, 130.81, 155.56, 196.0], // Cm
    [51.91, 103.83, 155.56, 207.65], // Ab
    [77.78, 155.56, 196.0, 233.08], // Eb
    [49.0, 146.83, 196.0, 246.94], // G
  ];
  const phases = [0, 0.4, 1.3, 2.2];
  const barDur = 5.0;

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const tens = sampleTension(tensionCurve, t, totalSec);
    const barIdx = Math.floor(t / barDur);
    const barU = (t % barDur) / barDur;
    const cur = chords[barIdx % chords.length];
    const next = chords[(barIdx + 1) % chords.length];
    const xf = smoothstep(0.84, 1.0, barU);

    // Subtle analog tape wow & flutter
    const wow = 1 + 0.0024 * Math.sin(2 * Math.PI * 0.42 * t) + 0.0009 * Math.sin(2 * Math.PI * 2.8 * t);
    const breathe = 0.84 + 0.16 * Math.sin(2 * Math.PI * 0.12 * t);

    let organ = 0;
    const weights = [0.42, 0.28, 0.19, 0.15];
    for (let k = 0; k < 4; k++) {
      const f = lerp(cur[k], next[k], xf) * wow;
      phases[k] += (2 * Math.PI * f) / sr;
      // Warm reed/organ harmonic color (fundamental + soft 2nd & 3rd)
      const voice =
        Math.sin(phases[k]) + 0.26 * Math.sin(2 * phases[k]) + 0.12 * Math.sin(3 * phases[k]);
      organ += voice * weights[k];
    }

    // Gentle vintage tape saturation + whisper-quiet warm hiss floor
    const sat = Math.tanh(organ * 1.15) * (0.2 + 0.07 * tens) * breathe;
    const hiss = noise() * 0.006;
    const pan = Math.sin(2 * Math.PI * 0.08 * t) * 0.12;
    L[i] = hpL.run(lpL.run((sat + hiss) * (1 - pan)));
    R[i] = hpR.run(lpR.run((sat + hiss) * (1 + pan)));
  }

  return [L, R];
}

const PROFILE_RENDERERS = {
  'noir-investigation': renderNoirInvestigation,
  'horror-dread': renderHorrorDread,
  'mystery-curiosity': renderMysteryCuriosity,
  'thriller-urgent': renderThrillerUrgent,
  'somber-tragic': renderSomberTragic,
  'uplifting-resolution': renderUpliftingResolution,
  'historical-archival': renderHistoricalArchival,
};

/**
 * Build sorted profile transition timeline from initial musicProfile + musicProfileCues + musicCues.
 */
function resolveProfileTransitions(initialProfile, musicProfileCues, musicCues) {
  const base = normalizeProfile(initialProfile);
  const transitions = [];
  const collect = (arr) => {
    if (!Array.isArray(arr)) return;
    for (const c of arr) {
      if (!c || !Number.isFinite(c.t)) continue;
      if (c.type && c.type !== 'music_profile') continue;
      if (!MUSIC_PROFILES.includes(c.profile)) continue;
      transitions.push({
        t: Math.max(0, c.t),
        profile: c.profile,
        duration: Number.isFinite(c.duration) && c.duration > 0 ? c.duration : 1.8,
      });
    }
  };
  collect(musicProfileCues);
  collect(musicCues);
  transitions.sort((a, b) => a.t - b.t);
  return { base, transitions };
}

/**
 * Compute per-profile weight envelopes across n samples for smooth equal-power crossfades.
 */
function buildProfileMixPlan(n, sr, initialProfile, transitions) {
  const usedProfiles = new Set([initialProfile]);
  for (const tr of transitions) usedProfiles.add(tr.profile);

  if (usedProfiles.size === 1) {
    return { profiles: [initialProfile], weights: null };
  }

  const profiles = [...usedProfiles];
  const weights = new Map();
  for (const p of profiles) weights.set(p, new Float32Array(n));

  let curProfile = initialProfile;
  let trIdx = 0;

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    while (trIdx < transitions.length && t >= transitions[trIdx].t + transitions[trIdx].duration) {
      curProfile = transitions[trIdx].profile;
      trIdx++;
    }

    if (trIdx < transitions.length && t >= transitions[trIdx].t) {
      const tr = transitions[trIdx];
      const u = clamp((t - tr.t) / Math.max(1e-4, tr.duration), 0, 1);
      // Equal-power smoothstep crossfade
      const s = u * u * (3 - 2 * u);
      const wFrom = Math.cos(s * Math.PI * 0.5);
      const wTo = Math.sin(s * Math.PI * 0.5);
      if (tr.profile === curProfile) {
        weights.get(curProfile)[i] = 1;
      } else {
        weights.get(curProfile)[i] = wFrom;
        weights.get(tr.profile)[i] = wTo;
      }
    } else {
      weights.get(curProfile)[i] = 1;
    }
  }

  return { profiles, weights };
}

/**
 * Render deterministic procedural multi-genre minimalist documentary score offline (pure Float32 DSP).
 * Works identically in Node.js and browsers.
 */
export function renderMusicOffline(
  durationSec = 20,
  {
    sampleRate = 48000,
    tensionCurve = [],
    musicCues = [],
    musicProfile = 'noir-investigation',
    musicProfileCues = [],
    seed = 407,
    loop = false,
    from = 0,
    gain = 0.72,
  } = {}
) {
  const start = Math.max(0, Number(from) || 0);
  const dur = Math.max(0.1, Number(durationSec) || 20);
  const totalSec = start + dur;
  const n = Math.max(1, Math.ceil(totalSec * sampleRate));

  const noise = noiseGen(hashSeed('case-music-noise', seed));
  const { base, transitions } = resolveProfileTransitions(musicProfile, musicProfileCues, musicCues);
  const { profiles, weights } = buildProfileMixPlan(n, sampleRate, base, transitions);

  const L = new Float32Array(n);
  const R = new Float32Array(n);

  if (!weights) {
    const renderer = PROFILE_RENDERERS[profiles[0]] || renderNoirInvestigation;
    const [pL, pR] = renderer(n, sampleRate, totalSec, tensionCurve, seed);
    L.set(pL);
    R.set(pR);
  } else {
    for (const prof of profiles) {
      const renderer = PROFILE_RENDERERS[prof] || renderNoirInvestigation;
      const [pL, pR] = renderer(n, sampleRate, totalSec, tensionCurve, hashSeed(seed, prof));
      const w = weights.get(prof);
      for (let i = 0; i < n; i++) {
        const wi = w[i];
        if (wi > 1e-6) {
          L[i] += pL[i] * wi;
          R[i] += pR[i] * wi;
        }
      }
    }
  }

  // Apply stereo hall diffusion before cue overlays & silence drops
  const [hallL, hallR] = applyDarkHall(L, R, sampleRate);
  L.set(hallL);
  R.set(hallR);

  // Explicit dramatic cues: 'riser', 'silence_drop', 'reveal_hit'
  const cues = Array.isArray(musicCues) ? musicCues : [];
  const duckEnv = new Float32Array(n).fill(1.0);

  for (let cIdx = 0; cIdx < cues.length; cIdx++) {
    const cue = cues[cIdx];
    if (!cue || !Number.isFinite(cue.t)) continue;
    const type = cue.type;
    const val = clamp(Number.isFinite(cue.value) ? cue.value : 0.85, 0, 1);

    if (type === 'silence_drop') {
      const duckFloor = 0.00398; // -48 dB
      const tStart = Math.max(0, cue.t);
      const dropDur = Math.max(0.15, Number.isFinite(cue.duration) && cue.duration > 0 ? cue.duration : 0.65);
      const attackDur = 0.04;
      const recDur = 0.14;
      const holdEnd = tStart + Math.max(attackDur, dropDur - recDur);
      const tEnd = holdEnd + recDur;
      const i0 = Math.floor(tStart * sampleRate);
      const i1 = Math.min(n, Math.ceil(tEnd * sampleRate));
      for (let i = i0; i < i1; i++) {
        const ct = i / sampleRate;
        let g = duckFloor;
        if (ct < tStart + attackDur) {
          g = lerp(1.0, duckFloor, smoothstep(tStart, tStart + attackDur, ct));
        } else if (ct > holdEnd) {
          g = lerp(duckFloor, 1.0, smoothstep(holdEnd, tEnd, ct));
        }
        duckEnv[i] = Math.min(duckEnv[i], g);
      }
    } else if (type === 'riser') {
      const rDur = Math.max(0.25, Number.isFinite(cue.duration) && cue.duration > 0 ? cue.duration : 2.2);
      const i0 = Math.max(0, Math.floor(cue.t * sampleRate));
      const i1 = Math.min(n, Math.ceil((cue.t + rDur) * sampleRate));
      const len = Math.max(1, i1 - i0);
      let ph = 0;
      let lpState = 0;
      for (let i = i0; i < i1; i++) {
        const u = (i - i0) / len;
        const swell = Math.pow(u, 1.8) * (1 - smoothstep(0.95, 1.0, u));
        const freq = lerp(72, 290, u * u);
        ph += (2 * Math.PI * freq) / sampleRate;
        const cutHz = lerp(260, 3400, u * u);
        const alpha = 1 - Math.exp((-2 * Math.PI * cutHz) / sampleRate);
        lpState += alpha * (noise() - lpState);
        const s = (lpState * 0.4 + Math.sin(ph) * 0.22) * swell * (0.35 + 0.55 * val);
        L[i] += s * 0.95;
        R[i] += s * 1.05;
      }
    } else if (type === 'reveal_hit') {
      const hitDur = Math.max(0.8, Number.isFinite(cue.duration) && cue.duration > 0 ? cue.duration : 1.5);
      const i0 = Math.max(0, Math.floor(cue.t * sampleRate));
      const i1 = Math.min(n, Math.ceil((cue.t + hitDur) * sampleRate));
      const lpHit = new Biquad('lp', 260, 0.8, sampleRate);
      let ph = 0;
      for (let i = i0; i < i1; i++) {
        const dt = (i - i0) / sampleRate;
        const f = lerp(84, 48, smoothstep(0, 0.16, dt));
        ph += (2 * Math.PI * f) / sampleRate;
        const env = smoothstep(0, 0.008, dt) * Math.exp(-dt / 0.48);
        const thump = Math.sin(ph) * env * 0.6;
        const impact = lpHit.run(noise() * Math.exp(-dt / 0.025)) * 0.3;
        const s = (thump + impact) * (0.45 + 0.55 * val);
        L[i] += s;
        R[i] += s;
      }
    }
  }

  // Apply silence_drop duck envelope, master gain, fades/loop crossfade, and soft tanh limiter ceiling
  const outN = Math.max(1, Math.ceil(dur * sampleRate));
  const startIdx = Math.min(n - 1, Math.round(start * sampleRate));
  const outL = new Float32Array(outN);
  const outR = new Float32Array(outN);

  const fadeInN = loop ? 0 : Math.min(Math.floor(outN * 0.15), Math.round(0.25 * sampleRate));
  const fadeOutN = loop ? 0 : Math.min(Math.floor(outN * 0.25), Math.round(0.85 * sampleRate));

  for (let i = 0; i < outN && startIdx + i < n; i++) {
    const idx = startIdx + i;
    let env = gain * duckEnv[idx];
    if (fadeInN > 0 && i < fadeInN) env *= smoothstep(0, fadeInN, i);
    if (fadeOutN > 0 && i >= outN - fadeOutN) env *= smoothstep(outN - 1, outN - fadeOutN, i);

    const rawL = L[idx] * env;
    const rawR = R[idx] * env;
    const safeL = Number.isFinite(rawL) ? rawL : 0;
    const safeR = Number.isFinite(rawR) ? rawR : 0;
    outL[i] = Math.tanh(safeL * 1.06) * 0.92;
    outR[i] = Math.tanh(safeR * 1.06) * 0.92;
  }

  if (loop && outN > Math.round(0.2 * sampleRate)) {
    const xN = Math.min(Math.floor(outN / 6), Math.round(0.15 * sampleRate));
    for (let i = 0; i < xN; i++) {
      const u = i / xN;
      const tailIdx = outN - xN + i;
      const mixL = lerp(outL[tailIdx], outL[i], u);
      const mixR = lerp(outR[tailIdx], outR[i], u);
      outL[i] = mixL;
      outR[i] = mixR;
      outL[tailIdx] = mixL;
      outR[tailIdx] = mixR;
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

const LIVE_PROFILE_DRONES = {
  'noir-investigation': [
    { f: 36.71, type: 'sine', g: 0.13 },
    { f: 73.42, type: 'sine', g: 0.085 },
    { f: 110.0, type: 'sine', g: 0.032 },
  ],
  'horror-dread': [
    { f: 32.7, type: 'sine', g: 0.14 },
    { f: 33.35, type: 'sine', g: 0.11 },
    { f: 554.37, type: 'sine', g: 0.014 },
  ],
  'mystery-curiosity': [
    { f: 73.42, type: 'sine', g: 0.09 },
    { f: 110.0, type: 'sine', g: 0.065 },
    { f: 164.81, type: 'sine', g: 0.036 },
  ],
  'thriller-urgent': [
    { f: 36.71, type: 'sine', g: 0.12 },
    { f: 55.0, type: 'triangle', g: 0.05 },
    { f: 73.42, type: 'sine', g: 0.06 },
  ],
  'somber-tragic': [
    { f: 55.0, type: 'sine', g: 0.1 },
    { f: 110.0, type: 'triangle', g: 0.055 },
    { f: 164.81, type: 'sine', g: 0.04 },
  ],
  'uplifting-resolution': [
    { f: 73.42, type: 'sine', g: 0.09 },
    { f: 146.83, type: 'sine', g: 0.065 },
    { f: 185.0, type: 'sine', g: 0.045 },
    { f: 277.18, type: 'sine', g: 0.03 },
  ],
  'historical-archival': [
    { f: 65.41, type: 'triangle', g: 0.085 },
    { f: 130.81, type: 'triangle', g: 0.06 },
    { f: 196.0, type: 'sine', g: 0.045 },
  ],
};

/**
 * Live Web Audio minimalist multi-genre score player matching renderMusicOffline's 7 profiles
 * and dramatic cues without any busy piano loops.
 */
export class CaseMusicPlayer {
  constructor({
    tensionCurve = [],
    musicCues = [],
    musicProfile = 'noir-investigation',
    musicProfileCues = [],
    seed = 407,
    gain = 0.72,
  } = {}) {
    this.tensionCurve = tensionCurve;
    this.musicCues = musicCues;
    this.musicProfile = normalizeProfile(musicProfile);
    this.musicProfileCues = Array.isArray(musicProfileCues) ? [...musicProfileCues] : [];
    this.seed = seed;
    this.gain = gain;
    this.tension = 0.25;
    this.ctx = null;
    this.bus = null;
    this.master = null;
    this.muted = false;
    this.running = false;
    this._timer = null;
    this._droneNodes = [];
    this._pluckCache = new Map();
    this._feltCache = new Map();
    this._stepIdx = 0;
    this._nextStepAt = 0;
  }

  unlock(sharedCtx = null) {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return null;
      this.ctx = sharedCtx || (() => {
        try {
          return new AC({ sampleRate: 48000 });
        } catch {
          return new AC();
        }
      })();
      this.bus = this.ctx.createGain();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.gain;
      const shaper = this.ctx.createWaveShaper();
      const curve = new Float32Array(2049);
      for (let i = 0; i < curve.length; i++) {
        const x = (i / 1024 - 1) * 1.5;
        curve[i] = Math.tanh(x) * 0.92;
      }
      shaper.curve = curve;
      this.bus.connect(shaper);
      shaper.connect(this.master);
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  setMuted(m) {
    this.muted = Boolean(m);
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.gain, this.ctx.currentTime, 0.04);
    }
  }

  setTension(v) {
    this.tension = clamp(Number.isFinite(v) ? v : 0.25, 0, 1);
  }

  /** Smoothly crossfade live bed to another one of the 7 minimalist documentary profiles. */
  setProfile(profile, crossfadeSec = 1.6) {
    const next = normalizeProfile(profile);
    if (next === this.musicProfile && this._droneNodes.length > 0) return;
    this.musicProfile = next;
    if (this.running && this.ctx && this.bus) {
      this._crossfadeLiveDrone(next, Math.max(0.15, Number.isFinite(crossfadeSec) ? crossfadeSec : 1.6));
    }
  }

  triggerCue({ type, value = 0.85, duration = 1.0, profile = null } = {}) {
    if (type === 'music_profile' && profile) {
      this.setProfile(profile, duration > 0 ? duration : 1.6);
      return;
    }
    if (!this.ctx || !this.bus || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (type === 'silence_drop') {
      const dur = Math.max(0.15, duration);
      this.bus.gain.cancelScheduledValues(now);
      this.bus.gain.setValueAtTime(this.bus.gain.value, now);
      this.bus.gain.linearRampToValueAtTime(0.004, now + 0.04);
      this.bus.gain.setValueAtTime(0.004, now + Math.max(0.04, dur - 0.12));
      this.bus.gain.linearRampToValueAtTime(1.0, now + dur);
    } else if (type === 'reveal_hit') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(84, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.45 * (0.5 + 0.5 * value), now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 1.35);
    } else if (type === 'riser') {
      const dur = Math.max(0.25, duration);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(72, now);
      osc.frequency.exponentialRampToValueAtTime(290, now + dur);
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.22 * (0.4 + 0.6 * value), now + dur * 0.94);
      g.gain.linearRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.bus);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }

  _getPluckBuffer(midi) {
    if (this._pluckCache.has(midi)) return this._pluckCache.get(midi);
    const pcm = synthAiryPluck(midi, this.ctx.sampleRate, this.seed, 1.1);
    const ab = this.ctx.createBuffer(1, pcm.length, this.ctx.sampleRate);
    ab.getChannelData(0).set(pcm);
    this._pluckCache.set(midi, ab);
    return ab;
  }

  _getFeltBuffer(midi) {
    if (this._feltCache.has(midi)) return this._feltCache.get(midi);
    const pcm = synthDistantFeltNote(midi, this.ctx.sampleRate, this.seed, 3.2);
    const ab = this.ctx.createBuffer(1, pcm.length, this.ctx.sampleRate);
    ab.getChannelData(0).set(pcm);
    this._feltCache.set(midi, ab);
    return ab;
  }

  _crossfadeLiveDrone(profile, fadeSec) {
    const now = this.ctx.currentTime;
    const oldNodes = this._droneNodes;
    for (const d of oldNodes) {
      try {
        d.g.gain.cancelScheduledValues(now);
        d.g.gain.setValueAtTime(d.g.gain.value, now);
        d.g.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        d.osc.stop(now + fadeSec + 0.05);
      } catch {
        // already stopped
      }
    }

    const spec = LIVE_PROFILE_DRONES[profile] || LIVE_PROFILE_DRONES['noir-investigation'];
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = profile === 'historical-archival' ? 1200 : profile === 'uplifting-resolution' ? 1100 : 320;
    lp.connect(this.bus);

    this._droneNodes = spec.map((s) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = s.type;
      osc.frequency.value = s.f;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(s.g, now + fadeSec);
      osc.connect(g);
      g.connect(lp);
      osc.start(now);
      return { osc, g, lp };
    });
  }

  start() {
    if (this.running) return;
    this.unlock();
    if (!this.ctx) return;
    this.running = true;

    this._crossfadeLiveDrone(this.musicProfile, 0.35);
    this._stepIdx = 0;
    this._nextStepAt = this.ctx.currentTime + 0.2;

    const pluckPattern = [62, null, 69, null, 65, null, null, 67];
    const lonelyNotes = [64, 60, 62, 57];

    const tick = () => {
      if (!this.running || !this.ctx) return;
      const cur = this.ctx.currentTime;
      if (this._nextStepAt < cur) this._nextStepAt = cur + 0.08;

      while (this._nextStepAt < cur + 1.0) {
        const prof = this.musicProfile;
        if (prof === 'mystery-curiosity') {
          const midi = pluckPattern[this._stepIdx % pluckPattern.length];
          if (midi != null) {
            const src = this.ctx.createBufferSource();
            src.buffer = this._getPluckBuffer(midi);
            const g = this.ctx.createGain();
            g.gain.value = 0.1 + 0.06 * this.tension;
            const p = this.ctx.createStereoPanner();
            p.pan.value = this._stepIdx % 2 === 0 ? -0.2 : 0.22;
            src.connect(g);
            g.connect(p);
            p.connect(this.bus);
            src.start(this._nextStepAt);
          }
          this._nextStepAt += 0.375;
        } else if (prof === 'thriller-urgent') {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = this._stepIdx % 8 < 4 ? 73.42 : 77.78;
          const amp = (0.07 + 0.09 * this.tension) * (this._stepIdx % 4 === 0 ? 1.0 : 0.55);
          g.gain.setValueAtTime(0.0001, this._nextStepAt);
          g.gain.linearRampToValueAtTime(amp, this._nextStepAt + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, this._nextStepAt + 0.12);
          osc.connect(g);
          g.connect(this.bus);
          osc.start(this._nextStepAt);
          osc.stop(this._nextStepAt + 0.14);
          this._nextStepAt += 60 / 108 / 2;
        } else if (prof === 'noir-investigation') {
          if (this.tension > 0.52) {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = this._stepIdx % 3 === 2 ? 77.78 : 73.42;
            const amp = 0.11 * smoothstep(0.52, 0.85, this.tension);
            g.gain.setValueAtTime(0.0001, this._nextStepAt);
            g.gain.linearRampToValueAtTime(amp, this._nextStepAt + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, this._nextStepAt + 0.36);
            osc.connect(g);
            g.connect(this.bus);
            osc.start(this._nextStepAt);
            osc.stop(this._nextStepAt + 0.4);
          }
          this._nextStepAt += 1.45;
        } else if (prof === 'somber-tragic' && this._stepIdx % 4 === 1) {
          const midi = lonelyNotes[Math.floor(this._stepIdx / 4) % lonelyNotes.length];
          const src = this.ctx.createBufferSource();
          src.buffer = this._getFeltBuffer(midi);
          const g = this.ctx.createGain();
          g.gain.value = 0.095;
          src.connect(g);
          g.connect(this.bus);
          src.start(this._nextStepAt);
          this._nextStepAt += 1.6;
        } else if (prof === 'uplifting-resolution' && this._stepIdx % 3 === 0) {
          const chord = [62, 66, 73];
          const midi = chord[Math.floor(this._stepIdx / 3) % chord.length];
          const src = this.ctx.createBufferSource();
          src.buffer = this._getFeltBuffer(midi);
          const g = this.ctx.createGain();
          g.gain.value = 0.075;
          src.connect(g);
          g.connect(this.bus);
          src.start(this._nextStepAt);
          this._nextStepAt += 1.5;
        } else {
          this._nextStepAt += 1.4;
        }
        this._stepIdx++;
      }
      this._timer = setTimeout(tick, 320);
    };
    tick();
  }

  stop() {
    this.running = false;
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
    for (const d of this._droneNodes) {
      try {
        d.osc.stop();
      } catch {
        // already stopped
      }
    }
    this._droneNodes = [];
  }
}
