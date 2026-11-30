#!/usr/bin/env python3
"""storyboard.py - Gate 2 Real 3D Engine Pre-Shoot Storyboard Generator for CaseFile v3.0.

Serves the project folder, launches headless Chrome via Playwright, awaits `window.__casefile.ready`,
reads `window.__casefile.shots()`, seeks deterministically to each shot's `heroTime`, and captures
crisp 1280x720 PNG frames (`shot_01.png`, ...). Supports v3 semantic shots (where `from`/`to` are
auto-compiled from `focus`/`compare`/`framing`), 13 camera moves including `rack-focus` and
`panoramic-sweep`, and board `surface` + `preset` badges.

Outputs inside <project>/storyboard/ (--out):
  - shot_01.png .. shot_NN.png  : Real 3D WebGL captures at each shot's hero framing timestamp
  - storyboard_sheet.png        : Dark-documentary contact sheet with panel #, timestamp badge,
                                  [SIDE] & [MOVE TYPE] pills, focal target, and beat caption
  - storyboard.html             : Self-contained interactive Gate 2 visual reviewer
  - storyboard.md               : Structured Gate 2 approval review table

Usage:
  python scripts/storyboard.py ./my_case
  python scripts/storyboard.py ./my_case --out storyboard --width 1280 --height 720 --cols 3
  python scripts/storyboard.py ./my_case --mood cold-case --embed
"""

import argparse
import base64
import functools
import html
import http.server
import json
import math
import os
import sys
import threading
import time
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ASSETS_DIR = Path(__file__).resolve().parent.parent / 'assets'
FONTS_DIR = ASSETS_DIR / 'fonts'


def load_font(px: int, bold: bool = False, mono: bool = False) -> ImageFont.ImageFont:
    order = (
        ['CaseTypewriter.ttf'] if mono
        else ['CaseUIBold.ttf', 'CaseUI.ttf'] if bold
        else ['CaseUI.ttf', 'CaseUIBold.ttf']
    )
    for fname in order:
        fp = FONTS_DIR / fname
        if fp.is_file():
            try:
                return ImageFont.truetype(str(fp), size=px)
            except OSError:
                pass
    try:
        return ImageFont.load_default(size=px)
    except (TypeError, OSError, AttributeError):
        return ImageFont.load_default()


def resolve_serve_root(project_root: Path) -> tuple[Path, str]:
    resolved = project_root.resolve()
    assets_resolved = ASSETS_DIR.resolve()
    try:
        rel = resolved.relative_to(assets_resolved)
        prefix = (rel.as_posix().rstrip('/') + '/') if str(rel) != '.' else ''
        return assets_resolved, prefix
    except ValueError:
        return resolved, ''


def serve(root: Path) -> tuple[int, str]:
    serve_dir, url_prefix = resolve_serve_root(root)
    assets_resolved = ASSETS_DIR.resolve()

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def translate_path(self, path):
            local = super().translate_path(path)
            if not os.path.exists(local):
                clean = path.split('?', 1)[0].split('#', 1)[0].lstrip('/')
                if clean.startswith(('lib/', 'fonts/', 'schema/', 'templates/')) or clean == 'lights.json':
                    cand = assets_resolved / clean
                    if cand.exists():
                        return str(cand)
            return local

    class Server(http.server.ThreadingHTTPServer):
        request_queue_size = 128

    srv = Server(('127.0.0.1', 0), functools.partial(Handler, directory=str(serve_dir)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv.server_address[1], url_prefix


def wrap_lines(draw: ImageDraw.ImageDraw, text: str, fnt: ImageFont.ImageFont, max_w: int, max_lines: int = 3) -> list[str]:
    words = text.split()
    if not words:
        return []
    lines = []
    cur = []
    for w in words:
        trial = ' '.join(cur + [w])
        bb = draw.textbbox((0, 0), trial, font=fnt)
        if (bb[2] - bb[0]) <= max_w or not cur:
            cur.append(w)
        else:
            lines.append(' '.join(cur))
            cur = [w]
            if len(lines) >= max_lines:
                break
    if cur and len(lines) < max_lines:
        lines.append(' '.join(cur))
    if len(lines) == max_lines and len(' '.join(lines).split()) < len(words):
        lines[-1] = lines[-1].rstrip('. ') + '...'
    return lines


def fmt_time(sec: float) -> str:
    m = int(sec // 60)
    s = sec - m * 60
    return f'{m:02d}:{s:04.1f}'


def describe_focus_target(spec: dict, sh: dict | None = None) -> str:
    """Resolve human-readable focal target for both manual and v3 semantic shots."""
    sh = sh or {}
    comp = spec.get('compare') or sh.get('compare')
    if isinstance(comp, list) and len(comp) >= 2:
        return 'compare:' + '+'.join(str(x) for x in comp[:3])
    focus = spec.get('focus') if spec.get('focus') is not None else sh.get('focus')
    if isinstance(focus, list) and len(focus) >= 2:
        return f'[{focus[0]:.1f},{focus[1]:.1f}]'
    if isinstance(focus, str) and focus.strip():
        return focus.strip()
    return (
        spec.get('focusEvidenceId')
        or sh.get('focusEvidenceId')
        or spec.get('trackConnectionId')
        or sh.get('trackConnectionId')
        or 'board'
    )


V2_MOVE_COLORS = {
    'chronological-pan': ((34, 56, 78), (94, 152, 206)),
    'snap-zoom': ((78, 34, 44), (212, 92, 108)),
    'over-pin-orbit': ((68, 52, 28), (214, 170, 92)),
    'board-flip-follow': ((58, 36, 76), (178, 122, 224)),
    'rack-focus': ((26, 68, 66), (86, 198, 186)),
    'panoramic-sweep': ((62, 56, 28), (208, 186, 92)),
}
MOVE_COLORS = V2_MOVE_COLORS


def composite_sheet(records: list[dict], meta: dict, out_path: Path, cols: int = 3):
    bg = (14, 18, 22)
    card_bg = (22, 27, 32)
    header_bg = (28, 34, 40)
    border = (48, 56, 66)
    crimson = (196, 48, 52)
    brass = (212, 168, 86)
    ink = (238, 236, 230)
    muted = (158, 166, 174)

    n = len(records)
    cols = max(1, min(cols, n))
    rows = math.ceil(n / cols)

    thumb_w = 560
    sample_im = Image.open(records[0]['pngPath'])
    thumb_h = max(160, round(thumb_w * sample_im.height / sample_im.width))

    pad = 24
    gap = 20
    top_bar_h = 40
    foot_h = 112
    card_w = thumb_w + 2
    card_h = top_bar_h + thumb_h + foot_h + 2
    banner_h = 84

    sheet_w = pad * 2 + cols * card_w + (cols - 1) * gap
    sheet_h = banner_h + pad + rows * card_h + (rows - 1) * gap + pad

    sheet = Image.new('RGB', (sheet_w, sheet_h), bg)
    d = ImageDraw.Draw(sheet)

    f_title = load_font(26, bold=True)
    f_sub = load_font(15, mono=True)
    f_num = load_font(17, bold=True, mono=True)
    f_pill = load_font(12, bold=True, mono=True)
    f_card_title = load_font(16, bold=True)
    f_body = load_font(14)

    # Top banner
    d.rectangle([0, 0, sheet_w, banner_h], fill=header_bg)
    d.rectangle([0, banner_h - 3, sheet_w, banner_h], fill=crimson)
    case_title = meta.get('title') or meta.get('id') or 'CASEFILE STORYBOARD'
    d.text((pad, 16), f'GATE 2 PRE-SHOOT STORYBOARD  //  {case_title}', fill=ink, font=f_title)
    extra_meta = [
        f'SURFACE: {meta.get("boardSurface", "fine-cork")}',
        f'PRESET: {meta.get("boardPreset", "standard")}',
    ]
    if meta.get('musicProfile'):
        extra_meta.append(f'SCORE: {meta["musicProfile"]}')
    if meta.get('codec') or meta.get('quality'):
        extra_meta.append(f'ENC: {meta.get("codec", "h264")}/{meta.get("quality", "normal")}')
    sub_parts = [
        f'ID: {meta.get("id", "-")}',
        f'MOOD: {meta.get("mood", "-")}',
        f'ASPECT: {meta.get("aspect", "16:9")}',
        f'DURATION: {meta.get("duration", 0):.1f}s',
        f'SHOTS: {n}',
        *extra_meta,
    ]
    d.text((pad, 52), '  |  '.join(sub_parts), fill=brass, font=f_sub)

    for idx, rec in enumerate(records):
        r, c = divmod(idx, cols)
        x0 = pad + c * (card_w + gap)
        y0 = banner_h + pad + r * (card_h + gap)
        d.rectangle([x0, y0, x0 + card_w - 1, y0 + card_h - 1], fill=card_bg, outline=border, width=1)
        d.rectangle([x0 + 1, y0 + 1, x0 + card_w - 2, y0 + top_bar_h], fill=header_bg)

        # Panel number badge
        num_txt = f'{idx + 1:02d}'
        d.rectangle([x0 + 8, y0 + 7, x0 + 46, y0 + 33], fill=crimson)
        nb = d.textbbox((0, 0), num_txt, font=f_num)
        d.text((x0 + 27 - (nb[2] - nb[0]) // 2, y0 + 11), num_txt, fill=(255, 255, 255), font=f_num)

        # Timestamp badge
        ts_txt = f'{fmt_time(rec["heroTime"])} ({rec["duration"]:.1f}s)'
        d.text((x0 + 54, y0 + 12), ts_txt, fill=brass, font=f_sub)

        # [MOVE TYPE] pill right-aligned + [FRONT]/[BACK] board side pill to its left
        move_key = str(rec.get('move', 'establishing')).lower()
        move_txt = f'[{move_key.upper()}]'
        mb = d.textbbox((0, 0), move_txt, font=f_pill)
        mw = (mb[2] - mb[0]) + 14
        mx0 = x0 + card_w - mw - 8
        pill_fill, pill_outline = MOVE_COLORS.get(move_key, ((42, 48, 56), (88, 96, 108)))
        d.rectangle([mx0, y0 + 8, mx0 + mw, y0 + 32], fill=pill_fill, outline=pill_outline)
        d.text((mx0 + 7, y0 + 13), move_txt, fill=ink, font=f_pill)

        side_val = str(rec.get('side', 'front')).upper()
        side_txt = f'[{side_val}]'
        sb = d.textbbox((0, 0), side_txt, font=f_pill)
        sw = (sb[2] - sb[0]) + 12
        sx0 = mx0 - sw - 6
        if side_val == 'BACK':
            s_fill, s_out, s_fg = (74, 46, 22), (218, 156, 68), (255, 224, 168)
        else:
            s_fill, s_out, s_fg = (30, 38, 46), (72, 86, 100), (186, 198, 210)
        d.rectangle([sx0, y0 + 8, sx0 + sw, y0 + 32], fill=s_fill, outline=s_out)
        d.text((sx0 + 6, y0 + 13), side_txt, fill=s_fg, font=f_pill)

        # Thumbnail
        thumb = Image.open(rec['pngPath']).convert('RGB').resize((thumb_w, thumb_h), Image.LANCZOS)
        sheet.paste(thumb, (x0 + 1, y0 + top_bar_h + 1))

        # Footer metadata
        fy = y0 + top_bar_h + thumb_h + 10
        focal = rec.get('focusTarget') or 'board'
        framing_tag = f'  |  {rec["framing"]}' if rec.get('framing') else ''
        spot_tag = f'  |  SPOT:{rec["spotlightEntity"]}' if rec.get('spotlightEntity') else ''
        lens_info = (
            f'SIDE {side_val}{framing_tag}{spot_tag}  |  FOV {rec.get("fov", 34)}  '
            f'f/{rec.get("aperture", 1.0):.1f}  roll {rec.get("rollDeg", 0):+.0f}deg'
        )
        d.text((x0 + 12, fy), f'{rec["name"][:28]}  ->  {focal[:22]}', fill=ink, font=f_card_title)
        d.text((x0 + 12, fy + 22), lens_info[:72], fill=muted, font=f_pill)

        cap_lines = wrap_lines(d, rec.get('caption') or '', f_body, card_w - 24, max_lines=2)
        for li, line in enumerate(cap_lines):
            d.text((x0 + 12, fy + 44 + li * 20), line, fill=(212, 210, 204), font=f_body)

    sheet.save(out_path, format='PNG', optimize=True)


def write_storyboard_md(records: list[dict], meta: dict, continuity: dict, out_path: Path):
    title = meta.get('title') or meta.get('id') or 'Untitled Case'
    cont_ok = continuity.get('ok', True)
    issues = continuity.get('issues', [])

    lines = [
        f'# Gate 2 Storyboard Review — {title}',
        '',
        f'- **Case ID:** `{meta.get("id", "-")}` | **Surface:** `{meta.get("boardSurface", "fine-cork")}` | **Preset:** `{meta.get("boardPreset", "standard")}`',
        (
            f'- **Mood:** `{meta.get("mood", "-")}` | **Score:** `{meta.get("musicProfile", "noir-investigation")}` | '
            f'**Aspect:** `{meta.get("aspect", "16:9")}` | **Duration:** `{meta.get("duration", 0):.2f}s` | '
            f'**Shots:** `{len(records)}` | **Encode Target:** `{meta.get("codec", "h264")}/{meta.get("quality", "normal")}`'
        ),
        f'- **Continuity Check:** `{"PASS" if cont_ok else "ISSUES FOUND"}`' + (f' ({len(issues)} issue(s))' if issues else ''),
        '',
    ]
    if issues:
        lines.append('### Continuity Issues')
        for iss in issues:
            lines.append(f'- {iss}')
        lines.append('')

    lines += [
        '## Shot Breakdown',
        '',
        '| # | Shot | Window | Hero @ | Side | Move | Focal / Framing | Lens / DoF / Roll | Transition | Evidence & Connections | Narration / Caption | Frame |',
        '|---:|---|---|---|---|---|---|---|---|---|---|---|',
    ]

    for idx, rec in enumerate(records, 1):
        win = f'{rec["start"]:.1f}s - {rec["start"] + rec["duration"]:.1f}s ({rec["duration"]:.1f}s)'
        lens = f'FOV {rec["fov"]}deg / f/{rec["aperture"]:.1f} / {rec["rollDeg"]:+.0f}deg'
        ev_conn = ', '.join(rec.get('eventsInWindow', [])) or '-'
        nar = (rec.get('narrationText') or rec.get('caption') or '-').replace('|', '\\|').replace('\n', ' ')
        fname = os.path.basename(rec['pngPath'])
        side_str = str(rec.get('side', 'front')).upper()
        focal_desc = rec.get('focusTarget') or '-'
        if rec.get('framing'):
            focal_desc += f' ({rec["framing"]})'
        if rec.get('semanticPose'):
            focal_desc += ' [auto]'
        lines.append(
            f'| {idx:02d} | {rec["name"]} | {win} | {rec["heroTime"]:.2f}s | `{side_str}` | `{rec["move"]}` | '
            f'`{focal_desc}` | {lens} | `{rec["transition"]}/{rec["easing"]}` | '
            f'{ev_conn} | {nar} | [{fname}](./{fname}) |'
        )

    lines += [
        '',
        '## Gate 2 Approval',
        '',
        '- Review [storyboard_sheet.png](./storyboard_sheet.png) and [storyboard.html](./storyboard.html).',
        '- Confirm framing, 3D camera choreography, board surface/preset, side flips, DoF focus planes, and evidence reveal timing before proceeding to Gate 3 production render.',
        '',
    ]
    out_path.write_text('\n'.join(lines), encoding='utf-8')


def write_storyboard_html(records: list[dict], meta: dict, continuity: dict, out_path: Path, embed: bool = False):
    cards_data = []
    for idx, rec in enumerate(records, 1):
        if embed:
            b64 = base64.b64encode(Path(rec['pngPath']).read_bytes()).decode('ascii')
            img_src = f'data:image/png;base64,{b64}'
        else:
            img_src = os.path.basename(rec['pngPath'])
        cards_data.append({
            'index': f'{idx:02d}',
            'id': rec['id'],
            'name': rec['name'],
            'start': rec['start'],
            'duration': rec['duration'],
            'heroTime': rec['heroTime'],
            'move': rec['move'],
            'side': rec.get('side', 'front'),
            'framing': rec.get('framing'),
            'spotlightEntity': rec.get('spotlightEntity'),
            'semanticPose': bool(rec.get('semanticPose')),
            'fov': rec['fov'],
            'aperture': rec['aperture'],
            'rollDeg': rec['rollDeg'],
            'transition': rec['transition'],
            'easing': rec['easing'],
            'focusTarget': rec.get('focusTarget') or 'board',
            'from': rec.get('from'),
            'to': rec.get('to'),
            'caption': rec.get('caption') or '',
            'narrationText': rec.get('narrationText') or '',
            'eventsInWindow': rec.get('eventsInWindow', []),
            'visibleCount': rec.get('visibleCount', 0),
            'imgSrc': img_src,
        })

    payload = json.dumps({
        'meta': meta,
        'continuity': continuity,
        'shots': cards_data,
    }, ensure_ascii=False)
    title = html.escape(meta.get('title') or meta.get('id') or 'CaseFile Storyboard')

    html_doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Gate 2 Storyboard — {title}</title>
<style>
  :root {{
    --bg: #0c1014; --panel: #141a20; --panel2: #1b222a; --border: #2a3440;
    --ink: #ece9e0; --muted: #98a2ad; --crimson: #c63034; --brass: #d4a856; --ok: #47a76a;
  }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; background: var(--bg); color: var(--ink); font-family: system-ui, -apple-system, Segoe UI, sans-serif; }}
  header {{
    position: sticky; top: 0; z-index: 10; background: rgba(16, 20, 26, 0.94); backdrop-filter: blur(8px);
    border-bottom: 2px solid var(--crimson); padding: 14px 24px; display: flex; flex-wrap: wrap;
    align-items: center; justify-content: space-between; gap: 12px;
  }}
  .h-title {{ font-size: 18px; font-weight: 700; letter-spacing: 0.03em; }}
  .h-sub {{ font-size: 12px; color: var(--brass); font-family: ui-monospace, Consolas, monospace; margin-top: 3px; }}
  .controls {{ display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }}
  select, input {{
    background: var(--panel2); color: var(--ink); border: 1px solid var(--border);
    border-radius: 6px; padding: 6px 10px; font-size: 13px;
  }}
  .badge {{
    padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700;
    font-family: ui-monospace, Consolas, monospace; background: var(--panel2); border: 1px solid var(--border);
  }}
  .badge.ok {{ border-color: var(--ok); color: #7ee2a0; }}
  .badge.warn {{ border-color: var(--crimson); color: #ff8e91; }}
  main {{ max-width: 1600px; margin: 0 auto; padding: 24px; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(430px, 1fr)); gap: 20px; }}
  .card {{
    background: var(--panel); border: 1px solid var(--border); border-radius: 10px; overflow: hidden;
    display: flex; flex-direction: column; transition: border-color 0.15s ease;
  }}
  .card:hover {{ border-color: var(--brass); }}
  .card-top {{
    background: var(--panel2); padding: 10px 14px; display: flex; align-items: center;
    justify-content: space-between; gap: 8px; border-bottom: 1px solid var(--border);
  }}
  .left-meta {{ display: flex; align-items: center; gap: 10px; }}
  .num {{
    background: var(--crimson); color: #fff; font-weight: 800; font-size: 13px;
    padding: 3px 8px; border-radius: 4px; font-family: ui-monospace, Consolas, monospace;
  }}
  .ts {{ color: var(--brass); font-size: 12px; font-family: ui-monospace, Consolas, monospace; }}
  .pill-group {{ display: flex; align-items: center; gap: 6px; }}
  .pill {{
    background: #28313b; border: 1px solid #44505f; padding: 3px 8px; border-radius: 4px;
    font-size: 11px; font-weight: 700; letter-spacing: 0.04em; font-family: ui-monospace, Consolas, monospace;
  }}
  .pill.mv-chronological-pan {{ background: #22384e; border-color: #5e98ce; }}
  .pill.mv-snap-zoom {{ background: #4e222c; border-color: #d45c6c; }}
  .pill.mv-over-pin-orbit {{ background: #44341c; border-color: #d6aa5c; }}
  .pill.mv-board-flip-follow {{ background: #3a244c; border-color: #b27ae0; }}
  .pill.mv-rack-focus {{ background: #1a4442; border-color: #56c6ba; }}
  .pill.mv-panoramic-sweep {{ background: #3e381c; border-color: #d0ba5c; }}
  .side-pill {{
    background: #1e262e; border: 1px solid #485664; color: #bac6d2; padding: 3px 7px; border-radius: 4px;
    font-size: 11px; font-weight: 700; letter-spacing: 0.04em; font-family: ui-monospace, Consolas, monospace;
  }}
  .side-pill.back {{ background: #4a2e16; border-color: #da9c44; color: #ffe0a8; }}
  .thumb-wrap {{ position: relative; background: #07090b; cursor: zoom-in; }}
  .thumb-wrap img {{ width: 100%; display: block; aspect-ratio: 16/9; object-fit: cover; }}
  .card-body {{ padding: 14px; display: flex; flex-direction: column; gap: 10px; font-size: 13px; }}
  .shot-name {{ font-size: 15px; font-weight: 700; display: flex; justify-content: space-between; gap: 8px; }}
  .focal {{ color: var(--brass); font-family: ui-monospace, Consolas, monospace; font-size: 12px; }}
  .specs {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 12px; color: var(--muted); font-size: 12px; }}
  .specs span b {{ color: var(--ink); font-weight: 600; }}
  .events {{ display: flex; flex-wrap: wrap; gap: 6px; }}
  .ev-tag {{
    background: #1b242c; border: 1px solid #303d4b; color: #c7d1db; padding: 2px 7px;
    border-radius: 4px; font-size: 11px; font-family: ui-monospace, Consolas, monospace;
  }}
  .narration {{
    background: #10151a; border-left: 3px solid var(--crimson); padding: 8px 10px;
    font-size: 13px; line-height: 1.45; color: #e2dfd6; border-radius: 0 6px 6px 0;
  }}
  .modal {{
    position: fixed; inset: 0; background: rgba(6, 8, 11, 0.92); display: none;
    align-items: center; justify-content: center; z-index: 50; padding: 24px;
  }}
  .modal.open {{ display: flex; }}
  .modal-inner {{ max-width: 1280px; width: 100%; background: var(--panel); border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }}
  .modal-inner img {{ width: 100%; display: block; }}
  .modal-bar {{ padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; background: var(--panel2); }}
  .btn {{ background: #26303a; color: var(--ink); border: 1px solid #3d4a58; border-radius: 6px; padding: 6px 12px; cursor: pointer; font-size: 12px; }}
  .btn:hover {{ border-color: var(--brass); }}
</style>
</head>
<body>
<header>
  <div>
    <div class="h-title">GATE 2 PRE-SHOOT STORYBOARD // {title}</div>
    <div class="h-sub" id="metaLine"></div>
  </div>
  <div class="controls">
    <span id="contBadge" class="badge"></span>
    <select id="sideFilter">
      <option value="">All Sides</option>
      <option value="front">Front</option>
      <option value="back">Back</option>
    </select>
    <select id="moveFilter"><option value="">All Moves</option></select>
    <input id="searchBox" type="search" placeholder="Filter shots, evidence, narration..." />
  </div>
</header>
<main>
  <div class="grid" id="grid"></div>
</main>
<div class="modal" id="modal">
  <div class="modal-inner">
    <img id="modalImg" src="" alt="" />
    <div class="modal-bar">
      <div id="modalCap"></div>
      <div style="display:flex;gap:8px;">
        <button class="btn" id="prevBtn">Prev (Left)</button>
        <button class="btn" id="nextBtn">Next (Right)</button>
        <button class="btn" id="closeBtn">Close (Esc)</button>
      </div>
    </div>
  </div>
</div>
<script>
const DATA = {payload};
const meta = DATA.meta || {{}};
document.getElementById('metaLine').textContent =
  `ID: ${{meta.id || '-'}} | SURFACE: ${{meta.boardSurface || 'fine-cork'}} | PRESET: ${{meta.boardPreset || 'standard'}} | MOOD: ${{meta.mood || '-'}} | SCORE: ${{meta.musicProfile || 'noir-investigation'}} | ASPECT: ${{meta.aspect || '16:9'}} | DURATION: ${{(meta.duration || 0).toFixed(1)}}s | SHOTS: ${{DATA.shots.length}}`;
const cb = document.getElementById('contBadge');
const ok = DATA.continuity && DATA.continuity.ok !== false;
cb.className = 'badge ' + (ok ? 'ok' : 'warn');
cb.textContent = ok ? 'CONTINUITY PASS' : `CONTINUITY ISSUES (${{(DATA.continuity.issues || []).length}})`;

const moves = [...new Set(DATA.shots.map(s => s.move))];
const mf = document.getElementById('moveFilter');
const sf = document.getElementById('sideFilter');
for (const m of moves) {{
  const o = document.createElement('option');
  o.value = m; o.textContent = m; mf.appendChild(o);
}}

let filtered = DATA.shots.slice();
let activeIdx = 0;

function esc(s) {{
  return String(s || '').replace(/[&<>"]/g, c => ({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}}[c]));
}}

function render() {{
  const mv = mf.value;
  const sd = sf.value;
  const q = document.getElementById('searchBox').value.trim().toLowerCase();
  filtered = DATA.shots.filter(s => {{
    if (mv && s.move !== mv) return false;
    if (sd && (s.side || 'front') !== sd) return false;
    if (!q) return true;
    return [s.name, s.move, s.side, s.focusTarget, s.framing || '', s.spotlightEntity || '', s.caption, s.narrationText, ...(s.eventsInWindow || [])]
      .join(' ').toLowerCase().includes(q);
  }});
  const grid = document.getElementById('grid');
  grid.innerHTML = filtered.map((s, i) => {{
    const side = (s.side || 'front').toLowerCase();
    const mvClass = 'mv-' + String(s.move || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
    const frameTag = s.framing ? ` (${{esc(s.framing)}})` : '';
    const autoTag = s.semanticPose ? ' [auto]' : '';
    return `
    <article class="card">
      <div class="card-top">
        <div class="left-meta">
          <span class="num">${{s.index}}</span>
          <span class="ts">${{s.start.toFixed(1)}}s - ${{(s.start + s.duration).toFixed(1)}}s (hero ${{s.heroTime.toFixed(2)}}s)</span>
        </div>
        <div class="pill-group">
          <span class="side-pill ${{side === 'back' ? 'back' : ''}}">[${{esc(side.toUpperCase())}}]</span>
          <span class="pill ${{mvClass}}">[${{esc(s.move.toUpperCase())}}]</span>
        </div>
      </div>
      <div class="thumb-wrap" data-idx="${{i}}">
        <img src="${{esc(s.imgSrc)}}" alt="Shot ${{s.index}}" loading="lazy" />
      </div>
      <div class="card-body">
        <div class="shot-name">
          <span>${{esc(s.name)}}</span>
          <span class="focal">-> ${{esc(s.focusTarget)}}${{frameTag}}${{autoTag}}</span>
        </div>
        <div class="specs">
          <span><b>Lens:</b> FOV ${{s.fov}}deg</span>
          <span><b>DoF:</b> f/${{Number(s.aperture).toFixed(1)}}</span>
          <span><b>Roll:</b> ${{Number(s.rollDeg).toFixed(1)}}deg</span>
          <span><b>Trans:</b> ${{esc(s.transition)}} / ${{esc(s.easing)}}</span>
        </div>
        <div class="events">${{(s.eventsInWindow || []).map(e => `<span class="ev-tag">${{esc(e)}}</span>`).join('') || '<span class="ev-tag">visible: ' + s.visibleCount + '</span>'}}</div>
        ${{(s.narrationText || s.caption) ? `<div class="narration">${{esc(s.narrationText || s.caption)}}</div>` : ''}}
      </div>
    </article>
  `;
  }}).join('');
  grid.querySelectorAll('.thumb-wrap').forEach(el => {{
    el.addEventListener('click', () => openModal(Number(el.dataset.idx)));
  }});
}}

function openModal(idx) {{
  if (!filtered.length) return;
  activeIdx = (idx + filtered.length) % filtered.length;
  const s = filtered[activeIdx];
  const side = (s.side || 'front').toUpperCase();
  document.getElementById('modalImg').src = s.imgSrc;
  document.getElementById('modalCap').textContent = `${{s.index}} — ${{s.name}} [${{side}} | ${{s.move.toUpperCase()}}] @ ${{s.heroTime.toFixed(2)}}s`;
  document.getElementById('modal').classList.add('open');
}}

mf.addEventListener('change', render);
sf.addEventListener('change', render);
document.getElementById('searchBox').addEventListener('input', render);
document.getElementById('closeBtn').addEventListener('click', () => document.getElementById('modal').classList.remove('open'));
document.getElementById('prevBtn').addEventListener('click', () => openModal(activeIdx - 1));
document.getElementById('nextBtn').addEventListener('click', () => openModal(activeIdx + 1));
document.getElementById('modal').addEventListener('click', e => {{ if (e.target.id === 'modal') e.target.classList.remove('open'); }});
window.addEventListener('keydown', e => {{
  if (!document.getElementById('modal').classList.contains('open')) return;
  if (e.key === 'Escape') document.getElementById('modal').classList.remove('open');
  if (e.key === 'ArrowLeft') openModal(activeIdx - 1);
  if (e.key === 'ArrowRight') openModal(activeIdx + 1);
}});
render();
</script>
</body>
</html>
"""
    out_path.write_text(html_doc, encoding='utf-8')


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0], epilog=__doc__.split('\n', 1)[1],
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('project', help='Project directory containing index.html and case.json')
    ap.add_argument('--page', default='index.html', help='HTML entry page (default: index.html)')
    ap.add_argument('--case', default='case.json', help='Case manifest filename/path (default: case.json)')
    ap.add_argument('--out', default='storyboard', help='Output directory (default: <project>/storyboard)')
    ap.add_argument('--width', type=int, default=1280, help='Capture width in px (default: 1280)')
    ap.add_argument('--height', type=int, default=720, help='Capture height in px (default: 720)')
    ap.add_argument('--cols', type=int, default=3, help='Contact sheet columns (default: 3)')
    ap.add_argument('--mood', default=None, help='Optional mood override (noir-tungsten|cold-case|amber-archive|night-raid)')
    ap.add_argument('--hook', default='__casefile', help='Global window hook name (default: __casefile)')
    ap.add_argument('--embed', action='store_true', help='Embed base64 PNGs inside storyboard.html')
    args = ap.parse_args(argv)

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise SystemExit('storyboard.py requires Playwright: pip install playwright')

    root = Path(args.project).resolve()
    out_dir = Path(args.out).resolve() if os.path.isabs(args.out) else (root / args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    case_path = Path(args.case) if os.path.isabs(args.case) else (root / args.case)
    manifest = json.loads(case_path.read_text(encoding='utf-8')) if case_path.is_file() else {}
    meta = dict(manifest.get('meta', {}))
    board_cfg = manifest.get('board', {}) if isinstance(manifest.get('board'), dict) else {}
    shot_map = {s.get('id'): s for s in manifest.get('shots', []) if s.get('id')}

    port, url_prefix = serve(root)
    page, _, page_q = args.page.partition('?')
    page = page.lstrip('/')
    q = '&'.join(t for t in ('capture', f'size={args.width}x{args.height}', f'mood={args.mood}' if args.mood else '', page_q) if t)
    hk = f'window[{json.dumps(args.hook)}]'

    errors = []
    logs = []
    records = []
    continuity = {'ok': True, 'issues': []}

    with sync_playwright() as p:
        launch_args = ['--enable-gpu', '--ignore-gpu-blocklist'] + (['--use-angle=d3d11'] if os.name == 'nt' else [])
        try:
            browser = p.chromium.launch(channel='chrome', headless=True, args=launch_args)
        except Exception:
            browser = p.chromium.launch(headless=True, args=launch_args)

        pg = browser.new_page(viewport={'width': args.width, 'height': args.height})
        pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('crash', lambda *_: errors.append('the page crashed'))
        pg.on('response', lambda r: errors.append(f'HTTP {r.status} loading {r.url}') if r.status >= 400 and r.request.resource_type in ('script', 'document') else None)

        pg.goto(f'http://127.0.0.1:{port}/{url_prefix}{page}?{q}')
        deadline = time.monotonic() + 300.0
        ready = False
        while time.monotonic() < deadline and not errors:
            try:
                pg.wait_for_function(f'{hk} && {hk}.ready', timeout=300)
                ready = True
                break
            except Exception:
                pass
        if errors or not ready:
            for e in errors:
                print('PAGE ERROR', e, file=sys.stderr)
            for l in logs[:20]:
                print(' ', l[:300], file=sys.stderr)
            raise SystemExit(1)

        shots = pg.evaluate(f'{hk}.shots ? {hk}.shots() : []')
        if not shots:
            raise SystemExit('storyboard.py: window.__casefile.shots() returned no shots')
        continuity = pg.evaluate(f'{hk}.checkContinuity ? {hk}.checkContinuity() : {{ ok: true, issues: [] }}')
        inspect_info = pg.evaluate(f'{hk}.inspect ? {hk}.inspect() : {{}}')
        if not meta:
            meta = {'id': root.name, 'mood': inspect_info.get('mood', 'noir-tungsten'), 'duration': sum(s['duration'] for s in shots)}
        meta['boardSurface'] = board_cfg.get('surface') or inspect_info.get('surface') or 'fine-cork'
        meta['boardPreset'] = board_cfg.get('preset') or inspect_info.get('preset') or 'standard'

        for idx, sh in enumerate(shots, 1):
            hero_t = float(sh.get('heroTime', sh['start'] + sh['duration'] * 0.5))
            pg.evaluate(f'(t) => {{ const P = {hk}; P.seek(t, 60); }}', hero_t)
            ev_list = pg.evaluate(f'{hk}.evidence ? {hk}.evidence() : []')
            png_path = out_dir / f'shot_{idx:02d}.png'
            pg.screenshot(path=str(png_path))

            spec = shot_map.get(sh.get('id'), {})
            s0, s1 = float(sh['start']), float(sh['start']) + float(sh['duration'])
            events_in = []
            for ev in manifest.get('evidence', []):
                if s0 - 1e-4 <= float(ev.get('enterAt', -1)) <= s1 + 1e-4:
                    events_in.append(f'+ev:{ev["id"]} ({ev["type"]})')
                for lc_key, lbl in (('unpinAt', '-unpin'), ('exitAt', '-exit')):
                    if ev.get(lc_key) is not None and s0 - 1e-4 <= float(ev[lc_key]) <= s1 + 1e-4:
                        events_in.append(f'{lbl}:{ev["id"]}')
                for pf_t in (ev.get('pageFlipAt') or []):
                    if s0 - 1e-4 <= float(pf_t) <= s1 + 1e-4:
                        events_in.append(f'~page:{ev["id"]}')
            for conn in manifest.get('connections', []):
                c_t = float(conn.get('pin1At', conn.get('drawAt', -1)))
                if s0 - 1e-4 <= c_t <= s1 + 1e-4:
                    mat = conn.get('material', 'yarn')
                    style_tag = '/conflict' if conn.get('style') == 'conflict' else ''
                    events_in.append(f'+{mat}{style_tag}:{conn["fromId"]}->{conn["toId"]}')
                if conn.get('cutAt') is not None and s0 - 1e-4 <= float(conn['cutAt']) <= s1 + 1e-4:
                    events_in.append(f'-cut:{conn["id"]}')
            for flip in manifest.get('board', {}).get('flips', []):
                if s0 - 1e-4 <= float(flip.get('t', -1)) <= s1 + 1e-4:
                    events_in.append(f'+flip:->{flip.get("toSide", "back")}')
            if spec.get('spotlightEntity'):
                events_in.append(f'spotlight:{spec["spotlightEntity"]}')
            nar_parts = [
                sub['text'] for sub in manifest.get('subtitles', [])
                if float(sub.get('end', 0)) >= s0 and float(sub.get('start', 0)) <= s1
            ]

            focus_target = describe_focus_target(spec, sh)
            side_val = sh.get('side') or spec.get('side') or 'front'
            raw_from = spec.get('from')
            raw_to = spec.get('to')
            semantic_pose = (raw_from is None or raw_to is None)
            records.append({
                'id': sh.get('id', f'shot_{idx:02d}'),
                'name': sh.get('name', f'Shot {idx:02d}'),
                'start': float(sh['start']),
                'duration': float(sh['duration']),
                'heroTime': hero_t,
                'move': sh.get('move', spec.get('move', 'establishing')),
                'side': side_val,
                'framing': spec.get('framing') or sh.get('framing'),
                'spotlightEntity': spec.get('spotlightEntity') or sh.get('spotlightEntity'),
                'semanticPose': semantic_pose,
                'caption': sh.get('caption') or spec.get('caption') or '',
                'fov': spec.get('fov', sh.get('fov', 34)),
                'aperture': spec.get('aperture', sh.get('aperture', 1.0)),
                'rollDeg': spec.get('rollDeg', sh.get('rollDeg', 0)),
                'transition': spec.get('transition', 'smooth'),
                'easing': spec.get('easing', 'quintic'),
                'focusTarget': focus_target,
                'from': raw_from or sh.get('from'),
                'to': raw_to or sh.get('to'),
                'eventsInWindow': events_in,
                'narrationText': ' '.join(nar_parts),
                'visibleCount': sum(1 for e in ev_list if e.get('visible')),
                'pngPath': str(png_path),
            })
            print(f'  shot {idx:02d}/{len(shots):02d} [{side_val.upper()} | {records[-1]["move"]}] @ {hero_t:.2f}s -> {png_path.name}')

        browser.close()

    sheet_path = out_dir / 'storyboard_sheet.png'
    html_path = out_dir / 'storyboard.html'
    md_path = out_dir / 'storyboard.md'

    composite_sheet(records, meta, sheet_path, cols=args.cols)
    write_storyboard_html(records, meta, continuity, html_path, embed=args.embed)
    write_storyboard_md(records, meta, continuity, md_path)

    print(f'storyboard.py: wrote {sheet_path}, {html_path}, and {md_path}')
    if errors:
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
