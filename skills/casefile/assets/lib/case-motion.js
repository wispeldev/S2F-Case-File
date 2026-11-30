/**
 * CaseFile v3.0 Motion & Cinematography Module (Engine-Free ES Module)
 * Deterministic easing, fixed-step clock, cork/paper/yarn/rubber/board-flip springs,
 * pin approach/bounce physics, 4-stage causal connection choreography, impact micro-shake,
 * semantic shot pose compiler (`compileShotPose`), 13-primitive 3D documentary CameraDirector
 * with 9:16 portrait-native height-fill cinematography (`aspect < 0.8`), rack-focus DoF,
 * panoramic gallery sweeps, and automated camera continuity verification.
 *
 * Zero Three.js or DOM dependencies; runs identically in Node.js and browsers.
 */

import {
  BOARD_DEFAULTS,
  BOARD_PRESETS,
  EVIDENCE_MASS_DEFAULTS,
  SAFE_AREAS,
  SHOT_DEFAULTS,
} from './case-contract.js';
import { resolveMultiBoardOffsets } from './case-layout.js';

/** Clamp scalar v into [min, max]. */
export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/** Linear interpolation between a and b at t. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpVec3(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function dist3(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** C2 quintic smootherstep in [0, 1] over [e0, e1] (supports e0 < e1 or e0 > e1). */
export function smootherstep(e0, e1, x) {
  const span = e1 - e0;
  if (Math.abs(span) < 1e-9) return x >= e1 ? 1 : 0;
  const t = clamp((x - e0) / span, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Cubic easeInOut in [0, 1]. */
export function easeInOut(u) {
  const t = clamp(u, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Apply named easing mode ('quintic' | 'easeInOut' | 'linear') to u in [0, 1]. */
export function applyEasing(u, mode = 'quintic') {
  const t = clamp(u, 0, 1);
  if (mode === 'linear') return t;
  if (mode === 'easeInOut') return easeInOut(t);
  return smootherstep(0, 1, t);
}

/**
 * Deterministic fixed-step simulation clock.
 * Accumulates real dt and advances update(h, time) in fixed increments.
 */
export class FixedClock {
  constructor(h = 1 / 120, maxSteps = 30) {
    this.h = h;
    this.maxSteps = maxSteps;
    this.acc = 0;
    this.time = 0;
  }

  reset(t = 0) {
    this.acc = 0;
    this.time = t;
    return this;
  }

  advance(dt, update) {
    const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0);
    this.acc += Math.min(safeDt, this.h * this.maxSteps);
    while (this.acc >= this.h) {
      update(this.h, this.time);
      this.time += this.h;
      this.acc -= this.h;
    }
    return this.acc / this.h;
  }
}

/**
 * General damped harmonic spring sub-stepped at 240 Hz.
 */
export class Spring {
  constructor({ value = 0, hz = 2.2, zeta = 0.55 } = {}) {
    this.x = value;
    this.v = 0;
    this.target = value;
    this.hz = hz;
    this.zeta = zeta;
  }

  step(dt) {
    const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0);
    if (safeDt === 0) return this.x;
    const w = 2 * Math.PI * this.hz;
    const n = Math.max(1, Math.ceil(safeDt * 240));
    const h = safeDt / n;
    for (let i = 0; i < n; i++) {
      const a = -w * w * (this.x - this.target) - 2 * this.zeta * w * this.v;
      this.v += a * h;
      this.x += this.v * h;
    }
    return this.x;
  }

  set(target) {
    this.target = target;
    return this;
  }

  reset(x = 0) {
    this.x = x;
    this.v = 0;
    this.target = x;
    return this;
  }

  get p() {
    return this.x;
  }

  get settled() {
    return Math.abs(this.x - this.target) < 1e-3 && Math.abs(this.v) < 1e-3;
  }
}

/**
 * Pushpin slam spring: fast ballistic cork impact followed by tiny cork compression
 * overshoot (~4-5%) and stiff settle within ~0.28s.
 */
export class PinSlamSpring {
  constructor({ value = 0, jitter = 0 } = {}) {
    this.x = value;
    this.v = 0;
    this.target = value;
    this.latched = value >= 1;
    this.impactAt = 0.055 * (1 + clamp(jitter, -0.2, 0.2) * 0.15);
    this.hz = 12.5 * (1 + jitter * 0.04);
    this.zeta = 0.56;
    this._impactImpulse = 5.6;
  }

  reset(p = 0) {
    this.x = p;
    this.v = 0;
    this.target = p;
    this.latched = p >= 1;
    return this;
  }

  set(target) {
    if (target === this.target) return this;
    this.target = target;
    if (target < 1) this.latched = false;
    return this;
  }

  step(dt) {
    const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0);
    if (safeDt === 0) return this.x;
    const n = Math.max(1, Math.ceil(safeDt * 240));
    const h = safeDt / n;
    const w = 2 * Math.PI * this.hz;
    for (let i = 0; i < n; i++) {
      if (this.target >= 1 && !this.latched) {
        this.v += 660 * h;
        this.x += this.v * h;
        if (this.x >= 1) {
          this.x = 1;
          this.v = this._impactImpulse;
          this.latched = true;
        }
      } else {
        const a = -w * w * (this.x - this.target) - 2 * this.zeta * w * this.v;
        this.v += a * h;
        this.x += this.v * h;
        if (this.target === 1 && Math.abs(this.x - 1) < 5e-4 && Math.abs(this.v) < 0.01) {
          this.x = 1;
          this.v = 0;
        }
      }
    }
    return this.x;
  }

  get p() {
    return this.x;
  }

  get impact() {
    return this.latched ? 1 : 0;
  }

  get settled() {
    return Math.abs(this.x - this.target) < 1e-3 && Math.abs(this.v) < 1e-2;
  }

  /**
   * Closed-form deterministic evaluation at elapsedSec >= 0 since pin slam start.
   * Useful for deterministic timeline seek(t).
   */
  sample(elapsedSec) {
    return PinSlamSpring.evaluate(elapsedSec, {
      impactAt: this.impactAt,
      hz: this.hz,
      zeta: this.zeta,
      impactImpulse: this._impactImpulse,
    });
  }

  static evaluate(elapsedSec, { impactAt = 0.055, hz = 12.5, zeta = 0.56, impactImpulse = 5.6 } = {}) {
    if (!(elapsedSec > 0)) return 0;
    if (elapsedSec < impactAt) {
      const u = elapsedSec / impactAt;
      return u * u;
    }
    const dt = elapsedSec - impactAt;
    if (dt > 0.35) return 1;
    const w = 2 * Math.PI * hz;
    const wd = w * Math.sqrt(Math.max(1e-6, 1 - zeta * zeta));
    return 1 + (impactImpulse / wd) * Math.exp(-zeta * w * dt) * Math.sin(wd * dt);
  }
}

/**
 * Closed-form deterministic pushpin approach & cork impact evaluator.
 * Supports crisp straight tack (bounce = false) and slight ballistic arc + realistic
 * cork micro-bounce (bounce = true), scaled subtly by evidence mass.
 *
 * @param {number} dt - Seconds elapsed since pin approach start (t - pinAt)
 * @param {{ bounce?: boolean, mass?: number }} opts
 * @returns {{ visible: boolean, p: number, zOffset: number, arcY: number, tiltRad: number, impact: number, impactAt: number, bounceAt: number|null, bouncing: boolean, settled: boolean }}
 */
export function evalPinApproach(dt, { bounce = false, mass = 0.5 } = {}) {
  const m = clamp(Number.isFinite(mass) ? mass : 0.5, 0.1, 3.0);
  const mNorm = clamp((m - 0.1) / 2.9, 0, 1);

  if (!bounce) {
    const impactAt = 0.055 * lerp(0.88, 1.18, mNorm);
    if (!Number.isFinite(dt) || dt <= 0) {
      return {
        visible: false,
        p: 0,
        zOffset: 0.6,
        arcY: 0,
        tiltRad: 0,
        impact: 0,
        impactAt,
        bounceAt: null,
        bouncing: false,
        settled: false,
      };
    }
    if (dt < impactAt) {
      const u = dt / impactAt;
      const p = u * u;
      return {
        visible: true,
        p,
        zOffset: 0.6 * (1 - p),
        arcY: 0,
        tiltRad: 0,
        impact: 0,
        impactAt,
        bounceAt: null,
        bouncing: false,
        settled: false,
      };
    }
    const s = PinSlamSpring.evaluate(dt, {
      impactAt,
      hz: 12.8,
      zeta: 0.58,
      impactImpulse: 4.9,
    });
    const post = dt - impactAt;
    return {
      visible: true,
      p: clamp(s, 0, 1.08),
      zOffset: -Math.max(0, s - 1) * 0.075,
      arcY: 0,
      tiltRad: 0,
      impact: 1,
      impactAt,
      bounceAt: null,
      bouncing: false,
      settled: post > 0.3,
    };
  }

  // Ballistic arc flight + realistic cork micro-bounce
  const impactAt = 0.105 * lerp(0.88, 1.15, mNorm);
  const bounceDur = 0.072;
  const bounceAt = impactAt + bounceDur;

  if (!Number.isFinite(dt) || dt <= 0) {
    return {
      visible: false,
      p: 0,
      zOffset: 0.85,
      arcY: 0,
      tiltRad: 0.28,
      impact: 0,
      impactAt,
      bounceAt,
      bouncing: false,
      settled: false,
    };
  }

  if (dt < impactAt) {
    const u = dt / impactAt;
    const p = u * u * 0.92;
    return {
      visible: true,
      p,
      zOffset: 0.85 * (1 - u * u),
      arcY: Math.sin(u * Math.PI) * 0.24,
      tiltRad: (1 - u) * 0.28,
      impact: 0,
      impactAt,
      bounceAt,
      bouncing: false,
      settled: false,
    };
  }

  if (dt < bounceAt) {
    const bu = (dt - impactAt) / bounceDur;
    const hop = Math.sin(bu * Math.PI);
    return {
      visible: true,
      p: 0.92 + 0.08 * bu,
      zOffset: hop * 0.085,
      arcY: hop * 0.032,
      tiltRad: -hop * 0.06,
      impact: 1,
      impactAt,
      bounceAt,
      bouncing: true,
      settled: false,
    };
  }

  const post = dt - bounceAt;
  const s = PinSlamSpring.evaluate(post + 0.055, {
    impactAt: 0.055,
    hz: 14.0,
    zeta: 0.62,
    impactImpulse: 3.4,
  });
  return {
    visible: true,
    p: clamp(s, 0, 1.06),
    zOffset: -Math.max(0, s - 1) * 0.05,
    arcY: 0,
    tiltRad: 0,
    impact: 1,
    impactAt,
    bounceAt,
    bouncing: false,
    settled: post > 0.26,
  };
}

/**
 * Mass-aware paper / folder / evidence settle spring.
 * Heavy manila folders (mass ~1.8) & evidence bags (mass ~1.4) drop with weighty
 * near-critical authority; featherweight sticky notes (0.18) & receipts (0.2)
 * float and settle lightly with subtle air flutter.
 * Backward-compatible with v1 `{ value, size, jitter }` construction.
 */
export class PaperSettleSpring extends Spring {
  constructor({ value = 0, mass = null, type = null, size = 0.5, jitter = 0 } = {}) {
    let resolvedMass;
    if (Number.isFinite(mass)) {
      resolvedMass = clamp(mass, 0.1, 3.0);
    } else if (type && Object.prototype.hasOwnProperty.call(EVIDENCE_MASS_DEFAULTS, type)) {
      resolvedMass = EVIDENCE_MASS_DEFAULTS[type];
    } else {
      const s = clamp(size, 0, 1);
      resolvedMass = lerp(0.28, 1.35, s);
    }

    // Normalize mass into [0, 1] (0 = featherweight 0.12, 1 = heavy folder/dossier 1.8+)
    const heaviness = clamp((resolvedMass - 0.12) / 1.75, 0, 1);
    const hz = lerp(6.0, 2.9, heaviness) * (1 + clamp(jitter, -0.25, 0.25) * 0.04);
    const zeta = lerp(0.34, 0.76, heaviness);

    super({ value, hz, zeta });
    this.mass = resolvedMass;
    this.heaviness = heaviness;
    this.flutterAmp = lerp(0.085, 0.004, heaviness);
    this.flutterHz = lerp(7.8, 3.2, heaviness) * (1 + jitter * 0.05);
  }

  /** Closed-form deterministic evaluation from 0 -> 1 over elapsedSec >= 0. */
  sample(elapsedSec) {
    if (!(elapsedSec > 0)) return 0;
    const w = 2 * Math.PI * this.hz;
    const z = clamp(this.zeta, 0.05, 0.99);
    const wd = w * Math.sqrt(1 - z * z);
    const env = Math.exp(-z * w * elapsedSec);
    if (env < 1e-4) return 1;
    const base = 1 - env * (Math.cos(wd * elapsedSec) + ((z * w) / wd) * Math.sin(wd * elapsedSec));
    // Subtle secondary air-flutter contribution for light paper items
    const flutter = this.flutterAmp * 0.35 * Math.exp(-elapsedSec * 4.5) * Math.sin(2 * Math.PI * this.flutterHz * elapsedSec);
    return base + flutter;
  }

  /**
   * Closed-form secondary corner/air flutter displacement (radians or world units)
   * strongest for featherweight sticky notes & receipts, negligible for heavy folders.
   */
  sampleFlutter(elapsedSec) {
    if (!(elapsedSec > 0) || elapsedSec > 1.8) return 0;
    const env = Math.exp(-elapsedSec * lerp(3.4, 8.0, this.heaviness));
    return this.flutterAmp * env * Math.sin(2 * Math.PI * this.flutterHz * elapsedSec);
  }
}

/**
 * Taut yarn string vibration spring: damped ~14 Hz transverse string twang.
 */
export class YarnTensionSpring extends Spring {
  constructor({ value = 0, hz = 14, zeta = 0.085 } = {}) {
    super({ value, hz, zeta });
  }

  /** Pluck/snap the string with an initial velocity impulse proportional to amplitude. */
  trigger(amplitude = 1.0) {
    this.x = 0;
    this.target = 0;
    const w = 2 * Math.PI * this.hz;
    this.v = amplitude * w;
    return this;
  }

  /** Closed-form deterministic damped oscillation at elapsedSec >= 0 after snap. */
  sample(elapsedSec, amplitude = 1.0) {
    if (!(elapsedSec > 0) || elapsedSec > 1.2) return 0;
    const w = 2 * Math.PI * this.hz;
    const z = clamp(this.zeta, 0.01, 0.99);
    const wd = w * Math.sqrt(1 - z * z);
    return amplitude * Math.exp(-z * w * elapsedSec) * Math.sin(wd * elapsedSec);
  }
}

/**
 * High-tension elastic rubber band vibration spring: snappy ~28 Hz transverse snap.
 */
export class RubberSnapSpring extends Spring {
  constructor({ value = 0, hz = 28, zeta = 0.065 } = {}) {
    super({ value, hz, zeta });
  }

  /** Snap the taut rubber band with an initial high-tension impulse. */
  trigger(amplitude = 1.0) {
    this.x = 0;
    this.target = 0;
    const w = 2 * Math.PI * this.hz;
    this.v = amplitude * w;
    return this;
  }

  /** Closed-form deterministic damped ~28 Hz elastic oscillation at elapsedSec >= 0 after snap. */
  sample(elapsedSec, amplitude = 1.0) {
    if (!(elapsedSec > 0) || elapsedSec > 0.75) return 0;
    const w = 2 * Math.PI * this.hz;
    const z = clamp(this.zeta, 0.01, 0.99);
    const wd = w * Math.sqrt(1 - z * z);
    return amplitude * Math.exp(-z * w * elapsedSec) * Math.sin(wd * elapsedSec);
  }
}

/**
 * Heavy wooden corkboard 180-degree X-axis rotation spring:
 * smooth acceleration, weighty turn, and subtle damped mechanical settle rock.
 */
export class BoardFlipSpring extends Spring {
  constructor({ value = 0, duration = BOARD_DEFAULTS.flipDuration, hz = 1.85, zeta = 0.64 } = {}) {
    super({ value, hz, zeta });
    this.duration = Math.max(0.2, Number.isFinite(duration) ? duration : BOARD_DEFAULTS.flipDuration);
  }

  /** Closed-form deterministic X-axis angle (radians) over elapsedSec in [0, duration]. */
  sample(elapsedSec, { duration = this.duration, fromAngle = 0, toAngle = Math.PI } = {}) {
    return BoardFlipSpring.evaluate(elapsedSec, { duration, fromAngle, toAngle });
  }

  static evaluate(elapsedSec, { duration = BOARD_DEFAULTS.flipDuration, fromAngle = 0, toAngle = Math.PI } = {}) {
    const dur = Math.max(0.05, Number.isFinite(duration) ? duration : BOARD_DEFAULTS.flipDuration);
    if (!Number.isFinite(elapsedSec) || elapsedSec <= 0) return fromAngle;
    if (elapsedSec >= dur) return toAngle;
    const delta = toAngle - fromAngle;
    if (Math.abs(delta) < 1e-9) return toAngle;

    const u = clamp(elapsedSec / dur, 0, 1);
    // Weighty S-curve: slow heavy initiation, authoritative mid-turn, completes primary swing by u ~ 0.83
    const weighted = Math.pow(u, 1.08);
    const primary = smootherstep(0, 0.83, weighted);

    // Subtle damped mechanical settle rock (~1.5 deg peak) as heavy wooden latch catches
    let rock = 0;
    if (u > 0.79) {
      const rt = (u - 0.79) / 0.21;
      const taper = 1 - smootherstep(0.75, 1.0, rt);
      rock = Math.sign(delta) * 0.036 * Math.exp(-rt * 3.4) * Math.sin(rt * Math.PI * 2.0) * taper;
    }

    return fromAngle + delta * primary + rock;
  }
}

/**
 * Closed-form deterministic double-sided board X-axis rotation evaluator.
 * Processes `board.flips[]` (`[{ id, t, duration, toSide }]`) chronologically.
 *
 * @param {number} t - Current timeline timestamp in seconds
 * @param {Array<{ id?: string, t: number, duration?: number, toSide: 'front'|'back' }>} flips
 * @returns {{ angleRad: number, activeSide: 'front'|'back', flipping: boolean, flipProgress: number, flipId: string|null }}
 */
export function evalBoardFlipAngle(t, flips = []) {
  const safeT = Number.isFinite(t) ? t : 0;
  if (!Array.isArray(flips) || flips.length === 0) {
    return {
      angleRad: 0,
      activeSide: 'front',
      flipping: false,
      flipProgress: 0,
      flipId: null,
    };
  }

  const sorted = [...flips]
    .filter((f) => f && Number.isFinite(f.t))
    .sort((a, b) => a.t - b.t);

  let curSide = 'front';
  let curAngle = 0;

  for (let i = 0; i < sorted.length; i++) {
    const flip = sorted[i];
    const start = flip.t;
    const dur = Number.isFinite(flip.duration) && flip.duration > 0 ? flip.duration : BOARD_DEFAULTS.flipDuration;
    const targetSide = flip.toSide === 'back' ? 'back' : 'front';
    const targetAngle = targetSide === 'back' ? Math.PI : 0;

    if (safeT < start) {
      break;
    }

    if (safeT < start + dur) {
      const elapsed = safeT - start;
      const flipProgress = clamp(elapsed / dur, 0, 1);
      const angleRad = BoardFlipSpring.evaluate(elapsed, {
        duration: dur,
        fromAngle: curAngle,
        toAngle: targetAngle,
      });
      const activeSide = flipProgress >= 0.5 ? targetSide : curSide;
      return {
        angleRad,
        activeSide,
        flipping: true,
        flipProgress,
        flipId: flip.id ?? null,
      };
    }

    curSide = targetSide;
    curAngle = targetAngle;
  }

  return {
    angleRad: curAngle,
    activeSide: curSide,
    flipping: false,
    flipProgress: 0,
    flipId: null,
  };
}

// Reusable stateless spring samplers for 4-stage connection vibration by material
const _connVibSprings = {
  yarn: new YarnTensionSpring({ hz: 14, zeta: 0.085 }),
  rubber_band: new RubberSnapSpring({ hz: 28, zeta: 0.065 }),
  twine: new YarnTensionSpring({ hz: 17.5, zeta: 0.11 }),
  chain: new YarnTensionSpring({ hz: 9.5, zeta: 0.14 }),
};

/**
 * Evaluate the 4-stage causal connection choreography for a connection at timestamp t:
 * - Stage 1 (`pin1At`): Pin 1 flies in & impacts Source A (`pin1P`, `pin1Impact`)
 * - Stage 2 (`wrapAt`): Thread/band wraps around Pin 1's neck (`wrap1P`)
 * - Stage 3 (`stretchAt..stretchAt+stretchDur`): Thread/band stretches physically across to Target B (`stretchP`)
 * - Stage 4 (`pin2At`): Pin 2 slams into Target B (`pin2P`, `pin2Impact`), locking wrap (`wrap2P`)
 *   and triggering damped oscillation (`vibAmp`) using `RubberSnapSpring` or `YarnTensionSpring` by material.
 *
 * Automatically derives stage timings from v1 `drawAt`/`drawDur` when omitted.
 *
 * @param {object} conn
 * @param {number} t
 */
export function evalConnectionStages(conn, t) {
  const safeT = Number.isFinite(t) ? t : 0;
  const drawAt = Number.isFinite(conn?.drawAt) ? conn.drawAt : 0;
  const drawDur = Number.isFinite(conn?.drawDur) && conn.drawDur > 0 ? conn.drawDur : 1.0;

  const pin1At = Number.isFinite(conn?.pin1At) ? conn.pin1At : drawAt;
  const wrapAt = Number.isFinite(conn?.wrapAt) ? conn.wrapAt : pin1At + drawDur * 0.12;
  const stretchAt = Number.isFinite(conn?.stretchAt) ? conn.stretchAt : pin1At + drawDur * 0.25;
  const stretchDur =
    Number.isFinite(conn?.stretchDur) && conn.stretchDur > 0 ? conn.stretchDur : drawDur * 0.65;
  const pin2At = Number.isFinite(conn?.pin2At) ? conn.pin2At : stretchAt + stretchDur;

  const wrap1Dur = Math.max(0.04, Math.min(0.24, stretchAt > wrapAt + 0.02 ? stretchAt - wrapAt : drawDur * 0.13));
  const pin1Approach = evalPinApproach(safeT - pin1At, { bounce: false, mass: 0.5 });
  const pin2Approach = evalPinApproach(safeT - pin2At, {
    bounce: Boolean(conn?.pin2Bounce),
    mass: 0.5,
  });

  const pin1P = clamp(pin1Approach.p, 0, 1);
  const pin1Impact = pin1Approach.impact;
  const wrap1P = smootherstep(wrapAt, wrapAt + wrap1Dur, safeT);
  const stretchP = smootherstep(stretchAt, stretchAt + stretchDur, safeT);
  const pin2P = clamp(pin2Approach.p, 0, 1);
  const pin2Impact = pin2Approach.impact;

  const wrap2At = pin2At + pin2Approach.impactAt;
  const wrap2P = smootherstep(wrap2At, wrap2At + 0.08, safeT);

  const material = conn?.material || 'yarn';
  const vibSpring = _connVibSprings[material] || _connVibSprings.yarn;
  const vibScale = material === 'rubber_band' ? 1.15 : material === 'chain' ? 0.65 : 1.0;
  const vibAmp = safeT > wrap2At ? vibSpring.sample(safeT - wrap2At, vibScale) : 0;

  let stage = 0;
  if (safeT >= pin2At) stage = 4;
  else if (safeT >= stretchAt) stage = 3;
  else if (safeT >= wrapAt) stage = 2;
  else if (safeT >= pin1At) stage = 1;

  return {
    visible: safeT >= pin1At,
    stage,
    material,
    pin1P,
    pin1Impact,
    pin1Approach,
    wrap1P,
    stretchP,
    pin2P,
    pin2Impact,
    pin2Approach,
    wrap2P,
    vibAmp,
    timings: {
      pin1At,
      wrapAt,
      wrap1Dur,
      stretchAt,
      stretchDur,
      pin2At,
      wrap2At,
    },
  };
}

function hashFloat(seed) {
  let a = (seed >>> 0) || 1;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Deterministic micro-shake [dx, dy, dRollDeg] triggered by pin slams, rubber stamps, and reveals.
 * @param {number} t - Current timeline timestamp in seconds
 * @param {Array<number|{t:number, intensity?:number, freq?:number, decay?:number, seed?:number, kind?:string}>} triggers
 * @returns {[number, number, number]} [dx, dy, dRollDeg]
 */
export function impactShake(t, triggers = []) {
  if (!Number.isFinite(t) || !Array.isArray(triggers) || triggers.length === 0) {
    return [0, 0, 0];
  }
  let dx = 0;
  let dy = 0;
  let dRoll = 0;

  for (let i = 0; i < triggers.length; i++) {
    const raw = triggers[i];
    const trig = typeof raw === 'number' ? { t: raw } : raw;
    if (!trig || !Number.isFinite(trig.t)) continue;
    const dt = t - trig.t;
    if (dt < 0 || dt > 1.0) continue;

    const intensity = Number.isFinite(trig.intensity) ? trig.intensity : 1.0;
    const freq = Number.isFinite(trig.freq) ? trig.freq : 25;
    const decay = Number.isFinite(trig.decay) ? trig.decay : 10.5;
    const seed = Number.isFinite(trig.seed) ? trig.seed : Math.round(trig.t * 1000) + i * 131;

    const phX = hashFloat(seed * 17 + 1) * Math.PI * 2;
    const phY = hashFloat(seed * 31 + 2) * Math.PI * 2;
    const phR = hashFloat(seed * 53 + 3) * Math.PI * 2;

    const onset = 1 - Math.exp(-dt * 140);
    const env = onset * Math.exp(-dt * decay) * intensity;
    const w = 2 * Math.PI * freq;

    dx += env * 0.024 * (Math.sin(w * dt + phX) + 0.45 * Math.sin(w * 1.61 * dt + phY));
    dy += env * 0.032 * (Math.cos(w * 0.94 * dt + phY) + 0.4 * Math.sin(w * 1.47 * dt + phX));
    dRoll += env * 0.26 * Math.sin(w * 1.12 * dt + phR);
  }

  return [dx, dy, dRoll];
}

function buildLookupMap(collection) {
  const map = new Map();
  if (!collection) return map;
  if (collection instanceof Map) {
    for (const [k, v] of collection.entries()) map.set(k, v);
  } else if (Array.isArray(collection)) {
    for (const item of collection) {
      if (item && item.id) map.set(item.id, item);
    }
  } else if (typeof collection === 'object') {
    for (const [k, v] of Object.entries(collection)) map.set(k, v);
  }
  return map;
}

function resolveSafeMargins(aspect, safeArea) {
  let preset;
  if (aspect <= 0.62) preset = SAFE_AREAS['9:16'];
  else if (aspect <= 0.85) preset = SAFE_AREAS['4:5'];
  else preset = SAFE_AREAS['1:1'];

  if (Array.isArray(safeArea) && safeArea.length >= 4) {
    return {
      top: safeArea[0],
      right: safeArea[1],
      bottom: safeArea[2],
      left: safeArea[3],
    };
  }
  if (safeArea && typeof safeArea === 'object') {
    return {
      top: safeArea.top ?? preset.top,
      right: safeArea.right ?? preset.right,
      bottom: safeArea.bottom ?? preset.bottom,
      left: safeArea.left ?? preset.left,
    };
  }
  return preset;
}

function parseAspect(aspect, fallback = 16 / 9) {
  if (typeof aspect === 'number' && Number.isFinite(aspect) && aspect > 0) return aspect;
  if (typeof aspect === 'string') {
    const trimmed = aspect.trim();
    if (trimmed === '9:16') return 9 / 16;
    if (trimmed === '16:9') return 16 / 9;
    if (trimmed === '1:1') return 1;
    if (trimmed === '4:5') return 4 / 5;
    const parts = trimmed.split(':').map(Number);
    if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) && parts[0] > 0 && parts[1] > 0) {
      return parts[0] / parts[1];
    }
    const num = Number(trimmed);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return fallback;
}

function resolveBoardDims(board) {
  const preset = board?.preset && BOARD_PRESETS[board.preset] ? BOARD_PRESETS[board.preset] : null;
  const width =
    Number.isFinite(board?.width) && board.width > 0
      ? board.width
      : preset?.width ?? BOARD_DEFAULTS.width;
  const height =
    Number.isFinite(board?.height) && board.height > 0
      ? board.height
      : preset?.height ?? BOARD_DEFAULTS.height;
  return {
    width,
    height,
    zones: Array.isArray(board?.zones) ? board.zones : [],
    portraitMode: board?.portraitMode || BOARD_DEFAULTS.portraitMode,
  };
}

/**
 * Computes the maximum camera Z distance in portrait mode (`aspect < 0.8`) so the
 * corkboard fills at least ~82–96% of the vertical viewport height (never shrinking
 * into a tiny horizontal strip surrounded by dead black space).
 */
export function computeMaxPortraitZ(boardHeight = BOARD_DEFAULTS.height, fovDeg = SHOT_DEFAULTS.fov, pad = 1.12) {
  const safeH = Number.isFinite(boardHeight) && boardHeight > 0 ? boardHeight : BOARD_DEFAULTS.height;
  const safeFov = clamp(Number.isFinite(fovDeg) ? fovDeg : SHOT_DEFAULTS.fov, 12, 120);
  const vFovRad = (safeFov * Math.PI) / 180;
  const tanHalfV = Math.max(1e-4, Math.tan(vFovRad * 0.5));
  return ((safeH * 0.5) / tanHalfV) * pad;
}

function getEvidenceBounds(items) {
  if (!items || items.length === 0) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let maxZ = 0;
  let count = 0;

  for (const ev of items) {
    if (!ev || !Array.isArray(ev.pos) || !Number.isFinite(ev.pos[0]) || !Number.isFinite(ev.pos[1])) continue;
    const hw = (Array.isArray(ev.size) && Number.isFinite(ev.size[0]) ? ev.size[0] : 2.2) * 0.5;
    const hh = (Array.isArray(ev.size) && Number.isFinite(ev.size[1]) ? ev.size[1] : 2.2) * 0.5;
    minX = Math.min(minX, ev.pos[0] - hw);
    maxX = Math.max(maxX, ev.pos[0] + hw);
    minY = Math.min(minY, ev.pos[1] - hh);
    maxY = Math.max(maxY, ev.pos[1] + hh);
    maxZ = Math.max(maxZ, (ev.layer ?? 0) * 0.03);
    count += 1;
  }
  if (count === 0) return null;
  return {
    minX,
    maxX,
    minY,
    maxY,
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
    cz: maxZ,
    w: Math.max(0.8, maxX - minX),
    h: Math.max(0.8, maxY - minY),
  };
}

function defaultFramingForMove(shot) {
  if (shot.framing) return shot.framing;
  if (Array.isArray(shot.compare) && shot.compare.length >= 2) return 'two-shot';
  switch (shot.move) {
    case 'establishing':
    case 'pullback-reveal':
    case 'board-flip-follow':
      return 'wide';
    case 'panoramic-sweep':
      return 'panoramic';
    case 'over-pin-orbit':
      return 'macro';
    case 'snap-zoom':
    case 'rack-focus':
      return 'tight';
    case 'chronological-pan':
      return 'cluster';
    default:
      return 'medium';
  }
}

const FRAMING_PAD = Object.freeze({
  macro: 0.92,
  tight: 1.18,
  medium: 1.48,
  'two-shot': 1.28,
  cluster: 1.32,
  wide: 1.08,
  panoramic: 1.05,
});

const WIDE_PORTRAIT_MOVES = new Set([
  'establishing',
  'pullback-reveal',
  'panoramic-sweep',
  'board-flip-follow',
]);

/**
 * Semantic Shot Pose Compiler (CaseFile v3.0).
 * Accepts a shot with manual `from`/`to` OR high-level semantic fields
 * (`focus`, `compare`, `framing`, `foregroundId`, `rackFocusAt`, `rackFocusDur`,
 * `portraitMode`, `focusEvidenceId`, `trackConnectionId`) plus a manifest (or
 * `{ board, evidenceMap, connections }`) and target `aspect`, returning compiled
 * `{ from, to, targetBounds, focusPoint, framing, portraitMode, maxPortraitZ, boardFillZ, activeSpanX, isSemantic }`.
 *
 * Pure and deterministic: never mutates `shot` or `manifest`.
 */
export function compileShotPose(shot, manifest = {}, aspect = 16 / 9, prevEndPose = null) {
  const safeShot = shot && typeof shot === 'object' ? shot : {};
  const asp = parseAspect(aspect, parseAspect(manifest?.meta?.aspect, 16 / 9));

  // Multi-board offset resolution (when manifest.boards[] has 2+ physical boards)
  let activeBoardSpec = manifest?.board;
  let boardWorldOffset = [0, 0, 0];
  const targetBoardId = safeShot.boardId || safeShot.focusBoard || null;
  if (Array.isArray(manifest?.boards) && manifest.boards.length > 1) {
    const offsets = resolveMultiBoardOffsets(manifest.boards);
    const chosenId =
      targetBoardId ||
      (safeShot.focusEvidenceId
        ? (manifest.evidence || []).find((e) => e.id === safeShot.focusEvidenceId)?.boardId
        : null) ||
      (typeof safeShot.focus === 'string'
        ? (manifest.evidence || []).find((e) => e.id === safeShot.focus)?.boardId
        : null) ||
      manifest.boards[0].id;
    const foundIdx = manifest.boards.findIndex((b) => b.id === chosenId);
    if (foundIdx >= 0) {
      activeBoardSpec = manifest.boards[foundIdx];
      boardWorldOffset = offsets[foundIdx]?.offset || [0, 0, 0];
    }
  }

  const board = resolveBoardDims(activeBoardSpec);
  const evMap =
    manifest?.evidenceMap instanceof Map
      ? manifest.evidenceMap
      : buildLookupMap(manifest?.evidence || manifest?.evidenceMap);
  const connMap =
    manifest?.connections instanceof Map
      ? manifest.connections
      : buildLookupMap(manifest?.connections);

  const side = safeShot.side || SHOT_DEFAULTS.side;
  const allSideEvidence = [...evMap.values()].filter((ev) => (ev?.side || 'front') === side);
  const sideBounds = getEvidenceBounds(allSideEvidence) || {
    minX: -board.width * 0.36,
    maxX: board.width * 0.36,
    minY: -board.height * 0.34,
    maxY: board.height * 0.34,
    cx: 0,
    cy: 0,
    cz: 0,
    w: board.width * 0.72,
    h: board.height * 0.68,
  };

  const fov = Number.isFinite(safeShot.fov) && safeShot.fov > 0 ? safeShot.fov : SHOT_DEFAULTS.fov;
  const fovRad = (fov * Math.PI) / 180;
  const tanHalfV = Math.max(1e-4, Math.tan(fovRad * 0.5));
  const tanHalfH = tanHalfV * asp;

  const portraitMode =
    safeShot.portraitMode && safeShot.portraitMode !== 'auto'
      ? safeShot.portraitMode
      : board.portraitMode || 'auto';
  const isPortrait = asp < 0.8 && portraitMode !== 'vertical-board';
  const boardFillZ = (board.height * 0.5) / tanHalfV;
  const maxPortraitZ = computeMaxPortraitZ(board.height, fov, 1.12);

  const framing = defaultFramingForMove(safeShot);
  const framingPad = FRAMING_PAD[framing] ?? 1.35;

  // Resolve semantic target region (center + natural bounding box)
  let region = null;
  let compareItems = null;
  let connStartPt = null;
  let connEndPt = null;

  if (Array.isArray(safeShot.compare) && safeShot.compare.length >= 2) {
    compareItems = safeShot.compare.map((id) => evMap.get(id)).filter(Boolean);
    region = getEvidenceBounds(compareItems);
  }

  if (!region && Array.isArray(safeShot.focus) && safeShot.focus.length >= 2 && Number.isFinite(safeShot.focus[0]) && Number.isFinite(safeShot.focus[1])) {
    const bw = Array.isArray(safeShot.targetBounds) ? safeShot.targetBounds[0] : 3.2;
    const bh = Array.isArray(safeShot.targetBounds) ? safeShot.targetBounds[1] : 2.6;
    region = {
      minX: safeShot.focus[0] - bw * 0.5,
      maxX: safeShot.focus[0] + bw * 0.5,
      minY: safeShot.focus[1] - bh * 0.5,
      maxY: safeShot.focus[1] + bh * 0.5,
      cx: safeShot.focus[0],
      cy: safeShot.focus[1],
      cz: 0,
      w: bw,
      h: bh,
    };
  }

  if (!region && typeof safeShot.focus === 'string' && safeShot.focus.trim().length > 0) {
    const key = safeShot.focus.trim();
    const directEv = evMap.get(key);
    if (directEv && Array.isArray(directEv.pos)) {
      region = getEvidenceBounds([directEv]);
    } else if (key === 'board' || key === 'all' || key === 'full') {
      region = {
        minX: -board.width * 0.46,
        maxX: board.width * 0.46,
        minY: -board.height * 0.44,
        maxY: board.height * 0.44,
        cx: 0,
        cy: 0,
        cz: 0,
        w: board.width * 0.92,
        h: board.height * 0.88,
      };
    } else {
      const zone = board.zones.find((z) => z && (z.id === key || z.name === key || z.label === key));
      if (zone && Array.isArray(zone.bounds) && zone.bounds.length >= 4) {
        const [x0, y0, x1, y1] = zone.bounds;
        region = {
          minX: x0,
          maxX: x1,
          minY: y0,
          maxY: y1,
          cx: (x0 + x1) * 0.5,
          cy: (y0 + y1) * 0.5,
          cz: 0,
          w: Math.max(1.5, x1 - x0),
          h: Math.max(1.5, y1 - y0),
        };
      } else {
        const matched = allSideEvidence.filter(
          (ev) =>
            ev.cluster === key ||
            ev.zone === key ||
            (Array.isArray(ev.entityIds) && ev.entityIds.includes(key))
        );
        if (matched.length > 0) {
          region = getEvidenceBounds(matched);
        }
      }
    }
  }

  if (safeShot.trackConnectionId) {
    const conn = connMap.get(safeShot.trackConnectionId);
    if (conn) {
      const evA = evMap.get(conn.fromId);
      const evB = evMap.get(conn.toId);
      if (evA?.pos && evB?.pos) {
        connStartPt = [evA.pos[0], evA.pos[1], (evA.layer ?? 0) * 0.03];
        connEndPt = [evB.pos[0], evB.pos[1], (evB.layer ?? 0) * 0.03];
        if (!region) {
          region = getEvidenceBounds([evA, evB]);
        }
      }
    }
  }

  if (!region && safeShot.focusEvidenceId) {
    const ev = evMap.get(safeShot.focusEvidenceId);
    if (ev?.pos) {
      region = getEvidenceBounds([ev]);
    }
  }

  if (!region) {
    region = sideBounds;
  }

  const targetBounds =
    Array.isArray(safeShot.targetBounds) && safeShot.targetBounds.length >= 2
      ? [safeShot.targetBounds[0], safeShot.targetBounds[1]]
      : [
          Math.max(1.6, region.w * framingPad),
          Math.max(1.4, region.h * framingPad),
        ];

  const hasExplicitFrom = Boolean(
    safeShot.from && Array.isArray(safeShot.from.pos) && Array.isArray(safeShot.from.target)
  );
  const hasExplicitTo = Boolean(
    safeShot.to && Array.isArray(safeShot.to.pos) && Array.isArray(safeShot.to.target)
  );
  const isSemantic = !hasExplicitFrom || !hasExplicitTo;

  // Compute optical camera distance for the semantic framing
  let idealZ;
  if (isPortrait) {
    if (framing === 'wide' || framing === 'panoramic' || WIDE_PORTRAIT_MOVES.has(safeShot.move)) {
      idealZ =
        safeShot.move === 'board-flip-follow'
          ? clamp(boardFillZ * 0.96, 14.5, Math.min(16.5, maxPortraitZ))
          : clamp(boardFillZ * 0.86, 11.5, Math.min(15.5, maxPortraitZ));
    } else {
      const margins = resolveSafeMargins(asp, null);
      const usableW = Math.max(0.28, 1 - (margins.left ?? 0.111) - (margins.right ?? 0.178));
      const usableH = Math.max(0.28, 1 - Math.max(0.15, margins.top ?? 0.15) - Math.max(0.35, margins.bottom ?? 0.35));
      const reqH = targetBounds[0] / (2 * tanHalfH * usableW);
      const reqV = targetBounds[1] / (2 * tanHalfV * usableH);
      idealZ = clamp(Math.max(reqH, reqV), 2.4, maxPortraitZ * 0.96);
    }
  } else {
    const usableW = 0.84;
    const usableH = 0.82;
    if (framing === 'panoramic') {
      idealZ = clamp(boardFillZ * 0.92, 6.5, boardFillZ * 1.15);
    } else if (framing === 'wide') {
      const boardReqH = (board.width * 0.94) / (2 * tanHalfH * 0.92);
      const boardReqV = (board.height * 0.94) / (2 * tanHalfV * 0.92);
      idealZ = clamp(Math.max(boardReqH, boardReqV) * 0.96, 8.0, boardFillZ * 1.65);
    } else {
      const reqH = targetBounds[0] / (2 * tanHalfH * usableW);
      const reqV = targetBounds[1] / (2 * tanHalfV * usableH);
      const minZ = framing === 'macro' ? 2.1 : framing === 'tight' ? 3.0 : 3.8;
      idealZ = clamp(Math.max(reqH, reqV), minZ, boardFillZ * 1.5);
    }
  }

  // Compute safe horizontal sweep bounds for panoramic & 9:16 portrait wide sweeps
  const sweepZ = isPortrait
    ? clamp(boardFillZ * 0.86, 11.5, Math.min(15.5, maxPortraitZ))
    : clamp(boardFillZ * 0.92, 7.0, boardFillZ * 1.12);
  const visHalfW = sweepZ * tanHalfH;
  const maxPanX = Math.max(0, board.width * 0.5 - visHalfW * 0.86);
  const activeMinX = clamp(sideBounds.minX + visHalfW * 0.45, -maxPanX, maxPanX);
  const activeMaxX = clamp(sideBounds.maxX - visHalfW * 0.45, -maxPanX, maxPanX);
  const activeSpanX = [Math.min(activeMinX, activeMaxX), Math.max(activeMinX, activeMaxX)];

  const cx = region.cx;
  const cy = region.cy;
  const cz = region.cz ?? 0;

  let fromPose = hasExplicitFrom
    ? { pos: [...safeShot.from.pos], target: [...safeShot.from.target] }
    : null;
  let toPose = hasExplicitTo
    ? { pos: [...safeShot.to.pos], target: [...safeShot.to.target] }
    : null;

  if (isSemantic) {
    let genFrom;
    let genTo;

    switch (safeShot.move) {
      case 'establishing': {
        if (isPortrait) {
          const x0 = activeSpanX[0];
          const x1 = lerp(activeSpanX[0], activeSpanX[1], 0.72);
          const y0 = clamp(sideBounds.cy * 0.35, -board.height * 0.14, board.height * 0.14);
          genFrom = { pos: [x0, y0 + 0.12, clamp(sweepZ * 1.04, 11.8, Math.min(15.5, maxPortraitZ))], target: [x0, y0, 0] };
          genTo = { pos: [x1, y0, clamp(sweepZ * 0.96, 11.5, Math.min(15.2, maxPortraitZ))], target: [x1, y0, 0] };
        } else {
          genFrom = { pos: [cx - 0.35, cy + 0.15, idealZ * 1.09], target: [cx - 0.15, cy, cz] };
          genTo = { pos: [cx, cy, idealZ * 0.96], target: [cx, cy, cz] };
        }
        break;
      }
      case 'panoramic-sweep': {
        const zGlide = isPortrait
          ? clamp(boardFillZ * 0.86, 11.5, Math.min(15.5, maxPortraitZ))
          : sweepZ;
        const pHalfW = zGlide * tanHalfH;
        const pMaxX = Math.max(0, board.width * 0.5 - pHalfW * 0.88);
        const spanMin = clamp(
          safeShot.focus ? region.minX + pHalfW * 0.45 : sideBounds.minX + pHalfW * 0.45,
          -pMaxX,
          pMaxX
        );
        const spanMax = clamp(
          safeShot.focus ? region.maxX - pHalfW * 0.45 : sideBounds.maxX - pHalfW * 0.45,
          -pMaxX,
          pMaxX
        );
        const yGlide = clamp(region.cy * 0.45, -board.height * 0.18, board.height * 0.18);
        const leftX = Math.min(spanMin, spanMax);
        const rightX = Math.max(spanMin, spanMax);
        const sweepX0 = rightX - leftX > 0.6 ? leftX : clamp(cx - Math.min(2.6, pMaxX), -pMaxX, pMaxX);
        const sweepX1 = rightX - leftX > 0.6 ? rightX : clamp(cx + Math.min(2.6, pMaxX), -pMaxX, pMaxX);
        genFrom = { pos: [sweepX0, yGlide, zGlide], target: [sweepX0, yGlide, cz] };
        genTo = { pos: [sweepX1, yGlide, zGlide * 0.98], target: [sweepX1, yGlide, cz] };
        break;
      }
      case 'pullback-reveal': {
        const startZ = prevEndPose
          ? clamp(prevEndPose.pos[2], 3.5, isPortrait ? maxPortraitZ * 0.82 : idealZ * 0.72)
          : clamp(idealZ * 0.55, 3.8, isPortrait ? 9.5 : idealZ * 0.72);
        const startX = prevEndPose ? prevEndPose.target[0] : cx;
        const startY = prevEndPose ? prevEndPose.target[1] : cy;
        if (isPortrait) {
          const endZ = clamp(boardFillZ * 0.9, 12.2, Math.min(15.5, maxPortraitZ));
          const endX = clamp(lerp(startX, sideBounds.cx, 0.7), -maxPanX, maxPanX);
          const endY = clamp(sideBounds.cy * 0.3, -board.height * 0.14, board.height * 0.14);
          genFrom = { pos: [startX, startY, startZ], target: [startX, startY, cz] };
          genTo = { pos: [endX, endY, endZ], target: [endX, endY, 0] };
        } else {
          genFrom = { pos: [startX, startY, startZ], target: [startX, startY, cz] };
          genTo = { pos: [0, 0.1, idealZ], target: [0, 0, 0] };
        }
        break;
      }
      case 'string-track': {
        const pA = connStartPt || (compareItems?.[0]?.pos ? [compareItems[0].pos[0], compareItems[0].pos[1], 0] : [cx - 1.5, cy, cz]);
        const pB = connEndPt || (compareItems?.[1]?.pos ? [compareItems[1].pos[0], compareItems[1].pos[1], 0] : [cx + 1.5, cy, cz]);
        const trackZ = isPortrait ? clamp(idealZ * 0.82, 4.5, maxPortraitZ * 0.78) : clamp(idealZ * 0.85, 4.2, 8.2);
        genFrom = { pos: [pA[0], pA[1], trackZ], target: [pA[0], pA[1], pA[2]] };
        genTo = { pos: [pB[0], pB[1], trackZ * 0.96], target: [pB[0], pB[1], pB[2]] };
        break;
      }
      case 'orbit-inspect': {
        const az = 0.28;
        genFrom = {
          pos: [cx - Math.sin(az) * idealZ, cy + 0.18, cz + Math.cos(az) * idealZ],
          target: [cx, cy, cz],
        };
        genTo = {
          pos: [cx + Math.sin(az) * idealZ, cy + 0.12, cz + Math.cos(az) * idealZ * 0.96],
          target: [cx, cy, cz],
        };
        break;
      }
      case 'over-pin-orbit': {
        const pinZ = clamp(idealZ * 0.88, 2.4, isPortrait ? maxPortraitZ * 0.7 : 5.4);
        const pinY = cy + (region.h * 0.32);
        genFrom = { pos: [cx - 0.85, pinY + 0.32, cz + pinZ], target: [cx, cy + region.h * 0.12, cz] };
        genTo = { pos: [cx + 0.85, pinY + 0.22, cz + pinZ * 0.96], target: [cx, cy + region.h * 0.12, cz] };
        break;
      }
      case 'snap-zoom': {
        const fromZ = clamp(idealZ * 1.42, idealZ + 1.4, isPortrait ? maxPortraitZ : boardFillZ * 1.45);
        genFrom = { pos: [cx, cy, fromZ], target: [cx, cy, cz] };
        genTo = { pos: [cx, cy, clamp(idealZ * 0.9, 2.4, maxPortraitZ)], target: [cx, cy, cz] };
        break;
      }
      case 'dutch-glide': {
        const dx = isPortrait ? 0.35 : 0.65;
        genFrom = { pos: [cx - dx, cy - 0.1, idealZ * 1.05], target: [cx - dx * 0.4, cy - 0.05, cz] };
        genTo = { pos: [cx + dx * 0.5, cy + 0.08, idealZ * 0.96], target: [cx + dx * 0.2, cy + 0.04, cz] };
        break;
      }
      case 'chronological-pan': {
        const x0 = clamp(region.minX + region.w * 0.22, -board.width * 0.42, board.width * 0.42);
        const x1 = clamp(region.maxX - region.w * 0.22, -board.width * 0.42, board.width * 0.42);
        const zPan = isPortrait ? clamp(idealZ, 5.5, maxPortraitZ * 0.88) : clamp(idealZ, 4.8, 10.5);
        genFrom = { pos: [x0, cy, zPan], target: [x0, cy, cz] };
        genTo = { pos: [x1, cy, zPan], target: [x1, cy, cz] };
        break;
      }
      case 'rack-focus': {
        const fgEv = safeShot.foregroundId ? evMap.get(safeShot.foregroundId) : null;
        const driftX = fgEv?.pos ? clamp((cx - fgEv.pos[0]) * 0.12, -0.45, 0.45) : 0.24;
        const zRack = clamp(idealZ, 3.0, isPortrait ? maxPortraitZ * 0.85 : 8.5);
        genFrom = { pos: [cx - driftX, cy + 0.08, zRack * 1.03], target: [cx, cy, cz] };
        genTo = { pos: [cx + driftX, cy + 0.02, zRack * 0.96], target: [cx, cy, cz] };
        break;
      }
      case 'board-flip-follow': {
        const endZ = isPortrait
          ? clamp(boardFillZ * 0.9, 12.5, Math.min(15.8, maxPortraitZ))
          : clamp(idealZ * 0.72, 6.0, 12.5);
        genFrom = prevEndPose
          ? { pos: [...prevEndPose.pos], target: [...prevEndPose.target] }
          : { pos: [0, 0.2, endZ], target: [0, 0, 0] };
        genTo = { pos: [cx, cy, endZ], target: [cx, cy, cz] };
        break;
      }
      case 'whip-pan': {
        const startX = prevEndPose ? prevEndPose.target[0] : (compareItems?.[0]?.pos?.[0] ?? cx - 3.0);
        const startY = prevEndPose ? prevEndPose.target[1] : (compareItems?.[0]?.pos?.[1] ?? cy);
        const zWhip = clamp(idealZ, 3.6, isPortrait ? maxPortraitZ * 0.9 : 10.0);
        genFrom = { pos: [startX, startY, prevEndPose ? clamp(prevEndPose.pos[2], 3.6, isPortrait ? maxPortraitZ : 12.0) : zWhip], target: [startX, startY, cz] };
        genTo = { pos: [cx, cy, zWhip], target: [cx, cy, cz] };
        break;
      }
      case 'dolly-in':
      default: {
        // In 9:16 portrait compare two-shot where items are horizontally spread wider than viewport,
        // glide subtly from item A toward item B so both are large and legible!
        if (isPortrait && compareItems && compareItems.length >= 2) {
          const a = compareItems[0];
          const b = compareItems[compareItems.length - 1];
          const spanDist = Math.abs((b.pos?.[0] ?? 0) - (a.pos?.[0] ?? 0));
          const visWAtMax = 2 * maxPortraitZ * tanHalfH * 0.72;
          if (spanDist > visWAtMax * 0.85) {
            const zItem = clamp(Math.max(a.size?.[0] ?? 2.4, b.size?.[0] ?? 2.4) * 1.25 / (2 * tanHalfH * 0.71), 5.0, maxPortraitZ * 0.88);
            genFrom = { pos: [a.pos[0], a.pos[1], zItem], target: [a.pos[0], a.pos[1], cz] };
            genTo = { pos: [b.pos[0], b.pos[1], zItem * 0.96], target: [b.pos[0], b.pos[1], cz] };
            break;
          }
        }
        const startZ = clamp(idealZ * 1.24, idealZ + 0.6, isPortrait ? maxPortraitZ : boardFillZ * 1.5);
        genFrom = { pos: [cx - 0.18, cy + 0.06, startZ], target: [cx - 0.06, cy, cz] };
        genTo = { pos: [cx, cy, clamp(idealZ * 0.94, 2.4, isPortrait ? maxPortraitZ : boardFillZ * 1.4)], target: [cx, cy, cz] };
        break;
      }
    }

    // Smoothly chain semantic `from` from previous shot's end pose when transition !== 'cut'
    if (!fromPose && prevEndPose && safeShot.transition !== 'cut' && safeShot.move !== 'panoramic-sweep' && safeShot.move !== 'establishing') {
      fromPose = {
        pos: [
          prevEndPose.pos[0],
          prevEndPose.pos[1],
          isPortrait ? Math.min(prevEndPose.pos[2], maxPortraitZ) : prevEndPose.pos[2],
        ],
        target: [...prevEndPose.target],
      };
    } else if (!fromPose) {
      fromPose = genFrom;
    }

    if (!toPose) {
      toPose = genTo;
    }

    // Shift compiled semantic poses into the target board's world coordinates when using multi-board `boards[]`
    if (boardWorldOffset[0] !== 0 || boardWorldOffset[1] !== 0 || boardWorldOffset[2] !== 0) {
      const shiftPose = (p) => ({
        pos: [p.pos[0] + boardWorldOffset[0], p.pos[1] + boardWorldOffset[1], p.pos[2] + boardWorldOffset[2]],
        target: [p.target[0] + boardWorldOffset[0], p.target[1] + boardWorldOffset[1], p.target[2] + boardWorldOffset[2]],
      });
      if (!safeShot.from && !prevEndPose) fromPose = shiftPose(fromPose);
      if (!safeShot.to) toPose = shiftPose(toPose);
    }
  }

  return {
    from: fromPose,
    to: toPose,
    targetBounds,
    focusPoint: [cx, cy, cz],
    framing,
    portraitMode,
    isPortrait,
    boardFillZ,
    maxPortraitZ,
    activeSpanX,
    sideBounds,
    board,
    isSemantic,
  };
}

/**
 * 3D Documentary Camera Director supporting all 13 v3.0 camera move primitives,
 * semantic shot compilation (`focus`, `compare`, `framing`, `rack-focus`, `panoramic-sweep`),
 * and 9:16 portrait-native height-fill cinematography (`aspect < 0.8`).
 */
export class CameraDirector {
  /**
   * @param {Array<object>} shots
   * @param {{ connections?: Array<object>|Map, evidenceMap?: Map|Array<object>|object, board?: object, flips?: Array<object>, manifest?: object, aspect?: number|string }} opts
   */
  constructor(shots = [], { connections = [], evidenceMap = {}, board = null, flips = [], manifest = null, aspect = null } = {}) {
    this.shots = [...(Array.isArray(shots) ? shots : [])].sort((a, b) => a.start - b.start);
    this.connections = buildLookupMap(connections);
    this.evidenceMap = buildLookupMap(evidenceMap);
    this.flips = Array.isArray(flips) ? flips : [];
    this.board = resolveBoardDims(board || manifest?.board);
    this.manifest = manifest || null;
    this.defaultAspect = aspect != null ? parseAspect(aspect, 16 / 9) : null;
    this._compiledCache = new Map();
  }

  _compileContext(frameInfo = {}) {
    const b = frameInfo?.board ? resolveBoardDims(frameInfo.board) : this.board;
    return {
      board: b,
      evidenceMap: this.evidenceMap,
      connections: this.connections,
      meta: this.manifest?.meta || null,
    };
  }

  _getCompiledShots(aspect, frameInfo = {}) {
    const asp = parseAspect(aspect ?? this.defaultAspect, 16 / 9);
    const b = frameInfo?.board ? resolveBoardDims(frameInfo.board) : this.board;
    const key = `${asp.toFixed(4)}|${b.width}x${b.height}|${b.portraitMode}`;
    if (this._compiledCache.has(key)) return this._compiledCache.get(key);

    const ctx = this._compileContext(frameInfo);
    const compiled = [];
    let prevEnd = null;
    for (let i = 0; i < this.shots.length; i++) {
      const shot = this.shots[i];
      const c = compileShotPose(shot, ctx, asp, prevEnd);
      compiled.push(c);
      prevEnd = c.to;
    }
    this._compiledCache.set(key, compiled);
    return compiled;
  }

  /**
   * Returns declared hard cut timestamps (shot.start where shot.transition === 'cut' after shot 0).
   * @returns {number[]}
   */
  getCuts() {
    const cuts = [];
    for (let i = 1; i < this.shots.length; i++) {
      if (this.shots[i].transition === 'cut') {
        cuts.push(this.shots[i].start);
      }
    }
    return cuts;
  }

  /**
   * Returns the peak hero framing timestamp within a shot for storyboard pre-shoots.
   * @param {object} shot
   * @returns {number}
   */
  heroTime(shot) {
    if (!shot) return 0;
    if (shot.move === 'rack-focus') {
      const dur = Math.max(0.05, shot.duration ?? 1);
      const rackDur = Number.isFinite(shot.rackFocusDur) && shot.rackFocusDur > 0 ? shot.rackFocusDur : 0.8;
      let rackStart;
      if (Number.isFinite(shot.rackFocusAt)) {
        rackStart =
          shot.rackFocusAt >= shot.start && shot.rackFocusAt <= shot.start + dur
            ? shot.rackFocusAt
            : shot.start + clamp(shot.rackFocusAt, 0, Math.max(0, dur - 0.05));
      } else {
        rackStart = shot.start + dur * 0.35;
      }
      return clamp(rackStart + rackDur + 0.1, shot.start + dur * 0.45, shot.start + dur * 0.9);
    }
    const uMap = {
      establishing: 0.72,
      'dolly-in': 0.78,
      'string-track': 0.65,
      'whip-pan': 0.86,
      'dutch-glide': 0.75,
      'orbit-inspect': 0.62,
      'pullback-reveal': 0.8,
      'chronological-pan': 0.56,
      'snap-zoom': 0.64,
      'over-pin-orbit': 0.52,
      'board-flip-follow': 0.5,
      'rack-focus': 0.76,
      'panoramic-sweep': 0.55,
    };
    const frac = uMap[shot.move] ?? 0.72;
    return shot.start + shot.duration * frac;
  }

  _evidenceCenter(id, zExtra = 0) {
    if (!id) return null;
    const ev = this.evidenceMap.get(id);
    if (!ev || !Array.isArray(ev.pos)) return null;
    const z = (ev.layer ?? 0) * 0.03 + zExtra;
    return [ev.pos[0], ev.pos[1], z];
  }

  _evalConnectionPoint(conn, t) {
    const evA = this.evidenceMap.get(conn.fromId);
    const evB = this.evidenceMap.get(conn.toId);
    if (!evA || !evB) return null;
    const zLift = conn.zLift ?? 0.04;
    const zA = (evA.layer ?? 0) * 0.03 + zLift;
    const zB = (evB.layer ?? 0) * 0.03 + zLift;
    const pA = [evA.pos[0], evA.pos[1], zA];
    const pB = [evB.pos[0], evB.pos[1], zB];
    const stages = evalConnectionStages(conn, t);
    const s = stages.stretchP;
    const pt = lerpVec3(pA, pB, s);
    const sag = conn.sag ?? 0.18;
    pt[1] -= 4 * sag * s * (1 - s);
    return { pt, progress: s };
  }

  _resolveShotEndBounds(shot, compiled = null) {
    if (Array.isArray(shot.targetBounds) && shot.targetBounds.length >= 2) {
      return shot.targetBounds;
    }
    if (compiled && Array.isArray(compiled.targetBounds) && compiled.targetBounds.length >= 2) {
      return compiled.targetBounds;
    }
    if (shot.focusEvidenceId) {
      const ev = this.evidenceMap.get(shot.focusEvidenceId);
      if (ev && Array.isArray(ev.size)) {
        return [ev.size[0] * 1.18, ev.size[1] * 1.18];
      }
    }
    if (shot.move === 'board-flip-follow') {
      return [14.0, 9.2];
    }
    if (shot.move === 'establishing' || shot.move === 'pullback-reveal' || shot.move === 'panoramic-sweep') {
      return [7.2, 5.8];
    }
    if (shot.move === 'over-pin-orbit') {
      return [2.4, 2.0];
    }
    if (shot.move === 'snap-zoom' || shot.move === 'rack-focus') {
      return [2.8, 2.4];
    }
    if (shot.move === 'chronological-pan') {
      return [4.8, 3.6];
    }
    return [3.6, 2.8];
  }

  _adaptVerticalSafeArea(pose, shot, frameInfo, boundsOverride = null, compiled = null, u = 0.5) {
    const aspect = parseAspect(frameInfo?.aspect ?? this.defaultAspect, 16 / 9);
    if (!Number.isFinite(aspect) || aspect <= 0 || aspect >= 1) {
      return pose;
    }

    const board = compiled?.board || this.board;
    const portraitMode =
      compiled?.portraitMode ||
      (shot.portraitMode && shot.portraitMode !== 'auto' ? shot.portraitMode : board.portraitMode || 'auto');
    const portraitNative = aspect < 0.8 && portraitMode !== 'vertical-board';

    const margins = resolveSafeMargins(aspect, frameInfo?.safeArea);
    const marginL = clamp(margins.left ?? 0.07, 0.02, 0.3);
    const marginR = clamp(margins.right ?? 0.14, 0.02, 0.3);
    const usableW = Math.max(0.25, 1 - marginL - marginR);

    // Upper-middle safe window: clear at least top 15% header and bottom 35% caption dead zone
    const marginTop = clamp(Math.max(0.15, margins.top ?? 0.15), 0.1, 0.35);
    const marginBottom = clamp(Math.max(0.35, margins.bottom ?? 0.35), 0.2, 0.5);
    const usableH = Math.max(0.22, 1 - marginTop - marginBottom);

    const fovRad = (pose.fov * Math.PI) / 180;
    const tanHalfV = Math.max(1e-4, Math.tan(fovRad / 2));
    const tanHalfH = tanHalfV * aspect;

    const boardFillZ = (board.height * 0.5) / tanHalfV;
    const maxPortraitZ = computeMaxPortraitZ(board.height, pose.fov, 1.12);

    const vx = pose.pos[0] - pose.target[0];
    const vy = pose.pos[1] - pose.target[1];
    const vz = pose.pos[2] - pose.target[2];
    const curDist = Math.max(1e-4, Math.hypot(vx, vy, vz));

    // Portrait-Native Handling for Wide / Establishing / Pullback / Flip / Panoramic shots in 9:16:
    // Keep camera tight enough that board height fills ~82–100% of vertical viewport
    // and perform a smooth horizontal panoramic sweep instead of zooming out into black void!
    if (portraitNative && WIDE_PORTRAIT_MOVES.has(shot.move)) {
      const targetZCap =
        shot.move === 'board-flip-follow'
          ? clamp(boardFillZ * 0.96, 14.5, Math.min(16.5, maxPortraitZ))
          : clamp(boardFillZ * 0.88, 11.5, Math.min(15.5, maxPortraitZ));

      let effDist;
      if (shot.move === 'board-flip-follow') {
        const flipArc = Math.pow(Math.sin(clamp(u, 0, 1) * Math.PI), 1.5);
        const baseZ = Math.min(curDist, clamp(boardFillZ * 0.84, 11.2, 14.6));
        effDist = lerp(baseZ, targetZCap, flipArc);
        effDist = clamp(effDist, 7.5, Math.min(16.5, maxPortraitZ));
      } else if (shot.move === 'pullback-reveal') {
        const rev = smootherstep(0, 1, Math.pow(clamp(u, 0, 1), 0.85));
        const startZ = Math.min(curDist, clamp(boardFillZ * 0.72, 6.5, 12.2));
        effDist = lerp(startZ, targetZCap, rev);
        effDist = clamp(effDist, 5.5, Math.min(15.5, maxPortraitZ));
      } else {
        // establishing / panoramic-sweep
        effDist = clamp(
          curDist > targetZCap ? targetZCap : Math.max(curDist, clamp(boardFillZ * 0.72, 11.5, targetZCap)),
          11.2,
          Math.min(15.5, maxPortraitZ)
        );
      }

      const scale = effDist / curDist;
      const pos = [
        pose.target[0] + vx * scale,
        pose.target[1] + vy * scale,
        pose.target[2] + vz * scale,
      ];
      const target = [...pose.target];

      // Add smooth cinematic horizontal sweep for establishing / pullback-reveal when manual poses have little X travel
      const visHalfW = effDist * tanHalfH;
      const maxPanX = Math.max(0, board.width * 0.5 - visHalfW * 0.86);
      const spanX = compiled?.activeSpanX || [-maxPanX * 0.65, maxPanX * 0.65];

      if ((shot.move === 'establishing' || shot.move === 'pullback-reveal') && !compiled?.isSemantic) {
        const rawSpanX = Math.abs((shot.to?.target?.[0] ?? 0) - (shot.from?.target?.[0] ?? 0));
        if (rawSpanX < 1.2 && maxPanX > 0.6) {
          const sweepE = smootherstep(0, 1, clamp(u, 0, 1));
          const sx0 = clamp(
            shot.move === 'establishing' ? spanX[0] : target[0],
            -maxPanX,
            maxPanX
          );
          const sx1 = clamp(
            shot.move === 'establishing'
              ? lerp(spanX[0], spanX[1], 0.68)
              : clamp((compiled?.sideBounds?.cx ?? 0) + (spanX[1] - spanX[0]) * 0.22, -maxPanX, maxPanX),
            -maxPanX,
            maxPanX
          );
          const sweepDeltaX = lerp(sx0, sx1, sweepE) - target[0];
          target[0] += sweepDeltaX;
          pos[0] += sweepDeltaX;
        }
      }

      // Keep vertical framing tightly locked onto the board so no dead black bars appear top or bottom
      const maxPanY = Math.max(0, board.height * 0.5 - effDist * tanHalfV * 0.9);
      const desiredNdcY = (marginBottom - marginTop) * 0.22; // gentle shift without exposing bottom wall
      const shiftY = desiredNdcY * (effDist * tanHalfV);
      target[1] = clamp(target[1] - shiftY, -maxPanY - 0.65, maxPanY + 0.35);
      pos[1] = clamp(pos[1] - shiftY * 0.85, -maxPanY - 0.55, maxPanY + 1.2);
      target[0] = clamp(target[0], -maxPanX - 0.35, maxPanX + 0.35);
      pos[0] = clamp(pos[0], -maxPanX - 0.9, maxPanX + 0.9);

      return { ...pose, pos, target };
    }

    // Close / medium / focal shots (or vertical-board / 4:5): fit focal evidence inside SAFE_AREAS,
    // and in portrait-native 9:16 NEVER pull camera past `maxPortraitZ`!
    const bounds = boundsOverride || this._resolveShotEndBounds(shot, compiled);
    const reqDistH = bounds[0] / (2 * tanHalfH * usableW);
    const reqDistV = bounds[1] / (2 * tanHalfV * usableH);
    const reqDist = Math.max(reqDistH, reqDistV);

    let effDist = Math.max(curDist, reqDist);
    if (portraitNative) {
      const maxDistForZ = Math.max(2.0, maxPortraitZ - Math.max(0, pose.target[2]));
      effDist = Math.min(effDist, maxDistForZ);
    }

    const scale = effDist / curDist;
    const pos = [
      pose.target[0] + vx * scale,
      pose.target[1] + vy * scale,
      pose.target[2] + vz * scale,
    ];
    const target = [...pose.target];

    // Shift target.y downward (and slightly offset X if right rail > left margin) so subject projects into upper-middle safe window
    const desiredNdcY = marginBottom - marginTop;
    const desiredNdcX = marginL - marginR;
    const halfH = effDist * tanHalfV;
    const halfW = effDist * tanHalfH;

    const shiftY = desiredNdcY * halfH;
    const shiftX = -desiredNdcX * halfW;

    target[1] -= shiftY;
    pos[1] -= shiftY * 0.85;
    target[0] += shiftX;
    pos[0] += shiftX * 0.85;

    return { ...pose, pos, target };
  }

  _evalRawShot(shot, compiled, t, frameInfo, prevShot = null, prevCompiled = null) {
    const localT = clamp(t - shot.start, 0, shot.duration);
    const u = shot.duration > 0 ? clamp(localT / shot.duration, 0, 1) : 1;
    const easing = shot.easing ?? SHOT_DEFAULTS.easing;
    const e = applyEasing(u, easing);

    const fromPos = compiled.from.pos;
    const fromTarget = compiled.from.target;
    const toPos = compiled.to.pos;
    const toTarget = compiled.to.target;

    let pos = lerpVec3(fromPos, toPos, e);
    let target = lerpVec3(fromTarget, toTarget, e);
    let rollDeg = shot.rollDeg ?? SHOT_DEFAULTS.rollDeg;
    let fov = shot.fov ?? SHOT_DEFAULTS.fov;
    const aperture = shot.aperture ?? SHOT_DEFAULTS.aperture;
    let maxBlur = clamp(aperture * 0.014, 0, 0.045);

    const aspect = parseAspect(frameInfo?.aspect ?? this.defaultAspect, 16 / 9);
    const isPortraitNative = aspect < 0.8 && compiled.portraitMode !== 'vertical-board';

    switch (shot.move) {
      case 'establishing': {
        const driftX = Math.sin(t * 0.55) * 0.035;
        const driftY = Math.cos(t * 0.42) * 0.025;
        pos = [pos[0] + driftX, pos[1] + driftY, pos[2]];
        maxBlur = clamp(aperture * 0.008, 0, 0.025);
        break;
      }
      case 'dolly-in': {
        // Eased optical push-in with axial roll stability
        break;
      }
      case 'string-track': {
        const conn = shot.trackConnectionId ? this.connections.get(shot.trackConnectionId) : null;
        if (conn) {
          const tracked = this._evalConnectionPoint(conn, t);
          if (tracked) {
            const offset = lerpVec3(
              [fromPos[0] - fromTarget[0], fromPos[1] - fromTarget[1], fromPos[2] - fromTarget[2]],
              [toPos[0] - toTarget[0], toPos[1] - toTarget[1], toPos[2] - toTarget[2]],
              e
            );
            const wTrack = smootherstep(0, 0.16, u) * (1 - smootherstep(0.84, 1.0, u));
            target = lerpVec3(target, tracked.pt, wTrack);
            pos = [target[0] + offset[0], target[1] + offset[1], target[2] + offset[2]];
          }
        }
        break;
      }
      case 'whip-pan': {
        const whip = smootherstep(0.16, 0.84, u);
        const wSteep = whip * whip * (3 - 2 * whip);
        const vel = Math.sin(clamp((u - 0.16) / 0.68, 0, 1) * Math.PI);
        const dirSign = Math.sign(toTarget[0] - fromTarget[0] || 1);
        pos = lerpVec3(fromPos, toPos, wSteep);
        target = lerpVec3(fromTarget, toTarget, wSteep);
        rollDeg += dirSign * vel * 2.4;
        maxBlur = clamp(maxBlur + vel * 0.018, 0, 0.05);
        break;
      }
      case 'dutch-glide': {
        const rollRamp = smootherstep(0, 0.35, u);
        const targetRoll = Math.abs(rollDeg) > 1e-3 ? rollDeg : -6.5;
        rollDeg = targetRoll * rollRamp;
        const arcZ = Math.sin(u * Math.PI) * -0.18;
        pos = [pos[0], pos[1], pos[2] + arcZ];
        maxBlur = clamp(aperture * 0.018, 0, 0.048);
        break;
      }
      case 'orbit-inspect': {
        target = lerpVec3(fromTarget, toTarget, e);
        const r0x = fromPos[0] - fromTarget[0];
        const r0y = fromPos[1] - fromTarget[1];
        const r0z = fromPos[2] - fromTarget[2];
        const r1x = toPos[0] - toTarget[0];
        const r1y = toPos[1] - toTarget[1];
        const r1z = toPos[2] - toTarget[2];
        const d0 = Math.max(0.1, Math.hypot(r0x, r0y, r0z));
        const d1 = Math.max(0.1, Math.hypot(r1x, r1y, r1z));
        const a0 = Math.atan2(r0x, r0z);
        const a1 = Math.atan2(r1x, r1z);
        const dAng = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
        const az = a0 + dAng * e;
        const p0 = Math.asin(clamp(r0y / d0, -0.95, 0.95));
        const p1 = Math.asin(clamp(r1y / d1, -0.95, 0.95));
        const pitch = lerp(p0, p1, e);
        const d = lerp(d0, d1, e);
        const horiz = d * Math.cos(pitch);
        pos = [
          target[0] + Math.sin(az) * horiz,
          target[1] + d * Math.sin(pitch),
          target[2] + Math.cos(az) * horiz,
        ];
        break;
      }
      case 'pullback-reveal': {
        const rev = smootherstep(0, 1, Math.pow(u, 0.85));
        pos = lerpVec3(fromPos, toPos, rev);
        target = lerpVec3(fromTarget, toTarget, rev);
        maxBlur = clamp(lerp(aperture * 0.016, aperture * 0.008, rev), 0, 0.045);
        break;
      }
      case 'chronological-pan': {
        // Steady documentary slider sweep across chronological evidence timeline
        const panEase = lerp(smootherstep(0, 1, u), u, 0.42);
        pos = lerpVec3(fromPos, toPos, panEase);
        target = lerpVec3(fromTarget, toTarget, panEase);
        const railLift = Math.pow(Math.sin(u * Math.PI), 1.4) * 0.06;
        pos = [pos[0], pos[1] + railLift, pos[2]];
        maxBlur = clamp(aperture * 0.011, 0, 0.032);
        break;
      }
      case 'panoramic-sweep': {
        // Velvety horizontal gallery tracking glide across wide/mega-wall zones or full board in 9:16
        const glideEase = lerp(smootherstep(0, 1, u), u, 0.36);
        pos = lerpVec3(fromPos, toPos, glideEase);
        target = lerpVec3(fromTarget, toTarget, glideEase);
        const breatheZ = Math.sin(u * Math.PI) * -0.14;
        const railArcY = Math.sin(u * Math.PI) * 0.05;
        pos = [pos[0], pos[1] + railArcY, pos[2] + breatheZ];
        maxBlur = clamp(aperture * 0.009, 0, 0.026);
        break;
      }
      case 'rack-focus': {
        // Optical rack-focus between near foreground element and focal background subject
        // with subtle near-foreground parallax offset
        const parU = smootherstep(0, 1, u);
        const parX = (parU - 0.5) * 0.26;
        const parY = Math.sin(u * Math.PI) * 0.045;
        const parZ = Math.sin(u * Math.PI) * -0.06;
        pos = [pos[0] + parX, pos[1] + parY, pos[2] + parZ];
        maxBlur = clamp(aperture * 0.026, 0.012, 0.05);
        break;
      }
      case 'snap-zoom': {
        // Punchy quick focal push-in over first ~42% followed by crisp optical settle
        const snapU = smootherstep(0, 0.44, u);
        pos = lerpVec3(fromPos, toPos, snapU);
        target = lerpVec3(fromTarget, toTarget, snapU);

        // Brief damped optical settle along camera axis after snap completes
        if (u > 0.44) {
          const su = (u - 0.44) / 0.56;
          const settle = Math.exp(-su * 6.5) * Math.sin(su * Math.PI * 2.2) * (1 - smootherstep(0.7, 1.0, su));
          const vx = toPos[0] - toTarget[0];
          const vy = toPos[1] - toTarget[1];
          const vz = toPos[2] - toTarget[2];
          const d = Math.max(0.1, Math.hypot(vx, vy, vz));
          const nudge = settle * 0.085;
          pos = [pos[0] + (vx / d) * nudge, pos[1] + (vy / d) * nudge, pos[2] + (vz / d) * nudge];
        }

        const punchVel = Math.pow(Math.sin(clamp(u / 0.44, 0, 1) * Math.PI), 1.3);
        fov = clamp(fov - punchVel * 1.15, 16, 130);
        maxBlur = clamp(aperture * 0.014 + punchVel * 0.012, 0, 0.045);
        break;
      }
      case 'over-pin-orbit': {
        // Low grazing 3D parallax orbit past glossy pushpin head & taut yarn
        target = lerpVec3(fromTarget, toTarget, e);
        const r0x = fromPos[0] - fromTarget[0];
        const r0y = fromPos[1] - fromTarget[1];
        const r0z = fromPos[2] - fromTarget[2];
        const r1x = toPos[0] - toTarget[0];
        const r1y = toPos[1] - toTarget[1];
        const r1z = toPos[2] - toTarget[2];
        const d0 = Math.max(0.4, Math.hypot(r0x, r0y, r0z));
        const d1 = Math.max(0.4, Math.hypot(r1x, r1y, r1z));
        const a0 = Math.atan2(r0x, r0z);
        const a1 = Math.atan2(r1x, r1z);
        const dAng = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
        // Add subtle grazing parallax sweep even when from/to share azimuth
        const extraSweep = Math.abs(dAng) < 0.08 ? Math.sin(u * Math.PI) * 0.22 : 0;
        const az = a0 + dAng * e + extraSweep;
        const p0 = Math.asin(clamp(r0y / d0, -0.92, 0.92));
        const p1 = Math.asin(clamp(r1y / d1, -0.92, 0.92));
        const grazeDip = -Math.pow(Math.sin(u * Math.PI), 1.4) * 0.12;
        const pitch = clamp(lerp(p0, p1, e) + grazeDip, -0.85, 0.85);
        const d = lerp(d0, d1, e);
        const horiz = d * Math.cos(pitch);
        pos = [
          target[0] + Math.sin(az) * horiz,
          target[1] + d * Math.sin(pitch),
          Math.max(target[2] + 0.65, target[2] + Math.cos(az) * horiz),
        ];
        maxBlur = clamp(aperture * 0.024, 0, 0.05);
        break;
      }
      case 'board-flip-follow': {
        // Landscape: pulls smoothly back to z ~ 19-21 with crane arc watching the 180-deg flip.
        // 9:16 Portrait-native: keeps z tight (~14.5-16.5) so the flipping board fills portrait height cleanly.
        const basePos = lerpVec3(fromPos, toPos, e);
        const baseTarget = lerpVec3(fromTarget, toTarget, e);
        const arc = Math.pow(Math.sin(u * Math.PI), 1.6);
        const peakZ = isPortraitNative
          ? clamp(compiled.boardFillZ * 0.96, 14.5, Math.min(16.5, compiled.maxPortraitZ))
          : clamp(Math.max(19.6, compiled.boardFillZ * 1.18, fromPos[2], toPos[2]), 19.0, Math.max(21.2, compiled.boardFillZ * 1.32));
        const zPull = Math.max(0, peakZ - basePos[2]) * arc;
        const craneY = arc * (isPortraitNative ? 0.68 : 1.15);
        const craneX = arc * (isPortraitNative ? 0.18 : 0.32);
        pos = [basePos[0] + craneX, basePos[1] + craneY, basePos[2] + zPull];
        target = [
          lerp(baseTarget[0], 0, arc * 0.72),
          lerp(baseTarget[1], 0, arc * 0.72),
          baseTarget[2],
        ];
        maxBlur = clamp(lerp(aperture * 0.012, aperture * 0.006, arc), 0, 0.032);
        break;
      }
      default:
        break;
    }

    const focusId =
      typeof shot.focus === 'string' && this.evidenceMap.has(shot.focus)
        ? shot.focus
        : shot.focusEvidenceId;
    const evFocus = this._evidenceCenter(focusId);
    const bgFocusPt = evFocus ? lerpVec3(target, evFocus, 0.85) : [...target];

    const endBounds = this._resolveShotEndBounds(shot, compiled);
    const startBounds =
      prevShot && shot.transition !== 'cut'
        ? this._resolveShotEndBounds(prevShot, prevCompiled)
        : endBounds;
    const activeBounds = [
      lerp(startBounds[0], endBounds[0], e),
      lerp(startBounds[1], endBounds[1], e),
    ];

    const adapted = this._adaptVerticalSafeArea(
      { pos, target, focus: bgFocusPt, fov, rollDeg, maxBlur },
      shot,
      frameInfo,
      activeBounds,
      compiled,
      u
    );

    // Compute explicit optical focusDist (and smooth rack-focus interpolation when active)
    let finalFocus = adapted.focus;
    let focusDist = Math.max(0.4, dist3(adapted.pos, finalFocus));
    const isRackFocus = shot.move === 'rack-focus' || Boolean(shot.foregroundId && shot.rackFocusAt != null);

    if (isRackFocus) {
      const fgPt =
        this._evidenceCenter(shot.foregroundId, 0.14) ||
        lerpVec3(adapted.pos, bgFocusPt, 0.56);
      const rackDur =
        Number.isFinite(shot.rackFocusDur) && shot.rackFocusDur > 0 ? shot.rackFocusDur : 0.8;
      let rackStart;
      if (Number.isFinite(shot.rackFocusAt)) {
        rackStart =
          shot.rackFocusAt >= shot.start && shot.rackFocusAt <= shot.start + shot.duration
            ? shot.rackFocusAt
            : shot.start + clamp(shot.rackFocusAt, 0, Math.max(0, shot.duration - 0.05));
      } else {
        rackStart = shot.start + shot.duration * 0.35;
      }
      const rackW = smootherstep(rackStart, rackStart + rackDur, t);
      const fgDist = Math.max(0.4, dist3(adapted.pos, fgPt));
      const bgDist = Math.max(0.4, dist3(adapted.pos, bgFocusPt));
      focusDist = lerp(fgDist, bgDist, rackW);
      finalFocus = lerpVec3(fgPt, bgFocusPt, rackW);
    }

    return {
      ...adapted,
      focus: finalFocus,
      focusDist,
      shotId: shot.id,
      shotMove: shot.move,
      side: shot.side ?? SHOT_DEFAULTS.side,
      inCut: shot.transition === 'cut' && localT < 0.04,
    };
  }

  /**
   * Evaluate deterministic camera state at timeline timestamp t.
   * @param {number} t
   * @param {{ aspect?: number|string, safeArea?: object|number[], board?: object }} frameInfo
   */
  evaluate(t, frameInfo = {}) {
    if (this.shots.length === 0) {
      return {
        pos: [0, 0, 14],
        target: [0, 0, 0],
        focus: [0, 0, 0],
        focusDist: 14,
        fov: SHOT_DEFAULTS.fov,
        rollDeg: 0,
        maxBlur: 0.012,
        shotId: 'default',
        shotMove: 'establishing',
        side: 'front',
        inCut: false,
      };
    }

    const safeT = Number.isFinite(t) ? t : 0;
    let idx = 0;
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i];
      if (safeT >= s.start) idx = i;
      else break;
    }

    const compiledShots = this._getCompiledShots(frameInfo?.aspect, frameInfo);
    const shot = this.shots[idx];
    const compiled = compiledShots[idx];
    const prevShot = idx > 0 ? this.shots[idx - 1] : null;
    const prevCompiled = idx > 0 ? compiledShots[idx - 1] : null;
    const prevPrevShot = idx > 1 ? this.shots[idx - 2] : null;
    const prevPrevCompiled = idx > 1 ? compiledShots[idx - 2] : null;

    const cur = this._evalRawShot(shot, compiled, safeT, frameInfo, prevShot, prevCompiled);

    // Smoothly bridge across non-cut shot seams if previous shot ended slightly offset
    if (prevShot && shot.transition !== 'cut') {
      const localT = safeT - shot.start;
      const baseBlendDur = Math.min(0.45, shot.duration * 0.28);
      if (localT >= 0 && localT < Math.min(0.85, shot.duration * 0.45)) {
        const prevEnd = this._evalRawShot(
          prevShot,
          prevCompiled,
          prevShot.start + prevShot.duration,
          frameInfo,
          prevPrevShot,
          prevPrevCompiled
        );
        const curAtStart = this._evalRawShot(shot, compiled, shot.start, frameInfo, prevShot, prevCompiled);
        const seamGap = dist3(prevEnd.pos, curAtStart.pos);
        const adaptiveDur = seamGap > 2.2 ? clamp(seamGap / 14.0, baseBlendDur, Math.min(0.85, shot.duration * 0.45)) : baseBlendDur;
        if (localT < adaptiveDur) {
          const w = smootherstep(0, adaptiveDur, localT);
          return {
            pos: lerpVec3(prevEnd.pos, cur.pos, w),
            target: lerpVec3(prevEnd.target, cur.target, w),
            focus: lerpVec3(prevEnd.focus, cur.focus, w),
            focusDist: lerp(prevEnd.focusDist ?? dist3(prevEnd.pos, prevEnd.focus), cur.focusDist ?? dist3(cur.pos, cur.focus), w),
            fov: lerp(prevEnd.fov, cur.fov, w),
            rollDeg: lerp(prevEnd.rollDeg, cur.rollDeg, w),
            maxBlur: lerp(prevEnd.maxBlur, cur.maxBlur, w),
            shotId: cur.shotId,
            shotMove: cur.shotMove,
            side: cur.side,
            inCut: false,
          };
        }
      }
    }

    return cur;
  }
}

/**
 * Automated continuity checker: steps evalFn(t) (or a CameraDirector instance) over [0, duration] at fps
 * and catches position teleports, distance snaps, angle/pitch/roll/fov snaps,
 * and NaN/Infinity outside declared cut timestamps.
 * Handles semantic shots, `rack-focus`, `panoramic-sweep`, and portrait-native `9:16` framing cleanly.
 */
export function checkContinuity(
  evalFnOrDirector,
  {
    duration = 10,
    fps = 60,
    maxPosStep = null,
    maxAngleStep = null,
    maxDistStep = null,
    maxPitchStep = null,
    maxFovStep = null,
    cuts = null,
    loop = false,
    frameInfo = {},
  } = {}
) {
  const isDirector = Boolean(evalFnOrDirector && typeof evalFnOrDirector.evaluate === 'function');
  const evalFn = isDirector
    ? (t) => evalFnOrDirector.evaluate(t, frameInfo)
    : evalFnOrDirector;

  const scale = 60 / Math.max(1, fps);
  const limPos = maxPosStep ?? 0.85 * scale;
  const limAng = maxAngleStep ?? 0.45 * scale;
  const limDist = maxDistStep ?? 1.1 * scale;
  const limPitch = maxPitchStep ?? 7.5 * scale;
  const limFov = maxFovStep ?? 5.0 * scale;

  const isBad = (v) => v != null && !Number.isFinite(v);
  const n = Math.max(2, Math.round(duration * fps));
  const issues = [];

  const getVec3 = (obj, key) => {
    const v = obj?.[key];
    if (Array.isArray(v)) return [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0];
    if (v && typeof v === 'object') return [v.x ?? 0, v.y ?? 0, v.z ?? 0];
    if (key === 'pos' && (obj?.x != null || obj?.y != null || obj?.z != null)) {
      return [obj.x ?? 0, obj.y ?? 0, obj.z ?? 0];
    }
    return null;
  };

  const deriveMetrics = (state) => {
    const pos = getVec3(state, 'pos');
    const target = getVec3(state, 'target');
    let dist = state?.dist ?? null;
    let azim = state?.azim ?? null;
    let pitchDeg = state?.pitchDeg ?? null;

    if (pos && target) {
      const dx = pos[0] - target[0];
      const dy = pos[1] - target[1];
      const dz = pos[2] - target[2];
      const d = Math.hypot(dx, dy, dz);
      if (dist == null) dist = d;
      if (azim == null && d > 1e-6) azim = Math.atan2(dx, dz);
      if (pitchDeg == null && d > 1e-6) {
        pitchDeg = (Math.asin(clamp(dy / d, -1, 1)) * 180) / Math.PI;
      }
    }

    return {
      pos,
      target,
      focus: getVec3(state, 'focus'),
      focusDist: state?.focusDist ?? null,
      dist,
      azim,
      yaw: state?.yaw ?? null,
      pitchDeg,
      rollDeg: state?.rollDeg ?? null,
      fov: state?.fov ?? null,
      maxBlur: state?.maxBlur ?? null,
      shotMove: state?.shotMove ?? null,
    };
  };

  const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));

  const checkFinite = (m, t) => {
    const at = +t.toFixed(3);
    for (const vecName of ['pos', 'target', 'focus']) {
      if (m[vecName]) {
        m[vecName].forEach((val, idx) => {
          if (isBad(val)) {
            issues.push({ t: at, kind: 'nan', field: `${vecName}.${'xyz'[idx]}`, delta: NaN });
          }
        });
      }
    }
    for (const k of ['dist', 'focusDist', 'azim', 'yaw', 'pitchDeg', 'rollDeg', 'fov', 'maxBlur']) {
      if (isBad(m[k])) {
        issues.push({ t: at, kind: 'nan', field: k, delta: NaN });
      }
    }
  };

  const compare = (prev, cur, t, extra = {}) => {
    const at = +t.toFixed(3);
    // High-energy intentional moves ('whip-pan', 'snap-zoom') legitimately accelerate faster mid-shot
    // (especially across wide/mega-wall boards), while still catching teleports strictly.
    const fastMoveBoost =
      cur.shotMove === 'whip-pan' || cur.shotMove === 'snap-zoom' ? 1.85 : 1.0;

    if (cur.pos && prev.pos) {
      const dp = dist3(prev.pos, cur.pos);
      if (dp > limPos * fastMoveBoost) {
        issues.push({ t: at, kind: 'pos', field: 'pos', delta: +dp.toFixed(3), ...extra });
      }
    }
    for (const k of ['yaw', 'azim']) {
      if (cur[k] != null && prev[k] != null) {
        const da = angDiff(prev[k], cur[k]);
        if (da > limAng * fastMoveBoost) {
          issues.push({ t: at, kind: k, field: k, delta: +da.toFixed(3), ...extra });
        }
      }
    }
    if (cur.dist != null && prev.dist != null) {
      const dd = Math.abs(cur.dist - prev.dist);
      if (dd > limDist * fastMoveBoost) {
        issues.push({ t: at, kind: 'dist', field: 'dist', delta: +dd.toFixed(3), ...extra });
      }
    }
    if (cur.pitchDeg != null && prev.pitchDeg != null) {
      const dq = Math.abs(cur.pitchDeg - prev.pitchDeg);
      if (dq > limPitch * fastMoveBoost) {
        issues.push({ t: at, kind: 'pitch', field: 'pitchDeg', delta: +dq.toFixed(3), ...extra });
      }
    }
    if (cur.rollDeg != null && prev.rollDeg != null) {
      const dr = Math.abs(cur.rollDeg - prev.rollDeg);
      if (dr > limPitch * fastMoveBoost) {
        issues.push({ t: at, kind: 'roll', field: 'rollDeg', delta: +dr.toFixed(3), ...extra });
      }
    }
    if (cur.fov != null && prev.fov != null) {
      const df = Math.abs(cur.fov - prev.fov);
      if (df > limFov) {
        issues.push({ t: at, kind: 'fov', field: 'fov', delta: +df.toFixed(3), ...extra });
      }
    }
  };

  const resolvedCuts = cuts == null && isDirector ? evalFnOrDirector.getCuts() : cuts;
  const cutList = Array.isArray(resolvedCuts) ? resolvedCuts : resolvedCuts == null ? [] : [resolvedCuts];
  const firstRaw = evalFn(0);
  const first = deriveMetrics(firstRaw);
  checkFinite(first, 0);

  let prev = first;
  let prevT = 0;

  for (let i = 1; i <= n; i++) {
    const t = (i / n) * duration;
    const curRaw = evalFn(t);
    const cur = deriveMetrics(curRaw);
    checkFinite(cur, t);
    const crossedCut = curRaw?.inCut || cutList.some((c) => c > prevT - 1e-6 && c <= t + 1e-6);
    if (!crossedCut) {
      compare(prev, cur, t);
    }
    prev = cur;
    prevT = t;
  }

  if (loop) {
    compare(prev, first, duration, { seam: true });
  }

  return { ok: issues.length === 0, issues, jumps: issues };
}
