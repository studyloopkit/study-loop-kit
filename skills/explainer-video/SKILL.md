---
name: explainer-video
description: >-
  Renders AAA 1920x1080 Prezi-canvas explainer videos (MP4) for the Study Loop Kit from a video_plan.json
  spec, with tools/build_video.py, tools/verify.mjs, tools/render_stream.mjs, tools/motion.js and tools/fx/
  (auto-zoom, kashida stretch, stamp slams, timeline tracking, overview pull-out). Use only when the parent asks
  for an MP4 or a hand-made cinematic film. The lesson film the app plays is made by the study-loop skill
  (`slk.py make`), so start there for a lesson, homework or revision.
---

# Explainer Video — AAA Prezi-Canvas Visual Films

> **Optional extra.** Start with [`skills/study-loop/SKILL.md`](../study-loop/SKILL.md). Make a film only when the parent asks for one.

Compiles a clean `video_plan.json` (`"kind": "video_plan"`) into a **100% deterministic `seek(t)` 1920x1080 HTML film** plus an auto-generated `sfx_cues.json` aligned to every camera move, stamp slam, Kashida stretch, and quiz reveal.

---

## 1. End-to-End CLI Workflow

```bash
# 1. Lint video_plan.json before compiling
python3 tools/validate_plan.py video_plan.json

# 2. Compile Prezi-canvas film.html + aligned sfx_cues.json
python3 tools/build_video.py video_plan.json --out film.html --cues-out sfx_cues.json

# 3. Run automated determinism, layout & legibility QA gates (MUST EXIT 0!)
node tools/verify.mjs film.html --min-text 22

# 4. (Optional) Produce voice/music/SFX/mastered audio using skills/voice-and-audio/SKILL.md -> master.wav

# 5. Stream-render to MP4 (pipes JPEG subframes directly into ffmpeg tmix — minimal disk usage)
node tools/render_stream.mjs film.html \
  --audio master.wav --out out/ --name lesson-01 --fps 30 --sub 2 --workers 4 --crf 16
```

> **Zero-audio preview:** You can open `film.html` directly in any browser right after Step 2 to scrub through `seek(t)` with built-in timed captions (`captions[]`) — no voiceover or API key required!

---

## 2. Top-Level `video_plan.json` Schema

Reference demo: `examples/history-3ap-demo/video_plan.json`.

```json
{
  "kind": "video_plan",
  "title": "مُغامَرَةُ التّاريخ — الفَصْلُ الأَوَّل",
  "hud_badge": "التّاريخ · 3 ابْتِدائِيّ",
  "theme": "storybook",
  "dir": "rtl",
  "lang": "ar",
  "digits": "western",
  "duration": 96,
  "cues_js": "voice/cues.js",
  "grid_js": "audio/grid.js",
  "chapters": [
    { "title": "المُقَدِّمَة", "color": "#0D7A6B", "slides": [0] },
    { "title": "الحَدَثُ وَالمَكان", "color": "#D97706", "slides": [1, 2] }
  ],
  "captions": [
    { "t": 0.4, "dur": 4.2, "text": "أَهْلاً بِكُمْ في رِحْلَةِ التّاريخ!" }
  ],
  "slides": [ ]
}
```

- **`theme`**: `"storybook"` (warm illustrated museum parchment — ideal for primary school) | `"dark_tech"` (deep obsidian & neon accents — ideal for STEM/coding/older grades).
- **`dir`**: `"rtl"` | `"ltr"`; **`digits`**: `"western"` (`0-9` enforced by default).
- **`cues_js` / `grid_js`**: Optional relative paths to voice cues and music beat grids (loaded cleanly only if present; when absent, `captions[]` provides timed subtitles).
- **`chapters`**: Groups slide indices into Prezi world islands connected by a golden route path for the full-world Overview pull-out!

---

## 3. The 7 Reusable Typed Slide Blocks (`slides[].type`)

Every slide supports common optional properties: `id`, `start`/`end` or `dur`, `hud_title`, `hud_color`, `ghost_title`, `badge`, `badge_color`, `title`.
Where a slide accepts media, supply either a **relative `image`** (e.g. a textbook crop from `sources/crops/`) or a **built-in offline `svg_icon`**:
`school`, `family`, `crescent`, `flag`, `crescent_star`, `museum`, `old_town`, `modern_city`, `monument`, `open_book`, `code`, `atom`, `chart`, `globe`, `rocket`, `lightbulb`, `star`.

| `type` | Signature AAA Motion | Key Fields |
|---|---|---|
| **`compass_intro`** | Spinning emblem/compass + `FX.boxed_words` kinetic title + 12fps line-boil squiggle + station chips | `eyebrow?`, `title_words: [{text, color}]`, `subtitle?`, `compass_labels: [top, bottom, right, left]`, `stations: [{num, label, color}]` |
| **`cards_zoom_tour`** | 2–4 illustrated cards with automatic **1.45x Prezi in-slide auto-zoom** onto each card + `FX.stamp_slam` badges | `subtitle?`, `banner?`, `cards: [{title, who\|subtitle, examples\|body, stamp?, color?, image?\|svg_icon?, focus_at?}]`, `bottom_pill?`, `bottom_pill_color?` |
| **`highlight_extract`** | 3 detective/concept lens badges + example card + highlighted sentence tokens extracting into 3 answer boxes + 1.18x auto-zoom | `lenses: [{question, label, desc, color}]`, `example: {label?, image?\|svg_icon?, image_caption?, tokens: [{text, color, order?}], answers: [{question, value, color, token_index?}]}` |
| **`kashida_compare`** | Short concept card (animated stopwatch) + **7-layer 3D extruded Kashida stretch** dark jewel stage with orbiting light ring & shockwave + optional Past/Present comparison | `short_card: {title, subtitle, examples?, color?}`, `stretch_card: {badge?, rule?, prefix, suffix, stretch_char?, max_repeat?, bang?, definition}`, `compare?: {first, second}` |
| **`timeline_train`** | RTL (Right->Left) or LTR (Left->Right) draw-on arrow track + animated golden train + 3–5 milestone stops with **1.38x tracking zoom** | `rule_pill?`, `start_pill?`, `end_pill?`, `milestones: [{year, title, date?, color?, image?\|svg_icon?, focus_at?}]` |
| **`flip_quiz`** | 1–2 interactive **3D 180-deg flip quiz cards** with 3-2-1 countdown + stamp slam on answer reveal | `questions: [{badge?, prompt_hint?, question, highlight?, image?\|svg_icon?, show_mini_timeline?, options: [...], answer_badge?, answer, explanation, stamp?, color?}]` |
| **`finale_medal`** | Prezi signature **full-world OVERVIEW pull-out** revealing all islands & golden route -> whip dive into Champion Medal / CTA | `overview_hud_title?`, `overview_dur?`, `title_words: [{text, color}]`, `subtitle?`, `footer_pill?` |

### Round 2 Targeted Videos (Keep Them Short!)
For Round N remediation videos targeting 1–3 missed gaps, use just **3–4 slides** (e.g., `compass_intro` -> `cards_zoom_tour` or `highlight_extract` -> `flip_quiz` -> `finale_medal`) for a crisp **2–4 minute** focused micro-lesson.

---

## 4. Typed JSON Blocks vs. Custom `seek(t)` HTML

### Default to `video_plan.json` + `tools/build_video.py` (90% of lessons)
Use the compiler whenever your lesson fits explainers, concept classifications, sentence/formula extraction, comparisons, timelines, and active-recall quizzes:
- Guaranteed to pass `tools/verify.mjs` with **0 failures** out of the box.
- Automatic Prezi island layout (zero overlapping islands), automatic in-slide zooms, automatic `sfx_cues.json` export, and automatic Western `0-9` digit normalization.

### Drop Down to Custom `seek(t)` HTML Only When Needed
Write a custom HTML film using `tools/motion.js` and the 11 motion libraries in `tools/fx/fx*.js` only when a subject needs a bespoke visual metaphor not covered by the 7 typed blocks (for example: animated geometry constructions, multi-step long division with carrying animations, animated chemistry molecules, or interactive physics simulations).

If you write custom `seek(t)` HTML, **obey every determinism invariant checked by `tools/verify.mjs`**:
1. Expose `window.seek(t)` as a **pure function of `t` (seconds)** — seeking backwards or jumping randomly must render the exact same pixel frame.
2. **NO CSS `transition` or `@keyframes`**, **NO `setTimeout` / `setInterval`**, **NO `requestAnimationFrame` mutating state**, and **NO `will-change`** (breaks crisp vector scaling under Chromium subframe capture).
3. Keep all readable text **`>= 22px`** at 1920x1080 and keep all content clear of the bottom caption safe zone.
4. Always run `node tools/verify.mjs <custom-film.html> --min-text 22` and fix every failure before rendering.
