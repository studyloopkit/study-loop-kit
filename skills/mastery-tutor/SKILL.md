---
name: mastery-tutor
description: >-
  Makes the optional extras of the Study Loop Kit: the older round-based pack built with Python tools
  (one-page summary PDF, diagnostic exam PDF with help tick boxes, marking report PDF, single-file HTML game,
  film (now made by slk.py make), one-page hub). Use only when the parent asks for one of these files by name. For a lesson, book
  photos, homework, revision, app pastes and .slksync files, use the study-loop skill first.
---

# Mastery Tutor: the optional PDF / game / film round

**Start with [`skills/study-loop/SKILL.md`](../study-loop/SKILL.md).** The study app now does day-to-day practice,
printed sheets, marking and scheduling from ONE lesson file. This skill is only for the older outputs, when the
parent asks for them. They need Python 3.9; PDFs and films also need Chrome (films: Node and ffmpeg too).

## Rules that still apply

- Western digits `0-9` unless the parent asks for `"digits": "eastern"`. In Arabic narration for voice, write
  numbers as vowelled words.
- Lint first: `python3 tools/validate_plan.py <spec.json>`, fix every error, then build.
- RTL timelines run right (oldest) to left (newest).
- One mastery wording: a skill is **secure** when answered alone on fresh questions (one written or produced
  answer, or two chosen answers in two different formats), **retained** when still answered alone a week later.
  Help is recorded with the two tick boxes beside every question («☐ قُرِئَ لَهُ السُّؤال», «☐ أَجابَ شَفَهِيًّا»);
  two pens are optional. No percentage threshold.
- Child data stays in `subjects/<subject>/` (git-ignored): `child.json` holds no name (gender, background),
  `scope.json` holds the teacher's list and the exam date. Templates: `subjects/_template/`. Examples use
  `التلميذ(ة)`.

## Subject folder

```text
subjects/<subject>/
  sources/book/  sources/exams/  sources/crops/  sources/manifest.json   # skills/source-curator
  answers/round-N/         # photos of the child's answered sheets
  round-N/                 # specs + built files of round N
  child.json  scope.json  ROUND-NOTES.md   # skill map and round log
```

## The round, step by step

1. **Sources -> skill map.** `skills/source-curator`: `python3 tools/ingest_sources.py subjects/<subject>`, then
   write the skill map (`S1`, `S2`, … with pages, exam formats, traps) in `ROUND-NOTES.md`. The same skill map
   becomes the `skills` of a lesson file (study-loop, part B).
2. **Round 1 pack** in `subjects/<subject>/round-1/`:

   | File | Skill | Command |
   |---|---|---|
   | 1-page summary | `skills/diagnostic-pdf` | `python3 tools/build_pdf.py summary.json --out summary.pdf` |
   | Diagnostic exam (tick boxes) | `skills/diagnostic-pdf` | `python3 tools/build_pdf.py exam.json --out diag-1.pdf` |
   | HTML game | `skills/interactive-study-app` | `python3 tools/build_app.py app.json --out study-app.html` |
   | Film | `skills/study-loop` (+ `skills/explainer-video` for an MP4) | `python3 slk.py make subjects/<subject>/<unit>` (a `film-script.json`, `slk.py card script`) |
   | One-page hub | - | `python3 tools/build_hub.py subjects/<subject>/round-1 --out subjects/<subject>/round-1/index.html` |

3. **Marking.** Read [`references/two-pen-rubric.md`](references/two-pen-rubric.md). For each item: `skill`,
   `support` (`none` · `read_aloud` · `oral_only` · `hint` · `unknown`) and `score_alone`. At most 4 priority gaps.
   `python3 tools/mark_exam.py round-1/marking-round-1.json --out round-1/correction-1.pdf`, then update
   `ROUND-NOTES.md`.
4. **Round N** for the 1-4 gaps only: a short film, a focused game, a fresh exam (new questions, plus 1-2 retention
   checks), and the hub again. Never repeat a secure skill.

Demo of every builder: `examples/history-3ap-demo/` (commands in the README).
