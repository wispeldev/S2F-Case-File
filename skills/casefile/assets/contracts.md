# CaseFile v3.0 Single-Source-of-Truth Contracts

This document defines the locked CaseFile v3.0 contracts for all runtime, 2D/3D rendering, semantic auto-layout,
physics, camera, audio, UI, pipeline, and QA modules.
All v3.0 additions are **100% backward-compatible** with CaseFile v1 and v2 manifests.
Machine-readable validation lives in [case.schema.json](./schema/case.schema.json),
[case-contract.js](./lib/case-contract.js), and [case-layout.js](./lib/case-layout.js).

---

## 1. Coordinate System, Multi-Surface Boards, Z-Clearance & Determinism

- **Board Space:** The evidence board surface sits on the XY plane at `z = 0`, centered at `(0, 0, 0)`.
  - Horizontal axis `+X` points right; vertical axis `+Y` points up; `+Z` points outward toward the front camera.
  - **4 Scale Presets (`BOARD_PRESETS`):** `compact` (`12 x 8`), `standard` (`16 x 10`, default), `wide` (`24 x 12`), and `mega-wall` (`34 x 14`). Explicit `board.width` / `board.height` or `board.autoSize: true` override preset dimensions deterministically.
  - **3 Board Surfaces (`BOARD_SURFACES`):** `fine-cork` *(default)*, `dark-felt`, and `slate-board`.
  - **Double-Sided Board (`board.doubleSided`):** Evidence, connections, and shots carry `side: 'front' | 'back'` (default `'front'`). Timed `board.flips[]` rotate the board assembly `180°` around its horizontal X-axis over `duration` (default `1.4s`).
- **Overlap-Aware Flush Z-Stacking & Zero Connection Clipping:**
  - `computeFlushEvidenceZ(evidence)` in [case-layout.js](./lib/case-layout.js) pins every non-overlapping item physically **flush on the board** (`z = 0.008`, <1 mm off cork) so 180° X-axis board flips never show detached/floating papers. Only genuinely overlapping items step chronologically right on top of the underlying sheet's real physical thickness (`behind: true` tucks behind earlier items).
  - Every connection runs `computeConnectionClearanceZ(fromPt, toPt, itemBounds, opts)` in [case-layout.js](./lib/case-layout.js) so catenary splines smoothly arch tightly in front of any intervening document/folder/bag with zero paper-piercing clipping and cast a floating hover shadow underneath.
- **Multi-Board Studio (`boards[]`):** Optional top-level `boards[]` array mounts `1..N` independent walnut-framed physical boards side-by-side in the same 3D detective room (`resolveMultiBoardOffsets`), each with its own `id`, `surface`, `preset`/`width`/`height`, `doubleSided`/`flips[]`, and dedicated overhead lamp. Evidence targets its board via `evidence[].boardId`, shots target via `shots[].boardId`/`focusBoard`, and cross-board `connections[]` bridge two separate boards in 3D room space.
- **Determinism:** Every procedural texture, surface grain, wear pattern, layout solution, particle, reverb IR, and audio synthesis pass derives its PRNG state from `meta.seed` (default `407`) and `board.corkSeed` (default `42`). Given the same `case.json` and timestamp `t`, `seek(t)` and `step(sec)` produce frame-identical visual and audio states.
- **Unicode & Turkish Support:** All text layers, SVG/Canvas textures, subtitles, and titles handle UTF-8 strings including all 12 Turkish Latin-Extended glyphs (`ğ Ğ ş Ş ı İ ö Ö ü Ü ç Ç`) using the local OFL fonts registered in [fonts.css](./fonts/fonts.css).

---

## 2. `case.json` Manifest Contract

See [case.schema.json](./schema/case.schema.json) for formal JSON Schema (Draft 2020-12).

### 2.1 `meta`

| Field | Type | Default | Allowed / Constraints |
|---|---|---|---|
| `id` | `string` | *(required)* | Unique slug matching `^[a-zA-Z0-9][a-zA-Z0-9_-]*$` |
| `title` | `string` | *(required)* | Non-empty case title |
| `subtitle` | `string` | `""` | Secondary label / dossier code |
| `mood` | `string` | `'noir-tungsten'` | `'noir-tungsten' \| 'cold-case' \| 'amber-archive' \| 'night-raid'` |
| `musicProfile` | `string` | `'noir-investigation'` | `MUSIC_PROFILES`: `'noir-investigation' \| 'horror-dread' \| 'mystery-curiosity' \| 'thriller-urgent' \| 'somber-tragic' \| 'uplifting-resolution' \| 'historical-archival'` |
| `quality` | `string` | `'normal'` | `QUALITY_PROFILES`: `'low' \| 'normal' \| 'high'` |
| `codec` | `string` | `'h264'` | `VIDEO_CODECS`: `'h264' \| 'h265'` |
| `duration` | `number` | *(required)* | Total timeline duration in seconds (`> 0`) |
| `fps` | `integer` | `30` | Output frame rate (`1..240`) |
| `aspect` | `string` | `'16:9'` | `'16:9' \| '9:16' \| '1:1' \| '4:5'` |
| `narrationMode` | `string` | `'silent'` | `'silent' \| 'tts' \| 'external'` |
| `roomTone` | `string` | `'lamp_hum'` | `'lamp_hum' \| 'tape_hiss' \| 'night_office' \| 'distant_rain' \| 'clock_tick' \| 'none'` |
| `externalMusic` | `string \| null` | `null` | Relative path to external music stem |
| `externalVoiceover` | `string \| null` | `null` | Relative path to external narration stem |
| `seed` | `integer` | `407` | Master deterministic PRNG seed |

### 2.2 `board`

- `preset`: `BOARD_PRESET_NAMES`: `'compact'` (`12x8`) | `'standard'` (`16x10`, default) | `'wide'` (`24x12`) | `'mega-wall'` (`34x14`)
- `surface`: `BOARD_SURFACES`: `'fine-cork'` *(default)* | `'dark-felt'` | `'slate-board'`
- `width`, `height`: `number > 0` (defaults to preset dimensions when omitted)
- `corkSeed`: `integer` (default `42`)
- `autoSize`: `boolean` (default `false`) — auto-fit board dimensions to placed evidence
- `doubleSided`: `boolean` (default `false`) — enable front/back faces with 180° X-axis flips
- `trackLamps`: `boolean | integer (1..5) | Array<[x, y, z]> | null` (default `null`) — multi-lamp overhead gallery track rail override (auto-computed for `wide`/`mega-wall` or `zones[].lamp: true` via `computeTrackLampPositions`)
- `portraitMode`: `PORTRAIT_MODES`: `'auto'` *(default)* | `'pan-strip'` | `'fill-height'` | `'vertical-board'` — controls 9:16 portrait-native framing
- `zones`: optional array of `{ id?, name, label?, side?, surface?, lamp?: boolean, bounds: [x0, y0, x1, y1] }` (default `[]`, with `x1 > x0` and `y1 > y0`)
- `flips`: optional array of `{ id: string, t: number >= 0, duration?: number > 0 (default 1.4), toSide: 'back' | 'front' }` (default `[]`)

### 2.3 `entities[]` (v3 Entity Registry)

Optional array of named investigative entities referenced by `evidence[].entityIds` and `shots[].spotlightEntity`:
- `id`: unique non-empty string
- `name`: display name
- `role`: investigative role/title (e.g. `"Lead Suspect"`, `"Shell Company"`)
- `kind`: `ENTITY_KINDS`: `'person' | 'organization' | 'location' | 'account' | 'event' | 'artifact'` (default `'person'`)
- `faction`: optional `string | null`
- `color`: accent hex color (default `'#a8161a'`)
- `portraitId`: optional `string | null` (evidence ID for primary portrait)
- `aliases`: optional `string[]`

### 2.4 `chapters[]` (v3 Long-Form Chapter Registry)

Optional array of named time slices used by `capture.py --chapter <id>` and `--stitch-chapters`:
- `id`: unique non-empty string
- `title`: human-readable chapter title
- `start`: `number >= 0` (seconds)
- `end`: `number > start` (seconds)
- `boardPreset`: optional `BOARD_PRESET_NAMES | null`
- `surface`: optional `BOARD_SURFACES | null`
- `mood`: optional `MOOD_NAMES | null`

### 2.5 `evidence[]`

Each evidence item on the board:
- `id`: unique non-empty string
- `type`: `EVIDENCE_TYPES` (**18 types**):
  - **10 Core Physical Types:** `'manila_folder' | 'typed_document' | 'newspaper_clipping' | 'polaroid' | 'sticky_note' | 'mystery_card' | 'map_schematic' | 'evidence_bag' | 'receipt' | 'tape_strip'`
  - **8 v3 Investigative Types:** `'call_log' | 'chat_printout' | 'bank_statement' | 'id_card' | 'audio_cassette' | 'contradiction_card' | 'folded_route_map' | 'multi_page_dossier'`
- `side`: `'front' | 'back'` (default `'front'`)
- `behind`: `boolean` (default `false`)
- `mass`: optional number in `[0.1, 3.0]` — defaults via `EVIDENCE_MASS_DEFAULTS`:
  `manila_folder: 1.8`, `multi_page_dossier: 1.65`, `evidence_bag: 1.4`, `audio_cassette: 1.15`, `polaroid: 0.9`,
  `contradiction_card: 0.72`, `folded_route_map: 0.68`, `map_schematic: 0.65`, `id_card: 0.6`, `mystery_card: 0.55`,
  `newspaper_clipping: 0.5`, `typed_document: 0.45`, `bank_statement: 0.42`, `call_log: 0.4`, `chat_printout: 0.35`,
  `receipt: 0.2`, `sticky_note: 0.18`, `tape_strip: 0.12`
- **Placement (Manual OR Semantic Auto-Layout):**
  - `pos`: `[x, y]` in board world units — **optional/nullable when `zone`, `cluster`, or `attachTo` is provided** (`solveBoardLayout(manifest)` deterministically resolves coordinates with zero unwanted overlap!)
  - `zone`: optional zone ID/name in `board.zones[]`
  - `cluster`: optional semantic cluster key
  - `attachTo`: optional `evidence[].id` anchor to place relative to
  - `relation`: `LAYOUT_RELATIONS | null`: `'below' | 'above' | 'left' | 'right' | 'near' | 'overlap' | null`
  - `order`: optional numeric ordering hint within a zone/cluster
  - `autoLayout`: `boolean` (default `false`)
- `entityIds`: optional `string[]` linking to `entities[].id` (drives Spotlight Isolation)
- `rotDeg`: `number` (default `0`)
- `size`: `[w, h]` positive world dimensions
- `layer`: integer `0..5` (default `0`)
- `pinColor`: `PIN_COLORS` (9 colors): `'crimson' | 'brass' | 'black' | 'ivory' | 'yellow' | 'red' | 'blue' | 'green' | 'white'` (default `'crimson'`)
- `pinBounce`: `boolean` (default `false`)
- `fastener`: `FASTENERS`: `'pushpin' | 'masking_tape' | 'paperclip' | 'staple'` (default `'pushpin'`)
- `bagProp`: `BAG_PROPS | null`: `'brass_key' | 'shell_casing' | 'receipt' | 'microfilm' | 'watch' | 'usb_drive' | null`
- `postitColor`: `POSTIT_COLORS | null`: `'yellow' | 'pink' | 'red' | 'blue' | 'green' | 'orange' | null`
- **Dynamic Lifecycle & Word-Sync:**
  - `enterAt`: `number >= 0` (seconds)
  - `enterStyle`: `'pin_slam' | 'folder_open' | 'slide_in'` (default `'pin_slam'`)
  - `unpinAt`: optional `number >= 0 | null` (pushpin pulls out along `+Z`, triggers `unpin_pull` foley)
  - `exitAt`: optional `number >= 0 | null` (item slides/lifts off the board and hides cleanly)
  - `replaceWith`: optional `evidence[].id | null` (coordinated swap transition)
  - `openAt`: optional `number | null` (folder flap reveal timestamp)
  - `pages`: optional `Array<object | string> | null` (multi-page content for `multi_page_dossier`)
  - `pageFlipAt`: optional `number[] | null` (timestamps for hinged 3D page-curl flips, triggering `page_flip` foley)
  - `wordTrigger`: optional `{ beatId?: string, word: string, offsetSec?: number, occurrence?: number } | null` (resolved to `enterAt` by `narration.py`)
- **Legacy v1 markups (preserved):** `highlightAt`, `highlightDur`, `circleAt`, `circleDur`, `stampAt`, `stampText`
- **Physical wear (`wear`):** optional `{ crinkle: 0..1, dogEar: 0..1, stains: 0..1, stapleMarks: boolean, creaseCount: 0..3 } | null`
- **Layered markups (`annotations[]`):** array of `{ id?, type, shape, color?, text?, startAt, duration?, targetLine?, box?, wordTrigger? }` where `type` in `ANNOTATION_TYPES` (`highlighter`, `grease_pencil`, `black_marker`, `pen`, `stamp`) and `shape` in `ANNOTATION_SHAPES` (`highlight`, `circle`, `cross`, `arrow`, `question`, `redact`, `strikeout`, `underline`, `bracket`, `margin_note`, `stamp`)
- `media`: optional `string | null`, `photoStyle`: `'polaroid' | 'newsprint_halftone' | 'surveillance' | 'archival_gloss'`, `photoPreset`: `PHOTO_PRESETS | null` (10 darkroom/silhouette/CCTV presets), `content`: `{ ... }`

### 2.6 `connections[]`

Physical 3D string/cord/chain links between two evidence items:
- `id`: unique non-empty string
- `fromId`, `toId`: valid `evidence[].id` references
- `side`: `'front' | 'back'` (default `'front'`)
- `material`: `CONNECTION_MATERIALS`: `'yarn' | 'rubber_band' | 'twine' | 'chain'` (default `'yarn'`; `chain` renders real interlocking 90°-rotated metallic ring links)
- `style`: `CONNECTION_STYLES`: `'solid'` *(default)* | `'conflict'` *(crimson/amber warning weave + mid-span `≠` badge)* | `'dashed'`
- `conflictLabel`: optional `string | null` (3D badge label when `style === 'conflict'`, default `'≠'`)
- `color`: hex (`#rgb` / `#rrggbb`) or named (`red`, `white`, `yellow`, `blue`, `black`, `tan`, `silver`)
- `drawAt`: `number >= 0`, `drawDur`: `number > 0`, `sag`: `number >= 0` (`0.18`), `thickness`: `number > 0` (`0.022`), `zLift`: `number >= 0` (`0.04`)
- `cutAt`: optional `number >= 0 | null` — severs the cord into two drooping hanging ends and fires `string_cut` foley
- **4-Stage Causal Choreography:** `pin1At`, `wrapAt`, `stretchAt`, `stretchDur`, `pin2At`, `pin2Bounce` (auto-derived from `drawAt`/`drawDur` when omitted)
- `wordTrigger`: optional `{ beatId?, word, offsetSec? } | null` (locks `drawAt` + 4-stage timings to spoken word via `narration.py`)

### 2.7 `shots[]`

Camera choreography segments (supports BOTH explicit `from`/`to` AND v3 semantic camera compilation via `compileShotPose`):
- `id`, `name`: unique non-empty strings
- `start`: `number >= 0`, `duration`: `number > 0`
- `move`: `SHOT_MOVES` (**13 moves**):
  `'establishing' | 'dolly-in' | 'string-track' | 'whip-pan' | 'dutch-glide' | 'orbit-inspect' | 'pullback-reveal' | 'chronological-pan' | 'snap-zoom' | 'over-pin-orbit' | 'board-flip-follow' | 'rack-focus' | 'panoramic-sweep'`
- `side`: `'front' | 'back'` (default `'front'`)
- `from`, `to`: `{ pos: [x, y, z], target: [x, y, z] }` — **optional/nullable when semantic `focus`, `compare`, `focusEvidenceId`, or `trackConnectionId` is supplied**
- `focus`: optional `evidenceId | zoneName | [x, y] | null`
- `compare`: optional `[evidenceIdA, evidenceIdB, ...] | null` (`>= 2` valid IDs for automatic two-shot/multi-card framing)
- `framing`: `SHOT_FRAMINGS | null`: `'macro' | 'tight' | 'medium' | 'two-shot' | 'cluster' | 'wide' | 'panoramic' | null`
- `spotlightEntity`: optional `entityId | null` (dims unrelated items to ~42% brightness while keeping matching `entityIds` crisp)
- `foregroundId`: optional `evidenceId | null` (foreground plane for `rack-focus` DoF pull)
- `rackFocusAt`: optional `number >= 0 | null`, `rackFocusDur`: `number > 0` (default `0.8`)
- `portraitMode`: `PORTRAIT_MODES` (`'auto' | 'pan-strip' | 'fill-height' | 'vertical-board'`, default `'auto'`)
- `trackConnectionId`, `focusEvidenceId`, `targetBounds`: optional `[w, h]` or ID references
- `fov`: `(0, 140]` (`34`), `rollDeg`: `number` (`0`), `aperture`: `number >= 0` (`1.0`), `transition`: `'cut' | 'smooth'`, `easing`: `'quintic' | 'easeInOut' | 'linear'`, `caption`: `string`

### 2.8 `titles[]`, `audioCues[]`, `subtitles[]`, `mediaCache`

- `titles[]`: `{ id, start, duration, style ('chapter' | 'lower_third' | 'date_stamp' | 'final_card'), line1, line2, typewriter }`
- `audioCues[]`: `{ t, type ('tension' | 'riser' | 'silence_drop' | 'reveal_hit' | 'archive_clip' | 'music_profile'), value (0..1), duration, clipPath?, diegeticFx? ('telephone' | 'cassette' | 'police_radio'), profile?, wordTrigger? }`
- `subtitles[]`: `{ id, start, end, text, speaker?, pauseBefore?, pauseAfter? }`
- `mediaCache`: `{ [evidenceId]: { path, hash, source ('local' | 'ai' | 'procedural'), generatedAfterGate2 } }`

---

## 3. `window.__casefile` Runtime Hook Contract

- **`ready` (`boolean`):** Remains `false` until `document.fonts.ready`, all media loads, and initial WebGL warm-up pass complete.
- **Properties:** `scene`, `camera`, `post`, `frame`, `time`, `buildMs`.
- **Methods:** `step(sec, fps = 60)`, `seek(t, fps = 60)`, `restart()`, `resume()`, `setMood(name)`, `shots()`, `evidence()`, `checkContinuity()`, `projectPoint(x, y, z)`, `renderAudioStems(durationSec, opts)`, `inspect()`, `printStats(n = 10)`.

---

## 4. Audio & Pipeline Artifacts

### 4.1 `audio_cue_sheet.json` & Foley Classes
- Validated by `validateAudioCueSheet(sheet)` (`version: 1`, `sampleRate: 48000`, `tensionCurve`, `musicCues`, `musicProfileCues`, `foley`, `archiveClips`, `subtitles`).
- **30 Locked Core `FOLEY_KINDS`:** `pin_tack` (alias `pin_slam`), `folder_open`, `folder_slide`, `paper_slap`, `paper_rustle`, `highlighter`, `wax_pencil`, `stamp_thump`, `string_stretch`, `string_twang`, `shutter_click`, `typewriter_key`, `camera_whoosh`, `pin_bounce`, `pin_wrap`, `tape_rip`, `tape_press`, `paperclip_snap`, `staple_click`, `plastic_bag_crinkle`, `metal_clink`, `receipt_flutter`, `rubber_band_snap`, `twine_pull`, `chain_rattle`, `marker_stroke`, `pen_scratch`, `board_flip`, `board_latch`, `lens_snap`.
- **4 v3 Extended Foley Classes (`EXTENDED_FOLEY_KINDS`):** `page_flip`, `string_cut`, `unpin_pull`, `cassette_click`.
- **Detective Room IR Convolution Reverb:** Pure-Float32 early reflections (8–10 taps, 4–42 ms) + damped ~0.32s wood/plaster room tail applied inside `renderFoleyOffline`.

### 4.2 `word_timings.json` (Emitted by `scripts/narration.py`)
```json
{
  "version": 1,
  "mode": "tts/edge-tts | tts/windows-sapi | silent | external",
  "words": [
    { "beatId": "sub_01", "word": "Berth", "norm": "berth", "start": 1.12, "end": 1.41 }
  ]
}
```

### 4.3 `evidence_manifest.json` (Emitted by `scripts/ingest.py`)
Includes per-item `extractedDates`, `extractedEntities`, `snippets`, `citation` (`{ sourceFile, sha256, ingestedAt }`), v3 `suggestedType`, `mediaCache`, and top-level `discoveredEntities` + `timelineHints`.

---

## 5. Offline Fonts & Safe Areas

- **Fonts:** [fonts.css](./fonts/fonts.css) binds `'CaseTypewriter'`, `'CaseNews'` (`400`, `700`), `'CaseHand'`, and `'CaseUI'` (`400`, `700`) via local relative `./*.ttf` URLs only.
- **Safe Areas:** Exported as `SAFE_AREAS` in [case-contract.js](./lib/case-contract.js) for `'16:9'`, `'9:16'`, `'1:1'`, and `'4:5'`.
