#!/usr/bin/env python3
"""measure.py - Noir documentary frame metrics for CaseFile renders, stills, and MP4 clips (numpy + Pillow).

Measures every frame against calibrated documentary lighting profiles:
  noir  (noir-tungsten) : Dark walnut/charcoal wall, warm overhead tungsten pool, crimson yarn pops
  cold  (cold-case)     : Slate-blue clinical office, cooler fill, crisp shadow separation
  amber (amber-archive) : Aged parchment & warm amber tungsten archive desk
  raid  (night-raid)    : High-contrast midnight raid, intense spotlight pool, deep indigo surround
  flat                  : Flat 2D print / UI / storyboard check (lens and corner falloff gates disabled)

Measured metrics:
  lumaP5 / lumaP50 / lumaP95 / lumaMean : Rec.709 sRGB luma distribution
  clipPct                               : Blown highlight pixels (>= 254/255) %
  centerToCorner                        : Spotlight pool falloff (center luma / corner luma)
  shadowRichness                        : 0..1 score verifying darks keep mood chroma & tonal detail (uncrushed)
  dofSpread                             : 8x6 tile edge-blur ratio (max bokeh vs sharp focal plane)
  toothRms                              : Band-passed micro-grain RMS on flat sharp surfaces (cork/paper tooth)
  accentCrimsonPct                      : % of pixels in crimson pushpin / red-yarn / wax-circle band
  localContrast                         : Mean 16x16 block luma std in the sharpest focal region
  borderClean                           : 0..1 corner/border integrity check (stuck bright corner dots & RGB cal leaks)
  satMean / chromaP95 / focusCentre / focusHeight / peakBlur / paletteDE / paletteWorst

Usage:
  python scripts/measure.py frame.png --profile noir
  python scripts/measure.py clip.mp4 --profile noir --at 1.5,6.0,12.0 --strict
  python scripts/measure.py a.png b.png c.png --compact --profile noir
  python scripts/measure.py frame.png --target ref.png --json out.json
  python scripts/measure.py --dump-ranges noir > my_gates.json
"""

import argparse
import io
import json
import math
import os
import shutil
import subprocess
import sys

import numpy as np
from PIL import Image

VIDEO_EXT = {'.mp4', '.mov', '.webm', '.mkv', '.avi', '.m4v'}

CAL_PATCHES = [
    (20, 20, 20), (128, 128, 128), (235, 235, 235), (200, 40, 40),
    (40, 180, 60), (50, 60, 200), (230, 200, 60), (60, 200, 200),
]


def G(lo=None, hi=None, tol=None, low='', high=''):
    """Gate definition: [min, max], optional target tolerance, and remediation hints."""
    return dict(min=lo, max=hi, tol=tol, low=low, high=high)


NOIR = {
    'lumaP5': G(0.012, 0.20, 0.06,
                'blacks crushed to pure 0: raise shadowLift or fill intensity so cork/wall keep tonal detail',
                'shadows too bright/washed: deepen ambient or wallColor darkness'),
    'lumaP50': G(0.04, 0.55, 0.15,
                 'frame too dark overall: increase overhead lampIntensity or post exposure',
                 'frame too bright for noir-tungsten: lower exposure or fillIntensity'),
    'lumaP95': G(0.45, 0.94, 0.10,
                 'paper highlights dim and muddy: boost key lampIntensity or card stock brightness',
                 'highlights near clipping: lower exposure or bloom'),
    'clipPct': G(None, 2.0, None, '', 'blown pixels: lower exposure / bloom'),
    'centerToCorner': G(1.08, 12.00, 1.5,
                        'lighting too flat across the board: tighten overhead SpotLight angle/penumbra and vignette',
                        'corners too dark relative to center: soften vignette or raise room fill slightly'),
    'shadowRichness': G(0.14, 1.00, 0.15,
                        'shadows look dead neutral grey or crushed black: add mood shadowTint and keep shadowLift > 0',
                        'shadow chroma unusually strong: dial back shadowTint saturation'),
    'dofSpread': G(1.20, None, None,
                   'insufficient optical depth of field: increase CasePost aperture / check camera focus plane',
                   ''),
    'toothRms': G(0.0025, 0.032, 0.008,
                  'surfaces look plastic/smooth: strengthen fine-pressed cork pores and paper fiber grain',
                  'excessive noise/grain: reduce post grain or high-frequency paper noise'),
    'accentCrimsonPct': G(0.02, 16.0, None,
                          'no crimson yarn/pin accents visible: verify red yarn, crimson pushpins, or red wax circle are framed',
                          'too much saturated red flooding the frame: keep crimson limited to string, pins, and seals'),
    'localContrast': G(0.035, None, 0.015,
                       'typography and paper edges look flat: sharpen key angle, increase paper elevation/AO, or check print contrast',
                       ''),
    'borderClean': G(0.90, 1.00, None,
                     'border/corner artifact or RGB calibration leak detected: check frame corners and ensure isolated cal.h264 encoder',
                     ''),
    'peakBlur': G(None, 1.75, None, '', 'focal plane is soft: verify focus distance and full-resolution rendering'),
    'paletteDE': G(None, 10.0, None, '', 'palette drifted from target: adjust mood tint and paper stock values'),
    'paletteWorst': G(None, 18.0, None, '', 'major color cluster diverges from target'),
    'paletteDE_written': G(None, 14.0, None, '', 'frame colors diverge from written palette'),
    'paletteWorst_written': G(None, 22.0, None, '', 'large region unexplained by written palette'),
}

COLD = dict(NOIR)
COLD.update({
    'lumaP5': G(0.015, 0.22, 0.06,
                'blacks crushed in cold-case: lift slate shadow tint slightly',
                'shadows washed out for cold-case'),
    'lumaP50': G(0.04, 0.54, 0.15,
                 'cold-case frame too dark: raise fluorescent fill slightly',
                 'cold-case frame too bright: lower exposure'),
    'centerToCorner': G(1.05, 12.00, 1.5,
                        'spotlight falloff too flat: keep subtle corner falloff',
                        'corners too dark for cold-case office lighting'),
    'shadowRichness': G(0.12, 1.00, 0.15,
                        'shadows lack cool slate tint or are crushed black',
                        'shadow tint too saturated'),
})

AMBER = dict(NOIR)
AMBER.update({
    'lumaP5': G(0.015, 0.24, 0.06,
                'blacks crushed in amber-archive: lift warm umber shadow base',
                'shadows too bright for archival atmosphere'),
    'lumaP50': G(0.05, 0.58, 0.15,
                 'amber-archive too dark: boost warm tungsten pool',
                 'amber-archive over-exposed: dial back exposure'),
    'centerToCorner': G(1.08, 10.00, 1.5,
                        'desk-lamp pool too uniform: tighten spotlight cone',
                        'corners crushed too dark'),
    'shadowRichness': G(0.15, 1.00, 0.15,
                        'shadows neutral/black instead of warm archival umber',
                        'amber shadow tint over-saturated'),
})

RAID = dict(NOIR)
RAID.update({
    'lumaP5': G(0.006, 0.16, 0.05,
                'midnight shadows completely crushed to 0: retain minimal indigo floor',
                'shadows too bright for night-raid'),
    'lumaP50': G(0.02, 0.50, 0.15,
                 'night-raid unreadable: boost flashlight/lamp key on focal evidence',
                 'too bright for night-raid'),
    'lumaP95': G(0.38, 0.94, 0.12,
                 'key paper pool too dim in night-raid',
                 'highlights clipping'),
    'centerToCorner': G(0.90, 28.00, 2.0,
                        'raid spotlight pool not dramatic enough: tighten cone and deepen perimeter',
                        'perimeter completely black: lift indigo ambient slightly'),
    'shadowRichness': G(0.10, 1.00, 0.15,
                        'night-raid shadows pure black without indigo richness',
                        'shadow tint too saturated'),
    'localContrast': G(0.030, None, 0.015,
                       'subject edges too flat in low light',
                       ''),
})

FLAT = dict(NOIR)
for _k in ('centerToCorner', 'dofSpread', 'peakBlur', 'accentCrimsonPct'):
    FLAT[_k] = G()
FLAT.update({
    'lumaP5': G(0.02, 0.60, 0.08, 'ink crushed to pure black', 'no dark ink contrast'),
    'lumaP50': G(0.12, 0.88, 0.15, 'page too dark', 'page too bright'),
    'toothRms': G(0.0015, 0.035, 0.008, 'flat fill lacks texture', 'noisy texture'),
})

PROFILE_ALIASES = {
    'noir': 'noir',
    'noir-tungsten': 'noir',
    'cold': 'cold',
    'cold-case': 'cold',
    'amber': 'amber',
    'amber-archive': 'amber',
    'raid': 'raid',
    'night-raid': 'raid',
    'flat': 'flat',
}

PROFILES = {'noir': NOIR, 'cold': COLD, 'amber': AMBER, 'raid': RAID, 'flat': FLAT}

ROWS = [
    ('lumaP5', '%.3f'), ('lumaP50', '%.3f'), ('lumaP95', '%.3f'), ('lumaMean', '%.3f'), ('clipPct', '%.2f'),
    ('centerToCorner', '%.2f'), ('shadowRichness', '%.3f'), ('shadowHex', '%s'), ('shadowChroma', '%.1f'),
    ('dofSpread', '%.2f'), ('peakBlur', '%.2f'), ('focusCentre', '%.2f'), ('focusHeight', '%.2f'),
    ('toothRms', '%.4f'), ('accentCrimsonPct', '%.2f'), ('localContrast', '%.3f'), ('borderClean', '%.3f'),
    ('satMean', '%.3f'), ('chromaP95', '%.1f'), ('highlightHex', '%s'), ('warmthLR', '%.3f'),
    ('paletteDE', '%.1f'), ('paletteWorst', '%.1f'),
]

COMPACT = [
    'lumaP5', 'lumaP50', 'lumaP95', 'clipPct', 'centerToCorner', 'shadowRichness',
    'dofSpread', 'toothRms', 'accentCrimsonPct', 'localContrast', 'borderClean', 'paletteDE',
]


def video_frame(path, at):
    exe = shutil.which('ffmpeg')
    if not exe:
        sys.exit(f'measure.py: {path} is a video; install ffmpeg on PATH or export PNG frames first')
    cmd = [exe, '-v', 'error', '-ss', str(at), '-i', path, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-']
    out = subprocess.run(cmd, capture_output=True)
    if out.returncode or not out.stdout:
        sys.exit(f'measure.py: ffmpeg could not read a frame at {at}s from {path}: {out.stderr.decode(errors="ignore")[:300]}')
    return Image.open(io.BytesIO(out.stdout))


def to_rgb(im):
    if im.mode in ('RGBA', 'LA', 'PA') or (im.mode == 'P' and 'transparency' in im.info):
        im = im.convert('RGBA')
        bg = Image.new('RGBA', im.size, (18, 22, 26, 255))
        im = Image.alpha_composite(bg, im)
    return im.convert('RGB')


def prepare(im, width):
    im = to_rgb(im)
    w0, h0 = im.size
    k = width * 9 / 16 / min(w0, h0)
    w, h = max(1, round(w0 * k)), max(1, round(h0 * k))
    if (w0, h0) != (w, h):
        im = im.resize((w, h), Image.LANCZOS)
    return np.asarray(im, dtype=np.float32) / 255.0, (w0, h0)


_M = np.array([[0.4124564, 0.3575761, 0.1804375],
               [0.2126729, 0.7151522, 0.0721750],
               [0.0193339, 0.1191920, 0.9503041]])
_WHITE = np.array([0.95047, 1.0, 1.08883])


def lin(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def gam(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def rgb2lab(rgb):
    xyz = lin(rgb) @ _M.T / _WHITE
    d = 6 / 29
    f = np.where(xyz > d ** 3, np.cbrt(xyz), xyz / (3 * d * d) + 4 / 29)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def lab2rgb(lab):
    lab = np.asarray(lab, dtype=np.float64)
    fy = (lab[..., 0] + 16) / 116
    f = np.stack([fy + lab[..., 1] / 500, fy, fy - lab[..., 2] / 200], -1)
    d = 6 / 29
    xyz = np.where(f > d, f ** 3, 3 * d * d * (f - 4 / 29)) * _WHITE
    return gam(xyz @ np.linalg.inv(_M).T)


def hexof(rgb):
    r, g, b = [int(round(float(v) * 255)) for v in np.clip(rgb, 0, 1)]
    return '#%02X%02X%02X' % (r, g, b)


def parse_hex(h):
    h = h.strip().lstrip('#')
    if len(h) == 3:
        h = ''.join(c + c for c in h)
    if len(h) != 6:
        raise ValueError('not a hex colour: #' + h)
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float64) / 255.0


def luma(a):
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def warmth(rgb):
    r, g, b = [float(v) for v in rgb]
    return (r - b) / (r + g + b + 1e-6)


def hsv(a):
    mx, mn = a.max(-1), a.min(-1)
    d = mx - mn
    s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    dd = np.maximum(d, 1e-6)
    h = np.where(mx == r, ((g - b) / dd) % 6, np.where(mx == g, (b - r) / dd + 2, (r - g) / dd + 4)) * 60
    return np.where(d > 0, h, 0), s, mx


def de2000(lab1, lab2):
    L1, a1, b1 = lab1[..., 0], lab1[..., 1], lab1[..., 2]
    L2, a2, b2 = lab2[..., 0], lab2[..., 1], lab2[..., 2]
    cb7 = ((np.hypot(a1, b1) + np.hypot(a2, b2)) / 2) ** 7
    g = 0.5 * (1 - np.sqrt(cb7 / (cb7 + 25.0 ** 7)))
    a1p, a2p = (1 + g) * a1, (1 + g) * a2
    c1p, c2p = np.hypot(a1p, b1), np.hypot(a2p, b2)
    h1p = np.degrees(np.arctan2(b1, a1p)) % 360
    h2p = np.degrees(np.arctan2(b2, a2p)) % 360
    zero = (c1p * c2p) == 0
    dh = h2p - h1p
    dh = np.where(dh > 180, dh - 360, np.where(dh < -180, dh + 360, dh))
    dh = np.where(zero, 0, dh)
    dL, dC = L2 - L1, c2p - c1p
    dH = 2 * np.sqrt(c1p * c2p) * np.sin(np.radians(dh / 2))
    Lb, Cb = (L1 + L2) / 2, (c1p + c2p) / 2
    hs = h1p + h2p
    hb = np.where(zero, hs, np.where(np.abs(h1p - h2p) <= 180, hs / 2, np.where(hs < 360, (hs + 360) / 2, (hs - 360) / 2)))
    t = (1 - 0.17 * np.cos(np.radians(hb - 30)) + 0.24 * np.cos(np.radians(2 * hb))
         + 0.32 * np.cos(np.radians(3 * hb + 6)) - 0.20 * np.cos(np.radians(4 * hb - 63)))
    dth = 30 * np.exp(-((hb - 275) / 25) ** 2)
    cb7p = Cb ** 7
    rc = 2 * np.sqrt(cb7p / (cb7p + 25.0 ** 7))
    sl = 1 + 0.015 * (Lb - 50) ** 2 / np.sqrt(20 + (Lb - 50) ** 2)
    sc, sh = 1 + 0.045 * Cb, 1 + 0.015 * Cb * t
    rt = -np.sin(np.radians(2 * dth)) * rc
    return np.sqrt((dL / sl) ** 2 + (dC / sc) ** 2 + (dH / sh) ** 2 + rt * (dC / sc) * (dH / sh))


def de76(lab1, lab2):
    return np.sqrt(((lab1 - lab2) ** 2).sum(-1))


def _conv1d(a, k, axis):
    r = len(k) // 2
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r, r)
    p = np.pad(a, pad, mode='symmetric')
    n = a.shape[axis]
    out = np.zeros_like(a)
    for i, w in enumerate(k):
        sl = [slice(None)] * a.ndim
        sl[axis] = slice(i, i + n)
        out += w * p[tuple(sl)]
    return out


def gauss(a, sigma):
    r = int(4 * sigma + 0.5)
    x = np.arange(-r, r + 1, dtype=np.float64)
    k = np.exp(-0.5 * (x / sigma) ** 2)
    k = (k / k.sum()).astype(a.dtype)
    return _conv1d(_conv1d(a, k, 0), k, 1)


def sobel(L):
    p = np.pad(L, 1, mode='symmetric')
    dx = p[:, 2:] - p[:, :-2]
    dy = p[2:, :] - p[:-2, :]
    gx = (dx[:-2] + 2 * dx[1:-1] + dx[2:]) / 8
    gy = (dy[:, :-2] + 2 * dy[:, 1:-1] + dy[:, 2:]) / 8
    return gx, gy


def maxfilter(a, size):
    r = size // 2
    out = a
    for axis in (0, 1):
        pad = [(0, 0), (0, 0)]
        pad[axis] = (r, r)
        p = np.pad(out, pad, mode='edge')
        n = a.shape[axis]
        sl = [slice(None), slice(None)]
        sl[axis] = slice(0, n)
        acc = p[tuple(sl)].copy()
        for i in range(1, 2 * r + 1):
            sl[axis] = slice(i, i + n)
            np.maximum(acc, p[tuple(sl)], out=acc)
        out = acc
    return out


def kmeans(X, k, seed=1, iters=40):
    rng = np.random.default_rng(seed)
    X = X.astype(np.float64)
    uniq = len(np.unique(np.round(X, 1), axis=0))
    k = max(1, min(k, uniq))
    C = [X[rng.integers(len(X))]]
    d2 = ((X - C[0]) ** 2).sum(1)
    for _ in range(1, k):
        s = d2.sum()
        c = X[rng.choice(len(X), p=d2 / s)] if s > 0 else X[rng.integers(len(X))]
        C.append(c)
        d2 = np.minimum(d2, ((X - c) ** 2).sum(1))
    C = np.array(C)
    for _ in range(iters):
        idx = ((X[:, None, :] - C[None]) ** 2).sum(-1).argmin(1)
        newC = np.array([X[idx == j].mean(0) if np.any(idx == j) else C[j] for j in range(len(C))])
        if np.allclose(newC, C, atol=1e-4):
            break
        C = newC
    idx = ((X[:, None, :] - C[None]) ** 2).sum(-1).argmin(1)
    return C, idx


def palette(a, k=8, step=6, seed=1):
    lab = rgb2lab(a[::step, ::step].reshape(-1, 3))
    C, idx = kmeans(lab, k, seed)
    out = []
    for j in range(len(C)):
        share = float((idx == j).mean())
        if share <= 0:
            continue
        out.append(dict(
            hex=hexof(lab2rgb(C[j])),
            share=round(share, 3),
            lab=[round(float(v), 2) for v in C[j]],
            L=round(float(C[j][0]), 1),
            C=round(float(np.hypot(C[j][1], C[j][2])), 1),
            hue=round(float(np.degrees(np.arctan2(C[j][2], C[j][1])) % 360), 0),
        ))
    return sorted(out, key=lambda c: (-c['share'], c['hex']))


def palette_from_hexes(spec):
    if os.path.isfile(spec):
        txt = open(spec, encoding='utf-8').read()
        try:
            items = json.loads(txt)
            if isinstance(items, dict):
                items = items.get('palette', items.get('colors', items.get('colours', [])))
        except ValueError:
            items = txt.replace(',', ' ').split()
    else:
        items = spec.replace(',', ' ').split()
    cols = []
    for it in items:
        try:
            if isinstance(it, dict):
                h, s = it.get('hex'), it.get('share')
            else:
                h, _, s = str(it).partition(':')
                s = float(s) if s else None
            rgb = parse_hex(str(h))
        except ValueError as e:
            sys.exit(f'measure.py: --palette: {e} (use "#rrggbb,#rrggbb,...")')
        cols.append(dict(hex=hexof(rgb), share=s, lab=[float(v) for v in rgb2lab(rgb)]))
    if not cols:
        sys.exit('measure.py: --palette has no colours')
    known = sum(c['share'] or 0 for c in cols)
    free = [c for c in cols if c['share'] is None]
    for c in free:
        c['share'] = max(0.0, 1 - known) / len(free) if known < 1 else 0.0
    tot = sum(c['share'] for c in cols) or 1.0
    for c in cols:
        c['share'] = c['share'] / tot
    return cols


def palette_distance(pal, ref, metric='2000', written=False, big=0.05):
    fn = de2000 if metric == '2000' else de76
    A = np.array([c['lab'] for c in pal])
    B = np.array([c['lab'] for c in ref])
    sa, sb = np.array([c['share'] for c in pal]), np.array([c['share'] for c in ref])
    D = fn(A[:, None, :], B[None, :, :])
    a2b, b2a = D.min(1), D.min(0)
    fwd, back = float((a2b * sa).sum() / sa.sum()), float((b2a * sb).sum() / sb.sum())
    worst_f = [float(a2b[i]) for i in range(len(A)) if sa[i] >= big]
    worst_b = [] if written else [float(b2a[j]) for j in range(len(B)) if sb[j] >= big]
    pairs = [dict(hex=pal[i]['hex'], share=pal[i]['share'], nearest=ref[int(D[i].argmin())]['hex'],
                  dE=round(float(a2b[i]), 1)) for i in range(len(A))]
    missing = [dict(hex=ref[j]['hex'], share=round(float(sb[j]), 3), nearest=pal[int(D[:, j].argmin())]['hex'],
                    dE=round(float(b2a[j]), 1)) for j in range(len(B))]
    return dict(
        paletteDE=round(fwd if written else (fwd + back) / 2, 2),
        paletteDE_frameToTarget=round(fwd, 2),
        paletteDE_targetToFrame=round(back, 2),
        paletteWorst=round(max(worst_f + worst_b + [0.0]), 2),
        deltaE=metric,
        written=written,
        clusters=pairs,
        targetColours=missing,
    )


def edge_points(g, gx, gy):
    H, W = g.shape
    p = np.pad(g, 1, mode='edge')

    def nb(dy, dx):
        return p[1 + dy:1 + dy + H, 1 + dx:1 + dx + W]

    ang = (np.degrees(np.arctan2(gy, gx)) + 180.0) % 180.0
    ok = ((ang < 22.5) | (ang >= 157.5)) & (g >= nb(0, -1)) & (g >= nb(0, 1))
    ok |= (ang >= 67.5) & (ang < 112.5) & (g >= nb(-1, 0)) & (g >= nb(1, 0))
    ok |= (ang >= 22.5) & (ang < 67.5) & (g >= nb(-1, -1)) & (g >= nb(1, 1))
    ok |= (ang >= 112.5) & (ang < 157.5) & (g >= nb(-1, 1)) & (g >= nb(1, -1))
    return ok


def lens(L, g, bands, grid=(8, 6), s1=1.0, s2=4.0):
    g1 = np.hypot(*sobel(gauss(L, s1)))
    gx2, gy2 = sobel(gauss(L, s2))
    g2 = np.hypot(gx2, gy2)
    R = np.clip(g1 / np.maximum(g2, 1e-9), 1.0005, s2 / s1 - 1e-3)
    sig = np.sqrt(np.maximum((s2 * s2 - R * R * s1 * s1) / (R * R - 1), 0))
    pk = edge_points(g2, gx2, gy2)
    b = 12
    pk[:b], pk[-b:], pk[:, :b], pk[:, -b:] = False, False, False, False

    def blur_of(sl):
        g2r = g2[sl]
        sel = pk[sl] & (g2r > max(0.003, float(np.percentile(g2r, 70))))
        return float(np.median(sig[sl][sel])) if sel.sum() >= 30 else None

    H, W = L.shape
    blur = [blur_of((slice(i * H // bands, (i + 1) * H // bands), slice(None))) for i in range(bands)]
    edge = [float(np.percentile(g[i * H // bands:(i + 1) * H // bands], 99.5)) for i in range(bands)]
    gx, gy = grid
    tiles = [blur_of((slice(i * H // gy, (i + 1) * H // gy), slice(j * W // gx, (j + 1) * W // gx)))
             for i in range(gy) for j in range(gx)]
    out = dict(
        blurBands=[None if v is None else round(v, 2) for v in blur],
        edgeBandsPct=[int(round(100 * v / max(max(edge), 1e-9))) for v in edge],
    )
    s = [None if v is None else 1 / math.sqrt(v * v + 1) for v in blur]
    have = [i for i in range(bands) if s[i] is not None]
    tv = [v for v in tiles if v is not None]
    if len(tv) >= 4:
        p10, p90 = np.percentile(tv, [10, 90])
        out['dofSpread'] = round(math.sqrt(p90 * p90 + 1) / math.sqrt(p10 * p10 + 1), 2)
        out['sharpTileRect'] = None
    if len(have) < 3:
        out['focusRows'] = [0.15, 0.85]
        return out
    pk_i = max(have, key=lambda i: s[i])
    half = 0.5 * s[pk_i]

    def cross(i, j):
        if s[j] is None:
            return float(j + 0.5)
        t = (s[i] - half) / (s[i] - s[j]) if s[i] != s[j] else 0.5
        return (i + 0.5) + t * (j - i)

    lo = pk_i
    while lo > 0 and s[lo - 1] is not None and s[lo - 1] >= half:
        lo -= 1
    hi = pk_i
    while hi < bands - 1 and s[hi + 1] is not None and s[hi + 1] >= half:
        hi += 1
    top = cross(lo, lo - 1) if lo > 0 else 0.0
    bot = cross(hi, hi + 1) if hi < bands - 1 else float(bands)
    w = np.array([s[i] for i in range(lo, hi + 1)])
    centre = float(((np.arange(lo, hi + 1) + 0.5) * w).sum() / w.sum()) / bands
    tall = L.shape[0] / min(L.shape)
    out.update(
        focusCentre=round(centre, 3),
        focusHeight=round((bot - top) / bands * tall, 3),
        focusRows=[round(max(top, 0) / bands, 3), round(min(bot, bands) / bands, 3)],
        peakBlur=round(blur[pk_i], 2),
    )
    return out


def check_border_clean(a, L, hue, sat, val):
    """Detect RGB calibration patch leaks, border RGB calibration stripes, and isolated bright stuck corner dots.
    Returns (score in [0.0, 1.0], list_of_artifact_tags)."""
    H, W = L.shape
    artifacts = []
    score = 1.0

    # 1. Check for leaked 4x2 WebCodecs RGB calibration grid
    err_sum = 0.0
    matched = 0
    for i, want in enumerate(CAL_PATCHES):
        cy = min(H - 1, int(((i // 4) + 0.5) * H / 2.0))
        cx = min(W - 1, int(((i % 4) + 0.5) * W / 4.0))
        patch = a[max(0, cy - 2):min(H, cy + 3), max(0, cx - 2):min(W, cx + 3)].mean(axis=(0, 1)) * 255.0
        p_err = float(np.mean(np.abs(patch - np.array(want, dtype=np.float32))))
        err_sum += p_err
        if p_err < 25.0:
            matched += 1
    if (err_sum / len(CAL_PATCHES)) < 28.0 or matched >= 6:
        artifacts.append('rgb_cal_grid')
        score = 0.0

    # 2. Check top/bottom 8px border strips for co-occurring high-chroma R+G+B calibration stripes
    strip_h = max(2, min(8, H // 40))
    for edge_name, sl in (('top', slice(0, strip_h)), ('bottom', slice(H - strip_h, H))):
        h_s, s_s, v_s = hue[sl], sat[sl], val[sl]
        hi = (s_s >= 0.65) & (v_s >= 0.45)
        r_pct = float((hi & ((h_s >= 340) | (h_s <= 20))).mean())
        g_pct = float((hi & (h_s >= 90) & (h_s <= 150)).mean())
        b_pct = float((hi & (h_s >= 200) & (h_s <= 260)).mean())
        if r_pct >= 0.015 and g_pct >= 0.015 and b_pct >= 0.015:
            artifacts.append(f'rgb_border_stripe_{edge_name}')
            score = 0.0

    # 3. Check 4 extreme corners for isolated bright stuck dots sitting inside a dark corner surround
    if H >= 80 and W >= 80:
        inner = 12
        outer = 32
        corners = [
            ('tl', (slice(0, inner), slice(0, inner)), (slice(0, outer), slice(0, outer))),
            ('tr', (slice(0, inner), slice(W - inner, W)), (slice(0, outer), slice(W - outer, W))),
            ('bl', (slice(H - inner, H), slice(0, inner)), (slice(H - outer, H), slice(0, outer))),
            ('br', (slice(H - inner, H), slice(W - inner, W)), (slice(H - outer, H), slice(W - outer, W))),
        ]
        for cname, sl_in, sl_out in corners:
            ring_mask = np.ones((outer, outer), dtype=bool)
            if cname == 'tl':
                ring_mask[:inner, :inner] = False
            elif cname == 'tr':
                ring_mask[:inner, -inner:] = False
            elif cname == 'bl':
                ring_mask[-inner:, :inner] = False
            else:
                ring_mask[-inner:, -inner:] = False
            ring_l = L[sl_out][ring_mask]
            ring_p90 = float(np.percentile(ring_l, 90))
            if ring_p90 < 0.30:
                l_in = L[sl_in]
                s_in = sat[sl_in]
                v_in = val[sl_in]
                bright_spike = (l_in > max(0.68, ring_p90 + 0.48))
                neon_spike = (s_in > 0.85) & (v_in > 0.85) & (l_in > ring_p90 + 0.35)
                dots = int(np.sum(bright_spike | neon_spike))
                if 1 <= dots <= 36:
                    artifacts.append(f'stuck_corner_dot_{cname}:{dots}px')
                    score = max(0.0, score - 0.50)

    return round(float(score), 3), artifacts


def measure_array(a, bands=10, k=8):
    L = luma(a).astype(np.float32)
    H, W = L.shape
    m = {}
    p5, p25, p50, p80, p95 = np.percentile(L, [5, 25, 50, 80, 95])
    m.update(
        lumaP5=round(float(p5), 3),
        lumaP50=round(float(p50), 3),
        lumaP95=round(float(p95), 3),
        lumaMean=round(float(L.mean()), 3),
    )
    m['clipPct'] = round(float((a.max(-1) >= 254 / 255).mean() * 100), 2)

    hue, sat, val = hsv(a)
    lit = L > 0.05
    m['satMean'] = round(float(sat[lit].mean() if lit.mean() > 0.15 else sat.mean()), 3)

    lab = rgb2lab(a[::2, ::2].reshape(-1, 3))
    chroma = np.hypot(lab[:, 1], lab[:, 2])
    m['chromaMean'] = round(float(chroma.mean()), 1)
    m['chromaP95'] = round(float(np.percentile(chroma, 95)), 1)

    # Crimson accent band: red yarn, crimson pushpin, red wax circle (exclude warm ochre/amber corkboard)
    crimson_mask = (((hue >= 338) | (hue <= 9)) & (sat >= 0.52) & (val >= 0.12) & (a[..., 0] > a[..., 1] * 1.75))
    m['accentCrimsonPct'] = round(float(crimson_mask.mean() * 100), 2)

    # Spotlight pool falloff: center 40% vs four 15% corners
    bh, bw = max(1, int(H * 0.15)), max(1, int(W * 0.15))
    corners = float(np.mean([L[:bh, :bw].mean(), L[:bh, -bw:].mean(), L[-bh:, :bw].mean(), L[-bh:, -bw:].mean()]))
    centre = float(L[int(H * 0.30):int(H * 0.70), int(W * 0.30):int(W * 0.70)].mean())
    m['centerToCorner'] = round(centre / max(corners, 1e-4), 2)

    # Shadow richness: darkest 25% must retain mood hue chroma + tonal variation (never dead black 0,0,0)
    dark_mask = L <= max(float(p25), 0.015)
    dark_rgb = a[dark_mask].reshape(-1, 3)
    sh = dark_rgb.mean(0)
    sh_lab = rgb2lab(dark_rgb[::max(1, len(dark_rgb) // 4096)])
    sh_chroma = float(np.hypot(sh_lab[:, 1], sh_lab[:, 2]).mean()) if len(sh_lab) else 0.0
    sh_std = float(L[dark_mask].std()) if dark_mask.any() else 0.0
    sh_floor = float(np.clip((float(p5) - 0.004) / 0.025, 0.0, 1.0))
    richness = (
        0.45 * float(np.clip(sh_chroma / 18.0, 0.0, 1.0))
        + 0.35 * float(np.clip(sh_std / 0.035, 0.0, 1.0))
        + 0.20 * sh_floor
    )
    m['shadowRichness'] = round(float(np.clip(richness, 0.0, 1.0)), 3)
    m['shadowHex'] = hexof(sh)
    m['shadowChroma'] = round(sh_chroma, 1)

    paperish = (sat < 0.35) & (L >= p80)
    hl = a[paperish].reshape(-1, 3).mean(0) if paperish.mean() > 0.02 else a[L >= p80].reshape(-1, 3).mean(0)
    m['highlightHex'] = hexof(hl)

    left = a[:, :W // 3].reshape(-1, 3).mean(0)
    right = a[:, 2 * W // 3:].reshape(-1, 3).mean(0)
    m['warmthLR'] = round(warmth(left) - warmth(right), 3)

    gx, gy = sobel(L)
    g = np.hypot(gx, gy)
    ln = lens(L, g, bands)
    for k_ in ('focusCentre', 'focusHeight', 'peakBlur', 'dofSpread'):
        m[k_] = ln.get(k_)

    y0 = int(ln['focusRows'][0] * H)
    y1 = max(y0 + 16, int(math.ceil(ln['focusRows'][1] * H)))
    band = L[y0:y1]
    bp = gauss(band, 1.0) - gauss(band, 4.0)
    flat = maxfilter(g[y0:y1], 9) < 0.06
    edge = 12
    if flat.shape[0] > 2 * edge and flat.shape[1] > 2 * edge:
        flat[:edge], flat[-edge:], flat[:, :edge], flat[:, -edge:] = False, False, False, False
    m['toothRms'] = round(float(np.sqrt((bp[flat] ** 2).mean())), 4) if flat.sum() >= 300 else None

    bb = 16
    rr, cc = band.shape[0] // bb, band.shape[1] // bb
    m['localContrast'] = round(
        float(band[:rr * bb, :cc * bb].reshape(rr, bb, cc, bb).std(axis=(1, 3)).mean()), 3
    ) if rr and cc else None

    border_score, border_artifacts = check_border_clean(a, L, hue, sat, val)
    m['borderClean'] = border_score

    extra = dict(
        blurBands=ln['blurBands'],
        edgeBandsPct=ln['edgeBandsPct'],
        focusRows=ln['focusRows'],
        palette=palette(a, k),
        borderArtifacts=border_artifacts,
    )
    return m, extra


def load_ranges(profile, path):
    rng = {k: dict(v) for k, v in PROFILES[profile].items()}
    if path:
        user = json.load(open(path, encoding='utf-8'))
        user = user.get('ranges', user) if isinstance(user, dict) else user
        for k, v in user.items():
            if k.startswith('_'):
                continue
            if v is None:
                rng.pop(k, None)
            elif isinstance(v, (list, tuple)):
                rng[k] = dict(rng.get(k, {}), min=v[0], max=v[1] if len(v) > 1 else None)
            else:
                rng[k] = dict(rng.get(k, {}), **v)
    return rng


def fmt_val(v, fmt='%.3g'):
    if v is None:
        return '-'
    if isinstance(v, str):
        return v
    if isinstance(v, float) and fmt:
        return (fmt % v) if '%s' not in fmt else str(v)
    return str(v)


def check(metrics, target, ranges, written=False):
    rows = []
    for name, fmt in ROWS:
        v = metrics.get(name)
        key = name + '_written' if written and name.startswith('palette') else name
        r = ranges.get(key, {})
        lo, hi, tol = r.get('min'), r.get('max'), r.get('tol')
        tv = target.get(name) if target else None
        gated = lo is not None or hi is not None or (tol is not None and tv is not None)
        note = ''
        if v is None:
            status = 'info' if name.startswith('palette') or not gated else 'n/a'
            if name == 'toothRms':
                note = 'too few flat pixels in sharp region'
            elif name.startswith('focus') or name in ('peakBlur', 'dofSpread'):
                note = 'too few edges to estimate blur'
        elif not gated or isinstance(v, str):
            status = 'info'
        else:
            status, side = 'PASS', None
            if lo is not None and v < lo:
                status, side, note = 'WARN', 'low', f'below {fmt_val(lo)}'
            elif hi is not None and v > hi:
                status, side, note = 'WARN', 'high', f'above {fmt_val(hi)}'
            elif tol is not None and isinstance(tv, (int, float)) and abs(v - tv) > tol:
                side = 'low' if v < tv else 'high'
                status = 'WARN'
                note = f'{"lower" if side == "low" else "higher"} than target by {fmt_val(abs(round(v - tv, 4)))} (tol {fmt_val(tol)})'
            hint = r.get(side) or r.get('hint') if side else ''
            if hint:
                note += ': ' + hint
        rows.append(dict(metric=name, value=v, min=lo, max=hi, tol=tol, target=tv, status=status, note=note, fmt=fmt))
    return rows


def measure_file(label, im, args, target_pal=None, written=False):
    a, orig = prepare(im, args.width)
    m, extra = measure_array(a, args.bands, args.k)
    pal_res = None
    if target_pal is not None:
        pal_res = palette_distance(extra['palette'], target_pal, args.de, written)
        m['paletteDE'], m['paletteWorst'] = pal_res['paletteDE'], pal_res['paletteWorst']
    else:
        m['paletteDE'] = m['paletteWorst'] = None
    return dict(
        file=label,
        size=list(orig),
        workSize=[a.shape[1], a.shape[0]],
        scale=round(a.shape[1] / orig[0], 3),
        metrics=m,
        blurBands=extra['blurBands'],
        edgeBandsPct=extra['edgeBandsPct'],
        focusRows=extra['focusRows'],
        palette=extra['palette'],
        paletteMatch=pal_res,
        borderArtifacts=extra.get('borderArtifacts', []),
    )


def print_table(res, rows, target_label):
    tgt = f'  target: {target_label}' if target_label else ''
    print(f'== {res["file"]}  {res["size"][0]}x{res["size"][1]} (measured at {res["workSize"][0]}x{res["workSize"][1]}){tgt}')
    line = '   %-17s %-9s %-14s %-9s %-6s %s'
    print((line % ('metric', 'value', 'gate', 'target' if target_label else '', 'status', 'note')).rstrip())
    for r in rows:
        if r['value'] is None and r['status'] == 'info':
            continue
        lo, hi = r['min'], r['max']
        gate = ('-' if lo is None and hi is None else f'>= {fmt_val(lo)}' if hi is None else
                f'<= {fmt_val(hi)}' if lo is None else f'{fmt_val(lo)} .. {fmt_val(hi)}')
        val = fmt_val(r['value'], r['fmt']) if r['value'] is not None else 'n/a'
        tv = fmt_val(r['target'], r['fmt']) if target_label and r['target'] is not None else ''
        print((line % (r['metric'], val, gate, tv, r['status'], r['note'])).rstrip())
    print('   blur per band, top->bottom: ' + ' '.join('--' if v is None else f'{v:.1f}' for v in res['blurBands']))
    print('   palette: ' + '  '.join(f'{c["hex"]} {round(c["share"] * 100)}%' for c in res['palette']))
    if res.get('borderArtifacts'):
        print('   border artifacts: ' + ', '.join(res['borderArtifacts']))
    n_pass = sum(r['status'] == 'PASS' for r in rows)
    warns = [r['metric'] for r in rows if r['status'] == 'WARN']
    w_str = f' ({", ".join(warns)})' if warns else ''
    print(f'   => {n_pass} PASS, {len(warns)} WARN{w_str}. Gates check technical floor/balance; inspect visually too.\n')


def print_compact(results, target_res):
    cols = ['file'] + COMPACT + ['WARN']
    data = []
    for res in ([target_res] if target_res else []) + results:
        m = res['metrics']
        name = res['file']
        row = [name if len(name) <= 28 else name[:12] + '..' + name[-14:]]
        for c in COMPACT:
            v = m.get(c)
            row.append('-' if v is None else (v if isinstance(v, str) else f'{v:.3g}'))
        row.append('target' if res is target_res else str(sum(r['status'] == 'WARN' for r in res['checks'])))
        data.append(row)
    w = [max(len(str(r[i])) for r in data + [cols]) for i in range(len(cols))]
    print('  '.join(str(c).ljust(w[i]) for i, c in enumerate(cols)))
    for r in data:
        print('  '.join(str(c).ljust(w[i]) for i, c in enumerate(r)))


def expand_inputs(paths, at):
    out = []
    for p in paths:
        if os.path.splitext(p)[1].lower() in VIDEO_EXT:
            for t in (at or '0').split(','):
                out.append((f'{os.path.basename(p)}@{t.strip()}s', video_frame(p, t.strip())))
        else:
            try:
                out.append((os.path.basename(p), Image.open(p)))
            except OSError as e:
                raise SystemExit(f'measure.py: cannot read {p}: {e}')
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0], epilog=__doc__.split('\n', 1)[1],
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('images', nargs='*', help='Stills (.png/.jpg/.webp) or videos (.mp4; see --at)')
    ap.add_argument('--target', help='Reference image for target comparison and palette distance')
    ap.add_argument('--palette', help='Written palette ("#rrggbb,..." or .json/.txt file)')
    ap.add_argument('--profile', default='noir',
                    choices=sorted(PROFILE_ALIASES),
                    help='Lighting profile (noir|cold|amber|raid|flat or full mood names, default: noir)')
    ap.add_argument('--ranges', help='JSON file overriding or extending profile gates')
    ap.add_argument('--dump-ranges', nargs='?', const='', metavar='PROFILE',
                    help='Print gates of a profile as JSON and exit')
    ap.add_argument('--at', help='Video timestamp(s) in seconds, comma-separated (default: 0)')
    ap.add_argument('--width', type=int, default=1600, help='Working measurement width (default: 1600)')
    ap.add_argument('--bands', type=int, default=10, help='Horizontal bands for blur profiling (default: 10)')
    ap.add_argument('--k', type=int, default=8, help='K-means palette clusters (default: 8)')
    ap.add_argument('--de', default='2000', choices=['2000', '76'], help='Color difference metric (default: 2000)')
    ap.add_argument('--json', help='Write JSON output to path ("-" = stdout)')
    ap.add_argument('--compact', action='store_true', help='One compact row per input')
    ap.add_argument('--strict', action='store_true', help='Exit 1 if any gated metric WARNs')
    args = ap.parse_args(argv)

    profile_key = PROFILE_ALIASES[args.profile]
    if args.dump_ranges is not None:
        dump_p = PROFILE_ALIASES.get(args.dump_ranges or args.profile, profile_key)
        print(json.dumps(load_ranges(dump_p, args.ranges), indent=2))
        return 0
    if not args.images:
        ap.error('give at least one image or video (or --dump-ranges)')

    ranges = load_ranges(profile_key, args.ranges)
    target_res = target_pal = target_label = None
    written = False
    if args.target:
        target_label = os.path.basename(args.target)
        target_res = measure_file(target_label, Image.open(args.target), args)
        target_pal = target_res['palette']
    elif args.palette:
        target_label = 'written palette'
        target_pal = palette_from_hexes(args.palette)
        written = True

    results = []
    for label, im in expand_inputs(args.images, args.at):
        res = measure_file(label, im, args, target_pal, written)
        res['profile'] = profile_key
        res['checks'] = check(res['metrics'], target_res['metrics'] if target_res else None, ranges, written)
        results.append(res)

    if args.json:
        payload = json.dumps(dict(profile=profile_key, target=target_res, results=results), indent=2)
        if args.json == '-':
            print(payload)
        else:
            os.makedirs(os.path.dirname(os.path.abspath(args.json)), exist_ok=True)
            with open(args.json, 'w', encoding='utf-8') as fh:
                fh.write(payload + '\n')

    if args.json != '-':
        if args.compact:
            print_compact(results, target_res)
        else:
            for res in results:
                print_table(res, res['checks'], target_label)

    if args.strict and any(r['status'] == 'WARN' for res in results for r in res['checks']):
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
