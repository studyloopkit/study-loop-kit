---
name: voice-and-audio
description: >-
  Produces narrated voiceovers, background music, sound design, ducked mixes and -14 LUFS mastered audio for
  the Study Loop Kit's rendered explainer videos with tools/voice_pipeline.py, tools/gemini_tts.mjs,
  tools/edgeloud.py, tools/pauses.py, tools/music.py, tools/sfx_pro.py, tools/duckmix.py and tools/master.py
  (Arabic numbers spoken as words, cut-edge checks, calm sound effects). Use only when the parent asks for a
  recorded voice, music or an MP4 film. The lesson film's voice is chosen by the study-loop skill by itself.
---

# Voice & Audio Pipeline — TTS, QC, Music, SFX & Mastering

> **Optional extra.** Start with [`skills/study-loop/SKILL.md`](../study-loop/SKILL.md). The study app voices items itself with a key pasted in Settings; this skill is for films and command-line voice work.

Turns a narration script + `sfx_cues.json` into a clean, non-fatiguing, broadcast-ready soundtrack for explainer videos.

> **API Key Note:** Background music (`music.py`), SFX (`sfx_pro.py`), ducking (`duckmix.py`), and mastering (`master.py`) run **100% locally with zero API keys**. Only `voice_pipeline.py` (Gemini TTS) requires `GEMINI_API_KEY` in `.env` (see `.env.example`).

---

## 1. Mandatory Rule: Arabic TTS Numbers-as-Words

**NEVER leave raw digits (`0-9` or Eastern digits) inside Arabic narration lines in `script.json`!**
Arabic TTS models frequently switch to dialect, swallow vowels, or misread years like `1954` or ordinals like `3`.

- **On-screen (film scripts, captions, PDFs, Study App):** Keep **Western digits `0-9`** (`1954`, `5 جويلية 1962`, `3`).
- **Spoken script (`script.json` for TTS):** Spell every number, date, and score as **full vowelled Arabic words**:
  - `1954` -> `أَلفٍ وتِسعُمِئَةٍ وأَربَعٍ وخَمسين`
  - `8 ماي 1945` -> `الثّامِنَ مِن ماي أَلفٍ وتِسعُمِئَةٍ وخَمسٍ وأَربَعين`
  - `5 جويلية 1962` -> `الخامِسَ مِن جويلِيَة أَلفٍ وتِسعُمِئَةٍ واثنَتَينِ وسِتّين`
  - `3` -> `ثَلاثَة` / `الثّالِثَة`

`tools/voice_pipeline.py` enforces this automatically during pre-check and blocks raw digits in Arabic lines (pass `--allow-digits` only if you deliberately need to bypass it).

---

## 2. Voiceover Script (`script.json`) & Pipeline CLI

Place `script.json` inside a voice working directory (e.g., `subjects/<subject>/round-1/voice_proj/`):

```json
{
  "voices": {
    "narrator": { "voice": "Sulafat", "style": "Warm, clear Modern Standard Arabic teacher for a 9-year-old, unhurried pace." }
  },
  "requests": [
    {
      "id": "r01",
      "lines": [
        { "id": "n01", "who": "narrator", "text": "أَهلاً بِكُم في رِحلَةِ التّاريخِ!" },
        { "id": "n02", "who": "narrator", "text": "في الأَوَّلِ مِن نوفَمبَر أَلفٍ وتِسعُمِئَةٍ وأَربَعٍ وخَمسين انْدَلَعَتِ الثَّورَةُ." }
      ]
    }
  ]
}
```

Constraints enforced by `tools/voice_pipeline.py`:
- At most **2 speakers per request** (Gemini multi-speaker TTS limit — split into multiple requests if needed).
- Every line `id` must be globally unique. **Whenever you reword a line, give it a new `id`** or pass `--force` so an old take is not silently reused.

Run the pipeline:
```bash
# Preview requests & run Arabic raw-digit pre-check without calling API
python3 tools/voice_pipeline.py <voice_dir> --dry-run

# Full pipeline: pre-check -> tts -> qa -> align -> build -> edgeloud QC
python3 tools/voice_pipeline.py <voice_dir> --step all --env .env

# Individual steps or targeted re-recording:
python3 tools/voice_pipeline.py <voice_dir> --step tts --only r02 --force --env .env
python3 tools/voice_pipeline.py <voice_dir> --step qc
```

---

## 3. Cut-Edge Voice QC (`edgeloud.py` & `pauses.py`)

TTS aligners occasionally cut into the first or last syllable of a line. After `build` (or `--step qc`), `voice_pipeline.py` runs `tools/edgeloud.py` automatically:

```bash
python3 tools/edgeloud.py <voice_dir>/timing.json <voice_dir>/voice
```

If any line is flagged as **loud at a cut edge**:
1. Inspect real silences inside the full request recording:
   ```bash
   python3 tools/pauses.py <voice_dir>/voice/req-r01.wav <from_sec> <to_sec>
   ```
2. Adjust the line boundaries in `<voice_dir>/voice/align-r01.json` to land inside genuine silence.
3. Rebuild and re-verify:
   ```bash
   python3 tools/voice_pipeline.py <voice_dir> --step build
   python3 tools/voice_pipeline.py <voice_dir> --step qc
   ```

---

## 4. Background Music (`tools/music.py`)

Synthesizes seamless loopable 48 kHz stereo music in pure numpy (no copyright issues, no external files):

```bash
# List available styles (lofi, ambient, house, garage, synthwave, techno)
python3 tools/music.py --list

# Calm warm bed for educational explainers (recommended: lofi or ambient)
python3 tools/music.py --style lofi --bpm 92 --bars 8 --key C --scale major --seed 7 --out music.wav
```

---

## 5. Sound Effects (`tools/sfx_pro.py`) — Calm vs. Hype Density

The kit's lesson films place their own quiet sounds (`app/core/filmsfx.js`, `python3 slk.py video --mix`). For a hand-made film, write the cues yourself (`sfx_cues.json`: `[{t, sfx, gain, pan?, dir?, dur?}]`) at each camera move, stamp, reveal and timeline stop.

Render the SFX layer:
```bash
python3 tools/sfx_pro.py sfx_cues.json --dur <DURATION_SEC> --out sfx.wav

# Optional: audition all 27 synthesized sounds
python3 tools/sfx_pro.py sfx_cues.json --dur 1 --bank /tmp/sfxbank/
```

### Mandatory Density Rule: Calm Educational vs. Hype Ad

| Register | Target Use | Cues / sec | SFX vs Music Bed | Mix Weight |
|---|---|---|---|---|
| **Calm Explainer (DEFAULT for kids)** | Lessons, revision videos, walkthroughs | **<= 0.35 / s** | **10–12 dB under music** | `bed = music + 0.30 * sfx` |
| **Hype Ad / Promo** | High-energy teasers, trailers | 1–4 / s | ~4 dB under music | `bed = music + 0.60 * sfx` |

In educational videos, place SFX **only on real visual beats** (camera transitions, stamp slams, answer reveals, finale medal). Never put a pop or blip on every single word or bullet row — and keep SFX tails out of the first syllable of speech.

---

## 6. Combine Bed, Voice Ducking (`duckmix.py`) & Mastering (`master.py`)

```bash
# 1. Combine loopable music + calm SFX layer (0.30 scale) into bed.wav (matching video duration)
ffmpeg -y -stream_loop -1 -i music.wav -i sfx.wav \
  -filter_complex "[0:a]volume=1.0[m];[1:a]volume=0.30[s];[m][s]amix=inputs=2:duration=shortest:normalize=0" \
  -ar 48000 -ac 2 bed.wav

# 2. Duck the bed automatically under voice narration (-9 dB ducking, smooth fade-out)
python3 tools/duckmix.py --voice <voice_dir>/voice.wav --bed bed.wav \
  --end <DURATION_SEC> --music-vol 0.55 --duck-db 9 --fade 2.5 --out mix.wav

# 3. Two-pass EBU R128 loudness master (-14 LUFS for YouTube/classroom, TP -1.5 dBTP)
python3 tools/master.py mix.wav --target youtube --out master.wav
# (Use --target social for -11 LUFS vertical Reels/Shorts)

# 4. Mux final audio onto rendered MP4
ffmpeg -y -i film_silent.mp4 -i master.wav -c:v copy -c:a aac -b:a 192k -shortest film_final.mp4
```

> **Note:** Always remind the parent to listen to a 10-second preview on phone speakers or headphones before sharing, because automated checks verify loudness and cut edges but not musical taste.
