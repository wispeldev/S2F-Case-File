# S2F-Case-File (`v0.0.1`)

**English** | [Türkçe](README.tr.md) | [Changelog](CHANGELOG.md)

**S2F-Case-File** is an Agent Skill and zero-build Three.js 3D documentary engine that turns a case brief, `/grill-me` interview, or local evidence folder into an interactive detective investigation board and broadcast-mastered `16:9` / portrait-native `9:16` video.

---

## Visual Showcase (*The North Line — Case #407*)

| 3D Opening & Overhead Lamp | 16:9 Evidence & Metallic Chain | Portrait-Native 9:16 (Zero Black Bars) |
|---|---|---|
| ![Establishing Shot](skills/casefile/assets/examples/north-line-407/shot_01.png) | ![Back Verdict & Chain](skills/casefile/assets/examples/north-line-407/renders/north-line-407-1080p_verify/v_04_33.30s.png) | ![9:16 Portrait](skills/casefile/assets/examples/north-line-407/renders/north-line-407-reel_verify/v_02_13.03s.png) |

### Real 3D Pre-Shoot Storyboard (Gate 2)
![Gate 2 Storyboard](skills/casefile/assets/examples/north-line-407/storyboard_sheet.png)

### 4 Calibrated Lighting Moods
![4 Lighting Moods](skills/casefile/assets/examples/north-line-407/mood_comparison.png)

---

## Key Features

- **3 Surfaces & Multi-Board Studio:** `fine-cork`, `dark-felt`, and `slate-board` across `compact`–`mega-wall` presets, `doubleSided` 180° flush-attached flips, and multi-board `boards[]` walls with cross-board strings.
- **18 Tactile 3D Evidence Types:** `manila_folder`, `multi_page_dossier` (3D page-flip), `evidence_bag` (3D props), `polaroid`, `newspaper_clipping`, `call_log`, `chat_printout`, `bank_statement`, `id_card`, `audio_cassette`, `contradiction_card`, `folded_route_map`, `receipt`, `sticky_note`, and more.
- **Zero-Clipping Physics & Annotations:** Overlap-aware Z-stacking, clearance-routed cords (`yarn`, `rubber_band`, `twine`, interlocking `chain`) with hover shadows, `cutAt` severing, and live pens, highlighters, redactions, and stamps.
- **13 Camera Moves & Portrait `9:16`:** Semantic `focus`/`compare`/`rack-focus`/`panoramic-sweep`, `entities[]` Spotlight Isolation, and full-height `9:16` framing.
- **Audio & Word-Level Sync:** 7 genre scores, 34 3D foley classes with Detective Room IR reverb, `-14 LUFS` mastering, and `word_timings.json` cue sync.
- **3-Gate Workflow:** Enforces **Gate 1** (`story.md`) and **Gate 2** (`storyboard.py`) approval before **Gate 3** H.264/H.265 rendering.

---

## Install & Quick Start

Invoke in Antigravity with `/S2F-Case-File` (skill directory: `skills/casefile/`).

```bash
# 1. Optional: smart-ingest local evidence (dates, entities, citations)
python skills/casefile/scripts/ingest.py ./raw_evidence --out ./my-case

# 2. Gate 2: capture real 3D storyboard
python skills/casefile/scripts/storyboard.py ./my-case

# 3. Gate 3: word-sync narration + BT.709 MP4 render (-14 LUFS)
python skills/casefile/scripts/narration.py ./my-case --mode tts
python skills/casefile/scripts/capture.py ./my-case clip:timeline=36,30 --size 1080p --quality normal --codec h264 --audio
```

**Requirements:** Python 3.10+ (`numpy`, `Pillow`, `playwright`), Chrome, and `ffmpeg`/`ffprobe`. Optional: `edge-tts`, `pymupdf`. MIT License.
