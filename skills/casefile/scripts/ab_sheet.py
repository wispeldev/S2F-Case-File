#!/usr/bin/env python3
"""ab_sheet.py - Blind/revealed A/B sheets, 3x crop rows, and 4-mood lighting comparison strips (Pillow).

Modes:
  1. Blind A/B sheet (default): shuffles reference + candidates with a seeded order, labels panels A, B, C...
     and writes a separate answer key JSON (<sheet dir>/keys/<sheet name>.json).
  2. Revealed comparison (--reveal): fixed input order with explicit labels.
  3. Mood lighting strip (--strip): places mood variants side-by-side in a labeled horizontal strip
     (e.g., noir-tungsten | cold-case | amber-archive | night-raid) with optional zoomed crop rows below.

Usage:
  python scripts/ab_sheet.py --ref target.png render.png --out ab/sheet_01.png
  python scripts/ab_sheet.py old.png new.png --out ab/regress_01.png --crop 0.4,0.4,0.15,0.15 --crop 0.7,0.3,0.12,0.12 --crop 0.2,0.6,0.12,0.12
  python scripts/ab_sheet.py noir.png cold.png amber.png raid.png --strip --out ab/moods_strip.png
  python scripts/ab_sheet.py a.png b.png c.png d.png --strip --labels "noir-tungsten,cold-case,amber-archive,night-raid" --out ab/moods.png
"""

import argparse
import hashlib
import json
import math
import os
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

GROUND = (128, 128, 128)
STRIP_BG = (96, 96, 96)
DARK_GROUND = (18, 22, 26)
DARK_STRIP = (28, 34, 40)
INK = (245, 245, 245)
ACCENT = (205, 58, 62)

DEFAULT_MOOD_LABELS = ['noir-tungsten', 'cold-case', 'amber-archive', 'night-raid']
FONTS_DIR = Path(__file__).resolve().parent.parent / 'assets' / 'fonts'


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def load(path: str, ground: tuple[int, int, int]) -> Image.Image:
    im = Image.open(path)
    if im.mode in ('RGBA', 'LA', 'PA') or (im.mode == 'P' and 'transparency' in im.info):
        im = im.convert('RGBA')
        bg = Image.new('RGBA', im.size, ground + (255,))
        im = Image.alpha_composite(bg, im)
    return im.convert('RGB')


def load_font(px: int) -> ImageFont.ImageFont:
    for fname in ('CaseUIBold.ttf', 'CaseUI.ttf'):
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


def resize_h(im: Image.Image, h: int, nearest: bool = False) -> Image.Image:
    w = max(1, round(im.width * h / im.height))
    return im.resize((w, h), Image.NEAREST if nearest else Image.LANCZOS)


def parse_crop(spec: str, ref_size: tuple[int, int]) -> list[float]:
    try:
        x, y, w, h = [float(v) for v in spec.split(',')]
    except ValueError:
        sys.exit(f'ab_sheet.py: --crop needs X,Y,W,H (fractions 0..1 or pixels), got {spec!r}')
    if max(x, y, w, h) > 1:
        x, w = x / ref_size[0], w / ref_size[0]
        y, h = y / ref_size[1], h / ref_size[1]
    if w <= 0 or h <= 0 or x < 0 or y < 0 or x + w > 1.0001 or y + h > 1.0001:
        sys.exit(f'ab_sheet.py: crop {spec!r} lies outside the image')
    return [round(x, 5), round(y, 5), round(w, 5), round(h, 5)]


def cut(im: Image.Image, c: list[float]) -> Image.Image:
    x, y, w, h = c
    box = (round(x * im.width), round(y * im.height), round((x + w) * im.width), round((y + h) * im.height))
    return im.crop((box[0], box[1], max(box[2], box[0] + 1), max(box[3], box[1] + 1)))


def grid(panels, cols, gap, strip_h, fnt, ground=GROUND, strip_bg=STRIP_BG, accent_rule=False):
    rows = math.ceil(len(panels) / cols)
    cw = max(p.width for _, p in panels)
    ph = max(p.height for _, p in panels)
    W = cols * cw + (cols + 1) * gap
    H = rows * (ph + strip_h) + (rows + 1) * gap
    block = Image.new('RGB', (W, H), ground)
    d = ImageDraw.Draw(block)
    for i, (label, p) in enumerate(panels):
        r, c = divmod(i, cols)
        x0 = gap + c * (cw + gap)
        y0 = gap + r * (ph + strip_h + gap)
        d.rectangle([x0, y0, x0 + cw - 1, y0 + strip_h - 1], fill=strip_bg)
        if accent_rule:
            d.rectangle([x0, y0, x0 + cw - 1, y0 + 2], fill=ACCENT)
        tb = d.textbbox((0, 0), label, font=fnt)
        d.text(
            (x0 + (cw - (tb[2] - tb[0])) // 2 - tb[0], y0 + (strip_h - (tb[3] - tb[1])) // 2 - tb[1]),
            label,
            fill=INK,
            font=fnt,
        )
        block.paste(p, (x0 + (cw - p.width) // 2, y0 + strip_h + (ph - p.height) // 2))
    return block


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0], epilog=__doc__.split('\n', 1)[1],
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('candidates', nargs='+', help='Input images (at least two without --ref)')
    ap.add_argument('--ref', help='Optional reference/target image (shuffled in blind mode)')
    ap.add_argument('--out', required=True, help='Output sheet path (.png or .jpg)')
    ap.add_argument('--key', help='Answer key JSON path (default: <sheet dir>/keys/<sheet name>.json)')
    ap.add_argument('--seed', type=int, help='Shuffle seed (default: derived from input hashes)')
    ap.add_argument('--height', type=int, help='Panel height in px (default: min input height, capped at 900)')
    ap.add_argument('--cols', type=int, help='Panels per row')
    ap.add_argument('--gap', type=int, default=24, help='Gap between panels in px (default: 24)')
    ap.add_argument('--crop', action='append', default=[], metavar='X,Y,W,H',
                    help='Detail crop region (fractions 0..1 or pixels); repeatable (e.g., 3x detail rows)')
    ap.add_argument('--crop-height', type=int, help='Enlarged crop row height (default: half panel height)')
    ap.add_argument('--nearest', action='store_true', help='Nearest-neighbor upscaling for crops')
    ap.add_argument('--reveal', action='store_true', help='Disable blind shuffle and label with file names')
    ap.add_argument('--strip', action='store_true',
                    help='Labeled horizontal lighting comparison strip (e.g., 4 CaseFile moods)')
    ap.add_argument('--labels', help='Comma-separated custom panel labels for --strip or --reveal')
    ap.add_argument('--title', help='Optional title banner (only rendered in --strip or --reveal mode)')
    args = ap.parse_args(argv)

    files = ([args.ref] if args.ref else []) + args.candidates
    if len(files) < 2:
        ap.error('need at least two images (a --ref plus a candidate, or two candidates)')
    for f in files:
        if not os.path.isfile(f):
            ap.error(f'no such file: {f}')

    hashes = [sha256(f) for f in files]
    roles = (['reference'] if args.ref else []) + ['candidate'] * len(args.candidates)
    items = [dict(file=os.path.abspath(f), role=r, sha256=h) for f, r, h in zip(files, roles, hashes)]

    seed = args.seed
    if seed is None:
        seed = int(hashlib.sha256(''.join(sorted(hashes)).encode()).hexdigest()[:8], 16)

    is_blind = not args.reveal and not args.strip
    if is_blind:
        random.Random(seed).shuffle(items)

    if not is_blind and args.labels:
        custom = [s.strip() for s in args.labels.split(',')]
        labels = [custom[i] if i < len(custom) and custom[i] else os.path.splitext(os.path.basename(it['file']))[0][:36]
                  for i, it in enumerate(items)]
    elif args.strip:
        labels = []
        for i, it in enumerate(items):
            stem = os.path.splitext(os.path.basename(it['file']))[0]
            matched = next((m for m in DEFAULT_MOOD_LABELS if m in stem.lower() or m.split('-')[0] in stem.lower()), None)
            labels.append((matched.upper() if matched else stem[:32]))
    elif args.reveal:
        labels = [('REF ' if it['role'] == 'reference' else '') + os.path.splitext(os.path.basename(it['file']))[0][:40]
                  for it in items]
    else:
        labels = [chr(ord('A') + i) if i < 26 else f'Z{i - 25}' for i in range(len(items))]

    ground = DARK_GROUND if args.strip else GROUND
    strip_bg = DARK_STRIP if args.strip else STRIP_BG

    images = [load(it['file'], ground) for it in items]
    default_h = 540 if args.strip else 900
    h = args.height or min(default_h, min(im.height for im in images))
    if args.strip:
        cols = args.cols or len(images)
    else:
        cols = args.cols or (len(images) if len(images) <= 3 else math.ceil(math.sqrt(len(images))))
    strip_h = max(30, round(h * 0.075))
    fnt = load_font(max(14, round(strip_h * 0.56)))

    blocks = [grid(
        [(lab, resize_h(im, h)) for lab, im in zip(labels, images)],
        cols, args.gap, strip_h, fnt, ground=ground, strip_bg=strip_bg, accent_rule=args.strip,
    )]

    first = load(files[0], ground).size
    crops = [parse_crop(c, first) for c in args.crop]
    ch = args.crop_height or max(64, h // 2)
    for k, c in enumerate(crops, 1):
        panels = [(f'{lab}  detail {k}', resize_h(cut(im, c), ch, args.nearest)) for lab, im in zip(labels, images)]
        blocks.append(grid(panels, cols, args.gap, strip_h, fnt, ground=ground, strip_bg=strip_bg, accent_rule=args.strip))

    W = max(b.width for b in blocks)
    banner_h = 0
    if not is_blind and args.title:
        banner_h = max(44, round(strip_h * 1.2))
    total_h = banner_h + sum(b.height for b in blocks) - args.gap * (len(blocks) - 1)
    sheet = Image.new('RGB', (W, total_h), ground)
    if banner_h:
        d = ImageDraw.Draw(sheet)
        d.rectangle([0, 0, W - 1, banner_h - 1], fill=DARK_STRIP)
        d.rectangle([0, banner_h - 3, W - 1, banner_h - 1], fill=ACCENT)
        tf = load_font(max(16, round(banner_h * 0.48)))
        d.text((args.gap, (banner_h - round(banner_h * 0.5)) // 2), args.title, fill=INK, font=tf)

    y = banner_h
    for b in blocks:
        sheet.paste(b, ((W - b.width) // 2, y))
        y += b.height - args.gap

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    if args.out.lower().endswith(('.jpg', '.jpeg')):
        sheet.save(args.out, quality=92)
    else:
        sheet.save(args.out)

    key_path = args.key or os.path.join(
        os.path.dirname(os.path.abspath(args.out)),
        'keys',
        os.path.splitext(os.path.basename(args.out))[0] + '.json',
    )
    key_dir = os.path.dirname(os.path.abspath(key_path))
    rel_posix = lambda p: os.path.relpath(os.path.abspath(p), key_dir).replace('\\', '/')
    key = dict(
        sheet=rel_posix(args.out),
        mode='strip' if args.strip else ('reveal' if args.reveal else 'blind'),
        blind=is_blind,
        seed=seed,
        reference=next((lab for lab, it in zip(labels, items) if it['role'] == 'reference'), None),
        labels={lab: rel_posix(it['file']) for lab, it in zip(labels, items)},
        order=[dict(label=lab, file=rel_posix(it['file']), role=it['role'], sha256=it['sha256']) for lab, it in zip(labels, items)],
        panelHeight=h,
        crops=crops,
    )
    os.makedirs(os.path.dirname(os.path.abspath(key_path)), exist_ok=True)
    with open(key_path, 'w', encoding='utf-8') as fh:
        json.dump(key, fh, indent=2)
        fh.write('\n')

    detail_str = f', {len(crops)} detail rows' if crops else ''
    print(f'wrote {args.out} ({len(items)} panels{detail_str}, {sheet.width}x{sheet.height}) and key {key_path}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
