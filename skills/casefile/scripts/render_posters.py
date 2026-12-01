#!/usr/bin/env python3
"""render_posters.py - Batch HD Poster & Social Carousel (4:5, 3:4, 16:9, 1:1) renderer for S2F-Case-File.

Captures live 3D WebGL key frames from any CaseFile project's `case.json` in social carousel
or YouTube thumbnail resolutions, burns crisp documentary editorial typography using bundled
offline OFL TTF fonts, and outputs a `_qa_grid.jpg` contact sheet.

Usage:
  python scripts/render_posters.py ./my-case --aspect 4:5 --out ./my-case/posters
  python scripts/render_posters.py ./my-case --aspect 16:9 --count 4 --out ./my-case/thumbnails
  python scripts/render_posters.py ./my-case --shots ./poster_shots.json --out ./my-case/posters
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import math
import os
import threading
import time
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

SCRIPT_DIR = Path(__file__).resolve().parent
ASSETS_DIR = SCRIPT_DIR.parent / 'assets'
FONTS_DIR = ASSETS_DIR / 'fonts'

ASPECT_PRESETS = {
    '4:5': (1080, 1350),
    '3:4': (1242, 1656),
    '16:9': (1920, 1080),
    '9:16': (1080, 1920),
    '1:1': (1440, 1440),
}


def load_font(name: str, size: int):
    p = FONTS_DIR / name
    if p.is_file():
        try:
            return ImageFont.truetype(str(p), size=size)
        except OSError:
            pass
    try:
        return ImageFont.load_default(size=size)
    except Exception:
        return ImageFont.load_default()


def serve_project(proj_dir: Path):
    proj_dir = proj_dir.resolve()
    assets_dir = ASSETS_DIR.resolve()
    try:
        rel_inside = proj_dir.relative_to(assets_dir)
        serve_root = assets_dir
        entry_url = f'/{rel_inside.as_posix()}/index.html'
    except ValueError:
        serve_root = proj_dir
        entry_url = '/index.html'

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    class Server(http.server.ThreadingHTTPServer):
        request_queue_size = 64

    srv = Server(('127.0.0.1', 0), functools.partial(Handler, directory=str(serve_root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1], entry_url


def overlay_editorial(im: Image.Image, slide: dict, idx: int, total: int) -> Image.Image:
    out = im.convert('RGBA')
    w, h = out.size
    s = min(w, h) / 1080.0
    ov = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov)

    # Bottom gradient scrim for crisp readability
    scrim_h = int(h * 0.34)
    for y in range(scrim_h):
        a = int(205 * ((y / max(1, scrim_h - 1)) ** 1.45))
        draw.line([(0, h - scrim_h + y), (w, h - scrim_h + y)], fill=(6, 9, 13, a))

    pad = int(52 * s)
    f_kicker = load_font('CaseTypewriter.ttf', max(14, int(22 * s)))
    f_title = load_font('CaseNewsBold.ttf', max(24, int(52 * s)))
    f_sub = load_font('CaseUI.ttf', max(16, int(26 * s)))
    f_badge = load_font('CaseTypewriter.ttf', max(14, int(20 * s)))

    # Top-right slide counter badge (e.g. 01 / 05)
    badge = slide.get('badge') or f'{idx:02d} / {total:02d}'
    bb = draw.textbbox((0, 0), badge, font=f_badge)
    bw, bh = bb[2] - bb[0], bb[3] - bb[1]
    bx = w - pad - bw - int(28 * s)
    by = pad
    draw.rectangle([bx, by, bx + bw + int(28 * s), by + bh + int(16 * s)], fill=(8, 11, 15, 210), outline=(214, 185, 140, 140), width=max(1, int(1.5 * s)))
    draw.text((bx + int(14 * s), by + int(7 * s)), badge, fill=(244, 239, 226, 255), font=f_badge)

    kicker = str(slide.get('kicker') or '').strip()
    title = str(slide.get('title') or '').strip()
    subtitle = str(slide.get('subtitle') or '').strip()

    y_cur = h - pad
    if subtitle:
        sb = draw.textbbox((0, 0), subtitle, font=f_sub)
        sh = sb[3] - sb[1]
        y_cur -= sh
        draw.text((pad, y_cur), subtitle[:72], fill=(214, 206, 188, 245), font=f_sub)
        y_cur -= int(14 * s)
    if title:
        tb = draw.textbbox((0, 0), title, font=f_title)
        th = tb[3] - tb[1]
        y_cur -= th
        draw.text((pad, y_cur), title[:44], fill=(246, 241, 230, 255), font=f_title)
        y_cur -= int(16 * s)
        draw.rectangle([pad, y_cur, pad + int(96 * s), y_cur + max(3, int(4 * s))], fill=(168, 22, 26, 255))
        y_cur -= int(14 * s)
    if kicker:
        kb = draw.textbbox((0, 0), kicker, font=f_kicker)
        kh = kb[3] - kb[1]
        y_cur -= kh
        draw.text((pad, y_cur), kicker[:56], fill=(214, 185, 140, 240), font=f_kicker)

    return Image.alpha_composite(out, ov).convert('RGB')


def build_qa_grid(paths: list[Path], out_path: Path, thumb_w: int = 440) -> None:
    if not paths:
        return
    ims = [Image.open(p).convert('RGB') for p in paths]
    cols = min(4, len(ims))
    rows = math.ceil(len(ims) / cols)
    resized = [im.resize((thumb_w, max(1, round(im.height * thumb_w / im.width))), Image.Resampling.LANCZOS) for im in ims]
    cell_h = max(im.height for im in resized)
    pad = 16
    sheet = Image.new('RGB', (cols * (thumb_w + pad) + pad, rows * (cell_h + pad) + pad), (18, 21, 25))
    for i, im in enumerate(resized):
        r, c = divmod(i, cols)
        sheet.paste(im, (pad + c * (thumb_w + pad), pad + r * (cell_h + pad) + (cell_h - im.height) // 2))
    sheet.save(out_path, quality=92)


def main() -> None:
    ap = argparse.ArgumentParser(description='Batch HD Poster & Social Carousel renderer for S2F-Case-File.')
    ap.add_argument('project', help='Case project directory containing case.json and index.html')
    ap.add_argument('--aspect', choices=list(ASPECT_PRESETS.keys()), default='4:5')
    ap.add_argument('--count', type=int, default=5, help='Number of auto-selected carousel slides when --shots omitted')
    ap.add_argument('--shots', default=None, help='Optional JSON file listing custom slides [{name, time, kicker, title, subtitle, aspect}]')
    ap.add_argument('--no-overlay', action='store_true', help='Export clean raw 3D posters without editorial text overlay')
    ap.add_argument('--out', default=None, help='Output directory (default: <project>/posters)')
    args = ap.parse_args()

    proj = Path(args.project).resolve()
    manifest = json.loads((proj / 'case.json').read_text(encoding='utf-8'))
    out_dir = Path(args.out).resolve() if args.out else proj / 'posters'
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.shots:
        slides = json.loads(Path(args.shots).read_text(encoding='utf-8'))
    else:
        shots = manifest.get('shots', [])
        subs = manifest.get('subtitles', [])
        n = max(1, min(args.count, len(shots)))
        idxs = [round(i * (len(shots) - 1) / max(1, n - 1)) for i in range(n)] if n > 1 else [0]
        slides = []
        for s_i, idx in enumerate(idxs, 1):
            sh = shots[idx]
            t_hero = round(float(sh['start']) + float(sh['duration']) * 0.65, 2)
            sub = next((sb['text'] for sb in subs if sb['start'] <= t_hero <= sb['end']), sh.get('caption', ''))
            slides.append({
                'name': f'slide_{s_i:02d}_{sh["id"]}',
                'time': t_hero,
                'kicker': manifest['meta'].get('subtitle') or manifest['meta']['id'].upper(),
                'title': manifest['meta']['title'] if s_i == 1 else sh['name'],
                'subtitle': sub,
                'aspect': args.aspect,
            })

    from playwright.sync_api import sync_playwright

    srv, port, entry_url = serve_project(proj)
    rendered = []
    try:
        with sync_playwright() as p:
            launch_args = ['--enable-gpu', '--ignore-gpu-blocklist'] + (['--use-angle=d3d11'] if os.name == 'nt' else [])
            try:
                browser = p.chromium.launch(channel='chrome', headless=True, args=launch_args)
            except Exception:
                browser = p.chromium.launch(headless=True, args=launch_args)

            w0, h0 = ASPECT_PRESETS[slides[0].get('aspect', args.aspect)]
            pg = browser.new_page(viewport={'width': w0, 'height': h0})
            pg.goto(f'http://127.0.0.1:{port}{entry_url}?capture&subtitles=0&size={w0}x{h0}', wait_until='domcontentloaded', timeout=60000)
            deadline = time.monotonic() + 90.0
            while time.monotonic() < deadline:
                try:
                    pg.wait_for_function('window.__casefile && window.__casefile.ready === true', timeout=500)
                    break
                except Exception:
                    pass

            for idx, slide in enumerate(slides, 1):
                w, h = ASPECT_PRESETS.get(slide.get('aspect', args.aspect), (w0, h0))
                pg.set_viewport_size({'width': w, 'height': h})
                pg.evaluate(f'window.__casefile.seek({float(slide.get("time", 0.0))}, 30)')
                raw_path = out_dir / f'{slide["name"]}.png'
                pg.screenshot(path=str(raw_path), type='png')
                if not args.no_overlay:
                    im = Image.open(raw_path)
                    overlay_editorial(im, slide, idx, len(slides)).save(raw_path, optimize=True)
                rendered.append(raw_path)
                print(f'  [{idx}/{len(slides)}] {raw_path.name} ({w}x{h})')

            browser.close()
    finally:
        srv.shutdown()

    grid_path = out_dir / '_qa_grid.jpg'
    build_qa_grid(rendered, grid_path)
    print(f'render_posters.py: wrote {len(rendered)} poster(s) + {grid_path}')


if __name__ == '__main__':
    main()
