#!/usr/bin/env python3
"""extract_cutout.py - Chroma-key alpha-matting cutout extractor for S2F-Case-File physical props.

Turns any solid-background (magenta #FF00FF, green #00FF00, or auto-detected corner color)
AI-generated or photographed object into a crisp transparent-alpha PNG ready for `type: "cutout_prop"`
on the 3D investigation board — with spill suppression, soft anti-aliased edge feathering,
and tight bounding-box cropping.

Usage:
  python scripts/extract_cutout.py ./raw_key.png --out ./media/cache/key_cutout.png
  python scripts/extract_cutout.py ./raw_camera.jpg --key magenta --tolerance 72 --out ./camera.png
  python scripts/extract_cutout.py ./raw_badge.png --key auto --pad 16 --out ./badge.png
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


KEY_PRESETS = {
    'magenta': np.array([255.0, 0.0, 255.0], dtype=np.float32),
    'green': np.array([0.0, 255.0, 0.0], dtype=np.float32),
    'white': np.array([255.0, 255.0, 255.0], dtype=np.float32),
    'black': np.array([0.0, 0.0, 0.0], dtype=np.float32),
}


def detect_corner_key(rgb: np.ndarray) -> np.ndarray:
    h, w, _ = rgb.shape
    b = max(4, min(h, w) // 24)
    corners = np.concatenate([
        rgb[:b, :b].reshape(-1, 3),
        rgb[:b, -b:].reshape(-1, 3),
        rgb[-b:, :b].reshape(-1, 3),
        rgb[-b:, -b:].reshape(-1, 3),
    ], axis=0)
    return np.median(corners, axis=0).astype(np.float32)


def extract_cutout(
    src_path: Path,
    out_path: Path,
    key_mode: str = 'auto',
    tolerance: float = 68.0,
    softness: float = 28.0,
    pad: int = 12,
    max_dim: int = 1024,
) -> dict:
    im = Image.open(src_path).convert('RGBA')
    arr = np.asarray(im, dtype=np.float32)
    rgb = arr[:, :, :3]
    orig_alpha = arr[:, :, 3] / 255.0

    key_rgb = KEY_PRESETS[key_mode] if key_mode in KEY_PRESETS else detect_corner_key(rgb)

    # Euclidean RGB distance from key color
    diff = rgb - key_rgb[None, None, :]
    dist = np.sqrt(np.sum(diff * diff, axis=2))

    # Smooth alpha ramp across [tolerance, tolerance + softness]
    soft = max(1.0, float(softness))
    alpha = np.clip((dist - float(tolerance)) / soft, 0.0, 1.0) * orig_alpha

    # Spill suppression near keyed edges (pulls magenta/green fringe toward neutral luma)
    is_magenta = key_mode == 'magenta' or (key_rgb[0] > 180 and key_rgb[2] > 180 and key_rgb[1] < 90)
    is_green = key_mode == 'green' or (key_rgb[1] > 180 and key_rgb[0] < 90 and key_rgb[2] < 90)
    if is_magenta:
        excess = np.maximum(0.0, np.minimum(rgb[:, :, 0], rgb[:, :, 2]) - rgb[:, :, 1])
        edge_weight = np.clip(1.0 - (dist - tolerance) / (soft * 2.4), 0.0, 1.0)
        rgb[:, :, 0] = np.clip(rgb[:, :, 0] - excess * 0.65 * edge_weight, 0.0, 255.0)
        rgb[:, :, 2] = np.clip(rgb[:, :, 2] - excess * 0.65 * edge_weight, 0.0, 255.0)
    elif is_green:
        excess = np.maximum(0.0, rgb[:, :, 1] - np.maximum(rgb[:, :, 0], rgb[:, :, 2]))
        edge_weight = np.clip(1.0 - (dist - tolerance) / (soft * 2.4), 0.0, 1.0)
        rgb[:, :, 1] = np.clip(rgb[:, :, 1] - excess * 0.72 * edge_weight, 0.0, 255.0)

    # Slight alpha anti-aliasing pass
    alpha_img = Image.fromarray(np.clip(alpha * 255.0, 0, 255).astype(np.uint8), mode='L')
    alpha_img = alpha_img.filter(ImageFilter.GaussianBlur(radius=0.6))
    alpha_u8 = np.asarray(alpha_img, dtype=np.uint8)

    out_arr = np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), alpha_u8])
    out_im = Image.fromarray(out_arr, mode='RGBA')

    # Tight bounding-box crop with padding
    mask = alpha_u8 > 24
    ys, xs = np.nonzero(mask)
    if ys.size > 0 and xs.size > 0:
        x0 = max(0, int(xs.min()) - pad)
        y0 = max(0, int(ys.min()) - pad)
        x1 = min(out_im.width, int(xs.max()) + 1 + pad)
        y1 = min(out_im.height, int(ys.max()) + 1 + pad)
        out_im = out_im.crop((x0, y0, x1, y1))

    if max_dim > 0 and max(out_im.width, out_im.height) > max_dim:
        scale = max_dim / float(max(out_im.width, out_im.height))
        out_im = out_im.resize(
            (max(1, round(out_im.width * scale)), max(1, round(out_im.height * scale))),
            Image.Resampling.LANCZOS,
        )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_im.save(out_path, format='PNG', optimize=True)
    fg_ratio = float(np.mean(np.asarray(out_im)[:, :, 3] > 24))
    return {
        'out': str(out_path),
        'width': out_im.width,
        'height': out_im.height,
        'keyRgb': [round(float(v), 1) for v in key_rgb],
        'foregroundPct': round(fg_ratio * 100.0, 1),
    }


def main() -> None:
    ap = argparse.ArgumentParser(description='Extract transparent cutout PNG props for S2F-Case-File.')
    ap.add_argument('input', help='Source image path (.png/.jpg/.webp)')
    ap.add_argument('--out', required=True, help='Destination transparent PNG path')
    ap.add_argument('--key', choices=['auto', 'magenta', 'green', 'white', 'black'], default='auto')
    ap.add_argument('--tolerance', type=float, default=68.0, help='RGB distance threshold for keying')
    ap.add_argument('--softness', type=float, default=28.0, help='Edge transition feather width')
    ap.add_argument('--pad', type=int, default=12, help='Padding pixels around cropped cutout')
    ap.add_argument('--max-dim', type=int, default=1024, help='Max output width/height in pixels')
    args = ap.parse_args()

    info = extract_cutout(
        Path(args.input),
        Path(args.out),
        key_mode=args.key,
        tolerance=args.tolerance,
        softness=args.softness,
        pad=args.pad,
        max_dim=args.max_dim,
    )
    print(f"extract_cutout.py: {info['out']} ({info['width']}x{info['height']}, fg={info['foregroundPct']}%, key={info['keyRgb']})")


if __name__ == '__main__':
    main()
