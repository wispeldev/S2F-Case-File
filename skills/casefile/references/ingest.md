# Smart Investigative Ingestion (`scripts/ingest.py`) & `mediaCache`

Use Path 3 when the user provides a local folder of real event materials — photographs, scanned clippings, field notes,
CSV call/bank logs, JSON exports, PDF dossiers, or audio recordings.

---

## 1. Running `ingest.py`

```bash
python <skill_dir>/scripts/ingest.py <source_folder> --out <project_dir>
```

`ingest.py` recursively scans `<source_folder>`, normalizes web-ready copies into `<project_dir>/media/`, computes
SHA-256 hashes, runs zero-dependency pure-Python investigative extraction over text/CSV/JSON/PDF files, suggests
CaseFile v3.0 evidence types, and writes `<project_dir>/evidence_manifest.json`.

---

## 2. Supported Formats & Smart v3 Evidence Suggestions

| Category | Extensions | Ingestion & Intelligence Behavior | v3 `suggestedType` Mapping |
|---|---|---|---|
| **Images** | `.jpg`, `.jpeg`, `.png`, `.webp`, `.bmp`, `.tif`, `.tiff` | EXIF-transposed & capped to `--max-dim` (default `2048px`), copied to `<project>/media/`, SHA-256 hashed | `polaroid`, `id_card`, `newspaper_clipping`, `folded_route_map`, `receipt`, `typed_document`, or `sticky_note` |
| **Text / Data** | `.txt`, `.md`, `.json`, `.csv` | UTF-8 normalized (preserving all 12 Turkish glyphs), CSV headers / JSON keys parsed, **dates, entities & high-signal snippets extracted** | `call_log` (HTS/CDR/tower headers), `chat_printout` (SMS/chat logs), `bank_statement` (IBAN/debit/credit), `contradiction_card`, `receipt`, `sticky_note`, or `typed_document` |
| **PDFs** | `.pdf` | Rasterized via `pymupdf` (`fitz`) when installed, else pure-Python + Pillow fallback; **dates, entities & snippets extracted** | `multi_page_dossier` (multi-page or dossier files), `bank_statement`, `call_log`, `newspaper_clipping`, or `typed_document` |
| **Archive Audio** | `.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`, `.aac` | Probed via `ffprobe` (duration, sample rate, channels); optionally transcoded to 48 kHz stereo PCM16 via `--normalize-audio` | `audio_cassette` (tape/cassette/voicemail/kaset filenames) or `archive_audio` |

---

## 3. Pure-Python Investigative Intelligence (`evidence_manifest.json`)

With zero additional dependencies, `ingest.py` enriches every document and emits case-level summaries ready for Gate 1
(`story.md`) and `case.json` `entities[]` / timeline authoring:

- **Per-Item Intelligence Fields:**
  - `extractedDates`: candidate dates matching `YYYY-MM-DD`, `DD.MM.YYYY`, `DD/MM/YYYY`, `DD Month YYYY` (English & Turkish months), `Month DD, YYYY`, and standalone `19xx`/`20xx` years.
  - `extractedEntities`: candidate multi-word capitalized proper nouns, organizations, and Turkish names (e.g., `Ğüzin Şahin`, `İsmail Öztürk`, `Marmara Freight Ltd`), filtered against English and Turkish stop words.
  - `snippets`: top 2–3 high-signal quote lines scored by presence of dates, timestamps, currency amounts, phone/IBAN/case codes, investigative keywords, and entity names.
  - `citation`: structured provenance `{ "sourceFile": "<relPath>", "sha256": "sha256:...", "ingestedAt": "<ISO-8601 UTC>" }`.
- **Top-Level Case Intelligence Summaries:**
  - `discoveredEntities`: aggregated `[ { "name", "mentions", "sources": ["ev_01_...", ...] } ]` ranked by frequency — wire straight into `case.json` `entities[]`!
  - `timelineHints`: chronologically sorted `[ { "date", "sortKey", "sources": [...], "snippet" } ]` — wire straight into your Gate 1 chronological beat sheet!

---

## 4. Wiring `mediaCache` & `audioCues[]`

After Gate 1 approval, wire ingested assets into `<project>/case.json`:

1. Set `evidence[].media` to the relative path inside `<project>/media/` and choose `photoStyle` (`polaroid`,
   `newsprint_halftone`, `surveillance`, `archival_gloss`) so `developPhoto(...)` grades local photos naturally.
2. Copy the `mediaCache` map directly from `evidence_manifest.json` (`source: "local"`, `generatedAfterGate2: false`):

```json
{
  "mediaCache": {
    "ev_02_station": {
      "path": "media/station_9f86d081.png",
      "hash": "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
      "source": "local",
      "generatedAfterGate2": false
    }
  }
}
```

3. For audio items (`audio_cassette` / `archive_audio`), wire an `audioCues[]` `archive_clip` entry with `diegeticFx`
   (`telephone`, `cassette`, or `police_radio`).

---

## 5. Cache Hygiene Rules

- **Never reference files outside `<project>/media/`** via absolute paths in `case.json`; headless capture serves
  `<project>/` over HTTP.
- **Read-only source directory:** `ingest.py` never mutates original user files; all normalized assets live in
  `<project>/media/`.
- **Accurate `source` tags:** `"local"` (`generatedAfterGate2: false`) for ingested materials, `"procedural"` for
  darkroom presets, and `"ai"` (`generatedAfterGate2: true`) strictly for post-Gate-2 imagery under `media/cache/`.
