---
name: explainer-video
description: >-
  Turns a Study Loop Kit lesson film into an MP4 (1920x1080, narration and quiet sound effects mixed in) with
  `slk.py video --mix` and tools/render_stream.mjs, and covers the rare hand-made `seek(t)` film (tools/motion.js,
  tools/fx/). Use only when the parent asks for an MP4 or a hand-made cinematic film. The lesson film itself is
  made by the study-loop skill (`slk.py make`), so start there for a lesson, homework or revision.
---

# Explainer Video: the MP4 of a lesson film

> **Optional extra.** Start with [`skills/study-loop/SKILL.md`](../study-loop/SKILL.md). The film the app plays is
> made by `python3 slk.py make` from `film-script.json` (looks and effects: `film/`, `python3 slk.py card effects`).
> Make an MP4 only when the parent asks for one; a screen recording of `film.html` is enough for a quick share.

The older compiler `tools/build_video.py` (`video_plan.json` -> a Prezi-canvas page) is retired: every one of its
blocks now exists as a film look or effect (title + `parts_map`, book pictures + `ken_burns` / `push_in`, `highlight`,
`kashida`, `boxed`, `balance`, `timeline_train`, the question flow `countdown_ring` -> `answer_reveal` -> `stamp` /
`star_reward`, `page_turn` / `wipe` between parts), so there is one film format and one checker (`slk.py film-check`).

## 1. MP4 of a film the kit made

```bash
# film.json beside the lesson holds {"outline": …, "narration": …}: write each to its own file first
python3 slk.py video outline.json narration.json --lesson lesson.json -o film.html --mix mix.wav
node tools/render_stream.mjs film.html --audio mix.wav --out out/ --name lesson-01 --fps 30 --sub 2 --workers 2
```

- `--mix` writes the narration on the film's own timing (question beats' thinking time included) with the film's
  quiet sounds (`--no-sfx`: without); the voice clips come from `assets/audio/` (`slk.py voice-key` for a key).
- `render_stream.mjs` needs Chrome, ffmpeg and `playwright-core`; it seeks the page (`__seek(t)`, 1920 x 1080, the
  caption under the stage) and pipes the frames into ffmpeg, so only the MP4 lands on disk. Low memory: `--workers 1`.
- Never call it ready before `python3 slk.py film-check <unit>` passes and its `frames/sheet.png` was looked at.

## 2. A hand-made `seek(t)` film (rare)

Only when a lesson needs a visual no effect covers (a geometry construction, long division with carrying, a
molecule). First try creative mode (`skills/study-loop/references/creative-film.md`): it runs a hand-made scene
inside the kit's film. A whole custom page uses `tools/motion.js` and the motion libraries in `tools/fx/fx*.js`:

1. `window.seek(t)` is a pure function of `t` (seconds): seeking back or jumping draws the same frame.
2. No CSS `transition` or `@keyframes`, no `setTimeout` / `setInterval`, no `requestAnimationFrame` changing state,
   no `will-change`.
3. Text at least 22 px at 1920 x 1080, clear of the caption's safe zone; Western digits; Arabic words never split.
4. `node tools/verify.mjs custom-film.html --min-text 22` must exit 0 before rendering.

A scene that proves itself is the best start for a new effect folder (`film/README.md`): then every film can use it.
