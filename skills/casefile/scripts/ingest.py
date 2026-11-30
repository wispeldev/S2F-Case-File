#!/usr/bin/env python3
"""ingest.py - Smart investigative evidence scanner, normalizer, and entity/timeline extractor for CaseFile v3.0.

Recursively scans an input evidence directory for:
  - Images:       .jpg, .jpeg, .png, .webp, .bmp, .tif, .tiff
  - Text/notes:   .txt, .md, .json, .csv
  - PDFs:         .pdf  (uses PyMuPDF `fitz` when installed, else pure-Python + Pillow fallback)
  - Archive audio:.mp3, .wav, .m4a, .ogg, .flac, .aac (probed via `ffprobe`)

Normalizes and copies web-ready assets into <out>/media/ with SHA-256 hashes, suggests CaseFile v3.0
evidence types (polaroid, typed_document, newspaper_clipping, sticky_note, call_log, chat_printout,
bank_statement, id_card, audio_cassette, contradiction_card, folded_route_map, multi_page_dossier,
receipt, archive_audio), runs zero-dep investigative intelligence (candidate dates, entity names,
high-signal snippets, structured citation provenance, plus top-level `discoveredEntities` & `timelineHints`),
and emits <out>/evidence_manifest.json (plus ready-to-wire `mediaCache` entries).

Usage:
  python scripts/ingest.py ./raw_evidence --out ./my_case
  python scripts/ingest.py ./raw_evidence --out ./my_case --normalize-audio --max-dim 2048
"""

import argparse
import csv
import hashlib
import io
import json
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import zlib
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

IMAGE_EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tif', '.tiff'}
TEXT_EXTS = {'.txt', '.md', '.json', '.csv'}
PDF_EXTS = {'.pdf'}
AUDIO_EXTS = {'.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac'}
ALL_EXTS = IMAGE_EXTS | TEXT_EXTS | PDF_EXTS | AUDIO_EXTS

SCRIPT_DIR = Path(__file__).resolve().parent
ASSETS_DIR = SCRIPT_DIR.parent / 'assets'
FONTS_DIR = ASSETS_DIR / 'fonts'

MONTH_MAP = {
    # English
    'january': 1, 'jan': 1, 'february': 2, 'feb': 2, 'march': 3, 'mar': 3,
    'april': 4, 'apr': 4, 'may': 5, 'june': 6, 'jun': 6, 'july': 7, 'jul': 7,
    'august': 8, 'aug': 8, 'september': 9, 'sep': 9, 'sept': 9, 'october': 10, 'oct': 10,
    'november': 11, 'nov': 11, 'december': 12, 'dec': 12,
    # Turkish
    'ocak': 1, 'oca': 1, 'şubat': 2, 'subat': 2, 'şub': 2, 'mart': 3,
    'nisan': 4, 'nis': 4, 'mayıs': 5, 'mayis': 5, 'haziran': 6, 'haz': 6,
    'temmuz': 7, 'tem': 7, 'ağustos': 8, 'agustos': 8, 'ağu': 8,
    'eylül': 9, 'eylul': 9, 'eyl': 9, 'ekim': 10, 'eki': 10,
    'kasım': 11, 'kasim': 11, 'kas': 11, 'aralık': 12, 'aralik': 12, 'ara': 12,
}

MONTH_NAMES_RE = '|'.join(sorted((re.escape(m) for m in MONTH_MAP), key=len, reverse=True))

ENTITY_STOPWORDS = {
    # English common sentence starters / headers / calendar words
    'the', 'this', 'that', 'these', 'those', 'there', 'their', 'they', 'them', 'then',
    'when', 'where', 'what', 'which', 'while', 'with', 'from', 'into', 'over', 'under',
    'after', 'before', 'during', 'between', 'within', 'without', 'about', 'above', 'below',
    'date', 'time', 'note', 'notes', 'page', 'case', 'file', 'report', 'subject', 'summary',
    'evidence', 'exhibit', 'witness', 'suspect', 'statement', 'log', 'record', 'records',
    'header', 'footer', 'total', 'balance', 'amount', 'debit', 'credit', 'account', 'iban',
    'caller', 'callee', 'duration', 'sender', 'recipient', 'message', 'status', 'verified',
    'classified', 'confidential', 'archive', 'document', 'transcript', 'monday', 'tuesday',
    'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'march',
    'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
    'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
    'unknown', 'none', 'null', 'true', 'false', 'yes', 'no', 'item', 'entry', 'line',
    # Turkish common headers / sentence starters / calendar words
    'bir', 'bu', 'şu', 'su', 've', 'veya', 'ile', 'için', 'icin', 'gibi', 'olarak', 'daha',
    'ancak', 'fakat', 'lakin', 'çünkü', 'cunku', 'sonra', 'önce', 'once', 'kadar', 'göre',
    'tanık', 'tanik', 'şüpheli', 'supheli', 'ifade', 'ifadesi', 'tarih', 'saat', 'not',
    'sayfa', 'rapor', 'konu', 'belge', 'kayıt', 'kayit', 'dosya', 'delil', 'özet', 'ozet',
    'toplam', 'tutar', 'hesap', 'bakiye', 'gönderen', 'alıcı', 'mesaj', 'arama', 'süre',
    'ocak', 'şubat', 'subat', 'mart', 'nisan', 'mayıs', 'mayis', 'haziran', 'temmuz',
    'ağustos', 'agustos', 'eylül', 'eylul', 'ekim', 'kasım', 'kasim', 'aralık', 'aralik',
    'pazartesi', 'salı', 'sali', 'çarşamba', 'perşembe', 'cuma', 'cumartesi', 'pazar',
    'çıkış', 'cikis', 'giriş', 'giris', 'gizli', 'onaylı',
}

UPPER_CHARS = 'A-ZÇĞİÖŞÜ'
LOWER_CHARS = 'a-zçğıöşü'
CAP_WORD_RE = re.compile(rf'\b[{UPPER_CHARS}][{LOWER_CHARS}]{{1,24}}(?:[\'\-][{UPPER_CHARS}{LOWER_CHARS}]+)?\b')
MULTI_ENTITY_RE = re.compile(
    rf'\b([{UPPER_CHARS}][{LOWER_CHARS}]{{1,24}}(?:\s+(?:[{UPPER_CHARS}][{LOWER_CHARS}]{{1,24}}|A\.Ş\.|Ltd\.?|Inc\.?|Corp\.?|LLC|GmbH)){{1,3}})\b'
)
SIGNAL_KEYWORDS_RE = re.compile(
    r'\b(transfer|wire|iban|swift|paid|payment|cash|deposit|withdraw|call|tower|cell|alibi|'
    r'witness|suspect|missing|contradiction|conflict|deleted|erased|signed|forged|locked|'
    r'vault|berth|pier|depot|train|cargo|manifest|camera|cctv|footage|key|confess|denied|'
    r'tanık|şüpheli|ifade|çelişki|kayıp|havale|ödeme|dekont|baz|istasyon|vagon|anahtar|'
    r'kamera|kayıt|silindi|imza|çıkış|giriş|saat)\b',
    re.IGNORECASE,
)
TIME_RE = re.compile(r'\b(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b')
CURRENCY_RE = re.compile(
    r'(?:[$€£₺]\s?\d[\d.,]*|\b\d[\d.,]*\s?(?:USD|EUR|GBP|TRY|TL|CHF)\b)',
    re.IGNORECASE,
)
CODE_OR_PHONE_RE = re.compile(r'(?:\+?\d[\d\s\-]{7,15}\d|\bTR\d{2}\s?\d{4}|\b(?:CASE|REF|ID|CELL|TOWER)[-#:\s]?\w{2,12}\b)', re.IGNORECASE)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return 'sha256:' + h.hexdigest()


def slugify(name: str) -> str:
    s = re.sub(r'[^a-zA-Z0-9_-]+', '_', name.strip()).strip('_').lower()
    return s[:48] or 'item'


def read_text_utf8(path: Path) -> str:
    raw = path.read_bytes()
    for enc in ('utf-8-sig', 'utf-8', 'cp1254', 'latin-1'):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode('utf-8', errors='replace')


def _norm_token(tok: str) -> str:
    return tok.replace('İ', 'i').replace('I\u0307', 'i').lower().replace('\u0307', '').strip(".,;:!?()[]'\"")


def extract_dates(text: str) -> list[dict]:
    """Extract candidate dates (`YYYY-MM-DD`, `DD Month YYYY`, `Month DD, YYYY`, `DD.MM.YYYY`, years `19xx/20xx`).
    Returns list of `{ 'raw': str, 'sortKey': str }` deduplicated in appearance order."""
    if not text:
        return []
    found = []
    seen_spans: list[tuple[int, int]] = []
    seen_keys: set[str] = set()

    def _overlaps(a: int, b: int) -> bool:
        return any(not (b <= s0 or a >= s1) for s0, s1 in seen_spans)

    def _add(raw: str, sort_key: str, span: tuple[int, int]):
        if _overlaps(span[0], span[1]):
            return
        k = raw.strip().lower()
        seen_spans.append(span)
        if k not in seen_keys:
            seen_keys.add(k)
            found.append({'raw': raw.strip(), 'sortKey': sort_key})

    # 1. ISO YYYY-MM-DD
    for m in re.finditer(r'\b((?:19|20)\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b', text):
        _add(m.group(0), f'{m.group(1)}-{m.group(2)}-{m.group(3)}', m.span())

    # 2. DD.MM.YYYY or DD/MM/YYYY
    for m in re.finditer(r'\b(0?[1-9]|[12]\d|3[01])[./](0?[1-9]|1[0-2])[./]((?:19|20)\d{2})\b', text):
        dd, mm, yyyy = int(m.group(1)), int(m.group(2)), m.group(3)
        _add(m.group(0), f'{yyyy}-{mm:02d}-{dd:02d}', m.span())

    # 3. DD Month YYYY (EN + TR)
    for m in re.finditer(rf'\b(0?[1-9]|[12]\d|3[01])\s+({MONTH_NAMES_RE})\.?\s+((?:19|20)\d{{2}})\b', text, re.IGNORECASE):
        dd = int(m.group(1))
        mm = MONTH_MAP.get(_norm_token(m.group(2)), 1)
        yyyy = m.group(3)
        _add(m.group(0), f'{yyyy}-{mm:02d}-{dd:02d}', m.span())

    # 4. Month DD, YYYY (EN + TR)
    for m in re.finditer(rf'\b({MONTH_NAMES_RE})\.?\s+(0?[1-9]|[12]\d|3[01]),?\s+((?:19|20)\d{{2}})\b', text, re.IGNORECASE):
        mm = MONTH_MAP.get(_norm_token(m.group(1)), 1)
        dd = int(m.group(2))
        yyyy = m.group(3)
        _add(m.group(0), f'{yyyy}-{mm:02d}-{dd:02d}', m.span())

    # 5. Standalone years 19xx / 20xx not already part of a full date
    for m in re.finditer(r'\b((?:19|20)\d{2})\b', text):
        yr = m.group(1)
        _add(yr, f'{yr}-00-00', m.span())

    return found


def extract_entities(text: str, max_entities: int = 24) -> list[str]:
    """Extract candidate multi-word proper nouns & Turkish names, filtered against EN/TR stop words."""
    if not text:
        return []
    counts: dict[str, int] = defaultdict(int)
    first_seen: dict[str, int] = {}
    order = 0

    for m in MULTI_ENTITY_RE.finditer(text):
        raw_parts = m.group(1).split()
        # Trim leading/trailing stop words (e.g., "Tanık Ğüzin Şahin" -> "Ğüzin Şahin")
        while raw_parts and _norm_token(raw_parts[0]) in ENTITY_STOPWORDS:
            raw_parts.pop(0)
        while raw_parts and _norm_token(raw_parts[-1]) in ENTITY_STOPWORDS:
            raw_parts.pop()
        if len(raw_parts) < 2:
            continue
        if all(_norm_token(p) in ENTITY_STOPWORDS for p in raw_parts):
            continue
        cand = ' '.join(raw_parts).strip('.,;:!?()[]')
        if len(cand) < 4:
            continue
        if cand not in first_seen:
            first_seen[cand] = order
            order += 1
        counts[cand] += 1

    ranked = sorted(counts.keys(), key=lambda k: (-counts[k], first_seen[k]))
    return ranked[:max_entities]


def extract_snippets(text: str, entities: list[str] | None = None, max_snippets: int = 3) -> list[str]:
    """Extract top 2-3 high-signal quote snippets (lines/sentences with dates, currency, times, or key terms)."""
    if not text:
        return []
    ent_set = set(entities or [])
    candidates = []
    for raw_line in text.splitlines():
        ln = re.sub(r'\s+', ' ', raw_line).strip()
        if len(ln) < 16:
            continue
        # Split long paragraphs into sentences while keeping tabular/log lines intact
        if len(ln) > 220 and ('. ' in ln or '? ' in ln or '! ' in ln):
            parts = re.split(r'(?<=[.!?])\s+', ln)
            candidates.extend(p.strip() for p in parts if len(p.strip()) >= 16)
        else:
            candidates.append(ln)

    scored = []
    seen = set()
    for idx, cand in enumerate(candidates):
        key = cand.lower()
        if key in seen:
            continue
        seen.add(key)
        score = 0.0
        if extract_dates(cand):
            score += 3.0
        if TIME_RE.search(cand):
            score += 2.5
        if CURRENCY_RE.search(cand):
            score += 3.0
        if CODE_OR_PHONE_RE.search(cand):
            score += 2.2
        kw_hits = len(SIGNAL_KEYWORDS_RE.findall(cand))
        score += min(5.0, kw_hits * 1.8)
        if any(e in cand for e in ent_set):
            score += 1.6
        if 30 <= len(cand) <= 190:
            score += 0.6
        if score > 0.0:
            scored.append((score, -idx, cand))

    scored.sort(reverse=True)
    if not scored and candidates:
        # Fallback to first meaningful line so text docs still have at least 1 snippet
        return [candidates[0][:220]]
    return [c[:220] for _, _, c in scored[:max_snippets]]


def analyze_document_text(text: str) -> dict:
    """Run pure-Python investigative extraction over document text."""
    date_objs = extract_dates(text)
    entities = extract_entities(text)
    snippets = extract_snippets(text, entities=entities, max_snippets=3)
    return {
        'extractedDates': [d['raw'] for d in date_objs],
        '_dateEntries': date_objs,
        'extractedEntities': entities,
        'snippets': snippets,
    }


def load_font(size: int, family: str = 'CaseTypewriter.ttf'):
    candidate = FONTS_DIR / family
    if candidate.is_file():
        try:
            return ImageFont.truetype(str(candidate), size=size)
        except OSError:
            pass
    try:
        return ImageFont.load_default(size=size)
    except (TypeError, OSError, AttributeError):
        return ImageFont.load_default()


def probe_audio(path: Path) -> dict:
    ffprobe = shutil.which('ffprobe')
    if not ffprobe:
        return {}
    cmd = [
        ffprobe, '-v', 'error',
        '-show_entries', 'format=duration,bit_rate',
        '-show_entries', 'stream=codec_type,codec_name,sample_rate,channels',
        '-of', 'json', str(path)
    ]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0 or not r.stdout.strip():
        return {}
    try:
        info = json.loads(r.stdout)
        au = next((s for s in info.get('streams', []) if s.get('codec_type') == 'audio'), {})
        fmt = info.get('format', {})
        dur = float(fmt.get('duration')) if fmt.get('duration') else None
        sr = int(au.get('sample_rate')) if au.get('sample_rate') else None
        ch = int(au.get('channels')) if au.get('channels') else None
        return {
            'durationSec': round(dur, 3) if dur is not None else None,
            'sampleRate': sr,
            'channels': ch,
            'codec': au.get('codec_name'),
            'bitRate': int(fmt['bit_rate']) if fmt.get('bit_rate') else None,
        }
    except Exception:
        return {}


def extract_pdf_text_fallback(pdf_path: Path) -> list[str]:
    """Best-effort pure-Python text extraction from uncompressed or FlateDecode PDF streams."""
    data = pdf_path.read_bytes()
    chunks = []
    for m in re.finditer(rb'stream[\r\n]+(.*?)[\r\n]+endstream', data, re.DOTALL):
        raw_stream = m.group(1)
        decoded = None
        for payload in (raw_stream,):
            try:
                decoded = zlib.decompress(payload)
                break
            except zlib.error:
                pass
        if decoded is None:
            decoded = raw_stream
        for tm in re.finditer(rb'\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*(?:Tj|TJ|\'|\")', decoded):
            txt = tm.group(1)
            txt = txt.replace(rb'\(', b'(').replace(rb'\)', b')').replace(rb'\\', b'\\')
            try:
                s = txt.decode('utf-8', errors='ignore')
            except Exception:
                s = ''
            s = re.sub(r'\s+', ' ', s).strip()
            if len(s) >= 2 and sum(ch.isalnum() for ch in s) >= 1:
                chunks.append(s)
        for am in re.finditer(rb'\[(.*?)\]\s*TJ', decoded, re.DOTALL):
            parts = []
            for sm in re.finditer(rb'\(([^()\\]*(?:\\.[^()\\]*)*)\)', am.group(1)):
                s = sm.group(1).replace(rb'\(', b'(').replace(rb'\)', b')').decode('utf-8', errors='ignore')
                parts.append(s)
            joined = re.sub(r'\s+', ' ', ''.join(parts)).strip()
            if len(joined) >= 2:
                chunks.append(joined)

    page_count = len(re.findall(rb'/Type\s*/Page\b(?!s)', data))
    page_count = max(1, page_count)
    if not chunks:
        return [f'[Scanned or compressed PDF: {pdf_path.name} ({page_count} page(s))]']
    joined_all = '\n'.join(chunks)
    if page_count == 1:
        return [joined_all]
    step = max(1, len(chunks) // page_count)
    pages = []
    for i in range(0, len(chunks), step):
        pages.append('\n'.join(chunks[i:i + step]))
    return pages[:page_count]


def render_pdf_page_pillow(text: str, title: str, page_num: int, total_pages: int, out_path: Path, width: int = 1240, height: int = 1600):
    """Render a crisp archival document sheet PNG for a PDF page when fitz is unavailable."""
    img = Image.new('RGB', (width, height), (238, 232, 218))
    draw = ImageDraw.Draw(img)
    draw.rectangle([44, 44, width - 44, height - 44], outline=(185, 175, 155), width=2)
    draw.line([(72, 130), (width - 72, 130)], fill=(120, 108, 92), width=2)

    f_hdr = load_font(22, 'CaseTypewriter.ttf')
    f_body = load_font(24, 'CaseTypewriter.ttf')
    f_meta = load_font(18, 'CaseUI.ttf')

    draw.text((72, 74), f'ARCHIVE DOCUMENT // {title[:44]}', fill=(38, 34, 30), font=f_hdr)
    page_lbl = f'PAGE {page_num}/{total_pages}'
    tb = draw.textbbox((0, 0), page_lbl, font=f_meta)
    draw.text((width - 72 - (tb[2] - tb[0]), 78), page_lbl, fill=(95, 86, 76), font=f_meta)

    max_w = width - 160
    y = 166
    line_h = 34
    for para in text.splitlines():
        words = para.split()
        if not words:
            y += line_h // 2
            continue
        cur = []
        for w in words:
            test = ' '.join(cur + [w])
            bbox = draw.textbbox((0, 0), test, font=f_body)
            if (bbox[2] - bbox[0]) > max_w and cur:
                draw.text((80, y), ' '.join(cur), fill=(32, 30, 28), font=f_body)
                y += line_h
                cur = [w]
                if y > height - 100:
                    break
            else:
                cur.append(w)
        if cur and y <= height - 100:
            draw.text((80, y), ' '.join(cur), fill=(32, 30, 28), font=f_body)
            y += line_h
        if y > height - 100:
            draw.text((80, height - 86), '[... truncated ...]', fill=(130, 40, 40), font=f_meta)
            break

    img.save(out_path, format='PNG', optimize=True)


def render_pdf_assets(pdf_path: Path, media_dir: Path, slug: str, hash_short: str, max_pages: int) -> tuple[list[dict], str]:
    """Render PDF pages to PNGs using PyMuPDF (`fitz`) if installed, else Pillow fallback."""
    pages_meta = []
    full_text = []

    try:
        import fitz  # type: ignore
        doc = fitz.open(str(pdf_path))
        total = min(len(doc), max_pages)
        for idx in range(total):
            page = doc[idx]
            txt = page.get_text('text').strip()
            if txt:
                full_text.append(txt)
            pix = page.get_pixmap(dpi=150, alpha=False)
            out_name = f'{slug}_{hash_short}_p{idx + 1:02d}.png'
            out_path = media_dir / out_name
            pix.save(str(out_path))
            pages_meta.append({
                'page': idx + 1,
                'mediaPath': f'media/{out_name}',
                'width': pix.width,
                'height': pix.height,
                'hash': sha256_file(out_path),
                'renderer': 'pymupdf',
            })
        doc.close()
        return pages_meta, '\n\n'.join(full_text)
    except ImportError:
        pass
    except Exception as exc:
        print(f'  warning: PyMuPDF failed on {pdf_path.name} ({exc}); using fallback', file=sys.stderr)

    page_texts = extract_pdf_text_fallback(pdf_path)
    total = min(len(page_texts), max_pages)
    for idx in range(total):
        txt = page_texts[idx]
        full_text.append(txt)
        out_name = f'{slug}_{hash_short}_p{idx + 1:02d}.png'
        out_path = media_dir / out_name
        render_pdf_page_pillow(txt, pdf_path.name, idx + 1, total, out_path)
        with Image.open(out_path) as im:
            w, h = im.size
        pages_meta.append({
            'page': idx + 1,
            'mediaPath': f'media/{out_name}',
            'width': w,
            'height': h,
            'hash': sha256_file(out_path),
            'renderer': 'pillow-fallback',
        })
    return pages_meta, '\n\n'.join(full_text)


def normalize_image(src: Path, media_dir: Path, slug: str, hash_short: str, max_dim: int) -> dict:
    ext = src.suffix.lower()
    web_ext = ext if ext in {'.jpg', '.jpeg', '.png', '.webp'} else '.png'
    if web_ext == '.jpeg':
        web_ext = '.jpg'
    out_name = f'{slug}_{hash_short}{web_ext}'
    out_path = media_dir / out_name

    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)
        orig_w, orig_h = im.size
        resized = False
        if max(orig_w, orig_h) > max_dim:
            scale = max_dim / float(max(orig_w, orig_h))
            new_w = max(1, round(orig_w * scale))
            new_h = max(1, round(orig_h * scale))
            im = im.resize((new_w, new_h), Image.LANCZOS)
            resized = True
        w, h = im.size
        if not resized and ext in {'.jpg', '.jpeg', '.png', '.webp'}:
            shutil.copy2(src, out_path)
        else:
            if web_ext == '.jpg':
                if im.mode in ('RGBA', 'LA', 'PA', 'P'):
                    im = im.convert('RGB')
                im.save(out_path, format='JPEG', quality=92)
            elif web_ext == '.webp':
                im.save(out_path, format='WEBP', quality=90)
            else:
                im.save(out_path, format='PNG', optimize=True)

    return {
        'mediaPath': f'media/{out_name}',
        'width': w,
        'height': h,
        'origWidth': orig_w,
        'origHeight': orig_h,
        'hash': sha256_file(out_path),
    }


def suggest_evidence_type(
    category: str,
    path: Path,
    text: str = '',
    width: int | None = None,
    height: int | None = None,
    meta: dict | None = None,
    page_count: int = 1,
) -> str:
    """Suggest an appropriate CaseFile v3.0 evidence type from filename, folder, headers, and content."""
    name = path.stem.lower()
    parent = path.parent.name.lower()
    hay = f'{parent} {name}'
    headers = ' '.join(str(h).lower() for h in (meta or {}).get('csvHeaders', []))
    json_keys = ' '.join(str(k).lower() for k in (meta or {}).get('jsonKeys', []))
    head_sample = f'{headers} {json_keys} {text[:400].lower()}'

    if category == 'audio':
        if any(k in hay for k in ('cassette', 'tape', 'kaset', 'voicemail', 'dictaphone', 'recorder', 'answering')):
            return 'audio_cassette'
        return 'archive_audio'

    # High-confidence v3 investigative document/media signals across categories
    if any(k in hay for k in ('call_log', 'calllog', 'hts', 'cdr', 'phone_log', 'telecom', 'arama_kaydi', 'cagri')):
        return 'call_log'
    if any(k in hay for k in ('chat', 'sms', 'whatsapp', 'telegram', 'imessage', 'mesaj', 'slack', 'dm_log', 'email_thread')):
        return 'chat_printout'
    if any(k in hay for k in ('bank', 'statement', 'ekstre', 'iban', 'swift', 'wire_transfer', 'havale', 'dekont', 'ledger')):
        return 'bank_statement'
    if any(k in hay for k in ('id_card', 'idcard', 'passport', 'pasaport', 'kimlik', 'license', 'ehliyet', 'tapu', 'deed')):
        return 'id_card'
    if any(k in hay for k in ('contradiction', 'conflict', 'discrepancy', 'celiski', 'mismatch')):
        return 'contradiction_card'
    if any(k in hay for k in ('route_map', 'routemap', 'harita', 'itinerary', 'gps_track', 'map', 'blueprint', 'floorplan')):
        return 'folded_route_map'
    if any(k in hay for k in ('receipt', 'fis', 'fatura', 'invoice', 'toll', 'ticket', 'bilet', 'slip')):
        return 'receipt'
    if any(k in hay for k in ('cassette', 'tape_label', 'kaset')):
        return 'audio_cassette'

    if category == 'pdf':
        if any(k in hay for k in ('news', 'press', 'gazette', 'paper', 'clip', 'article', 'herald', 'times')):
            return 'newspaper_clipping'
        if page_count >= 2 or any(k in hay for k in ('dossier', 'dosya', 'bundle', 'casefile')):
            return 'multi_page_dossier'
        return 'typed_document'

    if category == 'text':
        if any(k in head_sample for k in ('caller', 'callee', 'cell_tower', 'tower_id', 'hts')):
            return 'call_log'
        if any(k in head_sample for k in ('iban', 'debit', 'credit', 'balance', 'swift', 'wire transfer')):
            return 'bank_statement'
        if re.search(r'\[\d{1,2}:\d{2}\]\s+\w+:', text[:600]) or any(k in head_sample for k in ('whatsapp', 'sms', 'sender', 'recipient')):
            return 'chat_printout'
        words = len(text.split())
        if any(k in hay for k in ('note', 'sticky', 'memo', 'postit', 'clue', 'hint')) or words <= 35:
            return 'sticky_note'
        if any(k in hay for k in ('news', 'press', 'gazette', 'clipping', 'article', 'headline')):
            return 'newspaper_clipping'
        return 'typed_document'

    # image
    if any(k in hay for k in ('news', 'clipping', 'gazette', 'headline', 'article', 'press')):
        return 'newspaper_clipping'
    if any(k in hay for k in ('doc', 'scan', 'report', 'dossier', 'manifest', 'letter', 'form', 'transcript')):
        return 'typed_document'
    if any(k in hay for k in ('note', 'sticky', 'memo', 'postit')):
        return 'sticky_note'
    if width and height and height > width * 1.38 and any(k in hay for k in ('page', 'p0', 'scan')):
        return 'typed_document'
    return 'polaroid'


def parse_text_metadata(path: Path, text: str) -> dict:
    ext = path.suffix.lower()
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    preview = ' '.join(lines[:4])[:280]
    meta = {
        'wordCount': len(text.split()),
        'lineCount': len(lines),
        'preview': preview,
    }
    if ext == '.json':
        try:
            obj = json.loads(text)
            if isinstance(obj, dict):
                meta['jsonKeys'] = list(obj.keys())[:20]
            elif isinstance(obj, list):
                meta['jsonItems'] = len(obj)
        except Exception:
            meta['jsonValid'] = False
    elif ext == '.csv':
        try:
            rows = list(csv.reader(io.StringIO(text)))
            meta['csvRows'] = len(rows)
            if rows:
                meta['csvHeaders'] = rows[0][:16]
        except Exception:
            pass
    return meta


def normalize_audio(src: Path, media_dir: Path, slug: str, hash_short: str, do_normalize: bool) -> tuple[str, str]:
    ext = src.suffix.lower()
    ffmpeg = shutil.which('ffmpeg')
    if do_normalize and ffmpeg:
        out_name = f'{slug}_{hash_short}.wav'
        out_path = media_dir / out_name
        r = subprocess.run(
            [ffmpeg, '-y', '-v', 'error', '-i', str(src), '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', str(out_path)],
            capture_output=True, text=True,
        )
        if r.returncode == 0 and out_path.is_file() and out_path.stat().st_size > 44:
            return f'media/{out_name}', sha256_file(out_path)
    out_name = f'{slug}_{hash_short}{ext}'
    out_path = media_dir / out_name
    shutil.copy2(src, out_path)
    return f'media/{out_name}', sha256_file(out_path)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0], epilog=__doc__.split('\n', 1)[1],
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('source', help='Local evidence folder to scan recursively')
    ap.add_argument('--out', default=None, help='Project output directory (default: <source>/casefile_ingest)')
    ap.add_argument('--manifest', default='evidence_manifest.json', help='Manifest filename inside --out (default: evidence_manifest.json)')
    ap.add_argument('--max-dim', type=int, default=2048, help='Maximum image width/height in px (default: 2048)')
    ap.add_argument('--max-pdf-pages', type=int, default=5, help='Maximum PDF pages to rasterize per file (default: 5)')
    ap.add_argument('--normalize-audio', action='store_true', help='Transcode archive audio into 48 kHz stereo PCM16 WAVs')
    ap.add_argument('--json', action='store_true', help='Print the resulting manifest JSON to stdout')
    args = ap.parse_args(argv)

    src_dir = Path(args.source).resolve()
    if not src_dir.is_dir():
        raise SystemExit(f'ingest.py: source directory does not exist: {src_dir}')

    out_dir = Path(args.out).resolve() if args.out else (src_dir / 'casefile_ingest')
    media_dir = out_dir / 'media'
    media_dir.mkdir(parents=True, exist_ok=True)

    discovered = []
    for root, dirs, files in os.walk(src_dir):
        dirs[:] = sorted(d for d in dirs if (Path(root) / d).resolve() != out_dir)
        for fname in sorted(files):
            p = Path(root) / fname
            if p.suffix.lower() in ALL_EXTS:
                discovered.append(p)

    ingested_at = datetime.now(timezone.utc).isoformat()
    items = []
    media_cache = {}
    counts = {'image': 0, 'text': 0, 'pdf': 0, 'audio': 0}

    entity_agg: dict[str, dict] = {}
    timeline_agg: dict[tuple[str, str], dict] = {}

    for idx, src_path in enumerate(discovered, 1):
        ext = src_path.suffix.lower()
        rel_path = src_path.relative_to(src_dir).as_posix()
        src_hash = sha256_file(src_path)
        hash_short = src_hash.split(':', 1)[1][:8]
        slug = slugify(src_path.stem)
        ev_id = f'ev_{idx:02d}_{slug[:24]}'
        mime = mimetypes.guess_type(str(src_path))[0] or 'application/octet-stream'

        citation = {
            'sourceFile': rel_path,
            'sha256': src_hash,
            'ingestedAt': ingested_at,
        }

        entry = {
            'id': ev_id,
            'sourcePath': str(src_path),
            'relPath': rel_path,
            'ext': ext,
            'mime': mime,
            'sourceHash': src_hash,
            'sizeBytes': src_path.stat().st_size,
            'extractedDates': [],
            'extractedEntities': [],
            'snippets': [],
            'citation': citation,
        }

        doc_text_for_intel = ''

        if ext in IMAGE_EXTS:
            counts['image'] += 1
            info = normalize_image(src_path, media_dir, slug, hash_short, args.max_dim)
            suggested = suggest_evidence_type('image', src_path, width=info['width'], height=info['height'])
            entry.update({
                'category': 'image',
                'suggestedType': suggested,
                'mediaPath': info['mediaPath'],
                'hash': info['hash'],
                'width': info['width'],
                'height': info['height'],
                'metadata': {'origWidth': info['origWidth'], 'origHeight': info['origHeight']},
            })
            media_cache[ev_id] = {
                'path': info['mediaPath'],
                'hash': info['hash'],
                'source': 'local',
                'generatedAfterGate2': False,
            }

        elif ext in TEXT_EXTS:
            counts['text'] += 1
            text = read_text_utf8(src_path)
            doc_text_for_intel = text
            out_name = f'{slug}_{hash_short}{ext}'
            out_path = media_dir / out_name
            out_path.write_text(text, encoding='utf-8')
            out_hash = sha256_file(out_path)
            meta = parse_text_metadata(src_path, text)
            suggested = suggest_evidence_type('text', src_path, text=text, meta=meta)
            entry.update({
                'category': 'text',
                'suggestedType': suggested,
                'mediaPath': f'media/{out_name}',
                'hash': out_hash,
                'previewText': meta['preview'],
                'metadata': meta,
            })
            media_cache[ev_id] = {
                'path': f'media/{out_name}',
                'hash': out_hash,
                'source': 'local',
                'generatedAfterGate2': False,
            }

        elif ext in PDF_EXTS:
            counts['pdf'] += 1
            pages_meta, pdf_text = render_pdf_assets(src_path, media_dir, slug, hash_short, args.max_pdf_pages)
            doc_text_for_intel = pdf_text
            suggested = suggest_evidence_type('pdf', src_path, text=pdf_text, page_count=len(pages_meta))
            primary = pages_meta[0] if pages_meta else {}
            entry.update({
                'category': 'pdf',
                'suggestedType': suggested,
                'mediaPath': primary.get('mediaPath'),
                'hash': primary.get('hash', src_hash),
                'width': primary.get('width'),
                'height': primary.get('height'),
                'previewText': re.sub(r'\s+', ' ', pdf_text).strip()[:280],
                'pages': pages_meta,
                'metadata': {'pageCount': len(pages_meta)},
            })
            if primary.get('mediaPath'):
                media_cache[ev_id] = {
                    'path': primary['mediaPath'],
                    'hash': primary['hash'],
                    'source': 'local',
                    'generatedAfterGate2': False,
                }

        elif ext in AUDIO_EXTS:
            counts['audio'] += 1
            au_meta = probe_audio(src_path)
            media_rel, out_hash = normalize_audio(src_path, media_dir, slug, hash_short, args.normalize_audio)
            suggested = suggest_evidence_type('audio', src_path)
            entry.update({
                'category': 'audio',
                'suggestedType': suggested,
                'mediaPath': media_rel,
                'hash': out_hash,
                'durationSec': au_meta.get('durationSec'),
                'sampleRate': au_meta.get('sampleRate'),
                'channels': au_meta.get('channels'),
                'metadata': au_meta,
            })

        if doc_text_for_intel:
            intel = analyze_document_text(doc_text_for_intel)
            entry['extractedDates'] = intel['extractedDates']
            entry['extractedEntities'] = intel['extractedEntities']
            entry['snippets'] = intel['snippets']

            for ent_name in intel['extractedEntities']:
                rec = entity_agg.setdefault(ent_name, {'name': ent_name, 'mentions': 0, 'sources': []})
                rec['mentions'] += 1
                if ev_id not in rec['sources']:
                    rec['sources'].append(ev_id)

            for d_obj in intel['_dateEntries']:
                tk = (d_obj['sortKey'], d_obj['raw'])
                if tk not in timeline_agg:
                    match_snip = next((s for s in intel['snippets'] if d_obj['raw'] in s), None)
                    if match_snip is None and intel['snippets']:
                        match_snip = intel['snippets'][0]
                    timeline_agg[tk] = {
                        'date': d_obj['raw'],
                        'sortKey': d_obj['sortKey'],
                        'sources': [ev_id],
                        'snippet': match_snip,
                    }
                elif ev_id not in timeline_agg[tk]['sources']:
                    timeline_agg[tk]['sources'].append(ev_id)

        items.append(entry)

    discovered_entities = sorted(
        entity_agg.values(),
        key=lambda e: (-e['mentions'], e['name'].lower()),
    )
    timeline_hints = sorted(
        timeline_agg.values(),
        key=lambda t: (t['sortKey'], t['date']),
    )

    manifest = {
        'version': 1,
        'generatedAt': ingested_at,
        'sourceDir': str(src_dir),
        'outDir': str(out_dir),
        'summary': {
            'total': len(items),
            **counts,
            'discoveredEntities': len(discovered_entities),
            'timelineHints': len(timeline_hints),
        },
        'discoveredEntities': discovered_entities,
        'timelineHints': timeline_hints,
        'items': items,
        'mediaCache': media_cache,
    }

    manifest_path = out_dir / args.manifest if not os.path.isabs(args.manifest) else Path(args.manifest)
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')

    if args.json:
        print(json.dumps(manifest, indent=2, ensure_ascii=False))
    else:
        print(f'ingest.py: scanned {src_dir}')
        print(
            f'  found {len(items)} assets (images={counts["image"]}, text={counts["text"]}, '
            f'pdf={counts["pdf"]}, audio={counts["audio"]}); '
            f'entities={len(discovered_entities)}, timelineHints={len(timeline_hints)}'
        )
        for it in items:
            extra = ''
            if it.get('width') and it.get('height'):
                extra = f' {it["width"]}x{it["height"]}'
            elif it.get('durationSec') is not None:
                extra = f' {it["durationSec"]:.2f}s'
            print(f'  - {it["id"]} [{it["suggestedType"]}]{extra} -> {it.get("mediaPath")} ({it["hash"][:18]}...)')
        print(f'  wrote {manifest_path}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
