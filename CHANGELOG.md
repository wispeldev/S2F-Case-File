# Changelog

All notable changes to **S2F-Case-File** are documented in this file.

## [0.0.2] - 2026-12-01

### Added
- **Interactive Scrollytelling Web Dossier (`?mode=scroll`):** Sticky 3D board + scrolling narrative article column in `harness.js` that smoothly scrubs the 3D camera, pins, strings, and 180° board flips on scroll.
- **Batch Social Carousel & Poster Exporter (`scripts/render_posters.py`):** Renders `4:5`, `3:4`, `16:9`, and `1:1` editorial PNG slides directly from the live Three.js scene with bundled offline OFL typography and `_qa_grid.jpg`.
- **Chroma-Keyed Cutout Physical Props (`scripts/extract_cutout.py` + `cutout_prop`):** Pure-Python magenta/auto-key alpha-matting cutout extractor with spill suppression and real 3D silhouetted drop shadows (`19` total `EVIDENCE_TYPES`).
- **Offline Voice & Music Audition (`scripts/audition.py`):** Generates pre-Gate-3 `voice_audition.html` (EN/TR Edge-TTS or Windows SAPI) and `music_audition.html` (10-second BGM comparison clips + optional Pixabay search).
- **One-Line Skill Install:** Added `npx skills add wispeldev/S2F-Case-File` snippet to `README.md` and `README.tr.md`.

## [0.0.1] - 2026-11-30

### Added
- **3D Documentary Engine & Skill (`/S2F-Case-File`):** Three.js `r187` investigative board engine with 3-gate human-in-the-loop workflow (`story.md` -> `storyboard.py` -> `capture.py`).
- **Multi-Surface & Multi-Board Studio (`boards[]`):** `fine-cork`, `dark-felt`, and `slate-board` surfaces; `compact`/`standard`/`wide`/`mega-wall` presets; double-sided 180° X-axis flips with flush-on-board Z-stacking; multi-lamp gallery track rail; cross-board connections.
- **18 Tactile 3D Evidence Types & Annotations:** Curved 3D sheets, bulging `evidence_bag` with 3D props, 3D page-flipping `multi_page_dossier`, `call_log`, `chat_printout`, `bank_statement`, `id_card`, `audio_cassette`, `contradiction_card`, `folded_route_map`, plus live highlighters, waxy grease pencil, redaction marker, pen, and rubber stamps.
- **Zero-Clipping Cords & Cinematography:** Clearance-routed cords (`yarn`, `rubber_band`, `twine`, interlocking `chain`) with hover shadows, `conflict`/`cutAt` lifecycle, 13 camera moves (`rack-focus`, `panoramic-sweep`), semantic auto-layout & camera, `entities[]` Spotlight Isolation, and portrait-native `9:16` framing.
- **Audio, Ingest & Mastering:** 7 genre scores, 34 3D foley classes with Detective Room IR reverb, word-level narration sync (`word_timings.json`), smart local `ingest.py`, chaptered `--chapter` / `--stitch-chapters`, offline Turkish UTF-8 fonts, and zero-leak H.264/H.265 `-14 LUFS` mastering.
