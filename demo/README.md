# The demo film ("the loop in 80 seconds")

One film page, three languages: `film.html?lang=ar|fr|en` (1920 × 1080, every pixel a function of time,
`window.__seek(t)`). The voice is Gemini TTS (`gemini-3.8-flash-tts`, voice Sulafat); the pictures are real app
screens captured headless and real frames of films drawn by the kit's own film stage. Nothing generated is kept
here: it all goes to `demo/.work/` (git-ignored).

What is illustrative: the chat panel ("your AI assistant / any AI chat") is a generic mock, not app UI; the assistant's
reply, its marks and the child's film come from synthetic inputs written in `capture/capture.mjs`, and the fr/en lesson
film is a short film made for the demo. All of them run through the real app and the real film stage; there is no real
assistant output and no child data.

| File | What it does |
|---|---|
| `script/<lang>.json` | the narration, one request per line (`tools/gemini_tts.mjs` format). Arabic is the approved wording |
| `voice_check.py` | local Whisper (mlx-whisper): `trim` cuts director's notes read aloud and extra words; `tidy` cuts stray blips, long tails and pauses over 0.55 s; `check` compares every line with the script (+ an onset guard for clipped first words); `gaps` lists real speech gaps over 0.6 s |
| `capture/capture.mjs` | the app's real screens at 390 × 844 @2x (`capture/lessons.json`: synthetic lessons, no child data) |
| `capture/photo.py` | a phone photo of the marked check sheet (fed to the app's photo panel) |
| `capture/film_inputs.py`, `capture/films.mjs` | the lesson film and the child's film (`slk.py video`), frames through `__seek` |
| `build_data.py` | `.work/<lang>/film-data.js`: line times + cue words (from Whisper word times) + frame counts |
| `film.html` | the film (uses `tools/motion.js`; the front page's loop ring is its spine) |
| `mix.py` | music bed (`tools/music.py`, lo-fi 94 bpm), sparse SFX (`tools/sfx_pro.py`), ducking, -16 LUFS master |
| `captions.py` | `demo-<lang>.vtt` (script words, Western digits) |
| `qc.mjs` | a frame every 0.5 s + contact sheets, headless |
| `build.sh` | all of the above, then `tools/render_stream.mjs` and a 1280 × 720 H.264/AAC draft |

```bash
FFMPEG=/path/to/ffmpeg ENV_FILE=/path/to/.env GENAI_DIR=/folder/with/node_modules/@google/genai \
MLX_PY=/path/to/python-with-mlx-whisper PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core \
CHROME=/path/to/chrome  demo/build.sh ar fr en       # `npm install playwright-core` anywhere is enough
STEPS="data mix captions render" demo/build.sh fr    # after a script or film.html change, without new voice
node demo/qc.mjs fr /tmp/qc-fr                       # look at the contact sheets before rendering
```

A changed line: edit `script/<lang>.json`, delete `.work/<lang>/voice/req-<id>*.wav` and `align-<id>.json`, run the
`voice` step (only that take is generated), then `check data mix captions render`. The end card's address is
`DEMO_URL` (default `studyloopkit.org`), the same in every language. After the final encode, `STEPS=clean` removes the
masters and film frames (`.work/render`, `.work/frames`); the voice takes stay.

## On the front page
The published files are `assets/home/demo/demo-<lang>.mp4` (the 1280 × 720 draft, ≤ 6 MB, faststart),
`demo-<lang>.vtt` and `poster-<lang>.webp` (1280 × 720, ≤ 80 KB; a frame of the "23 kinds of exercises" wall,
taken from the 1080p master: ar 30.3 s cropped `crop=1440:810:480:30`, fr 29.7 s, en 27.4 s). Each language's hero in
`index.html` links to its film (`#<lang>-demo`, `preload="none"`, captions on). After a new render, copy the three
kinds of file there and update the lengths said on the button and the caption, and the download size:
`tests/test_home.py` fails when a length is off by more than 5 s or a size by more than 0.06 MB.
