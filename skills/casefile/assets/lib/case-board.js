// CaseFile v3.0 Board Compiler & Timeline Orchestrator
// Compiles normalized case.json -> resolves replaceWith & semantic auto-layout via solveBoardLayout ->
// awaits offline fonts & media -> sorts evidence per side chronologically for clipping-free Z-stacking ->
// paints 2D prints via casekit-2d.js -> builds multi-surface pivoting 3D stage with track lamps ->
// routes zero-clipping clearanceZ connections with projected hover shadows -> drives portrait-native
// CameraDirector, entity spotlight isolation, true rack-focus DoF, dynamic unpin/exit/page-flip/cut
// lifecycle, frame-exact organic foley, crisp measured WebGL HUD titles, and orphan-free cinema subtitles.

import * as THREE from 'three';
import {
  MOOD_NAMES,
  SAFE_AREAS,
  normalizeCaseManifest,
  validateAudioCueSheet,
  validateCaseManifest,
} from './case-contract.js';
import {
  computeConnectionClearanceZ,
  computeFlushEvidenceZ,
  resolveMultiBoardOffsets,
  solveBoardLayout,
} from './case-layout.js';
import {
  onPrint,
  printEvidence,
  setPrintScale,
  waitForFonts,
} from './casekit-2d.js';
import {
  DEFAULT_MOOD_PRESETS,
  createBoardLights,
  createBoardStage,
  createEvidenceMesh,
  createYarnConnection,
} from './casekit-3d.js';
import * as CaseMotion from './case-motion.js';
import * as CaseSoundMod from './case-sound.js';
import { renderMusicOffline, sampleTension } from './case-music.js';

const {
  CameraDirector,
  checkContinuity: checkMotionContinuity,
  impactShake,
  smootherstep,
} = CaseMotion;

const {
  boardXToPan,
  encodeWav16,
  hashSeed,
  renderFoleyOffline,
  renderRoomTone,
} = CaseSoundMod;

function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, Math.min(i + 0x8000, bytes.length)));
  }
  return btoa(bin);
}

async function loadLightsPresets() {
  try {
    const url = new URL('../lights.json', import.meta.url);
    const res = await fetch(url.href, { cache: 'no-store' });
    if (res.ok) return await res.json();
  } catch {
    // Fallback to built-in presets
  }
  return DEFAULT_MOOD_PRESETS;
}

function loadImageElement(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      console.warn(`case-board: failed to load media "${src}", using procedural fallback.`);
      resolve(null);
    };
    img.src = src;
  });
}

async function loadAllEvidenceMedia(manifest) {
  const entries = await Promise.all(
    manifest.evidence.map(async (ev) => {
      const cached = manifest.mediaCache?.[ev.id]?.path || null;
      const src = ev.media || cached;
      if (!src) return [ev.id, null];
      const img = await loadImageElement(src);
      return [ev.id, img];
    })
  );
  return new Map(entries);
}

function safeAreaForAspect(aspectStrOrNum) {
  if (typeof aspectStrOrNum === 'string' && SAFE_AREAS[aspectStrOrNum]) {
    return SAFE_AREAS[aspectStrOrNum];
  }
  const a = typeof aspectStrOrNum === 'number' ? aspectStrOrNum : 16 / 9;
  if (a <= 0.62) return SAFE_AREAS['9:16'];
  if (a <= 0.85) return SAFE_AREAS['4:5'];
  if (a <= 1.15) return SAFE_AREAS['1:1'];
  return SAFE_AREAS['16:9'];
}

function evalBoardFlipCompat(time, flips) {
  if (typeof CaseMotion.evalBoardFlipAngle === 'function') {
    return CaseMotion.evalBoardFlipAngle(time, flips);
  }
  if (!Array.isArray(flips) || flips.length === 0) {
    return { angleRad: 0, activeSide: 'front', flipping: false, flipProgress: 0 };
  }
  const sorted = [...flips].sort((a, b) => a.t - b.t);
  let angleRad = 0;
  let activeSide = 'front';
  let flipping = false;
  let flipProgress = 0;

  for (const flip of sorted) {
    const startAngle = activeSide === 'back' ? Math.PI : 0;
    const endAngle = flip.toSide === 'back' ? Math.PI : 0;
    const dur = Math.max(0.2, flip.duration ?? 1.4);
    if (time < flip.t) {
      angleRad = startAngle;
      break;
    }
    if (time <= flip.t + dur) {
      const u = (time - flip.t) / dur;
      const e = smootherstep(0, 1, u);
      const settle = u > 0.75 ? Math.sin((u - 0.75) * Math.PI * 8) * Math.exp(-(u - 0.75) * 14) * 0.032 : 0;
      angleRad = startAngle + (endAngle - startAngle) * e + settle;
      activeSide = u >= 0.5 ? flip.toSide : activeSide;
      flipping = true;
      flipProgress = u;
      break;
    }
    angleRad = endAngle;
    activeSide = flip.toSide;
  }

  return { angleRad, activeSide, flipping, flipProgress };
}

/**
 * Resolves a preferred v2 foley kind against all supported `case-sound.js` kinds
 * (30 locked `FOLEY_KINDS` + `EXTENDED_FOLEY_KINDS` + `FOLEY_ALIASES`).
 */
function pickFoleyKind(preferred, fallback) {
  const locked = CaseSoundMod.FOLEY_KINDS;
  const extended = CaseSoundMod.EXTENDED_FOLEY_KINDS;
  const aliases = CaseSoundMod.FOLEY_ALIASES;
  const has = (name) =>
    (Array.isArray(locked) && locked.includes(name)) ||
    (Array.isArray(extended) && extended.includes(name)) ||
    (aliases && typeof aliases === 'object' && Object.prototype.hasOwnProperty.call(aliases, name));
  if (has(preferred)) return preferred;
  if (fallback && has(fallback)) return fallback;
  return preferred;
}

function pinImpactDelayFor(ev) {
  const bounce = Boolean(ev?.pinBounce);
  const mass = ev?.mass ?? 0.5;
  if (typeof CaseMotion.evalPinApproach === 'function') {
    const info = CaseMotion.evalPinApproach(0, { bounce, mass });
    if (Number.isFinite(info?.impactAt)) return info.impactAt;
  }
  return bounce ? 0.105 : 0.055;
}

// ---------------------------------------------------------------------------
// Frame-Exact Audio Cue Sheet & Multi-Genre Music Derivation
// ---------------------------------------------------------------------------

export function buildAudioCueSheet(manifest) {
  const boardW = manifest.board?.width ?? 16;
  const duration = Math.max(0.25, manifest.meta?.duration ?? 30);
  const seedBase = manifest.meta?.seed ?? 407;
  const evMap = new Map(manifest.evidence.map((e) => [e.id, e]));

  const foley = [];
  const pushFoley = (t, kind, x, distance, gain, evidenceId, extra = {}) => {
    if (!Number.isFinite(t) || t < 0 || t >= duration) return;
    foley.push({
      t: +t.toFixed(4),
      kind,
      pan: +boardXToPan(x, boardW).toFixed(4),
      distance: +Math.max(0, distance).toFixed(3),
      gain: +Math.max(0, gain).toFixed(3),
      seed: hashSeed(kind, evidenceId || 'board', Math.round(t * 1000), seedBase),
      evidenceId: evidenceId ?? null,
      ...extra,
    });
  };

  const camDistAt = (t) => {
    const shots = manifest.shots || [];
    let s = shots[0];
    for (let i = 0; i < shots.length; i++) {
      if (t >= shots[i].start) s = shots[i];
    }
    if (!s) return 6.0;
    const p = s.from?.pos || [0, 0, 8];
    const tgt = s.from?.target || [0, 0, 0];
    return Math.hypot(p[0] - tgt[0], p[1] - tgt[1], p[2] - tgt[2]);
  };

  // 1. Evidence entry, material weight, fasteners & annotations at EXACT physical contact frames
  for (const ev of manifest.evidence) {
    const x = ev.pos?.[0] ?? 0;
    const enterAt = ev.enterAt ?? 0;
    const d = camDistAt(enterAt);
    const fastener = ev.type === 'tape_strip' ? 'none' : ev.fastener || 'pushpin';

    // Paper/folder/bag/cassette physical contact foley matched to evidence type
    if (ev.type === 'manila_folder' || ev.type === 'multi_page_dossier') {
      pushFoley(
        enterAt + 0.04,
        pickFoleyKind('folder_heavy_drop', 'folder_open'),
        x,
        d,
        0.88,
        ev.id
      );
    } else if (ev.type === 'audio_cassette') {
      pushFoley(
        enterAt + 0.03,
        pickFoleyKind('cassette_click', 'folder_open'),
        x,
        d,
        0.86,
        ev.id
      );
    } else if (ev.type === 'evidence_bag') {
      pushFoley(
        enterAt + 0.03,
        pickFoleyKind('evidence_bag', pickFoleyKind('plastic_bag_crinkle', 'paper_rustle')),
        x,
        d,
        0.82,
        ev.id
      );
    } else if (ev.type === 'sticky_note') {
      pushFoley(enterAt, pickFoleyKind('postit_peel', 'paper_rustle'), x, d, 0.72, ev.id);
    } else if (ev.type === 'newspaper_clipping') {
      pushFoley(enterAt, pickFoleyKind('newsprint_tear', 'paper_slap'), x, d, 0.76, ev.id);
    } else if (ev.type === 'receipt') {
      pushFoley(
        enterAt + 0.02,
        pickFoleyKind('paper_thin_slide', pickFoleyKind('receipt_flutter', 'paper_rustle')),
        x,
        d,
        0.68,
        ev.id
      );
    } else if (ev.type === 'tape_strip') {
      pushFoley(enterAt, pickFoleyKind('tape_rip', 'paper_rustle'), x, d, 0.76, ev.id);
    } else if (ev.type === 'folded_route_map') {
      pushFoley(enterAt + 0.02, 'paper_rustle', x, d, 0.78, ev.id);
    } else if (ev.enterStyle === 'folder_open') {
      pushFoley(enterAt + 0.02, 'folder_open', x, d, 0.85, ev.id);
    } else if (ev.enterStyle === 'slide_in') {
      pushFoley(enterAt, pickFoleyKind('paper_thin_slide', 'folder_slide'), x, d, 0.76, ev.id);
    } else {
      pushFoley(enterAt + 0.035, 'paper_slap', x, d, 0.74, ev.id);
    }

    // Fastener physical impact at exact contact frame (synced to evalPinApproach.impactAt)
    if (fastener === 'pushpin') {
      const impactDelay = pinImpactDelayFor(ev);
      const pinDelay = ev.enterStyle === 'slide_in' ? 0.18 + impactDelay : impactDelay;
      const pinT = enterAt + pinDelay;
      pushFoley(
        pinT,
        ev.pinBounce ? pickFoleyKind('pin_bounce', 'pin_tack') : 'pin_tack',
        x,
        camDistAt(pinT),
        0.9,
        ev.id
      );
    } else if (fastener === 'masking_tape') {
      pushFoley(enterAt + 0.06, pickFoleyKind('tape_rip', 'paper_rustle'), x, d, 0.78, ev.id);
    } else if (fastener === 'paperclip') {
      pushFoley(
        enterAt + 0.08,
        pickFoleyKind('paperclip_slide', pickFoleyKind('paperclip_snap', 'pin_tack')),
        x,
        d,
        0.74,
        ev.id
      );
    } else if (fastener === 'staple') {
      pushFoley(
        enterAt + 0.08,
        pickFoleyKind('stapler_click', pickFoleyKind('staple_click', 'pin_tack')),
        x,
        d,
        0.84,
        ev.id
      );
    }

    // Manila folder flap reveal
    if (ev.openAt != null) {
      pushFoley(ev.openAt, 'folder_open', x, camDistAt(ev.openAt), 0.84, ev.id);
    }

    // Multi-page dossier page_flip foley at each pageFlipAt[i]
    if (Array.isArray(ev.pageFlipAt)) {
      for (const flipT of ev.pageFlipAt) {
        if (Number.isFinite(flipT)) {
          pushFoley(
            flipT,
            pickFoleyKind('page_flip', 'paper_rustle'),
            x,
            camDistAt(flipT),
            0.78,
            ev.id
          );
        }
      }
    }

    // Dynamic unpinAt / exitAt removal foley
    const unpinT = Number.isFinite(ev.unpinAt) ? ev.unpinAt : Number.isFinite(ev.exitAt) ? ev.exitAt : null;
    if (unpinT != null) {
      pushFoley(
        unpinT,
        pickFoleyKind('unpin_pull', 'pin_tack'),
        x,
        camDistAt(unpinT),
        0.78,
        ev.id
      );
    }

    // Legacy v1 annotations
    if (ev.highlightAt != null) {
      pushFoley(ev.highlightAt, 'highlighter', x, camDistAt(ev.highlightAt), 0.75, ev.id, {
        duration: ev.highlightDur ?? 0.9,
      });
    }
    if (ev.circleAt != null) {
      pushFoley(
        ev.circleAt,
        pickFoleyKind('grease_pencil', 'wax_pencil'),
        x,
        camDistAt(ev.circleAt),
        0.78,
        ev.id,
        { duration: ev.circleDur ?? 0.85 }
      );
    }
    if (ev.stampAt != null) {
      pushFoley(ev.stampAt + 0.02, 'stamp_thump', x, camDistAt(ev.stampAt), 0.94, ev.id);
    }

    // v2 layered annotations[] at exact startAt / contact frames
    for (const ann of ev.annotations || []) {
      const at = ann.startAt ?? 0;
      const dist = camDistAt(at);
      const dur = ann.duration ?? 0.8;
      if (ann.type === 'highlighter') {
        pushFoley(at, 'highlighter', x, dist, 0.74, ev.id, { duration: dur });
      } else if (ann.type === 'grease_pencil') {
        pushFoley(at, pickFoleyKind('grease_pencil', 'wax_pencil'), x, dist, 0.78, ev.id, { duration: dur });
      } else if (ann.type === 'black_marker') {
        pushFoley(
          at,
          pickFoleyKind('black_marker', pickFoleyKind('marker_stroke', 'highlighter')),
          x,
          dist,
          0.78,
          ev.id,
          { duration: dur }
        );
      } else if (ann.type === 'pen') {
        pushFoley(
          at,
          pickFoleyKind('pen_write', pickFoleyKind('pen_scratch', 'wax_pencil')),
          x,
          dist,
          0.7,
          ev.id,
          { duration: dur }
        );
      } else if (ann.type === 'stamp') {
        pushFoley(at + 0.02, 'stamp_thump', x, dist, 0.95, ev.id);
      }
    }
  }

  // 2. 4-Stage causal connection foley (pin1 -> wrap -> stretch -> pin2 lock + twang/rubber_snap)
  for (const conn of manifest.connections) {
    const a = evMap.get(conn.fromId);
    const b = evMap.get(conn.toId);
    const ax = a?.pos?.[0] ?? 0;
    const bx = b?.pos?.[0] ?? 0;
    const midX = (ax + bx) * 0.5;

    const pin1At = conn.pin1At ?? conn.drawAt;
    const wrapAt = conn.wrapAt ?? pin1At + (conn.drawDur ?? 1.0) * 0.12;
    const stretchAt = conn.stretchAt ?? pin1At + (conn.drawDur ?? 1.0) * 0.25;
    const stretchDur = conn.stretchDur ?? (conn.drawDur ?? 1.0) * 0.65;
    const pin2At = conn.pin2At ?? stretchAt + stretchDur;

    // Stage 1: Pin 1 tack (avoid duplicating if evidence already pinned at the exact same moment)
    if (!a || Math.abs(pin1At - (a.enterAt + 0.18)) > 0.18) {
      pushFoley(pin1At, 'pin_tack', ax, camDistAt(pin1At), 0.72, conn.fromId);
    }

    // Stage 2: Collar wrap around Pin 1 neck
    pushFoley(
      wrapAt,
      pickFoleyKind('string_wrap', pickFoleyKind('pin_wrap', 'paper_rustle')),
      ax,
      camDistAt(wrapAt),
      0.66,
      conn.fromId
    );

    // Stage 3: Taut stretch traversal across corkboard
    const stretchKind =
      conn.material === 'chain'
        ? pickFoleyKind('chain_rattle', 'string_stretch')
        : conn.material === 'twine'
        ? pickFoleyKind('twine_pull', 'string_stretch')
        : 'string_stretch';
    pushFoley(stretchAt, stretchKind, midX, camDistAt(stretchAt), 0.76, conn.fromId, {
      duration: Math.min(1.8, stretchDur),
      fromX: ax,
      toX: bx,
    });

    // Stage 4: Target Pin 2 slam at exact evalPinApproach.impactAt + spring twang / rubber snap
    const pin2ImpactDelay = pinImpactDelayFor({ pinBounce: conn.pin2Bounce, mass: 0.5 });
    const pin2ContactT = pin2At + pin2ImpactDelay;
    pushFoley(
      pin2ContactT,
      conn.pin2Bounce ? pickFoleyKind('pin_bounce', 'pin_tack') : 'pin_tack',
      bx,
      camDistAt(pin2ContactT),
      0.86,
      conn.toId
    );
    const releaseKind =
      conn.material === 'rubber_band'
        ? pickFoleyKind('rubber_snap', pickFoleyKind('rubber_band_snap', 'string_twang'))
        : 'string_twang';
    pushFoley(pin2ContactT + 0.015, releaseKind, bx, camDistAt(pin2ContactT), 0.86, conn.toId);

    // Optional physical cord cut foley at conn.cutAt
    if (Number.isFinite(conn.cutAt)) {
      pushFoley(
        conn.cutAt,
        pickFoleyKind('string_cut', 'string_twang'),
        midX,
        camDistAt(conn.cutAt),
        0.86,
        conn.fromId
      );
    }
  }

  // 3. Double-sided 180° X-axis board flip foley
  for (const flip of manifest.board?.flips || []) {
    pushFoley(
      flip.t,
      pickFoleyKind('board_flip', 'camera_whoosh'),
      0,
      camDistAt(flip.t),
      0.92,
      null,
      { duration: flip.duration ?? 1.4 }
    );
  }

  // 4. Camera move foley (whip-pan air whoosh, snap-zoom shutter/lens click)
  for (const shot of manifest.shots) {
    if (shot.move === 'whip-pan') {
      const tx = shot.to?.target?.[0] ?? 0;
      pushFoley(shot.start + shot.duration * 0.14, 'camera_whoosh', tx, 4.0, 0.74, shot.focusEvidenceId ?? null);
    } else if (shot.move === 'snap-zoom') {
      const tx = shot.to?.target?.[0] ?? 0;
      pushFoley(
        shot.start + 0.04,
        pickFoleyKind('lens_snap', 'shutter_click'),
        tx,
        3.5,
        0.66,
        shot.focusEvidenceId ?? null
      );
    }
  }

  // 5. Typewriter title strike bars
  for (const title of manifest.titles || []) {
    if (title.typewriter && title.line1) {
      const chars = Math.min(14, title.line1.length);
      for (let i = 0; i < chars; i++) {
        pushFoley(title.start + i * 0.055, 'typewriter_key', 0, 5.0, 0.34, null);
      }
    }
  }

  foley.sort((a, b) => a.t - b.t);

  const tensionCurve = [];
  const musicCues = [];
  const musicProfileCues = [];
  const archiveClips = [];
  for (const cue of manifest.audioCues || []) {
    if (cue.type === 'tension') {
      tensionCurve.push({ t: cue.t, value: cue.value });
    } else if (cue.type === 'music_profile') {
      if (cue.profile) {
        musicProfileCues.push({
          t: cue.t,
          profile: cue.profile,
          duration: cue.duration ?? 2.0,
          value: cue.value ?? 0.85,
        });
      }
    } else if (cue.type === 'archive_clip') {
      archiveClips.push({
        t: cue.t,
        duration: cue.duration,
        value: cue.value,
        clipPath: cue.clipPath ?? null,
        diegeticFx: cue.diegeticFx ?? null,
      });
    } else {
      musicCues.push({
        t: cue.t,
        type: cue.type,
        value: cue.value,
        duration: cue.duration,
      });
    }
  }

  if (tensionCurve.length === 0) {
    tensionCurve.push({ t: 0, value: 0.24 }, { t: +(duration * 0.75).toFixed(2), value: 0.68 });
  } else {
    tensionCurve.sort((a, b) => a.t - b.t);
  }
  musicProfileCues.sort((a, b) => a.t - b.t);

  const sheet = {
    version: 1,
    caseId: manifest.meta.id,
    duration,
    sampleRate: 48000,
    narrationMode: manifest.meta.narrationMode,
    roomTone: manifest.meta.roomTone,
    musicProfile: manifest.meta.musicProfile || 'noir-investigation',
    externalMusic: manifest.meta.externalMusic ?? null,
    tensionCurve,
    musicCues,
    musicProfileCues,
    foley,
    archiveClips,
    subtitles: (manifest.subtitles || []).map((s) => ({
      id: s.id,
      start: s.start,
      end: s.end,
      text: s.text,
      speaker: s.speaker ?? null,
      pauseBefore: s.pauseBefore ?? 0,
      pauseAfter: s.pauseAfter ?? 0,
    })),
  };

  const check = validateAudioCueSheet(sheet);
  if (!check.ok) {
    console.warn('case-board: audio_cue_sheet validation warnings:', check.errors);
  }
  return sheet;
}

// ---------------------------------------------------------------------------
// Balanced Subtitle Line Wrapper & Documentary Cinema Plate Styling
// ---------------------------------------------------------------------------

function balanceSubtitleLines(rawText, maxCharsPerLine = 54) {
  const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxCharsPerLine) return clean;

  const words = clean.split(' ');
  if (words.length <= 2) return clean;

  // Compute balanced multi-line split (typically 2 lines on 16:9, 2-3 on 9:16) with ZERO 1-word orphans
  const targetLines = Math.max(2, Math.min(3, Math.ceil(clean.length / maxCharsPerLine)));
  if (targetLines === 2) {
    let bestIdx = -1;
    let bestScore = Infinity;
    for (let i = 1; i < words.length; i++) {
      const lineA = words.slice(0, i).join(' ');
      const lineB = words.slice(i).join(' ');
      const wordsB = words.length - i;
      // Strongly penalize a single short word/number orphan on line 2 (e.g. "7.")
      const orphanPenalty = wordsB === 1 && lineB.length <= 14 ? 400 : 0;
      const overflowPenalty =
        Math.max(0, lineA.length - maxCharsPerLine) * 8 +
        Math.max(0, lineB.length - maxCharsPerLine) * 8;
      const balancePenalty = Math.abs(lineA.length - lineB.length);
      const score = balancePenalty + overflowPenalty + orphanPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx > 0) {
      return `${words.slice(0, bestIdx).join(' ')}\n${words.slice(bestIdx).join(' ')}`;
    }
  }

  // Greedy fill + orphan pull-down for 3+ lines (e.g. narrow 9:16 safe area)
  const lines = [];
  let cur = [];
  let curLen = 0;
  for (const w of words) {
    const nextLen = cur.length ? curLen + 1 + w.length : w.length;
    if (cur.length > 0 && nextLen > maxCharsPerLine) {
      lines.push(cur);
      cur = [w];
      curLen = w.length;
    } else {
      cur.push(w);
      curLen = nextLen;
    }
  }
  if (cur.length) lines.push(cur);

  // Pull one word down from penultimate line if the final line is a short 1-word orphan
  if (lines.length >= 2) {
    const last = lines[lines.length - 1];
    const prev = lines[lines.length - 2];
    if (last.length === 1 && last[0].length <= 14 && prev.length >= 3) {
      last.unshift(prev.pop());
    }
  }
  return lines.map((l) => l.join(' ')).join('\n');
}

function applyCinemaSubtitleStyle(el, isPortrait) {
  if (!el || el.dataset?.casefileCinemaStyled === '1') return;
  el.style.background = 'linear-gradient(180deg, rgba(8,11,15,0.74) 0%, rgba(6,9,12,0.88) 100%)';
  el.style.backdropFilter = 'blur(6px)';
  el.style.webkitBackdropFilter = 'blur(6px)';
  el.style.border = '1px solid rgba(244,239,226,0.13)';
  el.style.borderBottom = '2px solid rgba(168,22,26,0.52)';
  el.style.borderRadius = '4px';
  el.style.padding = isPortrait ? '9px 16px' : '10px 24px';
  el.style.color = '#f4efe2';
  el.style.fontFamily = '"CaseUI", system-ui, sans-serif';
  el.style.fontSize = isPortrait ? '16px' : '18px';
  el.style.lineHeight = '1.42';
  el.style.letterSpacing = '0.022em';
  el.style.whiteSpace = 'pre-line';
  el.style.boxShadow = '0 6px 22px rgba(0,0,0,0.45)';
  el.style.textShadow = '0 1px 3px rgba(0,0,0,0.85)';
  if (el.dataset) el.dataset.casefileCinemaStyled = '1';
}

// ---------------------------------------------------------------------------
// Crisp WebGL Documentary Titles Overlay (captured natively by WebCodecs)
// ---------------------------------------------------------------------------

function fitTitleFont(ctx, weight, basePx, family, fullText, maxWidth) {
  const minPx = Math.max(11, Math.round(basePx * 0.56));
  let px = Math.max(minPx, Math.round(basePx));
  ctx.font = `${weight} ${px}px ${family}`;
  const measured = ctx.measureText(fullText || '').width;
  if (measured > maxWidth && measured > 1) {
    px = Math.max(minPx, Math.floor(px * (maxWidth / measured)));
    ctx.font = `${weight} ${px}px ${family}`;
  }
  return { px, width: ctx.measureText(fullText || '').width };
}

function createTitlesHudOverlay(manifest, renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 1920;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;

  let lastKey = '';

  const resize = (w, h) => {
    const pr = Math.min(2, renderer?.getPixelRatio?.() ?? 1);
    const W = Math.max(320, Math.round(w * pr));
    const H = Math.max(240, Math.round(h * pr));
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
      lastKey = '';
    }
  };

  const draw = (time, aspect) => {
    const titles = manifest.titles || [];
    const active = titles.filter((t) => time >= t.start && time <= t.start + t.duration);

    if (active.length === 0) {
      if (lastKey !== 'empty') {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        tex.needsUpdate = true;
        lastKey = 'empty';
      }
      return;
    }

    const safe = safeAreaForAspect(aspect);
    const keyParts = active.map((t) => {
      const localT = time - t.start;
      const typeDur = Math.max(0.25, Math.min(0.85, t.duration * 0.34));
      const chars = t.typewriter
        ? Math.ceil(t.line1.length * Math.min(1, localT / typeDur))
        : t.line1.length;
      const fadeIn = smootherstep(0, 0.25, localT);
      const fadeOut = 1 - smootherstep(t.duration - 0.35, t.duration, localT);
      const alpha = Math.round(fadeIn * fadeOut * 64);
      return `${t.id}:${chars}:${alpha}`;
    });
    const key = `${canvas.width}x${canvas.height}|${keyParts.join('|')}`;
    if (key === lastKey) return;
    lastKey = key;

    const W = canvas.width;
    const H = canvas.height;
    const s = Math.min(W, H) / 1080;
    ctx.clearRect(0, 0, W, H);

    const safeL = W * safe.left;
    const safeR = W * (1 - safe.right);
    const safeT = H * safe.top;
    const safeB = H * (1 - safe.bottom);
    const safeW = Math.max(120, safeR - safeL);

    for (const title of active) {
      const localT = time - title.start;
      const fadeIn = smootherstep(0, 0.26, localT);
      const fadeOut = 1 - smootherstep(title.duration - 0.35, title.duration, localT);
      const alpha = fadeIn * fadeOut;
      if (alpha <= 0.01) continue;

      const fullLine1 = String(title.line1 || '');
      const fullLine2 = String(title.line2 || '');
      const typeDur = Math.max(0.25, Math.min(0.85, title.duration * 0.34));
      const text1 = title.typewriter
        ? fullLine1.slice(0, Math.ceil(fullLine1.length * Math.min(1, localT / typeDur)))
        : fullLine1;
      const text2 = fullLine2;

      ctx.save();
      ctx.globalAlpha = alpha;

      if (title.style === 'chapter') {
        // Subtle localized radial soft scrim strictly behind the chapter title (NO full-viewport-width dark stripe!)
        const cy = H * 0.48;
        const maxTextW = safeW * 0.88;
        const f1 = fitTitleFont(ctx, 700, 52 * s, '"CaseNews", Georgia, serif', fullLine1, maxTextW);
        const f2 = fullLine2
          ? fitTitleFont(ctx, 400, 22 * s, '"CaseTypewriter", monospace', fullLine2, maxTextW)
          : { px: 20 * s, width: 0 };
        const contentW = Math.max(f1.width, f2.width, 260 * s);
        const pillRx = Math.min(safeW * 0.52, contentW * 0.62 + 88 * s);
        const pillRy = (fullLine2 ? 102 : 76) * s;

        ctx.save();
        ctx.translate(W * 0.5, cy + (fullLine2 ? 10 * s : 0));
        ctx.scale(pillRx / Math.max(1, pillRy), 1);
        const radGrad = ctx.createRadialGradient(0, 0, pillRy * 0.12, 0, 0, pillRy);
        radGrad.addColorStop(0.0, 'rgba(6, 9, 12, 0.72)');
        radGrad.addColorStop(0.58, 'rgba(6, 9, 12, 0.42)');
        radGrad.addColorStop(1.0, 'rgba(6, 9, 12, 0.0)');
        ctx.fillStyle = radGrad;
        ctx.beginPath();
        ctx.arc(0, 0, pillRy, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = 10 * s;
        ctx.shadowOffsetY = 2 * s;
        ctx.fillStyle = '#f4efe2';
        ctx.font = `700 ${f1.px}px "CaseNews", Georgia, serif`;
        ctx.fillText(text1, W * 0.5, cy - 16 * s);

        ctx.shadowBlur = 0;
        const ruleW = Math.min(contentW * 0.72, safeW * 0.46);
        ctx.fillStyle = '#a8161a';
        ctx.fillRect(W * 0.5 - ruleW * 0.5, cy + 20 * s, ruleW, 3 * s);

        if (text2) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
          ctx.shadowBlur = 6 * s;
          ctx.fillStyle = '#d4ccb8';
          ctx.font = `400 ${f2.px}px "CaseTypewriter", monospace`;
          ctx.fillText(text2, W * 0.5, cy + 50 * s);
        }
      } else if (title.style === 'lower_third') {
        // Dynamically measured width from FULL line1 & line2 so characters NEVER clip!
        const padL = 26 * s;
        const padR = 28 * s;
        const maxBoxW = Math.max(200 * s, safeW - 24 * s);
        const maxInnerW = Math.max(120 * s, maxBoxW - padL - padR);

        const f1 = fitTitleFont(ctx, 700, 30 * s, '"CaseNews", Georgia, serif', fullLine1, maxInnerW);
        const f2 = fullLine2
          ? fitTitleFont(ctx, 400, 18 * s, '"CaseTypewriter", monospace', fullLine2, maxInnerW)
          : { px: 16 * s, width: 0 };

        const bw = Math.min(maxBoxW, Math.max(240 * s, Math.max(f1.width, f2.width) + padL + padR));
        const bh = fullLine2 ? Math.max(88 * s, f1.px + f2.px + 42 * s) : Math.max(58 * s, f1.px + 30 * s);
        const bx = safeL + 12 * s;
        const by = safeB - bh - 12 * s;

        ctx.fillStyle = 'rgba(9, 13, 17, 0.86)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(244, 239, 226, 0.14)';
        ctx.lineWidth = Math.max(1, 1.2 * s);
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#a8161a';
        ctx.fillRect(bx, by, 6 * s, bh);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#f4efe2';
        ctx.font = `700 ${f1.px}px "CaseNews", Georgia, serif`;
        ctx.fillText(text1, bx + padL, by + 15 * s);

        if (text2) {
          ctx.fillStyle = '#cfc5b0';
          ctx.font = `400 ${f2.px}px "CaseTypewriter", monospace`;
          ctx.fillText(text2, bx + padL, by + 22 * s + f1.px);
        }
      } else if (title.style === 'date_stamp') {
        // Compact upper-right editorial badge so it NEVER collides with top-left dossier headers!
        const padX = 18 * s;
        const maxBoxW = Math.min(safeW * 0.72, 540 * s);
        const maxInnerW = Math.max(120 * s, maxBoxW - padX * 2);

        const f1 = fitTitleFont(ctx, 700, 22 * s, '"CaseTypewriter", monospace', fullLine1, maxInnerW);
        const f2 = fullLine2
          ? fitTitleFont(ctx, 400, 14 * s, '"CaseUI", sans-serif', fullLine2, maxInnerW)
          : { px: 14 * s, width: 0 };

        const boxW = Math.min(maxBoxW, Math.max(180 * s, Math.max(f1.width, f2.width) + padX * 2 + 8 * s));
        const boxH = fullLine2 ? Math.max(64 * s, f1.px + f2.px + 28 * s) : Math.max(40 * s, f1.px + 20 * s);
        const bx = safeR - boxW - 10 * s;
        const by = safeT + 12 * s;

        ctx.fillStyle = 'rgba(8, 11, 15, 0.80)';
        ctx.fillRect(bx, by, boxW, boxH);
        ctx.strokeStyle = 'rgba(216, 188, 138, 0.36)';
        ctx.lineWidth = Math.max(1, 1.2 * s);
        ctx.strokeRect(bx, by, boxW, boxH);
        ctx.fillStyle = '#c89e52';
        ctx.fillRect(bx, by, boxW, 2.5 * s);

        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#f2dec0';
        ctx.font = `700 ${f1.px}px "CaseTypewriter", monospace`;
        ctx.fillText(text1, bx + boxW - padX, by + 11 * s);
        if (text2) {
          ctx.fillStyle = '#beb5a2';
          ctx.font = `400 ${f2.px}px "CaseUI", sans-serif`;
          ctx.fillText(text2, bx + boxW - padX, by + 17 * s + f1.px);
        }
      } else if (title.style === 'final_card') {
        const cy = H * 0.5;
        const maxCardW = safeW * 0.92;
        const maxInnerW = Math.max(180 * s, maxCardW - 96 * s);

        const f1 = fitTitleFont(ctx, 700, 54 * s, '"CaseNews", Georgia, serif', fullLine1, maxInnerW);
        const f2 = fullLine2
          ? fitTitleFont(ctx, 400, 21 * s, '"CaseTypewriter", monospace', fullLine2, maxInnerW)
          : { px: 20 * s, width: 0 };

        const cardW = Math.min(maxCardW, Math.max(440 * s, Math.max(f1.width, f2.width) + 104 * s));
        const cardH = Math.max(190 * s, f1.px + f2.px + 118 * s);
        ctx.fillStyle = `rgba(6, 8, 11, ${0.84 * alpha})`;
        ctx.fillRect(W * 0.5 - cardW * 0.5, cy - cardH * 0.5, cardW, cardH);
        ctx.strokeStyle = 'rgba(210, 185, 138, 0.28)';
        ctx.lineWidth = Math.max(1, 1.5 * s);
        ctx.strokeRect(W * 0.5 - cardW * 0.5, cy - cardH * 0.5, cardW, cardH);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f4efe2';
        ctx.font = `700 ${f1.px}px "CaseNews", Georgia, serif`;
        ctx.fillText(text1, W * 0.5, cy - 22 * s);

        const rw = Math.min(Math.max(f1.width * 0.6, 180 * s), cardW * 0.62);
        ctx.fillStyle = '#a8161a';
        ctx.fillRect(W * 0.5 - rw * 0.5, cy + 14 * s, rw, 3 * s);

        if (text2) {
          ctx.fillStyle = '#c8bfa9';
          ctx.font = `400 ${f2.px}px "CaseTypewriter", monospace`;
          ctx.fillText(text2, W * 0.5, cy + 48 * s);
        }
      }

      ctx.restore();
    }

    tex.needsUpdate = true;
  };

  return {
    texture: tex,
    canvas,
    resize,
    draw,
    dispose() {
      tex.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Main CaseBoard Compiler
// ---------------------------------------------------------------------------

/**
 * Compiles a CaseFile v2.0 manifest into a complete deterministic 3D documentary board,
 * ready for live playback, headless WebCodecs capture, and automated QA gates.
 */
export async function compileCaseBoard({
  manifest: rawManifest,
  renderer,
  scene,
  camera,
  post,
  aspect = '16:9',
  moodOverride = null,
  presets = null,
} = {}) {
  const T0 = performance.now();

  const validation = validateCaseManifest(rawManifest);
  if (!validation.ok) {
    console.warn('case-board: manifest validation errors:', validation.errors);
  }
  const manifest = normalizeCaseManifest(rawManifest);
  if (moodOverride && MOOD_NAMES.includes(moodOverride)) {
    manifest.meta.mood = moodOverride;
  }

  // Coordinate dynamic `replaceWith` swap transitions (inherit anchor pos & align exit/entry timings)
  const rawEvById = new Map(manifest.evidence.map((e) => [e.id, e]));
  for (const ev of manifest.evidence) {
    if (!ev.replaceWith) continue;
    const replacement = rawEvById.get(ev.replaceWith);
    if (!replacement) continue;
    if (!Array.isArray(replacement.pos) && Array.isArray(ev.pos)) {
      replacement.pos = [...ev.pos];
    }
    const swapT = Number.isFinite(replacement.enterAt) ? replacement.enterAt : (ev.enterAt ?? 0) + 4.0;
    if (ev.unpinAt == null && ev.exitAt == null) {
      ev.unpinAt = Math.max(ev.enterAt ?? 0, +(swapT - 0.48).toFixed(3));
      ev.exitAt = Math.max(ev.unpinAt + 0.12, +(swapT - 0.08).toFixed(3));
    }
  }

  // Run deterministic Semantic Auto-Layout whenever any evidence omits `pos` or opts into `autoLayout`
  const needsLayout = manifest.evidence.some((ev) => !Array.isArray(ev.pos) || ev.autoLayout === true);
  if (needsLayout) {
    const solved = solveBoardLayout(manifest);
    manifest.board = { ...manifest.board, ...solved.board };
    manifest.evidence = solved.evidence;
    if ((!Array.isArray(manifest.board.zones) || manifest.board.zones.length === 0) && solved.zones.length > 0) {
      manifest.board.zones = solved.zones;
    }
  }

  // Dynamic board auto-sizing if board.autoSize is true and evidence exceeds default dimensions
  if (manifest.board.autoSize && manifest.evidence.length > 0) {
    let reqHalfW = manifest.board.width * 0.5;
    let reqHalfH = manifest.board.height * 0.5;
    for (const ev of manifest.evidence) {
      const hw = (ev.size?.[0] ?? 2) * 0.5;
      const hh = (ev.size?.[1] ?? 2) * 0.5;
      reqHalfW = Math.max(reqHalfW, Math.abs(ev.pos?.[0] ?? 0) + hw + 0.85);
      reqHalfH = Math.max(reqHalfH, Math.abs(ev.pos?.[1] ?? 0) + hh + 0.85);
    }
    manifest.board.width = Math.max(manifest.board.width, Math.ceil(reqHalfW * 4) / 2);
    manifest.board.height = Math.max(manifest.board.height, Math.ceil(reqHalfH * 4) / 2);
  }

  // Telemetry for printStats()
  const printLog = new Map();
  let printCount = 0;
  let printMs = 0;
  let printPx = 0;
  let activePrintLabel = 'unknown';

  const unsubPrint = onPrint((ms, w, h) => {
    const key = activePrintLabel;
    const entry = printLog.get(key) || { at: key, prints: 0, ms: 0, px: 0 };
    entry.prints += 1;
    entry.ms += ms;
    entry.px += w * h;
    printLog.set(key, entry);
    printCount += 1;
    printMs += ms;
    printPx += w * h;
  });

  // 1. Await offline fonts & external/cached media BEFORE compiling prints
  await waitForFonts();
  const [loadedPresets, mediaMap] = await Promise.all([
    presets ? Promise.resolve(presets) : loadLightsPresets(),
    loadAllEvidenceMedia(manifest),
  ]);

  const moodPresets = { ...DEFAULT_MOOD_PRESETS, ...(loadedPresets || {}) };
  const initialPreset = moodPresets[manifest.meta.mood] || moodPresets['noir-tungsten'];

  // 2. Build 1..N Independent Physical Framed Boards (Multi-Board Studio) & Lights
  const boardSpecs =
    Array.isArray(manifest.boards) && manifest.boards.length > 0 ? manifest.boards : [manifest.board];
  const resolvedOffsets = resolveMultiBoardOffsets(boardSpecs);
  const totalWallSpan =
    resolvedOffsets.length > 1
      ? resolvedOffsets.reduce((acc, b) => acc + b.width, 0) + 1.85 * (resolvedOffsets.length - 1)
      : manifest.board.width;

  const boardStages = [];
  const boardStageMap = new Map();
  const boardOffsetMap = new Map();

  for (let bi = 0; bi < boardSpecs.length; bi++) {
    const bSpec = boardSpecs[bi];
    const bOff = resolvedOffsets[bi]?.offset || [0, 0, 0];
    const bHasBack = manifest.evidence.some((e) => (e.boardId || boardSpecs[0].id) === bSpec.id && e.side === 'back');
    const bHasFlips = Array.isArray(bSpec.flips) && bSpec.flips.length > 0;
    const bStage = createBoardStage(renderer, {
      width: bSpec.width,
      height: bSpec.height,
      surface: bSpec.surface,
      presetName: bSpec.preset,
      board: bSpec,
      zones: bSpec.zones,
      trackLamps: bSpec.trackLamps,
      corkSeed: bSpec.corkSeed,
      seed: manifest.meta.seed + bi * 37,
      doubleSided: Boolean(bSpec.doubleSided || bHasBack || bHasFlips),
      hasFlips: bHasFlips,
      skipWall: bi > 0,
      wallSpanWidth: bi === 0 && boardSpecs.length > 1 ? totalWallSpan : null,
      preset: initialPreset,
      scene,
    });
    bStage.group.position.set(bOff[0], bOff[1], bOff[2]);
    boardStages.push({ spec: bSpec, stage: bStage, offset: bOff });
    boardStageMap.set(bSpec.id, bStage);
    boardOffsetMap.set(bSpec.id, bOff);
  }

  const stage = boardStages[0].stage;
  const lights = createBoardLights(scene, manifest.meta.mood, {
    presets: moodPresets,
    stage,
    post,
  });

  // Add subtle dedicated overhead SpotLight for each secondary board in a multi-board room
  const extraBoardLights = [];
  for (let bi = 1; bi < boardStages.length; bi++) {
    const { spec: bSpec, offset: bOff } = boardStages[bi];
    const spot = new THREE.SpotLight(
      initialPreset?.lampColor ?? '#ffd39b',
      (initialPreset?.lampIntensity ?? 4.9) * 0.92,
      46,
      initialPreset?.lampAngle ?? 0.94,
      initialPreset?.lampPenumbra ?? 0.88,
      1.35
    );
    spot.position.set(bOff[0], bOff[1] + Math.max(6.75, bSpec.height * 0.5 + 1.65), bOff[2] + 3.65);
    spot.target.position.set(bOff[0], bOff[1] - 0.15, bOff[2]);
    spot.castShadow = false;
    scene.add(spot);
    scene.add(spot.target);
    extraBoardLights.push(spot);
  }

  // 3. Overlap-Aware Flush Z-Stacking per (boardId, side)
  // Non-overlapping items sit physically FLUSH on the corkboard (z = 0.008) so 180-deg flips
  // NEVER show detached floating papers; overlapping items stack strictly chronologically on top.
  const pinSlotTotals = new Map();
  for (const conn of manifest.connections) {
    pinSlotTotals.set(conn.fromId, (pinSlotTotals.get(conn.fromId) ?? 0) + 1);
    pinSlotTotals.set(conn.toId, (pinSlotTotals.get(conn.toId) ?? 0) + 1);
  }
  const zOffsetById = computeFlushEvidenceZ(manifest.evidence);

  // Print & build 3D Evidence Meshes mounted onto their target board's frontGroup or backGroup
  const evidenceEntries = [];
  const evidenceMap = new Map();

  for (let i = 0; i < manifest.evidence.length; i++) {
    const ev = manifest.evidence[i];
    const mediaImg = mediaMap.get(ev.id) || null;
    activePrintLabel = `${ev.type}:${ev.id}`;
    const printed = printEvidence(ev, {
      photo: mediaImg,
      image: mediaImg,
      seed: hashSeed(manifest.meta.seed, ev.id, i),
    });
    const entry = createEvidenceMesh(ev, printed, {
      renderer,
      seed: hashSeed(manifest.meta.seed, ev.id, i + 101),
      zOffset: zOffsetById.get(ev.id),
      pinSlotCount: pinSlotTotals.get(ev.id) ?? 1,
      photo: mediaImg,
    });
    const evBoardId = ev.boardId || boardSpecs[0].id;
    entry.boardId = evBoardId;
    const evStage = boardStageMap.get(evBoardId) || stage;
    const targetParent = (ev.side || 'front') === 'back' ? evStage.backGroup : evStage.frontGroup;
    targetParent.add(entry.group);
    evidenceEntries.push(entry);
    evidenceMap.set(ev.id, entry);
  }
  unsubPrint?.();

  // Compute physical bounding volumes with topZ for zero-clipping connection clearance & hover shadows
  const itemBounds = evidenceEntries.map((entry) => ({
    id: entry.id,
    boardId: entry.boardId,
    side: entry.side,
    pos: entry.ev.pos,
    size: entry.ev.size,
    type: entry.ev.type,
    topZ: Number.isFinite(entry.topZ) ? entry.topZ : entry.baseZ + 0.04,
  }));

  // 4. Build Zero-Clipping 4-Stage Causal 3D Connections (same-board welded + cross-board bridge)
  const connectionEntries = [];
  const connectionMap = new Map();
  const pinWrapSlot = new Map();
  const _pA = new THREE.Vector3();
  const _pB = new THREE.Vector3();

  for (let i = 0; i < manifest.connections.length; i++) {
    const conn = manifest.connections[i];
    const fromEntry = evidenceMap.get(conn.fromId);
    const toEntry = evidenceMap.get(conn.toId);
    if (!fromEntry || !toEntry) continue;

    const slotA = pinWrapSlot.get(conn.fromId) ?? 0;
    pinWrapSlot.set(conn.fromId, slotA + 1);
    const slotB = pinWrapSlot.get(conn.toId) ?? 0;
    pinWrapSlot.set(conn.toId, slotB + 1);

    const sameBoard = fromEntry.boardId === toEntry.boardId;
    const connSide = conn.side || fromEntry.side || 'front';

    if (sameBoard) {
      // Side-local coordinates stay welded to the board throughout 180° X-axis board flips
      fromEntry.getPinNeckLocalPos(_pA, slotA);
      toEntry.getPinNeckLocalPos(_pB, slotB);
      const bStage = boardStageMap.get(fromEntry.boardId) || stage;
      const targetParent = connSide === 'back' ? bStage.backGroup : bStage.frontGroup;
      const sameBoardBounds = itemBounds.filter((ib) => ib.boardId === fromEntry.boardId);

      const { clearanceZ } = computeConnectionClearanceZ(_pA, _pB, sameBoardBounds, {
        side: connSide,
        excludeIds: new Set([conn.fromId, conn.toId]),
      });

      const yarn = createYarnConnection(_pA, _pB, {
        ...conn,
        side: connSide,
        clearanceZ,
        itemBounds: sameBoardBounds,
        mountPin1: !fromEntry.pin,
        mountPin2: !toEntry.pin,
        pinColor: toEntry.ev.pinColor || fromEntry.ev.pinColor || 'crimson',
        renderer,
      });
      targetParent.add(yarn.mesh);
      connectionEntries.push({ ...conn, side: connSide, boardId: fromEntry.boardId, instance: yarn });
      connectionMap.set(conn.id, yarn);
    } else {
      // Cross-board bridge connection spanning between two separate physical boards in the room
      const offA = boardOffsetMap.get(fromEntry.boardId) || [0, 0, 0];
      const offB = boardOffsetMap.get(toEntry.boardId) || [0, 0, 0];
      fromEntry.getPinNeckLocalPos(_pA, slotA);
      toEntry.getPinNeckLocalPos(_pB, slotB);
      _pA.x += offA[0];
      _pA.y += offA[1];
      _pA.z += offA[2] + 0.08;
      _pB.x += offB[0];
      _pB.y += offB[1];
      _pB.z += offB[2] + 0.08;

      const yarn = createYarnConnection(_pA, _pB, {
        ...conn,
        side: 'front',
        clearanceZ: Math.max(_pA.z, _pB.z) + 0.16,
        itemBounds: [],
        mountPin1: false,
        mountPin2: false,
        pinColor: toEntry.ev.pinColor || fromEntry.ev.pinColor || 'crimson',
        renderer,
      });
      scene.add(yarn.mesh);
      connectionEntries.push({ ...conn, side: 'front', boardId: null, instance: yarn });
      connectionMap.set(conn.id, yarn);
    }
  }

  // 5. Portrait-Native Semantic CameraDirector & Impact Shake Triggers
  const evMetaMap = new Map(manifest.evidence.map((e) => [e.id, e]));
  const resolveNumericAspect = (val) => {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
    if (val === '9:16') return 9 / 16;
    if (val === '1:1') return 1;
    if (val === '4:5') return 4 / 5;
    if (val === '16:9') return 16 / 9;
    const w = renderer?.domElement?.width;
    const h = renderer?.domElement?.height;
    if (w > 0 && h > 0) return w / h;
    return 16 / 9;
  };
  const initialAspect = resolveNumericAspect(aspect ?? manifest.meta.aspect);

  const director = new CameraDirector(manifest.shots, {
    connections: manifest.connections,
    evidenceMap: evMetaMap,
    flips: manifest.board.flips,
    board: manifest.board,
    manifest,
    aspect: initialAspect,
  });

  const shakeTriggers = [];
  for (const ev of manifest.evidence) {
    if (ev.enterStyle === 'pin_slam') {
      const impactDelay = pinImpactDelayFor(ev);
      shakeTriggers.push({
        t: ev.enterAt + impactDelay,
        intensity: ev.type === 'manila_folder' ? 0.85 : 0.62,
        seed: hashSeed('pin', ev.id, manifest.meta.seed),
      });
    }
    if (ev.stampAt != null) {
      shakeTriggers.push({
        t: ev.stampAt + 0.02,
        intensity: 0.95,
        seed: hashSeed('stamp', ev.id, manifest.meta.seed),
      });
    }
    for (const ann of ev.annotations || []) {
      if (ann.type === 'stamp') {
        shakeTriggers.push({
          t: (ann.startAt ?? 0) + 0.02,
          intensity: 0.95,
          seed: hashSeed('ann-stamp', ev.id, ann.id, manifest.meta.seed),
        });
      }
    }
  }
  for (const conn of manifest.connections) {
    if (Number.isFinite(conn.pin2At)) {
      shakeTriggers.push({
        t: conn.pin2At,
        intensity: conn.material === 'rubber_band' ? 0.48 : 0.34,
        seed: hashSeed('conn-pin2', conn.id, manifest.meta.seed),
      });
    }
    if (Number.isFinite(conn.cutAt)) {
      shakeTriggers.push({
        t: conn.cutAt,
        intensity: 0.38,
        seed: hashSeed('conn-cut', conn.id, manifest.meta.seed),
      });
    }
  }
  for (const flip of manifest.board.flips || []) {
    shakeTriggers.push({
      t: flip.t + (flip.duration ?? 1.4) * 0.92,
      intensity: 0.42,
      seed: hashSeed('board-flip', flip.id, manifest.meta.seed),
    });
  }
  for (const cue of manifest.audioCues || []) {
    if (cue.type === 'reveal_hit') {
      shakeTriggers.push({
        t: cue.t,
        intensity: 1.05 * (cue.value ?? 0.8),
        seed: hashSeed('reveal', Math.round(cue.t * 100), manifest.meta.seed),
      });
    }
  }

  // 6. Audio Cue Sheet
  const audioCueSheet = buildAudioCueSheet(manifest);

  // 7. WebGL HUD Documentary Titles Overlay
  const hud = createTitlesHudOverlay(manifest, renderer);
  if (post) post.setHudTexture(hud.texture);

  // 8. State update, Entity Spotlight Isolation, Rack-Focus DoF & Subtitle DOM sync
  let currentTime = 0;
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const _fgWorld = new THREE.Vector3();
  const _focusWorld = new THREE.Vector3();
  const sortedShotsTimeline = [...manifest.shots].sort((a, b) => a.start - b.start);

  const findShotIndexAt = (t) => {
    let idx = 0;
    for (let i = 0; i < sortedShotsTimeline.length; i++) {
      if (t >= sortedShotsTimeline[i].start) idx = i;
      else break;
    }
    return idx;
  };

  const update = (time, frameInfo = {}, opts = {}) => {
    const {
      freeCam = false,
      subtitleEl = null,
      showSubtitles = true,
      subtitleMinBottomPct = 0,
      aspectStr = manifest.meta.aspect,
    } = opts;
    currentTime = time;

    // Drive physical 180° X-axis board flip pivot(s) independently per board
    for (let bi = 0; bi < boardStages.length; bi++) {
      const { spec: bSpec, stage: bStage } = boardStages[bi];
      const flipState = evalBoardFlipCompat(time, bSpec.flips);
      bStage.boardPivot.rotation.x = flipState.angleRad;
      bStage.update(time);
    }

    for (const entry of evidenceEntries) {
      entry.update(time);
    }
    for (const c of connectionEntries) {
      c.instance.update(time);
    }

    // Deterministic Entity Spotlight Isolation (`shot.spotlightEntity`)
    const shotIdx = findShotIndexAt(time);
    const activeTimelineShot = sortedShotsTimeline[shotIdx] || null;
    const nextTimelineShot = sortedShotsTimeline[shotIdx + 1] || null;
    const spotEntity = activeTimelineShot?.spotlightEntity || null;

    if (spotEntity) {
      const rampIn = smootherstep(activeTimelineShot.start, activeTimelineShot.start + 0.42, time);
      const keepAcrossSeam = nextTimelineShot?.spotlightEntity === spotEntity;
      const shotEnd = activeTimelineShot.start + activeTimelineShot.duration;
      const rampOut = keepAcrossSeam ? 1.0 : 1.0 - smootherstep(shotEnd - 0.32, shotEnd, time);
      const spotStrength = rampIn * rampOut;
      const dimBrightness = 1.0 - 0.58 * spotStrength; // smoothly dims non-matching items to ~0.42

      for (const entry of evidenceEntries) {
        const matches =
          entry.id === spotEntity ||
          (Array.isArray(entry.ev.entityIds) && entry.ev.entityIds.includes(spotEntity));
        entry.setSpotlight(matches ? 1.0 : dimBrightness);
      }
      for (const c of connectionEntries) {
        const evA = evidenceMap.get(c.fromId)?.ev;
        const evB = evidenceMap.get(c.toId)?.ev;
        const matchA =
          c.fromId === spotEntity || (Array.isArray(evA?.entityIds) && evA.entityIds.includes(spotEntity));
        const matchB =
          c.toId === spotEntity || (Array.isArray(evB?.entityIds) && evB.entityIds.includes(spotEntity));
        c.instance.setSpotlight(matchA || matchB ? 1.0 : dimBrightness);
      }
    } else {
      for (const entry of evidenceEntries) entry.setSpotlight(1.0);
      for (const c of connectionEntries) c.instance.setSpotlight(1.0);
    }

    const activeAspect =
      Number.isFinite(frameInfo.aspect) && frameInfo.aspect > 0
        ? frameInfo.aspect
        : renderer?.domElement?.width > 0 && renderer?.domElement?.height > 0
        ? renderer.domElement.width / renderer.domElement.height
        : resolveNumericAspect(aspectStr);
    const safeArea = safeAreaForAspect(activeAspect);

    if (!freeCam) {
      const camState = director.evaluate(time, {
        aspect: activeAspect,
        safeArea,
        board: manifest.board,
      });
      const [dx, dy, dRoll] = impactShake(time, shakeTriggers);

      camera.fov = camState.fov;
      camera.updateProjectionMatrix();
      camera.position.set(camState.pos[0], camState.pos[1], camState.pos[2]);
      camera.lookAt(camState.target[0], camState.target[1], camState.target[2]);

      if (dx !== 0 || dy !== 0) {
        _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
        camera.position.addScaledVector(_right, dx).addScaledVector(_up, dy);
      }

      const rollRad = THREE.MathUtils.degToRad((camState.rollDeg || 0) + dRoll);
      if (Math.abs(rollRad) > 1e-6) {
        camera.rotateZ(rollRad);
      }
      camera.updateMatrixWorld();

      if (post) {
        post.focus.set(camState.focus[0], camState.focus[1], camState.focus[2]);
        const activeShot = manifest.shots.find((s) => s.id === camState.shotId) || activeTimelineShot;
        let aperture = activeShot?.aperture ?? 1.0;

        // True Rack-Focus DoF: prefer CameraDirector's computed `camState.focusDist`, else interpolate foregroundId -> focus
        if (Number.isFinite(camState.focusDist) && camState.focusDist > 0.1) {
          post.focusDist = camState.focusDist;
          if (activeShot?.move === 'rack-focus' || activeShot?.foregroundId) {
            aperture = Math.max(aperture, 1.35);
          }
        } else if (activeShot?.foregroundId) {
          const fgEntry = evidenceMap.get(activeShot.foregroundId);
          if (fgEntry) {
            fgEntry.getPinNeckWorldPos(_fgWorld, 0);
            _focusWorld.set(camState.focus[0], camState.focus[1], camState.focus[2]);
            const dFg = Math.max(0.25, camera.position.distanceTo(_fgWorld));
            const dBg = Math.max(0.25, camera.position.distanceTo(_focusWorld));
            const rfAt = activeShot.rackFocusAt ?? activeShot.start + activeShot.duration * 0.42;
            const rfDur = Math.max(0.1, activeShot.rackFocusDur ?? 0.8);
            const rfP = smootherstep(rfAt, rfAt + rfDur, time);
            post.focusDist = THREE.MathUtils.lerp(dFg, dBg, rfP);
            aperture = Math.max(aperture, 1.35);
          } else {
            post.focusDist = null;
          }
        } else {
          post.focusDist = null;
        }
        post.aperture = aperture;
      }
    }

    hud.draw(time, activeAspect);

    if (subtitleEl) {
      if (!showSubtitles) {
        subtitleEl.style.display = 'none';
      } else {
        const sub = (manifest.subtitles || []).find((s) => time >= s.start && time <= s.end);
        if (sub && sub.text) {
          const isPortrait = activeAspect < 0.8;
          applyCinemaSubtitleStyle(subtitleEl, isPortrait);
          subtitleEl.style.display = 'block';
          const subBottomPct = Math.max(safeArea.subtitleBottom * 100, subtitleMinBottomPct);
          const safeCenterPct = (safeArea.left + (1 - safeArea.right)) * 50;
          subtitleEl.style.left = `${safeCenterPct.toFixed(2)}%`;
          subtitleEl.style.bottom = `${subBottomPct.toFixed(2)}%`;
          subtitleEl.style.maxWidth = `${(safeArea.subtitleMaxWidth * 100).toFixed(1)}%`;
          const rawLine = sub.speaker ? `${sub.speaker}: ${sub.text}` : sub.text;
          const maxChars = isPortrait ? 32 : 52;
          subtitleEl.textContent = balanceSubtitleLines(rawLine, maxChars);
        } else {
          subtitleEl.style.display = 'none';
        }
      }
    }
  };

  // Live audio event trigger tracker for interactive playback
  const triggerLiveAudio = (prevT, curT, sound, music) => {
    if (curT <= prevT || curT - prevT > 0.5) return;
    const camPos = camera.position;

    for (const f of audioCueSheet.foley) {
      if (f.t > prevT && f.t <= curT) {
        const ev = evidenceMap.get(f.evidenceId)?.ev;
        const dist = ev
          ? Math.hypot((ev.pos?.[0] ?? 0) - camPos.x, (ev.pos?.[1] ?? 0) - camPos.y, camPos.z)
          : f.distance;
        sound?.play(f.kind, {
          pan: f.pan,
          panFrom: f.fromX != null ? boardXToPan(f.fromX, manifest.board.width) : null,
          panTo: f.toX != null ? boardXToPan(f.toX, manifest.board.width) : null,
          distance: dist,
          duration: f.duration,
          gain: f.gain,
          seed: f.seed,
        });
      }
    }

    if (music) {
      music.setTension(sampleTension(audioCueSheet.tensionCurve, curT, manifest.meta.duration));
      for (const mc of audioCueSheet.musicCues) {
        if (mc.t > prevT && mc.t <= curT) {
          music.triggerCue(mc);
        }
      }
      for (const mp of audioCueSheet.musicProfileCues || []) {
        if (mp.t > prevT && mp.t <= curT) {
          if (typeof music.setProfile === 'function') {
            music.setProfile(mp.profile, mp.duration);
          } else if (typeof music.triggerCue === 'function') {
            music.triggerCue({ type: 'music_profile', ...mp });
          }
        }
      }
    }
  };

  const shots = () =>
    manifest.shots.map((s) => ({
      id: s.id,
      name: s.name,
      start: s.start,
      duration: s.duration,
      move: s.move,
      side: s.side || 'front',
      caption: s.caption ?? '',
      heroTime: +director.heroTime(s).toFixed(4),
    }));

  const evidence = () =>
    evidenceEntries.map((entry) => ({
      id: entry.ev.id,
      type: entry.ev.type,
      side: entry.side,
      pos: [...entry.ev.pos],
      size: [...entry.ev.size],
      enterAt: entry.ev.enterAt,
      visible: entry.isVisible(currentTime),
    }));

  const checkContinuity = (frameInfo = {}) => {
    const issues = [];
    const cuts = director.getCuts();
    const res = checkMotionContinuity(
      (t) => director.evaluate(t, frameInfo),
      {
        duration: manifest.meta.duration,
        fps: 60,
        cuts,
      }
    );
    if (!res.ok) issues.push(...res.issues);

    const sortedShots = [...manifest.shots].sort((a, b) => a.start - b.start);
    if (sortedShots.length === 0) {
      issues.push('Manifest contains no shots.');
    } else {
      if (sortedShots[0].start > 0.05) {
        issues.push(`Shot timeline starts late at ${sortedShots[0].start.toFixed(2)}s.`);
      }
      for (let i = 1; i < sortedShots.length; i++) {
        const prevEnd = sortedShots[i - 1].start + sortedShots[i - 1].duration;
        const gap = sortedShots[i].start - prevEnd;
        if (gap > 0.05) {
          issues.push(`Shot gap (${gap.toFixed(2)}s) between "${sortedShots[i - 1].id}" and "${sortedShots[i].id}".`);
        } else if (gap < -0.05) {
          issues.push(`Shot overlap (${(-gap).toFixed(2)}s) between "${sortedShots[i - 1].id}" and "${sortedShots[i].id}".`);
        }
      }
    }

    for (const c of manifest.connections) {
      if (!evidenceMap.has(c.fromId) || !evidenceMap.has(c.toId)) {
        issues.push(`Orphaned connection "${c.id}" (${c.fromId} -> ${c.toId}).`);
      }
    }

    return { ok: issues.length === 0, issues };
  };

  const renderAudioStems = async (durationSec, opts = {}) => {
    const dur = Math.max(0.25, durationSec || manifest.meta.duration || 10);
    const sampleRate = opts.sampleRate || 48000;
    const from = Math.max(0, opts.from || 0);
    const seed = manifest.meta.seed ?? 407;

    const foleyBuf = renderFoleyOffline(audioCueSheet.foley, dur, {
      sampleRate,
      boardWidth: manifest.board.width,
      seed,
      from,
    });
    const musicBuf = renderMusicOffline(dur, {
      sampleRate,
      tensionCurve: audioCueSheet.tensionCurve,
      musicCues: audioCueSheet.musicCues,
      musicProfile: audioCueSheet.musicProfile,
      musicProfileCues: audioCueSheet.musicProfileCues,
      seed,
      loop: Boolean(opts.loop),
      from,
    });
    const ambienceBuf =
      manifest.meta.roomTone && manifest.meta.roomTone !== 'none'
        ? renderRoomTone(manifest.meta.roomTone, dur, sampleRate, seed + 59)
        : {
            sampleRate,
            length: Math.ceil(dur * sampleRate),
            channels: [
              new Float32Array(Math.ceil(dur * sampleRate)),
              new Float32Array(Math.ceil(dur * sampleRate)),
            ],
          };

    return {
      sampleRate,
      duration: dur,
      from,
      foleyWavB64: bytesToBase64(encodeWav16(foleyBuf, sampleRate)),
      musicWavB64: bytesToBase64(encodeWav16(musicBuf, sampleRate)),
      ambienceWavB64: bytesToBase64(encodeWav16(ambienceBuf, sampleRate)),
      cueSheet: audioCueSheet,
    };
  };

  const printStats = (n = 10) => {
    const top = [...printLog.values()]
      .sort((a, b) => b.ms - a.ms)
      .slice(0, n)
      .map((e) => ({
        at: e.at,
        prints: e.prints,
        ms: Math.round(e.ms),
        each: +(e.ms / Math.max(1, e.prints)).toFixed(1),
        mpx: +(e.px / 1e6).toFixed(2),
      }));
    return {
      buildMs: Math.round(performance.now() - T0),
      prints: printCount,
      printMs: Math.round(printMs),
      mpx: +(printPx / 1e6).toFixed(2),
      top,
    };
  };

  const buildMs = Math.round(performance.now() - T0);

  return {
    manifest,
    stage,
    lights,
    director,
    evidenceEntries,
    connectionEntries,
    audioCueSheet,
    hud,
    buildMs,
    update,
    triggerLiveAudio,
    setMood: (name) => {
      if (MOOD_NAMES.includes(name)) {
        manifest.meta.mood = name;
        lights.applyMood(name);
      }
    },
    shots,
    evidence,
    checkContinuity,
    renderAudioStems,
    printStats,
    setPrintScale,
    dispose() {
      stage.dispose();
      hud.dispose();
      for (const e of evidenceEntries) e.dispose();
      for (const c of connectionEntries) c.instance.dispose();
    },
  };
}
