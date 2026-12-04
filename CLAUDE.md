# CLAUDE.md — Study Loop Kit

Asked to set up or update Study Loop? Follow [`SETUP.md`](SETUP.md).

A kit for parents helping a child master the school book. The study app (`app/index.html`, no build step, no AI)
plays lessons and keeps results on the device; the parent's assistant (you) writes lessons and answers the
app's requests. Same instructions as [`AGENTS.md`](AGENTS.md).

## Primary entry point
Read [`skills/study-loop/SKILL.md`](skills/study-loop/SKILL.md) first whenever the parent wants a lesson, sends book
photos, a folder of books and exams or photos of an answered test, pastes text from the app, attaches a `.slksync` file or drops files in `inbox/`.
Its FIRST MATCH table routes; the default is **AUTO MODE**: from the book photos, the complete pack (lesson, film
with the book's pictures, PDFs, the unit's page, the app) by `python3 slk.py make`, then one short message, with no
questions about options. Storyboard, looks, MP4 and the older PDF / HTML game round
([`skills/mastery-tutor/SKILL.md`](skills/mastery-tutor/SKILL.md)) only when the parent asks.

## Commands
Write the kit folder in full (`python3 /Users/ana/StudyLoop/slk.py make subjects/…`), one command per call, from any
folder: no `cd … &&` chains, no shell variables (they may be refused). A `subjects/…` path is read from the kit.
- `python3 <download>/slk.py setup`: the whole setup in one command (the kit into ~/StudyLoop, skills, doctor) until `SETUP OK`
- `python3 slk.py doctor [--json]`: is everything ready (setup is DONE WHEN it says `ALL OK`); each problem has a `fix`
- `python3 slk.py app [subjects/<subject>]`: "open Study Loop": the app started detached and opened; returns at once
- `python3 slk.py make subjects/<subject>/<unit> [--photos …]`: the whole pack after you wrote `lesson.json` + `film-script.json`
  (the full unit path; allow it 10 minutes)
- `python3 slk.py digest <folder>` · `plan check` · `plan next` · `plan page`: a folder of all the books and exams →
  `library/` (contact sheets to LOOK at) → `library/plan.json` you write (`card plan`) → the packs lesson by lesson;
  the revision page `library/index.html` (router: `skills/study-loop/references/folder.md`)
- `python3 slk.py card --index` · `card --for <lesson.json>` · `card --lesson` · `card <names>`: what to read before writing items
- `python3 slk.py check <lesson.json>`: run after writing a lesson; fix every line until `OK`
- `python3 slk.py voice-key [--stdin]`: the films' voice key: none yet → its TELL note, given to the parent once
  (a free Google AI Studio key pasted on the app's Voice page, `/app/#voice`), never asked or waited for; `--stdin`
  saves a key the parent pasted in the chat into `KIT/.env` (never repeat it); `make`'s REMAKE line: make those again
- `python3 slk.py serve [dir]`: the app on 127.0.0.1 in a terminal (runs until stopped; for the parent use `app`,
  which never dies with your session)
- `python3 slk.py summary <lesson.json>`: the summary + a practice sheet + its key, one page that prints to PDF
- `python3 slk.py summary --subject <s>` · `exam <s>` · `writing <lesson.json>` (each `--pdf`): the subject's one-page
  summary, a mock exam with its key, the writing sheet; `review <s>`: the subject's review film (`skills/study-loop/references/papers.md`)
- `python3 slk.py install [--dry-run|--copy|--project DIR|--uninstall|--check]`: the skills for Claude Code, Codex,
  Cursor and Antigravity (`~/.claude/skills`, `~/.agents/skills`, `~/.gemini/config/skills`)
- Older tools: `python3 tools/validate_plan.py <spec.json>` first, then `tools/build_pdf.py`, `mark_exam.py`,
  `build_app.py`, `build_hub.py`; films: `make`

## Non-negotiable conventions
- **Digits**: Western `0-9` unless the lesson sets `"digits": "eastern"`.
- **Never rewrite a whole lesson or round**: new or fixed items only, with new ids.
- **Arabic TTS**: digits are fine in narration (the voice says them as words); write in full vowelled words only a
  number `slk.py film-check` warns about (`digits`).
- **RTL timelines**: right (oldest) to left (newest).
- **Mastery wording**: *secure* = answered alone on fresh questions (one produced answer, or two chosen answers in
  two formats); *retained* = still alone a week later. No percentage threshold.
- **Child privacy**: child data only in `subjects/<subject>/` and `inbox/` (git-ignored, `.gitignore`) or in the reply to the
  app; never in a lesson, pack, test or commit. Examples use `التلميذ(ة)`.
- **Code contract**: `docs/ARCHITECTURE.md` (no build step, no npm, classic scripts, Python 3.9 stdlib).

## Quick verification
```bash
node tests/run.mjs
python3 -m unittest discover tests
python3 slk.py bundle --check
python3 slk.py check packs/dz/3ap/history/t1-d1/lesson.json
python3 tools/validate_plan.py examples/history-3ap-demo/exam.json
```
