---
name: S2F-Case-File
description: >-
  Creative 3D detective evidence-board documentary studio for investigative timelines, cold-case explainers, thrillers,
  corporate/financial trails, historical archives, and interactive boards in any aspect ratio (16:9, portrait-native
  9:16 Reels/Shorts/TikTok with zero dead black bars, 1:1, 4:5, 4K). Powered by Three.js r187, 3 board surfaces
  (fine-cork, dark-felt, slate-board), 4 board scale presets with multi-zone track lighting, 18 tactile 3D evidence
  types (including multi-page dossiers with 3D page-flips and bulging evidence bags), Semantic Auto-Layout & Semantic
  Camera across 13 moves (including rack-focus & panoramic-sweep), entities[] Spotlight Isolation, dynamic lifecycle
  (unpin/exit/cut/conflict), 7 genre music profiles, 34 organic 3D foley sounds with Room IR convolution reverb,
  word-level narration sync, smart investigative ingest, and chaptered H.264/H.265 capture. Enforces a 3-gate
  human-in-the-loop workflow (story.md -> real 3D storyboard -> production render). Use when asked to create a
  detective board, crime wall, evidence board, red-string conspiracy board, cold case video, investigative
  documentary, or mystery timeline.
license: AGPL-3.0
compatibility: >-
  Templates run in any modern browser (Three.js r187 via importmap) with zero external font CDNs. Python scripts
  require Python 3.10+ with numpy, Pillow, Playwright (Chrome), and ffmpeg/ffprobe for capture and audio mastering
  (edge-tts and pymupdf are optional with zero-dependency fallbacks). Image generation tools are optional and strictly
  deferred until after Gate 2 storyboard approval.
metadata:
  author: CaseFile Contributors
  version: "0.0.2"
---

# CaseFile

CaseFile v3.0 is a **Creative Director's 3D Documentary Studio** — not a rigid template. It hands you a complete
physical investigative workshop: **3 board surfaces** (`fine-cork`, `dark-felt`, `slate-board`), **4 scale presets**
(`compact`, `standard`, `wide`, `mega-wall`) with visible glowing overhead dome/track lamps and plaster wall bounce,
**18 tactile 3D evidence types** (including multi-page dossiers with 3D page-flips, forensic call logs, chat printouts,
bank statements, ID cards, cassette labels, contradiction cards, route maps, and bulging ziplock bags holding 3D props),
**Semantic Auto-Layout & Semantic Camera** across **13 moves**, **Entity Spotlight Isolation**, **dynamic board
lifecycle**, **portrait-native 9:16 framing**, **7 genre scores**, **34 organic 3D foley classes in a Room IR
convolution space**, **word-level narration sync**, **smart investigative ingest**, and **chaptered long-form capture**.

**Direct by emotion, genre, and tempo.** A haunting cold case, a breakneck corporate-fraud thriller, a gritty night
raid, a forensic financial audit, or a historical archive should never look or sound alike. Choose only the surface,
scale, evidence types, fasteners, camera language, lighting mood, and score that serve the story.

Every visual surface, semantic layout, physical spring, camera trajectory, subtitle beat, and 48 kHz audio stem compiles
deterministically from a single `case.json` manifest locked by [contracts.md](assets/contracts.md) and validated by
[case-contract.js](assets/lib/case-contract.js).

---

## 1. Creative Craft Principles

Keep these physical and optical foundations alive in every film, while exercising full creative freedom over genre,
surface, color coding, pacing, and mood (technical details in [references/look.md](references/look.md)):

1. **Three Physical Surfaces, Multi-Board Studio & Glowing Practical Lamps.** Choose `fine-cork` (ultra-fine fibrous
   pressed cork granules, zero blotchy terrazzo), `dark-felt` (charcoal-forest detective wool felt), or `slate-board`
   (matte architectural slate/steel). Every scene sits against a textured plaster wall with soft wall bounce, visible
   glowing overhead dome or multi-zone track rail lamps, subtle walnut-frame rim light, and delicate beam-confined dust
   motes — zero pitch-black void.
   - **Multi-Board Scaling Rule (`boards[]`):** Never overcrowd a single board. Whenever the user requests multiple
     boards, OR when a story grows large (**>18–20 evidence items**, **>60–90 seconds**, or distinct parallel threads
     such as *Timeline*, *Suspect Network*, and *Financial Trail*), proactively expand to **`boards[]`** (2–6
     independent framed physical boards side-by-side in the same 3D room, each with its own surface, lamp, and optional
     180° flip, plus cross-board bridge strings) and/or `doubleSided: true`, and present the board architecture at
     Gate 1 (`story.md`).
   - **Flush-on-Board Z-Stacking & Flip Attachment:** Overlap-aware `computeFlushEvidenceZ` pins every non-overlapping
     item physically flush on the board (`z = 0.008`) and steps overlapping sheets cleanly by real paper thickness,
     guaranteeing zero detached/floating objects during 180° board flips.
2. **Tactile 3D Volume, Mass & 18 Evidence Types.** Evidence is never flat 2D decals. Curved 3D sheet geometry deforms
   front, back, and edge walls together across 18 types: heavy hinged `manila_folder` (`1.8`), 3D page-flipping
   `multi_page_dossier` (`1.65`), crinkled translucent ziplock `evidence_bag` (`1.4`) holding real 3D props,
   `audio_cassette`, `polaroid`, `contradiction_card`, `folded_route_map`, `call_log`, `chat_printout`, `bank_statement`,
   `id_card`, smooth-bond `sticky_note`, and thin curling `receipt`.
3. **Zero Connection Clipping, Real Hover Shadows & Metallic Chain.** Every cord (`yarn`, `rubber_band`, `twine`, and
   interlocking-ring metallic `chain`) computes `computeConnectionClearanceZ` to arch cleanly over intervening documents
   and casts a soft floating hover shadow beneath. Connections support 4-stage causal staging (`pin1At` → `wrapAt` →
   `stretchAt` → `pin2At`), `style: 'conflict'` (`≠` tension badge), and live `cutAt` severing.
4. **Semantic Auto-Layout & Semantic Camera.** Author complex walls effortlessly with `zone`, `cluster`, `attachTo`, and
   `relation` (or explicit `[x, y]`), and direct shots semantically with `focus`, `compare: [idA, idB]`, `framing`,
   `spotlightEntity`, and `rack-focus` / `panoramic-sweep` without hand-calculating raw 3D coordinates.
5. **Portrait-Native `9:16` Framing (Zero Dead Black Bars).** On vertical formats (`aspect < 0.8`), `CameraDirector`
   locks vertical board fill (~82–96% height) via `portraitMode` (`auto`, `pan-strip`, `fill-height`, `vertical-board`)
   and glides horizontally across active clusters instead of zooming out into a tiny strip in black space.
6. **Realistic Darkroom Silhouettes, Waxy Grease Pencil & Zero Cartoon Faces.** Every photograph (`local`, `procedural`,
   or post-Gate-2 `ai`) runs through `developPhoto(...)` for authentic silver-gelatin contrast and architectural CCTV
   depth — zero blank rectangles or cartoon faces. `grease_pencil` uses authentic waxy chinagraph skips over paper grain.
7. **Room IR Reverb, 7 Genre Scores & Word-Level Narration Sync.** All 34 foley classes (30 core + `page_flip`,
   `string_cut`, `unpin_pull`, `cassette_click`) sit inside the same physical detective room via deterministic pure-DSP
   early-reflection + damped wood/plaster convolution reverb, while `narration.py` emits `word_timings.json` to lock
   `wordTrigger` stamps, slams, and strings to the exact spoken word.
8. **Offline UTF-8 & Turkish Typography.** Zero external font CDNs. Local SIL OFL 1.1 TTFs (`CaseTypewriter`, `CaseNews`,
   `CaseHand`, `CaseUI`) in [fonts.css](assets/fonts/fonts.css) cover all 12 Turkish Latin-Extended glyphs
   (`ğ Ğ ş Ş ı İ ö Ö ü Ü ç Ç`) with zero HUD truncation and balanced cinema subtitle wrapping. Always wait for
   `window.__casefile.ready`.

---

## 2. Director's Creative Palette (Quick Index)

Mix and match freely to fit the story — full visual & manifest specs live in the linked references:

| Palette Domain | Available Choices | Reference |
|---|---|---|
| **3 Surfaces, 4 Presets & Multi-Board** | `fine-cork`, `dark-felt`, `slate-board`; `compact` (`12x8`), `standard` (`16x10`), `wide` (`24x12`), `mega-wall` (`34x14`) + **`boards[]` multi-board studio (2–6 independent framed boards + cross-board strings)** + `doubleSided` 180° flush-attached flip + `trackLamps` | [references/look.md](references/look.md) |
| **19 Evidence Types & Cutouts** | 10 core + 8 v3 (`call_log`, `chat_printout`, `bank_statement`, `id_card`, `audio_cassette`, `contradiction_card`, `folded_route_map`, `multi_page_dossier`) + **`cutout_prop`** (transparent chroma-keyed physical props via `scripts/extract_cutout.py`) | [references/evidence.md](references/evidence.md) |
| **Multi-Output & Audition** | Video (`capture.py`), **Scrollytelling Web Dossier (`?mode=scroll`)**, **Batch Social Carousels/Posters (`scripts/render_posters.py`)**, and **Voice/Music Audition (`scripts/audition.py`)** | [references/formats.md](references/formats.md) |
| **Layout, Entities & Lifecycle** | Semantic Auto-Layout (`zone`, `cluster`, `attachTo`, `relation`), `entities[]` registry, `spotlightEntity` isolation, `unpinAt`, `exitAt`, `replaceWith`, `cutAt`, `style: 'conflict'` | [references/evidence.md](references/evidence.md) |
| **Fasteners, Cords & Tools** | 4 fasteners (`pushpin` 9 colors + `pinBounce`, `masking_tape`, `paperclip`, `staple`); 4 cords (`yarn`, `rubber_band`, `twine`, interlocking metallic `chain`); 5 tools (`highlighter`, waxy `grease_pencil`, `black_marker`, `pen`, `stamp`) | [references/evidence.md](references/evidence.md) |
| **13 Camera Moves & Semantic Shots** | `establishing`, `dolly-in`, `string-track`, `chronological-pan`, `dutch-glide`, `snap-zoom`, `whip-pan`, `over-pin-orbit`, `orbit-inspect`, `board-flip-follow`, `pullback-reveal`, **`rack-focus`**, **`panoramic-sweep`** + `focus`/`compare`/`framing`/`portraitMode` | [references/cinematography.md](references/cinematography.md) |
| **4 Moods & 7 Genre Scores** | `noir-tungsten`, `cold-case`, `amber-archive`, `night-raid` (+ plaster bounce & glowing lamps); 7 `MUSIC_PROFILES` + mid-film `music_profile` crossfades | [references/look.md](references/look.md), [references/audio.md](references/audio.md) |
| **34 Foley + Room IR + Word-Sync** | 30 core + 4 v3 (`page_flip`, `string_cut`, `unpin_pull`, `cassette_click`), Detective Room IR convolution reverb, `word_timings.json` + `wordTrigger`, `-14 LUFS` / `-1.5 dBTP` | [references/audio.md](references/audio.md) |
| **Smart Ingest & Chapters** | Zero-dep date/entity/snippet/citation extraction (`ingest.py`) + long-form `--chapter` & `--stitch-chapters` (`capture.py`) | [references/ingest.md](references/ingest.md), [references/formats.md](references/formats.md) |

---

## 3. Three Intake Paths

> **Path Convention:** `<skill_dir>` refers to the directory containing this `SKILL.md` (whether inside a repository checkout or installed globally). Always invoke bundled scripts relative to `<skill_dir>/scripts/`.

Route every request into one of these three entry paths before writing `story.md` or `case.json`:

> **Intake Disambiguation Rule:** Check first whether the user has a local folder of real materials (Path 3). If the request omits core parameters (duration, narration mode, lighting/music mood, aspect ratio, or whether real materials exist), run Path 2 (`/grill-me`), skipping only questions the user already answered explicitly.

1. **Path 1 — Ready Idea (`/casefile <topic>`):**
   The user supplies a clear topic, premise, or beat list with core format/narration choices known. Synthesize the
   declarative **Case Spec** (Section 5) and proceed to **Gate 1 (`story.md`)**.
2. **Path 2 — Unformed / Vague Idea (`/grill-me` Interactive Interview):**
   If the prompt is open-ended or underspecified, run the structured `/grill-me` interview **one question at a time**
   with `(Recommended)` defaults ([references/workflow-gates.md](references/workflow-gates.md)) covering Theme/Era, Core
   Mystery, Tone/Voice, Duration/Pacing, Narration Mode, Aspect Ratio & Output Quality/Codec, Board Surface/Preset &
   Double-Sided option, Lighting Mood + Music Profile + Room Tone, Photo Style, and Climax Reveal. Lock answers into the
   Case Spec, then proceed to **Gate 1 (`story.md`)**.
3. **Path 3 — Real Event / External Materials (Local Folder + Smart `ingest.py`):**
   When the user provides a local directory of photographs, PDFs, notes, transcripts, spreadsheets, or audio clips, run:
   ```bash
   python <skill_dir>/scripts/ingest.py <raw_folder> --out <project_dir>
   ```
   This scans supported files recursively, normalizes web-ready media into `<project_dir>/media/`, computes SHA-256
   hashes and structured `citation` provenance, extracts candidate dates, entity names, and high-signal quote snippets,
   suggests v3 evidence types (`call_log`, `chat_printout`, `bank_statement`, `id_card`, `audio_cassette`,
   `multi_page_dossier`, etc.), and emits `evidence_manifest.json` with top-level `discoveredEntities`, `timelineHints`,
   and `mediaCache`. See [references/ingest.md](references/ingest.md). Then proceed to **Gate 1**.

---

## 4. Mandatory Human-in-the-Loop Approval Gates (HARD STOPS)

**RULE: NEVER skip directly to final video rendering.** Every CaseFile project MUST pass three sequential gates with
explicit user approval at Gate 1 and Gate 2. Exact templates live in
[references/workflow-gates.md](references/workflow-gates.md).

> **Turn-Boundary Anti-Bypass Rule:** Even if the user writes *"make me a 30s video about X"* or *"render it now"*,
> you MUST **end your turn** after presenting Gate 1 (`story.md`) and wait for a real user reply, and you MUST **end
> your turn** after presenting Gate 2 (`storyboard_sheet.png` + `storyboard.md`) and wait for a real user reply.
> **Never** chain Gate 1 → Gate 2 → Gate 3 within a single turn unless the user explicitly writes `"skip Gate 1"` or
> `"skip Gate 2"` in the conversation.

### Gate 1 — Story & Narration Script (`story.md`) — HARD STOP

Write `<project>/story.md` containing:
- Case premise, dossier metadata (`id`, `title`, `subtitle`, `surface`, `preset`, `mood`, `musicProfile`, `roomTone`,
  `duration`, `aspect`, `narrationMode`, `doubleSided`, `quality`, `codec`), `entities[]` cast (and `chapters[]` if long-form),
- Numbered beat sheet (`01..NN`) with timestamps, spoken narration / subtitle text, `pauseBefore`/`pauseAfter`, chosen
  evidence items/fasteners/annotations (plus any `wordTrigger`, `pageFlipAt`, `unpinAt`/`exitAt`), connections (`style`,
  `cutAt`), board flips (if any), and dramatic audio cues (`music_profile`, `riser`, `silence_drop`, `reveal_hit`).

**HARD STOP — END TURN.** Present `story.md` to the user and wait for an explicit user reply approving or revising the
script before authoring `case.json` or running `storyboard.py`.

### Gate 2 — Real 3D Multi-Panel Storyboard (`scripts/storyboard.py`) — HARD STOP

After explicit Gate 1 approval, author `<project>/case.json` (using procedural noir silhouettes/CCTV or ingested local
media — **never** generate AI images before Gate 2) and validate it via `validateCaseManifest()`. For `tts` or
`external` narration modes, run `<skill_dir>/scripts/narration.py <project_dir> --mode <tts|external>` right away so
`word_timings.json` is emitted and shot/evidence/`wordTrigger` timings lock to actual spoken durations before capturing
the storyboard. Then run the real 3D pre-shoot:

```bash
python <skill_dir>/scripts/storyboard.py <project_dir>
```

This launches headless Chrome against the real Three.js scene, awaits `window.__casefile.ready`, seeks to every shot's
`heroTime`, and generates:
- `storyboard_sheet.png` (dark-documentary multi-panel grid displaying board `SURFACE` & `PRESET`, timestamp badges,
  `[FRONT]`/`[BACK]` side pills, and color-coded `[MOVE]` badges for all 13 moves including `rack-focus` & `panoramic-sweep`)
- `storyboard.html` (interactive reviewer with Move + Side filters, semantic framing tags, and keyboard lightbox)
- `storyboard.md` (structured Gate 2 approval table)

**Mandatory per-shot fields in `storyboard.md` / Gate 2 review:**
1. **Board Side & 3D Camera Angle** (`front | back`, `from -> to` or semantic `focus`/`compare`/`framing`)
2. **Camera Move** (one of the 13 `SHOT_MOVES`)
3. **Focal Point & Spotlight** (`focus`/`compare`/`focusEvidenceId`/`trackConnectionId`, optional `spotlightEntity`)
4. **DoF / Aperture & FOV** (`aperture`, `fov`, `rollDeg`, `foregroundId`/`rackFocusAt` if `rack-focus`)
5. **Transition & Easing** (`cut | smooth`, `quintic | easeInOut | linear`)
6. **Evidence, Connections, Lifecycle & Flips** (`enterAt`, `unpinAt`/`exitAt`, `pageFlipAt`, `cutAt`, annotations, flips)

**HARD STOP — END TURN.** Show `storyboard_sheet.png` and `storyboard.md` to the user, and **ask the user to confirm
Gate 2 AND their preferred export Quality (`low` / `normal` / `high`) and Codec (`h264` / `h265`)** before Gate 3
rendering (unless already locked during `/grill-me`). Wait for an explicit user reply.

> **Post-Gate-2 Optional AI Photo Rule:** If the user wants AI-generated evidence imagery via an image tool, generate
> those images **only AFTER Gate 2 approval**. Save them under `<project>/media/cache/`, record them in `case.json`
> `mediaCache` with `source: "ai"` and `generatedAfterGate2: true`, and pass every image through `developPhoto(...)`.

### Gate 3 — Quality/Codec Confirmation, Full Production Render & Delivery

Only after explicit Gate 2 approval (and quality/codec confirmation, plus any post-Gate-2 photo development):

> **Pre-Render Quality & Codec Prompt:** Confirm the user's choice before encoding (defaults read from `case.json` `meta`
> and overridden by CLI flags):
> - **Quality (`--quality`):** `low` (fast compact draft, ~8–12 MB / 35s), `normal` *(Recommended — crisp BT.709,
>   **~15–25 MB** for 34–36s 1080p or 9:16)*, or `high` (master archival bitrate, ~40–65 MB / 35s).
> - **Codec (`--codec`):** `h264` *(Recommended — universal playback everywhere)* or `h265` (`hevc` alias — ~30–40%
>   smaller files for modern devices & archives).

1. **Narration, Word-Level Timing Sync & `wordTrigger` Resolution (if `silent` or after edits):**
   ```bash
   python <skill_dir>/scripts/narration.py <project_dir> --mode <silent|tts|external>
   ```
2. **Final Deterministic Capture & `-14 LUFS` Audio Mastering (Zero RGB Leak):**
   ```bash
   python <skill_dir>/scripts/capture.py <project_dir> clip:timeline=<duration>,<fps> --size 1080p --quality normal --codec h264 --audio --verify-frames 4
   ```
   *(For multi-chapter long-form films, render per chapter with `--chapter <chapter_id>` and concatenate cleanly with `--stitch-chapters`.)*
3. **Strict Metric, Border-Clean & Continuity Verification:**
   ```bash
   python <skill_dir>/scripts/measure.py <project_dir>/frames/overview.png --profile noir --strict
   python <skill_dir>/scripts/measure.py <project_dir>/frames/clip.mp4 --at 0.5 --profile noir --strict
   ```

---

## 5. Declarative Case Spec Template

Write this spec block at the top of `<project>/story.md` or your working plan before authoring `case.json`:

```text
BRIEF        <topic / intake path / local folder / user constraints>
SUBJECT      <case id, title, subtitle, era, core mystery & climax reveal>
BOARD        <surface (fine-cork|dark-felt|slate-board), preset (compact|standard|wide|mega-wall), zones[], trackLamps, doubleSided & flips[]>
MOOD         <noir-tungsten | cold-case | amber-archive | night-raid>, <roomTone>
SCORE        <musicProfile (7 genres) + any mid-film music_profile crossfades>
FORMAT       <aspect (16:9|9:16|1:1|4:5), portraitMode, size, fps, durationSec, chapters[], quality (low|normal|high), codec (h264|h265)>
ENTITIES     <entities[] cast (person|organization|location|account|event|artifact) + spotlightEntity beats>
EVIDENCE     <items across the 18 types, semantic layout hints or pos, fasteners, wear, bagProps, pages/pageFlipAt, unpinAt/exitAt, annotations[], wordTrigger>
CONNECTIONS  <yarn/rubber_band/twine/chain links A->B, style (solid|conflict|dashed), cutAt, colors, 4-stage causal timings>
CAMERA       <shots across the 13 moves, side (front|back), semantic focus/compare/framing/rackFocusAt or from/to>
TYPOGRAPHY   <titles (chapter/lower_third/date_stamp/final_card) & UTF-8 subtitles>
AUDIO        <narrationMode (silent|tts|external), word_timings.json, Room IR reverb, 34 foley classes, audioCues, -14 LUFS>
QA           <storyboard_sheet.png, measure.py --strict (incl. borderClean), zero RGB leak, MB/Mbps check>
```

---

## 6. Reference Routing Table

| Task / Question | Reference | Primary Code / Script |
|---|---|---|
| 3 surfaces, 4 presets, track lamps, plaster bounce, zero-clipping cords, `CasePost` | [references/look.md](references/look.md) | `assets/lights.json`, `assets/lib/casekit-3d.js` |
| 13 camera moves, semantic shots, `rack-focus`, `spotlightEntity`, portrait-native `9:16` | [references/cinematography.md](references/cinematography.md) | `assets/lib/case-motion.js`, `assets/lib/case-board.js` |
| 18 evidence types, semantic auto-layout, `entities[]`, dynamic lifecycle, fasteners, cords | [references/evidence.md](references/evidence.md) | `assets/lib/casekit-2d.js`, `assets/lib/case-layout.js` |
| 7 genre scores, 34 3D foley classes, Room IR reverb, word-level sync, `-14 LUFS`, `.srt` | [references/audio.md](references/audio.md) | `assets/lib/case-sound.js`, `assets/lib/case-music.js`, `scripts/narration.py` |
| `/grill-me` interview, Quality/Codec prompt & Gate 1/2/3 hard stops | [references/workflow-gates.md](references/workflow-gates.md) | `scripts/storyboard.py` |
| Smart local ingestion (dates, entities, snippets, citations, `mediaCache`) | [references/ingest.md](references/ingest.md) | `scripts/ingest.py` |
| Portrait-native `9:16`, `--chapter`/`--stitch-chapters`, `--quality`/`--codec`, zero-leak capture | [references/formats.md](references/formats.md) | `scripts/capture.py`, `assets/lib/case-contract.js` |
| QA loop, `measure.py` (`borderClean`), `ab_sheet.py`, `north-line-407` benchmark | [references/process.md](references/process.md) | `scripts/measure.py`, `scripts/ab_sheet.py` |
| Exact v3.0 JSON schema, `window.__casefile` API, `audio_cue_sheet.json`, `word_timings.json` | [assets/contracts.md](assets/contracts.md) | `assets/schema/case.schema.json`, `assets/lib/case-contract.js` |

---

## 7. Pre-Delivery QA Checklist

- [ ] `validateCaseManifest(manifest)` returns `ok: true` with zero errors (`case-contract.js`).
- [ ] `window.__casefile.ready` becomes `true` only after `document.fonts.ready`, media load, and initial WebGL render.
- [ ] `window.__casefile.checkContinuity()` returns `ok: true` (zero unintended snaps, gaps, overlaps, or out-of-frame focal targets).
- [ ] Gate 1 (`story.md`) and Gate 2 (`storyboard_sheet.png`, `storyboard.html`, `storyboard.md`) explicitly approved by the user, and Quality (`low`/`normal`/`high`) + Codec (`h264`/`h265`) confirmed before Gate 3 render.
- [ ] Every photo (`local`, `procedural`, or post-Gate-2 `ai`) routed through `developPhoto` with zero cartoon faces and registered in `mediaCache`.
- [ ] All 12 Turkish Latin-Extended glyphs render cleanly using bundled OFL TTFs (`fonts.css`) with zero clipped HUD titles.
- [ ] Deliverable captured at target `--size`, `--quality`, `--codec` with isolated `cal.h264` calibration (zero RGB patch leak on frame 0), verified `ffprobe` frame count, sensible file size (MB / Mbps), and `-14 LUFS` / `-1.5 dBTP` audio master.
- [ ] `measure.py --strict` passes (including `borderClean >= 0.90`) on key stills and rendered MP4 (`--at 0.5`).

---

## 8. Gotchas

- **Do not bypass `document.fonts.ready`:** Capturing before local TTFs finish loading causes headless Chrome to render fallback system fonts. Always wait on `window.__casefile.ready`.
- **Clamp live delta steps, never deterministic seeks:** Real-time preview clamps `dt` to `[0, 0.05]`; automated capture MUST use `restart(); seek(t, fps)` or `step(1 / fps, fps)`.
- **Portrait-native `9:16` needs `focus` or `targetBounds`:** On tall `9:16` exports, `CameraDirector` fills 82–96% of portrait height and sweeps horizontally instead of shrinking into dead black bars; populate `focus`, `compare`, or `targetBounds` for tight mobile readability.
- **Audio & word-trigger sync runs before final capture:** Running `narration.py` updates `case.json` timestamps and resolves `wordTrigger` entries from `word_timings.json`; re-check `checkContinuity()` if you adjust timings afterward.
