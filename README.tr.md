# S2F-Case-File (`v0.0.1`)

[English](README.md) | **Türkçe** | [Değişiklik Günlüğü](CHANGELOG.md)

**S2F-Case-File**, tek bir dava fikrini, `/grill-me` röportajını veya yerel kanıt klasörünü etkileşimli 3D dedektif inceleme panosuna ve yayın kalitesinde `16:9` / dikey `9:16` belgesel videosuna dönüştüren sıfır-kurulumlu Three.js hikâye motoru ve Agent Skill'idir.

---

## Görsel Vitrin (*The North Line — Case #407*)

| 3D Açılış & Tepe Lambası | 16:9 Kanıtlar & Metal Zincir | Portrait-Native 9:16 (Sıfır Siyah Bant) |
|---|---|---|
| ![Açılış Karesi](skills/casefile/assets/examples/north-line-407/shot_01.png) | ![Arka Yüz & Zincir](skills/casefile/assets/examples/north-line-407/renders/north-line-407-1080p_verify/v_04_33.30s.png) | ![9:16 Dikey Kadraj](skills/casefile/assets/examples/north-line-407/renders/north-line-407-reel_verify/v_02_13.03s.png) |

### Gerçek 3D Ön-Çekim Storyboard (Kapı 2)
![Kapı 2 Storyboard](skills/casefile/assets/examples/north-line-407/storyboard_sheet.png)

### 4 Kalibreli Işık Modu
![4 Işık Modu](skills/casefile/assets/examples/north-line-407/mood_comparison.png)

---

## Öne Çıkan Özellikler

- **3 Yüzey & Çoklu Pano (`boards[]`):** `fine-cork`, `dark-felt` ve `slate-board` yüzeyleri; `compact`–`mega-wall` boyutları; panoya yapışık 180° çift yüz dönüşü ve panolar arası ipli çoklu pano desteği.
- **18 Fiziksel 3D Delil Türü:** `manila_folder`, 3D sayfa çeviren `multi_page_dossier`, 3D objeli `evidence_bag`, `polaroid`, `newspaper_clipping`, `call_log`, `chat_printout`, `bank_statement`, `id_card`, `audio_cassette`, `contradiction_card`, `folded_route_map`, `receipt`, `sticky_note` ve fazlası.
- **Sıfır Clipping Fizik & İşaretleme:** Çakışma duyarlı Z-yığınlama, kağıt üstünden atlayan gölgeli ipler (`yarn`, `rubber_band`, `twine`, metal `chain`), canlı `cutAt` kesme ve fosforlu/mumlu kalem, sansür, damga araçları.
- **13 Kamera Hareketi & Dikey `9:16`:** Semantik `focus`/`compare`/`rack-focus`/`panoramic-sweep`, kişi bazlı `spotlightEntity` odaklama ve ekranı dolduran `9:16` kadraj.
- **Ses & Kelime Senkronu:** 7 müzik profili, Oda IR yankılı 34 organik 3D foley, `-14 LUFS` mastering ve `word_timings.json` kelime bazlı tetikleme.
- **3 Onay Kapılı Akış:** Final render (**Kapı 3**) öncesi **Kapı 1** (`story.md`) ve **Kapı 2** (`storyboard.py`) onayı zorunludur.

---

## Kurulum & Hızlı Başlangıç

Antigravity içinde `/S2F-Case-File` komutuyla çağrılır (skill dizini: `skills/casefile/`).

```bash
# 1. Opsiyonel: yerel kanıt klasörünü tara (tarih, kişi, kaynak çıkarımı)
python skills/casefile/scripts/ingest.py ./raw_evidence --out ./my-case

# 2. Kapı 2: gerçek 3D storyboard üret
python skills/casefile/scripts/storyboard.py ./my-case

# 3. Kapı 3: kelime senkronlu ses + BT.709 MP4 render (-14 LUFS)
python skills/casefile/scripts/narration.py ./my-case --mode tts
python skills/casefile/scripts/capture.py ./my-case clip:timeline=36,30 --size 1080p --quality normal --codec h264 --audio
```

**Gereksinimler:** Python 3.10+ (`numpy`, `Pillow`, `playwright`), Chrome ve `ffmpeg`/`ffprobe`. Opsiyonel: `edge-tts`, `pymupdf`. MIT Lisansı.
