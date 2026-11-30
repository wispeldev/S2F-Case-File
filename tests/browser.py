#!/usr/bin/env python3
"""End-to-end headless browser, capture, HEVC, storyboard, portrait-fill, v3 surfaces, portability, and audio mastering tests for CaseFile v3.0."""

import functools
import http.server
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import traceback
import wave
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SKILL_DIR = ROOT / 'skills' / 'casefile'
ASSETS_DIR = SKILL_DIR / 'assets'
SCRIPTS_DIR = SKILL_DIR / 'scripts'
TEMPLATE_DIR = ASSETS_DIR / 'templates' / 'board-3d'
EXAMPLE_DIR = ASSETS_DIR / 'examples' / 'north-line-407'

TEXT_EXTENSIONS = {
    '.js', '.mjs', '.cjs', '.py', '.json', '.md', '.html', '.css', '.srt', '.txt', '.yaml', '.yml', '.sh', '.ps1',
}
HARDCODED_PATH_RE = re.compile(
    r'(?:[A-Za-z]:[\\/]+Users[\\/]+[^"\'\s`]+|/Users/[A-Za-z0-9._-]+/|/home/[A-Za-z0-9._-]+/)',
    re.IGNORECASE,
)

PASSED = 0
FAILED = 0
METRICS_LOG: dict = {}


def run_test(name, fn):
    global PASSED, FAILED
    t0 = time.monotonic()
    try:
        fn()
        dt = time.monotonic() - t0
        PASSED += 1
        print(f'  PASS  {name} ({dt:.1f}s)')
    except Exception:
        dt = time.monotonic() - t0
        FAILED += 1
        print(f'  FAIL  {name} ({dt:.1f}s)')
        traceback.print_exc()


def run_cmd(cmd, cwd=None, check=True):
    r = subprocess.run(cmd, cwd=cwd or str(ROOT), capture_output=True, text=True)
    if check and r.returncode != 0:
        raise AssertionError(
            f'Command failed ({r.returncode}): {" ".join(cmd)}\nSTDOUT:\n{r.stdout}\nSTDERR:\n{r.stderr}'
        )
    return r


def serve_assets(virtual_files: dict[str, bytes] | None = None) -> tuple[http.server.ThreadingHTTPServer, int]:
    vfiles = virtual_files or {}

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_GET(self):
            clean = self.path.split('?', 1)[0]
            if clean in vfiles:
                payload = vfiles[clean]
                self.send_response(200)
                self.send_header('Content-Type', 'application/json; charset=utf-8')
                self.send_header('Content-Length', str(len(payload)))
                self.send_header('Cache-Control', 'no-store')
                self.end_headers()
                self.wfile.write(payload)
                return
            super().do_GET()

    class Server(http.server.ThreadingHTTPServer):
        request_queue_size = 128

    srv = Server(('127.0.0.1', 0), functools.partial(Handler, directory=str(ASSETS_DIR)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def wait_ready(pg, timeout_s: float = 120.0):
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        try:
            pg.wait_for_function('window.__casefile && window.__casefile.ready === true', timeout=500)
            return
        except Exception:
            pass
    raise TimeoutError('Timed out waiting for window.__casefile.ready === true')


def check_project_in_browser(rel_url: str, manifest: dict | None = None, check_reel_safe: bool = False):
    from playwright.sync_api import sync_playwright

    srv, port = serve_assets()
    try:
        with sync_playwright() as p:
            launch_args = ['--enable-gpu', '--ignore-gpu-blocklist'] + (['--use-angle=d3d11'] if os.name == 'nt' else [])
            try:
                browser = p.chromium.launch(channel='chrome', headless=True, args=launch_args)
            except Exception:
                browser = p.chromium.launch(headless=True, args=launch_args)

            # 1. Desktop 1280x720 load + font/network/console/continuity/Turkish Canvas2D checks
            pg = browser.new_page(viewport={'width': 1280, 'height': 720})
            console_errors = []
            page_errors = []
            net_errors = []
            font_urls = []

            pg.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
            pg.on('pageerror', lambda e: page_errors.append(str(e)))
            pg.on('requestfailed', lambda req: net_errors.append(f'FAILED {req.failure}: {req.url}'))

            def on_resp(r):
                if 'fonts/' in r.url or r.url.endswith('.ttf') or r.url.endswith('fonts.css'):
                    font_urls.append(r.url)
                if r.status >= 400:
                    net_errors.append(f'HTTP {r.status}: {r.url}')

            pg.on('response', on_resp)
            pg.goto(f'http://127.0.0.1:{port}/{rel_url}?capture&size=1280x720', wait_until='domcontentloaded', timeout=60000)
            wait_ready(pg)

            assert not console_errors, f'Console errors: {console_errors}'
            assert not page_errors, f'Page errors: {page_errors}'
            assert not net_errors, f'Network errors: {net_errors}'
            assert font_urls, 'Expected local font/CSS requests'
            for u in font_urls:
                assert u.startswith(f'http://127.0.0.1:{port}/'), f'Non-local font URL: {u}'

            # Verify local fonts loaded and Turkish glyphs render in Canvas 2D cleanly
            canvas_check = pg.evaluate("""async () => {
              await document.fonts.ready;
              const loadedFamilies = new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => f.family));
              const glyphs = 'ğĞşŞıİöÖüÜçÇ';
              const c = document.createElement('canvas');
              c.width = 96; c.height = 96;
              const ctx = c.getContext('2d');
              const draw = (fam, ch) => {
                ctx.clearRect(0, 0, 96, 96);
                ctx.fillStyle = '#ffffff';
                ctx.font = `48px "${fam}"`;
                ctx.textBaseline = 'top';
                ctx.fillText(ch, 16, 16);
                const d = ctx.getImageData(0, 0, 96, 96).data;
                let ink = 0;
                let hash = 2166136261;
                for (let i = 3; i < d.length; i += 4) {
                  if (d[i] > 16) ink++;
                  hash = Math.imul(hash ^ d[i], 16777619);
                }
                return { ink, hash: hash >>> 0 };
              };
              const results = {};
              for (const fam of ['CaseTypewriter', 'CaseNews', 'CaseHand', 'CaseUI']) {
                const tofu = draw(fam, '\\uffff');
                const seen = new Set();
                for (const ch of glyphs) {
                  const r = draw(fam, ch);
                  if (r.ink < 10) return { ok: false, reason: `${fam} empty for ${ch}` };
                  if (r.hash === tofu.hash) return { ok: false, reason: `${fam} tofu for ${ch}` };
                  if (seen.has(r.hash)) return { ok: false, reason: `${fam} collision for ${ch}` };
                  seen.add(r.hash);
                }
                results[fam] = seen.size;
              }
              return { ok: true, loaded: [...loadedFamilies], results };
            }""")
            assert canvas_check['ok'], f'Canvas 2D Turkish font check failed: {canvas_check}'

            insp = pg.evaluate('window.__casefile.inspect()')
            assert insp['continuity']['ok'] is True, f'Continuity issues: {insp["continuity"]}'
            pg.close()

            # 2. Optional 9:16 vertical safe-area projection check
            if check_reel_safe and manifest:
                pg_reel = browser.new_page(viewport={'width': 1080, 'height': 1920})
                pg_reel.goto(f'http://127.0.0.1:{port}/{rel_url}?capture&size=1080x1920', wait_until='domcontentloaded', timeout=60000)
                wait_ready(pg_reel)

                reel_insp = pg_reel.evaluate('window.__casefile.inspect()')
                assert reel_insp['continuity']['ok'] is True, f'9:16 continuity issues: {reel_insp["continuity"]}'

                ev_map = {e['id']: e for e in manifest.get('evidence', [])}
                shots_rt = pg_reel.evaluate('window.__casefile.shots()')
                shot_cfg = {s['id']: s for s in manifest.get('shots', [])}
                checked_focus = 0
                for sh in shots_rt:
                    sc = shot_cfg.get(sh['id'], {})
                    # Skip active mid-flip crane transition shots where board is rotating 180 deg
                    if sc.get('move') == 'board-flip-follow':
                        continue
                    fid = sc.get('focusEvidenceId')
                    if not fid or fid not in ev_map:
                        continue
                    ev = ev_map[fid]
                    z = ev.get('layer', 0) * 0.03
                    proj = pg_reel.evaluate(
                        '([t, x, y, z]) => { window.__casefile.seek(t, 60); return window.__casefile.projectPoint(x, y, z); }',
                        [sh['heroTime'], ev['pos'][0], ev['pos'][1], z],
                    )
                    assert proj['visible'], f'9:16 focal evidence {fid} not visible at t={sh["heroTime"]}: {proj}'
                    assert abs(proj['ndcX']) <= 0.90, f'9:16 focal evidence {fid} ndcX out of safe bounds: {proj}'
                    assert -0.35 <= proj['ndcY'] <= 0.80, f'9:16 focal evidence {fid} ndcY outside vertical safe window: {proj}'
                    checked_focus += 1
                assert checked_focus >= 1, 'Expected at least 1 focusEvidenceId shot checked in 9:16'
                pg_reel.close()

            browser.close()
    finally:
        srv.shutdown()


def test_template_board_3d():
    check_project_in_browser('templates/board-3d/index.html', check_reel_safe=False)


def test_north_line_browser_and_reel_safe():
    case_path = EXAMPLE_DIR / 'case.json'
    assert case_path.is_file(), f'Missing {case_path}'
    manifest = json.loads(case_path.read_text(encoding='utf-8'))
    check_project_in_browser('examples/north-line-407/index.html', manifest=manifest, check_reel_safe=True)


def test_captures_and_measure_strict():
    with tempfile.TemporaryDirectory(prefix='cf_b_cap_') as td:
        out = Path(td)
        shots = [
            'test:test',
            'key:key',
            'mood-noir-tungsten:mood=noir-tungsten',
            'mood-cold-case:mood=cold-case',
            'mood-amber-archive:mood=amber-archive',
            'mood-night-raid:mood=night-raid',
        ]
        run_cmd([
            sys.executable, str(SCRIPTS_DIR / 'capture.py'),
            str(EXAMPLE_DIR),
            *shots,
            '--size', '720p',
            '--out', str(out),
        ])

        checks = [
            ('test.png', 'flat'),
            ('key.png', 'noir'),
            ('mood-noir-tungsten.png', 'noir'),
            ('mood-cold-case.png', 'cold'),
            ('mood-amber-archive.png', 'amber'),
            ('mood-night-raid.png', 'raid'),
        ]
        for fname, prof in checks:
            fpath = out / fname
            assert fpath.is_file() and fpath.stat().st_size > 10_000, f'Missing/empty capture {fpath}'
            r = run_cmd([
                sys.executable, str(SCRIPTS_DIR / 'measure.py'),
                str(fpath), '--profile', prof, '--strict', '--json', '-',
            ])
            res = json.loads(r.stdout)['results'][0]
            warns = [c for c in res['checks'] if c['status'] == 'WARN']
            assert not warns, f'{fname} ({prof}) failed measure.py --strict: {warns}'
            bc = res['metrics'].get('borderClean', 0.0)
            assert bc >= 0.90, f'{fname} borderClean={bc} < 0.90 (artifacts={res.get("borderArtifacts")})'

        # Multi-format still captures (1080p, reel 9:16, square 1:1)
        for sz in ('1080p', 'reel', 'square'):
            fmt_out = out / f'fmt_{sz}'
            run_cmd([
                sys.executable, str(SCRIPTS_DIR / 'capture.py'),
                str(EXAMPLE_DIR), f'climax_{sz}:climax',
                '--size', sz, '--out', str(fmt_out),
            ])
            png = fmt_out / f'climax_{sz}.png'
            assert png.is_file() and png.stat().st_size > 10_000


def test_storyboard_generation():
    with tempfile.TemporaryDirectory(prefix='cf_b_sb_') as td:
        out = Path(td)
        run_cmd([
            sys.executable, str(SCRIPTS_DIR / 'storyboard.py'),
            str(EXAMPLE_DIR), '--out', str(out),
        ])
        for name in ('storyboard_sheet.png', 'storyboard.html', 'storyboard.md'):
            p = out / name
            assert p.is_file() and p.stat().st_size > 1000, f'Missing or empty {p}'


def make_stereo_wav(path: Path, dur_sec: float, fn):
    sr = 48000
    n = int(dur_sec * sr)
    t = np.arange(n, dtype=np.float32) / sr
    L, R = fn(t)
    stereo = np.stack([L, R], axis=1)
    pcm = np.clip(stereo * 32767.0, -32768, 32767).astype('<i2')
    with wave.open(str(path), 'wb') as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def inspect_mp4_and_lufs(
    mp4_path: Path,
    expected_frames: int,
    expected_w: int,
    expected_h: int,
    expected_codec: str = 'h264',
    max_size_mb: float | None = None,
    check_frame0_clean: bool = True,
):
    assert mp4_path.is_file(), f'Missing MP4: {mp4_path}'
    size_bytes = mp4_path.stat().st_size
    size_mb = size_bytes / (1024.0 * 1024.0)
    if max_size_mb is not None:
        assert size_mb <= max_size_mb, f'{mp4_path.name} is {size_mb:.2f} MB (> {max_size_mb:.1f} MB budget)'

    r = run_cmd([
        'ffprobe', '-v', 'error',
        '-show_entries', 'format=duration,size,bit_rate',
        '-show_entries', 'stream=codec_type,codec_name,codec_tag_string,width,height,pix_fmt,color_space,color_primaries,color_transfer,color_range,nb_frames,sample_rate,channels',
        '-of', 'json', str(mp4_path),
    ])
    info = json.loads(r.stdout)
    v = next(s for s in info['streams'] if s['codec_type'] == 'video')
    au = next(s for s in info['streams'] if s['codec_type'] == 'audio')
    assert v['codec_name'] == expected_codec, f'Expected codec {expected_codec}, got {v["codec_name"]}'
    if expected_codec == 'hevc':
        assert v.get('codec_tag_string') == 'hvc1', f'Expected hvc1 tag for HEVC, got {v.get("codec_tag_string")}'
    assert v['width'] == expected_w and v['height'] == expected_h, (
        f'Expected {expected_w}x{expected_h}, got {v["width"]}x{v["height"]}'
    )
    assert v['pix_fmt'] == 'yuv420p', f'Unexpected pix_fmt: {v["pix_fmt"]}'
    assert v.get('color_space') == 'bt709', f'Unexpected color_space: {v.get("color_space")}'
    assert v.get('color_primaries') == 'bt709', f'Unexpected color_primaries: {v.get("color_primaries")}'
    assert v.get('color_transfer') == 'bt709', f'Unexpected color_transfer: {v.get("color_transfer")}'
    assert int(v['nb_frames']) == expected_frames, f'Expected {expected_frames} frames, got {v["nb_frames"]}'
    assert au['codec_name'] == 'aac', f'Expected aac audio, got {au["codec_name"]}'
    assert int(au['sample_rate']) == 48000, f'Expected 48000 Hz audio, got {au["sample_rate"]}'
    assert int(au['channels']) == 2, f'Expected 2 audio channels, got {au["channels"]}'

    if check_frame0_clean:
        with tempfile.TemporaryDirectory(prefix='cf_f0_') as ftd:
            f0_png = Path(ftd) / 'frame0.png'
            run_cmd([
                'ffmpeg', '-v', 'error', '-y', '-i', str(mp4_path),
                '-vf', 'select=eq(n\\,0)', '-frames:v', '1', str(f0_png),
            ])
            assert f0_png.is_file() and f0_png.stat().st_size > 1000, f'Failed to extract frame 0 from {mp4_path}'
            rm = run_cmd([
                sys.executable, str(SCRIPTS_DIR / 'measure.py'),
                str(f0_png), '--profile', 'noir', '--json', '-',
            ])
            f0_res = json.loads(rm.stdout)['results'][0]
            bc = f0_res['metrics'].get('borderClean', 0.0)
            arts = f0_res.get('borderArtifacts', [])
            assert bc >= 0.90, f'{mp4_path.name} frame 0 failed borderClean ({bc} < 0.90, artifacts={arts})'
            assert 'rgb_cal_grid' not in arts, f'{mp4_path.name} frame 0 leaked RGB calibration grid!'

    ln = subprocess.run(
        ['ffmpeg', '-hide_banner', '-nostats', '-i', str(mp4_path), '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
        capture_output=True, text=True,
    )
    m = re.search(r'\{\s*"input_i"\s*:.*?\}', ln.stderr, re.DOTALL)
    assert m, f'loudnorm measurement failed: {ln.stderr[-400:]}'
    st = json.loads(m.group(0))
    lufs = float(st['input_i'])
    tp = float(st['input_tp'])
    assert -17.0 <= lufs <= -11.0, f'Audio LUFS out of expected -14 LUFS window: {lufs}'
    assert tp <= -0.2, f'Audio clipping risk: true peak {tp} dBTP'
    return {
        'size_mb': round(size_mb, 2),
        'frames': int(v['nb_frames']),
        'codec': v['codec_name'],
        'lufs': round(lufs, 2),
        'tp': round(tp, 2),
    }


def verify_wav_non_empty(path: Path):
    assert path.is_file() and path.stat().st_size > 44, f'Missing or empty stem: {path}'
    with wave.open(str(path), 'rb') as wf:
        assert wf.getnchannels() == 2
        assert wf.getsampwidth() == 2
        assert wf.getframerate() == 48000
        raw = wf.readframes(wf.getnframes())
    arr = np.frombuffer(raw, dtype='<i2').astype(np.float32) / 32768.0
    peak = float(np.max(np.abs(arr)))
    assert peak > 1e-4, f'Stem {path.name} is silent (peak={peak})'
    assert peak <= 1.0, f'Stem {path.name} clipped (peak={peak})'


def test_north_line_rendered_mp4s():
    manifest = json.loads((EXAMPLE_DIR / 'case.json').read_text(encoding='utf-8'))
    fps = int(manifest['meta'].get('fps', 30))
    dur = float(manifest['meta']['duration'])
    expected_frames = round(dur * fps)

    renders_dir = EXAMPLE_DIR / 'renders'
    mp4_1080p = renders_dir / 'north-line-407-1080p.mp4'
    mp4_reel = renders_dir / 'north-line-407-reel.mp4'

    m_1080p = inspect_mp4_and_lufs(
        mp4_1080p,
        expected_frames=expected_frames,
        expected_w=1920,
        expected_h=1080,
        expected_codec='h264',
        max_size_mb=30.0,
        check_frame0_clean=True,
    )
    m_reel = inspect_mp4_and_lufs(
        mp4_reel,
        expected_frames=expected_frames,
        expected_w=1080,
        expected_h=1920,
        expected_codec='h264',
        max_size_mb=30.0,
        check_frame0_clean=True,
    )
    METRICS_LOG['16:9'] = m_1080p
    METRICS_LOG['9:16'] = m_reel
    print(
        f'    16:9={m_1080p["size_mb"]:.2f} MB ({m_1080p["frames"]}f, {m_1080p["lufs"]:.2f} LUFS, {m_1080p["tp"]:.2f} dBTP) | '
        f'9:16={m_reel["size_mb"]:.2f} MB ({m_reel["frames"]}f, {m_reel["lufs"]:.2f} LUFS, {m_reel["tp"]:.2f} dBTP)'
    )


def test_capture_h265_hevc_low_audio():
    with tempfile.TemporaryDirectory(prefix='cf_b_hevc_') as td:
        out = Path(td)
        run_cmd([
            sys.executable, str(SCRIPTS_DIR / 'capture.py'),
            str(EXAMPLE_DIR), 'hevc_clip:timeline=3,30',
            '--size', '720p',
            '--codec', 'h265',
            '--quality', 'low',
            '--audio',
            '--out', str(out),
        ])
        m = inspect_mp4_and_lufs(
            out / 'hevc_clip.mp4',
            expected_frames=90,
            expected_w=1280,
            expected_h=720,
            expected_codec='hevc',
            max_size_mb=10.0,
            check_frame0_clean=True,
        )
        METRICS_LOG['h265'] = m
        print(f'    h265_low={m["size_mb"]:.2f} MB ({m["frames"]}f, codec={m["codec"]}, {m["lufs"]:.2f} LUFS, {m["tp"]:.2f} dBTP)')


def test_capture_audio_procedural_and_external_ducking():
    with tempfile.TemporaryDirectory(prefix='cf_b_av_') as td:
        tmp = Path(td)

        # 1. Procedural music + foley + ambience + stems export
        out1 = tmp / 'proc_out'
        stems1 = tmp / 'proc_stems'
        run_cmd([
            sys.executable, str(SCRIPTS_DIR / 'capture.py'),
            str(EXAMPLE_DIR), 'proc:timeline=4,30',
            '--size', '720p', '--quality', 'low', '--audio', '--export-stems', str(stems1), '--out', str(out1),
        ])
        m1 = inspect_mp4_and_lufs(out1 / 'proc.mp4', expected_frames=120, expected_w=1280, expected_h=720)
        for s in ('foley.wav', 'music.wav', 'ambience.wav', 'master.wav'):
            verify_wav_non_empty(stems1 / s)

        # 2. External WAV music + voiceover sidechain ducking + stems export
        ext_music = tmp / 'ext_music.wav'
        ext_vo = tmp / 'ext_vo.wav'
        make_stereo_wav(
            ext_music, 4.5,
            lambda t: (0.28 * np.sin(2 * np.pi * 110 * t), 0.28 * np.sin(2 * np.pi * 165 * t)),
        )
        make_stereo_wav(
            ext_vo, 4.5,
            lambda t: (
                np.where((t >= 0.8) & (t <= 2.6), 0.45 * np.sin(2 * np.pi * 240 * t), 0.0),
                np.where((t >= 0.8) & (t <= 2.6), 0.45 * np.sin(2 * np.pi * 240 * t), 0.0),
            ),
        )
        out2 = tmp / 'ext_out'
        stems2 = tmp / 'ext_stems'
        run_cmd([
            sys.executable, str(SCRIPTS_DIR / 'capture.py'),
            str(EXAMPLE_DIR), 'ext:timeline=4,30',
            '--size', '720p', '--quality', 'low', '--audio',
            '--music', str(ext_music),
            '--voiceover', str(ext_vo),
            '--export-stems', str(stems2),
            '--out', str(out2),
        ])
        m2 = inspect_mp4_and_lufs(out2 / 'ext.mp4', expected_frames=120, expected_w=1280, expected_h=720)
        for s in ('foley.wav', 'music.wav', 'ambience.wav', 'voiceover.wav', 'master.wav'):
            verify_wav_non_empty(stems2 / s)
        print(
            f'    audio metrics: proc=({m1["lufs"]:.2f} LUFS, {m1["tp"]:.2f} dBTP), '
            f'ext_duck=({m2["lufs"]:.2f} LUFS, {m2["tp"]:.2f} dBTP)'
        )


def test_portability_no_hardcoded_user_paths():
    offenders = []
    scanned = 0
    for p in sorted(SKILL_DIR.rglob('*')):
        if not p.is_file():
            continue
        if p.suffix.lower() not in TEXT_EXTENSIONS:
            continue
        if '__pycache__' in p.parts:
            continue
        scanned += 1
        try:
            text = p.read_text(encoding='utf-8', errors='replace')
        except OSError:
            continue
        for lineno, line in enumerate(text.splitlines(), 1):
            m = HARDCODED_PATH_RE.search(line)
            if m:
                rel = p.relative_to(ROOT).as_posix()
                offenders.append(f'{rel}:{lineno}: matched {m.group(0)!r}')
    assert scanned >= 20, f'Expected >=20 text files scanned in {SKILL_DIR}, got {scanned}'
    assert not offenders, f'Found {len(offenders)} hardcoded user paths in skills/casefile/:\n  ' + '\n  '.join(offenders[:20])
    print(f'    scanned {scanned} text files in skills/casefile/: 0 hardcoded user paths')


def test_north_line_reel_portrait_fill():
    """Sample a mid-film and wide frame from north-line-407-reel.mp4 to confirm 9:16 portrait-native
    viewport fill with healthy illumination (no >65% crushed dead black top/bottom bars)."""
    manifest = json.loads((EXAMPLE_DIR / 'case.json').read_text(encoding='utf-8'))
    dur = float(manifest['meta']['duration'])
    mp4_reel = EXAMPLE_DIR / 'renders' / 'north-line-407-reel.mp4'
    assert mp4_reel.is_file(), f'Missing reel MP4: {mp4_reel}'

    # Pick a genuine wide shot timestamp (pullback-reveal / establishing / panoramic-sweep) and mid-film timestamp
    shots = manifest.get('shots', [])
    wide_shot = next(
        (s for s in reversed(shots) if s.get('move') in ('pullback-reveal', 'panoramic-sweep', 'establishing')),
        None,
    )
    t_wide = (
        min(dur - 0.5, float(wide_shot['start']) + float(wide_shot['duration']) * 0.72)
        if wide_shot else max(1.0, dur * 0.88)
    )
    t_mid = max(1.0, min(dur - 1.0, dur * 0.5))

    samples = [('mid', round(t_mid, 2)), ('wide', round(t_wide, 2))]
    metrics_out = {}

    for label, ts in samples:
        r = subprocess.run(
            [
                'ffmpeg', '-v', 'error', '-ss', f'{ts:.3f}', '-i', str(mp4_reel),
                '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-',
            ],
            capture_output=True,
        )
        assert r.returncode == 0 and r.stdout, f'ffmpeg failed extracting {label} frame at {ts}s from {mp4_reel}'
        im = Image.open(io.BytesIO(r.stdout)).convert('RGB')
        w, h = im.size
        assert (w, h) == (1080, 1920), f'Expected 1080x1920 reel frame, got {w}x{h}'

        arr = np.asarray(im, dtype=np.float32) / 255.0
        luma = 0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]

        # Dead black void threshold (< 0.032 ~ 8/255) across full viewport and top 25% + bottom 25% bars
        crushed_thresh = 0.032
        full_crushed = float(np.mean(luma < crushed_thresh))
        tb_band = np.concatenate([luma[: h // 4, :], luma[3 * h // 4 :, :]], axis=0)
        tb_crushed = float(np.mean(tb_band < crushed_thresh))
        luma_p50 = float(np.percentile(luma, 50))
        luma_mean = float(np.mean(luma))
        active_row_frac = float(np.mean(np.mean(luma, axis=1) >= crushed_thresh))

        metrics_out[label] = {
            't': ts,
            'full_crushed_pct': round(full_crushed * 100.0, 1),
            'tb_crushed_pct': round(tb_crushed * 100.0, 1),
            'luma_p50': round(luma_p50, 3),
            'luma_mean': round(luma_mean, 3),
            'active_row_pct': round(active_row_frac * 100.0, 1),
        }

        assert tb_crushed <= 0.65, (
            f'9:16 {label} frame (t={ts}s) has >65% crushed dead black top/bottom bars: '
            f'tb_crushed={tb_crushed * 100:.1f}%, metrics={metrics_out[label]}'
        )
        assert full_crushed <= 0.65, (
            f'9:16 {label} frame (t={ts}s) has >65% crushed dead black viewport: '
            f'full_crushed={full_crushed * 100:.1f}%, metrics={metrics_out[label]}'
        )
        assert luma_p50 >= 0.03 and luma_mean >= 0.04, (
            f'9:16 {label} frame (t={ts}s) lacks healthy illumination: metrics={metrics_out[label]}'
        )
        assert active_row_frac >= 0.45, (
            f'9:16 {label} frame (t={ts}s) vertical board fill too narrow: '
            f'active_row_frac={active_row_frac * 100:.1f}%'
        )

    METRICS_LOG['reel_portrait_fill'] = metrics_out
    print(
        f'    reel portrait-fill: mid@{t_mid:.1f}s (tb_black={metrics_out["mid"]["tb_crushed_pct"]}%, '
        f'p50={metrics_out["mid"]["luma_p50"]}, rows={metrics_out["mid"]["active_row_pct"]}%) | '
        f'wide@{t_wide:.1f}s (tb_black={metrics_out["wide"]["tb_crushed_pct"]}%, '
        f'p50={metrics_out["wide"]["luma_p50"]}, rows={metrics_out["wide"]["active_row_pct"]}%)'
    )


def test_v3_board_surfaces_load_cleanly():
    """Verify v3 dark-felt and slate-board surfaces load cleanly in headless Chrome with 0 console/page/network errors."""
    from playwright.sync_api import sync_playwright

    def make_surface_manifest(surface_name: str) -> bytes:
        m = {
            'meta': {
                'id': f'surface-test-{surface_name}',
                'title': f'SURFACE TEST // {surface_name.upper()}',
                'subtitle': 'V3 SURFACE CHECK',
                'mood': 'cold-case' if surface_name == 'slate-board' else 'noir-tungsten',
                'musicProfile': 'noir-investigation',
                'quality': 'normal',
                'codec': 'h264',
                'duration': 6.0,
                'fps': 30,
                'aspect': '16:9',
                'narrationMode': 'silent',
                'roomTone': 'lamp_hum',
                'seed': 407,
            },
            'board': {
                'preset': 'standard',
                'surface': surface_name,
                'corkSeed': 42,
            },
            'evidence': [
                {
                    'id': 'ev_call',
                    'type': 'call_log',
                    'pos': [-2.6, 0.4],
                    'rotDeg': -2.0,
                    'size': [2.4, 2.8],
                    'layer': 0,
                    'pinColor': 'crimson',
                    'enterAt': 0.2,
                    'enterStyle': 'pin_slam',
                    'content': {
                        'header': 'TELECOM LOG',
                        'rows': [['02:14', 'VANCE -> HALE', 'CELL-407']],
                    },
                },
                {
                    'id': 'ev_bank',
                    'type': 'bank_statement',
                    'pos': [2.6, -0.3],
                    'rotDeg': 2.5,
                    'size': [2.5, 2.8],
                    'layer': 1,
                    'pinColor': 'brass',
                    'enterAt': 1.2,
                    'enterStyle': 'slide_in',
                    'content': {
                        'bank': 'NORTHERN TRUST',
                        'account': 'TR42 0006 1005',
                        'entries': [['14 NOV', 'WIRE OUT', '-$42,500']],
                    },
                },
            ],
            'connections': [
                {
                    'id': 'c_1',
                    'fromId': 'ev_call',
                    'toId': 'ev_bank',
                    'style': 'conflict',
                    'color': 'red',
                    'drawAt': 1.8,
                    'drawDur': 1.2,
                },
            ],
            'shots': [
                {
                    'id': 'sh_1',
                    'name': 'Establishing Surface',
                    'start': 0.0,
                    'duration': 6.0,
                    'move': 'establishing',
                    'focus': 'board',
                    'framing': 'wide',
                    'transition': 'smooth',
                },
            ],
            'titles': [],
            'audioCues': [],
            'subtitles': [],
            'mediaCache': {},
        }
        return json.dumps(m).encode('utf-8')

    vfiles = {
        '/__v3_surface_dark_felt.json': make_surface_manifest('dark-felt'),
        '/__v3_surface_slate_board.json': make_surface_manifest('slate-board'),
    }

    srv, port = serve_assets(virtual_files=vfiles)
    try:
        with sync_playwright() as p:
            launch_args = ['--enable-gpu', '--ignore-gpu-blocklist'] + (['--use-angle=d3d11'] if os.name == 'nt' else [])
            try:
                browser = p.chromium.launch(channel='chrome', headless=True, args=launch_args)
            except Exception:
                browser = p.chromium.launch(headless=True, args=launch_args)

            for surf, route in (
                ('dark-felt', '/__v3_surface_dark_felt.json'),
                ('slate-board', '/__v3_surface_slate_board.json'),
            ):
                pg = browser.new_page(viewport={'width': 1280, 'height': 720})
                console_errors = []
                page_errors = []
                net_errors = []
                pg.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
                pg.on('pageerror', lambda e: page_errors.append(str(e)))
                pg.on('requestfailed', lambda req: net_errors.append(f'FAILED {req.failure}: {req.url}'))
                pg.on('response', lambda r: net_errors.append(f'HTTP {r.status}: {r.url}') if r.status >= 400 else None)

                pg.goto(f'http://127.0.0.1:{port}/templates/board-3d/index.html?capture&size=1280x720&case={route}', wait_until='domcontentloaded', timeout=60000)
                wait_ready(pg)
                pg.evaluate('window.__casefile.seek(2.8, 30)')
                insp = pg.evaluate('window.__casefile.inspect()')

                assert not console_errors, f'Surface {surf} console errors: {console_errors}'
                assert not page_errors, f'Surface {surf} page errors: {page_errors}'
                assert not net_errors, f'Surface {surf} network errors: {net_errors}'
                assert insp['continuity']['ok'] is True, f'Surface {surf} continuity issues: {insp["continuity"]}'
                assert insp['evidenceCount'] == 2, f'Surface {surf} unexpected evidenceCount: {insp}'
                pg.close()

            browser.close()
    finally:
        srv.shutdown()


if __name__ == '__main__':
    t_start = time.monotonic()
    print('=== CaseFile v3.0 Browser & E2E Tests (tests/browser.py) ===')
    run_test('portability: 0 hardcoded user paths across skills/casefile/', test_portability_no_hardcoded_user_paths)
    run_test('templates/board-3d loads with 0 errors, local fonts & Turkish Canvas 2D', test_template_board_3d)
    run_test('v3 surfaces (dark-felt & slate-board) load cleanly with 0 console/page/network errors', test_v3_board_surfaces_load_cleanly)
    if EXAMPLE_DIR.is_dir() and (EXAMPLE_DIR / 'case.json').is_file():
        run_test('north-line-407 loads with 0 errors, continuity PASS & 9:16 safe projectPoint()', test_north_line_browser_and_reel_safe)
        run_test('north-line-407 v3 renders (1080p & reel): <=30MB, exact frames, clean frame 0 & audio', test_north_line_rendered_mp4s)
        run_test('north-line-407-reel.mp4 portrait-fill check (mid & wide frames, <=65% crushed black)', test_north_line_reel_portrait_fill)
        run_test('capture.py --codec h265 --quality low --audio produces clean HEVC MP4', test_capture_h265_hevc_low_audio)
        run_test('capture.py (?test, ?diag=key, 4 moods) passes measure.py --strict (borderClean>=0.90) + multi-format', test_captures_and_measure_strict)
        run_test('storyboard.py produces storyboard_sheet.png, storyboard.html, storyboard.md', test_storyboard_generation)
        run_test('capture.py --audio --export-stems (procedural + external music/VO ducking)', test_capture_audio_procedural_and_external_ducking)
    else:
        raise SystemExit('examples/north-line-407/case.json not ready yet')

    elapsed = time.monotonic() - t_start
    print(f'\nSummary: {PASSED} passed, {FAILED} failed (total {PASSED + FAILED}) in {elapsed:.1f}s')
    if METRICS_LOG:
        print(f'METRICS_JSON={json.dumps(METRICS_LOG)}')
    sys.exit(1 if FAILED else 0)
