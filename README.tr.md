# S2F-Case-File

[![Sürüm](https://img.shields.io/badge/s%C3%BCr%C3%BCm-v0.0.2-a8161a?style=flat-square)](CHANGELOG.md)
[![Three.js](https://img.shields.io/badge/Three.js-r187-000000?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E?style=flat-square&logo=javascript&logoColor=000)](skills/casefile/assets/lib/)
[![HTML5](https://img.shields.io/badge/HTML5-WebGL2%20%2F%20Canvas2D-E34F26?style=flat-square&logo=html5&logoColor=fff)](skills/casefile/assets/templates/board-3d/index.html)
[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=fff)](skills/casefile/scripts/)
[![FFmpeg](https://img.shields.io/badge/FFmpeg-H.264%20%2F%20H.265%20%2F%20-14%20LUFS-007808?style=flat-square&logo=ffmpeg&logoColor=fff)](skills/casefile/scripts/capture.py)
[![Lisans](https://img.shields.io/badge/lisans-AGPL--3.0-blue?style=flat-square)](LICENSE)

[**English (README.md)**](README.md) | **Türkçe** | [Değişiklik Günlüğü (v0.0.2)](CHANGELOG.md)

**S2F-Case-File**, tek bir dava fikrini, `/grill-me` röportajını veya yerel kanıt klasörünü etkileşimli 3D dedektif inceleme panosuna ve yayın kalitesinde `16:9` / dikey `9:16` belgesel videosuna dönüştüren sıfır-kurulumlu Three.js hikâye motoru ve Agent Skill'idir.

---

## Video Demoları & Görsel Vitrin (*The North Line — Case #407*)

| 16:9 Yatay (`1920x1080` · 24.0 MB) | 9:16 Dikey (`1080x1920` · 23.5 MB) |
|---|---|
| [![16:9 Önizleme](docs/preview-16x9.gif)](skills/casefile/assets/examples/north-line-407/renders/north-line-407-1080p.mp4)<br>[▶ 16:9 MP4 İzle / İndir](skills/casefile/assets/examples/north-line-407/renders/north-line-407-1080p.mp4) | [![9:16 Önizleme](docs/preview-9x16.gif)](skills/casefile/assets/examples/north-line-407/renders/north-line-407-reel.mp4)<br>[▶ 9:16 MP4 İzle / İndir](skills/casefile/assets/examples/north-line-407/renders/north-line-407-reel.mp4) |

| 3D Açılış & Tepe Lambası | 16:9 Arka Yüz, Metal Zincir & Delil Poşeti | Portrait-Native 9:16 (Sıfır Siyah Bant) |
|---|---|---|
| ![Açılış Karesi](skills/casefile/assets/examples/north-line-407/shot_01.png) | ![Arka Yüz & Zincir](skills/casefile/assets/examples/north-line-407/renders/north-line-407-1080p_verify/v_04_33.30s.png) | ![9:16 Dikey Kadraj](skills/casefile/assets/examples/north-line-407/renders/north-line-407-reel_verify/v_02_13.03s.png) |

### Gerçek 3D Ön-Çekim Storyboard (Kapı 2) & 4 Işık Modu
![Kapı 2 Storyboard](skills/casefile/assets/examples/north-line-407/storyboard_sheet.png)
![4 Işık Modu](skills/casefile/assets/examples/north-line-407/mood_comparison.png)

---

## Öne Çıkan Özellikler

- **3 Yüzey & Çoklu Pano (`boards[]`):** `fine-cork`, `dark-felt` ve `slate-board` yüzeyleri; `compact`–`mega-wall` boyutları; panoya yapışık 180° çift yüz dönüşü ve panolar arası ipli çoklu pano desteği.
- **19 Fiziksel 3D Delil Türü & Kesilmiş Objeler:** `manila_folder`, 3D sayfa çeviren `multi_page_dossier`, 3D objeli `evidence_bag`, `polaroid`, `newspaper_clipping`, `call_log`, `chat_printout`, `bank_statement`, `id_card`, `audio_cassette`, `contradiction_card`, `folded_route_map`, `receipt`, `sticky_note` ve magenta arka plan kesimli **`cutout_prop`** (`extract_cutout.py`).
- **4 Çıktı Modu & Ses Önizleme:** `16:9` / `9:16` MP4 (`capture.py`), etkileşimli **Kaydırmalı Web Dosyası** (`?mode=scroll`), toplu **4:5 / 3:4 / 16:9 Karusel & Kapak** (`render_posters.py`) ve çevrimdışı **Ses/Müzik Önizleme** (`audition.py`).
- **Sıfır Clipping Fizik & İşaretleme:** Çakışma duyarlı Z-yığınlama, kağıt üstünden atlayan gölgeli ipler (`yarn`, `rubber_band`, `twine`, metal `chain`), canlı `cutAt` kesme ve fosforlu/mumlu kalem, sansür, damga araçları.
- **13 Kamera Hareketi & Dikey `9:16`:** Semantik `focus`/`compare`/`rack-focus`/`panoramic-sweep`, kişi bazlı `spotlightEntity` odaklama ve ekranı dolduran `9:16` kadraj.
- **Ses & Kelime Senkronu:** 7 müzik profili, Oda IR yankılı 34 organik 3D foley, `-14 LUFS` mastering ve `word_timings.json` kelime bazlı tetikleme.
- **3 Onay Kapılı Akış:** Final render (**Kapı 3**) öncesi **Kapı 1** (`story.md`) ve **Kapı 2** (`storyboard.py`) onayı zorunludur.

---

## Kurulum & Hızlı Başlangıç

Antigravity içinde `/S2F-Case-File` ile çağrılır (CLI ile tek satır kurulum: `npx skills add wispeldev/S2F-Case-File`).

```bash
# 1. Opsiyonel: yerel kanıt klasörünü tara (tarih, kişi, kaynak çıkarımı)
python skills/casefile/scripts/ingest.py ./raw_evidence --out ./my-case

# 2. Kapı 2: gerçek 3D storyboard üret
python skills/casefile/scripts/storyboard.py ./my-case

# 3. Kapı 3: kelime senkronlu ses + BT.709 MP4 render (-14 LUFS)
python skills/casefile/scripts/narration.py ./my-case --mode tts
python skills/casefile/scripts/capture.py ./my-case clip:timeline=36,30 --size 1080p --quality normal --codec h264 --audio
```

**Gereksinimler:** Python 3.10+ (`numpy`, `Pillow`, `playwright`), Chrome ve `ffmpeg`/`ffprobe`. Opsiyonel: `edge-tts`, `pymupdf`. AGPL-3.0 Lisansı.
