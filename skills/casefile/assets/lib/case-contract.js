/**
 * CaseFile v2.0 Contract Module (Engine-Free ES Module)
 * Single source of truth for constants, defaults, safe areas, manifest
 * validation/normalization, and audio cue sheet validation.
 *
 * 100% backward-compatible with CaseFile v1 manifests.
 * Compatible with both browser ESM and Node.js ESM without external dependencies.
 */

export const BOARD_SURFACES = Object.freeze([
  'fine-cork',
  'dark-felt',
  'slate-board',
]);

export const BOARD_PRESETS = Object.freeze({
  compact: Object.freeze({ width: 12, height: 8 }),
  standard: Object.freeze({ width: 16, height: 10 }),
  wide: Object.freeze({ width: 24, height: 12 }),
  'mega-wall': Object.freeze({ width: 34, height: 14 }),
});

export const BOARD_PRESET_NAMES = Object.freeze(Object.keys(BOARD_PRESETS));

export const LAYOUT_RELATIONS = Object.freeze([
  'below',
  'above',
  'left',
  'right',
  'near',
  'overlap',
]);

export const SHOT_FRAMINGS = Object.freeze([
  'macro',
  'tight',
  'medium',
  'two-shot',
  'cluster',
  'wide',
  'panoramic',
]);

export const PORTRAIT_MODES = Object.freeze([
  'auto',
  'pan-strip',
  'fill-height',
  'vertical-board',
]);

export const CONNECTION_STYLES = Object.freeze([
  'solid',
  'conflict',
  'dashed',
]);

export const ENTITY_KINDS = Object.freeze([
  'person',
  'organization',
  'location',
  'account',
  'event',
  'artifact',
]);

export const BOARD_DEFAULTS = Object.freeze({
  width: 16,
  height: 10,
  surface: 'fine-cork',
  preset: 'standard',
  corkSeed: 42,
  autoSize: false,
  doubleSided: false,
  trackLamps: null,
  portraitMode: 'auto',
  flipDuration: 1.4,
  fps: 30,
  aspect: '16:9',
  seed: 407,
  mood: 'noir-tungsten',
  musicProfile: 'noir-investigation',
  quality: 'normal',
  codec: 'h264',
  narrationMode: 'silent',
  roomTone: 'lamp_hum',
});

export const CONNECTION_DEFAULTS = Object.freeze({
  color: '#a8161a',
  material: 'yarn',
  style: 'solid',
  side: 'front',
  sag: 0.18,
  thickness: 0.022,
  zLift: 0.04,
  pin2Bounce: false,
});

export const SHOT_DEFAULTS = Object.freeze({
  fov: 34,
  rollDeg: 0,
  aperture: 1.0,
  transition: 'smooth',
  easing: 'quintic',
  side: 'front',
  portraitMode: 'auto',
});

export const MOOD_NAMES = Object.freeze([
  'noir-tungsten',
  'cold-case',
  'amber-archive',
  'night-raid',
]);

export const MUSIC_PROFILES = Object.freeze([
  'noir-investigation',
  'horror-dread',
  'mystery-curiosity',
  'thriller-urgent',
  'somber-tragic',
  'uplifting-resolution',
  'historical-archival',
]);

export const QUALITY_PROFILES = Object.freeze([
  'low',
  'normal',
  'high',
]);

export const VIDEO_CODECS = Object.freeze([
  'h264',
  'h265',
]);

export const BOARD_SIDES = Object.freeze([
  'front',
  'back',
]);

export const SHOT_MOVES = Object.freeze([
  'establishing',
  'dolly-in',
  'string-track',
  'whip-pan',
  'dutch-glide',
  'orbit-inspect',
  'pullback-reveal',
  'chronological-pan',
  'snap-zoom',
  'over-pin-orbit',
  'board-flip-follow',
  'rack-focus',
  'panoramic-sweep',
]);

export const EVIDENCE_TYPES = Object.freeze([
  'manila_folder',
  'typed_document',
  'newspaper_clipping',
  'polaroid',
  'sticky_note',
  'mystery_card',
  'map_schematic',
  'evidence_bag',
  'receipt',
  'tape_strip',
  'call_log',
  'chat_printout',
  'bank_statement',
  'id_card',
  'audio_cassette',
  'contradiction_card',
  'folded_route_map',
  'multi_page_dossier',
  'cutout_prop',
]);

export const EVIDENCE_MASS_DEFAULTS = Object.freeze({
  manila_folder: 1.8,
  multi_page_dossier: 1.65,
  evidence_bag: 1.4,
  audio_cassette: 1.15,
  polaroid: 0.9,
  cutout_prop: 0.75,
  contradiction_card: 0.72,
  folded_route_map: 0.68,
  map_schematic: 0.65,
  id_card: 0.6,
  mystery_card: 0.55,
  newspaper_clipping: 0.5,
  typed_document: 0.45,
  bank_statement: 0.42,
  call_log: 0.4,
  chat_printout: 0.35,
  receipt: 0.2,
  sticky_note: 0.18,
  tape_strip: 0.12,
});

export const ASPECT_RATIOS = Object.freeze(['16:9', '9:16', '1:1', '4:5']);
export const NARRATION_MODES = Object.freeze(['silent', 'tts', 'external']);
export const ROOM_TONES = Object.freeze([
  'lamp_hum',
  'tape_hiss',
  'night_office',
  'distant_rain',
  'clock_tick',
  'none',
]);

export const PIN_COLORS = Object.freeze([
  'crimson',
  'brass',
  'black',
  'ivory',
  'yellow',
  'red',
  'blue',
  'green',
  'white',
]);

export const FASTENERS = Object.freeze([
  'pushpin',
  'masking_tape',
  'paperclip',
  'staple',
]);

export const BAG_PROPS = Object.freeze([
  'brass_key',
  'shell_casing',
  'receipt',
  'microfilm',
  'watch',
  'usb_drive',
]);

export const POSTIT_COLORS = Object.freeze([
  'yellow',
  'pink',
  'red',
  'blue',
  'green',
  'orange',
]);

export const ANNOTATION_TYPES = Object.freeze([
  'highlighter',
  'grease_pencil',
  'black_marker',
  'pen',
  'stamp',
]);

export const ANNOTATION_SHAPES = Object.freeze([
  'highlight',
  'circle',
  'cross',
  'arrow',
  'question',
  'redact',
  'strikeout',
  'underline',
  'bracket',
  'margin_note',
  'stamp',
]);

export const ENTER_STYLES = Object.freeze([
  'pin_slam',
  'folder_open',
  'slide_in',
]);

export const PHOTO_STYLES = Object.freeze([
  'polaroid',
  'newsprint_halftone',
  'surveillance',
  'archival_gloss',
]);

export const PHOTO_PRESETS = Object.freeze([
  'crime_scene',
  'suspect_male',
  'suspect_female',
  'suspect_elder',
  'depot_night',
  'freight_yard',
  'surveillance_still',
  'noir_silhouette',
  'shadow_profile',
  'cctv_corridor',
]);

export const CONNECTION_MATERIALS = Object.freeze([
  'yarn',
  'rubber_band',
  'twine',
  'chain',
]);

export const CONNECTION_NAMED_COLORS = Object.freeze({
  red: '#a8161a',
  white: '#d8d4c8',
  yellow: '#c9a227',
  blue: '#274c77',
  black: '#1f1d1b',
  tan: '#b69770',
  silver: '#9ea4aa',
});

export const CONNECTION_COLOR_NAMES = Object.freeze(Object.keys(CONNECTION_NAMED_COLORS));

export const SHOT_TRANSITIONS = Object.freeze(['cut', 'smooth']);
export const SHOT_EASINGS = Object.freeze(['quintic', 'easeInOut', 'linear']);
export const TITLE_STYLES = Object.freeze([
  'chapter',
  'lower_third',
  'date_stamp',
  'final_card',
]);

export const AUDIO_CUE_TYPES = Object.freeze([
  'tension',
  'riser',
  'silence_drop',
  'reveal_hit',
  'archive_clip',
  'music_profile',
]);

export const DIEGETIC_FX = Object.freeze([
  'telephone',
  'cassette',
  'police_radio',
]);

export const MEDIA_SOURCES = Object.freeze(['local', 'ai', 'procedural']);

/**
 * 30 organic detective-board foley classes (13 v1 core + 17 v2 physical/material classes).
 */
export const FOLEY_KINDS = Object.freeze([
  'pin_tack',
  'folder_open',
  'folder_slide',
  'paper_slap',
  'paper_rustle',
  'highlighter',
  'wax_pencil',
  'stamp_thump',
  'string_stretch',
  'string_twang',
  'shutter_click',
  'typewriter_key',
  'camera_whoosh',
  'pin_bounce',
  'pin_wrap',
  'tape_rip',
  'tape_press',
  'paperclip_snap',
  'staple_click',
  'plastic_bag_crinkle',
  'metal_clink',
  'receipt_flutter',
  'rubber_band_snap',
  'twine_pull',
  'chain_rattle',
  'marker_stroke',
  'pen_scratch',
  'board_flip',
  'board_latch',
  'lens_snap',
]);

/**
 * Normalized safe-area insets (0..1 of frame) for titles, lower-thirds, and subtitles.
 */
export const SAFE_AREAS = Object.freeze({
  '16:9': Object.freeze({
    top: 0.06,
    bottom: 0.08,
    left: 0.06,
    right: 0.06,
    subtitleMaxWidth: 0.78,
    subtitleBottom: 0.075,
  }),
  '9:16': Object.freeze({
    top: 0.15,
    bottom: 0.35,
    left: 0.111,
    right: 0.178,
    subtitleMaxWidth: 0.68,
    subtitleBottom: 0.365,
  }),
  '1:1': Object.freeze({
    top: 0.08,
    bottom: 0.1,
    left: 0.07,
    right: 0.07,
    subtitleMaxWidth: 0.82,
    subtitleBottom: 0.09,
  }),
  '4:5': Object.freeze({
    top: 0.08,
    bottom: 0.12,
    left: 0.07,
    right: 0.07,
    subtitleMaxWidth: 0.82,
    subtitleBottom: 0.11,
  }),
});

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function isVec(v, len, positiveOnly = false) {
  if (!Array.isArray(v) || v.length !== len) return false;
  return v.every((n) => isFiniteNumber(n) && (!positiveOnly || n > 0));
}

function isValidConnectionColor(v) {
  if (typeof v !== 'string') return false;
  const trimmed = v.trim();
  if (HEX_COLOR_RE.test(trimmed)) return true;
  return Object.prototype.hasOwnProperty.call(CONNECTION_NAMED_COLORS, trimmed.toLowerCase());
}

/**
 * Resolves a hex string or named connection color to a realistic hex string.
 * @param {string | undefined | null} color
 * @returns {string}
 */
export function resolveConnectionColor(color) {
  if (typeof color !== 'string') return CONNECTION_DEFAULTS.color;
  const trimmed = color.trim();
  if (HEX_COLOR_RE.test(trimmed)) return trimmed;
  const key = trimmed.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(CONNECTION_NAMED_COLORS, key)) {
    return CONNECTION_NAMED_COLORS[key];
  }
  return CONNECTION_DEFAULTS.color;
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function cloneJson(v) {
  if (Array.isArray(v)) return v.map(cloneJson);
  if (isPlainObject(v)) {
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      out[k] = cloneJson(val);
    }
    return out;
  }
  return v;
}

/**
 * Validates a CaseFile case.json manifest against the locked v2.0 contract
 * (100% backward-compatible with v1 manifests).
 * @param {unknown} manifest
 * @returns {{ ok: boolean, errors: string[], warnings: string[] }}
 */
export function validateCaseManifest(manifest) {
  const errors = [];
  const warnings = [];

  if (!isPlainObject(manifest)) {
    return { ok: false, errors: ['Manifest must be a plain JSON object.'], warnings };
  }

  // 1. meta
  const meta = manifest.meta;
  if (!isPlainObject(meta)) {
    errors.push('meta must be an object.');
  } else {
    if (!isNonEmptyString(meta.id)) {
      errors.push('meta.id must be a non-empty string.');
    } else if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(meta.id)) {
      errors.push('meta.id must start with an alphanumeric character and contain only letters, digits, "-" or "_".');
    }
    if (!isNonEmptyString(meta.title)) {
      errors.push('meta.title must be a non-empty string.');
    }
    if (meta.subtitle !== undefined && typeof meta.subtitle !== 'string') {
      errors.push('meta.subtitle must be a string when provided.');
    }
    if (!MOOD_NAMES.includes(meta.mood)) {
      errors.push(`meta.mood must be one of: ${MOOD_NAMES.join(', ')}.`);
    }
    if (meta.musicProfile !== undefined && !MUSIC_PROFILES.includes(meta.musicProfile)) {
      errors.push(`meta.musicProfile must be one of: ${MUSIC_PROFILES.join(', ')}.`);
    }
    if (meta.quality !== undefined && !QUALITY_PROFILES.includes(meta.quality)) {
      errors.push(`meta.quality must be one of: ${QUALITY_PROFILES.join(', ')}.`);
    }
    if (meta.codec !== undefined && !VIDEO_CODECS.includes(meta.codec)) {
      errors.push(`meta.codec must be one of: ${VIDEO_CODECS.join(', ')}.`);
    }
    if (!isFiniteNumber(meta.duration) || meta.duration <= 0) {
      errors.push('meta.duration must be a positive number.');
    }
    if (meta.fps !== undefined && (!Number.isInteger(meta.fps) || meta.fps < 1 || meta.fps > 240)) {
      errors.push('meta.fps must be an integer between 1 and 240.');
    }
    if (meta.aspect !== undefined && !ASPECT_RATIOS.includes(meta.aspect)) {
      errors.push(`meta.aspect must be one of: ${ASPECT_RATIOS.join(', ')}.`);
    }
    if (meta.narrationMode !== undefined && !NARRATION_MODES.includes(meta.narrationMode)) {
      errors.push(`meta.narrationMode must be one of: ${NARRATION_MODES.join(', ')}.`);
    }
    if (meta.roomTone !== undefined && !ROOM_TONES.includes(meta.roomTone)) {
      errors.push(`meta.roomTone must be one of: ${ROOM_TONES.join(', ')}.`);
    }
    if (meta.externalMusic !== undefined && meta.externalMusic !== null && typeof meta.externalMusic !== 'string') {
      errors.push('meta.externalMusic must be null or a string path.');
    }
    if (meta.externalVoiceover !== undefined && meta.externalVoiceover !== null && typeof meta.externalVoiceover !== 'string') {
      errors.push('meta.externalVoiceover must be null or a string path.');
    }
    if (meta.narrationMode === 'external' && !isNonEmptyString(meta.externalVoiceover)) {
      warnings.push('meta.narrationMode is "external" but meta.externalVoiceover is empty or null.');
    }
    if (meta.seed !== undefined && !Number.isInteger(meta.seed)) {
      errors.push('meta.seed must be an integer.');
    }
  }

  const duration = isPlainObject(meta) && isFiniteNumber(meta.duration) ? meta.duration : null;

  // 2. board
  const board = manifest.board;
  let boardWidth = BOARD_DEFAULTS.width;
  let boardHeight = BOARD_DEFAULTS.height;
  let boardAutoSize = false;
  let boardDoubleSided = false;
  if (!isPlainObject(board)) {
    errors.push('board must be an object.');
  } else {
    if (board.preset !== undefined) {
      if (!BOARD_PRESET_NAMES.includes(board.preset)) {
        errors.push(`board.preset must be one of: ${BOARD_PRESET_NAMES.join(', ')}.`);
      } else {
        if (board.width === undefined) boardWidth = BOARD_PRESETS[board.preset].width;
        if (board.height === undefined) boardHeight = BOARD_PRESETS[board.preset].height;
      }
    }
    if (board.surface !== undefined && !BOARD_SURFACES.includes(board.surface)) {
      errors.push(`board.surface must be one of: ${BOARD_SURFACES.join(', ')}.`);
    }
    if (board.trackLamps !== undefined && board.trackLamps !== null) {
      const okBool = typeof board.trackLamps === 'boolean';
      const okInt = Number.isInteger(board.trackLamps) && board.trackLamps >= 1 && board.trackLamps <= 5;
      const okArr = Array.isArray(board.trackLamps) && board.trackLamps.every((p) => isVec(p, 3));
      if (!okBool && !okInt && !okArr) {
        errors.push('board.trackLamps must be a boolean, integer 1..5, array of [x,y,z] positions, or null.');
      }
    }
    if (board.portraitMode !== undefined && !PORTRAIT_MODES.includes(board.portraitMode)) {
      errors.push(`board.portraitMode must be one of: ${PORTRAIT_MODES.join(', ')}.`);
    }
    if (board.width !== undefined) {
      if (!isFiniteNumber(board.width) || board.width <= 0) {
        errors.push('board.width must be a positive number.');
      } else {
        boardWidth = board.width;
      }
    }
    if (board.height !== undefined) {
      if (!isFiniteNumber(board.height) || board.height <= 0) {
        errors.push('board.height must be a positive number.');
      } else {
        boardHeight = board.height;
      }
    }
    if (board.corkSeed !== undefined && !Number.isInteger(board.corkSeed)) {
      errors.push('board.corkSeed must be an integer.');
    }
    if (board.autoSize !== undefined) {
      if (typeof board.autoSize !== 'boolean') {
        errors.push('board.autoSize must be a boolean.');
      } else {
        boardAutoSize = board.autoSize;
      }
    }
    if (board.doubleSided !== undefined) {
      if (typeof board.doubleSided !== 'boolean') {
        errors.push('board.doubleSided must be a boolean.');
      } else {
        boardDoubleSided = board.doubleSided;
      }
    }
    if (board.zones !== undefined) {
      if (!Array.isArray(board.zones)) {
        errors.push('board.zones must be an array when provided.');
      } else {
        board.zones.forEach((zone, idx) => {
          const prefix = `board.zones[${idx}]`;
          if (!isPlainObject(zone)) {
            errors.push(`${prefix} must be an object.`);
            return;
          }
          if (!isNonEmptyString(zone.name)) {
            errors.push(`${prefix}.name must be a non-empty string.`);
          }
          if (!isVec(zone.bounds, 4)) {
            errors.push(`${prefix}.bounds must be a [x0, y0, x1, y1] array of 4 finite numbers.`);
          } else if (zone.bounds[2] <= zone.bounds[0] || zone.bounds[3] <= zone.bounds[1]) {
            errors.push(`${prefix}.bounds must satisfy x1 > x0 and y1 > y0.`);
          }
        });
      }
    }
    if (board.flips !== undefined) {
      if (!Array.isArray(board.flips)) {
        errors.push('board.flips must be an array when provided.');
      } else {
        const flipIds = new Set();
        if (board.flips.length > 0 && !boardDoubleSided) {
          warnings.push('board.flips is non-empty while board.doubleSided is false.');
        }
        board.flips.forEach((flip, idx) => {
          const prefix = `board.flips[${idx}]`;
          if (!isPlainObject(flip)) {
            errors.push(`${prefix} must be an object.`);
            return;
          }
          if (!isNonEmptyString(flip.id)) {
            errors.push(`${prefix}.id must be a non-empty string.`);
          } else if (flipIds.has(flip.id)) {
            errors.push(`${prefix}.id "${flip.id}" is duplicated.`);
          } else {
            flipIds.add(flip.id);
          }
          if (!isFiniteNumber(flip.t) || flip.t < 0) {
            errors.push(`${prefix}.t must be a number >= 0.`);
          } else if (duration !== null && flip.t > duration) {
            warnings.push(`${prefix}.t (${flip.t}s) exceeds meta.duration (${duration}s).`);
          }
          if (flip.duration !== undefined && (!isFiniteNumber(flip.duration) || flip.duration <= 0)) {
            errors.push(`${prefix}.duration must be a positive number.`);
          }
          if (!BOARD_SIDES.includes(flip.toSide)) {
            errors.push(`${prefix}.toSide must be one of: ${BOARD_SIDES.join(', ')}.`);
          }
        });
      }
    }
  }

  const boardIds = new Set();
  if (manifest.boards !== undefined) {
    if (!Array.isArray(manifest.boards) || manifest.boards.length === 0) {
      errors.push('boards must be a non-empty array when provided.');
    } else {
      manifest.boards.forEach((b, idx) => {
        const prefix = `boards[${idx}]`;
        if (!isPlainObject(b)) {
          errors.push(`${prefix} must be an object.`);
          return;
        }
        if (!isNonEmptyString(b.id)) {
          errors.push(`${prefix}.id must be a non-empty string.`);
        } else if (boardIds.has(b.id)) {
          errors.push(`${prefix}.id "${b.id}" is duplicated.`);
        } else {
          boardIds.add(b.id);
        }
        if (b.preset !== undefined && !BOARD_PRESET_NAMES.includes(b.preset)) {
          errors.push(`${prefix}.preset must be one of: ${BOARD_PRESET_NAMES.join(', ')}.`);
        }
        if (b.surface !== undefined && !BOARD_SURFACES.includes(b.surface)) {
          errors.push(`${prefix}.surface must be one of: ${BOARD_SURFACES.join(', ')}.`);
        }
        if (b.offset !== undefined && b.offset !== null && !isVec(b.offset, 3)) {
          errors.push(`${prefix}.offset must be a [x, y, z] number triple or null.`);
        }
      });
    }
  }

  // 3. evidence
  const evidenceIds = new Set();
  const evidenceSides = new Map();
  if (!Array.isArray(manifest.evidence)) {
    errors.push('evidence must be an array.');
  } else {
    manifest.evidence.forEach((ev, idx) => {
      const prefix = `evidence[${idx}]`;
      if (!isPlainObject(ev)) {
        errors.push(`${prefix} must be an object.`);
        return;
      }
      if (!isNonEmptyString(ev.id)) {
        errors.push(`${prefix}.id must be a non-empty string.`);
      } else if (evidenceIds.has(ev.id)) {
        errors.push(`${prefix}.id "${ev.id}" is duplicated.`);
      } else {
        evidenceIds.add(ev.id);
        evidenceSides.set(ev.id, BOARD_SIDES.includes(ev.side) ? ev.side : 'front');
      }
      if (!EVIDENCE_TYPES.includes(ev.type)) {
        errors.push(`${prefix}.type must be one of: ${EVIDENCE_TYPES.join(', ')}.`);
      }
      if (ev.side !== undefined && !BOARD_SIDES.includes(ev.side)) {
        errors.push(`${prefix}.side must be one of: ${BOARD_SIDES.join(', ')}.`);
      }
      if (ev.behind !== undefined && typeof ev.behind !== 'boolean') {
        errors.push(`${prefix}.behind must be a boolean.`);
      }
      if (ev.mass !== undefined && ev.mass !== null) {
        if (!isFiniteNumber(ev.mass) || ev.mass < 0.1 || ev.mass > 3.0) {
          errors.push(`${prefix}.mass must be a number between 0.1 and 3.0 (or null).`);
        }
      }
      const hasLayoutHint = Boolean(ev.zone || ev.cluster || ev.attachTo);
      if (ev.pos !== undefined && ev.pos !== null) {
        if (!isVec(ev.pos, 2)) {
          errors.push(`${prefix}.pos must be a [x, y] number pair (or omitted/null when using semantic layout hints).`);
        } else if (!boardAutoSize) {
          const halfW = boardWidth / 2;
          const halfH = boardHeight / 2;
          if (Math.abs(ev.pos[0]) > halfW || Math.abs(ev.pos[1]) > halfH) {
            warnings.push(`${prefix}.pos [${ev.pos[0]}, ${ev.pos[1]}] lies outside board bounds [-${halfW}, ${halfW}] x [-${halfH}, ${halfH}].`);
          }
        }
      } else if (!hasLayoutHint) {
        errors.push(`${prefix}.pos must be a [x, y] number pair unless zone/cluster/attachTo layout hints are provided.`);
      }
      if (ev.relation !== undefined && ev.relation !== null && !LAYOUT_RELATIONS.includes(ev.relation)) {
        errors.push(`${prefix}.relation must be one of: ${LAYOUT_RELATIONS.join(', ')}.`);
      }
      if (ev.entityIds !== undefined && (!Array.isArray(ev.entityIds) || !ev.entityIds.every(isNonEmptyString))) {
        errors.push(`${prefix}.entityIds must be an array of non-empty strings.`);
      }
      for (const lcKey of ['unpinAt', 'exitAt']) {
        if (ev[lcKey] !== undefined && ev[lcKey] !== null && (!isFiniteNumber(ev[lcKey]) || ev[lcKey] < 0)) {
          errors.push(`${prefix}.${lcKey} must be a number >= 0 or null.`);
        }
      }
      if (ev.replaceWith !== undefined && ev.replaceWith !== null && !isNonEmptyString(ev.replaceWith)) {
        errors.push(`${prefix}.replaceWith must be a non-empty string or null.`);
      }
      if (ev.pageFlipAt !== undefined && ev.pageFlipAt !== null) {
        if (!Array.isArray(ev.pageFlipAt) || !ev.pageFlipAt.every((n) => isFiniteNumber(n) && n >= 0)) {
          errors.push(`${prefix}.pageFlipAt must be an array of numbers >= 0.`);
        }
      }
      if (ev.rotDeg !== undefined && !isFiniteNumber(ev.rotDeg)) {
        errors.push(`${prefix}.rotDeg must be a finite number.`);
      }
      if (!isVec(ev.size, 2, true)) {
        errors.push(`${prefix}.size must be a [w, h] pair of positive numbers.`);
      }
      if (ev.layer !== undefined && (!Number.isInteger(ev.layer) || ev.layer < 0 || ev.layer > 5)) {
        errors.push(`${prefix}.layer must be an integer between 0 and 5.`);
      }
      if (ev.pinColor !== undefined && !PIN_COLORS.includes(ev.pinColor)) {
        errors.push(`${prefix}.pinColor must be one of: ${PIN_COLORS.join(', ')}.`);
      }
      if (ev.pinBounce !== undefined && typeof ev.pinBounce !== 'boolean') {
        errors.push(`${prefix}.pinBounce must be a boolean.`);
      }
      if (ev.fastener !== undefined && !FASTENERS.includes(ev.fastener)) {
        errors.push(`${prefix}.fastener must be one of: ${FASTENERS.join(', ')}.`);
      }
      if (ev.bagProp !== undefined && ev.bagProp !== null && !BAG_PROPS.includes(ev.bagProp)) {
        errors.push(`${prefix}.bagProp must be null or one of: ${BAG_PROPS.join(', ')}.`);
      }
      if (ev.postitColor !== undefined && ev.postitColor !== null && !POSTIT_COLORS.includes(ev.postitColor)) {
        errors.push(`${prefix}.postitColor must be null or one of: ${POSTIT_COLORS.join(', ')}.`);
      }
      if (!isFiniteNumber(ev.enterAt) || ev.enterAt < 0) {
        errors.push(`${prefix}.enterAt must be a number >= 0.`);
      } else if (duration !== null && ev.enterAt > duration) {
        warnings.push(`${prefix}.enterAt (${ev.enterAt}s) exceeds meta.duration (${duration}s).`);
      }
      if (ev.enterStyle !== undefined && !ENTER_STYLES.includes(ev.enterStyle)) {
        errors.push(`${prefix}.enterStyle must be one of: ${ENTER_STYLES.join(', ')}.`);
      }
      for (const optTimeKey of ['openAt', 'highlightAt', 'circleAt', 'stampAt']) {
        if (ev[optTimeKey] !== undefined && ev[optTimeKey] !== null && (!isFiniteNumber(ev[optTimeKey]) || ev[optTimeKey] < 0)) {
          errors.push(`${prefix}.${optTimeKey} must be a number >= 0 or null.`);
        }
      }
      for (const optDurKey of ['highlightDur', 'circleDur']) {
        if (ev[optDurKey] !== undefined && ev[optDurKey] !== null && (!isFiniteNumber(ev[optDurKey]) || ev[optDurKey] <= 0)) {
          errors.push(`${prefix}.${optDurKey} must be a positive number or null.`);
        }
      }
      if (ev.stampText !== undefined && ev.stampText !== null && typeof ev.stampText !== 'string') {
        errors.push(`${prefix}.stampText must be a string or null.`);
      }
      if (ev.wear !== undefined && ev.wear !== null) {
        if (!isPlainObject(ev.wear)) {
          errors.push(`${prefix}.wear must be an object or null.`);
        } else {
          for (const unitKey of ['crinkle', 'dogEar', 'stains']) {
            if (ev.wear[unitKey] !== undefined && (!isFiniteNumber(ev.wear[unitKey]) || ev.wear[unitKey] < 0 || ev.wear[unitKey] > 1)) {
              errors.push(`${prefix}.wear.${unitKey} must be a number in [0, 1].`);
            }
          }
          if (ev.wear.stapleMarks !== undefined && typeof ev.wear.stapleMarks !== 'boolean') {
            errors.push(`${prefix}.wear.stapleMarks must be a boolean.`);
          }
          if (ev.wear.creaseCount !== undefined && (!Number.isInteger(ev.wear.creaseCount) || ev.wear.creaseCount < 0 || ev.wear.creaseCount > 3)) {
            errors.push(`${prefix}.wear.creaseCount must be an integer between 0 and 3.`);
          }
        }
      }
      if (ev.annotations !== undefined) {
        if (!Array.isArray(ev.annotations)) {
          errors.push(`${prefix}.annotations must be an array when provided.`);
        } else {
          const annIds = new Set();
          ev.annotations.forEach((ann, aIdx) => {
            const aPrefix = `${prefix}.annotations[${aIdx}]`;
            if (!isPlainObject(ann)) {
              errors.push(`${aPrefix} must be an object.`);
              return;
            }
            if (ann.id !== undefined) {
              if (!isNonEmptyString(ann.id)) {
                errors.push(`${aPrefix}.id must be a non-empty string when provided.`);
              } else if (annIds.has(ann.id)) {
                errors.push(`${aPrefix}.id "${ann.id}" is duplicated.`);
              } else {
                annIds.add(ann.id);
              }
            }
            if (!ANNOTATION_TYPES.includes(ann.type)) {
              errors.push(`${aPrefix}.type must be one of: ${ANNOTATION_TYPES.join(', ')}.`);
            }
            if (!ANNOTATION_SHAPES.includes(ann.shape)) {
              errors.push(`${aPrefix}.shape must be one of: ${ANNOTATION_SHAPES.join(', ')}.`);
            }
            if (ann.color !== undefined && ann.color !== null && typeof ann.color !== 'string') {
              errors.push(`${aPrefix}.color must be a string or null.`);
            }
            if (ann.text !== undefined && ann.text !== null && typeof ann.text !== 'string') {
              errors.push(`${aPrefix}.text must be a string or null.`);
            }
            if (!isFiniteNumber(ann.startAt) || ann.startAt < 0) {
              errors.push(`${aPrefix}.startAt must be a number >= 0.`);
            }
            if (ann.duration !== undefined && ann.duration !== null && (!isFiniteNumber(ann.duration) || ann.duration <= 0)) {
              errors.push(`${aPrefix}.duration must be a positive number or null.`);
            }
            if (ann.targetLine !== undefined && ann.targetLine !== null) {
              const validInt = Number.isInteger(ann.targetLine) && ann.targetLine >= 0;
              const validStr = typeof ann.targetLine === 'string';
              if (!validInt && !validStr) {
                errors.push(`${aPrefix}.targetLine must be a non-negative integer, a string, or null.`);
              }
            }
            if (ann.box !== undefined && ann.box !== null) {
              if (!isVec(ann.box, 4) || ann.box[2] <= 0 || ann.box[3] <= 0) {
                errors.push(`${aPrefix}.box must be [x, y, w, h] with positive w and h (or null).`);
              }
            }
          });
        }
      }
      if (ev.media !== undefined && ev.media !== null && typeof ev.media !== 'string') {
        errors.push(`${prefix}.media must be a string path or null.`);
      }
      if (ev.photoStyle !== undefined && !PHOTO_STYLES.includes(ev.photoStyle)) {
        errors.push(`${prefix}.photoStyle must be one of: ${PHOTO_STYLES.join(', ')}.`);
      }
      if (ev.photoPreset !== undefined && ev.photoPreset !== null && !PHOTO_PRESETS.includes(ev.photoPreset)) {
        errors.push(`${prefix}.photoPreset must be null or one of: ${PHOTO_PRESETS.join(', ')}.`);
      }
      if (ev.content !== undefined && !isPlainObject(ev.content)) {
        errors.push(`${prefix}.content must be an object.`);
      }
    });
  }

  // 4. connections
  const connectionIds = new Set();
  if (!Array.isArray(manifest.connections)) {
    errors.push('connections must be an array.');
  } else {
    manifest.connections.forEach((conn, idx) => {
      const prefix = `connections[${idx}]`;
      if (!isPlainObject(conn)) {
        errors.push(`${prefix} must be an object.`);
        return;
      }
      if (!isNonEmptyString(conn.id)) {
        errors.push(`${prefix}.id must be a non-empty string.`);
      } else if (connectionIds.has(conn.id)) {
        errors.push(`${prefix}.id "${conn.id}" is duplicated.`);
      } else {
        connectionIds.add(conn.id);
      }
      if (!isNonEmptyString(conn.fromId)) {
        errors.push(`${prefix}.fromId must be a non-empty string.`);
      } else if (!evidenceIds.has(conn.fromId)) {
        errors.push(`${prefix}.fromId "${conn.fromId}" does not match any evidence item.`);
      }
      if (!isNonEmptyString(conn.toId)) {
        errors.push(`${prefix}.toId must be a non-empty string.`);
      } else if (!evidenceIds.has(conn.toId)) {
        errors.push(`${prefix}.toId "${conn.toId}" does not match any evidence item.`);
      }
      if (conn.fromId && conn.toId && conn.fromId === conn.toId) {
        warnings.push(`${prefix} connects evidence "${conn.fromId}" to itself.`);
      }
      if (conn.side !== undefined && !BOARD_SIDES.includes(conn.side)) {
        errors.push(`${prefix}.side must be one of: ${BOARD_SIDES.join(', ')}.`);
      }
      if (evidenceSides.has(conn.fromId) && evidenceSides.has(conn.toId)) {
        const sFrom = evidenceSides.get(conn.fromId);
        const sTo = evidenceSides.get(conn.toId);
        const sConn = BOARD_SIDES.includes(conn.side) ? conn.side : 'front';
        if (sFrom !== sTo) {
          warnings.push(`${prefix} links evidence on different sides ("${sFrom}" -> "${sTo}").`);
        } else if (conn.side !== undefined && sConn !== sFrom) {
          warnings.push(`${prefix}.side ("${sConn}") differs from endpoint side ("${sFrom}").`);
        }
      }
      if (conn.material !== undefined && !CONNECTION_MATERIALS.includes(conn.material)) {
        errors.push(`${prefix}.material must be one of: ${CONNECTION_MATERIALS.join(', ')}.`);
      }
      if (conn.style !== undefined && !CONNECTION_STYLES.includes(conn.style)) {
        errors.push(`${prefix}.style must be one of: ${CONNECTION_STYLES.join(', ')}.`);
      }
      if (conn.conflictLabel !== undefined && conn.conflictLabel !== null && typeof conn.conflictLabel !== 'string') {
        errors.push(`${prefix}.conflictLabel must be a string or null.`);
      }
      if (conn.cutAt !== undefined && conn.cutAt !== null && (!isFiniteNumber(conn.cutAt) || conn.cutAt < 0)) {
        errors.push(`${prefix}.cutAt must be a number >= 0 or null.`);
      }
      if (conn.color !== undefined && !isValidConnectionColor(conn.color)) {
        errors.push(`${prefix}.color must be a hex color (#rgb or #rrggbb) or one of: ${CONNECTION_COLOR_NAMES.join(', ')}.`);
      }
      if (!isFiniteNumber(conn.drawAt) || conn.drawAt < 0) {
        errors.push(`${prefix}.drawAt must be a number >= 0.`);
      }
      if (!isFiniteNumber(conn.drawDur) || conn.drawDur <= 0) {
        errors.push(`${prefix}.drawDur must be a positive number.`);
      }
      if (conn.sag !== undefined && (!isFiniteNumber(conn.sag) || conn.sag < 0)) {
        errors.push(`${prefix}.sag must be a number >= 0.`);
      }
      if (conn.thickness !== undefined && (!isFiniteNumber(conn.thickness) || conn.thickness <= 0)) {
        errors.push(`${prefix}.thickness must be a positive number.`);
      }
      if (conn.zLift !== undefined && (!isFiniteNumber(conn.zLift) || conn.zLift < 0)) {
        errors.push(`${prefix}.zLift must be a number >= 0.`);
      }
      for (const stageKey of ['pin1At', 'wrapAt', 'stretchAt', 'pin2At']) {
        if (conn[stageKey] !== undefined && conn[stageKey] !== null && (!isFiniteNumber(conn[stageKey]) || conn[stageKey] < 0)) {
          errors.push(`${prefix}.${stageKey} must be a number >= 0 or null.`);
        }
      }
      if (conn.stretchDur !== undefined && conn.stretchDur !== null && (!isFiniteNumber(conn.stretchDur) || conn.stretchDur <= 0)) {
        errors.push(`${prefix}.stretchDur must be a positive number or null.`);
      }
      if (conn.pin2Bounce !== undefined && typeof conn.pin2Bounce !== 'boolean') {
        errors.push(`${prefix}.pin2Bounce must be a boolean.`);
      }
      if (isFiniteNumber(conn.pin1At) && isFiniteNumber(conn.wrapAt) && conn.wrapAt < conn.pin1At) {
        warnings.push(`${prefix}.wrapAt (${conn.wrapAt}s) precedes pin1At (${conn.pin1At}s).`);
      }
      if (isFiniteNumber(conn.wrapAt) && isFiniteNumber(conn.stretchAt) && conn.stretchAt < conn.wrapAt) {
        warnings.push(`${prefix}.stretchAt (${conn.stretchAt}s) precedes wrapAt (${conn.wrapAt}s).`);
      }
      if (isFiniteNumber(conn.stretchAt) && isFiniteNumber(conn.pin2At) && conn.pin2At < conn.stretchAt) {
        warnings.push(`${prefix}.pin2At (${conn.pin2At}s) precedes stretchAt (${conn.stretchAt}s).`);
      }
    });
  }

  // 5. shots
  const shotIds = new Set();
  if (!Array.isArray(manifest.shots) || manifest.shots.length === 0) {
    errors.push('shots must be a non-empty array.');
  } else {
    manifest.shots.forEach((shot, idx) => {
      const prefix = `shots[${idx}]`;
      if (!isPlainObject(shot)) {
        errors.push(`${prefix} must be an object.`);
        return;
      }
      if (!isNonEmptyString(shot.id)) {
        errors.push(`${prefix}.id must be a non-empty string.`);
      } else if (shotIds.has(shot.id)) {
        errors.push(`${prefix}.id "${shot.id}" is duplicated.`);
      } else {
        shotIds.add(shot.id);
      }
      if (!isNonEmptyString(shot.name)) {
        errors.push(`${prefix}.name must be a non-empty string.`);
      }
      if (!isFiniteNumber(shot.start) || shot.start < 0) {
        errors.push(`${prefix}.start must be a number >= 0.`);
      }
      if (!isFiniteNumber(shot.duration) || shot.duration <= 0) {
        errors.push(`${prefix}.duration must be a positive number.`);
      }
      if (duration !== null && isFiniteNumber(shot.start) && isFiniteNumber(shot.duration)) {
        if (shot.start + shot.duration > duration + 1e-6) {
          warnings.push(`${prefix} ends at ${(shot.start + shot.duration).toFixed(2)}s, exceeding meta.duration (${duration}s).`);
        }
      }
      if (!SHOT_MOVES.includes(shot.move)) {
        errors.push(`${prefix}.move must be one of: ${SHOT_MOVES.join(', ')}.`);
      }
      if (shot.side !== undefined && !BOARD_SIDES.includes(shot.side)) {
        errors.push(`${prefix}.side must be one of: ${BOARD_SIDES.join(', ')}.`);
      }
      const hasSemanticTarget =
        isNonEmptyString(shot.focus) ||
        isVec(shot.focus, 2) ||
        (Array.isArray(shot.compare) && shot.compare.length >= 2) ||
        isNonEmptyString(shot.focusEvidenceId) ||
        isNonEmptyString(shot.trackConnectionId);
      for (const poseKey of ['from', 'to']) {
        const pose = shot[poseKey];
        if (pose === undefined || pose === null) {
          if (!hasSemanticTarget) {
            errors.push(`${prefix}.${poseKey} must be { pos: [x,y,z], target: [x,y,z] } unless semantic focus/compare is provided.`);
          }
        } else if (!isPlainObject(pose) || !isVec(pose.pos, 3) || !isVec(pose.target, 3)) {
          errors.push(`${prefix}.${poseKey} must be { pos: [x,y,z], target: [x,y,z] }.`);
        }
      }
      if (shot.framing !== undefined && shot.framing !== null && !SHOT_FRAMINGS.includes(shot.framing)) {
        errors.push(`${prefix}.framing must be one of: ${SHOT_FRAMINGS.join(', ')}.`);
      }
      if (shot.portraitMode !== undefined && shot.portraitMode !== null && !PORTRAIT_MODES.includes(shot.portraitMode)) {
        errors.push(`${prefix}.portraitMode must be one of: ${PORTRAIT_MODES.join(', ')}.`);
      }
      if (shot.compare !== undefined && shot.compare !== null) {
        if (!Array.isArray(shot.compare) || shot.compare.length < 2 || !shot.compare.every((id) => isNonEmptyString(id) && evidenceIds.has(id))) {
          errors.push(`${prefix}.compare must be an array of at least 2 valid evidence IDs.`);
        }
      }
      if (shot.foregroundId !== undefined && shot.foregroundId !== null) {
        if (!isNonEmptyString(shot.foregroundId) || !evidenceIds.has(shot.foregroundId)) {
          errors.push(`${prefix}.foregroundId "${shot.foregroundId}" does not match any evidence item.`);
        }
      }
      if (shot.rackFocusAt !== undefined && shot.rackFocusAt !== null && (!isFiniteNumber(shot.rackFocusAt) || shot.rackFocusAt < 0)) {
        errors.push(`${prefix}.rackFocusAt must be a number >= 0 or null.`);
      }
      if (shot.trackConnectionId !== undefined && shot.trackConnectionId !== null) {
        if (!isNonEmptyString(shot.trackConnectionId)) {
          errors.push(`${prefix}.trackConnectionId must be a non-empty string or null.`);
        } else if (!connectionIds.has(shot.trackConnectionId)) {
          errors.push(`${prefix}.trackConnectionId "${shot.trackConnectionId}" does not match any connection.`);
        }
      }
      if (shot.focusEvidenceId !== undefined && shot.focusEvidenceId !== null) {
        if (!isNonEmptyString(shot.focusEvidenceId)) {
          errors.push(`${prefix}.focusEvidenceId must be a non-empty string or null.`);
        } else if (!evidenceIds.has(shot.focusEvidenceId)) {
          errors.push(`${prefix}.focusEvidenceId "${shot.focusEvidenceId}" does not match any evidence item.`);
        }
      }
      if (shot.targetBounds !== undefined && shot.targetBounds !== null && !isVec(shot.targetBounds, 2, true)) {
        errors.push(`${prefix}.targetBounds must be a [w, h] pair of positive numbers or null.`);
      }
      if (shot.fov !== undefined && (!isFiniteNumber(shot.fov) || shot.fov <= 0 || shot.fov > 140)) {
        errors.push(`${prefix}.fov must be a number in (0, 140].`);
      }
      if (shot.rollDeg !== undefined && !isFiniteNumber(shot.rollDeg)) {
        errors.push(`${prefix}.rollDeg must be a finite number.`);
      }
      if (shot.aperture !== undefined && (!isFiniteNumber(shot.aperture) || shot.aperture < 0)) {
        errors.push(`${prefix}.aperture must be a number >= 0.`);
      }
      if (shot.transition !== undefined && !SHOT_TRANSITIONS.includes(shot.transition)) {
        errors.push(`${prefix}.transition must be one of: ${SHOT_TRANSITIONS.join(', ')}.`);
      }
      if (shot.easing !== undefined && !SHOT_EASINGS.includes(shot.easing)) {
        errors.push(`${prefix}.easing must be one of: ${SHOT_EASINGS.join(', ')}.`);
      }
      if (shot.caption !== undefined && typeof shot.caption !== 'string') {
        errors.push(`${prefix}.caption must be a string.`);
      }
    });
  }

  // 6. titles (optional array)
  if (manifest.titles !== undefined) {
    if (!Array.isArray(manifest.titles)) {
      errors.push('titles must be an array when provided.');
    } else {
      const titleIds = new Set();
      manifest.titles.forEach((title, idx) => {
        const prefix = `titles[${idx}]`;
        if (!isPlainObject(title)) {
          errors.push(`${prefix} must be an object.`);
          return;
        }
        if (!isNonEmptyString(title.id)) {
          errors.push(`${prefix}.id must be a non-empty string.`);
        } else if (titleIds.has(title.id)) {
          errors.push(`${prefix}.id "${title.id}" is duplicated.`);
        } else {
          titleIds.add(title.id);
        }
        if (!isFiniteNumber(title.start) || title.start < 0) {
          errors.push(`${prefix}.start must be a number >= 0.`);
        }
        if (!isFiniteNumber(title.duration) || title.duration <= 0) {
          errors.push(`${prefix}.duration must be a positive number.`);
        }
        if (!TITLE_STYLES.includes(title.style)) {
          errors.push(`${prefix}.style must be one of: ${TITLE_STYLES.join(', ')}.`);
        }
        if (typeof title.line1 !== 'string') {
          errors.push(`${prefix}.line1 must be a string.`);
        }
        if (title.line2 !== undefined && typeof title.line2 !== 'string') {
          errors.push(`${prefix}.line2 must be a string.`);
        }
        if (title.typewriter !== undefined && typeof title.typewriter !== 'boolean') {
          errors.push(`${prefix}.typewriter must be a boolean.`);
        }
      });
    }
  }

  // 7. audioCues (optional array)
  if (manifest.audioCues !== undefined) {
    if (!Array.isArray(manifest.audioCues)) {
      errors.push('audioCues must be an array when provided.');
    } else {
      manifest.audioCues.forEach((cue, idx) => {
        const prefix = `audioCues[${idx}]`;
        if (!isPlainObject(cue)) {
          errors.push(`${prefix} must be an object.`);
          return;
        }
        if (!isFiniteNumber(cue.t) || cue.t < 0) {
          errors.push(`${prefix}.t must be a number >= 0.`);
        }
        if (!AUDIO_CUE_TYPES.includes(cue.type)) {
          errors.push(`${prefix}.type must be one of: ${AUDIO_CUE_TYPES.join(', ')}.`);
        }
        if (!isFiniteNumber(cue.value) || cue.value < 0 || cue.value > 1) {
          errors.push(`${prefix}.value must be a number between 0 and 1.`);
        }
        if (!isFiniteNumber(cue.duration) || cue.duration < 0) {
          errors.push(`${prefix}.duration must be a number >= 0.`);
        }
        if (cue.clipPath !== undefined && cue.clipPath !== null && typeof cue.clipPath !== 'string') {
          errors.push(`${prefix}.clipPath must be a string or null.`);
        }
        if (cue.type === 'archive_clip' && !isNonEmptyString(cue.clipPath)) {
          warnings.push(`${prefix} has type "archive_clip" without a clipPath.`);
        }
        if (cue.diegeticFx !== undefined && cue.diegeticFx !== null && !DIEGETIC_FX.includes(cue.diegeticFx)) {
          errors.push(`${prefix}.diegeticFx must be null or one of: ${DIEGETIC_FX.join(', ')}.`);
        }
        if (cue.profile !== undefined && cue.profile !== null && !MUSIC_PROFILES.includes(cue.profile)) {
          errors.push(`${prefix}.profile must be null or one of: ${MUSIC_PROFILES.join(', ')}.`);
        }
        if (cue.type === 'music_profile' && !MUSIC_PROFILES.includes(cue.profile)) {
          warnings.push(`${prefix} has type "music_profile" without a valid profile.`);
        }
      });
    }
  }

  // 8. subtitles (optional array)
  if (manifest.subtitles !== undefined) {
    if (!Array.isArray(manifest.subtitles)) {
      errors.push('subtitles must be an array when provided.');
    } else {
      const subIds = new Set();
      let prevEnd = -1;
      manifest.subtitles.forEach((sub, idx) => {
        const prefix = `subtitles[${idx}]`;
        if (!isPlainObject(sub)) {
          errors.push(`${prefix} must be an object.`);
          return;
        }
        if (!isNonEmptyString(sub.id)) {
          errors.push(`${prefix}.id must be a non-empty string.`);
        } else if (subIds.has(sub.id)) {
          errors.push(`${prefix}.id "${sub.id}" is duplicated.`);
        } else {
          subIds.add(sub.id);
        }
        if (!isFiniteNumber(sub.start) || sub.start < 0) {
          errors.push(`${prefix}.start must be a number >= 0.`);
        }
        if (!isFiniteNumber(sub.end) || sub.end <= 0) {
          errors.push(`${prefix}.end must be a positive number.`);
        } else if (isFiniteNumber(sub.start) && sub.end <= sub.start) {
          errors.push(`${prefix}.end must be greater than start.`);
        }
        if (typeof sub.text !== 'string') {
          errors.push(`${prefix}.text must be a string.`);
        }
        if (sub.speaker !== undefined && sub.speaker !== null && typeof sub.speaker !== 'string') {
          errors.push(`${prefix}.speaker must be a string or null.`);
        }
        if (sub.pauseBefore !== undefined && (!isFiniteNumber(sub.pauseBefore) || sub.pauseBefore < 0)) {
          errors.push(`${prefix}.pauseBefore must be a number >= 0.`);
        }
        if (sub.pauseAfter !== undefined && (!isFiniteNumber(sub.pauseAfter) || sub.pauseAfter < 0)) {
          errors.push(`${prefix}.pauseAfter must be a number >= 0.`);
        }
        if (isFiniteNumber(sub.start) && prevEnd > sub.start) {
          warnings.push(`${prefix}.start (${sub.start}s) overlaps previous subtitle end (${prevEnd}s).`);
        }
        if (isFiniteNumber(sub.end)) {
          prevEnd = Math.max(prevEnd, sub.end);
        }
      });
    }
  }

  // 9. mediaCache (optional map)
  if (manifest.mediaCache !== undefined) {
    if (!isPlainObject(manifest.mediaCache)) {
      errors.push('mediaCache must be an object keyed by evidenceId.');
    } else {
      for (const [evId, entry] of Object.entries(manifest.mediaCache)) {
        const prefix = `mediaCache["${evId}"]`;
        if (!evidenceIds.has(evId)) {
          warnings.push(`${prefix} does not correspond to any evidence[].id.`);
        }
        if (!isPlainObject(entry)) {
          errors.push(`${prefix} must be an object.`);
          continue;
        }
        if (!isNonEmptyString(entry.path)) {
          errors.push(`${prefix}.path must be a non-empty string.`);
        }
        if (!isNonEmptyString(entry.hash)) {
          errors.push(`${prefix}.hash must be a non-empty string.`);
        }
        if (!MEDIA_SOURCES.includes(entry.source)) {
          errors.push(`${prefix}.source must be one of: ${MEDIA_SOURCES.join(', ')}.`);
        }
        if (typeof entry.generatedAfterGate2 !== 'boolean') {
          errors.push(`${prefix}.generatedAfterGate2 must be a boolean.`);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

/**
 * Returns a deep-cloned, normalized CaseFile v2.0 manifest with all defaults
 * and causal connection timings populated cleanly (backward-compatible with v1).
 * @param {object} manifest
 * @returns {object}
 */
export function normalizeCaseManifest(manifest) {
  const src = isPlainObject(manifest) ? manifest : {};
  const srcMeta = isPlainObject(src.meta) ? src.meta : {};
  const srcBoard = isPlainObject(src.board) ? src.board : {};

  const meta = {
    id: srcMeta.id ?? 'untitled-case',
    title: srcMeta.title ?? 'Untitled Case',
    subtitle: srcMeta.subtitle ?? '',
    mood: MOOD_NAMES.includes(srcMeta.mood) ? srcMeta.mood : BOARD_DEFAULTS.mood,
    musicProfile: MUSIC_PROFILES.includes(srcMeta.musicProfile)
      ? srcMeta.musicProfile
      : BOARD_DEFAULTS.musicProfile,
    quality: QUALITY_PROFILES.includes(srcMeta.quality)
      ? srcMeta.quality
      : BOARD_DEFAULTS.quality,
    codec: VIDEO_CODECS.includes(srcMeta.codec)
      ? srcMeta.codec
      : BOARD_DEFAULTS.codec,
    duration: isFiniteNumber(srcMeta.duration) ? srcMeta.duration : 30,
    fps: Number.isInteger(srcMeta.fps) ? srcMeta.fps : BOARD_DEFAULTS.fps,
    aspect: ASPECT_RATIOS.includes(srcMeta.aspect) ? srcMeta.aspect : BOARD_DEFAULTS.aspect,
    narrationMode: NARRATION_MODES.includes(srcMeta.narrationMode)
      ? srcMeta.narrationMode
      : BOARD_DEFAULTS.narrationMode,
    roomTone: ROOM_TONES.includes(srcMeta.roomTone)
      ? srcMeta.roomTone
      : BOARD_DEFAULTS.roomTone,
    externalMusic: srcMeta.externalMusic ?? null,
    externalVoiceover: srcMeta.externalVoiceover ?? null,
    seed: Number.isInteger(srcMeta.seed) ? srcMeta.seed : BOARD_DEFAULTS.seed,
  };

  const normalizeSingleBoard = (srcB, idx = 0) => {
    const bp = BOARD_PRESET_NAMES.includes(srcB.preset) ? srcB.preset : null;
    const pd = bp ? BOARD_PRESETS[bp] : null;
    return {
      id: isNonEmptyString(srcB.id) ? srcB.id : `board_${idx + 1}`,
      title: typeof srcB.title === 'string' ? srcB.title : '',
      preset: bp ?? BOARD_DEFAULTS.preset,
      surface: BOARD_SURFACES.includes(srcB.surface) ? srcB.surface : BOARD_DEFAULTS.surface,
      width: isFiniteNumber(srcB.width) ? srcB.width : (pd?.width ?? BOARD_DEFAULTS.width),
      height: isFiniteNumber(srcB.height) ? srcB.height : (pd?.height ?? BOARD_DEFAULTS.height),
      offset: Array.isArray(srcB.offset) && srcB.offset.length === 3 ? cloneJson(srcB.offset) : null,
      corkSeed: Number.isInteger(srcB.corkSeed) ? srcB.corkSeed : BOARD_DEFAULTS.corkSeed + idx * 17,
      autoSize: typeof srcB.autoSize === 'boolean' ? srcB.autoSize : BOARD_DEFAULTS.autoSize,
      doubleSided: typeof srcB.doubleSided === 'boolean' ? srcB.doubleSided : BOARD_DEFAULTS.doubleSided,
      trackLamps: srcB.trackLamps !== undefined ? cloneJson(srcB.trackLamps) : BOARD_DEFAULTS.trackLamps,
      portraitMode: PORTRAIT_MODES.includes(srcB.portraitMode) ? srcB.portraitMode : BOARD_DEFAULTS.portraitMode,
      zones: Array.isArray(srcB.zones)
        ? srcB.zones.map((z, zIdx) => ({
            id: isNonEmptyString(z.id) ? z.id : (isNonEmptyString(z.name) ? z.name : `zone_${zIdx + 1}`),
            name: typeof z.name === 'string' ? z.name : (typeof z.label === 'string' ? z.label : `zone_${zIdx + 1}`),
            label: typeof z.label === 'string' ? z.label : (typeof z.name === 'string' ? z.name : ''),
            side: BOARD_SIDES.includes(z.side) ? z.side : 'front',
            surface: BOARD_SURFACES.includes(z.surface) ? z.surface : null,
            lamp: Boolean(z.lamp),
            bounds: Array.isArray(z.bounds) ? cloneJson(z.bounds) : [0, 0, 1, 1],
          }))
        : [],
      flips: Array.isArray(srcB.flips)
        ? srcB.flips.map((f, fIdx) => ({
            id: isNonEmptyString(f.id) ? f.id : `flip_${fIdx + 1}`,
            t: isFiniteNumber(f.t) ? f.t : 0,
            duration: isFiniteNumber(f.duration) && f.duration > 0 ? f.duration : BOARD_DEFAULTS.flipDuration,
            toSide: BOARD_SIDES.includes(f.toSide) ? f.toSide : 'back',
          }))
        : [],
    };
  };

  const board = normalizeSingleBoard(srcBoard, 0);
  const boards = Array.isArray(src.boards) && src.boards.length > 0
    ? src.boards.map((b, idx) => normalizeSingleBoard(isPlainObject(b) ? b : {}, idx))
    : [board];
  const defaultBoardId = boards[0].id;

  const entities = Array.isArray(src.entities)
    ? src.entities.map((ent, idx) => ({
        id: isNonEmptyString(ent.id) ? ent.id : `entity_${idx + 1}`,
        name: typeof ent.name === 'string' ? ent.name : '',
        role: typeof ent.role === 'string' ? ent.role : '',
        kind: ENTITY_KINDS.includes(ent.kind) ? ent.kind : 'person',
        faction: typeof ent.faction === 'string' ? ent.faction : null,
        color: typeof ent.color === 'string' ? ent.color : '#a8161a',
        portraitId: typeof ent.portraitId === 'string' ? ent.portraitId : null,
        aliases: Array.isArray(ent.aliases) ? ent.aliases.filter((a) => typeof a === 'string') : [],
      }))
    : [];

  const chapters = Array.isArray(src.chapters)
    ? src.chapters.map((ch, idx) => ({
        id: isNonEmptyString(ch.id) ? ch.id : `chapter_${idx + 1}`,
        title: typeof ch.title === 'string' ? ch.title : `Chapter ${idx + 1}`,
        start: isFiniteNumber(ch.start) ? ch.start : 0,
        end: isFiniteNumber(ch.end) ? ch.end : meta.duration,
        boardPreset: BOARD_PRESET_NAMES.includes(ch.boardPreset) ? ch.boardPreset : null,
        surface: BOARD_SURFACES.includes(ch.surface) ? ch.surface : null,
        mood: MOOD_NAMES.includes(ch.mood) ? ch.mood : null,
      }))
    : [];

  const evidence = Array.isArray(src.evidence)
    ? src.evidence.map((ev) => {
        const defaultMass = Object.prototype.hasOwnProperty.call(EVIDENCE_MASS_DEFAULTS, ev.type)
          ? EVIDENCE_MASS_DEFAULTS[ev.type]
          : 0.5;
        const wear = isPlainObject(ev.wear)
          ? {
              crinkle: isFiniteNumber(ev.wear.crinkle) ? ev.wear.crinkle : 0,
              dogEar: isFiniteNumber(ev.wear.dogEar) ? ev.wear.dogEar : 0,
              stains: isFiniteNumber(ev.wear.stains) ? ev.wear.stains : 0,
              stapleMarks: Boolean(ev.wear.stapleMarks),
              creaseCount: Number.isInteger(ev.wear.creaseCount) ? ev.wear.creaseCount : 0,
            }
          : null;
        const annotations = Array.isArray(ev.annotations)
          ? ev.annotations.map((ann, aIdx) => ({
              id: isNonEmptyString(ann.id) ? ann.id : `${ev.id}_ann_${aIdx + 1}`,
              type: ANNOTATION_TYPES.includes(ann.type) ? ann.type : 'highlighter',
              shape: ANNOTATION_SHAPES.includes(ann.shape) ? ann.shape : 'highlight',
              color: typeof ann.color === 'string' ? ann.color : null,
              text: typeof ann.text === 'string' ? ann.text : null,
              startAt: isFiniteNumber(ann.startAt) ? ann.startAt : 0,
              duration: isFiniteNumber(ann.duration) && ann.duration > 0 ? ann.duration : 0.8,
              targetLine: ann.targetLine ?? null,
              box: Array.isArray(ann.box) ? cloneJson(ann.box) : null,
            }))
          : [];

        return {
          id: ev.id,
          type: ev.type,
          boardId: isNonEmptyString(ev.boardId) ? ev.boardId : defaultBoardId,
          side: BOARD_SIDES.includes(ev.side) ? ev.side : 'front',
          behind: Boolean(ev.behind),
          mass: isFiniteNumber(ev.mass) ? ev.mass : defaultMass,
          pos: Array.isArray(ev.pos) && ev.pos.length === 2 ? cloneJson(ev.pos) : null,
          zone: typeof ev.zone === 'string' ? ev.zone : null,
          cluster: typeof ev.cluster === 'string' ? ev.cluster : null,
          attachTo: typeof ev.attachTo === 'string' ? ev.attachTo : null,
          relation: LAYOUT_RELATIONS.includes(ev.relation) ? ev.relation : null,
          order: isFiniteNumber(ev.order) ? ev.order : null,
          autoLayout: Boolean(ev.autoLayout),
          entityIds: Array.isArray(ev.entityIds) ? ev.entityIds.filter(isNonEmptyString) : [],
          rotDeg: isFiniteNumber(ev.rotDeg) ? ev.rotDeg : 0,
          size: cloneJson(ev.size ?? [2, 2]),
          layer: Number.isInteger(ev.layer) ? ev.layer : 0,
          pinColor: PIN_COLORS.includes(ev.pinColor) ? ev.pinColor : 'crimson',
          pinBounce: Boolean(ev.pinBounce),
          fastener: FASTENERS.includes(ev.fastener) ? ev.fastener : 'pushpin',
          bagProp: BAG_PROPS.includes(ev.bagProp) ? ev.bagProp : null,
          postitColor: POSTIT_COLORS.includes(ev.postitColor) ? ev.postitColor : null,
          enterAt: isFiniteNumber(ev.enterAt) ? ev.enterAt : 0,
          enterStyle: ENTER_STYLES.includes(ev.enterStyle) ? ev.enterStyle : 'pin_slam',
          unpinAt: isFiniteNumber(ev.unpinAt) ? ev.unpinAt : null,
          exitAt: isFiniteNumber(ev.exitAt) ? ev.exitAt : null,
          replaceWith: isNonEmptyString(ev.replaceWith) ? ev.replaceWith : null,
          openAt: ev.openAt ?? null,
          pages: Array.isArray(ev.pages) ? cloneJson(ev.pages) : null,
          pageFlipAt: Array.isArray(ev.pageFlipAt) ? cloneJson(ev.pageFlipAt) : null,
          wordTrigger: isPlainObject(ev.wordTrigger) ? cloneJson(ev.wordTrigger) : null,
          highlightAt: ev.highlightAt ?? null,
          highlightDur: ev.highlightDur ?? null,
          circleAt: ev.circleAt ?? null,
          circleDur: ev.circleDur ?? null,
          stampAt: ev.stampAt ?? null,
          stampText: ev.stampText ?? null,
          wear,
          annotations,
          media: ev.media ?? null,
          photoStyle: PHOTO_STYLES.includes(ev.photoStyle) ? ev.photoStyle : 'polaroid',
          photoPreset: PHOTO_PRESETS.includes(ev.photoPreset) ? ev.photoPreset : null,
          content: isPlainObject(ev.content) ? cloneJson(ev.content) : {},
        };
      })
    : [];

  const connections = Array.isArray(src.connections)
    ? src.connections.map((c) => {
        const drawAt = isFiniteNumber(c.drawAt) ? c.drawAt : 0;
        const drawDur = isFiniteNumber(c.drawDur) && c.drawDur > 0 ? c.drawDur : 1.0;
        const pin1At = isFiniteNumber(c.pin1At) ? c.pin1At : drawAt;
        const wrapAt = isFiniteNumber(c.wrapAt) ? c.wrapAt : round4(pin1At + drawDur * 0.12);
        const stretchAt = isFiniteNumber(c.stretchAt) ? c.stretchAt : round4(pin1At + drawDur * 0.25);
        const stretchDur = isFiniteNumber(c.stretchDur) && c.stretchDur > 0
          ? c.stretchDur
          : round4(drawDur * 0.65);
        const pin2At = isFiniteNumber(c.pin2At) ? c.pin2At : round4(stretchAt + stretchDur);

        return {
          id: c.id,
          fromId: c.fromId,
          toId: c.toId,
          side: BOARD_SIDES.includes(c.side) ? c.side : CONNECTION_DEFAULTS.side,
          material: CONNECTION_MATERIALS.includes(c.material) ? c.material : CONNECTION_DEFAULTS.material,
          style: CONNECTION_STYLES.includes(c.style) ? c.style : CONNECTION_DEFAULTS.style,
          conflictLabel: typeof c.conflictLabel === 'string' ? c.conflictLabel : null,
          color: resolveConnectionColor(c.color),
          drawAt,
          drawDur,
          cutAt: isFiniteNumber(c.cutAt) ? c.cutAt : null,
          sag: isFiniteNumber(c.sag) ? c.sag : CONNECTION_DEFAULTS.sag,
          thickness: isFiniteNumber(c.thickness) ? c.thickness : CONNECTION_DEFAULTS.thickness,
          zLift: isFiniteNumber(c.zLift) ? c.zLift : CONNECTION_DEFAULTS.zLift,
          pin1At,
          wrapAt,
          stretchAt,
          stretchDur,
          pin2At,
          pin2Bounce: typeof c.pin2Bounce === 'boolean' ? c.pin2Bounce : CONNECTION_DEFAULTS.pin2Bounce,
          wordTrigger: isPlainObject(c.wordTrigger) ? cloneJson(c.wordTrigger) : null,
        };
      })
    : [];

  const shots = Array.isArray(src.shots)
    ? src.shots.map((s) => ({
        id: s.id,
        name: s.name,
        start: s.start,
        duration: s.duration,
        move: s.move,
        side: BOARD_SIDES.includes(s.side) ? s.side : SHOT_DEFAULTS.side,
        boardId: isNonEmptyString(s.boardId) ? s.boardId : (isNonEmptyString(s.focusBoard) ? s.focusBoard : null),
        from: s.from ? cloneJson(s.from) : null,
        to: s.to ? cloneJson(s.to) : null,
        focus: s.focus !== undefined ? cloneJson(s.focus) : null,
        compare: Array.isArray(s.compare) ? cloneJson(s.compare) : null,
        framing: SHOT_FRAMINGS.includes(s.framing) ? s.framing : null,
        spotlightEntity: isNonEmptyString(s.spotlightEntity) ? s.spotlightEntity : null,
        foregroundId: isNonEmptyString(s.foregroundId) ? s.foregroundId : null,
        rackFocusAt: isFiniteNumber(s.rackFocusAt) ? s.rackFocusAt : null,
        rackFocusDur: isFiniteNumber(s.rackFocusDur) && s.rackFocusDur > 0 ? s.rackFocusDur : 0.8,
        portraitMode: PORTRAIT_MODES.includes(s.portraitMode) ? s.portraitMode : SHOT_DEFAULTS.portraitMode,
        trackConnectionId: s.trackConnectionId ?? null,
        focusEvidenceId: s.focusEvidenceId ?? null,
        targetBounds: Array.isArray(s.targetBounds) ? cloneJson(s.targetBounds) : null,
        fov: isFiniteNumber(s.fov) ? s.fov : SHOT_DEFAULTS.fov,
        rollDeg: isFiniteNumber(s.rollDeg) ? s.rollDeg : SHOT_DEFAULTS.rollDeg,
        aperture: isFiniteNumber(s.aperture) ? s.aperture : SHOT_DEFAULTS.aperture,
        transition: SHOT_TRANSITIONS.includes(s.transition) ? s.transition : SHOT_DEFAULTS.transition,
        easing: SHOT_EASINGS.includes(s.easing) ? s.easing : SHOT_DEFAULTS.easing,
        caption: typeof s.caption === 'string' ? s.caption : '',
      }))
    : [];

  const titles = Array.isArray(src.titles)
    ? src.titles.map((t) => ({
        id: t.id,
        start: t.start,
        duration: t.duration,
        style: t.style,
        line1: t.line1 ?? '',
        line2: t.line2 ?? '',
        typewriter: Boolean(t.typewriter),
      }))
    : [];

  const audioCues = Array.isArray(src.audioCues)
    ? src.audioCues.map((a) => ({
        t: a.t,
        type: a.type,
        value: a.value,
        duration: a.duration,
        clipPath: a.clipPath ?? null,
        diegeticFx: DIEGETIC_FX.includes(a.diegeticFx) ? a.diegeticFx : null,
        profile: MUSIC_PROFILES.includes(a.profile) ? a.profile : null,
      }))
    : [];

  const subtitles = Array.isArray(src.subtitles)
    ? src.subtitles.map((sub) => ({
        id: sub.id,
        start: sub.start,
        end: sub.end,
        text: sub.text ?? '',
        speaker: sub.speaker ?? null,
        pauseBefore: isFiniteNumber(sub.pauseBefore) ? sub.pauseBefore : 0,
        pauseAfter: isFiniteNumber(sub.pauseAfter) ? sub.pauseAfter : 0,
      }))
    : [];

  const mediaCache = isPlainObject(src.mediaCache) ? cloneJson(src.mediaCache) : {};

  return {
    meta,
    board,
    boards,
    entities,
    chapters,
    evidence,
    connections,
    shots,
    titles,
    audioCues,
    subtitles,
    mediaCache,
  };
}

/**
 * Validates an audio_cue_sheet.json object produced by the audio stem generator.
 * Backward-compatible with v1 sheets; validates optional v2 musicProfile & musicProfileCues.
 * @param {unknown} sheet
 * @returns {{ ok: boolean, errors: string[], warnings: string[] }}
 */
export function validateAudioCueSheet(sheet) {
  const errors = [];
  const warnings = [];

  if (!isPlainObject(sheet)) {
    return { ok: false, errors: ['Audio cue sheet must be a plain JSON object.'], warnings };
  }

  if (sheet.version !== 1) {
    errors.push('version must equal 1.');
  }
  if (!isNonEmptyString(sheet.caseId)) {
    errors.push('caseId must be a non-empty string.');
  }
  if (!isFiniteNumber(sheet.duration) || sheet.duration <= 0) {
    errors.push('duration must be a positive number.');
  }
  if (!Number.isInteger(sheet.sampleRate) || sheet.sampleRate <= 0) {
    errors.push('sampleRate must be a positive integer (expected 48000).');
  } else if (sheet.sampleRate !== 48000) {
    warnings.push(`sampleRate is ${sheet.sampleRate}; standard CaseFile stem rate is 48000.`);
  }
  if (!NARRATION_MODES.includes(sheet.narrationMode)) {
    errors.push(`narrationMode must be one of: ${NARRATION_MODES.join(', ')}.`);
  }
  if (!ROOM_TONES.includes(sheet.roomTone)) {
    errors.push(`roomTone must be one of: ${ROOM_TONES.join(', ')}.`);
  }
  if (sheet.musicProfile !== undefined && sheet.musicProfile !== null && !MUSIC_PROFILES.includes(sheet.musicProfile)) {
    errors.push(`musicProfile must be null or one of: ${MUSIC_PROFILES.join(', ')}.`);
  }
  if (sheet.externalMusic !== null && sheet.externalMusic !== undefined && typeof sheet.externalMusic !== 'string') {
    errors.push('externalMusic must be null or a string.');
  }

  if (!Array.isArray(sheet.tensionCurve)) {
    errors.push('tensionCurve must be an array of { t, value }.');
  } else {
    sheet.tensionCurve.forEach((pt, idx) => {
      if (!isPlainObject(pt) || !isFiniteNumber(pt.t) || pt.t < 0 || !isFiniteNumber(pt.value) || pt.value < 0 || pt.value > 1) {
        errors.push(`tensionCurve[${idx}] must be { t >= 0, 0 <= value <= 1 }.`);
      }
    });
  }

  if (!Array.isArray(sheet.musicCues)) {
    errors.push('musicCues must be an array.');
  }

  if (sheet.musicProfileCues !== undefined) {
    if (!Array.isArray(sheet.musicProfileCues)) {
      errors.push('musicProfileCues must be an array when provided.');
    } else {
      sheet.musicProfileCues.forEach((mc, idx) => {
        const prefix = `musicProfileCues[${idx}]`;
        if (!isPlainObject(mc)) {
          errors.push(`${prefix} must be an object.`);
          return;
        }
        if (!isFiniteNumber(mc.t) || mc.t < 0) {
          errors.push(`${prefix}.t must be a number >= 0.`);
        }
        if (!MUSIC_PROFILES.includes(mc.profile)) {
          errors.push(`${prefix}.profile must be one of: ${MUSIC_PROFILES.join(', ')}.`);
        }
        if (mc.duration !== undefined && (!isFiniteNumber(mc.duration) || mc.duration < 0)) {
          errors.push(`${prefix}.duration must be a number >= 0.`);
        }
        if (mc.value !== undefined && (!isFiniteNumber(mc.value) || mc.value < 0 || mc.value > 1)) {
          errors.push(`${prefix}.value must be a number in [0, 1].`);
        }
      });
    }
  }

  if (!Array.isArray(sheet.foley)) {
    errors.push('foley must be an array.');
  } else {
    sheet.foley.forEach((ev, idx) => {
      const prefix = `foley[${idx}]`;
      if (!isPlainObject(ev)) {
        errors.push(`${prefix} must be an object.`);
        return;
      }
      if (!isFiniteNumber(ev.t) || ev.t < 0) {
        errors.push(`${prefix}.t must be a number >= 0.`);
      }
      if (!isNonEmptyString(ev.kind)) {
        errors.push(`${prefix}.kind must be a non-empty string.`);
      }
      if (!isFiniteNumber(ev.pan) || ev.pan < -1 || ev.pan > 1) {
        errors.push(`${prefix}.pan must be a number in [-1, 1].`);
      }
      if (!isFiniteNumber(ev.distance) || ev.distance < 0) {
        errors.push(`${prefix}.distance must be a number >= 0.`);
      }
      if (!isFiniteNumber(ev.gain) || ev.gain < 0) {
        errors.push(`${prefix}.gain must be a number >= 0.`);
      }
      if (!Number.isInteger(ev.seed)) {
        errors.push(`${prefix}.seed must be an integer.`);
      }
      if (ev.evidenceId !== undefined && ev.evidenceId !== null && typeof ev.evidenceId !== 'string') {
        errors.push(`${prefix}.evidenceId must be a string or null.`);
      }
    });
  }

  if (!Array.isArray(sheet.archiveClips)) {
    errors.push('archiveClips must be an array.');
  }

  if (!Array.isArray(sheet.subtitles)) {
    errors.push('subtitles must be an array.');
  } else {
    sheet.subtitles.forEach((sub, idx) => {
      if (!isPlainObject(sub) || !isFiniteNumber(sub.start) || !isFiniteNumber(sub.end) || sub.end <= sub.start || typeof sub.text !== 'string') {
        errors.push(`subtitles[${idx}] must include valid start, end > start, and text.`);
      }
    });
  }

  return { ok: errors.length === 0, errors, warnings };
}
