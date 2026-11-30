# Evidence Palette: 18 Tactile Types, Semantic Auto-Layout, Entities & Dynamic Lifecycle

CaseFile v3.0 gives you an expanded **Physical Evidence Workshop** — **18 tactile 3D evidence types**, **Semantic
Auto-Layout**, an **`entities[]` registry** for Spotlight Isolation, **dynamic board lifecycle** (`unpinAt`, `exitAt`,
`replaceWith`, `cutAt`, `pageFlipAt`), zero-clipping hover-shadowed connections (`style: 'conflict'`), and authentic
paper/print realism.

---

## 1. All 18 Physical Evidence Types (`EVIDENCE_TYPES`)

Every item builds curved 3D volume (`createCurvedSheetGeometry`) with type-calibrated thickness, physical mass
(`EVIDENCE_MASS_DEFAULTS`), and settle spring response:

### 10 Core Physical Types
| `type` | Physical Construction & Feel | Default `mass` | Typical `size` | Key Details |
|---|---|---|---|---|
| `manila_folder` | Heavy double-cardboard kraft dossier (`thickness: 0.036`) with hinged cover & tab | `1.8` | `[3.2, 4.0]` | Front cover swings open smoothly at `openAt` (`enterStyle: 'folder_open'`) |
| `evidence_bag` | Crinkled translucent 3D ziplock plastic bag (`makePlasticCrinkleTexture`) with red/blue seal & custody label | `1.4` | `[2.2, 2.8]` | Seals any of **6 real 3D props** (`bagProp`: `brass_key`, `shell_casing`, `receipt`, `microfilm`, `watch`, `usb_drive`) |
| `polaroid` | Thick satin cardstock frame (`thickness: 0.024`, `roughness: 0.30`) & bevel inset | `0.9` | `[2.1, 2.5]` | Develops local, procedural, or post-Gate-2 AI photos via `developPhoto`; handwritten `CaseHand` caption |
| `map_schematic` | Folded vintage rail, harbor, floorplan, or city blueprint schematic | `0.65` | `[3.8, 2.8]` | Coordinate grid, dashed routes & markers (ideal with `behind: true`) |
| `mystery_card` | Crisp heavy matte dossier index card | `0.55` | `[1.8, 2.4]` | Bold crimson `?` emblem + docket code for unidentified suspects or gaps |
| `newspaper_clipping` | Folded multi-layer newsprint with serrated torn bottom edge & halftone photo | `0.5` | `[2.8, 3.2]` | `CaseNews` headline & multi-column copy; pairs with waxy grease-pencil marks |
| `typed_document` | Aged cream/bond forensic report, manifest, or interview transcript | `0.45` | `[2.6, 3.4]` | `CaseTypewriter` copy; ideal canvas for highlighters, redactions & stamps |
| `receipt` | Ultra-thin crinkled thermal paper strip (`thickness: 0.008`) with curl & draft tremor | `0.2` | `[1.2, 2.6]` | Toll tickets, fuel slips, bar tabs, ATM timestamps that break an alibi |
| `sticky_note` | Smooth matte bond adhesive Post-it (`thickness: 0.008`, zero burlap weave) with curled corner | `0.18` | `[1.4, 1.4]` | **6 `postitColor` hues**: `yellow`, `pink`, `red`, `blue`, `green`, `orange` |
| `tape_strip` | Standalone torn translucent masking-tape strip | `0.12` | `[1.4, 0.35]` | Label strips, quick zone dividers, or repair tape across corners |

### 8 New v3 Investigative Print Types
| `type` | Physical Construction & Feel | Default `mass` | Typical `size` | Key Details |
|---|---|---|---|---|
| `multi_page_dossier` | Heavy bound multi-page case file with binder punch holes, `PAGE X / N`, and **hinged 3D flipping top page** | `1.65` | `[3.0, 3.8]` | Author `pages[]` + `pageFlipAt: [t1, t2]` — each timestamp curls/flips the 3D top sheet with `page_flip` foley! |
| `audio_cassette` | Forensic cassette tape shell/label card + printed acoustic waveform trace + timecoded transcript | `1.15` | `[2.6, 1.8]` | Pairs with `cassette_click` foley and `audioCues[]` `archive_clip` (`diegeticFx: 'cassette'`) |
| `contradiction_card` | High-impact split comparison card (`"STATEMENT A"` vs `"EVIDENCE B"`) with bold crimson `≠` conflict seal | `0.72` | `[3.0, 2.1]` | Ideal visual centerpiece for exposing alibi breaks and forged records |
| `folded_route_map` | Multi-fold topographical/street route map with crease shadows, grid ticks, numbered waypoints & compass rose | `0.68` | `[3.8, 2.8]` | Crisp crimson route path across suspect travel corridors or shipping lanes |
| `id_card` | Archival photocopied ID / passport / deed sheet with monochrome darkroom portrait, official border, MRZ & scanner streak | `0.6` | `[2.4, 1.7]` | Grounds suspects, shell-company directors, and forged identities |
| `bank_statement` | Financial statement / wire ledger with account/IBAN header, date/description/debit/credit columns & flagged rows | `0.42` | `[2.8, 3.4]` | Follow-the-money trails, offshore wires, midnight withdrawals |
| `call_log` | Telecom HTS call detail record table (caller, callee, timestamp, duration, cell-tower ID, highlighted rows) | `0.4` | `[2.8, 3.4]` | Cell-tower triangulation and midnight call bursts |
| `chat_printout` | Printed SMS / messaging / email forensic transcript with sender/timestamp headers and alternating message blocks | `0.35` | `[2.5, 3.2]` | Modern cyber, whistleblower, and conspirator conversations |

### Physical Paper Imperfections (`wear`)
Set optional `wear: { crinkle: 0..1, dogEar: 0..1, stains: 0..1, stapleMarks: boolean, creaseCount: 0..3 }` on any item
for lived-in tactile realism without compromising legibility.

---

## 2. Semantic Auto-Layout (`case-layout.js`)

Omit raw `pos: [x, y]` and let `solveBoardLayout(manifest)` position evidence deterministically with zero unwanted
overlap across `compact`, `standard`, `wide`, and `mega-wall` boards:

```json
{
  "id": "ev_call_log",
  "type": "call_log",
  "zone": "timeline_left",
  "cluster": "night_calls",
  "attachTo": "ev_suspect_id",
  "relation": "below",
  "order": 2,
  "size": [2.8, 3.4],
  "enterAt": 4.2
}
```

- **`zone`:** Targets a named zone in `board.zones[]` (`{ id, name, label, side, surface, lamp, bounds }`).
- **`cluster`:** Groups related documents into a cohesive spatial neighborhood.
- **`attachTo` + `relation`:** Anchors relative to another evidence ID using `LAYOUT_RELATIONS`: `'below'`, `'above'`,
  `'left'`, `'right'`, `'near'`, or `'overlap'`.
- Explicit `pos: [x, y]` still works identically and can be freely mixed with semantic layout hints in the same manifest.

---

## 3. Entity Registry (`entities[]`) & Spotlight Isolation

Declare key suspects, companies, locations, accounts, events, or artifacts in top-level `entities[]`
(`kind`: `'person' | 'organization' | 'location' | 'account' | 'event' | 'artifact'`) and tag evidence with
`entityIds: ["ent_keller"]`. On any shot, setting `"spotlightEntity": "ent_keller"` smoothly dims unrelated cards and
cords to ~42% brightness while keeping every clue tied to that entity crisply lit.

---

## 4. Dynamic Board Lifecycle (`unpinAt`, `exitAt`, `replaceWith`, `cutAt`, `pageFlipAt`)

Keep long-form walls alive and uncluttered as theories evolve:
- **`unpinAt` / `exitAt` (on `evidence[]`):** Animates the pushpin pulling out along `+Z` (firing `unpin_pull` foley)
  and smoothly lifts/slides the cleared or superseded item off the board.
- **`replaceWith` (on `evidence[]`):** Coordinates a clean handoff to a replacement evidence ID.
- **`pageFlipAt: [t1, t2]` (on `multi_page_dossier`):** Flips the hinged 3D top page curl smoothly to reveal subsequent
  entries in `pages[]` (firing `page_flip` foley).
- **`cutAt` (on `connections[]`):** Severs a disproven connection cleanly into two drooping cut ends hanging from Pin 1
  and Pin 2 (firing `string_cut` foley).

---

## 5. Fasteners, Zero-Clipping Cords, Conflict Style & 5 Pen/Stamp Tools

### 4 Fasteners & 9 Pushpin Colors
- **`fastener`:** `pushpin` *(default, 9 colors: `crimson`, `red`, `brass`, `black`, `ivory`, `white`, `yellow`, `blue`, `green`, plus optional arc `pinBounce: true`)*, `masking_tape`, `paperclip`, `staple`.

### 4 Connection Materials, Zero Clipping & Conflict Style (`connections[]`)
- **`material`:** `yarn` *(braided wool)*, `rubber_band` *(taut elastic + `RubberSnapSpring`)*, `twine` *(coarse hemp)*,
  and **`chain`** *(interlocking 90°-rotated brushed-silver metallic ring links — never a striped tube)*.
- **Zero Paper Clipping + Floating Hover Shadows:** Every connection runs `computeConnectionClearanceZ` to arch cleanly
  in front of any intervening paper/folder/bag and casts both a PCSS shadow and a soft floating hover-shadow ribbon.
- **`style`:** `'solid'` *(default)*, **`'conflict'`** *(crimson/amber warning weave + 3D mid-span badge showing
  `conflictLabel || '≠'`)*, or `'dashed'`.
- **4-Stage Causal Choreography:** `pin1At` → `wrapAt` → `stretchAt..stretchDur` → `pin2At` (with automatic multi-cord
  pin-neck stacking).

### 5 Live Annotation Tools (`annotations[]`)
- `highlighter` (`highlight`, 4 translucent colors)
- `grease_pencil` (`circle`, `cross`, `arrow`, `question` — authentic waxy `#9e1318` crimson or `#ebe6da` off-white chinagraph skips over paper grain)
- `black_marker` (`redact`, `strikeout`)
- `pen` (`underline`, `bracket`, `margin_note`)
- `stamp` (`stamp` — `GUILTY`, `INNOCENT`, `CLOSED`, `CONFIDENTIAL`, `VERIFIED`, `MISSING`, `SOLVED`, or custom `text`)

---

## 6. Darkroom `developPhoto`, 10 `PHOTO_PRESETS` & Offline Turkish Fonts

- Every photograph (`local`, `procedural`, or post-Gate-2 `ai`) passes through `developPhoto(src, opts)` across 4 styles
  (`polaroid`, `newsprint_halftone`, `surveillance`, `archival_gloss`).
- **10 Realistic Darkroom & Architectural CCTV Presets (`photoPreset`):** `noir_silhouette`, `shadow_profile`,
  `suspect_male`, `suspect_female`, `suspect_elder`, `cctv_corridor`, `surveillance_still`, `crime_scene`,
  `depot_night`, `freight_yard` — real perspective depth, rim lighting, wet-tarmac specular streaks, film halation, and
  scanlines (zero blank boxes or cartoon faces).
- **Offline Turkish TTFs ([fonts.css](../assets/fonts/fonts.css)):** `'CaseTypewriter'`, `'CaseNews'` (`400`, `700`),
  `'CaseHand'`, and `'CaseUI'` (`400`, `700`) cover all 12 Turkish Latin-Extended glyphs (`ğ Ğ ş Ş ı İ ö Ö ü Ü ç Ç`).
