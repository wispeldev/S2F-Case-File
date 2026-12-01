#!/usr/bin/env python3
"""audition.py - Offline Voice & Music Audition Builder for S2F-Case-File.

Generates quick pre-render listening boards before Gate 3:
  - `--mode voices`: synthesizes short samples across EN/TR voices (edge-tts or Windows SAPI)
    and writes an offline `voice_audition.html` player page.
  - `--mode music`: generates 10-second clips comparing local/external BGM files (or optional
    Pixabay royalty-free search when PIXABAY_API_KEY is set) and writes `music_audition.html`.

Usage:
  python scripts/audition.py --mode voices --lang tr --out ./my-case/audition
  python scripts/audition.py --mode music --tracks ./bgm1.mp3 ./bgm2.mp3 --out ./my-case/audition
"""
from __future__ import annotations

import argparse
import html
import json
import os
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

DEFAULT_VOICES = {
    'en': [
        ('en-US-AndrewNeural', 'Andrew (Documentary Male)'),
        ('en-US-AriaNeural', 'Aria (Clear Narrative Female)'),
        ('en-GB-RyanNeural', 'Ryan (British Investigative)'),
    ],
    'tr': [
        ('tr-TR-AhmetNeural', 'Ahmet (Belgesel Erkek)'),
        ('tr-TR-EmelNeural', 'Emel (Anlatıcı Kadın)'),
    ],
}

SAMPLE_TEXT = {
    'en': '02:14 AM. Before the yard floodlights went dark, someone unlocked Switch Seven from the inside.',
    'tr': 'Saat 02:14. İstasyon ışıkları kesilmeden saniyeler önce yedinci makas içeriden açılmıştı.',
}


def build_audition_html(title: str, subtitle: str, items: list[dict], out_path: Path) -> None:
    cards = []
    for item in items:
        cards.append(
            f'<div class="card">'
            f'<div class="meta">{html.escape(item.get("tag", ""))}</div>'
            f'<h3>{html.escape(item["label"])}</h3>'
            f'<audio controls preload="metadata" src="{html.escape(item["file"])}"></audio>'
            f'</div>'
        )
    doc = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>{html.escape(title)}</title>
<style>
body{{margin:0;padding:32px;background:#0b0f14;color:#f4efe2;font-family:system-ui,sans-serif}}
h1{{margin:0 0 6px;font-size:24px}} p{{margin:0 0 24px;color:#b8b0a0;font-size:14px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}}
.card{{background:#131a22;border:1px solid rgba(244,239,226,.14);border-left:3px solid #a8161a;border-radius:6px;padding:16px}}
.meta{{font:600 11px monospace;color:#d6b98c;margin-bottom:6px;text-transform:uppercase}}
h3{{margin:0 0 12px;font-size:16px}} audio{{width:100%}}
</style></head><body>
<h1>{html.escape(title)}</h1><p>{html.escape(subtitle)}</p>
<div class="grid">{''.join(cards)}</div>
</body></html>"""
    out_path.write_text(doc, encoding='utf-8')


def run_voice_audition(lang: str, text: str, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    items = []
    used_edge = False
    try:
        import asyncio
        import edge_tts  # type: ignore

        async def _gen():
            for idx, (vid, label) in enumerate(DEFAULT_VOICES.get(lang, DEFAULT_VOICES['en']), 1):
                mp3 = out_dir / f'voice_{idx:02d}_{vid}.mp3'
                await edge_tts.Communicate(text, vid).save(str(mp3))
                items.append({'label': label, 'tag': vid, 'file': mp3.name})

        asyncio.run(_gen())
        used_edge = True
    except Exception:
        pass

    if not used_edge and os.name == 'nt':
        wav = out_dir / 'voice_01_sapi_default.wav'
        ps = (
            "Add-Type -AssemblyName System.Speech; "
            "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
            f"$s.SetOutputToWaveFile('{str(wav)}'); "
            f"$s.Speak('{text.replace(chr(39), chr(39)*2)}'); $s.Dispose()"
        )
        subprocess.run(['powershell', '-NoProfile', '-Command', ps], check=False, capture_output=True)
        if wav.is_file():
            items.append({'label': 'Windows SAPI Default Voice', 'tag': 'sapi', 'file': wav.name})

    html_path = out_dir / 'voice_audition.html'
    build_audition_html(
        'S2F-Case-File — Voice Audition',
        f'Sample line ({lang}): "{text}"',
        items,
        html_path,
    )
    return html_path


def run_music_audition(tracks: list[str], query: str | None, out_dir: Path, clip_sec: float = 10.0) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    ffmpeg = shutil.which('ffmpeg')
    items = []

    if query and os.environ.get('PIXABAY_API_KEY'):
        url = (
            'https://pixabay.com/api/music/?'
            + urllib.parse.urlencode({'key': os.environ['PIXABAY_API_KEY'], 'q': query, 'per_page': 3})
        )
        try:
            with urllib.request.urlopen(url, timeout=15) as resp:
                data = json.loads(resp.read().decode('utf-8'))
            for idx, hit in enumerate(data.get('hits', [])[:3], 1):
                audio_url = hit.get('audio') or hit.get('previewURL')
                if not audio_url:
                    continue
                dst = out_dir / f'pixabay_{idx:02d}.mp3'
                urllib.request.urlretrieve(audio_url, dst)
                tracks.append(str(dst))
        except Exception as exc:
            print(f'  warning: Pixabay fetch failed ({exc})', file=sys.stderr)

    for idx, src_str in enumerate(tracks, 1):
        src = Path(src_str)
        if not src.is_file():
            continue
        dst = out_dir / f'bgm_{idx:02d}_{src.stem}.mp3'
        if ffmpeg:
            subprocess.run(
                [ffmpeg, '-y', '-v', 'error', '-i', str(src), '-t', f'{clip_sec:.1f}', '-af', f'afade=t=out:st={max(0.5, clip_sec - 1.2):.1f}:d=1.2', '-c:a', 'libmp3lame', '-b:a', '160k', str(dst)],
                check=False,
            )
        else:
            shutil.copy2(src, dst)
        if dst.is_file():
            items.append({'label': src.stem, 'tag': f'{clip_sec:.0f}s preview', 'file': dst.name})

    html_path = out_dir / 'music_audition.html'
    build_audition_html(
        'S2F-Case-File — Music Audition',
        f'{clip_sec:.0f}-second comparison previews prior to Gate 3 mastering.',
        items,
        html_path,
    )
    return html_path


def main() -> None:
    ap = argparse.ArgumentParser(description='Generate offline voice or music audition pages for S2F-Case-File.')
    ap.add_argument('--mode', choices=['voices', 'music'], required=True)
    ap.add_argument('--lang', choices=['en', 'tr'], default='en')
    ap.add_argument('--text', default=None, help='Custom sample narration sentence')
    ap.add_argument('--tracks', nargs='*', default=[], help='Local audio files (.mp3/.wav) to compare in music mode')
    ap.add_argument('--query', default=None, help='Optional Pixabay music search query (requires PIXABAY_API_KEY)')
    ap.add_argument('--sec', type=float, default=10.0, help='Music preview clip length in seconds')
    ap.add_argument('--out', required=True, help='Output directory for audition samples and HTML')
    args = ap.parse_args()

    out_dir = Path(args.out).resolve()
    if args.mode == 'voices':
        p = run_voice_audition(args.lang, args.text or SAMPLE_TEXT[args.lang], out_dir)
    else:
        p = run_music_audition(list(args.tracks), args.query, out_dir, args.sec)
    print(f'audition.py: wrote {p}')


if __name__ == '__main__':
    main()
