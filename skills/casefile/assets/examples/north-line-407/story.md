# CaseFile Gate 1 — Story & Beat Sheet: The North Line — Case #407 (v3.0)

```text
BRIEF        CaseFile v3.0 gold-standard two-act investigative documentary showcase
SUBJECT      north-line-407 — The North Line — Case #407 (Northern Rail Archive, 14 Nov 1994)
MOOD         noir-tungsten, lamp_hum
SCORE        noir-investigation -> thriller-urgent (20.8s) -> somber-tragic (30.25s)
FORMAT       16:9 (9:16 & 1:1 adaptive, portraitMode: auto), 1080p & reel, 30 fps, 36.2 s, quality: normal, codec: h264
BOARD        preset: standard (16x10), surface: fine-cork, weathered dark walnut frame, doubleSided: true, 180° X-axis flip at 25.0s
CHAPTERS     act_1_investigation (0.0..25.0s) | act_2_verdict (25.0..36.2s)
ENTITIES     ent_vance (Arthur Vance), ent_rostova (Elena Rostova), ent_switch7 (Switch 7 Master Key) — spotlight isolation on Shot 04
EVIDENCE     25 items across 12 types (10 v2 core + v3 call_log HTS switchboard & v3 contradiction_card alibi brief), 4 fasteners, wear, 5 live tools
CONNECTIONS  11 causal 4-stage links across yarn (red, white, conflict "≠ 02:14"), rubber_band (tan, red), twine (tan), and chain (silver)
CAMERA       9 continuous 3D shots spanning establishing, dolly-in, dutch-glide, whip-pan (spotlightEntity: ent_vance), string-track, chronological-pan, board-flip-follow, snap-zoom, pullback-reveal
TYPOGRAPHY   4 WebGL documentary titles (chapter, date_stamp, lower_third) & 9 timed UTF-8 subtitles + word_timings.json
AUDIO        silent mode, 30-class spatial 3D foley, 3-genre adaptive score crossfades, -14 LUFS master
QA           validateCaseManifest (0 errors, 0 warnings), checkContinuity (16:9/9:16/1:1), storyboard_sheet.png, 4-mood strip, measure.py (borderClean >= 0.90), <= 28 MB H.264 MP4s
```

- **Case ID:** `north-line-407` | **Mood:** `noir-tungsten` | **Music Profile:** `noir-investigation` | **Room Tone:** `lamp_hum`
- **Format:** `16:9` (+ `9:16` vertical adaptation) @ `30 fps` | **Target Duration:** `36.0 s` | **Quality:** `normal` | **Codec:** `h264`
- **Board:** `16 × 10`, `doubleSided: true`, physical 180° X-axis flip (`flip_verdict` at `25.0 s`, `duration: 1.8 s`, `toSide: "back"`)
- **Narration Mode:** `silent` *(on-screen documentary titles, timed subtitles, 30-class 3D spatial foley, and 3-genre adaptive score)*
- **Seed:** `407` | **Cork Seed:** `42`

---

## Premise & Two-Act Resolution

On the night of **14 November 1994**, an unscheduled power failure swept North Depot at **02:14 AM**. Minutes later, Car 19 cleared Yard Switch 7 on the Northern Rail Line—and the night-freight courier carrying Customs Manifest `#407-B` vanished without a trace.

- **Act I — Front Side (`0.0–25.0 s`, Investigation & Conspiracy Web):** Across six continuous 3D camera movements, a bare fine-pressed corkboard fills piece by piece with heavy manila dossiers, taped crime-scene Polaroids, worn newspaper clippings, a bulging 3D ziplock evidence bag holding the Switch 7 master brass key, a paperclipped fuel receipt, live highlighter and ballpoint annotations, darkroom chiaroscuro suspect silhouettes, multi-color Post-its, grease-pencil markings, black-marker redactions, and a dense web of braided yarn, taut rubber bands, and hemp twine converging on the Car 19 freight diversion map.
- **Physical Board Flip (`24.8–27.8 s`):** The camera pulls back smoothly as the heavy walnut-framed corkboard pivots physically **180° around its X-axis** (`flip_verdict`, `25.0–26.8 s`), revealing its clean **Back Side**.
- **Act II — Back Side (`27.8–36.0 s`, The Verdict & Resolution):** A punchy `snap-zoom` locks onto the Tribunal Verdict Dossier linked by crimson yarn and metallic chain to Arthur Vance's silhouette and the verified Switch 7 master key custody bag. After a tense `riser` and held `silence_drop`, a porous crimson **`GUILTY`** stamp and secondary **`CONFIDENTIAL`** seal slam onto the verdict page with micro camera shake as the score shifts to `somber-tragic`, concluding with a symmetrical pullback under the overhead dome lamp (`CASE #407 — CLOSED`).

---

## Score & Tension Arc

- **0.0–3.2 s (`noir-investigation`, `0.18`):** Quiet tungsten solitude over the bare fine-pressed corkboard.
- **3.2–11.8 s (`noir-investigation`, `0.32 -> 0.50`):** Opening dossier, Switch 7 master key bag, fuel receipt, and live customs audit annotations.
- **11.8–20.8 s (`noir-investigation`, `0.62 -> 0.78`):** Suspect cluster, 4-stage causal links, vanished shipping ledger circle, and witness redaction.
- **20.8–27.8 s (`thriller-urgent` crossfade at `20.8 s`, `0.86`):** Chronological glide across the full front-side web & Car 19 diversion route into the physical 180° board flip.
- **27.8–32.2 s (`riser` -> `silence_drop` -> `reveal_hit`, `somber-tragic` crossfade at `30.4 s`):** Back-side indictment links lock; `GUILTY` and `CONFIDENTIAL` stamps slam with impact shake.
- **32.2–36.0 s (`somber-tragic`, `0.48`):** Symmetrical pullback revealing the closed back-side Verdict Board under the vintage dome lamp.

---

## Beat Sheet

| Beat | Window | Side | Move | Evidence Pinned & Live Annotations | Connections & Flips | Titles / Subtitles (`pauseBefore` / `pauseAfter`) | Audio Cue |
|---|---|---|---|---|---|---|---|
| **01** | `0.0–3.2 s` | `front` | `establishing` | *(Empty fine-pressed corkboard inside weathered walnut frame under overhead dome lamp)* | — | Title (`chapter`, `0.25–3.05 s`): *"CASE #407 — THE NORTH LINE"* / *"NORTHERN RAIL ARCHIVE // 14 NOV 1994"*. Subtitle (`0.6–3.0 s`): *"02:14 AM. A power failure blacks out North Depot along the Northern Rail Line."* (`0.2s` / `0.2s`) | `tension: 0.18` |
| **02** | `3.2–7.4 s` | `front` | `dolly-in` | `ev_folder` (`manila_folder`, `mass: 1.8`, opens `4.15 s`), `ev_tape_label` (`tape_strip`), `ev_crime_scene` (`polaroid`, `masking_tape`), `ev_clipping_early` (`newspaper_clipping`, worn), `ev_key_bag` (`evidence_bag`, `brass_key`, `pinBounce: true`), `ev_fuel_receipt` (`receipt`, `paperclip`) | `conn_01` (`twine`, `tan`: `ev_folder` -> `ev_key_bag`) | Title (`date_stamp`, `3.5–6.8 s`): *"14 NOVEMBER 1994 — 02:14"* / *"NORTH DEPOT // SWITCH 7"*. Subtitle (`3.6–7.0 s`): *"Minutes after the grid drops, the night-freight courier disappears beside Switch 7."* (`0.2s` / `0.2s`) | `tension: 0.34` |
| **03** | `7.4–11.8 s` | `front` | `dutch-glide` | `ev_customs_report` (`typed_document`, `staple`) with slow organic `yellow` highlighter (`MANIFEST #407-B — UNACCOUNTED CARGO`), `pink` highlighter (`Discrepancy`), `navy` pen `underline`, and handwritten `margin_note` (`"Vance signed 02:12!"`) | `conn_02` (`yarn`, `red`: `ev_customs_report` -> `ev_key_bag`, 4-stage) | Subtitle (`7.7–11.4 s`): *"Customs Form 407-B flags three bullion crates omitted from the inspector tally."* (`0.2s` / `0.2s`) | `tension: 0.50` |
| **04** | `11.8–16.4 s` | `front` | `whip-pan` | `ev_mystery_center` (`mystery_card` `?`), `ev_suspect_vance` (`noir_silhouette`), `ev_suspect_rostova` (`shadow_profile`), `ev_witness_still` (`cctv_corridor`), multi-color Post-its (`yellow`, `pink`, `blue`) + color-coded pins (`red`, `blue`, `green`, `white`, `yellow`) | `conn_03` (`rubber_band`, `tan`), `conn_04` (`yarn`, `red`), `conn_05` (`rubber_band`, `red`), `conn_06` (`yarn`, `white`) | Title (`lower_third`, `12.3–15.6 s`): *"PERSONS OF INTEREST"* / *"VANCE // ROSTOVA // CAM-04"*. Subtitle (`12.2–16.0 s`): *"Inspector Arthur Vance and broker Elena Rostova cross depot CCTV at 02:17."* (`0.2s` / `0.2s`) | `tension: 0.64` |
| **05** | `16.4–20.8 s` | `front` | `string-track` | `ev_ledger_clipping` (`NORTHERN GAZETTE`, `red` `grease_pencil` `circle` around *"SHIPPING LEDGER VANISHES"*), `ev_dark_polaroid` (`white` `grease_pencil` `?`), `ev_witness_memo` (`black_marker` `redact` across witness name) | `conn_07` (`yarn`, `red`, tracked), `conn_08` (`yarn`, `red`) | Subtitle (`16.7–20.3 s`): *"Hours before auditors arrive, the shipping ledger vanishes and the tower witness is redacted."* (`0.2s` / `0.2s`) | `tension: 0.78` |
| **06** | `20.8–24.6 s` | `front` | `chronological-pan` | `ev_freight_map` (`map_schematic`, animated diversion route -> Old Siding 407), `ev_note_green` (`sticky_note`, `green`) | `conn_09` (`yarn`, `red`: `ev_freight_map` -> `ev_clipping_early`) | Subtitle (`21.1–24.2 s`): *"Yard telemetry proves Car 19 was secretly diverted onto Old Siding 407."* (`0.2s` / `0.2s`) | `music_profile: thriller-urgent`, `tension: 0.86` |
| **07** | `24.6–27.4 s` | `back` | `board-flip-follow` | *(Camera pulls back smoothly as the heavy walnut board pivots physically 180° around its X-axis onto the clean Back Side)* | `flip_verdict` (`25.0–26.8 s`, `toSide: "back"`) | Subtitle (`24.9–27.1 s`): *"Behind the cover story lies the sealed tribunal record."* (`0.2s` / `0.2s`) | `tension: 0.76` |
| **08** | `27.4–32.0 s` | `back` | `snap-zoom` | `ev_back_vance` (`noir_silhouette`), `ev_back_custody` (`evidence_bag`, `brass_key`), `ev_back_tape` (`tape_strip`), `ev_verdict_dossier` (`typed_document`, bold **`GUILTY`** + **`CONFIDENTIAL`** rubber stamps), `ev_back_note` (`orange` Post-it) | `conn_10` (`yarn`, `red`), `conn_11` (`chain`, `silver`) | Subtitle (`27.8–31.6 s`): *"Prints on Switch 7's master key match Arthur Vance. Verdict: Guilty."* (`0.2s` / `0.2s`) | `riser` (`28.15 s`), `silence_drop` (`29.68 s`), `reveal_hit` (`29.95 s`), `music_profile: somber-tragic` (`30.25 s`) |
| **09** | `32.0–36.0 s` | `back` | `pullback-reveal` | *(Complete back-side Verdict Board symmetrically framed under overhead dome lamp)* | — | Title (`lower_third`, `32.6–35.8 s`): *"CASE #407 — CLOSED"* / *"NORTHERN RAIL TRIBUNAL // VERDICT: GUILTY"*. Subtitle (`32.3–34.7 s`): *"The bullion was recovered at Siding 407. Case #407 is closed."* (`0.2s` / `0.2s`) | `tension: 0.48` |
