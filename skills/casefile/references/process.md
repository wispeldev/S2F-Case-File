# Process: Measure-and-Critique QA Loop & Golden Reference (`north-line-407`)

A disciplined verification loop from brief to verified master using `storyboard.py`, `measure.py`, `ab_sheet.py`, and
the `north-line-407` golden reference benchmark.

---

## 1. End-to-End Production Sequence

| Phase | Action / Script | Gate Before Moving On |
|---|---|---|
| **1. Intake & Spec** | Path 1 (`/casefile`), Path 2 (`/grill-me`), or Path 3 (`ingest.py`) -> Case Spec | Core story, mood/score, aspect, and narration mode defined |
| **2. Gate 1** | Write `<project>/story.md` | **HARD STOP (END TURN):** Explicit user approval of narrative & beat sheet |
| **3. Material & Build** | Author `case.json` (`validateCaseManifest`), check `?test` card under final lamp & DoF | `checkContinuity().ok === true`, zero console/page errors |
| **4. Gate 2** | `python <skill_dir>/scripts/storyboard.py <project>` | **HARD STOP (END TURN):** User approves `storyboard_sheet.png` + `storyboard.md` AND confirms Quality (`low`/`normal`/`high`) + Codec (`h264`/`h265`) |
| **5. Post-Gate-2 Media** *(optional)* | Generate requested AI photos into `<project>/media/cache/`, register `mediaCache`, pass through `developPhoto` | All `mediaCache` hashes valid, zero raw un-aged photos or cartoon faces |
| **6. Audio & Timing Sync** | `python <skill_dir>/scripts/narration.py <project> --mode <silent\|tts\|external>` | `voiceover.wav` + `subtitles.srt` generated, `case.json` re-validated |
| **7. Gate 3 Render** | `python <skill_dir>/scripts/capture.py <project> clip:timeline=<dur>,<fps> --quality <q> --codec <c> --audio --verify-frames 4` | Exact `ffprobe` frame count, zero frame-0 RGB leak, `-14 LUFS` / `-1.5 dBTP`, target MB & Mbps printed |
| **8. Measure & Critique** | `measure.py --strict` + `ab_sheet.py` inspection | All strict gates PASS (including `borderClean >= 0.90`) |

---

## 2. Storyboard Inspection Protocol (Gate 2)

Before presenting `storyboard_sheet.png`, `storyboard.html`, and `storyboard.md` to the user, audit every panel:

1. **Intentional Camera Language & Board Sides:** Verify shot moves (`establishing`, `dolly-in`, `string-track`,
   `chronological-pan`, `dutch-glide`, `snap-zoom`, `whip-pan`, `over-pin-orbit`, `orbit-inspect`, `board-flip-follow`,
   `pullback-reveal`) and `[FRONT]` / `[BACK]` badges match the story's chronological flow, scope, and tempo.
2. **Optical Depth & Tactile Volume:** Close-up, `over-pin-orbit`, and `dutch-glide` panels exhibit real foreground and
   background view-depth bokeh (`?dof=debug`), curved paper thickness, bulging 3D evidence bags, and tight PCSS pin shadows.
3. **Typography & Darkroom Realism:** `CaseTypewriter`, `CaseNews`, `CaseHand`, and `CaseUI` render cleanly including
   Turkish glyphs (`ğ Ğ ş Ş ı İ ö Ö ü Ü ç Ç`), and every portrait uses realistic chiaroscuro silhouettes or CCTV.
4. **Continuity:** `window.__casefile.checkContinuity()` reports zero unintended snaps, gaps, overlaps, or out-of-frame targets.

---

## 3. Calibrated Quality Gates (`scripts/measure.py`)

`measure.py` evaluates rendered PNGs or sampled MP4 frames (`--at <sec>`) against four lighting profiles (`noir`,
`cold`, `amber`, `raid`) calibrated for CaseFile v2.0's fine-pressed natural corkboard and subtle Kodak 35mm grain:

```bash
# Inspect single frame with strict exit code
python <skill_dir>/scripts/measure.py <project>/frames/overview.png --profile noir --strict

# Inspect midpoint of rendered MP4 as JSON
python <skill_dir>/scripts/measure.py <project>/frames/clip.mp4 --at 0.5 --profile noir --json - --strict
```

### Measured Optical, Material & Frame-Integrity Signals

| Metric | What It Verifies | Why It Matters |
|---|---|---|
| `lumaP5` | 5th-percentile shadow floor | Catches crushed `#000000` blacks; keeps cork & walnut legible in shadow |
| `lumaP50` | Median scene brightness | Keeps documentary exposure balanced for each mood on fine-pressed cork |
| `lumaP95` | 95th-percentile highlight ceiling | Guards against blown-out paper sheets |
| `clipPct` | Percentage of clipped white pixels | Paper stays matte; only glossy pin/plastic specular glints may peak |
| `centerToCorner` | Dome-lamp pool luminance ratio | Confirms radial overhead tungsten falloff rather than flat uniform ambient |
| `shadowRichness` | Shadow color saturation & tint retention | Verifies mood-tinted shadows instead of sterile neutral gray |
| `dofSpread` | Sharp-band vs. bokeh blur contrast | Confirms true view-depth DoF separation (`CasePost`) |
| `toothRms` | High-frequency surface micro-texture RMS | Verifies fine-pressed cork pores, paper fibre tooth, and subtle 35mm grain |
| `accentCrimsonPct` | Signature crimson accent balance | Checks pushpin/yarn/stamp red presence without flooding the frame |
| `localContrast` | Micro-contrast across typography & edges | Ensures crisp readable documents and physical paper edges |
| `borderClean` | Corner & border integrity (`0..1`, gate `>= 0.90`) | Flags leaked RGB calibration patch grids, border RGB stripes, or isolated bright stuck corner dots |

Use `--compact` for one-line batch summaries across multiple stills or video timestamps.

---

## 4. Visual Comparison & Mood Strips (`scripts/ab_sheet.py`)

Use `ab_sheet.py` during critique rounds to compare iterations honestly or check lighting moods side by side:
- **Blind / Revealed A/B Sheets:** Generates randomized `A`/`B` panels with **3x zoom crop rows** over pushpins,
  evidence bags, yarn collars, and document typography, plus a separate reveal key.
- **4-Mood Comparison Strip (`--strip`):** Composites labeled strips across `noir-tungsten`, `cold-case`,
  `amber-archive`, and `night-raid` before locking `meta.mood`.

---

## 5. Golden Reference Benchmark: `north-line-407`

`north-line-407` is CaseFile's canonical golden reference — a late-night freight-yard disappearance dossier used to
benchmark every subsystem end-to-end:
- **Manifest & Determinism:** `meta.id: "north-line-407"`, `meta.seed: 407`, `board.corkSeed: 42`, `meta.mood: "noir-tungsten"`, `meta.musicProfile: "noir-investigation"`, `meta.roomTone: "lamp_hum"`, `meta.quality: "normal"`, `meta.codec: "h264"`.
- **Full Tactile & Typography Range:** Exercises physical mass differentiation, fine-pressed cork, realistic chiaroscuro
  silhouettes/CCTV, live annotations, 4-stage causal connections, and Turkish UTF-8 placenames/witness lines in
  `CaseTypewriter`, `CaseNews`, `CaseHand`, and `CaseUI`.
- **Pipeline Verification:** Passes `validateCaseManifest()`, `checkContinuity().ok === true`, isolated `cal.h264`
  zero-RGB-leak capture, `--verify-frames 4`, `-14 LUFS`, and `measure.py --profile noir --strict` (including
  `borderClean = 1.000`).
