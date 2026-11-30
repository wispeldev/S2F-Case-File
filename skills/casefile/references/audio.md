# Documentary Audio: 7 Scores, 34 3D Foley Classes, Room IR Reverb & Word-Level Sync

Sound carries half the documentary illusion. CaseFile v3.0 combines **7 minimalist genre music profiles** with mid-film
emotional crossfades, **34 frame-exact round-robin 3D foley classes** unified inside a **Detective Room IR Convolution
Reverb**, **6 loopable room tones**, **word-level narration sync (`word_timings.json` + `wordTrigger`)**, and **diegetic
archive FX**, mastered cleanly to `-14 LUFS` / `-1.5 dBTP`.

---

## 1. The 7 Minimalist Genre Music Profiles (`meta.musicProfile`)

| `musicProfile` | Musical Character & Instrumentation | Ideal Story Genres |
|---|---|---|
| `noir-investigation` *(default)* | D-minor/Phrygian sub-drone, muted felt piano, bowed cello intervals, subtle pulse | Classic detective boards, cold cases, investigative journalism |
| `horror-dread` | Deep unsettling sub-drones, bowed metallic harmonics, sparse microtonal swells | Paranormal mysteries, macabre crime scenes, psychological dread |
| `mystery-curiosity` | Inquiring modal intervals, plucked muted strings & delicate pulses | Puzzle boxes, disappearances, art heists, whodunits |
| `thriller-urgent` | Taut low ostinato pulse, driving rhythmic bass, sharp rising urgency | Night raids, whistleblowers, financial chases, ticking clocks |
| `somber-tragic` | Slow minimalist minor felt piano & sustained warm low strings with space | Human-tragedy retrospectives, unsolved losses, memorial dossiers |
| `uplifting-resolution` | Warm open consonant intervals and gentle harmonic lift | Exonerations, breakthroughs, justice served, closure |
| `historical-archival` | Vintage tape-warmed chamber strings, dusty subtle piano, restrained poise | 20th-century history, declassified archives, rail/maritime files |

### Dramatic `audioCues[]` & Mid-Film Crossfades
Supported cue types: `tension` (`0..1`), `music_profile` (`profile`, `duration`, `value` — crossfades smoothly mid-film),
`riser`, `silence_drop` (`-48 dB` duck over `40 ms`), `reveal_hit` (`50–85 Hz` sub impact), and `archive_clip`
(`clipPath` + `diegeticFx`: `'telephone' | 'cassette' | 'police_radio'`). Any cue can also carry `wordTrigger` to lock
directly onto a spoken word!

---

## 2. Detective Room IR Convolution Reverb & 34 Organic 3D Foley Classes

All foley synthesizes deterministically in pure `Float32` DSP (`assets/lib/case-sound.js`, zero external SFX packs) with
seeded round-robin micro-variation (`pitch ±6%`, `speed ±8%`, `gain ±1.5 dB`), warmer pink/brown noise shaping (`<= 5.5
kHz` low-pass shelving on paper/pen/plastic transients), and stereo panning (`board X -> [-0.65, 0.65]`).

### Detective Room IR Convolution Engine (`buildRoomIR` + `applyRoomReverb`)
- Combines **8–10 physically spaced early wall/desk/ceiling reflections** (`4–42 ms`, stereo-decorrelated L/R) with a
  warm low-pass-damped short wood/plaster room tail (`~0.32 s` RT60, rolled off above `3.2 kHz`).
- Applied inside `renderFoleyOffline` with camera-distance-scaled wet mix (`~14–28%`) so every pushpin, page flip,
  scissor snip, and stamp lives organically inside the same physical room.

### 30 Locked Core `FOLEY_KINDS` + 4 v3 Extended Foley Classes (`EXTENDED_FOLEY_KINDS`)
- **Pens, Markers & Typewriter (5):** `highlighter`, `wax_pencil`, `marker_stroke`, `pen_scratch`, `typewriter_key`
- **Paper, Cardstock & Mass (6):** `folder_open`, `folder_slide`, `paper_slap`, `paper_rustle`, `receipt_flutter`, **`page_flip`** *(v3 — curved 3D sheet curl on `multi_page_dossier` `pageFlipAt`)*
- **Fasteners, Cords, Bags, Lifecycle & Board Flip (18):** `pin_tack` (`pin_slam`), `pin_bounce`, `pin_wrap`, `tape_rip`,
  `tape_press`, `paperclip_snap`, `staple_click`, `plastic_bag_crinkle`, `metal_clink`, `string_stretch` (L→R pan sweep),
  `string_twang`, `rubber_band_snap`, `twine_pull`, `chain_rattle`, `board_flip`, `board_latch`, **`string_cut`**
  *(v3 — sharp scissor snip + slack cord release at `conn.cutAt`)*, **`unpin_pull`** *(v3 — cork squeak-pop + lift at
  `ev.unpinAt`/`ev.exitAt`)*
- **Stamps, Tape Deck & Camera Mechanics (5):** `stamp_thump`, `shutter_click`, `camera_whoosh`, `lens_snap`,
  **`cassette_click`** *(v3 — tactile plastic deck mechanical clack + brief motor whir on `audio_cassette`)*

---

## 3. Room Tones (`meta.roomTone`)

`lamp_hum` *(default)*, `tape_hiss`, `night_office`, `distant_rain`, `clock_tick`, or `none`.

---

## 4. Word-Level Narration Sync (`scripts/narration.py` & `word_timings.json`)

```bash
python <skill_dir>/scripts/narration.py <project_dir> --mode <silent|tts|external>
```

| Mode | Audio Output | Word Timing Source |
|---|---|---|
| `tts` *(Edge-TTS)* | 48 kHz stereo PCM16 `voiceover.wav` + `narration_beats/` | Exact `WordBoundary` offset/duration events captured via `edge_tts.Communicate(...).stream()` (silence-trim compensated) |
| `tts` *(Windows SAPI fallback)* | 48 kHz stereo PCM16 `voiceover.wav` (EN & TR UTF-8) | Deterministic length + punctuation-weighted proportional estimator |
| `silent` | Visual-only timing alignment + `subtitles.srt` | Deterministic proportional estimator across aligned beat windows |
| `external` | Normalized 48 kHz stereo `voiceover.wav` (single file or beat folder) | Deterministic proportional estimator aligned to measured WAV duration |

**Every mode emits `<project>/word_timings.json`** (`{ version: 1, mode, words: [{ beatId, word, norm, start, end }] }`)
and automatically runs `resolve_word_triggers(manifest, word_timings)` after time-warping `case.json`!

### Authoring `wordTrigger` Locks in `case.json`
Attach `wordTrigger: { beatId?: "sub_02", word: "forged", offsetSec?: -0.05 }` to:
- **`evidence[]`** -> locks `enterAt` to the exact spoken word
- **`evidence[].annotations[]`** -> locks `startAt` (highlighter sweep, grease-pencil circle, or verdict stamp)
- **`connections[]`** -> locks `drawAt` and all 4 causal stages (`pin1At`, `wrapAt`, `stretchAt`, `pin2At`)
- **`audioCues[]`** -> locks `t` (`reveal_hit`, `silence_drop`, `riser`)

---

## 5. `-14 LUFS` Broadcast Mastering & Stems (`capture.py --audio`)

1. **Sidechain Ducking & Clarity Carve:** FFmpeg `sidechaincompress` ducks music and ambience cleanly underneath
   `voiceover.wav`, paired with a gentle `2.5 kHz` presence EQ carve.
2. **True-Peak Limiting & EBU R128 Normalization:** `alimiter` ceiling at **`-1.5 dBTP`** + two-pass `loudnorm` targeting
   **`-14 LUFS`** (`LRA=11`, configurable via `--lufs`).
3. **Stem Export (`--export-stems DIR`):** Exports separated 48 kHz WAVs (`voiceover.wav`, `foley.wav`, `music.wav`,
   `ambience.wav`, `master.wav`).
4. **Burned Subtitles (`--subtitles PATH`, `--burn-subtitles`):** Burns `CaseUI` captions directly into the MP4 (and
   automatically slices/shifts timestamps when combined with `--chapter`).
