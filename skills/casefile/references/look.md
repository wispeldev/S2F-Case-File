# The CaseFile Look: 3 Board Surfaces, Scale Presets, Practical Lamps & Shaders

Concrete material, optical, lighting, and shader parameters that give CaseFile v3.0 its unmistakable studio-documentary
physicality — three tactile board surfaces, visible plaster room bounce, glowing overhead dome/track lamps, zero-clipping
hover-shadowed cords, interlocking metallic chain, subtle Kodak 35mm grain, and true view-depth bokeh.

---

## 1. Three Board Surfaces (`board.surface`) & Four Scale Presets (`board.preset`)

Select the board substrate and physical wall scale to match the investigation's era and scope (`makeBoardSurfaceTextures`
in `casekit-2d.js`, `BOARD_PRESETS` in `case-contract.js`):

### Board Surfaces (`board.surface`)
| `surface` | Material Look & Roughness | Best Story Fit |
|---|---|---|
| `fine-cork` *(default)* | Ultra-fine jagged fibrous pressed natural cork granules (`4–6x` finer micro-grain), tight dark micro-pitting, warm ochre variation, subtle edge patina, pinhole clusters (`roughness: 0.93`) — zero oversized blotches | Classic homicide boards, 1970s–2000s cold cases, field investigations |
| `dark-felt` | Deep charcoal-forest wool detective felt (`#1d2825`) with fine brushed micro-fibers and subtle chalk smudge streaks (`roughness: 0.97`) | High-contrast modern thrillers, white/crimson-string conspiracy walls, corporate fraud |
| `slate-board` | Matte dark architectural slate / magnetic steel (`#1e242b`, `roughness: 0.62`, `metalness: 0.12`) with faint brushed grain, subtle technical grid etch, and dusty chalk wipe marks | Tactical night raids, technical/cyber investigations, forensic labs |

### Board Scale Presets (`board.preset`)
| `preset` | World Dimensions | Default Lighting Rig | Best Use |
|---|---|---|---|
| `compact` | `12 x 8` | Single overhead glowing dome pendant | Intimate 4–7 clue character studies, focused Reels/Shorts |
| `standard` *(default)* | `16 x 10` | Single overhead glowing dome pendant | Classic 7–12 item investigative documentaries |
| `wide` | `24 x 12` | Multi-lamp overhead iron gallery track rail (2–3 hoods) | Multi-zone timelines, two-faction financial webs |
| `mega-wall` | `34 x 14` | Full-span iron gallery track rail (3–5 hoods) + optional zone stencil headers | Sprawling multi-chapter investigations & `panoramic-sweep` epics |

### Multi-Board Studio (`boards[]`) & Story-Length Scaling Rule
When a user asks for multiple boards OR when an investigation grows beyond a single board's comfortable visual density (**>18–20 evidence items**, **>60–90 seconds**, or distinct parallel threads like *Timeline*, *Suspect Network*, and *Financial Trail*), declare a top-level **`boards[]`** array instead of overcrowding one rectangle:
- Each entry (`{ id, title, preset, surface, doubleSided, flips, zones }`) spawns an **independent walnut-framed physical board** side-by-side along the detective room wall (`resolveMultiBoardOffsets`), with its own surface (`fine-cork`, `dark-felt`, or `slate-board`), independent overhead lamp, and optional 180° flip.
- Assign evidence via `evidence[].boardId`, target cameras via `shots[].boardId` / `focusBoard`, and connect across boards freely (`connections[]` automatically bridge two different boards in 3D room space).
- **Flush-on-Board Z-Stacking (`computeFlushEvidenceZ`):** Every non-overlapping item is pinned physically flush at `z = 0.008`, and only genuinely overlapping sheets step chronologically by real paper thickness — guaranteeing zero detached/floating objects during 180° flips.

---

## 2. Stage Geometry, Practical Lamps, Wall Bounce & 3D Material Realism

| Element | World Geometry & Placement | Texture / Material Spec |
|---|---|---|
| **Painted Plaster Wall** | `Plane` behind board at `z = -0.35`, extending past all camera angles | `makePlasterWallTextures(wallColor, seed)` subtle matte plaster albedo + bump/normal relief lit by soft `wallBounceColor`/`wallBounceIntensity` so the walnut frame drop-shadow and room depth read clearly (zero pitch-black void) |
| **Walnut Frame & Pivot Brackets** | Mitered beveled frame around dynamic `board.width x board.height` + matte iron side pivot brackets | `makeWoodTexture(seed)` weathered dark walnut grain, caught by an angled upper-rear `rimColor`/`rimIntensity` glint during 180° X-axis `board.flips[]` |
| **Glowing Overhead Dome / Track Rail** | Single practical metal dome (`compact`/`standard`) or iron gallery track rail via `computeTrackLampPositions(board, lampPos)` (`wide`/`mega-wall` or `board.trackLamps` / `zones[].lamp: true`) | Warm glowing incandescent filament bulb inside matte enamel hood + soft Fresnel additive volumetric light cone (`beamOpacity`) + fine beam-confined 3D dust motes (small radius, low opacity `0.16–0.22`, never smearing across close-up lenses) |
| **Curved 3D Evidence Sheets** | `createCurvedSheetGeometry(w, h, thickness, deformFn)` across all 18 `EVIDENCE_TYPES` | Deforms front, back, and perimeter edge thickness together; smooth matte bond paper for `sticky_note` (zero burlap crosshatch); crinkled translucent polyethylene (`makePlasticCrinkleTexture`) and balanced brushed-brass props (`roughness: 0.36`, `metalness: 0.72`) inside `evidence_bag`; hinged curling 3D pages on `multi_page_dossier` |
| **Zero-Clipping Cords & Interlocking Chain** | `computeConnectionClearanceZ` + `createYarnConnection` | Splines arch smoothly in front of any intervening paper/folder/bag with zero paper-piercing clipping, paired with a crisp PCSS shadow AND soft projected hover-shadow ribbon underneath (`dy = -0.055`). `chain` renders real alternating 90°-rotated brushed-silver metallic ring links |
| **Authentic Waxy Grease Pencil** | Canvas stroke pass in `casekit-2d.js` | Darker crimson (`#9e1318`) or chalky off-white (`#ebe6da`) chinagraph pigment with paper-grain micro-skip gaps and uneven hand pressure — zero neon vector ellipses |

---

## 3. Four Calibrated Mood Presets (`assets/lights.json`)

Every preset configures both 3D lighting (`wallColor`, `wallBounceColor`, `wallBounceIntensity`, `frameColor`,
`lampColor`, `lampIntensity`, `lampAngle`, `lampPenumbra`, `beamOpacity`, `rimColor`, `rimIntensity`, `fillColor`,
`hemiSky`, `hemiGround`, `dustColor`, `dustOpacity`) and `CasePost` grading (`exposure`, `contrast`, `saturation`,
`tint`, `shadowTint`, `shadowLift`, `vignette`, `grain`, `grainSize`, `ao`, `aoTint`, `chroma`, `sharpen`, `bloom`):

| Mood Preset | Visual Character | Key, Wall Bounce & Rim Calibration | Shadow & Post Profile |
|---|---|---|---|
| `noir-tungsten` *(default)* | Classic late-night detective office | Dark teal-slate plaster wall (`#0c1215`) with gentle bounce, warm tungsten dome pool (`#ffd6a3`) | Rich warm-amber shadows, glowing overhead lamp cone, subtle Kodak 35mm grain (`0.006–0.008`) |
| `cold-case` | Clinical forensics / fluorescent archive | Cool slate-blue plaster wall, crisp pale steel overhead pool, cool steel rim | Deep slate-navy shadow tint, desaturated cold midtones, clean micro-contrast |
| `amber-archive` | Vintage 1970s microfilm & newsprint vault | Warm sepia-umber plaster wall, aged amber brass-lamp pool | Warm mahogany shadow lift, soft golden filament bloom, archival paper warmth |
| `night-raid` | Urgent tactical briefing / moonlit pinspot | Deep obsidian-indigo plaster wall, narrow high-contrast beam, crisp rim | Dramatic pool falloff (`centerToCorner`), crimson/amber conflict pop, deep indigo surround |

> **Bitrate-Smart 35mm Film Grain:** All four moods use calibrated Kodak 35mm grain (`0.006–0.008`, `grainSize: 1.6`),
> suppressed inside heavy bokeh blur — giving authentic analog texture without bloating H.264/H.265 video bitrates.

---

## 4. PCSS Shadows & `CasePost` Pipeline

### Overhead PCSS Soft Shadows (`enableSoftShadows`)
- Primary overhead `SpotLight` (and multi-zone track spots on `wide`/`mega-wall`) uses a `2048x2048` shadow map with
  **PCSS blocker search + Vogel disk filter** (`shadow.bias = -0.00018`, `shadow.normalBias = 0.008`).
- Pin needles, staples, and flat paper areas cast tight contact shadows; lifted corners, bulging evidence bags, and
  hovering cords cast softly widening penumbras proportional to `+Z` elevation.

### `CasePost` Multi-Pass `HalfFloatType` MSAA Pipeline
1. **Pass 1 — True View-Depth Bokeh & Rack-Focus DoF (`40-tap Vogel disk`):** Computes signed Circle of Confusion from
   linear camera view depth against live `focusDist` (supporting animated `rack-focus` pulls between `foregroundId` and
   background `focus` targets!) and `shot.aperture`. Inspect live CoC via `?dof=debug`.
2. **Pass 2 — Contact SSAO:** Tinted by `post.aoTint` / `post.shadowTint` beneath curled edges, folder flaps, evidence
   bag bulges, and walnut bevels.
3. **Pass 3 — Documentary Grade:** ACES Filmic tone mapping, shadow-tint lift (preserving readable surface and wall
   detail instead of crushed `#000000`), radial spotlight vignette, subtle corner lateral chroma, in-focus sharpen, and
   deterministic bokeh-suppressed 35mm grain.

---

## 5. Craft Guardrails (What Breaks the Illusion)

| Illusion-Breaking Artifact | Why It Reads Fake | Clean Fix |
|---|---|---|
| **Pitch-black void around the board** | Erases the physical room & walnut frame | Keep calibrated `wallBounceIntensity`, plaster wall texture, and rim light (`lumaP5 >= 0.012`) |
| **Cords piercing through paper sheets** | Destroys 3D depth immediately | Rely on `computeConnectionClearanceZ` + projected hover-shadow ribbons |
| **Giant blurry dust blotches or burlap sticky notes** | Distracts over close-up text | Use v3 beam-confined micro dust motes and smooth matte bond `sticky_note` print |
| **Blank blue/black photo boxes or cartoon faces** | Shatters documentary credibility | Use v3 darkroom/CCTV `PHOTO_PRESETS`, ingested local photos, or post-Gate-2 AI imagery graded via `developPhoto(...)` |
| **Tiny horizontal board strip in 9:16 video** | Wastes 65% of vertical phone screens on empty wall | Use v3 portrait-native `9:16` framing (`portraitMode: 'auto' | 'pan-strip' | 'fill-height'`) |
| **RGB calibration leaks or clipped HUD titles** | Breaks broadcast polish | Use `capture.py`'s isolated `cal.h264` calibration, dynamic HUD text measurement, and `measure.py --strict` (`borderClean >= 0.90`) |
