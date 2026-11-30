#!/usr/bin/env python3
"""capture.py - Deterministic GPU WebCodecs / PNG capture, chaptered rendering, and documentary audio mastering for CaseFile v3.0.

Serves a CaseFile project folder, launches headless Chrome via Playwright, awaits `window.__casefile.ready`,
runs each requested still, timeline video shot, or chapter slice on the fixed deterministic clock, and produces
calibrated BT.709 H.264 / H.265 MP4s with optional -14 LUFS mastered multi-stem audio and burned subtitles.

    python scripts/capture.py <project folder> [shots ...]
                              [--page index.html] [--out frames] [--size 1600x900] [--ss 1]
                              [--quality low|normal|high] [--codec h264|h265]
                              [--chapter CHAPTER_ID] [--stitch-chapters] [--stitch-out PATH]
                              [--safe all|meta|tiktok|shorts] [--hook __casefile]
                              [--audio] [--loop] [--lufs -14]
                              [--voiceover PATH] [--music PATH] [--music-fade SEC]
                              [--subtitles PATH] [--burn-subtitles] [--export-stems DIR]
                              [--png-frames] [--verify-frames N]

--size: WxH, ratio (9:16 = 1080x1920), or format preset:
    1080p 1920x1080 | 720p 1280x720 | 1440p 2560x1440 | 4k 3840x2160 |
    reel / story / tiktok / shorts / vertical 1080x1920 | reel-hd 1440x2560 |
    feed / portrait 1080x1350 (4:5) | grid 1080x1440 (3:4) | square 1080x1080 |
    ultrawide 2560x1080 | flat 1998x1080 | scope 2048x858

--quality / --codec (defaults read from case.json meta when omitted, else normal / h264):
    h264 (libx264, High, BT.709): low (CRF 28, 3M max) | normal (CRF 23, 5.5M max, ~15-25 MB/35s) | high (CRF 18, 16M max)
    h265 / hevc (libx265, hvc1, BT.709): low (CRF 31) | normal (CRF 26) | high (CRF 20)

--chapter / --stitch-chapters (long-form chaptered workflow):
    --chapter ID              Read chapters[] from case.json and capture that chapter's [start, end] slice
                              with exact frame count, audio window, and optional chapter mood override
    --stitch-chapters         Concatenate rendered chapter MP4s (from case.json chapters[] or positional paths)
                              into a single faststart MP4 via FFmpeg concat demuxer

Shots (default: overview, or chapter slice when --chapter is passed):
    overview                  restart(); step(3.2)
    empty                     restart(); step(0): clean opening board before pins
    climax                    seek to the final shot's heroTime
    test                      ?test diagnostic page
    key                       ?diag=key: overhead spotlight key alone
    mood=NAME                 ?mood=NAME (noir-tungsten|cold-case|amber-archive|night-raid)
    time=SEC[,FPS]            deterministic seek to SEC at FPS (default 30)
    timeline[=SEC[,FPS[,FROM]]]  record SEC seconds at FPS (default 30) from FROM (default 0);
                              when SEC is omitted, reads duration from case.json / hook
Prefix any shot with NAME: to override its output filename (e.g. final:timeline=45,30).
"""

import argparse
import base64
import functools
import http.server
import json
import math
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import wave
from pathlib import Path

FORMATS = {
    '720p': (1280, 720), '1080p': (1920, 1080), '1440p': (2560, 1440), '4k': (3840, 2160), 'uhd': (3840, 2160),
    'vertical': (1080, 1920), 'reel': (1080, 1920), 'reels': (1080, 1920), 'story': (1080, 1920),
    'tiktok': (1080, 1920), 'shorts': (1080, 1920), 'reel-hd': (1440, 2560),
    'feed': (1080, 1350), 'portrait': (1080, 1350), 'grid': (1080, 1440),
    'square': (1080, 1080), 'ultrawide': (2560, 1080), 'flat': (1998, 1080), 'scope': (2048, 858),
}

CAL = [
    (20, 20, 20), (128, 128, 128), (235, 235, 235), (200, 40, 40),
    (40, 180, 60), (50, 60, 200), (230, 200, 60), (60, 200, 200),
]
MAX_CHUNK = 64 << 20

VIDEO_ENCODE_PRESETS = {
    'h264': {
        'low': [
            '-c:v', 'libx264', '-profile:v', 'high', '-crf', '28',
            '-maxrate', '3000k', '-bufsize', '6000k', '-preset', 'fast', '-g', '60', '-bf', '2',
        ],
        'normal': [
            '-c:v', 'libx264', '-profile:v', 'high', '-crf', '23',
            '-maxrate', '5500k', '-bufsize', '11000k', '-preset', 'slow', '-g', '60', '-bf', '2',
        ],
        'high': [
            '-c:v', 'libx264', '-profile:v', 'high', '-crf', '18',
            '-maxrate', '16000k', '-bufsize', '32000k', '-preset', 'slow', '-g', '60', '-bf', '2',
        ],
    },
    'h265': {
        'low': [
            '-c:v', 'libx265', '-tag:v', 'hvc1', '-crf', '31', '-preset', 'fast',
            '-x265-params', 'keyint=60:min-keyint=60:scenecut=0',
        ],
        'normal': [
            '-c:v', 'libx265', '-tag:v', 'hvc1', '-crf', '26', '-preset', 'medium',
            '-x265-params', 'keyint=60:min-keyint=60:scenecut=0',
        ],
        'high': [
            '-c:v', 'libx265', '-tag:v', 'hvc1', '-crf', '20', '-preset', 'slow',
            '-x265-params', 'keyint=60:min-keyint=60:scenecut=0',
        ],
    },
}


def normalize_codec(codec_name):
    c = (codec_name or 'h264').strip().lower()
    if c in ('h265', 'hevc'):
        return 'h265'
    if c == 'h264':
        return 'h264'
    raise SystemExit(f'capture.py: unsupported --codec {codec_name!r} (use h264 or h265/hevc)')


def normalize_quality(quality_name):
    q = (quality_name or 'normal').strip().lower()
    if q in ('low', 'normal', 'high'):
        return q
    raise SystemExit(f'capture.py: unsupported --quality {quality_name!r} (use low, normal, or high)')


def parse_size(s):
    s = s.strip().lower()
    if s in FORMATS:
        return FORMATS[s]
    m = re.fullmatch(r'(\d+)x(\d+)', s)
    if m:
        return int(m[1]), int(m[2])
    m = re.fullmatch(r'([\d.]+):([\d.]+)', s)
    if m:
        a, b = float(m[1]), float(m[2])
        w, h = (1080 * a / b, 1080) if a >= b else (1080, 1080 * b / a)
        return int(round(w / 2)) * 2, int(round(h / 2)) * 2
    raise SystemExit(f'capture.py: --size {s!r}: use WxH, ratio like 9:16, or one of {", ".join(FORMATS)}')


def parse_fps(s, default=30):
    if s is None or s == '':
        return default
    try:
        v = float(s)
    except ValueError:
        raise SystemExit(f'capture.py: frame rate {s!r}: use a number such as 30, 24, 60 or 29.97')
    if not 1 <= v <= 240:
        raise SystemExit(f'capture.py: frame rate {s}: use 1-240')
    return int(v) if v == int(v) else v


def fps_arg(fps):
    for near, frac in ((23.976, '24000/1001'), (29.97, '30000/1001'), (59.94, '60000/1001')):
        if abs(fps - near) < 0.01:
            return frac
    return f'{fps:g}'


ASSETS_DIR = Path(__file__).resolve().parent.parent / 'assets'


def resolve_serve_root(project_root):
    resolved = Path(project_root).resolve()
    assets_resolved = ASSETS_DIR.resolve()
    try:
        rel = resolved.relative_to(assets_resolved)
        prefix = (rel.as_posix().rstrip('/') + '/') if str(rel) != '.' else ''
        return str(assets_resolved), prefix
    except ValueError:
        return str(resolved), ''


def serve(root, upload_state):
    lock = threading.Lock()
    token = secrets.token_hex(12)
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

        def do_POST(self):
            m = re.fullmatch(rf'/__cf_chunk/{token}/(\d+)', self.path)
            if not m:
                self.send_response(404)
                self.end_headers()
                return
            try:
                n = int(self.headers.get('Content-Length', '0'))
            except ValueError:
                n = -1
            if n < 0 or n > MAX_CHUNK:
                self.send_response(400)
                self.end_headers()
                return
            data = self.rfile.read(n) if n > 0 else b''
            with lock:
                fp, seq = upload_state.get('fp'), int(m[1])
                if fp is None or seq > upload_state.get('seq', 0):
                    self.send_response(409)
                    self.end_headers()
                    return
                if seq == upload_state.get('seq', 0):
                    fp.write(data)
                    upload_state['seq'] = seq + 1
            self.send_response(204)
            self.end_headers()

    class Server(http.server.ThreadingHTTPServer):
        request_queue_size = 128

    srv = Server(('127.0.0.1', 0), functools.partial(Handler, directory=serve_dir))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv.server_address[1], f'/__cf_chunk/{token}', url_prefix


def safe_replace(src, dst):
    try:
        os.replace(src, dst)
        return dst
    except PermissionError:
        stem, ext = os.path.splitext(dst)
        for i in range(1, 100):
            alt = f'{stem}_new{"" if i == 1 else i}{ext}'
            try:
                os.replace(src, alt)
                print(f'  note: {os.path.basename(dst)} is locked; wrote {os.path.basename(alt)} instead')
                return alt
            except PermissionError:
                continue
        raise


def resolve_chapter(case_data, chapter_id, default_dur=None):
    """Look up a chapter spec by id in case.json chapters[] and return (chapter_dict, start, sec)."""
    chapters = case_data.get('chapters', []) if isinstance(case_data, dict) else []
    if not chapters:
        raise SystemExit(f'capture.py: --chapter {chapter_id!r} requested, but case.json has no chapters[]')
    match = next((ch for ch in chapters if isinstance(ch, dict) and ch.get('id') == chapter_id), None)
    if match is None:
        avail = ', '.join(str(ch.get('id')) for ch in chapters if isinstance(ch, dict))
        raise SystemExit(f'capture.py: chapter {chapter_id!r} not found in case.json (available: {avail})')
    start = max(0.0, float(match.get('start', 0.0)))
    end = float(match.get('end', default_dur if default_dur is not None else start + 6.0))
    if end <= start:
        raise SystemExit(f'capture.py: chapter {chapter_id!r} has invalid range [{start}, {end}]')
    return match, start, round(end - start, 4)


def stitch_chapters(chapter_mp4s, out_mp4, quality='normal', codec='h264'):
    """Stitch ordered chapter MP4 files cleanly via FFmpeg concat demuxer (stream-copy first,
    with BT.709 re-encode fallback if stream parameters differ)."""
    exe = shutil.which('ffmpeg')
    if not exe:
        raise SystemExit('capture.py: --stitch-chapters requires ffmpeg on PATH')
    if not chapter_mp4s:
        raise SystemExit('capture.py: --stitch-chapters found no chapter MP4 files to stitch')
    missing = [p for p in chapter_mp4s if not os.path.isfile(p)]
    if missing:
        raise SystemExit('capture.py: missing chapter MP4(s) for stitching: ' + ', '.join(missing))

    os.makedirs(os.path.dirname(os.path.abspath(out_mp4)), exist_ok=True)
    tmp_dir = tempfile.mkdtemp(prefix='casefile_stitch_')
    tmp_out = out_mp4 + '.tmp.mp4'
    try:
        concat_list = os.path.join(tmp_dir, 'chapters.txt')
        lines = []
        for mp4 in chapter_mp4s:
            abs_p = os.path.abspath(mp4).replace('\\', '/').replace("'", "'\\''")
            lines.append(f"file '{abs_p}'")
        with open(concat_list, 'w', encoding='utf-8') as fh:
            fh.write('\n'.join(lines) + '\n')

        # Fast lossless stream-copy concat first
        cmd_copy = [
            exe, '-y', '-loglevel', 'error',
            '-f', 'concat', '-safe', '0', '-i', concat_list,
            '-c', 'copy', '-movflags', '+faststart', tmp_out,
        ]
        r = subprocess.run(cmd_copy, capture_output=True, text=True)
        if r.returncode != 0 or not os.path.isfile(tmp_out) or os.path.getsize(tmp_out) < 1024:
            # Fallback to uniform BT.709 re-encode when chapter streams differ
            codec_key = normalize_codec(codec)
            quality_key = normalize_quality(quality)
            enc_args = list(VIDEO_ENCODE_PRESETS[codec_key][quality_key])
            cmd_re = [
                exe, '-y', '-loglevel', 'error',
                '-f', 'concat', '-safe', '0', '-i', concat_list,
                *enc_args,
                '-pix_fmt', 'yuv420p',
                '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
                '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
                '-movflags', '+faststart', tmp_out,
            ]
            r2 = subprocess.run(cmd_re, capture_output=True, text=True)
            if r2.returncode != 0 or not os.path.isfile(tmp_out):
                raise SystemExit(f'capture.py: chapter stitch failed: {r2.stderr.strip()[-500:]}')

        return safe_replace(tmp_out, out_mp4)
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        if os.path.exists(tmp_out):
            try:
                os.remove(tmp_out)
            except OSError:
                pass


def plan(shot, default_duration=None):
    name = None
    if ':' in shot.split('=')[0]:
        name, shot = shot.split(':', 1)
    key, _, arg = shot.partition('=')
    if key == 'overview':
        return name or 'overview', '', 'restart(); step(3.2);', 'frame'
    if key == 'empty':
        return name or 'empty', '', 'restart(); step(0);', 'frame'
    if key == 'climax':
        js = (
            'const sh = shots ? shots() : []; '
            'const last = sh.length ? sh[sh.length - 1] : null; '
            'const t = last ? last.heroTime : 0; '
            'restart(); step(0); if (t > 0) seek(t, 60);'
        )
        return name or 'climax', '', js, 'frame'
    if key == 'test':
        return name or 'test', 'test', 'step(0);', 'frame'
    mid_js = (
        'const sh = shots ? shots() : []; '
        'const pick = sh.length ? sh[Math.min(sh.length - 1, Math.floor(sh.length / 2))] : null; '
        'const t = pick ? pick.heroTime : 3.2; '
        'restart(); step(0); if (t > 0) seek(t, 60);'
    )
    if key == 'key':
        return name or 'key', 'diag=key', mid_js, 'frame'
    if key == 'mood':
        return name or f'mood-{arg}', f'mood={arg}', mid_js, 'frame'
    if key == 'time':
        p = arg.split(',')
        sec = float(p[0] or 0)
        fps = parse_fps(p[1] if len(p) > 1 else None)
        return name or f'time-{sec:g}', '', f'restart(); step(0); if ({sec} > 0) seek({sec}, {fps});', 'frame'
    if key == 'timeline':
        p = arg.split(',') if arg else []
        sec = float(p[0]) if (p and p[0]) else (float(default_duration) if default_duration else 6.0)
        fps = parse_fps(p[1] if len(p) > 1 else None)
        start = float(p[2]) if len(p) > 2 and p[2] else 0.0
        return name or 'timeline', '', (sec, fps, start), 'video'
    raise SystemExit(f'capture.py: unknown shot "{shot}" (see --help)')


def prep_wav(src, dst, start, sec, loop_audio=False):
    exe = shutil.which('ffmpeg')
    cmd = [exe, '-y', '-v', 'error']
    if loop_audio:
        cmd += ['-stream_loop', '-1']
    cmd += [
        '-ss', f'{max(0.0, start):.3f}', '-t', f'{sec:.3f}', '-i', src,
        '-af', f'apad=whole_dur={sec:.4f},atrim=0:{sec:.4f}',
        '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', dst,
    ]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode or not os.path.exists(dst) or os.path.getsize(dst) < 64:
        raise SystemExit(f'capture.py: could not read audio from {src}: {r.stderr.strip()[-300:] or "no audio in window"}')
    return dst


def wav_hygiene(path):
    with wave.open(path, 'rb') as wf:
        ch, sw, sr, n = wf.getnchannels(), wf.getsampwidth(), wf.getframerate(), wf.getnframes()
        raw = wf.readframes(n)
    dur = n / max(1, sr)
    quiet = {'duration': dur, 'sr': sr, 'ch': ch, 'peak_db': -120.0, 'rms_db': -120.0, 'tail_db': -120.0}
    if sw != 2 or not raw:
        return quiet
    to_db = lambda v: 20.0 * math.log10(max(v, 1e-6))
    try:
        import numpy as np
        x = np.frombuffer(raw, dtype='<i2').astype(np.float32) / 32768.0
        mono = x.reshape(-1, ch).mean(axis=1) if ch > 1 else x
        peak = float(np.max(np.abs(x))) if x.size else 0.0
        rms = float(np.sqrt(np.mean(x * x))) if x.size else 0.0
        tail_n = min(len(mono), max(1, int(sr * 0.25)))
        tail_rms = float(np.sqrt(np.mean(mono[-tail_n:] ** 2))) if tail_n else 0.0
        return {'duration': dur, 'sr': sr, 'ch': ch, 'peak_db': to_db(peak), 'rms_db': to_db(rms), 'tail_db': to_db(tail_rms)}
    except ImportError:
        return quiet


def format_srt_time(seconds):
    ms_total = max(0, round(seconds * 1000))
    h = ms_total // 3_600_000
    ms_total %= 3_600_000
    m = ms_total // 60_000
    ms_total %= 60_000
    s = ms_total // 1000
    ms = ms_total % 1000
    return f'{h:02d}:{m:02d}:{s:02d},{ms:03d}'


def escape_ffmpeg_filter_path(path):
    p = os.path.abspath(path).replace('\\', '/')
    p = re.sub(r'^([A-Za-z]):', r'\1\\:', p)
    p = p.replace("'", "\\'").replace('[', '\\[').replace(']', '\\]')
    return p


def build_audio_master(stems, sec, lufs, loop_music, music_fade, out_master_wav):
    """Mix voiceover, foley, music, and ambience with sidechain ducking, 2.5kHz presence carve,
    -1.5 dBTP alimiter, and EBU R128 loudnorm targeting `lufs` LUFS. Returns master_wav path or None."""
    exe = shutil.which('ffmpeg')
    active = {}
    for name in ('voiceover', 'foley', 'music', 'ambience'):
        p = stems.get(name)
        if p and os.path.isfile(p):
            h = wav_hygiene(p)
            print(f'  audio {name:9s}: peak {h["peak_db"]:6.1f} dBFS, rms {h["rms_db"]:6.1f} dBFS')
            if h['peak_db'] > -75.0:
                active[name] = (p, h)

    if not active:
        return None

    ordered_names = list(active.keys())
    idx_map = {name: i for i, name in enumerate(ordered_names)}
    inputs = [active[n][0] for n in ordered_names]

    has_vo = 'voiceover' in idx_map
    fade_d = min(max(0.15, music_fade), max(0.2, sec * 0.25))
    fade_in = min(0.6, max(0.1, sec * 0.08))

    graph_parts = []
    mix_labels = []

    if has_vo:
        vi = idx_map['voiceover']
        n_keys = int('music' in idx_map) + int('ambience' in idx_map)
        if n_keys > 0:
            splits = ''.join(f'[vok{k}]' for k in range(n_keys))
            graph_parts.append(f'[{vi}:a]highpass=f=75,volume=0dB,asplit={n_keys + 1}[vo_main]{splits}')
        else:
            graph_parts.append(f'[{vi}:a]highpass=f=75,volume=0dB[vo_main]')
        mix_labels.append('[vo_main]')

    key_cursor = 0
    if 'music' in idx_map:
        mi = idx_map['music']
        fade_expr = '' if loop_music else f',afade=t=in:st=0:d={fade_in:.3f},afade=t=out:st={max(0.0, sec - fade_d):.3f}:d={fade_d:.3f}'
        if has_vo:
            graph_parts.append(
                f'[{mi}:a]volume=-3dB{fade_expr},equalizer=f=2500:t=q:w=1.2:g=-3.0[m_eq];'
                f'[m_eq][vok{key_cursor}]sidechaincompress=threshold=0.025:ratio=4.5:attack=25:release=280:makeup=1[m_out]'
            )
            key_cursor += 1
        else:
            graph_parts.append(f'[{mi}:a]volume=0dB{fade_expr}[m_out]')
        mix_labels.append('[m_out]')

    if 'ambience' in idx_map:
        ai = idx_map['ambience']
        if has_vo:
            graph_parts.append(
                f'[{ai}:a]volume=-4dB[a_pre];'
                f'[a_pre][vok{key_cursor}]sidechaincompress=threshold=0.03:ratio=2.5:attack=40:release=320:makeup=1[a_out]'
            )
            key_cursor += 1
        else:
            graph_parts.append(f'[{ai}:a]anull[a_out]')
        mix_labels.append('[a_out]')

    if 'foley' in idx_map:
        fi = idx_map['foley']
        graph_parts.append(f'[{fi}:a]volume=0dB[f_out]')
        mix_labels.append('[f_out]')

    if len(mix_labels) > 1:
        graph_parts.append(f'{"".join(mix_labels)}amix=inputs={len(mix_labels)}:duration=longest:normalize=0[premix]')
    else:
        last = graph_parts[-1]
        b0 = last.rfind('[')
        graph_parts[-1] = last[:b0] + '[premix]'

    base_graph = ';'.join(graph_parts)

    cmd_in = []
    for f in inputs:
        cmd_in += ['-i', f]

    p1_filter = f'{base_graph};[premix]apad=whole_dur={sec:.4f},atrim=0:{sec:.4f},alimiter=limit=0.841:level=false:attack=5:release=50,loudnorm=I={lufs:.1f}:TP=-1.5:LRA=11:print_format=json[m1]'
    r1 = subprocess.run([exe, '-hide_banner', '-nostats', *cmd_in, '-filter_complex', p1_filter, '-map', '[m1]', '-f', 'null', '-'],
                        capture_output=True, text=True)

    ln_args = f'loudnorm=I={lufs:.1f}:TP=-1.5:LRA=11'
    m_json = re.search(r'\{\s*"input_i"\s*:.*?\}', r1.stderr, re.DOTALL)
    if m_json:
        try:
            st = json.loads(m_json.group(0))
            in_i = float(st.get('input_i', -99))
            if -65.0 < in_i < 0.0:
                ln_args = (
                    f'loudnorm=I={lufs:.1f}:TP=-1.5:LRA=11:linear=true'
                    f':measured_I={st["input_i"]}:measured_LRA={st["input_lra"]}'
                    f':measured_TP={st["input_tp"]}:measured_thresh={st["input_thresh"]}'
                    f':offset={st["target_offset"]}'
                )
        except Exception:
            pass

    p2_filter = (
        f'{base_graph};'
        f'[premix]apad=whole_dur={sec:.4f},atrim=0:{sec:.4f},'
        f'alimiter=limit=0.841:level=false:attack=5:release=50,{ln_args},'
        f'alimiter=limit=0.841:level=false:attack=3:release=40[aout]'
    )
    r2 = subprocess.run(
        [exe, '-y', '-v', 'error', *cmd_in, '-filter_complex', p2_filter, '-map', '[aout]',
         '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', out_master_wav],
        capture_output=True, text=True,
    )
    if r2.returncode != 0 or not os.path.isfile(out_master_wav):
        print(f'  audio warning: master mix failed ({r2.stderr.strip()[-300:]})', file=sys.stderr)
        return None
    mh = wav_hygiene(out_master_wav)
    print(f'  audio master   : target {lufs:.1f} LUFS / -1.5 dBTP, peak {mh["peak_db"]:.1f} dBFS, rms {mh["rms_db"]:.1f} dBFS')
    return out_master_wav


def probe_mp4(mp4):
    exe = shutil.which('ffprobe')
    if not exe or not os.path.exists(mp4):
        return None
    r = subprocess.run([
        exe, '-v', 'error',
        '-show_entries', 'format=duration,size',
        '-show_entries', 'stream=codec_type,codec_name,profile,width,height,r_frame_rate,pix_fmt,sample_rate,channels,nb_frames',
        '-of', 'json', mp4,
    ], capture_output=True, text=True)
    if r.returncode:
        return None
    try:
        info = json.loads(r.stdout)
        v = next((s for s in info.get('streams', []) if s.get('codec_type') == 'video'), None)
        au = next((s for s in info.get('streams', []) if s.get('codec_type') == 'audio'), None)
        fmt = info.get('format', {})
        return {'video': v, 'audio': au, 'duration': float(fmt.get('duration', 0)), 'size': int(fmt.get('size', 0))}
    except Exception:
        return None


def extract_verify_frames(mp4, out_dir, count, dur):
    exe = shutil.which('ffmpeg')
    if not exe or count <= 0 or dur <= 0:
        return []
    os.makedirs(out_dir, exist_ok=True)
    for old in os.listdir(out_dir):
        if re.fullmatch(r'v_\d+_[\d.]+s\.png', old):
            os.remove(os.path.join(out_dir, old))
    paths = []
    for i in range(count):
        t = dur * (0.08 + 0.84 * i / max(1, count - 1)) if count > 1 else dur * 0.5
        p = os.path.join(out_dir, f'v_{i + 1:02d}_{t:.2f}s.png')
        r = subprocess.run([exe, '-y', '-loglevel', 'error', '-ss', f'{t:.3f}', '-i', mp4, '-frames:v', '1', p],
                           capture_output=True, text=True)
        if r.returncode == 0 and os.path.exists(p):
            paths.append(p)
    return paths


def capture_webcodecs_calibration(pg, W, H, fps, preflight, cal_h264_path, upload_state, upload_url):
    """Encode a 1-frame throwaway calibration clip (cal.h264) in its own isolated VideoEncoder
    so RGB calibration patches can NEVER leak into real video frames."""
    with open(cal_h264_path, 'wb') as fp:
        upload_state['fp'], upload_state['seq'] = fp, 0
        try:
            res = pg.evaluate("""async ({ W, H, fps, cfg, qp, url, cal }) => {
              const frameUs = Math.round(1e6 / fps);
              let encErr = null;
              let pending = [], pendingBytes = 0, seq = 0;
              const flushBytes = async () => {
                if (!pending.length) return;
                const merged = new Uint8Array(pendingBytes);
                let off = 0;
                for (const c of pending) { merged.set(c, off); off += c.byteLength; }
                pending = []; pendingBytes = 0;
                for (let tries = 0; ; tries++) {
                  try {
                    const resp = await fetch(`${url}/${seq}`, { method: 'POST', body: merged });
                    if (resp.ok) break;
                    throw new Error('cal chunk upload failed: ' + resp.status);
                  } catch (e) {
                    if (tries >= 3) throw e;
                    await new Promise((r) => setTimeout(r, 200));
                  }
                }
                seq++;
              };
              const calEnc = new VideoEncoder({
                output: (chunk) => {
                  const buf = new Uint8Array(chunk.byteLength);
                  chunk.copyTo(buf);
                  pending.push(buf);
                  pendingBytes += buf.byteLength;
                },
                error: (e) => { encErr = String(e); },
              });
              calEnc.configure(cfg);
              const opts = qp != null ? { keyFrame: true, avc: { quantizer: qp } } : { keyFrame: true };
              const c = new OffscreenCanvas(W, H), g = c.getContext('2d');
              cal.forEach(([r, gg, b], i) => {
                g.fillStyle = `rgb(${r},${gg},${b})`;
                g.fillRect((i % 4) * W / 4, Math.floor(i / 4) * H / 2, W / 4 + 1, H / 2 + 1);
              });
              const vf = new VideoFrame(c, { timestamp: 0, duration: frameUs });
              calEnc.encode(vf, opts);
              vf.close();
              await calEnc.flush();
              calEnc.close();
              if (encErr) throw new Error(encErr);
              await flushBytes();
              return { ok: true };
            }""", {
                'W': W, 'H': H, 'fps': fps, 'cfg': preflight['cfg'],
                'qp': preflight['qp'], 'url': upload_url, 'cal': CAL,
            })
        finally:
            upload_state['fp'] = None
    return res


def capture_webcodecs(pg, hook, W, H, sec, fps, start, cal_h264_path, h264_path, upload_state, upload_url):
    preflight = pg.evaluate("""async ({ W, H, fps }) => {
      const cv = document.querySelector('canvas');
      if (!cv || typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return { ok: false, reason: 'no WebCodecs in browser' };
      if (cv.width !== W || cv.height !== H) return { ok: false, reason: `canvas is ${cv.width}x${cv.height}, not ${W}x${H}` };
      const r = cv.getBoundingClientRect();
      for (const el of document.body.querySelectorAll('*')) {
        if (el === cv || el.contains(cv) || ['SCRIPT', 'STYLE', 'LINK', 'META', 'TEMPLATE'].includes(el.tagName)) continue;
        const s = getComputedStyle(el);
        if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) continue;
        const b = el.getBoundingClientRect();
        if (b.width > 0 && b.height > 0 && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top)
          return { ok: false, reason: `HTML overlay drawn over canvas (<${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}>)` };
      }
      const base = { width: W, height: H, framerate: fps, avc: { format: 'annexb' } };
      const rate = Math.min(240_000_000, Math.max(40_000_000, Math.round(W * H * fps * 1.2)));
      const tries = [
        [{ bitrateMode: 'quantizer', hardwareAcceleration: 'prefer-hardware' }, 16],
        [{ bitrateMode: 'quantizer' }, 16],
        [{ bitrate: rate, bitrateMode: 'constant', hardwareAcceleration: 'prefer-hardware' }, null],
        [{ bitrate: rate }, null],
      ];
      for (const [extra, qp] of tries) for (const codec of ['avc1.640033', 'avc1.64002a', 'avc1.4d0033']) {
        try {
          const cfg = { codec, ...base, ...extra };
          const sup = await VideoEncoder.isConfigSupported(cfg);
          if (sup && sup.supported) return { ok: true, cfg, qp };
        } catch {}
      }
      return { ok: false, reason: 'no supported H.264 encoder config' };
    }""", {'W': W, 'H': H, 'fps': fps})
    if not preflight.get('ok'):
        return preflight

    cal_res = capture_webcodecs_calibration(pg, W, H, fps, preflight, cal_h264_path, upload_state, upload_url)
    if not cal_res.get('ok') or not os.path.exists(cal_h264_path) or os.path.getsize(cal_h264_path) == 0:
        return {'ok': False, 'reason': 'calibration encoder produced no output'}
    colour = detect_colour(cal_h264_path)
    if not colour or colour[2] > 10.0:
        return {'ok': False, 'reason': 'encoder color calibration failed'}

    t0 = time.perf_counter()
    with open(h264_path, 'wb') as fp:
        upload_state['fp'], upload_state['seq'] = fp, 0
        try:
            res = pg.evaluate("""async ({ hook, sec, fps, start, cfg, qp, url }) => {
              const P = window[hook];
              const cv = document.querySelector('canvas');
              const n = Math.max(1, Math.round(sec * fps));
              const gop = Math.max(1, Math.round(fps / 2)), frameUs = Math.round(1e6 / fps);
              let encErr = null;
              let pending = [], pendingBytes = 0, seq = 0;
              const flushBytes = async () => {
                if (!pending.length) return;
                const merged = new Uint8Array(pendingBytes);
                let off = 0;
                for (const c of pending) { merged.set(c, off); off += c.byteLength; }
                pending = []; pendingBytes = 0;
                for (let tries = 0; ; tries++) {
                  try {
                    const resp = await fetch(`${url}/${seq}`, { method: 'POST', body: merged });
                    if (resp.ok) break;
                    throw new Error('chunk upload failed: ' + resp.status);
                  } catch (e) {
                    if (tries >= 3) throw e;
                    await new Promise((r) => setTimeout(r, 200));
                  }
                }
                seq++;
              };
              const enc = new VideoEncoder({
                output: (chunk) => {
                  const buf = new Uint8Array(chunk.byteLength);
                  chunk.copyTo(buf);
                  pending.push(buf);
                  pendingBytes += buf.byteLength;
                },
                error: (e) => { encErr = String(e); },
              });
              enc.configure(cfg);
              const opts = (key) => (qp != null ? { keyFrame: key, avc: { quantizer: qp } } : { keyFrame: key });
              P.restart();
              P.step(0);
              if (start > 0) P.seek(start, fps);
              for (let i = 0; i < n; i++) {
                if (encErr) throw new Error(encErr);
                P.step(1 / fps, fps);
                const vf = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: frameUs });
                enc.encode(vf, opts((i % gop) === 0));
                vf.close();
                while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 1));
                if (pendingBytes >= 524288) await flushBytes();
              }
              await enc.flush();
              enc.close();
              if (encErr) throw new Error(encErr);
              await flushBytes();
              return { ok: true, frames: n };
            }""", {
                'hook': hook, 'sec': sec, 'fps': fps, 'start': start,
                'cfg': preflight['cfg'], 'qp': preflight['qp'], 'url': upload_url,
            })
        finally:
            upload_state['fp'] = None
    res['elapsed'] = time.perf_counter() - t0
    res['mode'] = 'quantizer' if preflight['qp'] is not None else 'bitrate'
    res['colour'] = colour
    return res


def detect_colour(h264_path):
    exe, best = shutil.which('ffmpeg'), None
    for rng in ('pc', 'tv'):
        for mat, tag in (('bt709', 'bt709'), ('bt601', 'smpte170m')):
            r = subprocess.run([
                exe, '-v', 'error', '-color_range', rng, '-colorspace', tag, '-f', 'h264', '-i', h264_path, '-vf',
                f'select=eq(n\\,0),scale=in_range={rng}:in_color_matrix={mat}:out_color_matrix=bt709:out_range=pc,format=rgb24,scale=32:16:flags=neighbor',
                '-frames:v', '1', '-f', 'rawvideo', '-',
            ], capture_output=True)
            px = r.stdout
            if r.returncode or len(px) < 32 * 16 * 3:
                continue
            err = 0.0
            for i, want in enumerate(CAL):
                o = (((i // 4) * 8 + 4) * 32 + (i % 4) * 8 + 4) * 3
                err += sum(abs(px[o + k] - want[k]) for k in range(3)) / 3
            err /= len(CAL)
            if best is None or err < best[2]:
                best = (rng, mat, err, tag)
    return best


def verify_no_cal_leak(mp4_path):
    """Post-encode sanity check ensuring frame 0 of the final MP4 does NOT contain the RGB calibration grid."""
    exe = shutil.which('ffmpeg')
    if not exe or not os.path.isfile(mp4_path):
        return True, None
    r = subprocess.run([
        exe, '-v', 'error', '-i', mp4_path,
        '-vf', 'scale=32:16:flags=neighbor,format=rgb24',
        '-frames:v', '1', '-f', 'rawvideo', '-',
    ], capture_output=True)
    px = r.stdout
    if r.returncode or len(px) < 32 * 16 * 3:
        return True, None
    err = 0.0
    matched_patches = 0
    for i, want in enumerate(CAL):
        o = (((i // 4) * 8 + 4) * 32 + (i % 4) * 8 + 4) * 3
        p_err = sum(abs(px[o + k] - want[k]) for k in range(3)) / 3.0
        err += p_err
        if p_err < 25.0:
            matched_patches += 1
    err /= len(CAL)
    if err < 28.0 or matched_patches >= 6:
        return False, f'RGB calibration patch grid detected on frame 0 (mean err {err:.1f}, matched {matched_patches}/8 patches)'
    return True, err


def encode_mp4(source, colour, fps, n, mp4, quality='normal', codec='h264', master_wav=None, srt_path=None):
    exe = shutil.which('ffmpeg')
    codec_key = normalize_codec(codec)
    quality_key = normalize_quality(quality)
    enc_args = list(VIDEO_ENCODE_PRESETS[codec_key][quality_key])

    cmd = [exe, '-y', '-loglevel', 'error']
    to709 = 'out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv'
    if colour:
        rng, mat, _, tag = colour
        cmd += ['-color_range', rng, '-colorspace', tag, '-r', fps_arg(fps), '-f', 'h264', '-i', source]
        vf_parts = [f'setpts=PTS-STARTPTS,scale=in_range={rng}:in_color_matrix={mat}:out_color_matrix=bt709:out_range=tv']
    else:
        cmd += ['-framerate', fps_arg(fps), '-i', os.path.join(source, 'f_%05d.png')]
        vf_parts = ['scale=out_color_matrix=bt709:out_range=tv']

    if srt_path and os.path.isfile(srt_path):
        esc = escape_ffmpeg_filter_path(srt_path)
        style = "FontName=CaseUI,FontSize=20,PrimaryColour=&H00ECE9E0,OutlineColour=&H000C1014,BackColour=&H880C1014,BorderStyle=4,Outline=1,Shadow=0,MarginV=36"
        vf_parts.append(f"subtitles='{esc}':force_style='{style}'")

    vf_parts.append(f'scale={to709}')
    vf = ','.join(vf_parts)

    audio_args = []
    if master_wav and os.path.isfile(master_wav):
        cmd += ['-i', master_wav]
        audio_args = ['-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest']

    tmp_mp4 = mp4 + '.tmp.mp4'
    cmd += [
        '-vf', vf, '-frames:v', str(n),
        *enc_args,
        '-pix_fmt', 'yuv420p',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
        *(audio_args or ['-map', '0:v:0', '-an']),
        '-movflags', '+faststart', tmp_mp4,
    ]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        print('  ffmpeg failed:', r.stderr[-800:], file=sys.stderr)
        if os.path.exists(tmp_mp4):
            os.remove(tmp_mp4)
        return None
    return safe_replace(tmp_mp4, mp4)


def _parse_srt_time(ts_str):
    h, m, rest = ts_str.strip().split(':')
    s, ms = rest.replace('.', ',').split(',')
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000.0


def slice_srt_window(srt_path, start_sec, dur_sec, tmp_dir):
    """Shift and filter an SRT file to [start_sec, start_sec + dur_sec] for chaptered burn-in."""
    if start_sec <= 1e-4:
        return srt_path
    text = open(srt_path, encoding='utf-8').read()
    blocks = [b.strip() for b in re.split(r'\r?\n\r?\n', text.strip()) if b.strip()]
    out_blocks = []
    end_sec = start_sec + dur_sec
    for blk in blocks:
        lines = blk.splitlines()
        if len(lines) < 3 or '-->' not in lines[1]:
            continue
        t0_s, t1_s = lines[1].split('-->', 1)
        t0 = _parse_srt_time(t0_s)
        t1 = _parse_srt_time(t1_s)
        if t1 <= start_sec or t0 >= end_sec:
            continue
        ns = max(0.0, t0 - start_sec)
        ne = min(dur_sec, t1 - start_sec)
        if ne <= ns + 0.02:
            continue
        idx = len(out_blocks) + 1
        body = '\n'.join(lines[2:])
        out_blocks.append(f'{idx}\n{format_srt_time(ns)} --> {format_srt_time(ne)}\n{body}\n')
    if not out_blocks:
        return None
    sliced_path = os.path.join(tmp_dir, 'chapter_sliced.srt')
    with open(sliced_path, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(out_blocks))
    return sliced_path


def resolve_srt_for_burn(root, case_data, sub_arg, tmp_dir, start_sec=0.0, dur_sec=None):
    src_srt = None
    if sub_arg:
        if not os.path.isfile(sub_arg):
            raise SystemExit(f'capture.py: --subtitles {sub_arg}: no such file')
        src_srt = sub_arg
    else:
        default_srt = os.path.join(root, 'subtitles.srt')
        if os.path.isfile(default_srt):
            src_srt = default_srt
        else:
            subs = case_data.get('subtitles', [])
            if subs:
                tmp_srt = os.path.join(tmp_dir, 'generated.srt')
                lines = []
                for idx, s in enumerate(subs, 1):
                    lines.append(f'{idx}\n{format_srt_time(float(s["start"]))} --> {format_srt_time(float(s["end"]))}\n{s["text"]}\n')
                with open(tmp_srt, 'w', encoding='utf-8') as fh:
                    fh.write('\n'.join(lines))
                src_srt = tmp_srt
    if src_srt and start_sec > 1e-4 and dur_sec:
        return slice_srt_window(src_srt, start_sec, dur_sec, tmp_dir)
    return src_srt


def main():
    try:
        sys.stdout.reconfigure(line_buffering=True)
    except Exception:
        pass
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0], epilog=__doc__.split('\n', 1)[1],
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('project')
    ap.add_argument('shots', nargs='*')
    ap.add_argument('--page', default='index.html')
    ap.add_argument('--out', default='frames')
    ap.add_argument('--size', default='1600x900')
    ap.add_argument('--ss', default='1')
    ap.add_argument('--quality', default=None, choices=['low', 'normal', 'high'],
                    help='Compression quality preset: low | normal | high (default: case.json meta.quality or normal)')
    ap.add_argument('--codec', default=None, choices=['h264', 'h265', 'hevc'],
                    help='Output video codec: h264 | h265 | hevc (default: case.json meta.codec or h264)')
    ap.add_argument('--chapter', default=None,
                    help='Capture a single chapter slice by ID from case.json chapters[]')
    ap.add_argument('--stitch-chapters', action='store_true',
                    help='Stitch rendered chapter MP4s into one combined MP4 via FFmpeg concat')
    ap.add_argument('--stitch-out', default=None,
                    help='Output filename/path for --stitch-chapters (default: <out>/<case_id>_full.mp4)')
    ap.add_argument('--safe', default=None, help='Outline safe area: all | meta | tiktok | shorts')
    ap.add_argument('--hook', default='__casefile', help='Global window hook name (default: __casefile)')
    ap.add_argument('--audio', action='store_true', help='Render audio stems via hook and mix into MP4')
    ap.add_argument('--loop', action='store_true', help='Do not fade music at the end (looping film)')
    ap.add_argument('--voiceover', default=None, help='External voiceover audio file (.wav/.mp3/.m4a)')
    ap.add_argument('--music', default=None, help='External music file (.mp3/.wav) with smooth fade + sidechain ducking')
    ap.add_argument('--music-fade', type=float, default=1.2, help='Music fade-in/out duration in seconds (default: 1.2)')
    ap.add_argument('--subtitles', default=None, help='Path to .srt subtitle file')
    ap.add_argument('--burn-subtitles', action='store_true', help='Burn subtitles into output MP4 via FFmpeg')
    ap.add_argument('--export-stems', default=None, help='Export voiceover/foley/music/ambience/master WAVs to DIR')
    ap.add_argument('--lufs', type=float, default=-14.0, help='Target integrated loudness in LUFS (default: -14)')
    ap.add_argument('--png-frames', action='store_true', help='Use lossless PNG screenshots instead of WebCodecs')
    ap.add_argument('--verify-frames', type=int, default=0, help='Extract N verification PNGs from each MP4')
    a = ap.parse_args()

    have_ffmpeg = bool(shutil.which('ffmpeg'))
    root = os.path.abspath(a.project)
    out = os.path.join(root, a.out) if not os.path.isabs(a.out) else a.out
    os.makedirs(out, exist_ok=True)
    case_json_path = os.path.join(root, 'case.json')
    case_data = json.loads(open(case_json_path, encoding='utf-8').read()) if os.path.isfile(case_json_path) else {}
    meta = case_data.get('meta', {}) if isinstance(case_data, dict) else {}
    default_dur = meta.get('duration')
    eff_quality = normalize_quality(a.quality or meta.get('quality') or 'normal')
    eff_codec = normalize_codec(a.codec or meta.get('codec') or 'h264')

    # Fast-path: --stitch-chapters does not need Playwright/Chrome
    if a.stitch_chapters:
        if a.shots:
            chapter_mp4s = [
                p if os.path.isabs(p) else (p if os.path.isfile(p) else os.path.join(out, p))
                for p in a.shots
            ]
        else:
            chapters = case_data.get('chapters', []) if isinstance(case_data, dict) else []
            if not chapters:
                raise SystemExit('capture.py: --stitch-chapters requires chapter MP4 paths or chapters[] in case.json')
            chapter_mp4s = [os.path.join(out, f'chapter_{ch["id"]}.mp4') for ch in chapters if isinstance(ch, dict) and ch.get('id')]

        case_slug = meta.get('id') or 'casefile'
        if a.stitch_out:
            stitch_target = a.stitch_out if os.path.isabs(a.stitch_out) else os.path.join(out, a.stitch_out)
        else:
            stitch_target = os.path.join(out, f'{case_slug}_full.mp4')

        written = stitch_chapters(chapter_mp4s, stitch_target, quality=eff_quality, codec=eff_codec)
        pr = probe_mp4(written)
        if not (pr and pr['video']):
            raise SystemExit(f'capture.py: stitched MP4 failed ffprobe: {written}')
        v, au = pr['video'], pr['audio']
        au_str = f' + {au["codec_name"]} {au["sample_rate"]} Hz {au["channels"]} ch' if au else ' (silent)'
        size_mb = pr['size'] / 1048576.0
        print(
            f'stitch: {len(chapter_mp4s)} chapter(s) -> {written} '
            f'[{v["codec_name"]} {v["width"]}x{v["height"]} {pr["duration"]:.2f}s{au_str}, {size_mb:.2f} MB]'
        )
        return

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise SystemExit('capture.py needs Playwright: pip install playwright')

    for label, f in (('--voiceover', a.voiceover), ('--music', a.music), ('--subtitles', a.subtitles)):
        if f and not os.path.isfile(f):
            raise SystemExit(f'capture.py: {label} {f}: no such file')

    chapter_spec = None
    chapter_query = ''
    planned_shots = list(a.shots)
    if a.chapter:
        ch, ch_start, ch_sec = resolve_chapter(case_data, a.chapter, default_dur=default_dur)
        ch_fps = parse_fps(str(meta.get('fps', 30)), default=30)
        chapter_spec = (ch, ch_start, ch_sec, ch_fps)
        if ch.get('mood'):
            chapter_query = f'mood={ch["mood"]}'
        if not planned_shots:
            planned_shots = [f'chapter_{a.chapter}:timeline={ch_sec:g},{ch_fps},{ch_start:g}']

    W, H = parse_size(a.size)
    if W % 2 or H % 2:
        print(f'note: {W}x{H} has an odd dimension; H.264 requires even dimensions for video')

    page, _, page_q = a.page.partition('?')
    page = page.lstrip('/')
    hook, hk = a.hook, f'window[{json.dumps(a.hook)}]'
    upload_state = {'fp': None}
    port, upload_url, url_prefix = serve(root, upload_state)
    failed = False

    with sync_playwright() as p:
        args = ['--enable-gpu', '--ignore-gpu-blocklist'] + (['--use-angle=d3d11'] if os.name == 'nt' else [])
        try:
            b = p.chromium.launch(channel='chrome', headless=True, args=args)
        except Exception:
            b = p.chromium.launch(headless=True, args=args)
        logs, errors = [], []
        pg, cur = None, None

        for shot in (planned_shots or ['overview']):
            name, query, js, kind = plan(shot, default_duration=default_dur)
            if chapter_spec and kind == 'video' and a.shots:
                _, ch_start, ch_sec, ch_fps = chapter_spec
                _, user_fps, _ = js
                js = (ch_sec, user_fps or ch_fps, ch_start)
            eff_query = '&'.join(t for t in (chapter_query, query) if t)
            q = '&'.join(t for t in (
                'capture', f'size={W}x{H}', f'ss={a.ss}' if a.ss != '1' else '',
                f'safe={a.safe}' if a.safe else '', page_q, eff_query,
            ) if t)
            if q != cur:
                if pg:
                    pg.close()
                pg = b.new_page(viewport={'width': W, 'height': H})
                pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
                pg.on('pageerror', lambda e: errors.append(str(e)))
                pg.on('crash', lambda *_: errors.append('the page crashed'))
                pg.on('response', lambda r: errors.append(f'HTTP {r.status} loading {r.url}') if r.status >= 400 and r.request.resource_type in ('script', 'document') else None)
                pg.on('requestfailed', lambda req: errors.append(f'request failed ({req.failure}) loading {req.url}') if req.resource_type in ('script', 'document') else None)
                pg.goto(f'http://127.0.0.1:{port}/{url_prefix}{page}?{q}')
                ready, e0 = False, len(errors)
                deadline = time.monotonic() + 300.0
                while time.monotonic() < deadline and len(errors) == e0:
                    try:
                        pg.wait_for_function(f'{hk} && {hk}.ready', timeout=300)
                        ready = True
                        break
                    except Exception:
                        pass
                if len(errors) > e0 or not ready:
                    print('the page failed while loading:' if len(errors) > e0 else f'timeout awaiting window.{hook}.ready')
                    for e in errors:
                        print('  PAGE ERROR', e)
                    for l in logs[:30]:
                        print('  ', l[:300])
                    raise SystemExit(1)
                cur = q
                insp = pg.evaluate(f'{hk}.inspect ? {hk}.inspect() : null')
                pstats = pg.evaluate(f'{hk}.printStats ? {hk}.printStats(5) : null')
                if insp:
                    cont = insp.get('continuity', {})
                    print(
                        f'[{q}] build {insp.get("buildMs", "?")} ms, mood={insp.get("mood")}, '
                        f'evidence={insp.get("evidenceCount")}, connections={insp.get("connectionCount")}, '
                        f'shots={insp.get("shotCount")}, continuity={"PASS" if cont.get("ok", True) else "WARN"}'
                    )
                    for iss in cont.get('issues', [])[:8]:
                        print(f'  continuity: {iss}')
                if pstats:
                    print(f'  prints: {pstats.get("prints")} ({pstats.get("printMs")} ms, {pstats.get("mpx")} Mpx)')

            if kind == 'video':
                sec, fps, start = js
                n = max(1, round(sec * fps))
                tmp_dir = tempfile.mkdtemp(prefix='casefile_cap_')
                cal_h264_path = os.path.join(tmp_dir, 'cal.h264')
                h264_path = os.path.join(tmp_dir, 'raw.h264')
                colour = None
                try:
                    why = (
                        '--png-frames' if a.png_frames
                        else '--safe draws over canvas' if a.safe
                        else '--ss above 1' if a.ss != '1'
                        else 'odd frame size' if (W % 2 or H % 2)
                        else 'ffmpeg missing' if not have_ffmpeg
                        else None
                    )
                    if why is None:
                        try:
                            wc = capture_webcodecs(
                                pg, hook, W, H, sec, fps, start,
                                cal_h264_path, h264_path, upload_state, upload_url,
                            )
                            if wc.get('ok') and os.path.exists(h264_path) and os.path.getsize(h264_path) > 0:
                                colour = wc.get('colour')
                                if colour and colour[2] <= 10.0:
                                    print(
                                        f'{name}: {n} frames via WebCodecs ({wc["mode"]}) in {wc["elapsed"]:.2f}s '
                                        f'({n / max(0.001, wc["elapsed"]):.0f} fps); '
                                        f'{"full" if colour[0] == "pc" else "limited"}-range {colour[1]} (cal err {colour[2]:.1f}, isolated cal.h264)'
                                    )
                                else:
                                    why = 'encoder color calibration failed'
                                    colour = None
                            else:
                                why = wc.get('reason', 'encoder produced no output')
                        except SystemExit:
                            raise
                        except Exception as e:
                            why = 'WebCodecs error: ' + str(e).strip().splitlines()[0][:140]
                    if why is not None and not a.png_frames:
                        print(f'{name}: using PNG frames instead of WebCodecs ({why})')

                    if not colour:
                        fdir = os.path.join(out, name)
                        os.makedirs(fdir, exist_ok=True)
                        for old in os.listdir(fdir):
                            if re.fullmatch(r'f_\d{5}\.png', old):
                                os.remove(os.path.join(fdir, old))
                        pg.evaluate(f'() => {{ const P = {hk}; P.restart(); P.step(0); if ({start} > 0) P.seek({start}, {fps}); }}')
                        for i in range(n):
                            pg.evaluate(f'() => {hk}.step({1 / fps}, {fps})')
                            pg.screenshot(path=os.path.join(fdir, f'f_{i:05d}.png'))

                    if not have_ffmpeg:
                        print(f'{name}: {n} frames at {fps:g} fps in {os.path.join(a.out, name)} (no ffmpeg: skipping MP4)')
                        continue

                    stems = {}
                    want_audio = a.audio or a.voiceover or a.music or a.export_stems
                    if want_audio:
                        vo_src = a.voiceover
                        if not vo_src and case_data.get('meta', {}).get('externalVoiceover'):
                            cand = os.path.join(root, case_data['meta']['externalVoiceover'])
                            if os.path.isfile(cand):
                                vo_src = cand
                        mus_src = a.music
                        if not mus_src and case_data.get('meta', {}).get('externalMusic'):
                            cand = os.path.join(root, case_data['meta']['externalMusic'])
                            if os.path.isfile(cand):
                                mus_src = cand

                        if vo_src:
                            stems['voiceover'] = prep_wav(vo_src, os.path.join(tmp_dir, 'voiceover.wav'), start, sec)
                        if mus_src:
                            stems['music'] = prep_wav(mus_src, os.path.join(tmp_dir, 'music.wav'), start, sec, loop_audio=True)

                        if a.audio or a.export_stems:
                            au_res = pg.evaluate(
                                f'async ([dur, from]) => {hk}.renderAudioStems ? await {hk}.renderAudioStems(dur, {{ from }}) : null',
                                [n / fps, start],
                            )
                            if au_res:
                                for b64_key, stem_name in (('foleyWavB64', 'foley'), ('musicWavB64', 'music'), ('ambienceWavB64', 'ambience')):
                                    if stem_name in stems or not au_res.get(b64_key):
                                        continue
                                    raw_p = os.path.join(tmp_dir, f'{stem_name}_raw.wav')
                                    with open(raw_p, 'wb') as wf:
                                        wf.write(base64.b64decode(au_res[b64_key]))
                                    stems[stem_name] = prep_wav(raw_p, os.path.join(tmp_dir, f'{stem_name}.wav'), 0.0, sec)

                    master_wav = None
                    if stems:
                        master_wav = build_audio_master(
                            stems, sec, a.lufs, a.loop, a.music_fade, os.path.join(tmp_dir, 'master.wav'),
                        )

                    if a.export_stems:
                        stem_dir = os.path.join(root, a.export_stems) if not os.path.isabs(a.export_stems) else a.export_stems
                        os.makedirs(stem_dir, exist_ok=True)
                        for sname in ('voiceover', 'foley', 'music', 'ambience'):
                            sp = stems.get(sname)
                            if sp and os.path.isfile(sp):
                                shutil.copy2(sp, os.path.join(stem_dir, f'{sname}.wav'))
                        if master_wav and os.path.isfile(master_wav):
                            shutil.copy2(master_wav, os.path.join(stem_dir, 'master.wav'))
                        print(f'  exported stems -> {stem_dir}')

                    burn_srt = (
                        resolve_srt_for_burn(root, case_data, a.subtitles, tmp_dir, start_sec=start, dur_sec=sec)
                        if a.burn_subtitles else None
                    )
                    mp4_target = os.path.join(out, name + '.mp4')
                    src = h264_path if colour else os.path.join(out, name)
                    written = encode_mp4(
                        src, colour, fps, n, mp4_target,
                        quality=eff_quality, codec=eff_codec,
                        master_wav=master_wav, srt_path=burn_srt,
                    )
                    if not written:
                        failed = True
                        continue

                    pr = probe_mp4(written)
                    if not (pr and pr['video']):
                        print(f'{name}: -> {written} (ffprobe failed)')
                        failed = True
                        continue
                    v, au = pr['video'], pr['audio']
                    au_str = f' + {au["codec_name"]} {au["sample_rate"]} Hz {au["channels"]} ch' if au else ' (silent)'
                    size_mb = pr['size'] / 1048576.0
                    mbps = (pr['size'] * 8.0) / max(0.001, pr['duration']) / 1_000_000.0
                    print(
                        f'{name}: -> {written} [{v["codec_name"]} ({eff_codec}/{eff_quality}) '
                        f'{v["width"]}x{v["height"]} {v["pix_fmt"]} {pr["duration"]:.2f}s{au_str}, '
                        f'{size_mb:.2f} MB @ {mbps:.2f} Mbps]'
                    )
                    got = int(v.get('nb_frames') or 0)
                    if got != n:
                        print(f'  ERROR: MP4 holds {got} frames, expected {n}', file=sys.stderr)
                        failed = True
                    if master_wav and not au:
                        print('  ERROR: mastered audio did not mux into MP4', file=sys.stderr)
                        failed = True
                    cal_ok, cal_info = verify_no_cal_leak(written)
                    if not cal_ok:
                        print(f'  ERROR: {cal_info}', file=sys.stderr)
                        failed = True
                    if a.verify_frames > 0:
                        vpaths = extract_verify_frames(written, os.path.join(out, f'{name}_verify'), a.verify_frames, pr['duration'])
                        print('  verify frames: ' + ', '.join(os.path.basename(vp) for vp in vpaths))
                finally:
                    shutil.rmtree(tmp_dir, ignore_errors=True)
                continue

            # Still frame shot
            pg.evaluate(f'(() => {{ const P = {hk}; with (P) {{ {js} }} }})()')
            ev_count = pg.evaluate(f'(() => {{ const P = {hk}; return P.evidence ? P.evidence().filter(e => e.visible).length : null; }})()')
            png_out = os.path.join(out, f'{name}.png')
            pg.screenshot(path=png_out)
            print(f'  -> {os.path.join(a.out, name + ".png")}' + (f' ({ev_count} visible evidence items)' if ev_count is not None else ''))

        b.close()

    noise = re.compile(r'X4000|willReadFrequently|favicon')
    shown = [l for l in logs if not noise.search(l)]
    for e in errors:
        print('PAGE ERROR', e, file=sys.stderr)
    for l in shown[:40]:
        print(l[:400], file=sys.stderr)
    if errors or failed:
        sys.exit(1)


if __name__ == '__main__':
    main()
