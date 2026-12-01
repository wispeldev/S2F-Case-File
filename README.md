# S2F-Case-File

[![Version](https://img.shields.io/badge/version-v0.0.2-a8161a?style=flat-square)](CHANGELOG.md)
[![Three.js](https://img.shields.io/badge/Three.js-r187-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=000)](skills/casefile/assets/lib/)
[![HTML5](https://img.shields.io/badge/HTML5-WebGL2%20%2F%20Canvas2D-E34F26?style=flat-square&logo=html5&logoColor=fff)](skills/casefile/assets/templates/board-3d/index.html)
[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=fff)](skills/casefile/scripts/)
[![FFmpeg](https://img.shields.io/badge/FFmpeg-H.264%20%2F%20H.265%20%2F%20-14%20LUFS-007808?style=flat-square&logo=ffmpeg&logoColor=fff)](skills/casefile/scripts/capture.py)
[![License](https://img.shields.io/badge/license-AGPL--3.0-blue?style=flat-square)](LICENSE)

**English** | [**Türkçe (README.tr.md)**](README.tr.md) | [Changelog (v0.0.2)](CHANGELOG.md)

**S2F-Case-File** is an Agent Skill and zero-build Three.js 3D documentary engine that turns a case brief, `/grill-me` interview, or local evidence folder into an interactive detective investigation board and broadcast-mastered `16:9` / portrait-native `9:16` video.

---

## Video Demos & Visual Showcase (*The North Line — Case #407*)

| 16:9 Landscape (`1920x1080` · 24.0 MB) | 9:16 Portrait-Native (`1080x1920` · 23.5 MB) |
|---|---|
| [![16:9 Preview](docs/preview-16x9.gif)](skills/casefile/assets/examples/north-line-407/renders/north-line-407-1080p.mp4)<br>[▶ Watch / Download 16:9 MP4](skills/casefile/assets/examples/north-line-407/renders/north-line-407-1080p.mp4) | [![9:16 Preview](docs/preview-9x16.gif)](skills/casefile/assets/examples/north-line-407/renders/north-line-407-reel.mp4)<br>[▶ Watch / Download 9:16 MP4](skills/casefile/assets/examples/north-line-407/renders/north-line-407-reel.mp4) |

| 3D Opening & Overhead Lamp | 16:9 Verdict, Metallic Chain & Evidence Bag | Portrait-Native 9:16 (Zero Black Bars) |
|---|---|---|
| ![Establishing Shot](skills/casefile/assets/examples/north-line-407/shot_01.png) | ![Back Verdict & Chain](skills/casefile/assets/examples/north-line-407/renders/north-line-407-1080p_verify/v_04_33.30s.png) | ![9:16 Portrait](skills/casefile/assets/examples/north-line-407/renders/north-line-407-reel_verify/v_02_13.03s.png) |

### Real 3D Pre-Shoot Storyboard (Gate 2) & 4 Lighting Moods
![Gate 2 Storyboard](skills/casefile/assets/examples/north-line-407/storyboard_sheet.png)
![4 Lighting Moods](skills/casefile/assets/examples/north-line-407/mood_comparison.png)

---

## Key Features

- **3 Surfaces & Multi-Board Studio (`boards[]`):** `fine-cork`, `dark-felt`, and `slate-board` across `compact`–`mega-wall` presets, `doubleSided` 180° flush-attached flips, and multi-board walls with cross-board strings.
- **19 Tactile 3D Evidence Types & Cutout Props:** `manila_folder`, `multi_page_dossier` (3D page-flip), `evidence_bag` (3D props), `polaroid`, `newspaper_clipping`, `call_log`, `chat_printout`, `bank_statement`, `id_card`, `audio_cassette`, `contradiction_card`, `folded_route_map`, `receipt`, `sticky_note`, and magenta-keyed **`cutout_prop`** (`extract_cutout.py`).
- **4 Output Modes & Audition:** `16:9` / `9:16` MP4 (`capture.py`), interactive **Scrollytelling Web Dossier** (`?mode=scroll`), batch **4:5 / 3:4 / 16:9 Social Carousels & Posters** (`render_posters.py`), and offline **Voice/Music Audition** (`audition.py`).
- **Zero-Clipping Physics & Annotations:** Overlap-aware Z-stacking, clearance-routed cords (`yarn`, `rubber_band`, `twine`, interlocking `chain`) with hover shadows, `cutAt` severing, and live pens, highlighters, redactions, and stamps.
- **13 Camera Moves & Portrait `9:16`:** Semantic `focus`/`compare`/`rack-focus`/`panoramic-sweep`, `entities[]` Spotlight Isolation, and full-height `9:16` framing.
- **Audio & Word-Level Sync:** 7 genre scores, 34 3D foley classes with Detective Room IR reverb, `-14 LUFS` mastering, and `word_timings.json` cue sync.
- **3-Gate Workflow:** Enforces **Gate 1** (`story.md`) and **Gate 2** (`storyboard.py`) approval before **Gate 3** H.264/H.265 rendering.

---

## Install & Quick Start

Invoke in Antigravity with `/S2F-Case-File` (or install via CLI: `npx skills add wispeldev/S2F-Case-File`).

```bash
# 1. Optional: smart-ingest local evidence (dates, entities, citations)
python skills/casefile/scripts/ingest.py ./raw_evidence --out ./my-case

# 2. Gate 2: capture real 3D storyboard
python skills/casefile/scripts/storyboard.py ./my-case

# 3. Gate 3: word-sync narration + BT.709 MP4 render (-14 LUFS)
python skills/casefile/scripts/narration.py ./my-case --mode tts
python skills/casefile/scripts/capture.py ./my-case clip:timeline=36,30 --size 1080p --quality normal --codec h264 --audio
```

**Requirements:** Python 3.10+ (`numpy`, `Pillow`, `playwright`), Chrome, and `ffmpeg`/`ffprobe`. Optional: `edge-tts`, `pymupdf`. AGPL-3.0 License.
