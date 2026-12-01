#!/usr/bin/env node
import assert from 'node:assert/strict';
import {
  BOARD_DEFAULTS,
  BOARD_SURFACES,
  BOARD_PRESETS,
  BOARD_PRESET_NAMES,
  LAYOUT_RELATIONS,
  SHOT_FRAMINGS,
  PORTRAIT_MODES,
  CONNECTION_STYLES,
  ENTITY_KINDS,
  MOOD_NAMES,
  MUSIC_PROFILES,
  QUALITY_PROFILES,
  VIDEO_CODECS,
  BOARD_SIDES,
  SHOT_MOVES,
  EVIDENCE_TYPES,
  EVIDENCE_MASS_DEFAULTS,
  PIN_COLORS,
  FASTENERS,
  BAG_PROPS,
  POSTIT_COLORS,
  ANNOTATION_TYPES,
  ANNOTATION_SHAPES,
  PHOTO_PRESETS,
  CONNECTION_MATERIALS,
  CONNECTION_NAMED_COLORS,
  CONNECTION_COLOR_NAMES,
  AUDIO_CUE_TYPES,
  FOLEY_KINDS as CONTRACT_FOLEY_KINDS,
  SAFE_AREAS,
  resolveConnectionColor,
  validateCaseManifest,
  normalizeCaseManifest,
  validateAudioCueSheet,
} from '../skills/casefile/assets/lib/case-contract.js';
import {
  solveBoardLayout,
  computeTrackLampPositions,
  computeConnectionClearanceZ,
  computeFlushEvidenceZ,
  resolveMultiBoardOffsets,
} from '../skills/casefile/assets/lib/case-layout.js';
import {
  FixedClock,
  PinSlamSpring,
  evalPinApproach,
  PaperSettleSpring,
  YarnTensionSpring,
  RubberSnapSpring,
  BoardFlipSpring,
  evalBoardFlipAngle,
  evalConnectionStages,
  impactShake,
  computeMaxPortraitZ,
  compileShotPose,
  CameraDirector,
  checkContinuity,
} from '../skills/casefile/assets/lib/case-motion.js';
import {
  FOLEY_KINDS,
  FOLEY_ALIASES,
  EXTENDED_FOLEY_KINDS,
  normalizeFoleyKind,
  boardXToPan,
  synthFoley,
  buildRoomIR,
  applyRoomReverb,
  renderFoleyOffline,
  renderRoomTone,
  applyDiegeticFx,
  encodeWav16,
} from '../skills/casefile/assets/lib/case-sound.js';
import {
  MUSIC_PROFILES as MUSIC_ENGINE_PROFILES,
  midiToHz,
  sampleTension,
  renderMusicOffline,
} from '../skills/casefile/assets/lib/case-music.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(err?.stack || err);
  }
}

function makeBaseManifest() {
  return {
    meta: {
      id: 'unit-test-case',
      title: 'UNIT TEST CASE',
      subtitle: 'DOSSIER 01 // ĞŞİÖÜÇ',
      mood: 'noir-tungsten',
      musicProfile: 'noir-investigation',
      quality: 'normal',
      codec: 'h264',
      duration: 39.5,
      fps: 30,
      aspect: '16:9',
      narrationMode: 'silent',
      roomTone: 'lamp_hum',
      externalMusic: null,
      externalVoiceover: null,
      seed: 407,
    },
    board: {
      width: 16,
      height: 10,
      corkSeed: 42,
      autoSize: false,
      doubleSided: true,
      zones: [
        { name: 'left-wing', bounds: [-7.5, -4.5, -0.5, 4.5] },
        { name: 'right-wing', bounds: [0.5, -4.5, 7.5, 4.5] },
      ],
      flips: [
        { id: 'flip_to_back', t: 25.0, duration: 1.4, toSide: 'back' },
      ],
    },
    evidence: [
      {
        id: 'ev_1',
        type: 'manila_folder',
        side: 'front',
        behind: false,
        mass: 1.8,
        pos: [-4.0, 1.0],
        rotDeg: -3,
        size: [2.6, 3.0],
        layer: 0,
        pinColor: 'brass',
        pinBounce: false,
        fastener: 'pushpin',
        enterAt: 0.2,
        enterStyle: 'folder_open',
        openAt: 1.0,
        wear: { crinkle: 0.35, dogEar: 0.25, stains: 0.15, stapleMarks: true, creaseCount: 2 },
        content: { title: 'FOLDER ONE', lines: ['Line 1'] },
      },
      {
        id: 'ev_2',
        type: 'polaroid',
        side: 'front',
        pos: [0.0, 0.5],
        rotDeg: 4,
        size: [2.2, 2.5],
        layer: 1,
        pinColor: 'crimson',
        pinBounce: true,
        fastener: 'pushpin',
        enterAt: 3.5,
        enterStyle: 'pin_slam',
        photoStyle: 'polaroid',
        photoPreset: 'noir_silhouette',
        content: { caption: 'Depot', date: '1994' },
      },
      {
        id: 'ev_3',
        type: 'typed_document',
        side: 'front',
        pos: [4.2, -0.5],
        rotDeg: -2,
        size: [2.4, 3.0],
        layer: 2,
        pinColor: 'black',
        fastener: 'paperclip',
        enterAt: 7.0,
        enterStyle: 'slide_in',
        highlightAt: 8.0,
        highlightDur: 1.0,
        stampAt: 9.2,
        stampText: 'CLASSIFIED',
        annotations: [
          {
            id: 'ann_1',
            type: 'black_marker',
            shape: 'redact',
            color: '#111111',
            startAt: 8.4,
            duration: 0.6,
            targetLine: 1,
          },
          {
            id: 'ann_2',
            type: 'grease_pencil',
            shape: 'circle',
            color: '#a8161a',
            startAt: 9.0,
            duration: 0.8,
            box: [0.2, 0.3, 0.4, 0.2],
          },
        ],
        content: { header: 'REPORT', body: 'Details' },
      },
      {
        id: 'ev_4',
        type: 'evidence_bag',
        side: 'front',
        pos: [-2.0, -2.2],
        rotDeg: 2,
        size: [2.1, 2.6],
        layer: 2,
        pinColor: 'red',
        fastener: 'staple',
        bagProp: 'brass_key',
        enterAt: 10.5,
        enterStyle: 'pin_slam',
        content: { tag: 'EXHIBIT 4B', item: 'Brass Locker Key' },
      },
      {
        id: 'ev_5',
        type: 'receipt',
        side: 'front',
        pos: [2.2, 2.4],
        rotDeg: -5,
        size: [1.4, 2.2],
        layer: 3,
        fastener: 'masking_tape',
        enterAt: 13.0,
        enterStyle: 'slide_in',
        content: { merchant: 'NORTH LINE FREIGHT', total: '407.00' },
      },
      {
        id: 'ev_6',
        type: 'sticky_note',
        side: 'back',
        pos: [0.0, 0.4],
        rotDeg: 3,
        size: [1.8, 1.8],
        layer: 1,
        postitColor: 'pink',
        fastener: 'masking_tape',
        enterAt: 26.8,
        enterStyle: 'pin_slam',
        content: { text: 'VERDICT: CASE CLOSED' },
      },
    ],
    connections: [
      {
        id: 'conn_1',
        fromId: 'ev_1',
        toId: 'ev_2',
        side: 'front',
        material: 'yarn',
        color: 'red',
        drawAt: 4.0,
        drawDur: 2.0,
        sag: 0.18,
        thickness: 0.022,
        zLift: 0.04,
      },
      {
        id: 'conn_2',
        fromId: 'ev_2',
        toId: 'ev_3',
        side: 'front',
        material: 'rubber_band',
        color: 'yellow',
        drawAt: 7.5,
        drawDur: 2.0,
        pin1At: 7.5,
        wrapAt: 7.75,
        stretchAt: 8.0,
        stretchDur: 1.2,
        pin2At: 9.2,
        pin2Bounce: true,
        sag: 0.06,
        thickness: 0.02,
        zLift: 0.04,
      },
      {
        id: 'conn_3',
        fromId: 'ev_4',
        toId: 'ev_5',
        side: 'front',
        material: 'twine',
        color: 'tan',
        drawAt: 13.5,
        drawDur: 1.6,
        sag: 0.22,
        thickness: 0.024,
        zLift: 0.04,
      },
      {
        id: 'conn_4',
        fromId: 'ev_1',
        toId: 'ev_4',
        side: 'front',
        material: 'chain',
        color: 'silver',
        drawAt: 15.2,
        drawDur: 1.5,
        sag: 0.26,
        thickness: 0.026,
        zLift: 0.04,
      },
    ],
    shots: [
      {
        id: 'sh_1',
        name: 'Establishing',
        start: 0,
        duration: 3,
        move: 'establishing',
        from: { pos: [-3.5, 1.0, 8.0], target: [-3.5, 1.0, 0] },
        to: { pos: [-3.0, 1.0, 6.5], target: [-3.0, 1.0, 0] },
        focusEvidenceId: 'ev_1',
        targetBounds: [3.2, 3.4],
        transition: 'smooth',
      },
      {
        id: 'sh_2',
        name: 'Dolly In',
        start: 3,
        duration: 3,
        move: 'dolly-in',
        from: { pos: [-3.0, 1.0, 6.5], target: [-3.0, 1.0, 0] },
        to: { pos: [0.0, 0.5, 4.5], target: [0.0, 0.5, 0] },
        focusEvidenceId: 'ev_2',
        targetBounds: [2.8, 3.0],
        transition: 'smooth',
      },
      {
        id: 'sh_3',
        name: 'String Track',
        start: 6,
        duration: 3,
        move: 'string-track',
        from: { pos: [0.0, 0.5, 4.5], target: [0.0, 0.5, 0] },
        to: { pos: [4.2, -0.5, 4.8], target: [4.2, -0.5, 0] },
        trackConnectionId: 'conn_2',
        focusEvidenceId: 'ev_3',
        targetBounds: [3.0, 3.4],
        transition: 'smooth',
      },
      {
        id: 'sh_4',
        name: 'Whip Pan',
        start: 9,
        duration: 3,
        move: 'whip-pan',
        from: { pos: [4.2, -0.5, 4.8], target: [4.2, -0.5, 0] },
        to: { pos: [-2.0, -2.2, 4.8], target: [-2.0, -2.2, 0] },
        focusEvidenceId: 'ev_4',
        transition: 'smooth',
      },
      {
        id: 'sh_5',
        name: 'Dutch Glide',
        start: 12,
        duration: 3,
        move: 'dutch-glide',
        from: { pos: [-2.0, -2.2, 4.8], target: [-2.0, -2.2, 0] },
        to: { pos: [-1.0, 0.2, 4.8], target: [-0.8, 0.2, 0] },
        rollDeg: -5.5,
        transition: 'smooth',
      },
      {
        id: 'sh_6',
        name: 'Orbit Inspect',
        start: 15,
        duration: 3,
        move: 'orbit-inspect',
        from: { pos: [-1.0, 0.2, 4.8], target: [-0.8, 0.2, 0] },
        to: { pos: [0.8, 0.6, 4.8], target: [0.0, 0.5, 0] },
        transition: 'smooth',
      },
      {
        id: 'sh_7',
        name: 'Chronological Pan',
        start: 18,
        duration: 2.5,
        move: 'chronological-pan',
        from: { pos: [-2.0, 0.4, 5.2], target: [-2.0, 0.4, 0] },
        to: { pos: [2.2, 2.0, 5.2], target: [2.2, 2.0, 0] },
        focusEvidenceId: 'ev_5',
        transition: 'smooth',
      },
      {
        id: 'sh_8',
        name: 'Snap Zoom',
        start: 20.5,
        duration: 2.0,
        move: 'snap-zoom',
        from: { pos: [2.2, 2.0, 5.2], target: [2.2, 2.0, 0] },
        to: { pos: [0.0, 0.5, 3.2], target: [0.0, 0.5, 0] },
        focusEvidenceId: 'ev_2',
        transition: 'smooth',
      },
      {
        id: 'sh_9',
        name: 'Over-Pin Orbit',
        start: 22.5,
        duration: 2.0,
        move: 'over-pin-orbit',
        from: { pos: [-0.6, 0.9, 3.0], target: [0.0, 0.5, 0] },
        to: { pos: [0.8, 0.7, 3.0], target: [0.0, 0.5, 0] },
        focusEvidenceId: 'ev_2',
        transition: 'smooth',
      },
      {
        id: 'sh_10',
        name: 'Board Flip Follow',
        start: 24.5,
        duration: 4.0,
        move: 'board-flip-follow',
        side: 'back',
        from: { pos: [0.8, 0.7, 4.5], target: [0.0, 0.5, 0] },
        to: { pos: [0.0, 0.4, 6.0], target: [0.0, 0.4, 0] },
        focusEvidenceId: 'ev_6',
        targetBounds: [14.0, 9.0],
        transition: 'smooth',
      },
      {
        id: 'sh_11',
        name: 'Pullback Reveal',
        start: 28.5,
        duration: 4.5,
        move: 'pullback-reveal',
        side: 'back',
        from: { pos: [0.0, 0.4, 6.0], target: [0.0, 0.4, 0] },
        to: { pos: [0.0, 0.2, 14.0], target: [0.0, 0.0, 0] },
        targetBounds: [14.0, 8.8],
        transition: 'smooth',
      },
      {
        id: 'sh_12',
        name: 'Rack Focus',
        start: 33.0,
        duration: 3.0,
        move: 'rack-focus',
        side: 'back',
        from: { pos: [0.0, 0.2, 14.0], target: [0.0, 0.0, 0] },
        to: { pos: [0.0, 0.4, 5.2], target: [0.0, 0.4, 0] },
        foregroundId: 'ev_1',
        focusEvidenceId: 'ev_6',
        rackFocusAt: 34.0,
        rackFocusDur: 0.8,
        transition: 'smooth',
      },
      {
        id: 'sh_13',
        name: 'Panoramic Sweep',
        start: 36.0,
        duration: 3.5,
        move: 'panoramic-sweep',
        side: 'back',
        from: { pos: [0.0, 0.4, 5.2], target: [0.0, 0.4, 0] },
        to: { pos: [2.8, 0.4, 5.2], target: [2.8, 0.4, 0] },
        transition: 'smooth',
      },
    ],
    titles: [
      { id: 't_1', start: 0.5, duration: 2.5, style: 'chapter', line1: 'UNIT TEST', line2: 'CHAPTER', typewriter: true },
    ],
    audioCues: [
      { t: 0.0, type: 'tension', value: 0.3, duration: 5.0, clipPath: null, diegeticFx: null },
      { t: 10.0, type: 'music_profile', value: 0.7, duration: 2.0, profile: 'thriller-urgent' },
      { t: 14.0, type: 'riser', value: 0.85, duration: 2.0, clipPath: null, diegeticFx: null },
      { t: 17.5, type: 'silence_drop', value: 0.0, duration: 0.4, clipPath: null, diegeticFx: null },
      { t: 18.0, type: 'reveal_hit', value: 0.9, duration: 1.2, clipPath: null, diegeticFx: null },
      { t: 25.0, type: 'music_profile', value: 0.8, duration: 2.0, profile: 'uplifting-resolution' },
    ],
    subtitles: [
      { id: 'sub_1', start: 0.5, end: 3.5, text: 'Test Turkish: ğĞşŞıİöÖüÜçÇ', speaker: null, pauseBefore: 0, pauseAfter: 0 },
    ],
    mediaCache: {
      ev_2: { path: 'media/ev_2.png', hash: 'sha256:deadbeef', source: 'local', generatedAfterGate2: false },
    },
  };
}

function assertWavHeader(bytes, expectedChannels, expectedSampleRate) {
  assert(bytes instanceof Uint8Array, 'encodeWav16 must return Uint8Array');
  assert(bytes.length >= 44, 'WAV must be >= 44 bytes');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const str = (off, len) => String.fromCharCode(...bytes.subarray(off, off + len));
  assert.equal(str(0, 4), 'RIFF');
  assert.equal(str(8, 4), 'WAVE');
  assert.equal(str(12, 4), 'fmt ');
  assert.equal(str(36, 4), 'data');
  assert.equal(dv.getUint16(20, true), 1, 'PCM format must be 1');
  assert.equal(dv.getUint16(22, true), expectedChannels, 'channels mismatch');
  assert.equal(dv.getUint32(24, true), expectedSampleRate, 'sampleRate mismatch');
  assert.equal(dv.getUint16(34, true), 16, 'bitsPerSample must be 16');
  const dataSize = dv.getUint32(40, true);
  assert.equal(bytes.length, 44 + dataSize, 'RIFF/data size mismatch');
}

function statsFloat32(arr) {
  let maxAbs = 0;
  let sumSq = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    assert(Number.isFinite(v), `non-finite sample at ${i}: ${v}`);
    const a = Math.abs(v);
    if (a > maxAbs) maxAbs = a;
    sumSq += v * v;
  }
  return { maxAbs, rms: Math.sqrt(sumSq / Math.max(1, arr.length)) };
}

// Simple right-handed lookAt + perspective projection helper (matches THREE.PerspectiveCamera)
function projectWorldPoint(pt, camPos, camTarget, fovDeg, aspect) {
  const fx = camTarget[0] - camPos[0];
  const fy = camTarget[1] - camPos[1];
  const fz = camTarget[2] - camPos[2];
  const fLen = Math.hypot(fx, fy, fz);
  const f = [fx / fLen, fy / fLen, fz / fLen];
  // up = [0,1,0]; right = normalize(f x up)
  let rx = f[1] * 0 - f[2] * 1;
  let ry = f[2] * 0 - f[0] * 0;
  let rz = f[0] * 1 - f[1] * 0;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen; ry /= rLen; rz /= rLen;
  // true up = r x f
  const ux = ry * f[2] - rz * f[1];
  const uy = rz * f[0] - rx * f[2];
  const uz = rx * f[1] - ry * f[0];

  const vx = pt[0] - camPos[0];
  const vy = pt[1] - camPos[1];
  const vz = pt[2] - camPos[2];

  const cx = vx * rx + vy * ry + vz * rz;
  const cy = vx * ux + vy * uy + vz * uz;
  const cz = -(vx * f[0] + vy * f[1] + vz * f[2]); // camera looks down -Z
  const depth = -cz;
  const tanHalfV = Math.tan((fovDeg * Math.PI) / 360);
  const tanHalfH = tanHalfV * aspect;
  return {
    ndcX: cx / (depth * tanHalfH),
    ndcY: cy / (depth * tanHalfV),
    depth,
  };
}

console.log('=== CaseFile v3.0 Unit Tests (tests/unit.mjs) ===');

// 1. Contract & Schema Validation
test('contracts: exports locked v3.0 defaults and enum counts', () => {
  assert.equal(BOARD_DEFAULTS.width, 16);
  assert.equal(BOARD_DEFAULTS.height, 10);
  assert.equal(BOARD_DEFAULTS.surface, 'fine-cork');
  assert.equal(BOARD_DEFAULTS.preset, 'standard');
  assert.equal(BOARD_DEFAULTS.portraitMode, 'auto');
  assert.equal(BOARD_DEFAULTS.fps, 30);
  assert.equal(BOARD_DEFAULTS.musicProfile, 'noir-investigation');
  assert.equal(BOARD_DEFAULTS.quality, 'normal');
  assert.equal(BOARD_DEFAULTS.codec, 'h264');
  assert.equal(BOARD_DEFAULTS.doubleSided, false);
  assert.equal(BOARD_DEFAULTS.flipDuration, 1.4);

  assert.equal(BOARD_SURFACES.length, 3);
  assert.equal(Object.keys(BOARD_PRESETS).length, 4);
  assert.equal(BOARD_PRESET_NAMES.length, 4);
  assert.equal(MOOD_NAMES.length, 4);
  assert.equal(EVIDENCE_TYPES.length, 19);
  assert.equal(SHOT_MOVES.length, 13);
  assert.equal(CONNECTION_STYLES.length, 3);
  assert.equal(SHOT_FRAMINGS.length, 7);
  assert.equal(PORTRAIT_MODES.length, 4);
  assert.equal(ENTITY_KINDS.length, 6);
  assert.equal(LAYOUT_RELATIONS.length, 6);
  assert.equal(MUSIC_PROFILES.length, 7);
  assert.equal(MUSIC_ENGINE_PROFILES.length, 7);
  assert.equal(CONTRACT_FOLEY_KINDS.length, 30);
  assert.equal(FOLEY_KINDS.length, 30);
  assert.equal(CONNECTION_MATERIALS.length, 4);
  assert.equal(FASTENERS.length, 4);
  assert.equal(BAG_PROPS.length, 6);
  assert.equal(QUALITY_PROFILES.length, 3);
  assert.equal(VIDEO_CODECS.length, 2);
  assert.equal(BOARD_SIDES.length, 2);
  assert.equal(PIN_COLORS.length, 9);
  assert.equal(POSTIT_COLORS.length, 6);
  assert.equal(ANNOTATION_TYPES.length, 5);
  assert.equal(ANNOTATION_SHAPES.length, 11);
  assert.equal(PHOTO_PRESETS.length, 10);
  assert.equal(CONNECTION_COLOR_NAMES.length, 7);
  assert.ok(AUDIO_CUE_TYPES.includes('music_profile'));
  assert.ok(SAFE_AREAS['9:16'] && SAFE_AREAS['16:9'] && SAFE_AREAS['1:1'] && SAFE_AREAS['4:5']);

  for (const t of EVIDENCE_TYPES) {
    assert.ok(Number.isFinite(EVIDENCE_MASS_DEFAULTS[t]), `missing default mass for ${t}`);
  }
  assert.equal(resolveConnectionColor('red'), CONNECTION_NAMED_COLORS.red);
  assert.equal(resolveConnectionColor('silver'), CONNECTION_NAMED_COLORS.silver);
  assert.equal(resolveConnectionColor('#123456'), '#123456');
});

test('validateCaseManifest accepts valid full v2.0 manifest', () => {
  const m = makeBaseManifest();
  const res = validateCaseManifest(m);
  assert.equal(res.ok, true, `unexpected errors: ${res.errors.join('; ')}`);
  assert.equal(res.errors.length, 0);
});

test('validateCaseManifest rejects invalid v1 + v2 manifest fields and dangling refs', () => {
  assert.equal(validateCaseManifest(null).ok, false);
  assert.equal(validateCaseManifest([]).ok, false);

  const bad = makeBaseManifest();
  bad.meta.id = '-bad-id';
  bad.meta.mood = 'neon-cyber';
  bad.meta.musicProfile = 'dubstep-boss';
  bad.meta.quality = 'ultra-8k';
  bad.meta.codec = 'vp9';
  bad.meta.duration = -2;
  bad.meta.fps = 500;
  bad.meta.aspect = '21:9';
  bad.board.width = 0;
  bad.board.doubleSided = 'yes';
  bad.board.flips = [{ id: '', t: -1, duration: 0, toSide: 'left' }];
  bad.evidence[0].type = 'hologram';
  bad.evidence[0].mass = 99;
  bad.evidence[0].wear = { crinkle: 2.0, creaseCount: 9 };
  bad.evidence[1].id = 'ev_1'; // duplicate
  bad.evidence[2].size = [-1, 2];
  bad.evidence[2].annotations = [{ type: 'laser', shape: 'star', startAt: -1, box: [0, 0, -1, 1] }];
  bad.evidence[3].bagProp = 'lightsaber';
  bad.evidence[3].fastener = 'duct_tape';
  bad.connections[0].toId = 'missing_ev';
  bad.connections[0].material = 'barbed_wire';
  bad.connections[0].color = 'magenta';
  bad.connections[1].drawDur = 0;
  bad.connections[1].stretchDur = -0.5;
  bad.shots[0].move = 'teleport';
  bad.shots[0].fov = 180;
  bad.shots[2].trackConnectionId = 'missing_conn';
  bad.shots[3].focusEvidenceId = 'missing_ev';
  bad.titles[0].style = 'marquee';
  bad.audioCues[0].value = 1.5;
  bad.audioCues[0].diegeticFx = 'gramophone';
  bad.audioCues[1].profile = 'invalid-score';
  bad.subtitles[0].end = 0.2; // <= start
  bad.mediaCache.ev_2.source = 'cloud';
  bad.mediaCache.ev_2.generatedAfterGate2 = 'no';

  const res = validateCaseManifest(bad);
  assert.equal(res.ok, false);
  assert.ok(res.errors.length >= 28, `expected >=28 errors, got ${res.errors.length}: ${res.errors.join('; ')}`);
  assert.ok(res.errors.some((e) => e.includes('meta.musicProfile')));
  assert.ok(res.errors.some((e) => e.includes('meta.quality')));
  assert.ok(res.errors.some((e) => e.includes('meta.codec')));
  assert.ok(res.errors.some((e) => e.includes('board.flips[0].toSide')));
  assert.ok(res.errors.some((e) => e.includes('evidence[3].bagProp')));
  assert.ok(res.errors.some((e) => e.includes('evidence[3].fastener')));
  assert.ok(res.errors.some((e) => e.includes('evidence[2].annotations[0].type')));
  assert.ok(res.errors.some((e) => e.includes('connections[0].material')));
  assert.ok(res.errors.some((e) => e.includes('audioCues[1].profile')));
});

test('normalizeCaseManifest fills v2 defaults, resolves colors & 4-stage timings, and deep-clones', () => {
  const minimalV1 = {
    meta: { id: 'min-case', title: 'Minimal', mood: 'cold-case', duration: 10 },
    board: {},
    evidence: [
      { id: 'e1', type: 'manila_folder', pos: [-2, 0], size: [2.5, 3], enterAt: 0 },
      {
        id: 'e2',
        type: 'evidence_bag',
        bagProp: 'shell_casing',
        pos: [2, 0],
        size: [2, 2.5],
        enterAt: 1,
        annotations: [{ type: 'highlighter', shape: 'highlight', startAt: 2.0 }],
      },
    ],
    connections: [
      { id: 'c1', fromId: 'e1', toId: 'e2', color: 'blue', drawAt: 2.0, drawDur: 2.0 },
    ],
    shots: [
      {
        id: 's1',
        name: 'One',
        start: 0,
        duration: 10,
        move: 'establishing',
        from: { pos: [0, 0, 10], target: [0, 0, 0] },
        to: { pos: [0, 0, 8], target: [0, 0, 0] },
      },
    ],
  };
  const copyBefore = JSON.stringify(minimalV1);
  const norm = normalizeCaseManifest(minimalV1);
  assert.equal(JSON.stringify(minimalV1), copyBefore, 'must not mutate source');

  // Meta & board v2 defaults
  assert.equal(norm.meta.fps, 30);
  assert.equal(norm.meta.aspect, '16:9');
  assert.equal(norm.meta.seed, 407);
  assert.equal(norm.meta.musicProfile, 'noir-investigation');
  assert.equal(norm.meta.quality, 'normal');
  assert.equal(norm.meta.codec, 'h264');
  assert.equal(norm.board.width, 16);
  assert.equal(norm.board.corkSeed, 42);
  assert.equal(norm.board.autoSize, false);
  assert.equal(norm.board.doubleSided, false);
  assert.deepEqual(norm.board.flips, []);
  assert.deepEqual(norm.board.zones, []);

  // Evidence v2 defaults + mass + annotations auto-id
  assert.equal(norm.evidence[0].side, 'front');
  assert.equal(norm.evidence[0].behind, false);
  assert.equal(norm.evidence[0].mass, EVIDENCE_MASS_DEFAULTS.manila_folder);
  assert.equal(norm.evidence[0].fastener, 'pushpin');
  assert.equal(norm.evidence[0].pinColor, 'crimson');
  assert.equal(norm.evidence[0].pinBounce, false);
  assert.equal(norm.evidence[1].mass, EVIDENCE_MASS_DEFAULTS.evidence_bag);
  assert.equal(norm.evidence[1].bagProp, 'shell_casing');
  assert.equal(norm.evidence[1].annotations[0].id, 'e2_ann_1');
  assert.equal(norm.evidence[1].annotations[0].duration, 0.8);

  // Connection named color resolution + 4-stage auto-derivation from drawAt=2, drawDur=2
  const c1 = norm.connections[0];
  assert.equal(c1.material, 'yarn');
  assert.equal(c1.side, 'front');
  assert.equal(c1.color, CONNECTION_NAMED_COLORS.blue);
  assert.equal(c1.pin1At, 2.0);
  assert.equal(c1.wrapAt, 2.24);
  assert.equal(c1.stretchAt, 2.5);
  assert.equal(c1.stretchDur, 1.3);
  assert.equal(c1.pin2At, 3.8);
  assert.equal(c1.pin2Bounce, false);

  norm.evidence[0].pos[0] = 999;
  assert.equal(minimalV1.evidence[0].pos[0], -2, 'deep-clone failed');
  assert.equal(validateCaseManifest(norm).ok, true);
});

test('validateAudioCueSheet validates v2 musicProfile & musicProfileCues and rejects malformed sheets', () => {
  const goodSheet = {
    version: 1,
    caseId: 'unit-test-case',
    duration: 33,
    sampleRate: 48000,
    narrationMode: 'silent',
    roomTone: 'lamp_hum',
    musicProfile: 'noir-investigation',
    externalMusic: null,
    tensionCurve: [{ t: 0, value: 0.2 }, { t: 15, value: 0.8 }],
    musicCues: [{ t: 18, type: 'reveal_hit', value: 0.9, duration: 1.2 }],
    musicProfileCues: [
      { t: 10, profile: 'thriller-urgent', duration: 2.0, value: 0.7 },
      { t: 25, profile: 'uplifting-resolution', duration: 1.8, value: 0.8 },
    ],
    foley: [
      { t: 0.2, kind: 'pin_tack', pan: -0.3, distance: 3.5, gain: 0.9, seed: 407, evidenceId: 'ev_1' },
      { t: 25.0, kind: 'board_flip', pan: 0.0, distance: 4.5, gain: 0.85, seed: 408, evidenceId: null },
    ],
    archiveClips: [],
    subtitles: [{ id: 's1', start: 0.5, end: 3.5, text: 'Hello' }],
  };
  assert.equal(validateAudioCueSheet(goodSheet).ok, true);

  const badSheet = {
    ...goodSheet,
    version: 2,
    caseId: '',
    duration: 0,
    sampleRate: -1,
    musicProfile: 'heavy-metal',
    musicProfileCues: [{ t: -2, profile: 'jazz-club', duration: -1, value: 2 }],
    tensionCurve: [{ t: -1, value: 2 }],
    foley: [{ t: -1, kind: '', pan: 2.0, distance: -1, gain: -1, seed: 1.5 }],
    subtitles: [{ id: 's1', start: 4, end: 2, text: 'bad' }],
  };
  const res = validateAudioCueSheet(badSheet);
  assert.equal(res.ok, false);
  assert.ok(res.errors.length >= 14);
  assert.ok(res.errors.some((e) => e.includes('musicProfile')));
  assert.ok(res.errors.some((e) => e.includes('musicProfileCues[0].profile')));
});

// 2. Motion & Physics Primitives
test('FixedClock determinism, clamping, and reset', () => {
  const c1 = new FixedClock(1 / 120, 30);
  const c2 = new FixedClock(1 / 120, 30);
  const log1 = [];
  const log2 = [];
  const dts = [0.016, 0.017, 0.016, 0.033, 0.008];
  for (const dt of dts) {
    c1.advance(dt, (h, t) => log1.push([h, +t.toFixed(6)]));
    c2.advance(dt, (h, t) => log2.push([h, +t.toFixed(6)]));
  }
  assert.deepEqual(log1, log2);
  assert.equal(c1.time, c2.time);

  let steps = 0;
  c1.reset(0);
  c1.advance(10.0, () => { steps += 1; });
  assert.equal(steps, 30);
});

test('PinSlamSpring, RubberSnapSpring, YarnTensionSpring determinism and settling', () => {
  // PinSlamSpring
  const pinA = new PinSlamSpring({ value: 0, jitter: 0.1 });
  const pinB = new PinSlamSpring({ value: 0, jitter: 0.1 });
  pinA.set(1);
  pinB.set(1);
  let maxPin = 0;
  for (let i = 0; i < 60; i++) {
    const a = pinA.step(1 / 120);
    const b = pinB.step(1 / 120);
    assert.equal(a, b);
    if (a > maxPin) maxPin = a;
  }
  assert.equal(pinA.impact, 1);
  assert.ok(maxPin > 1.01, `expected cork compression overshoot > 1.01, got ${maxPin}`);
  assert.equal(pinA.settled, true);
  assert.equal(pinA.sample(0), 0);
  assert.equal(pinA.sample(0.5), 1);

  // YarnTensionSpring (~14 Hz)
  const yarn = new YarnTensionSpring();
  yarn.trigger(1.0);
  let minY = 0;
  let maxY = 0;
  for (let i = 0; i < 300; i++) {
    const v = yarn.step(1 / 120);
    if (v < minY) minY = v;
    if (v > maxY) maxY = v;
  }
  assert.ok(maxY > 0.2 && minY < -0.1, 'yarn should oscillate across 0');
  assert.equal(yarn.settled, true);
  assert.equal(yarn.sample(1.5), 0);

  // RubberSnapSpring (~28 Hz high-tension snap)
  const rubA = new RubberSnapSpring();
  const rubB = new RubberSnapSpring();
  assert.equal(rubA.hz, 28);
  rubA.trigger(1.0);
  rubB.trigger(1.0);
  let minR = 0;
  let maxR = 0;
  for (let i = 0; i < 240; i++) {
    const a = rubA.step(1 / 240);
    const b = rubB.step(1 / 240);
    assert.equal(a, b);
    if (a < minR) minR = a;
    if (a > maxR) maxR = a;
  }
  assert.ok(maxR > 0.3 && minR < -0.2, `rubber band should snap-oscillate across 0 (${minR}, ${maxR})`);
  assert.equal(rubA.settled, true);
  assert.equal(rubA.sample(0), 0);
  assert.equal(rubA.sample(0.8), 0);
  assert.ok(Math.abs(rubA.sample(0.01)) > 0.2, 'rubber sample should be active shortly after snap');
});

test('PaperSettleSpring is mass-aware (heavy manila_folder vs featherweight sticky_note/receipt) and v1-compatible', () => {
  const heavy = new PaperSettleSpring({ value: 0, type: 'manila_folder' });
  const light = new PaperSettleSpring({ value: 0, type: 'sticky_note' });
  const receipt = new PaperSettleSpring({ value: 0, mass: 0.2 });
  const legacyV1 = new PaperSettleSpring({ value: 0, size: 0.6, jitter: -0.05 });

  assert.equal(heavy.mass, EVIDENCE_MASS_DEFAULTS.manila_folder);
  assert.equal(light.mass, EVIDENCE_MASS_DEFAULTS.sticky_note);
  assert.equal(receipt.mass, 0.2);

  // Heavy drops slower & more damped; light flutters more
  assert.ok(heavy.hz < light.hz, `heavy hz (${heavy.hz}) should be lower than light hz (${light.hz})`);
  assert.ok(heavy.zeta > light.zeta, `heavy zeta (${heavy.zeta}) should be more damped than light (${light.zeta})`);
  assert.ok(light.flutterAmp > heavy.flutterAmp * 5, 'sticky_note should have much stronger air flutter than manila_folder');

  // Check peak flutter over [0, 0.6s]
  let heavyFlutterPeak = 0;
  let lightFlutterPeak = 0;
  for (let t = 0.01; t <= 0.6; t += 0.01) {
    heavyFlutterPeak = Math.max(heavyFlutterPeak, Math.abs(heavy.sampleFlutter(t)));
    lightFlutterPeak = Math.max(lightFlutterPeak, Math.abs(light.sampleFlutter(t)));
  }
  assert.ok(lightFlutterPeak > heavyFlutterPeak * 4, `light flutter (${lightFlutterPeak}) should exceed heavy (${heavyFlutterPeak})`);
  assert.equal(light.sampleFlutter(2.0), 0);

  // Settle check for both v2 and legacy v1
  for (const sp of [heavy, light, legacyV1]) {
    sp.set(1);
    for (let i = 0; i < 240; i++) sp.step(1 / 120);
    assert.equal(sp.settled, true);
    assert.ok(Math.abs(sp.p - 1) < 1e-3);
    assert.ok(Math.abs(sp.sample(2.5) - 1) < 1e-3);
  }
});

test('evalPinApproach supports straight tack (bounce=false) and ballistic arc micro-bounce (bounce=true)', () => {
  // Straight tack
  const pre = evalPinApproach(0, { bounce: false, mass: 0.5 });
  assert.equal(pre.visible, false);
  assert.equal(pre.impact, 0);
  assert.equal(pre.bounceAt, null);

  const midStraight = evalPinApproach(0.025, { bounce: false, mass: 0.5 });
  assert.equal(midStraight.visible, true);
  assert.equal(midStraight.arcY, 0);
  assert.equal(midStraight.bouncing, false);

  const settledStraight = evalPinApproach(0.5, { bounce: false, mass: 0.5 });
  assert.equal(settledStraight.impact, 1);
  assert.equal(settledStraight.settled, true);

  // Ballistic arc + cork micro-bounce
  const preB = evalPinApproach(-0.1, { bounce: true, mass: 0.9 });
  assert.equal(preB.visible, false);
  assert.ok(preB.bounceAt > preB.impactAt);

  const flightB = evalPinApproach(preB.impactAt * 0.5, { bounce: true, mass: 0.9 });
  assert.equal(flightB.visible, true);
  assert.ok(flightB.arcY > 0.1, `expected positive ballistic arcY during flight, got ${flightB.arcY}`);
  assert.ok(flightB.tiltRad > 0, 'expected forward tilt during ballistic flight');
  assert.equal(flightB.impact, 0);

  const hopB = evalPinApproach(preB.impactAt + 0.036, { bounce: true, mass: 0.9 });
  assert.equal(hopB.impact, 1);
  assert.equal(hopB.bouncing, true);
  assert.ok(hopB.zOffset > 0.04, `expected micro-bounce rebound zOffset > 0.04, got ${hopB.zOffset}`);

  const endB = evalPinApproach(0.6, { bounce: true, mass: 0.9 });
  assert.equal(endB.bouncing, false);
  assert.equal(endB.settled, true);
  assert.ok(Math.abs(endB.p - 1) < 1e-3);
});

test('BoardFlipSpring and evalBoardFlipAngle evaluate 180-deg flips with settle rock deterministically', () => {
  const spring = new BoardFlipSpring({ duration: 1.4 });
  assert.equal(spring.sample(0), 0);
  assert.equal(spring.sample(1.4), Math.PI);
  const midAngle = spring.sample(0.7);
  assert.ok(midAngle > 1.0 && midAngle < 2.8, `expected mid-flip angle near PI/2..PI, got ${midAngle}`);
  // Determinism check
  assert.equal(spring.sample(1.22), BoardFlipSpring.evaluate(1.22, { duration: 1.4 }));

  // Multi-flip timeline: front -> back (at t=10, dur=1.4) -> front (at t=20, dur=1.4)
  const flips = [
    { id: 'f_back', t: 10.0, duration: 1.4, toSide: 'back' },
    { id: 'f_front', t: 20.0, duration: 1.4, toSide: 'front' },
  ];
  const sBefore = evalBoardFlipAngle(5.0, flips);
  assert.equal(sBefore.activeSide, 'front');
  assert.equal(sBefore.angleRad, 0);
  assert.equal(sBefore.flipping, false);

  const sEarly = evalBoardFlipAngle(10.35, flips);
  assert.equal(sEarly.flipping, true);
  assert.equal(sEarly.activeSide, 'front');
  assert.equal(sEarly.flipId, 'f_back');
  assert.ok(sEarly.flipProgress > 0.2 && sEarly.flipProgress < 0.3);

  const sLate = evalBoardFlipAngle(10.9, flips);
  assert.equal(sLate.flipping, true);
  assert.equal(sLate.activeSide, 'back');
  assert.ok(sLate.angleRad > Math.PI * 0.5);

  const sBack = evalBoardFlipAngle(15.0, flips);
  assert.equal(sBack.flipping, false);
  assert.equal(sBack.activeSide, 'back');
  assert.equal(sBack.angleRad, Math.PI);

  const sReturn = evalBoardFlipAngle(22.0, flips);
  assert.equal(sReturn.flipping, false);
  assert.equal(sReturn.activeSide, 'front');
  assert.equal(sReturn.angleRad, 0);
});

test('evalConnectionStages progresses cleanly across all 4 causal stages and materials', () => {
  const conn = {
    id: 'c_rub',
    material: 'rubber_band',
    drawAt: 4.0,
    drawDur: 2.0,
    pin1At: 4.0,
    wrapAt: 4.25,
    stretchAt: 4.5,
    stretchDur: 1.2,
    pin2At: 5.7,
    pin2Bounce: true,
  };

  // Stage 0: before pin1At
  const st0 = evalConnectionStages(conn, 3.8);
  assert.equal(st0.visible, false);
  assert.equal(st0.stage, 0);
  assert.equal(st0.pin1P, 0);
  assert.equal(st0.wrap1P, 0);
  assert.equal(st0.stretchP, 0);
  assert.equal(st0.pin2P, 0);

  // Stage 1: pin1 approach & impact
  const st1 = evalConnectionStages(conn, 4.1);
  assert.equal(st1.visible, true);
  assert.equal(st1.stage, 1);
  assert.equal(st1.pin1Impact, 1);
  assert.equal(st1.wrap1P, 0);
  assert.equal(st1.stretchP, 0);

  // Stage 2: cord wrapping around pin 1 neck
  const st2 = evalConnectionStages(conn, 4.38);
  assert.equal(st2.stage, 2);
  assert.ok(st2.wrap1P > 0.1 && st2.wrap1P < 0.99, `expected partial wrap1P, got ${st2.wrap1P}`);
  assert.equal(st2.stretchP, 0);

  // Stage 3: taut stretch traversal across board
  const st3 = evalConnectionStages(conn, 5.1);
  assert.equal(st3.stage, 3);
  assert.equal(st3.wrap1P, 1);
  assert.ok(st3.stretchP > 0.4 && st3.stretchP < 0.6, `expected mid stretchP, got ${st3.stretchP}`);
  assert.equal(st3.pin2P, 0);

  // Stage 4: pin2 lock, wrap2, and rubber_band high-tension vibration
  const st4Mid = evalConnectionStages(conn, 5.84);
  assert.equal(st4Mid.stage, 4);
  assert.equal(st4Mid.stretchP, 1);
  assert.equal(st4Mid.pin2Impact, 1);
  assert.ok(st4Mid.wrap2P > 0);
  assert.ok(Math.abs(st4Mid.vibAmp) > 0.01, `expected active rubber vibration after pin2 lock, got ${st4Mid.vibAmp}`);

  const st4Settled = evalConnectionStages(conn, 7.2);
  assert.equal(st4Settled.wrap2P, 1);
  assert.equal(st4Settled.vibAmp, 0);

  // V1 backward-compat auto-derivation (only drawAt/drawDur provided)
  const v1Conn = { id: 'c_v1', drawAt: 2.0, drawDur: 2.0 };
  const v1St = evalConnectionStages(v1Conn, 3.15);
  assert.equal(v1St.stage, 3);
  assert.equal(v1St.material, 'yarn');
  assert.equal(v1St.timings.pin1At, 2.0);
  assert.ok(v1St.timings.wrapAt > 2.0 && v1St.timings.stretchAt > v1St.timings.wrapAt);
  assert.ok(v1St.timings.pin2At > v1St.timings.stretchAt);
});

test('impactShake determinism and temporal envelope', () => {
  const triggers = [{ t: 2.0, intensity: 1.0, seed: 99 }, { t: 5.0, intensity: 0.7, seed: 101 }];
  assert.deepEqual(impactShake(1.5, triggers), [0, 0, 0]);
  assert.deepEqual(impactShake(3.2, triggers), [0, 0, 0]);

  const s1 = impactShake(2.04, triggers);
  const s2 = impactShake(2.04, triggers);
  assert.deepEqual(s1, s2);
  assert.ok(s1.some((v) => Math.abs(v) > 1e-4), 'expected active shake shortly after trigger');
});

// 3. CameraDirector (All 13 Moves) & 9:16 Portrait-Native Safe-Area Adaptation
test('CameraDirector evaluates all 13 shot moves cleanly (including v3 rack-focus & panoramic-sweep)', () => {
  const m = makeBaseManifest();
  const dir = new CameraDirector(m.shots, { connections: m.connections, evidenceMap: m.evidence, board: m.board });
  assert.equal(dir.shots.length, 13);

  const seenMoves = new Set();
  for (const shot of m.shots) {
    seenMoves.add(shot.move);
    const ht = dir.heroTime(shot);
    assert.ok(ht >= shot.start && ht <= shot.start + shot.duration);
    const st = dir.evaluate(ht, { aspect: 16 / 9 });
    assert.equal(st.shotId, shot.id);
    assert.equal(st.shotMove, shot.move);
    assert.ok(st.pos.every(Number.isFinite));
    assert.ok(st.target.every(Number.isFinite));
    assert.ok(st.focus.every(Number.isFinite));
    assert.ok(Number.isFinite(st.focusDist) && st.focusDist > 0);
    assert.ok(Number.isFinite(st.fov) && st.fov > 0);
    assert.ok(Number.isFinite(st.rollDeg));
    assert.ok(Number.isFinite(st.maxBlur));
  }
  assert.equal(seenMoves.size, 13, 'manifest must cover all 13 SHOT_MOVES');

  // Whip-pan mid-shot spikes roll & maxBlur
  const whipMid = dir.evaluate(10.5, { aspect: 16 / 9 });
  assert.ok(Math.abs(whipMid.rollDeg) > 1.0, 'whip-pan should bank mid-shot');
  assert.ok(whipMid.maxBlur > 0.02, 'whip-pan should elevate motion blur');

  // Dutch-glide ramps rollDeg
  const dutchLate = dir.evaluate(14.5, { aspect: 16 / 9 });
  assert.ok(Math.abs(dutchLate.rollDeg + 5.5) < 0.25, 'dutch-glide should reach target rollDeg');

  // Snap-zoom narrows FOV briefly during initial punch-in
  const snapPunch = dir.evaluate(20.5 + 0.44, { aspect: 16 / 9 });
  assert.ok(snapPunch.fov < 34, `snap-zoom should narrow FOV during punch, got ${snapPunch.fov}`);

  // Board-flip-follow pulls back to Z >= 19 and lifts Y on crane arc at midpoint in landscape
  const flipMid = dir.evaluate(26.5, { aspect: 16 / 9 });
  assert.equal(flipMid.shotMove, 'board-flip-follow');
  assert.equal(flipMid.side, 'back');
  assert.ok(flipMid.pos[2] >= 19.0, `board-flip-follow should pull back Z >= 19, got ${flipMid.pos[2]}`);
  assert.ok(flipMid.pos[1] > 1.2, `board-flip-follow should lift crane Y, got ${flipMid.pos[1]}`);
});

test('CameraDirector 9:16 portrait-native framing clamps Z <= computeMaxPortraitZ, sweeps horizontally, and fits focal safe area', () => {
  const board = { width: 16, height: 10, portraitMode: 'auto' };
  const fov = 34;
  const maxAllowedZ = computeMaxPortraitZ(board.height, fov, 1.15);

  const shots = [
    {
      id: 's_est',
      name: 'Portrait Establishing',
      start: 0,
      duration: 4,
      move: 'establishing',
      from: { pos: [0, 0, 14.5], target: [0, 0, 0] },
      to: { pos: [0, 0, 13.5], target: [0, 0, 0] },
      targetBounds: [14.0, 9.0],
      fov,
      transition: 'smooth',
    },
    {
      id: 's_focus',
      name: 'Portrait Focus',
      start: 4,
      duration: 4,
      move: 'dolly-in',
      from: { pos: [0, 0, 4.0], target: [0, 0, 0] },
      to: { pos: [0, 0, 4.0], target: [0, 0, 0] },
      focusEvidenceId: 'ev_card',
      targetBounds: [3.2, 2.6],
      fov,
      transition: 'cut',
    },
    {
      id: 's_flip',
      name: 'Portrait Board Flip',
      start: 8,
      duration: 4,
      move: 'board-flip-follow',
      side: 'back',
      from: { pos: [0, 0, 6.0], target: [0, 0, 0] },
      to: { pos: [0, 0, 6.0], target: [0, 0, 0] },
      targetBounds: [14.0, 9.0],
      fov,
      transition: 'cut',
    },
    {
      id: 's_pull',
      name: 'Portrait Pullback Reveal',
      start: 12,
      duration: 4,
      move: 'pullback-reveal',
      side: 'front',
      from: { pos: [-1.0, 0, 5.0], target: [-1.0, 0, 0] },
      to: { pos: [0.0, 0, 16.0], target: [0.0, 0, 0] },
      targetBounds: [14.5, 9.2],
      fov,
      transition: 'cut',
    },
  ];
  const ev = [
    { id: 'ev_left', side: 'front', pos: [-5.5, 0.4], size: [2.6, 2.8], layer: 0 },
    { id: 'ev_card', side: 'front', pos: [0, 0], size: [2.7, 2.2], layer: 0 },
    { id: 'ev_right', side: 'front', pos: [5.5, -0.4], size: [2.6, 2.8], layer: 0 },
  ];
  const dir = new CameraDirector(shots, { evidenceMap: ev, board });

  // 1. Focal dolly-in: shifts subject into upper-middle portrait safe window without exceeding maxAllowedZ
  const wide = dir.evaluate(6.0, { aspect: 16 / 9 });
  const vert = dir.evaluate(6.0, { aspect: 9 / 16 });
  assert.ok(vert.pos[2] > wide.pos[2], `9:16 focal should pull back camera Z (${vert.pos[2]} > ${wide.pos[2]})`);
  assert.ok(vert.pos[2] <= maxAllowedZ, `9:16 focal Z (${vert.pos[2]}) must stay <= ${maxAllowedZ}`);
  assert.ok(vert.target[1] < wide.target[1], `9:16 should shift target.y downward (${vert.target[1]} < ${wide.target[1]})`);

  const centerProj = projectWorldPoint([0, 0, 0], vert.pos, vert.target, vert.fov, 9 / 16);
  assert.ok(centerProj.ndcY > 0.05 && centerProj.ndcY < 0.6, `subject center should project into upper-middle NDC Y, got ${centerProj.ndcY}`);

  const hw = 3.2 / 2;
  const hh = 2.6 / 2;
  for (const [cx, cy] of [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]]) {
    const p = projectWorldPoint([cx, cy, 0], vert.pos, vert.target, vert.fov, 9 / 16);
    assert.ok(p.ndcX >= -0.9 && p.ndcX <= 0.85, `corner (${cx},${cy}) ndcX=${p.ndcX} out of horizontal safe area`);
    assert.ok(p.ndcY >= -0.4 && p.ndcY <= 0.8, `corner (${cx},${cy}) ndcY=${p.ndcY} out of vertical safe area`);
  }

  // 2. Establishing / Board-Flip-Follow / Pullback-Reveal MUST clamp Z <= computeMaxPortraitZ(boardH, fov, 1.15)
  for (const [label, tSample] of [
    ['establishing early', 0.4],
    ['establishing mid', 2.0],
    ['establishing late', 3.6],
    ['board-flip-follow early', 8.5],
    ['board-flip-follow mid', 10.0],
    ['board-flip-follow late', 11.5],
    ['pullback-reveal early', 12.5],
    ['pullback-reveal mid', 14.0],
    ['pullback-reveal late', 15.6],
  ]) {
    const st = dir.evaluate(tSample, { aspect: 9 / 16 });
    assert.ok(
      st.pos[2] <= maxAllowedZ,
      `9:16 ${label} Z=${st.pos[2].toFixed(3)} exceeded portrait-native cap ${maxAllowedZ.toFixed(3)}`
    );
  }

  // 3. Establishing in 9:16 performs a horizontal panoramic sweep across the board instead of shrinking into void
  const estStart = dir.evaluate(0.2, { aspect: 9 / 16 });
  const estEnd = dir.evaluate(3.8, { aspect: 9 / 16 });
  const sweepTravelX = Math.abs(estEnd.target[0] - estStart.target[0]);
  assert.ok(
    sweepTravelX > 1.0,
    `9:16 establishing should sweep horizontally across board (got travelX=${sweepTravelX.toFixed(3)})`
  );
  assert.ok(
    Math.abs(estEnd.pos[0] - estStart.pos[0]) > 1.0,
    `9:16 establishing camera pos.x should track horizontal sweep`
  );
});

// 4. Continuity Checker
test('checkContinuity passes smooth 13-move CameraDirector timeline (16:9 & 9:16) and catches teleports/NaNs', () => {
  const m = makeBaseManifest();
  const dir = new CameraDirector(m.shots, { connections: m.connections, evidenceMap: m.evidence, board: m.board });
  for (const asp of [16 / 9, 9 / 16]) {
    const smoothRes = checkContinuity((t) => dir.evaluate(t, { aspect: asp }), {
      duration: m.meta.duration,
      fps: 60,
      cuts: dir.getCuts(),
    });
    assert.equal(smoothRes.ok, true, `unexpected continuity issues at aspect=${asp}: ${JSON.stringify(smoothRes.issues)}`);
  }

  // Synthetic teleport without cut -> caught
  const teleportRes = checkContinuity(
    (t) => ({
      pos: [t >= 2.0 ? 8.0 : 0.0, 0, 6],
      target: [0, 0, 0],
      fov: 34,
      rollDeg: 0,
    }),
    { duration: 4, fps: 60, cuts: [] }
  );
  assert.equal(teleportRes.ok, false);
  assert.ok(teleportRes.issues.some((i) => i.kind === 'pos'));

  // Same teleport with declared cut at t=2.0 -> passes
  const cutRes = checkContinuity(
    (t) => ({
      pos: [t >= 2.0 ? 8.0 : 0.0, 0, 6],
      target: [0, 0, 0],
      fov: 34,
      rollDeg: 0,
    }),
    { duration: 4, fps: 60, cuts: [2.0] }
  );
  assert.equal(cutRes.ok, true);

  // Synthetic NaN -> caught
  const nanRes = checkContinuity(
    (t) => ({
      pos: [t > 1.0 ? Number.NaN : 0, 0, 6],
      target: [0, 0, 0],
      fov: 34,
      rollDeg: 0,
    }),
    { duration: 2, fps: 30 }
  );
  assert.equal(nanRes.ok, false);
  assert.ok(nanRes.issues.some((i) => i.kind === 'nan'));
});

// 5. Audio DSP, 30 Organic Foley Classes & 7 Minimalist Music Profiles
test('encodeWav16 produces valid RIFF/WAVE PCM16 headers and handles clamping', () => {
  const L = new Float32Array([0, 0.5, -0.5, 2.0, -2.0, Number.NaN]);
  const R = new Float32Array([0, -0.25, 0.25, 1.0, -1.0, 0]);
  const wav = encodeWav16([L, R], 48000);
  assertWavHeader(wav, 2, 48000);
  assert.equal(wav.length, 44 + 6 * 2 * 2);
});

test('renderFoleyOffline renders all 30 FOLEY_KINDS + aliases + extended kinds + stereo pan without clipping', () => {
  assert.equal(FOLEY_KINDS.length, 30);
  assert.equal(normalizeFoleyKind('pin_slam'), 'pin_tack');
  assert.equal(normalizeFoleyKind('rubber_snap'), 'rubber_band_snap');
  assert.ok(Object.keys(FOLEY_ALIASES).length >= 5);
  assert.ok(EXTENDED_FOLEY_KINDS.length >= 5);

  // Verify every single one of the 30 contract FOLEY_KINDS renders non-silent, finite, unclipped audio
  for (let i = 0; i < FOLEY_KINDS.length; i++) {
    const kind = FOLEY_KINDS[i];
    const single = renderFoleyOffline(
      [{ t: 0.04, kind, x: -4 + (i % 5) * 2, fromX: -6, toX: 6, distance: 2.0, gain: 0.9, seed: 1000 + i }],
      0.85,
      { sampleRate: 48000, seed: 407 }
    );
    const sL = statsFloat32(single.getChannelData(0));
    const sR = statsFloat32(single.getChannelData(1));
    assert.ok(sL.maxAbs > 0.01 && sL.maxAbs <= 1.0, `FOLEY_KIND ${kind} L peak out of range: ${sL.maxAbs}`);
    assert.ok(sR.maxAbs > 0.01 && sR.maxAbs <= 1.0, `FOLEY_KIND ${kind} R peak out of range: ${sR.maxAbs}`);
  }

  // Combined timeline with all 30 + pin_slam alias + extended kinds
  const allKinds = [...FOLEY_KINDS, 'pin_slam', ...EXTENDED_FOLEY_KINDS];
  const events = allKinds.map((kind, i) => ({
    t: 0.05 + i * 0.25,
    kind,
    x: -6 + (i % 5) * 3,
    fromX: -7,
    toX: 7,
    distance: 2.0,
    gain: 0.85,
    seed: 2000 + i,
  }));
  const buf = renderFoleyOffline(events, 0.05 + allKinds.length * 0.25 + 0.6, { sampleRate: 48000, seed: 407 });
  assert.equal(buf.sampleRate, 48000);
  assert.equal(buf.numberOfChannels, 2);
  const sL = statsFloat32(buf.getChannelData(0));
  const sR = statsFloat32(buf.getChannelData(1));
  assert.ok(sL.maxAbs > 0.05 && sL.maxAbs <= 1.0, `combined L peak out of range: ${sL.maxAbs}`);
  assert.ok(sR.maxAbs > 0.05 && sR.maxAbs <= 1.0, `combined R peak out of range: ${sR.maxAbs}`);
  assertWavHeader(encodeWav16(buf), 2, 48000);

  // Check stereo pan left vs right
  assert.ok(boardXToPan(-8, 16) < -0.6 && boardXToPan(8, 16) > 0.6);
  const leftOnly = renderFoleyOffline([{ t: 0.05, kind: 'pin_tack', x: -8, distance: 0, gain: 1.0, seed: 10 }], 0.6, { sampleRate: 48000 });
  const rightOnly = renderFoleyOffline([{ t: 0.05, kind: 'pin_tack', x: 8, distance: 0, gain: 1.0, seed: 10 }], 0.6, { sampleRate: 48000 });
  assert.ok(statsFloat32(leftOnly.channels[0]).rms > statsFloat32(leftOnly.channels[1]).rms * 1.5, 'left x=-8 should bias L');
  assert.ok(statsFloat32(rightOnly.channels[1]).rms > statsFloat32(rightOnly.channels[0]).rms * 1.5, 'right x=+8 should bias R');
});

test('renderRoomTone renders all 6 room tone modes cleanly', () => {
  for (const mode of ['lamp_hum', 'tape_hiss', 'night_office', 'distant_rain', 'clock_tick', 'none']) {
    const rt = renderRoomTone(mode, 1.5, 48000, 407);
    const sL = statsFloat32(rt.channels[0]);
    const sR = statsFloat32(rt.channels[1]);
    assert.ok(sL.maxAbs <= 1.0 && sR.maxAbs <= 1.0);
    if (mode === 'none') {
      assert.equal(sL.maxAbs, 0);
      assert.equal(sR.maxAbs, 0);
    } else {
      assert.ok(sL.rms > 1e-4 && sR.rms > 1e-4, `roomTone ${mode} unexpectedly silent`);
    }
    assertWavHeader(encodeWav16(rt), 2, 48000);
  }
});

test('applyDiegeticFx processes telephone, cassette, and police_radio cleanly', () => {
  const sr = 48000;
  const src = new Float32Array(sr);
  for (let i = 0; i < sr; i++) src[i] = Math.sin((2 * Math.PI * 440 * i) / sr) * 0.6;
  for (const fx of ['telephone', 'cassette', 'police_radio']) {
    const mono = applyDiegeticFx(src, sr, fx);
    const st = statsFloat32(mono);
    assert.ok(st.maxAbs > 0.05 && st.maxAbs <= 0.99, `fx ${fx} peak ${st.maxAbs}`);
    const stereo = applyDiegeticFx([src, src], sr, fx);
    assert.equal(stereo.length, 2);
    assertWavHeader(encodeWav16(stereo, sr), 2, sr);
  }
});

test('renderMusicOffline renders all 7 minimalist MUSIC_PROFILES + crossfade cues + dramatic cues without clipping', () => {
  assert.ok(Math.abs(midiToHz(69) - 440) < 1e-6);
  const curve = [
    { t: 0, value: 0.25 },
    { t: 2.5, value: 0.65 },
    { t: 5.0, value: 0.9 },
  ];
  assert.ok(Math.abs(sampleTension(curve, 1.25, 6) - 0.45) < 1e-6);

  // Every one of the 7 minimalist profiles must render distinct, finite, unclipped stereo audio
  const profileDigests = new Set();
  for (const prof of MUSIC_PROFILES) {
    const mus = renderMusicOffline(3.2, {
      sampleRate: 24000,
      tensionCurve: curve,
      musicProfile: prof,
      seed: 407,
    });
    const sL = statsFloat32(mus.channels[0]);
    const sR = statsFloat32(mus.channels[1]);
    assert.ok(sL.maxAbs > 0.015 && sL.maxAbs <= 0.96, `profile ${prof} L peak ${sL.maxAbs}`);
    assert.ok(sR.maxAbs > 0.015 && sR.maxAbs <= 0.96, `profile ${prof} R peak ${sR.maxAbs}`);
    assert.ok(sL.rms > 0.004, `profile ${prof} unexpectedly silent (rms=${sL.rms})`);
    // Fingerprint sample RMS to ensure profiles aren't identical
    profileDigests.add(`${sL.rms.toFixed(5)}:${sL.maxAbs.toFixed(5)}`);
  }
  assert.ok(profileDigests.size >= 6, `expected distinct audio across 7 profiles, got ${profileDigests.size} unique signatures`);

  // Crossfade test (music_profile cue) + riser + silence_drop + reveal_hit at 48 kHz
  const cues = [
    { t: 1.5, type: 'riser', value: 0.9, duration: 1.5 },
    { t: 3.1, type: 'silence_drop', value: 0.0, duration: 0.8 },
    { t: 4.0, type: 'reveal_hit', value: 0.95, duration: 1.4 },
    { t: 4.2, type: 'music_profile', value: 0.8, duration: 1.6, profile: 'uplifting-resolution' },
  ];
  const crossfaded = renderMusicOffline(6.5, {
    sampleRate: 48000,
    tensionCurve: curve,
    musicProfile: 'noir-investigation',
    musicCues: cues,
    seed: 407,
  });
  const sL = statsFloat32(crossfaded.channels[0]);
  const sR = statsFloat32(crossfaded.channels[1]);
  assert.ok(sL.maxAbs > 0.05 && sL.maxAbs <= 0.96, `music L peak ${sL.maxAbs}`);
  assert.ok(sR.maxAbs > 0.05 && sR.maxAbs <= 0.96, `music R peak ${sR.maxAbs}`);

  // Verify silence_drop ducks mid-drop (t=3.3..3.7) relative to pre-drop (t=2.5..2.9)
  const sr = 48000;
  const preSlice = crossfaded.channels[0].subarray(Math.floor(2.5 * sr), Math.floor(2.9 * sr));
  const dropSlice = crossfaded.channels[0].subarray(Math.floor(3.3 * sr), Math.floor(3.7 * sr));
  const preRms = statsFloat32(preSlice).rms;
  const dropRms = statsFloat32(dropSlice).rms;
  assert.ok(dropRms < preRms * 0.1, `expected silence_drop ducking: dropRms=${dropRms} vs preRms=${preRms}`);

  // Verify crossfade into 'uplifting-resolution' diverges from pure 'noir-investigation' after t=5.0
  const noirOnly = renderMusicOffline(6.5, {
    sampleRate: 48000,
    tensionCurve: curve,
    musicProfile: 'noir-investigation',
    musicCues: cues.filter((c) => c.type !== 'music_profile'),
    seed: 407,
  });
  let diffSum = 0;
  for (let i = Math.floor(5.2 * sr); i < Math.floor(6.2 * sr); i++) {
    diffSum += Math.abs(crossfaded.channels[0][i] - noirOnly.channels[0][i]);
  }
  const meanDiff = diffSum / sr;
  assert.ok(meanDiff > 0.01, `expected music_profile crossfade to alter audio after cue (meanDiff=${meanDiff})`);
  assertWavHeader(encodeWav16(crossfaded), 2, 48000);
});

// 6. CaseFile v3.0 Layout Solver, Multi-Lamp Tracks, Connection Clearance, Semantic Shot Compiler & Room Acoustics
test('solveBoardLayout handles zone, cluster, attachTo/relation, collision avoidance, and manual pos preservation', () => {
  const manifest = {
    board: {
      preset: 'wide',
      zones: [
        { id: 'left_wing', name: 'Left Wing', bounds: [-11.0, -5.0, -0.8, 5.0] },
        { id: 'right_wing', name: 'Right Wing', bounds: [0.8, -5.0, 11.0, 5.0] },
      ],
    },
    evidence: [
      { id: 'ev_pinned', type: 'manila_folder', pos: [-6.0, 1.5], size: [2.4, 2.8], zone: 'left_wing', enterAt: 0.2 },
      { id: 'ev_z1', type: 'call_log', pos: null, size: [2.0, 2.4], zone: 'left_wing', order: 1, enterAt: 0.5 },
      { id: 'ev_z2', type: 'bank_statement', pos: null, size: [2.0, 2.4], zone: 'left_wing', order: 2, enterAt: 1.0 },
      { id: 'ev_below', type: 'sticky_note', pos: null, size: [1.4, 1.4], zone: 'left_wing', attachTo: 'ev_pinned', relation: 'below', enterAt: 1.5 },
      { id: 'ev_right', type: 'id_card', pos: null, size: [1.6, 1.1], zone: 'left_wing', attachTo: 'ev_pinned', relation: 'right', enterAt: 1.8 },
      { id: 'ev_overlap', type: 'receipt', pos: null, size: [1.3, 1.8], zone: 'left_wing', attachTo: 'ev_pinned', relation: 'overlap', enterAt: 2.0 },
      { id: 'ev_c1', type: 'chat_printout', pos: null, size: [1.9, 2.2], zone: 'right_wing', cluster: 'suspect_ring', order: 1, enterAt: 2.5 },
      { id: 'ev_c2', type: 'audio_cassette', pos: null, size: [1.8, 1.3], zone: 'right_wing', cluster: 'suspect_ring', order: 2, enterAt: 3.0 },
      { id: 'ev_c3', type: 'contradiction_card', pos: null, size: [2.0, 1.8], zone: 'right_wing', cluster: 'suspect_ring', order: 3, enterAt: 3.5 },
    ],
  };

  const solvedA = solveBoardLayout(manifest);
  const solvedB = solveBoardLayout(manifest);
  assert.deepEqual(solvedA.evidence.map((e) => e.pos), solvedB.evidence.map((e) => e.pos), 'solveBoardLayout must be deterministic');
  assert.equal(solvedA.solvedCount, 8);
  assert.equal(solvedA.board.width, 24);
  assert.equal(solvedA.board.height, 12);

  const byId = new Map(solvedA.evidence.map((e) => [e.id, e]));

  // Manual pos override strictly preserved
  assert.deepEqual(byId.get('ev_pinned').pos, [-6.0, 1.5]);

  // Zone containment for all left_wing and right_wing items
  for (const id of ['ev_z1', 'ev_z2', 'ev_below', 'ev_right', 'ev_overlap']) {
    const ev = byId.get(id);
    assert.ok(ev.pos[0] >= -11.0 && ev.pos[0] <= -0.8, `${id} x=${ev.pos[0]} escaped left_wing`);
    assert.ok(ev.pos[1] >= -5.0 && ev.pos[1] <= 5.0, `${id} y=${ev.pos[1]} escaped left_wing`);
  }
  for (const id of ['ev_c1', 'ev_c2', 'ev_c3']) {
    const ev = byId.get(id);
    assert.ok(ev.pos[0] >= 0.8 && ev.pos[0] <= 11.0, `${id} x=${ev.pos[0]} escaped right_wing`);
    assert.ok(ev.pos[1] >= -5.0 && ev.pos[1] <= 5.0, `${id} y=${ev.pos[1]} escaped right_wing`);
  }

  // Relation geometry: below, right, overlap
  const pinned = byId.get('ev_pinned');
  const below = byId.get('ev_below');
  const right = byId.get('ev_right');
  const overlap = byId.get('ev_overlap');
  assert.ok(below.pos[1] < pinned.pos[1] - 1.0, `ev_below (${below.pos}) should sit below ev_pinned (${pinned.pos})`);
  assert.ok(right.pos[0] > pinned.pos[0] + 1.0, `ev_right (${right.pos}) should sit right of ev_pinned (${pinned.pos})`);
  const ovDx = Math.abs(overlap.pos[0] - pinned.pos[0]);
  const ovDy = Math.abs(overlap.pos[1] - pinned.pos[1]);
  assert.ok(
    ovDx < (pinned.size[0] + overlap.size[0]) * 0.5 && ovDy < (pinned.size[1] + overlap.size[1]) * 0.5,
    'overlap relation should remain intentionally overlapped after relaxation'
  );

  // Collision avoidance: non-overlapping items in suspect_ring cluster must not intersect AABBs
  const ring = ['ev_c1', 'ev_c2', 'ev_c3'].map((id) => byId.get(id));
  for (let i = 0; i < ring.length; i++) {
    for (let j = i + 1; j < ring.length; j++) {
      const a = ring[i];
      const b = ring[j];
      const ox = (a.size[0] + b.size[0]) * 0.5 - Math.abs(b.pos[0] - a.pos[0]);
      const oy = (a.size[1] + b.size[1]) * 0.5 - Math.abs(b.pos[1] - a.pos[1]);
      assert.ok(!(ox > 0.01 && oy > 0.01), `collision detected between ${a.id} and ${b.id}: ox=${ox}, oy=${oy}`);
    }
  }
});

test('computeTrackLampPositions handles standard (1), wide (2), mega-wall (3), and explicit zones[].lamp', () => {
  const std = computeTrackLampPositions({ preset: 'standard' });
  assert.equal(std.length, 1);
  assert.equal(std[0].intensityScale, 1.0);

  const wide = computeTrackLampPositions({ preset: 'wide' });
  assert.equal(wide.length, 2);
  assert.ok(wide[0].x < -3 && wide[1].x > 3, `wide lamps should span left/right: ${JSON.stringify(wide)}`);
  assert.ok(Math.abs(wide[0].x + wide[1].x) < 1e-3, 'wide lamps should be symmetric');

  const mega = computeTrackLampPositions({ preset: 'mega-wall' });
  assert.equal(mega.length, 3);
  assert.ok(mega[0].x < -6 && Math.abs(mega[1].x) < 1e-3 && mega[2].x > 6, `mega-wall lamps should span 3 bays: ${JSON.stringify(mega)}`);

  const zoneLamps = computeTrackLampPositions({
    preset: 'wide',
    zones: [
      { id: 'z1', name: 'Zone 1', bounds: [-10, -4, -4, 4], lamp: true },
      { id: 'z2', name: 'Zone 2', bounds: [-3, -4, 3, 4], lamp: false },
      { id: 'z3', name: 'Zone 3', bounds: [4, -4, 10, 4], lamp: true },
    ],
  });
  assert.equal(zoneLamps.length, 2);
  assert.equal(zoneLamps[0].x, -7);
  assert.equal(zoneLamps[1].x, 7);
});

test('computeConnectionClearanceZ guarantees clearanceZ > intervening paper topZ and ignores non-intervening items', () => {
  const fromPt = { x: -4.0, y: 0.0, z: 0.06 };
  const toPt = { x: 4.0, y: 0.0, z: 0.06 };
  const items = [
    { id: 'ev_start', side: 'front', pos: [-4.0, 0.0], size: [2.0, 2.4], topZ: 0.14 },
    { id: 'ev_end', side: 'front', pos: [4.0, 0.0], size: [2.0, 2.4], topZ: 0.14 },
    { id: 'ev_tall_mid', side: 'front', pos: [0.2, 0.1], size: [2.4, 2.8], topZ: 0.42 },
    { id: 'ev_off_path', side: 'front', pos: [0.0, 4.2], size: [2.0, 2.0], topZ: 0.95 },
    { id: 'ev_back_side', side: 'back', pos: [0.0, 0.0], size: [3.0, 3.0], topZ: 1.2 },
  ];

  const res = computeConnectionClearanceZ(fromPt, toPt, items, {
    side: 'front',
    excludeIds: new Set(['ev_start', 'ev_end']),
  });
  assert.deepEqual(res.obstacleIds, ['ev_tall_mid']);
  assert.equal(res.maxObstacleZ, 0.42);
  assert.ok(res.clearanceZ > 0.42 + 0.025 && res.clearanceZ < 0.55, `clearanceZ (${res.clearanceZ}) must sit tightly proud of intervening paper topZ (0.42)`);

  // Clear span with no intervening paper keeps baseline clearance above endpoints
  const clearRes = computeConnectionClearanceZ({ x: -4, y: -3.5, z: 0.06 }, { x: 4, y: -3.5, z: 0.06 }, items, {
    side: 'front',
    excludeIds: new Set(['ev_start', 'ev_end']),
  });
  assert.deepEqual(clearRes.obstacleIds, []);
  assert.ok(clearRes.clearanceZ > 0.06 && clearRes.clearanceZ < 0.25);
});

test('compileShotPose & CameraDirector support semantic focus, compare, framing, rack-focus focusDist interpolation, and panoramic-sweep', () => {
  const manifest = {
    board: {
      preset: 'wide',
      zones: [
        { id: 'act1', name: 'Act I', bounds: [-10.5, -4.5, -1.5, 4.5] },
        { id: 'act2', name: 'Act II', bounds: [1.5, -4.5, 10.5, 4.5] },
      ],
    },
    evidence: [
      { id: 'ev_a', side: 'front', pos: [-6.0, 1.0], size: [2.4, 2.8], layer: 0, zone: 'act1', cluster: 'wire' },
      { id: 'ev_b', side: 'front', pos: [-2.8, 0.6], size: [2.2, 2.6], layer: 1, zone: 'act1', cluster: 'wire' },
      { id: 'ev_fg', side: 'front', pos: [-4.2, -1.2], size: [1.8, 1.8], layer: 4, zone: 'act1' },
      { id: 'ev_far', side: 'front', pos: [6.5, -0.5], size: [2.6, 3.0], layer: 1, zone: 'act2' },
    ],
    connections: [],
  };

  // 1. Semantic focus on evidence ID + immutability check
  const focusShot = { id: 's_focus', name: 'Focus A', start: 0, duration: 3, move: 'dolly-in', focus: 'ev_a', framing: 'tight' };
  const snapshot = JSON.stringify(focusShot);
  const compTight = compileShotPose(focusShot, manifest, 16 / 9);
  assert.equal(JSON.stringify(focusShot), snapshot, 'compileShotPose must not mutate input shot');
  assert.equal(compTight.isSemantic, true);
  assert.equal(compTight.framing, 'tight');
  assert.ok(Math.abs(compTight.to.target[0] - (-6.0)) < 0.01);
  assert.ok(Math.abs(compTight.to.target[1] - 1.0) < 0.01);

  // 2. Framing hierarchy: macro < tight < medium < wide in camera Z
  const compMacro = compileShotPose({ ...focusShot, framing: 'macro' }, manifest, 16 / 9);
  const compMed = compileShotPose({ ...focusShot, framing: 'medium' }, manifest, 16 / 9);
  const compWide = compileShotPose({ id: 's_w', name: 'Wide', start: 0, duration: 3, move: 'establishing', focus: 'board', framing: 'wide' }, manifest, 16 / 9);
  assert.ok(compMacro.to.pos[2] < compTight.to.pos[2], `macro Z (${compMacro.to.pos[2]}) < tight Z (${compTight.to.pos[2]})`);
  assert.ok(compTight.to.pos[2] < compMed.to.pos[2], `tight Z (${compTight.to.pos[2]}) < medium Z (${compMed.to.pos[2]})`);
  assert.ok(compMed.to.pos[2] < compWide.to.pos[2], `medium Z (${compMed.to.pos[2]}) < wide Z (${compWide.to.pos[2]})`);

  // 3. Semantic compare two-shot encompassing both ev_a and ev_b
  const compCompare = compileShotPose(
    { id: 's_cmp', name: 'Compare', start: 0, duration: 3, move: 'dolly-in', compare: ['ev_a', 'ev_b'] },
    manifest,
    16 / 9
  );
  assert.equal(compCompare.framing, 'two-shot');
  assert.ok(compCompare.focusPoint[0] > -6.0 && compCompare.focusPoint[0] < -2.8, 'compare center should lie between ev_a and ev_b');

  // 4. Semantic panoramic-sweep across wide board (both 16:9 and 9:16 portrait-native)
  const panShot = { id: 's_pan', name: 'Gallery Sweep', start: 0, duration: 4, move: 'panoramic-sweep', focus: 'board' };
  const pan169 = compileShotPose(panShot, manifest, 16 / 9);
  const pan916 = compileShotPose(panShot, manifest, 9 / 16);
  assert.equal(pan169.framing, 'panoramic');
  assert.ok(pan169.to.pos[0] - pan169.from.pos[0] > 3.0, '16:9 panoramic-sweep should glide horizontally across wide board');
  assert.ok(pan916.to.pos[0] - pan916.from.pos[0] > 3.0, '9:16 panoramic-sweep should glide horizontally across wide board');
  assert.ok(
    pan916.from.pos[2] <= computeMaxPortraitZ(12, 34, 1.15) && pan916.to.pos[2] <= computeMaxPortraitZ(12, 34, 1.15),
    '9:16 panoramic-sweep Z must stay <= computeMaxPortraitZ'
  );

  // 5. Rack-focus focusDist interpolation from foregroundId -> background focus
  const rackShots = [
    {
      id: 's_rack',
      name: 'Rack Focus',
      start: 0,
      duration: 4.0,
      move: 'rack-focus',
      from: { pos: [-4.2, -1.2, 5.0], target: [6.5, -0.5, 0] },
      to: { pos: [-4.2, -1.2, 5.0], target: [6.5, -0.5, 0] },
      foregroundId: 'ev_fg',
      focus: 'ev_far',
      rackFocusAt: 1.2,
      rackFocusDur: 1.2,
      transition: 'smooth',
    },
  ];
  const dir = new CameraDirector(rackShots, { evidenceMap: manifest.evidence, board: manifest.board });
  const preRack = dir.evaluate(0.5, { aspect: 16 / 9 });
  const midRack = dir.evaluate(1.8, { aspect: 16 / 9 });
  const postRack = dir.evaluate(3.2, { aspect: 16 / 9 });
  assert.ok(
    preRack.focusDist < midRack.focusDist && midRack.focusDist < postRack.focusDist,
    `rack-focus focusDist should smoothly transition from near fg (${preRack.focusDist.toFixed(2)}) -> mid (${midRack.focusDist.toFixed(2)}) -> far bg (${postRack.focusDist.toFixed(2)})`
  );
  assert.ok(postRack.focusDist - preRack.focusDist > 3.0, 'rack-focus should span significant focal depth');
});

test('buildRoomIR, applyRoomReverb & all 4 new v3 extended foley kinds (page_flip, string_cut, unpin_pull, cassette_click)', () => {
  // 1. buildRoomIR deterministic stereo IR with 9 early reflections & decaying tail
  const irA = buildRoomIR(48000, { seed: 407, rt60: 0.32 });
  const irB = buildRoomIR(48000, { seed: 407, rt60: 0.32 });
  assert.equal(irA.sampleRate, 48000);
  assert.equal(irA.earlyReflections.length, 9);
  assert.ok(irA.irL instanceof Float32Array && irA.irR instanceof Float32Array);
  assert.equal(irA.irL.length, irA.length);
  assert.deepEqual(irA.irL, irB.irL, 'buildRoomIR must be deterministic');
  assert.deepEqual(irA.irR, irB.irR, 'buildRoomIR must be deterministic');

  const stIrL = statsFloat32(irA.irL);
  const stIrR = statsFloat32(irA.irR);
  assert.ok(stIrL.maxAbs > 0.01 && stIrR.maxAbs > 0.01);

  // Verify L/R stereo decorrelation & decay from early reflections (first 50ms) to late tail (last 50ms)
  let lrDiff = 0;
  for (let i = 0; i < irA.length; i++) lrDiff += Math.abs(irA.irL[i] - irA.irR[i]);
  assert.ok(lrDiff / irA.length > 1e-4, 'room IR L and R should be stereo-decorrelated');
  const earlyRms = statsFloat32(irA.irL.subarray(0, 2400)).rms;
  const lateRms = statsFloat32(irA.irL.subarray(irA.length - 2400)).rms;
  assert.ok(earlyRms > lateRms * 5, `room IR should decay cleanly (earlyRms=${earlyRms}, lateRms=${lateRms})`);

  // 2. applyRoomReverb impulse response convolution (dry+wet, wet=0 bypass, wetOnly)
  const n = 24000;
  const impL = new Float32Array(n);
  const impR = new Float32Array(n);
  impL[100] = 0.8;
  impR[100] = 0.4;

  const [dryBypassL, dryBypassR] = applyRoomReverb(impL, impR, 48000, 0, { ir: irA });
  assert.deepEqual(dryBypassL, impL);
  assert.deepEqual(dryBypassR, impR);

  const [revL, revR] = applyRoomReverb(impL, impR, 48000, 0.28, { ir: irA });
  const revLStats = statsFloat32(revL);
  const revRStats = statsFloat32(revR);
  assert.ok(revLStats.maxAbs > 0.4 && revRStats.maxAbs > 0.2);
  const tailWindowRms = statsFloat32(revL.subarray(400, 9600)).rms;
  assert.ok(tailWindowRms > 1e-4, `applyRoomReverb must produce audible reverb tail after impulse (rms=${tailWindowRms})`);

  const [wetOnlyL, wetOnlyR] = applyRoomReverb(impL, impR, 48000, 1.0, { ir: irA, wetOnly: true });
  assert.ok(Math.abs(wetOnlyL[100]) < 1e-5, 'wetOnly impulse should have no direct dry spike before first early reflection');
  assert.ok(statsFloat32(wetOnlyL.subarray(200, 9600)).rms > 1e-4);
  assert.ok(statsFloat32(wetOnlyR.subarray(200, 9600)).rms > 1e-4);

  // 3. All 4 new v3 extended foley kinds + aliases render distinct, finite, unclipped audio
  const v3Foley = ['page_flip', 'string_cut', 'unpin_pull', 'cassette_click'];
  assert.equal(normalizeFoleyKind('dossier_flip'), 'page_flip');
  assert.equal(normalizeFoleyKind('cord_cut'), 'string_cut');
  assert.equal(normalizeFoleyKind('pin_pull'), 'unpin_pull');
  assert.equal(normalizeFoleyKind('tape_deck'), 'cassette_click');

  const sigs = new Set();
  for (let i = 0; i < v3Foley.length; i++) {
    const kind = v3Foley[i];
    assert.ok(EXTENDED_FOLEY_KINDS.includes(kind), `EXTENDED_FOLEY_KINDS missing ${kind}`);
    const raw = synthFoley(kind, { seed: 407 + i, sr: 48000 });
    assert.ok(raw.buf instanceof Float32Array && raw.buf.length > 4800);
    const rawStats = statsFloat32(raw.buf);
    assert.ok(rawStats.maxAbs > 0.2 && rawStats.maxAbs <= 1.0, `${kind} synthFoley peak out of range: ${rawStats.maxAbs}`);

    const rendered = renderFoleyOffline(
      [{ t: 0.05, kind, x: -3 + i * 2, distance: 2.0, gain: 0.9, seed: 700 + i }],
      0.9,
      { sampleRate: 48000, seed: 407 }
    );
    const sL = statsFloat32(rendered.getChannelData(0));
    const sR = statsFloat32(rendered.getChannelData(1));
    assert.ok(sL.maxAbs > 0.02 && sL.maxAbs <= 1.0, `${kind} L peak out of range: ${sL.maxAbs}`);
    assert.ok(sR.maxAbs > 0.02 && sR.maxAbs <= 1.0, `${kind} R peak out of range: ${sR.maxAbs}`);
    sigs.add(`${raw.buf.length}:${rawStats.rms.toFixed(4)}`);
  }
  assert.equal(sigs.size, 4, 'all 4 v3 extended foley kinds should have distinct acoustic signatures');
});

test('v3.1 computeFlushEvidenceZ keeps non-overlapping items flush (<0.015) and multi-board boards[] offsets work', () => {
  const spread = [];
  for (let i = 0; i < 20; i++) {
    const col = i % 5;
    const row = Math.floor(i / 5);
    spread.push({
      id: `sp_${i}`,
      type: i === 3 ? 'evidence_bag' : 'polaroid',
      side: 'front',
      pos: [-10 + col * 5, 4 - row * 3],
      size: [1.8, 2.0],
      enterAt: i * 0.5,
      layer: 0,
    });
  }
  spread.push({
    id: 'sp_overlap',
    type: 'sticky_note',
    side: 'front',
    pos: [-10 + 3 * 5 + 0.3, 4 - 0.2],
    size: [1.5, 1.5],
    enterAt: 12.0,
    layer: 1,
  });

  const zMap = computeFlushEvidenceZ(spread);
  for (let i = 0; i < 20; i++) {
    const z = zMap.get(`sp_${i}`);
    assert.ok(z >= 0.008 && z < 0.015, `non-overlapping item sp_${i} must stay flush on cork, got z=${z}`);
  }
  const bagZ = zMap.get('sp_3');
  const overlapZ = zMap.get('sp_overlap');
  assert.ok(overlapZ > bagZ + 0.05 && overlapZ < 0.16, `overlapping item must sit cleanly right on top of bag: bagZ=${bagZ}, overlapZ=${overlapZ}`);

  const multi = makeBaseManifest();
  multi.boards = [
    { id: 'b_timeline', title: 'TIMELINE', preset: 'standard', surface: 'fine-cork' },
    { id: 'b_suspects', title: 'SUSPECTS', preset: 'standard', surface: 'dark-felt' },
    { id: 'b_finance', title: 'FINANCE', preset: 'compact', surface: 'slate-board' },
  ];
  const v = validateCaseManifest(multi);
  assert.equal(v.ok, true, `multi-board manifest should validate: ${v.errors.join('; ')}`);
  const norm = normalizeCaseManifest(multi);
  assert.equal(norm.boards.length, 3);
  const offsets = resolveMultiBoardOffsets(norm.boards);
  assert.equal(offsets.length, 3);
  assert.ok(offsets[0].offset[0] < offsets[1].offset[0] && offsets[1].offset[0] < offsets[2].offset[0], 'boards must lay out strictly left-to-right');
  assert.ok(offsets[1].offset[0] - offsets[0].offset[0] >= 17.5, 'adjacent boards must maintain walnut-frame spacing');
});

console.log(`\nSummary: ${passed} passed, ${failed} failed (total ${passed + failed})`);
if (failed > 0) process.exit(1);
