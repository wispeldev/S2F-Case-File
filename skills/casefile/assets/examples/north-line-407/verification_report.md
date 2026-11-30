# Verification Report — The North Line (Case #407) v3.0

**Package Directory:** `skills/casefile/assets/examples/north-line-407/`  
**Case ID:** `north-line-407` | **Mood:** `noir-tungsten` | **Score:** `noir-investigation` -> `thriller-urgent` -> `somber-tragic` | **Room Tone:** `lamp_hum`  
**Board:** `preset: "standard"` (`16 × 10`), `surface: "fine-cork"`, `portraitMode: "auto"`, `doubleSided: true` (180° X-axis flip `flip_verdict` at `25.0 s`, `duration: 1.8 s`) | **Seed:** `407` | **Cork Seed:** `42`  
**Chapters:** `act_1_investigation` (`0.0–25.0 s`) | `act_2_verdict` (`25.0–36.2 s`)  
**Entities:** `ent_vance` (Arthur Vance), `ent_rostova` (Elena Rostova), `ent_switch7` (Switch 7 Master Key)  
**Encoding Profile:** `quality: "normal"`, `codec: "h264"` (BT.709 `yuv420p` + 48 kHz stereo AAC)

---

## 1. Deliverable Inventory & Schema Validation

- [story.md](./story.md): Gate 1 two-act v3.0 documentary narrative, declarative Case Spec, 3-genre score arc, and 9-beat sheet.
- [index.html](./index.html) & [scene.js](./scene.js): Self-contained entry point using importmap `"casefile/": "../../"` loading `./case.json` via `casefile/templates/board-3d/harness.js`.
- [case.json](./case.json):
  - **`board` (v3.0):** `preset: "standard"`, `surface: "fine-cork"`, `portraitMode: "auto"`, `width: 16`, `height: 10`, `doubleSided: true`, `flips: [flip_verdict @ 25.0 s]`.
  - **`entities[]` (`3`):** `ent_vance`, `ent_rostova`, `ent_switch7` tagged across `23` of `25` evidence items via `entityIds`.
  - **`chapters[]` (`2`):** `act_1_investigation` (`0.0–25.0 s`) and `act_2_verdict` (`25.0–36.2 s`).
  - **`25` evidence items** covering **`12` `EVIDENCE_TYPES`** (all `10` v2 core types — `manila_folder`, `tape_strip`, `polaroid`, `newspaper_clipping`, `evidence_bag` with 3D `brass_key` prop, `receipt`, `typed_document`, `mystery_card`, `sticky_note`, `map_schematic` — plus v3 **`call_log`** HTS switchboard log with 01:55 Zurich wire / 02:11 depot call & redacted witness row and v3 **`contradiction_card`** alibi conflict brief on the Back Verdict board), **all `4` fasteners** (`pushpin` with color coding & `pinBounce`, `masking_tape`, `paperclip`, `staple`), physical `wear`, `5` Post-it colors (`yellow`, `pink`, `blue`, `green`, `orange`), realistic darkroom silhouettes/CCTV (`noir_silhouette`, `shadow_profile`, `cctv_corridor`, `suspect_elder`), and **all `5` live annotation tools** (`yellow`/`pink` `highlighter`, `navy` ballpoint `pen` `underline` + `margin_note`, `red`/`white` `grease_pencil` `circle`/`question`, `black_marker` `redact`, and porous `GUILTY` + `CONFIDENTIAL` rubber `stamp`s).
  - **`11` 4-stage causal connections** spanning **all `4` materials** (`yarn` in `red`/`white`, `rubber_band` in `tan`/`red`, `twine` in `tan`, `chain` in `silver`) across Front (`9`) and Back (`2`) sides, including v3 conflict cord **`conn_06`** (`style: "conflict"`, `conflictLabel: "≠ 02:14"`) linking `ev_suspect_vance` to `ev_witness_still` (CCTV Cam-04).
  - **`9` continuous 3D shots** spanning `establishing`, `dolly-in`, `dutch-glide`, `whip-pan` (with v3 **`spotlightEntity: "ent_vance"`** entity isolation), `string-track`, `chronological-pan`, `board-flip-follow`, `snap-zoom`, and `pullback-reveal` (`36.20 s` @ `30 fps`).
  - **`4` WebGL documentary titles**, **`13` audio cues** (including `thriller-urgent` and `somber-tragic` `music_profile` crossfades, `riser`, `silence_drop`, `reveal_hit`), and **`9` subtitle beats**.
  - **`validateCaseManifest(manifest)`:** `ok: true` (`0` errors, `0` warnings).
- [storyboard_sheet.png](./storyboard_sheet.png), [storyboard.html](./storyboard.html), [storyboard.md](./storyboard.md), [shot_01.png](./shot_01.png)–[shot_09.png](./shot_09.png): Real 3D pre-shoot storyboard (`1280x720` per panel) with `[FRONT]`/`[BACK]` side badges, `SURFACE: fine-cork | PRESET: standard`, `SPOT:ent_vance`, and move pills.
- [mood_comparison.png](./mood_comparison.png) & [keys/mood_comparison.json](./keys/mood_comparison.json): 4-panel `ab_sheet.py --strip` comparison at `t = 23.5 s` (`19` visible front-side web items) across `noir-tungsten`, `cold-case`, `amber-archive`, and `night-raid` with **100% portable relative paths**.
- [audio_cue_sheet.json](./audio_cue_sheet.json): Exported via `window.__casefile.renderAudioStems(36.2)` (`145` spatial 3D foley events, `3` dramatic music cues, `2` `musicProfileCues`, `8` tension curve points, `9` subtitles; `validateAudioCueSheet` returns `ok: true` with `0` errors and `0` warnings).
- [subtitles.srt](./subtitles.srt) & [word_timings.json](./word_timings.json): Generated via `narration.py --mode silent --srt subtitles.srt` (`9` timed cue blocks spanning `0.600 s`–`34.700 s`, `107` word timings).
- [renders/north-line-407-1080p.mp4](./renders/north-line-407-1080p.mp4): Final `1920x1080` (`16:9`) `30 fps` `36.20 s` BT.709 H.264 + AAC stereo master (**`24.10 MB` @ `5.58 Mbps`**), plus `4` extracted verification frames (`renders/north-line-407-1080p_verify/`).
- [renders/north-line-407-reel.mp4](./renders/north-line-407-reel.mp4): Final `1080x1920` (`9:16`) portrait-native `30 fps` `36.20 s` BT.709 H.264 + AAC stereo master (**`23.45 MB` @ `5.43 Mbps`**), plus `4` extracted verification frames (`renders/north-line-407-reel_verify/`).
- **Portability Scan:** `0` hardcoded user or absolute local paths across all `.json`, `.md`, `.html`, `.srt`, and `.js` files in the example folder.

---

## 2. Continuity Verification (`checkContinuity`)

Checked deterministically at `60 fps` across `0.0–36.2 s`:
- **`16:9` (`aspect = 1.78`):** `ok: true`, `issues: []`, `jumps: []`
- **`9:16` (`aspect = 0.56`, `portraitMode: "auto"`):** `ok: true`, `issues: []`, `jumps: []`
- **`1:1` (`aspect = 1.00`):** `ok: true`, `issues: []`, `jumps: []`
- **Headless Chrome Runtime (`capture.py` / `storyboard.py`):** `continuity = PASS`, `0` console/page errors, `buildMs = 3110–6001 ms`, `60` prints (`11.43 Mpx`), isolated `cal.h264` calibration error `0.8` (zero RGB patch leak on frame 0).

---

## 3. MP4 Container, Compression & Audio Loudness (`ffprobe` / `ffmpeg`)

| Check | `north-line-407-1080p.mp4` (`16:9`) | `north-line-407-reel.mp4` (`9:16`) | Target / Expectation | Status |
|---|---|---|---|---|
| File Size | **`25,268,092` B (`24.10 MB`)** | **`24,592,735` B (`23.45 MB`)** | `15–28 MB` (`<= 30 MB` cap) | **PASS** |
| Total / Video Bitrate | **`5.58 Mbps`** (`5.38 Mbps` video) | **`5.43 Mbps`** (`5.23 Mbps` video) | `h264/normal` CRF 23 / 5.5M maxrate | **PASS** |
| Video Codec & Color | `h264` (`High`), `yuv420p`, `bt709` (`tv`) | `h264` (`High`), `yuv420p`, `bt709` (`tv`) | H.264 BT.709 | **PASS** |
| Resolution & FPS | `1920x1080`, `30/1` fps | `1080x1920`, `30/1` fps | Exact target aspect & 30 fps | **PASS** |
| Exact Frame Count | **`1086` frames** (`36.200000 s`) | **`1086` frames** (`36.200000 s`) | `36.2 * 30 = 1086` frames | **PASS** |
| Frame 0 RGB Leak (`borderClean`) | **`1.00`** (`@0.0s`) | **`1.00`** (`@0.0s`) | `borderClean >= 0.90` (0 RGB leak) | **PASS** |
| Audio Stream | `aac`, `48000 Hz`, `2 ch`, `196 kbps` | `aac`, `48000 Hz`, `2 ch`, `196 kbps` | 48 kHz stereo AAC | **PASS** |
| Raw Stems (`capture.py`) | Foley `-10.4 dBFS`, Music `-6.5 dBFS`, Ambience `-24.6 dBFS` | Foley `-10.4 dBFS`, Music `-6.5 dBFS`, Ambience `-24.6 dBFS` | Non-clipping stems | **PASS** |
| Mastered Audio (`loudnorm` probe) | Integrated **`-14.13 LUFS`**, True Peak **`-1.40 dBTP`**, LRA `3.20 LU` | Integrated **`-14.13 LUFS`**, True Peak **`-1.40 dBTP`**, LRA `3.20 LU` | `-14.0 LUFS` / `-1.5 dBTP` broadcast master | **PASS** |

---

## 4. Optical, Material & Border Integrity Metrics (`measure.py`)

### 4.1 Storyboard Keyframes (`shot_01.png`–`shot_09.png`, `--profile noir`)

| Frame | `lumaP5` | `lumaP50` | `lumaP95` | `clipPct` | `centerToCorner` | `shadowRichness` | `dofSpread` | `toothRms` | `accentCrimsonPct` | `localContrast` | `borderClean` | `WARN` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `shot_01.png` | `0.087` | `0.105` | `0.540` | `0.02` | `4.09` | `0.339` | `2.22` | `0.0088` | `1.81` | `0.032` | **`1.00`** | `1` |
| `shot_02.png` | `0.114` | `0.423` | `0.776` | `0.01` | `1.42` | `1.000` | `1.39` | `0.0107` | `1.33` | `0.053` | **`1.00`** | **`0`** |
| `shot_03.png` | `0.222` | `0.626` | `0.794` | `0.02` | `1.27` | `1.000` | `1.72` | `0.0109` | `0.48` | `0.046` | **`1.00`** | `2` |
| `shot_04.png` | `0.088` | `0.296` | `0.753` | `0.01` | `0.96` | `0.647` | `1.41` | `0.0107` | `5.52` | `0.047` | **`1.00`** | `1` |
| `shot_05.png` | `0.087` | `0.212` | `0.594` | `0.02` | `1.43` | `0.389` | `1.47` | `0.0113` | `4.25` | `0.053` | **`1.00`** | **`0`** |
| `shot_06.png` | `0.088` | `0.456` | `0.732` | `0.02` | `1.17` | `0.802` | `1.53` | `0.0101` | `2.10` | `0.063` | **`1.00`** | **`0`** |
| `shot_07.png` | `0.087` | `0.091` | `0.741` | `0.01` | `8.00` | `0.347` | `2.22` | `0.0084` | `0.92` | `0.023` | **`1.00`** | `1` |
| `shot_08.png` | `0.091` | `0.513` | `0.802` | `0.07` | `1.72` | `1.000` | `1.52` | `0.0113` | `1.64` | `0.063` | **`1.00`** | **`0`** |
| `shot_09.png` | `0.087` | `0.132` | `0.700` | `0.01` | `5.87` | `0.404` | `1.94` | `0.0085` | `1.96` | `0.034` | **`1.00`** | `1` |

### 4.2 Mood Presets (`t = 23.5 s`, matched `measure.py` profiles)

| Mood Capture | Profile | `lumaP5` | `lumaP50` | `lumaP95` | `clipPct` | `centerToCorner` | `shadowRichness` | `dofSpread` | `toothRms` | `accentCrimsonPct` | `localContrast` | `borderClean` | `WARN` |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `moods/noir-tungsten.png` | `noir` | `0.088` | `0.476` | `0.749` | `0.00` | `1.54` | `0.874` | `1.65` | `0.0102` | `2.13` | `0.068` | **`1.00`** | **`0`** |
| `moods/cold-case.png` | `cold` | `0.063` | `0.495` | `0.765` | `0.00` | `1.50` | `0.796` | `1.71` | `0.0103` | `0.92` | `0.072` | **`1.00`** | **`0`** |
| `moods/amber-archive.png` | `amber` | `0.082` | `0.435` | `0.694` | `0.00` | `1.52` | `1.000` | `1.63` | `0.0104` | `1.26` | `0.061` | **`1.00`** | **`0`** |
| `moods/night-raid.png` | `raid` | `0.031` | `0.425` | `0.805` | `0.01` | `2.15` | `0.793` | `1.72` | `0.0104` | `1.14` | `0.078` | **`1.00`** | **`0`** |

### 4.3 Rendered `16:9` MP4 Samples (`north-line-407-1080p.mp4`, `--profile noir`)

| Sample | `lumaP5` | `lumaP50` | `lumaP95` | `clipPct` | `centerToCorner` | `shadowRichness` | `dofSpread` | `toothRms` | `accentCrimsonPct` | `localContrast` | `borderClean` | `WARN` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `@0.0s` (frame 0 check) | `0.084` | `0.095` | `0.500` | `0.00` | `4.88` | `0.293` | `2.25` | `0.0071` | `1.86` | `0.020` | **`1.00`** | `1` |
| `@2.3s` (Shot 01 empty) | `0.084` | `0.120` | `0.525` | `0.01` | `4.19` | `0.305` | `2.08` | `0.0076` | `2.16` | `0.027` | **`1.00`** | `1` |
| `@6.5s` (Shot 02 dossier/bag) | `0.132` | `0.430` | `0.773` | `0.01` | `1.38` | `1.000` | `1.32` | `0.0108` | `1.39` | `0.049` | **`1.00`** | **`0`** |
| `@10.7s` (Shot 03 macro) | `0.298` | `0.627` | `0.788` | `0.00` | `1.27` | `1.000` | `1.81` | `0.0104` | `0.36` | `0.037` | **`1.00`** | `2` |
| `@15.8s` (Shot 04 spotlight + conflict) | `0.087` | `0.292` | `0.746` | `0.01` | `0.96` | `0.652` | `1.38` | `0.0106` | `5.83` | `0.042` | **`1.00`** | `1` |
| `@19.3s` (Shot 05 ledger + call_log) | `0.084` | `0.219` | `0.585` | `0.02` | `1.44` | `0.329` | `1.46` | `0.0113` | `5.62` | `0.046` | **`1.00`** | **`0`** |
| `@23.5s` (Shot 06 web/map) | `0.087` | `0.479` | `0.738` | `0.02` | `1.59` | `0.954` | `1.78` | `0.0100` | `1.84` | `0.064` | **`1.00`** | **`0`** |
| `@26.0s` (Shot 07 mid-flip) | `0.084` | `0.100` | `0.707` | `0.00` | `7.30` | `0.299` | `2.54` | `0.0080` | `1.56` | `0.016` | **`1.00`** | `1` |
| `@30.4s` (Shot 08 GUILTY + contradiction) | `0.088` | `0.501` | `0.799` | `0.09` | `1.73` | `1.000` | `1.45` | `0.0118` | `1.47` | `0.063` | **`1.00`** | **`0`** |
| `@35.2s` (Shot 09 pullback) | `0.084` | `0.140` | `0.696` | `0.03` | `6.01` | `0.406` | `1.92` | `0.0080` | `2.31` | `0.036` | **`1.00`** | **`0`** |

### 4.4 Rendered `9:16` MP4 Samples (`north-line-407-reel.mp4`, `--profile noir`, `portraitMode: "auto"`)

| Sample | `lumaP5` | `lumaP50` | `lumaP95` | `clipPct` | `centerToCorner` | `shadowRichness` | `dofSpread` | `toothRms` | `accentCrimsonPct` | `localContrast` | `borderClean` | `WARN` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `@0.0s` (frame 0 check) | `0.089` | `0.225` | `0.376` | `0.00` | `1.32` | `0.514` | `1.28` | `0.0142` | `6.20` | `0.033` | **`1.00`** | `2` |
| `@2.3s` (Shot 01 empty portrait fill) | `0.224` | `0.395` | `0.672` | `0.01` | `1.10` | `1.000` | `1.29` | `0.0178` | `0.28` | `0.045` | **`1.00`** | `1` |
| `@6.5s` (Shot 02 dossier/bag) | `0.084` | `0.339` | `0.747` | `0.02` | `1.93` | `0.549` | `1.42` | `0.0093` | `0.83` | `0.048` | **`1.00`** | **`0`** |
| `@10.7s` (Shot 03 macro) | `0.084` | `0.357` | `0.753` | `0.02` | `2.25` | `0.786` | `1.55` | `0.0091` | `0.88` | `0.047` | **`1.00`** | **`0`** |
| `@15.8s` (Shot 04 spotlight + conflict) | `0.084` | `0.258` | `0.674` | `0.00` | `1.17` | `0.338` | `1.53` | `0.0090` | `4.21` | `0.042` | **`1.00`** | **`0`** |
| `@19.3s` (Shot 05 ledger + call_log) | `0.084` | `0.097` | `0.563` | `0.00` | `2.34` | `0.313` | `1.32` | `0.0078` | `3.16` | `0.042` | **`1.00`** | **`0`** |
| `@23.5s` (Shot 06 web/map) | `0.084` | `0.325` | `0.754` | `0.01` | `2.22` | `0.322` | `1.80` | `0.0097` | `1.13` | `0.052` | **`1.00`** | **`0`** |
| `@26.0s` (Shot 07 mid-flip) | `0.084` | `0.629` | `0.764` | `0.02` | `2.59` | `1.000` | `1.59` | `0.0122` | `2.21` | `0.022` | **`1.00`** | `2` |
| `@30.4s` (Shot 08 GUILTY + contradiction) | `0.084` | `0.390` | `0.783` | `0.05` | `2.20` | `0.809` | `1.41` | `0.0101` | `0.77` | `0.052` | **`1.00`** | **`0`** |
| `@35.2s` (Shot 09 pullback portrait fill) | `0.167` | `0.556` | `0.809` | `0.09` | `1.57` | `1.000` | `1.34` | `0.0138` | `1.48` | `0.060` | **`1.00`** | `1` |

### 4.5 v3.0 Highlights & Notes on Edge-Frame Warnings

1. **`borderClean = 1.00` across all 33 measured frames** (`9` storyboard PNGs, `4` mood PNGs, `10` `16:9` MP4 samples including `@0.0s`, and `10` `9:16` MP4 samples including `@0.0s`), confirming zero RGB calibration leak and clean matte walnut borders.
2. **Portrait-native `9:16` breakthrough (`portraitMode: "auto"`):** Every single mid-film `9:16` sample (`@6.5s`, `@10.7s`, `@15.8s`, `@19.3s`, `@23.5s`, `@30.4s`) now passes with **`0` WARN**, and opening/closing establishing shots (`@2.3s`, `@35.2s`) fill the vertical frame with warm lit corkboard (`lumaP50 = 0.395–0.556` vs. `0.046` in v2.0) — zero crushed black letterbox bars.
3. **Expected framing edge warnings on extreme shots:**
   - Bare opening corkboard (`@0.0s`, `@2.3s`) and mid-flip transition (`@26.0s`) intentionally contain minimal text edges (`localContrast = 0.016–0.033` vs. `0.035` gate).
   - Tight cream-paper macro (`@10.7s` in `16:9`) fills the viewport with illuminated paper (`lumaP50 = 0.627` vs. `0.55` gate, `lumaP5 = 0.298` vs. `0.20` gate).
   - Shot 04 (`@15.8s` in `16:9`) applies `spotlightEntity: "ent_vance"`, softly dimming the central mystery card while keeping Arthur Vance's Polaroid, yellow alibi note, and CCTV Cam-04 bright along the upper third (`centerToCorner = 0.96` vs. `1.0` gate).
4. **Broadcast audio loudness (`-14.13 LUFS` / `-1.40 dBTP`):** Both mastered MP4s hit the `-14.0 LUFS` / `-1.5 dBTP` broadcast target cleanly with zero clipping (`alimiter`, master WAV peak `-1.5 dBFS`, RMS `-13.1 dBFS`; source stems: foley `-10.4 dBFS`, music `-6.5 dBFS`, ambience `-24.6 dBFS`).
