# Workflow Gates: `/grill-me` Interview, Quality/Codec Selection & Mandatory Hard Stops

CaseFile enforces human creative control at every major inflection point. **Never skip from a prompt straight to final
video rendering.**

> **Turn-Boundary Anti-Bypass Rule:** Even if a user asks for a finished video in one message, **end your turn** after
> presenting Gate 1 (`story.md`) and wait for a real user reply, and **end your turn** after presenting Gate 2
> (`storyboard_sheet.png` + `storyboard.md`) and wait for a real user reply. Never chain Gate 1 → Gate 2 → Gate 3 in
> a single turn unless the user explicitly writes `"skip Gate 1"` or `"skip Gate 2"`.

---

## 1. The `/grill-me` Interactive Interview (Path 2: Unformed / Vague Ideas)

When the user arrives with a broad or unformed premise (without an explicit detailed brief or local evidence folder),
run this interview **one question at a time**, presenting concise choices with a `(Recommended)` default (skipping
only dimensions the user already specified verbatim). Do not dump all questions in one wall of text.

| # | Dimension | Question & Recommended Default | Maps to `case.json` |
|---|---|---|---|
| **Q1** | **Theme & Era** | What setting and era anchor the story? *(e.g. `(Recommended) 1970s–1990s cold-case mystery`, corporate fraud/financial trail, historical archive, horror/paranormal dossier, exoneration story)* | `meta.subtitle`, `evidence[].content`, `photoPreset` |
| **Q2** | **Core Hook / Question** | What single unanswered question, anomaly, or physical artifact opens the film in the first 5 seconds? *(Recommended: a timestamp mismatch, sealed evidence bag prop, or vanished manifest)* | Opening `shots[0]`, `titles[0]`, `evidence_bag` / `mystery_card` |
| **Q3** | **Tone & Perspective** | What narrative voice should guide the viewer? *(Recommended: `(Recommended) Detached, objective forensic investigator`, or urgent whistleblower / somber retrospective / tense thriller)* | `story.md` voice, `subtitles[].speaker` |
| **Q4** | **Duration & Tempo** | How long should the finished piece run, and how fast should it cut? *(Recommended: `(Recommended) 35–60 s measured documentary`, 20–30 s punchy Reel/Short, or 90–120 s deep-dive)* | `meta.duration`, shot cadence & transitions |
| **Q5** | **Narration Mode** | How will the story be voiced? *(Recommended: `(Recommended) tts` synthesized voiceover + `.srt` subtitles, `silent` visual-only with titles/captions, or `external` user-supplied audio)* | `meta.narrationMode`, `meta.externalVoiceover` |
| **Q6** | **Format, Quality & Codec** | What aspect ratio, compression quality, and codec do you want? *(Recommended: `(Recommended) 16:9 (1080p) or 9:16 (Reels/Shorts), quality: normal (~15–25 MB/35s), codec: h264`; alternatives: `low` / `high`, `h265`/`hevc` for smaller modern files)* | `meta.aspect`, `meta.quality`, `meta.codec`, `--size` |
| **Q7** | **Mood, Score & Room Tone** | Which visual mood, musical genre, and room floor fit best? *(Recommended: `(Recommended) noir-tungsten` + `noir-investigation` + `lamp_hum`; or mix freely across 4 moods, 7 `MUSIC_PROFILES`, and 6 room tones)* | `meta.mood`, `meta.musicProfile`, `meta.roomTone` |
| **Q8** | **Board Layout & Double-Sided Flip** | Single-sided focused board, auto-sized sprawling wall, or double-sided 180° flip for a two-act twist? *(Recommended: `(Recommended) Single-sided focused cluster` 7–10 items, or `doubleSided: true` with a mid-film 180° board flip)* | `board.autoSize`, `board.doubleSided`, `board.flips[]` |
| **Q9** | **Photo & Physical Prop Palette** | How should photographic clues be sourced? *(Recommended: `(Recommended) Procedural darkroom silhouettes & CCTV` via `generateNoirPhoto`, local folder via `ingest.py`, or post-Gate-2 AI generation)* | `photoStyle`, `photoPreset`, `bagProp`, `mediaCache` |
| **Q10** | **Climax Reveal & Verdict Stamp** | What final connection, board flip, or dynamic rubber stamp closes the story? *(Recommended: `(Recommended) Pullback-reveal` or `snap-zoom` + `silence_drop` + `reveal_hit` + dynamic stamp like `SOLVED`, `GUILTY`, `INNOCENT`, `CLOSED`, or custom text)* | Final `shots[]`, `annotations[]`, `audioCues[]`, `final_card` |

---

## 2. Gate 1 — Story & Narration Script (`story.md`) — HARD STOP

Present `<project>/story.md` using the structure below, then **END YOUR TURN** and wait for explicit user approval:

```markdown
# CaseFile Gate 1 — Story & Beat Sheet: <Case Title>

- **Case ID:** `<id>` | **Mood:** `<mood>` | **Music Profile:** `<musicProfile>` | **Room Tone:** `<roomTone>`
- **Format:** `<aspect>` @ `<fps> fps` | **Target Duration:** `<duration> s` | **Encode Target:** `<codec>/<quality>`
- **Board:** `<preset/surface or boards[] count (1..N independent framed boards when >18–20 items, >60–90s, or requested)>` | **Double-Sided:** `<false | true>` | **Narration Mode:** `<silent | tts | external>`

## Premise & Climax Reveal
<2–4 sentences establishing the mystery, investigative arc, emotional shift, and closing beat.>

## Beat Sheet

| Beat | Time Window | Side | Evidence, Fasteners & Markups | Connections / Flips | Narration / On-Screen Text (`pauseBefore` / `pauseAfter`) | Audio Cue |
|---|---|---|---|---|---|---|
| 01 | `0.0–5.5 s` | `front` | `ev_01` (`manila_folder`, `brass` pin), `ev_02` (`evidence_bag`: `brass_key`) | — | "03:14. The lockbox key was logged forty minutes after the train vanished." (`0.3s` / `0.5s`) | `tension: 0.25` |
| ... | ... | ... | ... | ... | ... | ... |
```

> **Hard-Stop Rule:** Do NOT write `case.json` or run `storyboard.py` until the user explicitly approves `story.md` or
> finishes requesting script revisions.

---

## 3. Gate 2 — Real 3D Multi-Panel Storyboard (`scripts/storyboard.py`) — HARD STOP

Once Gate 1 is explicitly approved:
1. Author `<project>/case.json` using procedural noir silhouettes/CCTV (`generateNoirPhoto`) or already-ingested local
   media (`source: "local"`). **Do NOT invoke AI image generation before Gate 2 approval.**
2. Validate `case.json` with `validateCaseManifest()` and confirm `window.__casefile.checkContinuity()` passes.
   If `narrationMode` is `tts` or `external`, run `python <skill_dir>/scripts/narration.py <project_dir> --mode <tts|external>`
   before capturing the storyboard so shot timings match real spoken durations.
3. Capture the real 3D storyboard from the Three.js engine:
   ```bash
   python <skill_dir>/scripts/storyboard.py <project_dir>
   ```
   This outputs:
   - `storyboard_sheet.png` (numbered multi-panel grid with `[FRONT]`/`[BACK]` side pills and color-coded `[MOVE]` badges)
   - `storyboard.html` (interactive visual reviewer with Move & Side filters)
   - `storyboard.md` (markdown Gate 2 approval table)

Every shot in the Gate 2 presentation MUST list these columns:

| Shot | Time (`heroTime`) | Side | 3D Camera Angle (`from` -> `to`) | Camera Move | Focal Point | DoF / `aperture` / `fov` | Transition & Easing | Evidence, Connections & Flips |
|---|---|---|---|---|---|---|---|---|
| `01` | `0.0–5.5 s` (`2.8 s`) | `FRONT` | `(0, 0.4, 10.5)` -> `(0, 0.1, 8.2)` | `establishing` | Board center / `ev_01` | `aperture: 0.6`, `fov: 36`, `roll: 0°` | `smooth` / `quintic` | `ev_01` (`folder_open`), `title_01` |

**END YOUR TURN (HARD STOP).** Present `storyboard_sheet.png` and `storyboard.md` to the user. In the same closing
message, **confirm the user's Gate 3 render Quality & Codec choice** if not already locked:
- **Quality:** `low` (compact draft), `normal` *(Recommended — crisp BT.709, ~15–25 MB for ~35s 1080p/9:16)*, or `high` (master bitrate).
- **Codec:** `h264` *(Recommended — universal compatibility)* or `h265` (`hevc` — smaller file size for modern players).

Wait for an explicit user reply approving Gate 2 (and confirming quality/codec) before proceeding to Gate 3.

### Post-Gate-2 AI Photo Deferral Rule

If the project uses AI-generated evidence images (optional, only when requested after Gate 2 approval):
1. Generate images **only AFTER the user approves Gate 2** so framing, aspect, and lighting match the approved 3D shots.
2. Cache every generated asset under `<project>/media/cache/<evidenceId>.png`.
3. Register each entry in `case.json` `mediaCache` with `"source": "ai"` and `"generatedAfterGate2": true`.
4. Pass every image through `developPhoto(src, { style: ev.photoStyle })` in `casekit-2d.js` — never render raw AI pixels.

---

## 4. Gate 3 — Full Production Render & Delivery

After explicit Gate 2 approval (and quality/codec confirmation, plus optional post-Gate-2 photo development):

1. **Synthesize / Sync Narration & Subtitles (if `silent` or re-syncing after edits):**
   ```bash
   python <skill_dir>/scripts/narration.py <project_dir> --mode <silent|tts|external>
   ```
2. **Capture Final Video & Mastered Audio (`-14 LUFS`, Zero RGB Calibration Leak):**
   ```bash
   python <skill_dir>/scripts/capture.py <project_dir> clip:timeline=<duration>,<fps> --size <preset> --quality <low|normal|high> --codec <h264|h265> --audio --verify-frames 4
   ```
3. **Run Strict Optical, Border-Clean & Color Quality Gate:**
   ```bash
   python <skill_dir>/scripts/measure.py <project_dir>/frames/overview.png --profile <noir|cold|amber|raid> --strict
   python <skill_dir>/scripts/measure.py <project_dir>/frames/clip.mp4 --at 0.5 --profile <noir|cold|amber|raid> --strict
   ```
4. **Deliver** the verified MP4 (reporting exact resolution, codec/quality, MB, and Mbps), `subtitles.srt`, key stills,
   and optional `--export-stems` WAVs with an honest verification report.
