# Formats, Portrait-Native `9:16`, Chaptered Capture & Smart Video Export

One `case.json` manifest renders cleanly across YouTube `16:9`, portrait-native `9:16` Reels/Shorts/TikTok (with zero
dead black bars!), square `1:1`, `4:5` feeds, and 4K masters — with isolated zero-RGB-leak calibration, smart H.264 /
H.265 compression, and modular long-form `--chapter` / `--stitch-chapters` rendering.

---

## 1. Browser Harness URL Flags (`templates/board-3d/harness.js`)

| Query Flag | Purpose | Example |
|---|---|---|
| `?size=WxH` | Exact fixed render pixel dimensions (scaled to fit viewport) | `?size=1080x1920` |
| `?aspect=W:H` | Constrains viewport to the largest frame of that aspect | `?aspect=9:16` |
| `?safe=all\|meta\|tiktok\|shorts` | Draws platform UI dead-zone overlay guides in live preview | `?aspect=9:16&safe=all` |
| `?mood=NAME` | Overrides `meta.mood` (`noir-tungsten`, `cold-case`, `amber-archive`, `night-raid`) | `?mood=cold-case` |
| `?ss=N` | Supersampling scale multiplier (e.g. `?ss=2`) | `?ss=2` |
| `?res=N` | Print texture resolution multiplier (`setPrintScale`) | `?res=1.5` |
| `?subtitles=0\|1` | Toggles DOM subtitle bar visibility | `?subtitles=1` |
| `?capture` | Hides interactive player HUD for clean automated capture | `?capture&size=1920x1080` |
| `?test` | Loads isolated material/lighting test card under final lamp & DoF | `?test` |
| `?diag=key` | Diagnostic key-light-only shadow inspection mode | `?diag=key` |
| `?dof=debug` | Visualizes `CasePost` Circle-of-Confusion focus band vs. near/far blur | `?dof=debug` |

---

## 2. `capture.py --size` Presets & Video Targets

| `--size` Name | Pixel Output | Aspect | Typical Destination |
|---|---|---|---|
| `1080p` *(default)* | `1920x1080` | `16:9` | YouTube, desktop widescreen |
| `720p` | `1280x720` | `16:9` | Fast review / X standard |
| `1440p` | `2560x1440` | `16:9` | High-bitrate YouTube master |
| `4k` | `3840x2160` | `16:9` | 4K archive master |
| `reel` / `shorts` / `tiktok` / `story` / `vertical` | `1080x1920` | `9:16` | YouTube Shorts, Reels, TikTok (portrait-native fill!) |
| `reel-hd` | `1440x2560` | `9:16` | High-res vertical master |
| `feed` / `portrait` / `4:5` | `1080x1350` | `4:5` | Instagram / LinkedIn vertical feed |
| `grid` | `1080x1440` | `3:4` | Profile grid / portrait post |
| `square` | `1080x1080` | `1:1` | Square social post |
| `ultrawide` | `2560x1080` | `21:9` | Ultrawide banner / cinema crop |
| `scope` | `2048x858` | `2.39:1` | Anamorphic scope master |
| `WxH` or `W:H` | Custom | Custom | Any explicit dimension or ratio |

---

## 3. Smart Compression: `--quality` & `--codec` Presets (`capture.py`)

When CLI flags are omitted, `capture.py` reads defaults from `case.json` `meta.quality` (`normal`) and `meta.codec`
(`h264`). Every MP4 outputs `yuv420p` tagged `bt709` (`tv` range) with `+faststart` and reports exact **MB and Mbps**.

### H.264 (`--codec h264`, `libx264`, `-profile:v high`, Universal Compatibility)
| `--quality` | FFmpeg Encoder Flags | Typical Size (~35s 1080p / 9:16) | Best For |
|---|---|---|---|
| `low` | `-crf 28 -maxrate 3000k -bufsize 6000k -preset fast -g 60` | ~8–13 MB | Fast drafts, chat previews |
| `normal` *(default)* | `-crf 23 -maxrate 5500k -bufsize 11000k -preset slow -g 60` | **~15–25 MB** | Crisp YouTube & social delivery |
| `high` | `-crf 18 -maxrate 16000k -bufsize 32000k -preset slow -g 60` | ~40–65 MB | Archival masters & NLE finishing |

### H.265 / HEVC (`--codec h265` or `--codec hevc`, `libx265`, `-tag:v hvc1`)
| `--quality` | FFmpeg Encoder Flags | Typical Size (~35s 1080p / 9:16) | Best For |
|---|---|---|---|
| `low` | `-crf 31 -preset fast -x265-params keyint=60:min-keyint=60:scenecut=0` | ~5–9 MB | Ultra-compact mobile sharing |
| `normal` | `-crf 26 -preset medium -x265-params keyint=60:min-keyint=60:scenecut=0` | ~10–18 MB | Compact crisp delivery on modern devices |
| `high` | `-crf 20 -preset slow -x265-params keyint=60:min-keyint=60:scenecut=0` | ~25–42 MB | Space-efficient high-fidelity archive |

### Zero RGB Calibration Leak Architecture
1. `capture.py` encodes a **dedicated 1-frame throwaway `VideoEncoder` (`cal.h264`)** and measures its color matrix.
2. It then instantiates a **brand-new `VideoEncoder`** encoding ONLY real scene frames `0..n-1` into `raw.h264`.
3. `verify_no_cal_leak()` inspects frame 0 of the final MP4 to guarantee zero RGB calibration pixels leaked.

---

## 4. Portrait-Native `9:16` & `SAFE_AREAS` Contract (`assets/lib/case-contract.js`)

| Aspect | `top` | `bottom` | `left` | `right` | `subtitleMaxWidth` | `subtitleBottom` |
|---|---|---|---|---|---|---|
| `16:9` | `0.06` | `0.08` | `0.06` | `0.06` | `0.78` | `0.075` |
| `9:16` | `0.15` | `0.35` | `0.111` | `0.178` | `0.68` | `0.365` |
| `1:1` | `0.08` | `0.10` | `0.07` | `0.07` | `0.82` | `0.09` |
| `4:5` | `0.08` | `0.12` | `0.07` | `0.07` | `0.82` | `0.11` |

On `1080x1920` vertical exports (`aspect < 0.8`), `CameraDirector` enforces portrait-native board fill (~82–96% vertical
height via `portraitMode: 'auto' | 'pan-strip' | 'fill-height' | 'vertical-board'`) so wide shots sweep smoothly across
the active wall instead of shrinking into dead black bars, while closeups frame tightly inside the clear upper-middle
safe window.

---

## 5. Chaptered Long-Form Capture (`--chapter` & `--stitch-chapters`)

For multi-minute or multi-act documentaries, declare `chapters[]` in `case.json` (`{ id, title, start, end, mood? }`)
and render each chapter cleanly with exact frame counts, audio windows, and time-shifted burned subtitles:

```bash
# Render individual chapters (e.g. for fast iteration or long documentaries)
python <skill_dir>/scripts/capture.py <project> --chapter act_01 --size 1080p --quality normal --audio
python <skill_dir>/scripts/capture.py <project> --chapter act_02 --size 1080p --quality normal --audio

# Stitch all rendered chapter MP4s in case.json chapters[] order via FFmpeg concat
python <skill_dir>/scripts/capture.py <project> --stitch-chapters --stitch-out final_doc.mp4
```

---

## 6. Standard Capture & Export Commands (`scripts/capture.py`)

```bash
# Diagnostic stills
python <skill_dir>/scripts/capture.py <project> overview climax key mood=cold-case
python <skill_dir>/scripts/capture.py <project> time=14.5,30 --size 1080p

# Full 16:9 production render (normal H.264 ~15-25 MB/35s) with -14 LUFS audio
python <skill_dir>/scripts/capture.py <project> clip:timeline=36,30 --size 1080p --quality normal --codec h264 --audio --verify-frames 4

# Portrait-native 9:16 Shorts/Reels cut in compact H.265/HEVC with burned subtitles & WAV stems
python <skill_dir>/scripts/capture.py <project> reel:timeline=36,30 --size reel --quality normal --codec h265 --audio --burn-subtitles --export-stems <project>/stems --verify-frames 4
```

- `--verify-frames N` extracts `N` sampled frames and asserts exact expected frame count (`round(duration * fps)`).
- `--ss 2` enables 2x supersampling during capture for ultra-crisp typewriter & newsprint text.
- `--music PATH --music-fade 2.0` attaches external music with smooth fade-in/out and voiceover sidechain ducking.
