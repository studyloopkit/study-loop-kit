#!/bin/bash
# Study Loop Kit demo film: voice -> check -> captures -> film data -> mix -> render (one language or all).
#   demo/build.sh [ar|fr|en ...]                 everything (voice calls only for takes that do not exist yet)
#   STEPS="data mix render" demo/build.sh fr     only some steps: voice check capture films data mix captions render clean
#   OUT=/some/dir demo/build.sh                  where the draft MP4s go (default demo/.work/out)
# Needs: node + playwright-core ($PLAYWRIGHT_CORE: its folder; `npm install playwright-core` anywhere is enough) + Google
# Chrome ($CHROME: the binary), python3 + numpy, ffmpeg ($FFMPEG), a .env with Gemini keys
# ($ENV_FILE), an @google/genai install ($GENAI_DIR: a folder whose node_modules has it), and for the transcript check
# a python with mlx-whisper ($MLX_PY). Generated files stay in demo/.work/ (git-ignored).
set -euo pipefail
KIT="$(cd "$(dirname "$0")/.." && pwd)"
DEMO="$KIT/demo"; W="$DEMO/.work"
export FFMPEG="${FFMPEG:-$(command -v ffmpeg || true)}"
ENV_FILE="${ENV_FILE:-$KIT/.env}"
GENAI_DIR="${GENAI_DIR:-$KIT}"
MLX_PY="${MLX_PY:-python3}"
OUT="${OUT:-$W/out}"
STEPS="${STEPS:-voice check capture films data mix captions render}"
LANGS="${*:-ar fr en}"
has() { [[ " $STEPS " == *" $1 "* ]]; }
mkdir -p "$W" "$OUT"

for L in $LANGS; do
  echo "=== $L"
  mkdir -p "$W/$L"
  if has voice; then
    cp "$DEMO/script/$L.json" "$W/$L/script.json"
    # TTS (gemini-3.8-flash-tts, Sulafat) for missing takes only, then trim read-aloud notes, align, build
    (cd "$GENAI_DIR" && node "$KIT/tools/gemini_tts.mjs" tts --dir "$W/$L" --env "$ENV_FILE")
    HF_HUB_OFFLINE=1 "$MLX_PY" "$DEMO/voice_check.py" trim "$W/$L"
    # stray blips before/after the line, long tails, pauses > 0.55 s inside a line
    "$MLX_PY" "$DEMO/voice_check.py" tidy "$W/$L"
    (cd "$GENAI_DIR" && node "$KIT/tools/gemini_tts.mjs" align --dir "$W/$L" --env "$ENV_FILE" && node "$KIT/tools/gemini_tts.mjs" build --dir "$W/$L" --env "$ENV_FILE")
  fi
  if has check; then
    HF_HUB_OFFLINE=1 "$MLX_PY" "$DEMO/voice_check.py" check "$W/$L"   # transcript + onset guard
    "$MLX_PY" "$DEMO/voice_check.py" gaps "$W/$L"                     # real speech-to-speech silences in voice.wav
  fi
  if has capture; then node "$DEMO/capture/capture.mjs" "$L"; fi
  if has films; then
    # the lesson film (the kit's film stage) and the child's film from the captured reply
    python3 "$DEMO/capture/film_inputs.py" "$L"
    if [ "$L" = ar ]; then LF="$KIT/examples/history-3ap-film/film.html"; SEG="b1:0.5-2.5 b8:0.4-6.4"
    else
      LF="$W/film-$L/film.html"; SEG="b1:0.5-2.5 b3:0.3-6.3"
      python3 "$KIT/slk.py" video "$W/film-$L/outline.json" "$W/film-$L/narration.json" --lesson "$W/film-$L/lesson.json" -o "$LF" --no-storyboard >/dev/null
    fi
    node "$DEMO/capture/films.mjs" "$LF" "$W/frames/$L/lesson" $SEG
    python3 "$KIT/slk.py" video "$W/child-$L/outline.json" "$W/child-$L/narration.json" --lesson "$W/child-$L/lesson.json" -o "$W/child-$L/film.html" --no-storyboard >/dev/null
    # demo-only: the film stage puts an effect's band at top 0, which crosses the museum frame's top border (y 20-30);
    # move the band inside the mat and the banded board a little lower. The kit's film stage is not changed.
    python3 - "$W/child-$L/film.html" <<'PY'
import sys
p = sys.argv[1]; s = open(p, encoding="utf-8").read()
css = '<style id="demo-band-fix">.fs-museum .fs-band{top:46px}.fs-museum .fs-board.fs-banded{transform:translateY(64px) scale(.86)}</style>'
if 'id="demo-band-fix"' not in s:
    s = s.replace("</head>", css + "</head>", 1)
    open(p, "w", encoding="utf-8").write(s)
PY
    # the child's film: b1 = the child's own answer boxed (before the key is shown), b2 = the same question, the right way
    node "$DEMO/capture/films.mjs" "$W/child-$L/film.html" "$W/frames/$L/child" b1:45%-73% b2:40%-96%
  fi
  if has data; then python3 "$DEMO/build_data.py" "$L"; fi
  if has mix; then python3 "$DEMO/mix.py" "$L"; fi
  if has captions; then python3 "$DEMO/captions.py" "$L" && cp "$W/$L/demo-$L.vtt" "$OUT/"; fi
  if has render; then
    ln -sf film.html "$DEMO/_film-$L.html"
    node "$KIT/tools/render_stream.mjs" "$DEMO/_film-$L.html" --audio "$W/$L/mix.wav" --out "$W/render" --name "demo-$L" --fps 30 --sub 4 --workers "${WORKERS:-4}" --crf 14
    rm -f "$DEMO/_film-$L.html"
    # the draft: 1280 x 720, H.264 + AAC, faststart
    "$FFMPEG" -v error -y -i "$W/render/demo-$L.mp4" -vf "scale=1280:720:flags=lanczos" -c:v libx264 -preset slow -crf "${CRF:-27}" \
      -pix_fmt yuv420p -c:a aac -b:a 96k -ac 2 -movflags +faststart "$OUT/demo-$L.mp4"
    rm -f "$W/render/demo-$L-video.mp4"
    ls -la "$OUT/demo-$L.mp4"
  fi
done
# clean: after the final encode, drop the big intermediates (masters, film frames); the voice takes stay
if has clean; then rm -rf "${W:?}/render" "${W:?}/frames"; echo "removed $W/render and $W/frames"; fi
