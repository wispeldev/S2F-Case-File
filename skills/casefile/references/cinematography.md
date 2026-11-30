# Cinematography: 13 Camera Moves, Semantic Shots, Rack-Focus & Portrait-Native `9:16`

CaseFile v3.0 shoots the evidence wall like a documentary film crew with a cinema prime on a 3D motion-control rig.
Author shots either with high-level **semantic directing** (`focus`, `compare`, `framing`, `spotlightEntity`,
`foregroundId`) or explicit 3D `from`/`to` keyframes — and always match camera language to narrative order, scope, and
emotional tempo.

---

## 1. The 13 Expressive Camera Moves (`SHOT_MOVES`)

Declared in [case-contract.js](../assets/lib/case-contract.js) and evaluated by `CameraDirector` + `compileShotPose` in
`assets/lib/case-motion.js`:

| Move | Storytelling Purpose & Feel | Typical Geometry & Feel |
|---|---|---|
| `establishing` | Grounds the viewer in the room, glowing dome/track lamps, and overall wall geography | Wide push or lateral float across board center (`z ~9.5..12.5` in 16:9; portrait-filled horizontal glide in 9:16) |
| `dolly-in` | Draws the viewer into a crucial dossier, call log, bank line, or Polaroid | Smooth axial approach from medium (`z ~5.5`) into crisp reading macro (`z ~2.2..3.2`) |
| `string-track` | Follows a physical yarn/twine/chain link from Source A to Target B | Glides along `trackConnectionId` in sync with `stretchAt..stretchDur` |
| `chronological-pan` | Sweeps left-to-right or step-by-step along dated clues | Measured lateral or stepped traversal linking events in strict narrative order |
| `dutch-glide` | Builds unease, paranoia, or moral ambiguity with a canted oblique angle | Low grazing altitude (`z ~2.2..3.6`) with subtle `rollDeg` (`±4..10°`), melting near edges into foreground bokeh |
| `snap-zoom` | Punctuates a shock discovery, contradiction, or sudden suspect realization | Crisp telephoto punch-in synced with `lens_snap` foley |
| `whip-pan` | High-energy editorial lateral snap linking distant leads or fast montages | Rapid rotational/lateral sweep (`easing: 'quintic'`) with `camera_whoosh` |
| `over-pin-orbit` | Intimate macro arc gliding right over a glossy pushpin head and stacked collars | Low-clearance close arc revealing steel needle contact shadows, yarn wraps, and paper curl |
| `orbit-inspect` | Examines 3D depth of a bulging evidence bag prop, open manila folder, or page-flipping dossier | Controlled medium arc highlighting `+Z` relief, gloss contrast, and PCSS penumbras |
| `board-flip-follow` | Accompanies a physical 180° X-axis board flip between `front` and `back` | Pulls clear of the turning walnut frame, tracks `board.flips[]`, and lands cleanly on the revealed side |
| `pullback-reveal` | Connects isolated details into the complete conspiracy web or closing verdict | Smooth retreat from intimate macro detail out to the illuminated network |
| **`rack-focus`** *(v3)* | Shifts optical focus cleanly from a foreground pin/clue (`foregroundId`) to a background target (`focus` / `focusEvidenceId`) | Subtle foreground parallax + animated `CasePost` `focusDist` pull across `[rackFocusAt, rackFocusAt + rackFocusDur]` |
| **`panoramic-sweep`** *(v3)* | Sweeps smoothly along a `wide` or `mega-wall` multi-zone board (or across active portrait clusters in `9:16`) | Continuous gallery-rail tracking shot gliding across zones under multi-lamp pools |

---

## 2. Semantic Camera Directing (`compileShotPose`)

You no longer need to hand-calculate raw `from`/`to` `[x, y, z]` vectors for every shot. Omit `from` and `to` and direct
by intent — `compileShotPose(shot, manifest, aspect)` computes exact, continuity-safe 3D camera poses automatically:

```json
{
  "id": "shot_04",
  "name": "Rack focus from hotel key to wire transfer",
  "start": 10.5,
  "duration": 4.2,
  "move": "rack-focus",
  "side": "front",
  "foregroundId": "ev_bag_key",
  "focus": "ev_bank_stmt",
  "framing": "tight",
  "rackFocusAt": 12.0,
  "rackFocusDur": 0.9,
  "spotlightEntity": "ent_suspect_a",
  "aperture": 1.65,
  "caption": "The room key links directly to the midnight transfer."
}
```

### Semantic Shot Fields
- **`focus`:** Target an `evidence[].id`, a `board.zones[].id`/name, or a `[x, y]` coordinate pair.
- **`compare`:** Array of `>= 2` evidence IDs (e.g., `["ev_alibi", "ev_call_log"]`) — automatically computes the combined bounding box and frames both items cleanly side-by-side (`two-shot`).
- **`framing` (`SHOT_FRAMINGS`):** `'macro'` | `'tight'` | `'medium'` | `'two-shot'` | `'cluster'` | `'wide'` | `'panoramic'` — sets camera distance, FOV, and DoF depth automatically.
- **`spotlightEntity`:** Any `entities[].id` — smoothly dims non-matching evidence and connections down to ~42% brightness while keeping items tagged with that entity in `entityIds` at full crisp illumination!
- **`foregroundId`, `rackFocusAt`, `rackFocusDur`:** Drives true foreground-to-background optical depth pulls inside `CasePost` 40-tap Vogel bokeh.

*(Explicit `from: { pos, target }` and `to: { pos, target }` remain 100% supported whenever you want bespoke manual
choreography, and can be mixed freely with semantic shots in the same `case.json`.)*

---

## 3. Directing Principles: Order, Scope & Tempo

### Match Distance & Lens to Scope
| Narrative Scope | Semantic `framing` | Typical Distance (`z`) & `fov` | Recommended `aperture` (DoF) |
|---|---|---|---|
| **Single micro clue** (receipt line, bag prop, stamp, contradiction seal) | `macro` / `tight` | `z = 1.8–2.8`, `fov = 26–30°` | `1.3–1.8` (creamy foreground & surround bokeh) |
| **Two-clue comparison / cord link** | `medium` / `two-shot` | `z = 3.4–5.6`, `fov = 32–35°` | `0.9–1.2` (both cards crisp with soft background falloff) |
| **Cluster / timeline zone / board flip / mega-wall** | `cluster` / `wide` / `panoramic` | `z = 7.5–13.5`, `fov = 36–40°` | `0.45–0.75` (deep focus across connected clusters) |

### Shape Tempo to Genre & Emotion
- **Urgent Thrillers, Night Raids, Corporate Fraud:** Shorter shot beats (`1.4–2.8 s`), `"transition": "cut"`, `snap-zoom`, `whip-pan`, `rack-focus`, and `over-pin-orbit`.
- **Cold Cases, Horror Dread, Historical Archives:** Longer breathing shots (`4.0–7.5 s`), `"transition": "smooth"`, `establishing`, `dolly-in`, `chronological-pan`, `panoramic-sweep`, and gentle `pullback-reveal`.
- **Dynamic Contrast:** Accelerate cadence toward the climax, drop into `silence_drop`, then punctuate with `spotlightEntity` isolation or a crisp `rack-focus` / `snap-zoom` verdict.

---

## 4. Portrait-Native `9:16` Framing (`portraitMode` — Zero Dead Black Bars)

Author **one** `case.json`; when rendered in tall vertical formats (`aspect < 0.8`, such as `9:16` Reels, Shorts, and
TikTok), `CameraDirector` enforces portrait-native framing so the board **never** shrinks into a tiny horizontal strip
surrounded by 65% dead black wall:

- **Vertical Board Fill Clamp (`maxPortraitZ`):** Unless `portraitMode === 'vertical-board'`, camera `z` is capped from
  `board.height` and vertical FOV so the evidence board fills **~82–96% of the vertical viewport height**.
- **Wide / Establishing / Pullback Shots in `9:16`:** Automatically convert into a smooth **cinematic horizontal
  panoramic glide** across the active evidence region (`z ~11.5–15.5`) rather than zooming out to `z = 30+`.
- **Close / Medium / Comparison Shots in `9:16`:** Frame tightly inside `SAFE_AREAS['9:16']` (`top: 0.15`, `bottom: 0.35`,
  `left: 0.111`, `right: 0.178`) so headlines, call logs, and chat printouts remain huge and crisp on phones.
- **`board.portraitMode` / `shot.portraitMode`:**
  - `'auto'` *(default)*: Panoramic strip glide for wide shots + tight safe-area framing for closeups.
  - `'pan-strip'`: Always glide horizontally across the board at portrait-filling height.
  - `'fill-height'`: Lock framing to fill vertical board height centered on the active target.
  - `'vertical-board'`: Use when the board itself is authored taller than wide (e.g., `width: 9, height: 15`).

---

## 5. Impact Micro-Shake & Continuity Verification

- **Deterministic `impactShake(t, triggers)`:** Injects subtle damped `[dx, dy, dRollDeg]` impulses on heavy physical
  events (`manila_folder` drop, `pinBounce`, `stamp` hits, `cutAt` snaps, `board_flip` latch locks, `reveal_hit` cues).
- **Automated Continuity Audit (`window.__casefile.checkContinuity()`):** Validates contiguous coverage `[0, duration]`,
  semantic pose compilation, `rack-focus`/`panoramic-sweep` states, portrait-native bounds, zero `NaN` values, and flags
  unintended single-frame jumps outside `"transition": "cut"`.
