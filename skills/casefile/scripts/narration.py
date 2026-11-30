#!/usr/bin/env python3
"""narration.py - Narration synthesis, word-level sync, timing alignment, and SRT generation for CaseFile v3.0.

Modes:
  silent   : Compute/normalize subtitle beat windows, emit word_timings.json and optional subtitles.srt without audio.
  tts      : Synthesize per-beat narration (auto-uses `edge-tts` streaming `WordBoundary` events if installed,
             else built-in Windows SAPI System.Speech via PowerShell supporting English and Turkish voices with
             deterministic proportional word-timing estimation), insert pauseBefore/pauseAfter dramatic silences,
             assemble 48 kHz stereo PCM16 voiceover.wav, emit word_timings.json, auto-sync case.json timestamps,
             resolve `wordTrigger` locks, and emit subtitles.srt.
  external : Ingest a single external audio file (.mp3/.wav/.m4a) OR a directory of per-beat clips,
             normalize to 48 kHz stereo PCM16 voiceover.wav, emit word_timings.json, align case.json timings,
             resolve `wordTrigger` locks, and emit subtitles.srt.

Usage:
  python scripts/narration.py ./my_case --mode tts --lang en
  python scripts/narration.py ./my_case/case.json --mode tts --lang tr --rate -1
  python scripts/narration.py ./my_case --mode external --external ./vo_recording.wav
  python scripts/narration.py ./my_case --mode silent --srt subtitles.srt
"""

import argparse
import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

AUDIO_EXTS = {'.wav', '.mp3', '.m4a', '.ogg', '.flac', '.aac'}
TURKISH_CHARS = set('ğĞşŞıİöÖüÜçÇ')


def resolve_case_path(target: str) -> tuple[Path, Path]:
    p = Path(target).resolve()
    if p.is_dir():
        case_path = p / 'case.json'
        proj_dir = p
    else:
        case_path = p
        proj_dir = p.parent
    if not case_path.is_file():
        raise SystemExit(f'narration.py: case manifest not found: {case_path}')
    return proj_dir, case_path


def detect_lang(texts: list[str], forced: str) -> str:
    if forced and forced != 'auto':
        return forced.lower()
    joined = ' '.join(texts)
    if any(ch in TURKISH_CHARS for ch in joined):
        return 'tr'
    return 'en'


def normalize_word(word: str) -> str:
    """Normalize a spoken token for robust English & Turkish wordTrigger matching."""
    s = str(word or '').strip()
    # Handle Turkish dotted capital I cleanly before lowercasing
    s = s.replace('İ', 'i').replace('I\u0307', 'i').lower().replace('\u0307', '')
    # Strip surrounding/internal punctuation while keeping unicode letters & digits
    s = re.sub(r'[^\w]+', '', s, flags=re.UNICODE)
    return s


def estimate_beat_word_timings(sub: dict, start_sec: float | None = None, end_sec: float | None = None) -> list[dict]:
    """Deterministic proportional word-timing estimator weighted by character length and punctuation pauses."""
    text = str(sub.get('text', '')).strip()
    if not text:
        return []
    s0 = float(sub.get('start', 0.0)) if start_sec is None else float(start_sec)
    s1 = float(sub.get('end', s0 + 0.5)) if end_sec is None else float(end_sec)
    dur = max(0.05, s1 - s0)
    beat_id = str(sub.get('id') or 'sub_00')

    raw_tokens = [tok for tok in re.findall(r'\S+', text) if normalize_word(tok)]
    if not raw_tokens:
        return []

    weights = []
    for tok in raw_tokens:
        norm = normalize_word(tok)
        w = max(2.0, float(len(norm)))
        if tok.endswith((',', ';', ':')):
            w += 1.8
        elif tok.endswith(('.', '!', '?', '—', '…')):
            w += 2.8
        weights.append(w)

    total_w = sum(weights) or 1.0
    out = []
    cursor = s0
    for idx, (tok, w) in enumerate(zip(raw_tokens, weights)):
        frac = w / total_w
        span = dur * frac
        w_start = round(cursor, 3)
        w_end = round(s1 if idx == len(raw_tokens) - 1 else min(s1, cursor + span), 3)
        if w_end <= w_start:
            w_end = round(w_start + 0.02, 3)
        clean_word = tok.strip('"\'()[]{}<>.,;:!?—…') or tok
        out.append({
            'beatId': beat_id,
            'word': clean_word,
            'norm': normalize_word(tok),
            'start': w_start,
            'end': w_end,
        })
        cursor += span
    return out


def build_estimated_word_timings(subtitles: list[dict], mode: str) -> dict:
    words = []
    for sub in subtitles:
        words.extend(estimate_beat_word_timings(sub))
    return {
        'version': 1,
        'mode': mode,
        'words': words,
    }


def write_word_timings(word_timings: dict, out_path: Path):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(word_timings, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def _find_word_trigger_time(trigger: dict, words: list[dict]) -> float | None:
    """Resolve a single wordTrigger { beatId?, word, offsetSec?, occurrence? } against word_timings words[]."""
    if not isinstance(trigger, dict):
        return None
    raw_query = str(trigger.get('word') or '').strip()
    if not raw_query:
        return None
    beat_id = trigger.get('beatId')
    offset_sec = float(trigger.get('offsetSec', 0.0) or 0.0)
    occurrence = max(1, int(trigger.get('occurrence', 1) or 1))

    pool = [w for w in words if (not beat_id or w.get('beatId') == beat_id)]
    if not pool:
        return None

    # Support multi-word phrases as consecutive normalized tokens
    query_tokens = [normalize_word(t) for t in re.findall(r'\S+', raw_query)]
    query_tokens = [t for t in query_tokens if t]
    if not query_tokens:
        return None

    matches = []
    qlen = len(query_tokens)
    if qlen == 1:
        target = query_tokens[0]
        # Exact normalized match first
        for w in pool:
            if w.get('norm') == target:
                matches.append(w)
        # Prefix / substring fallback if no exact match
        if not matches:
            for w in pool:
                wn = str(w.get('norm') or '')
                if wn and (wn.startswith(target) or target in wn):
                    matches.append(w)
    else:
        for i in range(0, len(pool) - qlen + 1):
            window = [str(pool[i + j].get('norm') or '') for j in range(qlen)]
            if window == query_tokens:
                matches.append(pool[i])

    if not matches:
        return None
    picked = matches[min(occurrence - 1, len(matches) - 1)]
    return round(max(0.0, float(picked.get('start', 0.0)) + offset_sec), 3)


def resolve_word_triggers(manifest: dict, word_timings: dict | list) -> dict:
    """Resolve any `wordTrigger: { beatId?, word, offsetSec? }` on evidence[], evidence[].annotations[],
    connections[], or audioCues[] so visual slams, highlights, strings, and cues lock to the exact spoken word."""
    out = json.loads(json.dumps(manifest))
    words = word_timings.get('words', []) if isinstance(word_timings, dict) else list(word_timings or [])
    if not words:
        return out

    # 1. evidence[] (`enterAt`) and evidence[].annotations[] (`startAt`)
    for ev in out.get('evidence', []):
        if isinstance(ev.get('wordTrigger'), dict):
            t = _find_word_trigger_time(ev['wordTrigger'], words)
            if t is not None:
                ev['enterAt'] = t
        for ann in ev.get('annotations', []):
            if isinstance(ann.get('wordTrigger'), dict):
                t = _find_word_trigger_time(ann['wordTrigger'], words)
                if t is not None:
                    ann['startAt'] = t

    # 2. connections[] (`drawAt`, `pin1At`, `wrapAt`, `stretchAt`, `pin2At`)
    for conn in out.get('connections', []):
        if isinstance(conn.get('wordTrigger'), dict):
            t = _find_word_trigger_time(conn['wordTrigger'], words)
            if t is not None:
                old_draw = float(conn.get('drawAt', t))
                draw_dur = max(0.25, float(conn.get('drawDur', 1.0)))
                delta = t - old_draw
                conn['drawAt'] = t
                if conn.get('pin1At') is not None:
                    pin1_at = round(max(0.0, float(conn['pin1At']) + delta), 3)
                else:
                    pin1_at = t
                if conn.get('wrapAt') is not None:
                    wrap_at = round(max(pin1_at, float(conn['wrapAt']) + delta), 3)
                else:
                    wrap_at = round(pin1_at + draw_dur * 0.12, 3)
                if conn.get('stretchAt') is not None:
                    stretch_at = round(max(wrap_at, float(conn['stretchAt']) + delta), 3)
                else:
                    stretch_at = round(pin1_at + draw_dur * 0.25, 3)
                stretch_dur = max(0.15, float(conn.get('stretchDur') or round(draw_dur * 0.65, 3)))
                if conn.get('pin2At') is not None:
                    pin2_at = round(max(stretch_at, float(conn['pin2At']) + delta), 3)
                else:
                    pin2_at = round(stretch_at + stretch_dur, 3)
                conn['pin1At'] = pin1_at
                conn['wrapAt'] = wrap_at
                conn['stretchAt'] = stretch_at
                conn['stretchDur'] = round(stretch_dur, 3)
                conn['pin2At'] = pin2_at

    # 3. audioCues[] (`t`)
    for cue in out.get('audioCues', []):
        if isinstance(cue.get('wordTrigger'), dict):
            t = _find_word_trigger_time(cue['wordTrigger'], words)
            if t is not None:
                cue['t'] = t

    return out


def format_srt_time(seconds: float) -> str:
    ms_total = max(0, round(seconds * 1000))
    hours = ms_total // 3_600_000
    ms_total %= 3_600_000
    minutes = ms_total // 60_000
    ms_total %= 60_000
    secs = ms_total // 1000
    ms = ms_total % 1000
    return f'{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}'


def write_srt(subtitles: list[dict], out_path: Path):
    lines = []
    for idx, sub in enumerate(subtitles, 1):
        start = float(sub.get('start', 0.0))
        end = max(start + 0.05, float(sub.get('end', start + 1.0)))
        text = str(sub.get('text', '')).strip()
        speaker = sub.get('speaker')
        if speaker:
            text = f'{speaker}: {text}'
        lines.append(f'{idx}\n{format_srt_time(start)} --> {format_srt_time(end)}\n{text}\n')
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text('\n'.join(lines), encoding='utf-8')


def normalize_wav_48k_stereo(src: Path, dst: Path) -> float:
    """Convert any audio file to 48 kHz stereo 16-bit PCM WAV and return duration in seconds."""
    ffmpeg = shutil.which('ffmpeg')
    if ffmpeg:
        r = subprocess.run(
            [ffmpeg, '-y', '-v', 'error', '-i', str(src), '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', str(dst)],
            capture_output=True, text=True,
        )
        if r.returncode != 0 or not dst.is_file() or dst.stat().st_size < 44:
            raise SystemExit(f'narration.py: ffmpeg failed normalizing {src}: {r.stderr.strip()[-300:]}')
    else:
        if src.suffix.lower() != '.wav':
            raise SystemExit(f'narration.py: ffmpeg is required to decode non-WAV audio ({src.name})')
        shutil.copy2(src, dst)
    return wav_duration(dst)


def read_wav_i16(path: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(path), 'rb') as wf:
        ch = wf.getnchannels()
        sw = wf.getsampwidth()
        sr = wf.getframerate()
        n = wf.getnframes()
        raw = wf.readframes(n)
    if sw != 2:
        raise SystemExit(f'narration.py: expected 16-bit PCM WAV at {path}, got {sw * 8}-bit')
    arr = np.frombuffer(raw, dtype='<i2').reshape(-1, ch)
    if ch == 1:
        arr = np.repeat(arr, 2, axis=1)
    elif ch > 2:
        arr = arr[:, :2]
    return arr, sr


def write_wav_i16(path: Path, samples: np.ndarray, sr: int = 48000):
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = np.clip(samples, -32768, 32767).astype('<i2')
    with wave.open(str(path), 'wb') as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def wav_duration(path: Path) -> float:
    with wave.open(str(path), 'rb') as wf:
        sr = max(1, wf.getframerate())
        return wf.getnframes() / float(sr)


def trim_silence_i16_with_offset(samples: np.ndarray, sr: int, thresh: int = 120, pad_ms: int = 35) -> tuple[np.ndarray, float]:
    """Trim excessive leading/trailing silence and return (trimmed_samples, trimmed_lead_seconds)."""
    if samples.size == 0:
        return samples, 0.0
    mag = np.max(np.abs(samples), axis=1)
    active = np.flatnonzero(mag > thresh)
    if active.size == 0:
        return samples, 0.0
    pad = int(sr * pad_ms / 1000)
    i0 = max(0, int(active[0]) - pad)
    i1 = min(len(samples), int(active[-1]) + pad + 1)
    return samples[i0:i1], i0 / float(sr)


def trim_silence_i16(samples: np.ndarray, sr: int, thresh: int = 120, pad_ms: int = 35) -> np.ndarray:
    """Trim excessive leading/trailing silence from synthesized TTS clips while keeping soft tails."""
    trimmed, _ = trim_silence_i16_with_offset(samples, sr, thresh=thresh, pad_ms=pad_ms)
    return trimmed


def synth_edge_tts(
    beats: list[dict],
    raw_dir: Path,
    lang: str,
    voice_override: str | None,
    rate: str | None,
) -> tuple[list[Path], list[list[dict]]] | None:
    """Synthesize per-beat MP3s using `edge_tts.Communicate(...).stream()` while capturing exact
    `WordBoundary` offset/duration events (converted from 100ns ticks to seconds)."""
    try:
        import edge_tts  # type: ignore
    except ImportError:
        return None

    default_voice = 'tr-TR-AhmetNeural' if lang == 'tr' else 'en-US-AndrewNeural'
    chosen_voice = voice_override or default_voice
    rate_str = rate if (rate and ('%' in str(rate))) else '+0%'

    async def _run_all():
        paths = []
        per_beat_words = []
        for idx, b in enumerate(beats, 1):
            mp3_path = raw_dir / f'edge_{idx:03d}.mp3'
            wav_path = raw_dir / f'beat_{idx:03d}.wav'
            v = b.get('voice') or chosen_voice
            comm = edge_tts.Communicate(b['text'], v, rate=rate_str)
            beat_words = []
            with open(mp3_path, 'wb') as mp3_fh:
                async for chunk in comm.stream():
                    ctype = chunk.get('type')
                    if ctype == 'audio':
                        mp3_fh.write(chunk['data'])
                    elif ctype == 'WordBoundary':
                        off_s = float(chunk.get('offset', 0)) / 10_000_000.0
                        dur_s = float(chunk.get('duration', 0)) / 10_000_000.0
                        txt = str(chunk.get('text', '')).strip()
                        norm = normalize_word(txt)
                        if txt and norm:
                            beat_words.append({
                                'word': txt,
                                'norm': norm,
                                'start': round(max(0.0, off_s), 4),
                                'end': round(max(0.0, off_s) + max(0.02, dur_s), 4),
                            })
            normalize_wav_48k_stereo(mp3_path, wav_path)
            paths.append(wav_path)
            per_beat_words.append(beat_words)
        return paths, per_beat_words

    try:
        return asyncio.run(_run_all())
    except Exception as exc:
        print(f'  warning: edge-tts failed ({exc}); falling back to Windows SAPI', file=sys.stderr)
        return None


def synth_sapi_tts(beats: list[dict], raw_dir: Path, lang: str, voice_override: str | None, rate: int) -> list[Path]:
    """Zero-external-dep Windows SAPI System.Speech TTS via PowerShell with full UTF-8 Turkish support."""
    if os.name != 'nt':
        raise SystemExit('narration.py: edge-tts is not installed and Windows SAPI fallback is only available on Windows')

    job_items = []
    out_wavs = []
    for idx, b in enumerate(beats, 1):
        sapi_wav = raw_dir / f'sapi_{idx:03d}.wav'
        norm_wav = raw_dir / f'beat_{idx:03d}.wav'
        job_items.append({
            'id': b.get('id', f'sub_{idx:02d}'),
            'text': b['text'],
            'outPath': str(sapi_wav),
            'voice': voice_override or b.get('voice') or '',
            'rate': int(rate),
        })
        out_wavs.append((sapi_wav, norm_wav))

    job_file = raw_dir / 'sapi_job.json'
    job_file.write_text(json.dumps({'lang': lang, 'items': job_items}, ensure_ascii=False), encoding='utf-8')

    ps_script = raw_dir / 'run_sapi.ps1'
    ps_code = r"""
param([string]$JobPath)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$jsonText = [System.IO.File]::ReadAllText($JobPath, [System.Text.Encoding]::UTF8)
$job = $jsonText | ConvertFrom-Json
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices = $synth.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo }
$langPrefix = if ($job.lang -eq 'tr') { 'tr-' } else { 'en-' }

function Resolve-Voice([string]$requested) {
  if ($requested) {
    $exact = $voices | Where-Object { $_.Name -like "*$requested*" } | Select-Object -First 1
    if ($exact) { return $exact.Name }
  }
  $langMatch = $voices | Where-Object { $_.Culture.Name -like "$langPrefix*" } | Select-Object -First 1
  if ($langMatch) { return $langMatch.Name }
  if ($job.lang -eq 'tr') {
    Write-Warning "No Turkish (tr-TR) SAPI voice installed; falling back to default SAPI voice."
  }
  $enMatch = $voices | Where-Object { $_.Culture.Name -like "en-*" } | Select-Object -First 1
  if ($enMatch) { return $enMatch.Name }
  $anyVoice = $voices | Select-Object -First 1
  if ($anyVoice) { return $anyVoice.Name }
  return $null
}

$defaultVoice = Resolve-Voice ""
foreach ($item in $job.items) {
  $chosen = if ($item.voice) { Resolve-Voice $item.voice } else { $defaultVoice }
  if ($chosen) { $synth.SelectVoice($chosen) }
  $synth.Rate = [Math]::Max(-10, [Math]::Min(10, [int]$item.rate))
  $synth.SetOutputToWaveFile($item.outPath)
  $synth.Speak([string]$item.text)
  $synth.SetOutputToNull()
}
$synth.Dispose()
"""
    ps_script.write_text(ps_code.strip() + '\n', encoding='utf-8')

    r = subprocess.run(
        ['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', str(ps_script), '-JobPath', str(job_file)],
        capture_output=True, text=True,
    )
    if r.stderr.strip():
        for ln in r.stderr.strip().splitlines():
            print(f'  sapi: {ln}', file=sys.stderr)
    if r.returncode != 0:
        raise SystemExit(f'narration.py: Windows SAPI TTS failed (exit {r.returncode})')

    final_wavs = []
    for sapi_wav, norm_wav in out_wavs:
        if not sapi_wav.is_file() or sapi_wav.stat().st_size < 44:
            raise SystemExit(f'narration.py: SAPI did not write {sapi_wav}')
        normalize_wav_48k_stereo(sapi_wav, norm_wav)
        final_wavs.append(norm_wav)
    return final_wavs


def assemble_master_from_clips(
    subtitles: list[dict],
    clip_wavs: list[Path],
    out_wav: Path,
    sr: int = 48000,
    beat_words: list[list[dict]] | None = None,
    words_out: list[dict] | None = None,
) -> tuple[list[dict], float]:
    """Assemble per-beat WAVs + pauseBefore/pauseAfter dramatic silences into 48 kHz stereo PCM16 voiceover.wav.
    When `words_out` is provided, appends timeline-aligned word timing entries (using exact Edge-TTS
    WordBoundary events when present, otherwise deterministic proportional word estimation)."""
    chunks = []
    updated_subs = []
    cursor_samples = 0

    for idx, (sub, wav_path) in enumerate(zip(subtitles, clip_wavs)):
        arr, clip_sr = read_wav_i16(wav_path)
        if clip_sr != sr:
            tmp = wav_path.with_suffix('.resamp.wav')
            normalize_wav_48k_stereo(wav_path, tmp)
            arr, _ = read_wav_i16(tmp)
        arr, trim_lead_sec = trim_silence_i16_with_offset(arr, sr)

        pause_before = max(0.0, float(sub.get('pauseBefore', 0.0) or 0.0))
        orig_start = float(sub.get('start', 0.0))
        prev_orig_end = float(subtitles[idx - 1].get('end', 0.0)) if idx > 0 else 0.0

        if idx == 0:
            lead = max(pause_before, orig_start)
        else:
            prev_pause_after = max(0.0, float(subtitles[idx - 1].get('pauseAfter', 0.0) or 0.0))
            explicit_gap = prev_pause_after + pause_before
            orig_gap = max(0.0, orig_start - prev_orig_end)
            lead = explicit_gap if explicit_gap > 0 else max(0.18, orig_gap)

        lead_n = round(lead * sr)
        if lead_n > 0:
            chunks.append(np.zeros((lead_n, 2), dtype='<i2'))
            cursor_samples += lead_n

        start_sec = round(cursor_samples / float(sr), 3)
        chunks.append(arr)
        cursor_samples += len(arr)
        end_sec = round(cursor_samples / float(sr), 3)

        new_sub = dict(sub)
        new_sub['start'] = start_sec
        new_sub['end'] = max(start_sec + 0.05, end_sec)
        updated_subs.append(new_sub)

        if words_out is not None:
            raw_bw = beat_words[idx] if (beat_words and idx < len(beat_words)) else None
            beat_id = str(new_sub.get('id') or f'sub_{idx + 1:02d}')
            if raw_bw:
                for w in raw_bw:
                    w_start = max(start_sec, start_sec + float(w['start']) - trim_lead_sec)
                    w_end = min(new_sub['end'], max(w_start + 0.02, start_sec + float(w['end']) - trim_lead_sec))
                    words_out.append({
                        'beatId': beat_id,
                        'word': w['word'],
                        'norm': w.get('norm') or normalize_word(w['word']),
                        'start': round(w_start, 3),
                        'end': round(w_end, 3),
                    })
            else:
                words_out.extend(estimate_beat_word_timings(new_sub, start_sec, new_sub['end']))

    tail_pad = max(0.0, float(subtitles[-1].get('pauseAfter', 0.0) or 0.0)) if subtitles else 0.0
    if tail_pad > 0:
        n_tail = round(tail_pad * sr)
        chunks.append(np.zeros((n_tail, 2), dtype='<i2'))
        cursor_samples += n_tail

    master = np.vstack(chunks) if chunks else np.zeros((sr, 2), dtype='<i2')
    write_wav_i16(out_wav, master, sr=sr)
    return updated_subs, round(cursor_samples / float(sr), 3)


def build_time_warp(orig_subs: list[dict], new_subs: list[dict], old_dur: float, new_dur: float):
    """Build a strictly monotonic piecewise-linear mapping from original timeline seconds -> synced seconds."""
    anchors = [(0.0, 0.0)]
    for o, n in zip(orig_subs, new_subs):
        o_mid = 0.5 * (float(o['start']) + float(o['end']))
        n_mid = 0.5 * (float(n['start']) + float(n['end']))
        if o_mid > anchors[-1][0] + 1e-4 and n_mid > anchors[-1][1] + 1e-4:
            anchors.append((o_mid, n_mid))
    if old_dur > anchors[-1][0] + 1e-4:
        anchors.append((old_dur, max(new_dur, anchors[-1][1] + 0.5)))
    else:
        anchors[-1] = (anchors[-1][0], max(new_dur, anchors[-1][1]))

    xs = [a[0] for a in anchors]
    ys = [a[1] for a in anchors]

    def warp(t: float) -> float:
        if t <= xs[0]:
            return 0.0
        if t >= xs[-1]:
            return ys[-1] + (t - xs[-1])
        for i in range(len(xs) - 1):
            if xs[i] <= t <= xs[i + 1]:
                span = max(1e-6, xs[i + 1] - xs[i])
                alpha = (t - xs[i]) / span
                return ys[i] + alpha * (ys[i + 1] - ys[i])
        return t

    return warp, ys[-1]


def sync_manifest(manifest: dict, orig_subs: list[dict], new_subs: list[dict], master_audio_dur: float, mode: str, voiceover_rel: str | None) -> dict:
    """Auto-sync shots, evidence, connections, board flips, chapters, titles, and audioCues cleanly."""
    out = json.loads(json.dumps(manifest))
    old_dur = float(out['meta'].get('duration', 30.0))
    tail_margin = max(1.2, old_dur - float(orig_subs[-1]['end'])) if orig_subs else 1.5
    target_dur = round(max(master_audio_dur + tail_margin, old_dur if mode == 'silent' else master_audio_dur + 1.0), 3)

    warp, final_dur = build_time_warp(orig_subs, new_subs, old_dur, target_dur)

    # Sync shots cleanly preserving order and contiguous coverage
    shots = out.get('shots', [])
    if shots:
        cursor = 0.0
        for idx, sh in enumerate(shots):
            s0 = float(sh.get('start', 0.0))
            d0 = float(sh.get('duration', 1.0))
            w0 = warp(s0)
            w1 = warp(s0 + d0)
            start_new = round(cursor, 3)
            dur_new = max(0.8, round(w1 - max(w0, cursor), 3))
            if idx == len(shots) - 1:
                dur_new = max(dur_new, round(final_dur - start_new, 3))
            sh['start'] = start_new
            sh['duration'] = dur_new
            if sh.get('rackFocusAt') is not None:
                sh['rackFocusAt'] = round(warp(float(sh['rackFocusAt'])), 3)
            cursor = start_new + dur_new
        final_dur = round(max(final_dur, cursor), 3)

    # Sync board flips
    for flip in out.get('board', {}).get('flips', []):
        if flip.get('t') is not None:
            flip['t'] = round(warp(float(flip['t'])), 3)

    # Sync chapters
    for ch in out.get('chapters', []):
        if ch.get('start') is not None:
            ch['start'] = round(warp(float(ch['start'])), 3)
        if ch.get('end') is not None:
            ch['end'] = round(max(float(ch.get('start', 0.0)) + 0.5, warp(float(ch['end']))), 3)

    # Sync evidence
    for ev in out.get('evidence', []):
        ev['enterAt'] = round(warp(float(ev.get('enterAt', 0.0))), 3)
        for tkey, dkey in (('highlightAt', 'highlightDur'), ('circleAt', 'circleDur')):
            if ev.get(tkey) is not None:
                t_old = float(ev[tkey])
                t_new = warp(t_old)
                ev[tkey] = round(t_new, 3)
                if ev.get(dkey) is not None:
                    dur_old = float(ev[dkey])
                    ev[dkey] = max(0.25, round(warp(t_old + dur_old) - t_new, 3))
        for opt in ('openAt', 'stampAt', 'unpinAt', 'exitAt'):
            if ev.get(opt) is not None:
                ev[opt] = round(warp(float(ev[opt])), 3)
        if isinstance(ev.get('pageFlipAt'), list):
            ev['pageFlipAt'] = [round(warp(float(pt)), 3) for pt in ev['pageFlipAt']]
        for ann in ev.get('annotations', []):
            if ann.get('startAt') is not None:
                t_old = float(ann['startAt'])
                t_new = warp(t_old)
                ann['startAt'] = round(t_new, 3)
                if ann.get('duration') is not None:
                    d_old = float(ann['duration'])
                    ann['duration'] = max(0.15, round(warp(t_old + d_old) - t_new, 3))

    # Sync connections
    for conn in out.get('connections', []):
        d0 = float(conn.get('drawAt', 0.0))
        dur0 = float(conn.get('drawDur', 1.0))
        w0 = warp(d0)
        w1 = warp(d0 + dur0)
        conn['drawAt'] = round(w0, 3)
        conn['drawDur'] = max(0.25, round(w1 - w0, 3))
        for st_key in ('pin1At', 'wrapAt', 'stretchAt', 'pin2At', 'cutAt'):
            if conn.get(st_key) is not None:
                conn[st_key] = round(warp(float(conn[st_key])), 3)
        if conn.get('stretchDur') is not None and conn.get('stretchAt') is not None and conn.get('pin2At') is not None:
            conn['stretchDur'] = max(0.15, round(float(conn['pin2At']) - float(conn['stretchAt']), 3))

    # Sync titles
    for ttl in out.get('titles', []):
        s0 = float(ttl.get('start', 0.0))
        d0 = float(ttl.get('duration', 2.0))
        w0 = warp(s0)
        w1 = warp(s0 + d0)
        ttl['start'] = round(w0, 3)
        ttl['duration'] = max(0.5, round(w1 - w0, 3))

    # Sync audioCues
    for cue in out.get('audioCues', []):
        t0 = float(cue.get('t', 0.0))
        d0 = float(cue.get('duration', 0.0))
        w0 = warp(t0)
        w1 = warp(t0 + d0)
        cue['t'] = round(w0, 3)
        if d0 > 0:
            cue['duration'] = max(0.1, round(w1 - w0, 3))

    out['subtitles'] = new_subs
    out['meta']['duration'] = round(final_dur, 3)
    out['meta']['narrationMode'] = mode
    if voiceover_rel is not None:
        out['meta']['externalVoiceover'] = voiceover_rel
    return out


def align_silent_subtitles(subtitles: list[dict]) -> tuple[list[dict], float]:
    out = []
    cursor = 0.0
    for sub in subtitles:
        pb = max(0.0, float(sub.get('pauseBefore', 0.0) or 0.0))
        pa = max(0.0, float(sub.get('pauseAfter', 0.0) or 0.0))
        orig_s = float(sub.get('start', cursor))
        orig_e = max(orig_s + 0.5, float(sub.get('end', orig_s + 2.0)))
        dur = orig_e - orig_s
        s = max(orig_s, cursor + pb)
        e = s + dur
        item = dict(sub)
        item['start'] = round(s, 3)
        item['end'] = round(e, 3)
        out.append(item)
        cursor = e + pa
    return out, round(cursor, 3)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0], epilog=__doc__.split('\n', 1)[1],
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('case', help='Path to case.json or project folder containing case.json')
    ap.add_argument('--mode', choices=['silent', 'tts', 'external'], default=None,
                    help='Narration mode (default: read meta.narrationMode from case.json)')
    ap.add_argument('--out', default=None, help='Output directory (default: project directory)')
    ap.add_argument('--voice', default=None, help='Explicit TTS voice name (Edge-TTS or Windows SAPI)')
    ap.add_argument('--lang', default='auto', choices=['auto', 'en', 'tr'],
                    help='Narration language for TTS voice selection (default: auto)')
    ap.add_argument('--rate', default='-1', help='Speech rate (-10..10 for SAPI, e.g. -1; or +0%% for Edge-TTS)')
    ap.add_argument('--external', default=None,
                    help='External audio file (.mp3/.wav/.m4a) or folder of per-beat clips for --mode external')
    ap.add_argument('--wav', default='voiceover.wav', help='Master voiceover WAV filename (default: voiceover.wav)')
    ap.add_argument('--srt', default='subtitles.srt', help='Output SRT filename (default: subtitles.srt)')
    ap.add_argument('--word-timings', default='word_timings.json',
                    help='Output word-level timings JSON filename (default: word_timings.json)')
    ap.add_argument('--no-sync', action='store_true', help='Do not update case.json timestamps')
    ap.add_argument('--dry-run', action='store_true', help='Inspect plan without writing case.json')
    args = ap.parse_args(argv)

    proj_dir, case_path = resolve_case_path(args.case)
    out_dir = Path(args.out).resolve() if args.out else proj_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    manifest = json.loads(case_path.read_text(encoding='utf-8'))
    mode = args.mode or manifest.get('meta', {}).get('narrationMode', 'silent')
    subtitles = manifest.get('subtitles', [])
    if not subtitles:
        # Synthesize subtitle beats from shot captions if none provided
        subtitles = []
        for idx, sh in enumerate(manifest.get('shots', []), 1):
            cap = str(sh.get('caption', '')).strip()
            if cap:
                s0 = float(sh.get('start', 0.0))
                d0 = float(sh.get('duration', 3.0))
                subtitles.append({
                    'id': f'sub_{idx:02d}',
                    'start': round(s0 + 0.3, 3),
                    'end': round(s0 + max(1.0, d0 - 0.3), 3),
                    'text': cap,
                    'speaker': None,
                    'pauseBefore': 0.0,
                    'pauseAfter': 0.0,
                })

    srt_path = Path(args.srt) if os.path.isabs(args.srt) else (out_dir / args.srt)
    wav_path = Path(args.wav) if os.path.isabs(args.wav) else (out_dir / args.wav)
    wt_path = Path(args.word_timings) if os.path.isabs(args.word_timings) else (out_dir / args.word_timings)

    orig_subs = json.loads(json.dumps(subtitles))
    voiceover_rel = None
    word_timings = {'version': 1, 'mode': mode, 'words': []}

    if mode == 'silent':
        new_subs, end_t = align_silent_subtitles(subtitles)
        word_timings = build_estimated_word_timings(new_subs, 'silent')
        write_word_timings(word_timings, wt_path)
        if new_subs:
            write_srt(new_subs, srt_path)
            print(f'narration.py [silent]: {len(new_subs)} beat windows ({end_t:.2f}s), wrote {srt_path} & {wt_path} ({len(word_timings["words"])} words)')
        else:
            print(f'narration.py [silent]: no subtitles present; wrote empty {wt_path}')
        updated = sync_manifest(manifest, orig_subs, new_subs, end_t, 'silent', None) if (new_subs and not args.no_sync) else manifest

    elif mode == 'tts':
        if not subtitles:
            raise SystemExit('narration.py: --mode tts requires subtitles[] (or shot captions) in case.json')
        lang = detect_lang([str(s.get('text', '')) for s in subtitles], args.lang)
        beats_dir = out_dir / 'narration_beats'
        beats_dir.mkdir(parents=True, exist_ok=True)

        with tempfile.TemporaryDirectory(prefix='cf_tts_') as tmp_s:
            tmp_dir = Path(tmp_s)
            edge_res = synth_edge_tts(subtitles, tmp_dir, lang, args.voice, args.rate)
            engine = 'edge-tts'
            beat_words = None
            if edge_res is None:
                engine = 'windows-sapi'
                try:
                    sapi_rate = int(re.sub(r'[^0-9+-]', '', str(args.rate)) or '-1')
                except ValueError:
                    sapi_rate = -1
                clip_wavs = synth_sapi_tts(subtitles, tmp_dir, lang, args.voice, sapi_rate)
            else:
                clip_wavs, beat_words = edge_res

            persisted = []
            for idx, w in enumerate(clip_wavs, 1):
                dst = beats_dir / f'beat_{idx:02d}.wav'
                shutil.copy2(w, dst)
                persisted.append(dst)

        words_list: list[dict] = []
        new_subs, master_dur = assemble_master_from_clips(
            subtitles, persisted, wav_path, beat_words=beat_words, words_out=words_list,
        )
        word_timings = {'version': 1, 'mode': f'tts/{engine}', 'words': words_list}
        write_word_timings(word_timings, wt_path)
        write_srt(new_subs, srt_path)
        voiceover_rel = os.path.relpath(wav_path, proj_dir).replace('\\', '/')
        updated = sync_manifest(manifest, orig_subs, new_subs, master_dur, 'tts', voiceover_rel) if not args.no_sync else manifest
        print(f'narration.py [tts/{engine}, lang={lang}]: synthesized {len(persisted)} beats -> {wav_path} ({master_dur:.2f}s, 48kHz stereo PCM16)')
        print(f'  wrote {srt_path} & {wt_path} ({len(words_list)} words)')

    else:  # external
        ext_src = args.external or manifest.get('meta', {}).get('externalVoiceover')
        if not ext_src:
            raise SystemExit('narration.py: --mode external requires --external <file_or_dir> or meta.externalVoiceover')
        ext_path = Path(ext_src)
        if not ext_path.is_absolute():
            ext_path = (proj_dir / ext_path).resolve()
        if not ext_path.exists():
            raise SystemExit(f'narration.py: external audio source not found: {ext_path}')

        if ext_path.is_dir():
            clips = sorted(p for p in ext_path.iterdir() if p.is_file() and p.suffix.lower() in AUDIO_EXTS)
            if not clips:
                raise SystemExit(f'narration.py: no audio files found in {ext_path}')
            if not subtitles:
                subtitles = [
                    {'id': f'sub_{i:02d}', 'start': 0.0, 'end': 1.0, 'text': p.stem, 'speaker': None, 'pauseBefore': 0.0, 'pauseAfter': 0.2}
                    for i, p in enumerate(clips, 1)
                ]
                orig_subs = json.loads(json.dumps(subtitles))
            if len(clips) != len(subtitles):
                raise SystemExit(f'narration.py: found {len(clips)} clips in {ext_path}, but case.json has {len(subtitles)} subtitle beats')
            beats_dir = out_dir / 'narration_beats'
            beats_dir.mkdir(parents=True, exist_ok=True)
            norm_clips = []
            for idx, c in enumerate(clips, 1):
                dst = beats_dir / f'beat_{idx:02d}.wav'
                normalize_wav_48k_stereo(c, dst)
                norm_clips.append(dst)
            words_list = []
            new_subs, master_dur = assemble_master_from_clips(subtitles, norm_clips, wav_path, words_out=words_list)
            word_timings = {'version': 1, 'mode': 'external', 'words': words_list}
        else:
            master_dur = normalize_wav_48k_stereo(ext_path, wav_path)
            if subtitles:
                orig_end = max(0.1, float(subtitles[-1].get('end', master_dur)))
                scale = master_dur / orig_end
                new_subs = []
                for s in subtitles:
                    ns = dict(s)
                    ns['start'] = round(float(s['start']) * scale, 3)
                    ns['end'] = round(max(ns['start'] + 0.1, float(s['end']) * scale), 3)
                    new_subs.append(ns)
            else:
                new_subs = []
            word_timings = build_estimated_word_timings(new_subs, 'external')

        write_word_timings(word_timings, wt_path)
        if new_subs:
            write_srt(new_subs, srt_path)
            print(f'  wrote {srt_path} & {wt_path} ({len(word_timings["words"])} words)')
        else:
            print(f'  wrote {wt_path}')
        voiceover_rel = os.path.relpath(wav_path, proj_dir).replace('\\', '/')
        updated = sync_manifest(manifest, orig_subs, new_subs, master_dur, 'external', voiceover_rel) if not args.no_sync else manifest
        print(f'narration.py [external]: normalized -> {wav_path} ({master_dur:.2f}s, 48kHz stereo PCM16)')

    # Resolve any wordTrigger locks against the exact emitted word_timings.json
    if not args.no_sync and word_timings.get('words'):
        updated = resolve_word_triggers(updated, word_timings)

    if not args.no_sync and not args.dry_run:
        tmp_case = case_path.with_suffix('.json.tmp')
        tmp_case.write_text(json.dumps(updated, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        os.replace(tmp_case, case_path)
        print(f'  synced {case_path} (duration={updated["meta"]["duration"]:.2f}s, shots={len(updated.get("shots", []))})')
    return 0


if __name__ == '__main__':
    sys.exit(main())
