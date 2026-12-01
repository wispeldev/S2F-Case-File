#!/usr/bin/env python3
"""Pipeline tests for CaseFile v3.0 fonts, ingest.py, narration.py, measure.py, ab_sheet.py, and capture.py CLI."""

import hashlib
import importlib.util
import json
import math
import os
import re
import subprocess
import sys
import tempfile
import traceback
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = ROOT / 'skills' / 'casefile' / 'scripts'
FONTS_DIR = ROOT / 'skills' / 'casefile' / 'assets' / 'fonts'

TURKISH_GLYPHS = 'ğĞşŞıİöÖüÜçÇ'
EXPECTED_FONTS = [
    'CaseHand.ttf',
    'CaseNews.ttf',
    'CaseNewsBold.ttf',
    'CaseTypewriter.ttf',
    'CaseUI.ttf',
    'CaseUIBold.ttf',
]

CAL_PATCHES = [
    (20, 20, 20), (128, 128, 128), (235, 235, 235), (200, 40, 40),
    (40, 180, 60), (50, 60, 200), (230, 200, 60), (60, 200, 200),
]

PASSED = 0
FAILED = 0


def run_test(name, fn):
    global PASSED, FAILED
    try:
        fn()
        PASSED += 1
        print(f'  PASS  {name}')
    except Exception:
        FAILED += 1
        print(f'  FAIL  {name}')
        traceback.print_exc()


def run_cmd(cmd, cwd=None, check=True):
    r = subprocess.run(cmd, cwd=cwd or str(ROOT), capture_output=True, text=True)
    if check and r.returncode != 0:
        raise AssertionError(
            f'Command failed ({r.returncode}): {" ".join(cmd)}\nSTDOUT:\n{r.stdout}\nSTDERR:\n{r.stderr}'
        )
    return r


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return 'sha256:' + h.hexdigest()


def render_glyph_bitmap(font: ImageFont.FreeTypeFont, ch: str) -> np.ndarray:
    im = Image.new('L', (96, 96), 0)
    d = ImageDraw.Draw(im)
    d.text((16, 12), ch, fill=255, font=font)
    return np.asarray(im, dtype=np.uint8)


def test_turkish_fonts():
    found = sorted(p.name for p in FONTS_DIR.glob('*.ttf'))
    assert found == sorted(EXPECTED_FONTS), f'Expected {EXPECTED_FONTS}, got {found}'

    for fname in EXPECTED_FONTS:
        fpath = FONTS_DIR / fname
        font = ImageFont.truetype(str(fpath), size=56)
        tofu = render_glyph_bitmap(font, '\uffff')
        bitmaps = {}
        for ch in TURKISH_GLYPHS:
            bm = render_glyph_bitmap(font, ch)
            ink = int((bm > 20).sum())
            assert ink > 15, f'{fname}: glyph {ch!r} rendered empty (ink={ink})'
            assert not np.array_equal(bm, tofu), f'{fname}: glyph {ch!r} matches .notdef/tofu'
            digest = hashlib.sha256(bm.tobytes()).hexdigest()
            assert digest not in bitmaps.values(), f'{fname}: glyph {ch!r} collides with another glyph'
            bitmaps[ch] = digest


def make_sine_wav(path: Path, dur_sec: float = 1.2, sr: int = 22050, freq: float = 330.0):
    n = int(dur_sec * sr)
    t = np.arange(n, dtype=np.float32) / sr
    samples = (np.sin(2.0 * math.pi * freq * t) * 0.45 * 32767.0).astype('<i2')
    with wave.open(str(path), 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(samples.tobytes())


def test_ingest_pipeline():
    with tempfile.TemporaryDirectory(prefix='cf_test_ingest_') as td:
        tmp = Path(td)
        src = tmp / 'raw'
        out = tmp / 'out'
        src.mkdir()

        # Synthetic JPG, PNG, UTF-8 Turkish TXT, WAV
        Image.new('RGB', (320, 240), (140, 110, 80)).save(src / 'depot_photo.jpg', format='JPEG')
        Image.new('RGBA', (240, 320), (220, 210, 190, 255)).save(src / 'evidence_scan.png', format='PNG')
        tr_text = 'Tanık ifadesi: 02:14 sıralarında Ğüzin Şahin ve İsmail Öztürk yük vagonunu gördü. Çıkış kapalıydı.'
        (src / 'witness_note.txt').write_text(tr_text, encoding='utf-8')
        make_sine_wav(src / 'dispatch_call.wav', dur_sec=0.8, sr=48000, freq=440.0)

        run_cmd([sys.executable, str(SCRIPTS_DIR / 'ingest.py'), str(src), '--out', str(out), '--normalize-audio'])

        manifest_path = out / 'evidence_manifest.json'
        assert manifest_path.is_file(), 'evidence_manifest.json missing'
        manifest = json.loads(manifest_path.read_text(encoding='utf-8'))

        assert manifest['summary']['total'] == 4, f'unexpected total: {manifest["summary"]}'
        assert manifest['summary']['image'] == 2
        assert manifest['summary']['text'] == 1
        assert manifest['summary']['audio'] == 1

        # Verify mediaCache hashes match actual disk files
        assert len(manifest['mediaCache']) == 3  # 2 images + 1 text
        for ev_id, entry in manifest['mediaCache'].items():
            f = out / entry['path']
            assert f.is_file(), f'missing cached media {f}'
            assert entry['hash'] == sha256_file(f), f'SHA-256 mismatch for {ev_id}'

        txt_item = next(it for it in manifest['items'] if it['category'] == 'text')
        assert 'Ğüzin Şahin' in txt_item['previewText']
        copied_txt = (out / txt_item['mediaPath']).read_text(encoding='utf-8')
        assert copied_txt == tr_text


def test_ingest_v3_intelligence_and_types():
    with tempfile.TemporaryDirectory(prefix='cf_test_ingest_v3_') as td:
        tmp = Path(td)
        src = tmp / 'raw_v3'
        out = tmp / 'out_v3'
        src.mkdir()

        # 1. Telecom call log CSV -> call_log
        (src / 'telecom_call_log.csv').write_text(
            'caller,callee,date,time,cell_tower,duration\n'
            'Elena Vance,Marcus Hale,1994-11-14,02:14,CELL-407,00:48\n'
            'Marcus Hale,Northern Rail Dispatch,1994-11-14,02:27,CELL-409,01:12\n',
            encoding='utf-8',
        )
        # 2. Bank statement TXT -> bank_statement
        (src / 'offshore_bank_statement.txt').write_text(
            'OFFSHORE LEDGER // 14 November 1994\n'
            'IBAN TR42 0006 1005 1978 6457 8413 26\n'
            'Wire transfer of $42,500 USD from Elena Vance to Harbor Logistics at 02:19.\n'
            'Balance after debit: $18,200 USD.\n',
            encoding='utf-8',
        )
        # 3. Chat printout TXT -> chat_printout
        (src / 'whatsapp_chat.txt').write_text(
            '[02:18] Marcus Hale: Meet me at Berth 4 before 15.11.1994.\n'
            '[02:20] Elena Vance: Switch key confirmed, cargo manifest cleared.\n',
            encoding='utf-8',
        )
        # 4. Contradiction note -> contradiction_card
        (src / 'alibi_contradiction.txt').write_text(
            'Alibi contradiction logged on 1994-11-14: Marcus Hale denied visiting Berth 4 despite CELL-407 ping.\n',
            encoding='utf-8',
        )
        # 5. ID card & route map images -> id_card, folded_route_map
        Image.new('RGB', (420, 260), (210, 205, 195)).save(src / 'suspect_id_card.png', format='PNG')
        Image.new('RGB', (640, 420), (195, 185, 160)).save(src / 'depot_route_map.png', format='PNG')
        # 6. Cassette audio -> audio_cassette
        make_sine_wav(src / 'dictaphone_cassette.wav', dur_sec=0.6, sr=48000, freq=380.0)

        run_cmd([sys.executable, str(SCRIPTS_DIR / 'ingest.py'), str(src), '--out', str(out)])

        manifest_path = out / 'evidence_manifest.json'
        assert manifest_path.is_file(), 'evidence_manifest.json missing'
        manifest = json.loads(manifest_path.read_text(encoding='utf-8'))

        by_rel = {it['relPath']: it for it in manifest['items']}
        assert by_rel['telecom_call_log.csv']['suggestedType'] == 'call_log'
        assert by_rel['offshore_bank_statement.txt']['suggestedType'] == 'bank_statement'
        assert by_rel['whatsapp_chat.txt']['suggestedType'] == 'chat_printout'
        assert by_rel['alibi_contradiction.txt']['suggestedType'] == 'contradiction_card'
        assert by_rel['suspect_id_card.png']['suggestedType'] == 'id_card'
        assert by_rel['depot_route_map.png']['suggestedType'] == 'folded_route_map'
        assert by_rel['dictaphone_cassette.wav']['suggestedType'] == 'audio_cassette'

        # Verify per-item extractedDates, extractedEntities, snippets, citation provenance
        bank = by_rel['offshore_bank_statement.txt']
        assert '14 November 1994' in bank['extractedDates'], f'missing date in {bank["extractedDates"]}'
        assert 'Elena Vance' in bank['extractedEntities'], f'missing entity in {bank["extractedEntities"]}'
        assert len(bank['snippets']) >= 1 and any('42,500' in s or 'Elena Vance' in s for s in bank['snippets'])
        for it in manifest['items']:
            cit = it.get('citation')
            assert isinstance(cit, dict), f'missing citation on {it["id"]}'
            assert cit.get('sourceFile') == it['relPath']
            assert cit.get('sha256') == it['sourceHash']
            assert isinstance(cit.get('ingestedAt'), str) and len(cit['ingestedAt']) >= 10

        call = by_rel['telecom_call_log.csv']
        assert '1994-11-14' in call['extractedDates']
        assert 'Marcus Hale' in call['extractedEntities']
        assert len(call['snippets']) >= 1

        chat = by_rel['whatsapp_chat.txt']
        assert '15.11.1994' in chat['extractedDates']
        assert 'Marcus Hale' in chat['extractedEntities']

        # Verify top-level discoveredEntities & timelineHints aggregation
        ent_map = {e['name']: e for e in manifest.get('discoveredEntities', [])}
        assert 'Elena Vance' in ent_map and ent_map['Elena Vance']['mentions'] >= 2
        assert 'Marcus Hale' in ent_map and ent_map['Marcus Hale']['mentions'] >= 2
        assert len(ent_map['Marcus Hale']['sources']) >= 2

        th = manifest.get('timelineHints', [])
        assert len(th) >= 3, f'expected >=3 timelineHints, got {th}'
        sort_keys = [t['sortKey'] for t in th]
        assert sort_keys == sorted(sort_keys), f'timelineHints not sorted by sortKey: {sort_keys}'
        assert any(t['sortKey'] == '1994-11-14' for t in th)
        assert any(t['sortKey'] == '1994-11-15' for t in th)
        assert manifest['summary']['discoveredEntities'] == len(manifest['discoveredEntities'])
        assert manifest['summary']['timelineHints'] == len(manifest['timelineHints'])


def make_narration_case(path: Path):
    manifest = {
        'meta': {
            'id': 'narration-test',
            'title': 'Narration Test',
            'subtitle': 'EN & TR',
            'mood': 'noir-tungsten',
            'musicProfile': 'noir-investigation',
            'quality': 'normal',
            'codec': 'h264',
            'duration': 10.0,
            'fps': 30,
            'aspect': '16:9',
            'narrationMode': 'silent',
            'roomTone': 'lamp_hum',
            'externalMusic': None,
            'externalVoiceover': None,
            'seed': 407,
        },
        'board': {'width': 16, 'height': 10, 'corkSeed': 42},
        'evidence': [
            {
                'id': 'ev_1',
                'type': 'polaroid',
                'pos': [0, 0],
                'rotDeg': 0,
                'size': [2.2, 2.5],
                'layer': 0,
                'pinColor': 'crimson',
                'enterAt': 0.5,
                'enterStyle': 'pin_slam',
                'highlightAt': 1.2,
                'highlightDur': 1.0,
                'content': {},
            }
        ],
        'connections': [],
        'shots': [
            {
                'id': 'sh_1',
                'name': 'Shot 1',
                'start': 0.0,
                'duration': 5.0,
                'move': 'establishing',
                'from': {'pos': [0, 0, 8], 'target': [0, 0, 0]},
                'to': {'pos': [0, 0, 6], 'target': [0, 0, 0]},
                'caption': 'First shot',
            },
            {
                'id': 'sh_2',
                'name': 'Shot 2',
                'start': 5.0,
                'duration': 5.0,
                'move': 'dolly-in',
                'from': {'pos': [0, 0, 6], 'target': [0, 0, 0]},
                'to': {'pos': [0, 0, 4], 'target': [0, 0, 0]},
                'caption': 'Second shot',
            },
        ],
        'titles': [{'id': 't1', 'start': 0.2, 'duration': 2.0, 'style': 'chapter', 'line1': 'TEST', 'line2': '', 'typewriter': False}],
        'audioCues': [{'t': 0.0, 'type': 'tension', 'value': 0.3, 'duration': 3.0}],
        'subtitles': [
            {'id': 'sub_1', 'start': 0.5, 'end': 3.5, 'text': 'Signal lost at Berth Four.', 'speaker': None, 'pauseBefore': 0.1, 'pauseAfter': 0.2},
            {'id': 'sub_2', 'start': 4.0, 'end': 7.5, 'text': 'Şüpheli Ğüzin Öztürk saat üçte görüldü.', 'speaker': None, 'pauseBefore': 0.1, 'pauseAfter': 0.2},
        ],
        'mediaCache': {},
    }
    path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding='utf-8')


def validate_srt(srt_path: Path):
    txt = srt_path.read_text(encoding='utf-8')
    blocks = [b.strip() for b in re.split(r'\r?\n\r?\n', txt.strip()) if b.strip()]
    assert len(blocks) >= 2, f'Expected >=2 SRT blocks, got {len(blocks)}'
    ts_re = re.compile(r'^\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}$')
    for idx, blk in enumerate(blocks, 1):
        lines = blk.splitlines()
        assert lines[0].strip() == str(idx), f'SRT index mismatch: {lines}'
        assert ts_re.match(lines[1].strip()), f'SRT timestamp invalid: {lines[1]}'
        assert len('\n'.join(lines[2:]).strip()) > 0
    return txt


def test_narration_modes():
    with tempfile.TemporaryDirectory(prefix='cf_test_narr_') as td:
        tmp = Path(td)

        # 1. Silent mode
        p_silent = tmp / 'silent_proj'
        p_silent.mkdir()
        make_narration_case(p_silent / 'case.json')
        run_cmd([sys.executable, str(SCRIPTS_DIR / 'narration.py'), str(p_silent), '--mode', 'silent'])
        srt_txt = validate_srt(p_silent / 'subtitles.srt')
        assert 'Ğüzin Öztürk' in srt_txt
        synced_silent = json.loads((p_silent / 'case.json').read_text(encoding='utf-8'))
        assert synced_silent['meta']['narrationMode'] == 'silent'
        assert (p_silent / 'word_timings.json').is_file(), 'silent mode must emit word_timings.json'

        # 2. TTS mode (EN + TR lines, Windows SAPI fallback)
        p_tts = tmp / 'tts_proj'
        p_tts.mkdir()
        make_narration_case(p_tts / 'case.json')
        run_cmd([sys.executable, str(SCRIPTS_DIR / 'narration.py'), str(p_tts), '--mode', 'tts', '--lang', 'auto'])
        vo_wav = p_tts / 'voiceover.wav'
        assert vo_wav.is_file()
        assert (p_tts / 'word_timings.json').is_file(), 'tts mode must emit word_timings.json'
        with wave.open(str(vo_wav), 'rb') as wf:
            assert wf.getnchannels() == 2
            assert wf.getsampwidth() == 2
            assert wf.getframerate() == 48000
            nframes = wf.getnframes()
            raw = wf.readframes(nframes)
        assert nframes > 48000, f'TTS voiceover too short: {nframes} frames'
        arr = np.frombuffer(raw, dtype='<i2')
        assert int(np.max(np.abs(arr))) > 300, 'TTS voiceover appears silent'
        validate_srt(p_tts / 'subtitles.srt')
        synced_tts = json.loads((p_tts / 'case.json').read_text(encoding='utf-8'))
        assert synced_tts['meta']['narrationMode'] == 'tts'
        assert synced_tts['meta']['externalVoiceover'] == 'voiceover.wav'
        assert synced_tts['shots'][-1]['start'] + synced_tts['shots'][-1]['duration'] <= synced_tts['meta']['duration'] + 0.05

        # 3. External mode (synthetic WAV)
        p_ext = tmp / 'ext_proj'
        p_ext.mkdir()
        make_narration_case(p_ext / 'case.json')
        ext_src = tmp / 'ext_vo.wav'
        make_sine_wav(ext_src, dur_sec=2.6, sr=22050, freq=260.0)
        run_cmd([sys.executable, str(SCRIPTS_DIR / 'narration.py'), str(p_ext), '--mode', 'external', '--external', str(ext_src)])
        vo_ext = p_ext / 'voiceover.wav'
        assert vo_ext.is_file()
        assert (p_ext / 'word_timings.json').is_file(), 'external mode must emit word_timings.json'
        with wave.open(str(vo_ext), 'rb') as wf:
            assert wf.getnchannels() == 2
            assert wf.getsampwidth() == 2
            assert wf.getframerate() == 48000
            assert abs(wf.getnframes() / 48000.0 - 2.6) < 0.1
        validate_srt(p_ext / 'subtitles.srt')
        synced_ext = json.loads((p_ext / 'case.json').read_text(encoding='utf-8'))
        assert synced_ext['meta']['narrationMode'] == 'external'
        assert synced_ext['meta']['externalVoiceover'] == 'voiceover.wav'


def test_narration_word_timings_and_word_triggers():
    with tempfile.TemporaryDirectory(prefix='cf_test_wt_') as td:
        proj = Path(td) / 'wt_proj'
        proj.mkdir()
        case_path = proj / 'case.json'
        make_narration_case(case_path)

        # Attach v3 wordTrigger locks to evidence, annotation, connection, and audioCue (EN + TR)
        manifest = json.loads(case_path.read_text(encoding='utf-8'))
        manifest['evidence'].append({
            'id': 'ev_2',
            'type': 'call_log',
            'pos': [3.0, 0.0],
            'rotDeg': 0,
            'size': [2.0, 2.4],
            'layer': 1,
            'pinColor': 'brass',
            'enterAt': 0.1,
            'enterStyle': 'pin_slam',
            'wordTrigger': {'beatId': 'sub_1', 'word': 'Berth', 'offsetSec': 0.05},
            'annotations': [
                {
                    'id': 'ann_wt',
                    'type': 'highlighter',
                    'shape': 'highlight',
                    'startAt': 0.2,
                    'duration': 0.8,
                    'wordTrigger': {'beatId': 'sub_1', 'word': 'Four'},
                }
            ],
            'content': {},
        })
        manifest['connections'].append({
            'id': 'conn_wt',
            'fromId': 'ev_1',
            'toId': 'ev_2',
            'color': 'red',
            'drawAt': 0.5,
            'drawDur': 1.2,
            'wordTrigger': {'beatId': 'sub_2', 'word': 'Ğüzin', 'offsetSec': 0.0},
        })
        manifest['audioCues'].append({
            't': 0.5,
            'type': 'reveal_hit',
            'value': 0.9,
            'duration': 1.0,
            'wordTrigger': {'beatId': 'sub_2', 'word': 'Öztürk', 'offsetSec': -0.02},
        })
        case_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding='utf-8')

        run_cmd([sys.executable, str(SCRIPTS_DIR / 'narration.py'), str(proj), '--mode', 'silent'])

        wt_path = proj / 'word_timings.json'
        assert wt_path.is_file(), 'word_timings.json was not emitted'
        wt = json.loads(wt_path.read_text(encoding='utf-8'))
        assert wt['version'] == 1
        words = wt['words']
        assert len(words) >= 10, f'expected >=10 word timing entries, got {len(words)}'
        for w in words:
            assert w['beatId'] in ('sub_1', 'sub_2')
            assert isinstance(w['word'], str) and len(w['word']) > 0
            assert isinstance(w['norm'], str) and len(w['norm']) > 0
            assert w['end'] > w['start']

        by_key = {(w['beatId'], w['norm']): w for w in words}
        assert ('sub_1', 'berth') in by_key, f'missing berth in {list(by_key)}'
        assert ('sub_1', 'four') in by_key
        assert ('sub_2', 'ğüzin') in by_key, f'missing Turkish word ğüzin in {list(by_key)}'
        assert ('sub_2', 'öztürk') in by_key

        synced = json.loads(case_path.read_text(encoding='utf-8'))
        ev2 = next(e for e in synced['evidence'] if e['id'] == 'ev_2')
        expected_ev2 = round(by_key[('sub_1', 'berth')]['start'] + 0.05, 3)
        assert abs(ev2['enterAt'] - expected_ev2) < 1e-3, f'ev_2.enterAt={ev2["enterAt"]} != {expected_ev2}'

        ann_wt = ev2['annotations'][0]
        expected_ann = round(by_key[('sub_1', 'four')]['start'], 3)
        assert abs(ann_wt['startAt'] - expected_ann) < 1e-3, f'ann_wt.startAt={ann_wt["startAt"]} != {expected_ann}'

        conn_wt = next(c for c in synced['connections'] if c['id'] == 'conn_wt')
        expected_conn = round(by_key[('sub_2', 'ğüzin')]['start'], 3)
        assert abs(conn_wt['drawAt'] - expected_conn) < 1e-3, f'conn_wt.drawAt={conn_wt["drawAt"]} != {expected_conn}'
        assert abs(conn_wt['pin1At'] - expected_conn) < 1e-3
        assert conn_wt['wrapAt'] >= conn_wt['pin1At']
        assert conn_wt['stretchAt'] >= conn_wt['wrapAt']
        assert conn_wt['pin2At'] >= conn_wt['stretchAt']

        cue_wt = next(c for c in synced['audioCues'] if c.get('type') == 'reveal_hit')
        expected_cue = round(max(0.0, by_key[('sub_2', 'öztürk')]['start'] - 0.02), 3)
        assert abs(cue_wt['t'] - expected_cue) < 1e-3, f'cue_wt.t={cue_wt["t"]} != {expected_cue}'


def make_profile_frame_rgb(profile: str) -> np.ndarray:
    """Synthesize a calibrated 640x360 RGB uint8 array satisfying measure.py --strict for a profile."""
    W, H = 640, 360
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx = (xx - W * 0.5) / (W * 0.5)
    ny = (yy - H * 0.5) / (H * 0.5)
    r2 = nx * nx + ny * ny

    cfg = {
        'noir':  {'wall': (0.045, 0.055, 0.065), 'pool': (0.48, 0.41, 0.32), 'ink': (0.06, 0.05, 0.04)},
        'cold':  {'wall': (0.040, 0.062, 0.095), 'pool': (0.42, 0.48, 0.54), 'ink': (0.05, 0.07, 0.10)},
        'amber': {'wall': (0.075, 0.052, 0.032), 'pool': (0.52, 0.42, 0.28), 'ink': (0.08, 0.05, 0.03)},
        'raid':  {'wall': (0.024, 0.032, 0.058), 'pool': (0.42, 0.46, 0.54), 'ink': (0.03, 0.04, 0.07)},
    }[profile]

    falloff = np.exp(-r2 * (1.75 if profile == 'raid' else 1.35))[..., None]
    wall = np.array(cfg['wall'], dtype=np.float32)[None, None, :]
    pool = np.array(cfg['pool'], dtype=np.float32)[None, None, :]

    rng = np.random.default_rng(42)
    coarse = rng.normal(0.0, 0.022, (H // 2, W // 2, 1)).astype(np.float32)
    grain = np.repeat(np.repeat(coarse, 2, axis=0), 2, axis=1)

    img = wall + pool * falloff + grain

    # Sharp center evidence paper card with crisp dark typewriter-like horizontal bars & crimson accent
    x0, x1 = int(W * 0.28), int(W * 0.72)
    y0, y1 = int(H * 0.26), int(H * 0.76)
    img[y0:y1, x0:x1] = np.clip(img[y0:y1, x0:x1] * 0.55 + 0.42, 0.0, 0.92)
    for row in range(y0 + 18, y1 - 24, 14):
        img[row:row + 4, x0 + 24:x1 - 36] = np.array(cfg['ink'], dtype=np.float32)

    # Soft/blurred peripheral edges across top/bottom zones so dofSpread >= 1.35
    for cy_off in (int(H * 0.04), int(H * 0.84)):
        for cx_off in (int(W * 0.08), int(W * 0.56)):
            for k in range(36):
                alpha = 0.34 * 0.5 * (1.0 - math.cos(2.0 * math.pi * k / 35.0))
                img[cy_off + k, cx_off:cx_off + int(W * 0.28)] += alpha

    # Crimson accent yarn & pin (~1.2% of pixels)
    for t in np.linspace(0.0, 1.0, 260):
        px = int(x0 + 12 + t * (x1 - x0 - 24))
        py = int(y0 + 14 + math.sin(t * math.pi) * 24)
        img[py - 2:py + 3, px - 2:px + 3] = np.array([0.78, 0.09, 0.11], dtype=np.float32)

    return np.clip(img * 255.0, 0, 255).astype(np.uint8)


def make_profile_frame(path: Path, profile: str):
    Image.fromarray(make_profile_frame_rgb(profile), mode='RGB').save(path, format='PNG')


def is_absolute_path_str(val: str) -> bool:
    if not isinstance(val, str):
        return False
    if os.path.isabs(val):
        return True
    if re.match(r'^[A-Za-z]:[\\/]', val):
        return True
    if val.startswith(('/', '\\')):
        return True
    return False


def test_measure_and_border_clean_and_ab_sheet():
    with tempfile.TemporaryDirectory(prefix='cf_test_meas_') as td:
        tmp = Path(td)
        frames = []
        for prof in ('noir', 'cold', 'amber', 'raid'):
            fp = tmp / f'frame_{prof}.png'
            make_profile_frame(fp, prof)
            frames.append(fp)
            r = run_cmd([sys.executable, str(SCRIPTS_DIR / 'measure.py'), str(fp), '--profile', prof, '--strict', '--json', '-'])
            data = json.loads(r.stdout)
            assert data['profile'] == prof
            res0 = data['results'][0]
            warns = [c for c in res0['checks'] if c['status'] == 'WARN']
            assert not warns, f'Profile {prof} had WARNs: {warns}'
            assert res0['metrics']['borderClean'] >= 0.90, f'Clean frame had low borderClean: {res0["metrics"]["borderClean"]}'
            assert res0.get('borderArtifacts', []) == [], f'Clean frame had borderArtifacts: {res0.get("borderArtifacts")}'

        # Negative borderClean test 1: Synthetic 4x2 WebCodecs RGB calibration block leak
        cal_arr = np.zeros((360, 640, 3), dtype=np.uint8)
        for i, rgb in enumerate(CAL_PATCHES):
            r0, r1 = (i // 4) * 180, ((i // 4) + 1) * 180
            c0, c1 = (i % 4) * 160, ((i % 4) + 1) * 160
            cal_arr[r0:r1, c0:c1] = rgb
        cal_path = tmp / 'bad_rgb_cal_grid.png'
        Image.fromarray(cal_arr, mode='RGB').save(cal_path, format='PNG')
        r_cal = run_cmd(
            [sys.executable, str(SCRIPTS_DIR / 'measure.py'), str(cal_path), '--profile', 'noir', '--strict', '--json', '-'],
            check=False,
        )
        assert r_cal.returncode != 0, 'measure.py --strict must fail on RGB calibration block leak'
        cal_res = json.loads(r_cal.stdout)['results'][0]
        assert cal_res['metrics']['borderClean'] == 0.0, f'Expected borderClean=0.0 on cal block, got {cal_res["metrics"]["borderClean"]}'
        assert 'rgb_cal_grid' in cal_res.get('borderArtifacts', []), f'Expected rgb_cal_grid artifact: {cal_res.get("borderArtifacts")}'

        # Negative borderClean test 2: Synthetic top RGB calibration stripe
        stripe_arr = make_profile_frame_rgb('noir')
        stripe_arr[:6, 0:210] = (230, 20, 20)
        stripe_arr[:6, 210:420] = (20, 220, 30)
        stripe_arr[:6, 420:630] = (20, 40, 230)
        stripe_path = tmp / 'bad_rgb_stripe.png'
        Image.fromarray(stripe_arr, mode='RGB').save(stripe_path, format='PNG')
        r_stripe = run_cmd(
            [sys.executable, str(SCRIPTS_DIR / 'measure.py'), str(stripe_path), '--profile', 'noir', '--strict', '--json', '-'],
            check=False,
        )
        assert r_stripe.returncode != 0, 'measure.py --strict must fail on RGB border stripe'
        stripe_res = json.loads(r_stripe.stdout)['results'][0]
        assert stripe_res['metrics']['borderClean'] == 0.0
        assert 'rgb_border_stripe_top' in stripe_res.get('borderArtifacts', [])

        # Negative borderClean test 3: Synthetic bright stuck corner dot in dark top-left corner
        dot_arr = make_profile_frame_rgb('noir')
        dot_arr[0:36, 0:36] = (14, 16, 20)  # ensure dark corner surround
        dot_arr[1:3, 1:3] = (252, 252, 252)  # 2x2 dot (scales to ~5x5 at 1600w, inside 12x12 inner corner)
        dot_path = tmp / 'bad_corner_dot.png'
        Image.fromarray(dot_arr, mode='RGB').save(dot_path, format='PNG')
        r_dot = run_cmd(
            [sys.executable, str(SCRIPTS_DIR / 'measure.py'), str(dot_path), '--profile', 'noir', '--strict', '--json', '-'],
            check=False,
        )
        assert r_dot.returncode != 0, 'measure.py --strict must fail on bright stuck corner dot'
        dot_res = json.loads(r_dot.stdout)['results'][0]
        assert dot_res['metrics']['borderClean'] < 0.90, f'Expected borderClean < 0.90 on corner dot, got {dot_res["metrics"]["borderClean"]}'
        assert any(a.startswith('stuck_corner_dot_tl:') for a in dot_res.get('borderArtifacts', [])), (
            f'Expected stuck_corner_dot_tl artifact, got {dot_res.get("borderArtifacts")}'
        )

        # ab_sheet.py --strip & verify 0 hardcoded absolute paths in generated key JSON
        strip_out = tmp / 'mood_strip.png'
        run_cmd([
            sys.executable, str(SCRIPTS_DIR / 'ab_sheet.py'),
            *[str(f) for f in frames],
            '--strip',
            '--labels', 'noir-tungsten,cold-case,amber-archive,night-raid',
            '--out', str(strip_out),
        ])
        assert strip_out.is_file() and strip_out.stat().st_size > 1000
        with Image.open(strip_out) as im:
            assert im.width > 1200 and im.height > 200
        key_path = tmp / 'keys' / 'mood_strip.json'
        assert key_path.is_file()
        key_raw = key_path.read_text(encoding='utf-8')
        key = json.loads(key_raw)
        assert key['mode'] == 'strip'
        assert len(key['order']) == 4

        # Zero absolute / machine-specific paths in generated key JSON
        assert not is_absolute_path_str(key['sheet']), f'Hardcoded absolute sheet path: {key["sheet"]}'
        for lab, val in key['labels'].items():
            assert not is_absolute_path_str(val), f'Hardcoded absolute label path for {lab}: {val}'
        for entry in key['order']:
            assert not is_absolute_path_str(entry['file']), f'Hardcoded absolute order file path: {entry["file"]}'
        assert not re.search(r'[A-Za-z]:[\\/]|/Users/|/home/|\\\\', key_raw), (
            f'Found hardcoded OS path in ab_sheet key JSON:\n{key_raw}'
        )


def test_capture_help_and_codec_quality_presets():
    r = run_cmd([sys.executable, str(SCRIPTS_DIR / 'capture.py'), '--help'])
    help_txt = r.stdout + '\n' + r.stderr
    for token in (
        '--quality', '--codec', 'low', 'normal', 'high', 'h264', 'h265',
        '--chapter', '--stitch-chapters', '--stitch-out',
    ):
        assert token in help_txt, f'capture.py --help missing {token!r}'

    # Load capture.py module to verify preset tables, normalizers & chapter helpers directly
    spec = importlib.util.spec_from_file_location('casefile_capture', str(SCRIPTS_DIR / 'capture.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    presets = mod.VIDEO_ENCODE_PRESETS
    assert set(presets.keys()) == {'h264', 'h265'}
    for codec in ('h264', 'h265'):
        assert set(presets[codec].keys()) == {'low', 'normal', 'high'}
    assert 'libx264' in presets['h264']['normal']
    assert 'libx265' in presets['h265']['normal']
    assert 'hvc1' in presets['h265']['normal']

    assert mod.normalize_codec('h264') == 'h264'
    assert mod.normalize_codec('h265') == 'h265'
    assert mod.normalize_codec('hevc') == 'h265'
    assert mod.normalize_quality('low') == 'low'
    assert mod.normalize_quality('normal') == 'normal'
    assert mod.normalize_quality('high') == 'high'

    # Verify v3 chapter resolver & stitcher APIs
    assert callable(mod.stitch_chapters)
    sample_case = {
        'chapters': [
            {'id': 'ch1', 'title': 'Act I', 'start': 0.0, 'end': 12.5, 'mood': 'noir-tungsten'},
            {'id': 'ch2', 'title': 'Act II', 'start': 12.5, 'end': 25.0, 'mood': 'cold-case'},
        ]
    }
    ch, st, sec = mod.resolve_chapter(sample_case, 'ch2', default_dur=30.0)
    assert ch['id'] == 'ch2' and st == 12.5 and sec == 12.5

    for bad_fn, bad_arg in ((mod.normalize_codec, 'vp9'), (mod.normalize_quality, 'ultra')):
        raised = False
        try:
            bad_fn(bad_arg)
        except SystemExit:
            raised = True
        assert raised, f'Expected SystemExit for invalid arg {bad_arg!r}'

    missing_ch_raised = False
    try:
        mod.resolve_chapter(sample_case, 'ch_missing')
    except SystemExit:
        missing_ch_raised = True
    assert missing_ch_raised, 'Expected SystemExit for unknown chapter ID'


def test_v002_cutout_posters_and_audition():
    with tempfile.TemporaryDirectory(prefix='cf_v002_') as td:
        tmp = Path(td)
        # 1. Magenta chroma-key cutout extraction -> crisp transparent PNG
        src_img = tmp / 'raw_prop.png'
        out_cut = tmp / 'prop_cutout.png'
        im = Image.new('RGB', (200, 200), (255, 0, 255))
        draw = ImageDraw.Draw(im)
        draw.rectangle([50, 40, 150, 160], fill=(185, 145, 70))
        im.save(src_img)

        run_cmd([sys.executable, str(SCRIPTS_DIR / 'extract_cutout.py'), str(src_img), '--key', 'magenta', '--out', str(out_cut)])
        assert out_cut.is_file(), 'extract_cutout.py did not produce output PNG'
        cut_im = Image.open(out_cut).convert('RGBA')
        alpha = np.asarray(cut_im)[:, :, 3]
        assert cut_im.width < 180 and cut_im.height < 180, f'Expected tight crop, got {cut_im.size}'
        assert int(alpha[0, 0]) < 15, f'Expected transparent corner, got alpha={alpha[0, 0]}'
        assert int(alpha[cut_im.height // 2, cut_im.width // 2]) > 240, 'Expected opaque prop center'

        # 2. render_posters.py --help and audition.py --help
        r_post = run_cmd([sys.executable, str(SCRIPTS_DIR / 'render_posters.py'), '--help'])
        assert '--aspect' in r_post.stdout and '--shots' in r_post.stdout
        r_aud = run_cmd([sys.executable, str(SCRIPTS_DIR / 'audition.py'), '--help'])
        assert '--mode' in r_aud.stdout and '--tracks' in r_aud.stdout


if __name__ == '__main__':
    print('=== CaseFile v3.0 Pipeline Tests (tests/pipeline.py) ===')
    run_test('fonts: all 6 TTF fonts render all 12 Turkish glyphs cleanly', test_turkish_fonts)
    run_test('ingest.py: scans JPG/PNG/Turkish TXT/WAV -> evidence_manifest.json & mediaCache', test_ingest_pipeline)
    run_test('ingest.py v3: extracts dates, entities, snippets, citations, timelineHints & v3 types', test_ingest_v3_intelligence_and_types)
    run_test('narration.py: silent, tts (EN/TR SAPI), and external modes -> synced case.json, SRT & word_timings.json', test_narration_modes)
    run_test('narration.py v3: emits word_timings.json and resolves wordTrigger locks (EN + TR)', test_narration_word_timings_and_word_triggers)
    run_test('measure.py (4 profiles + borderClean RGB/dot traps) + ab_sheet.py --strip (0 abs paths)', test_measure_and_border_clean_and_ab_sheet)
    run_test('capture.py --help + --quality/--codec + --chapter/--stitch-chapters validation', test_capture_help_and_codec_quality_presets)
    run_test('v0.0.2 tools: extract_cutout.py magenta keying + render_posters.py & audition.py CLI', test_v002_cutout_posters_and_audition)
    print(f'\nSummary: {PASSED} passed, {FAILED} failed (total {PASSED + FAILED})')
    sys.exit(1 if FAILED else 0)
