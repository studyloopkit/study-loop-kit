# CLAUDE.md — Study Loop Kit

Asked to set up or update Study Loop? Follow [`SETUP.md`](SETUP.md).

A kit for parents helping a child master the school book. The study app (`app/index.html`, no build step, no AI)
plays lessons and keeps results on the device; the parent's assistant (you) writes lessons and answers the
app's requests. Same instructions as [`AGENTS.md`](AGENTS.md).

## Primary entry point
Read [`skills/study-loop/SKILL.md`](skills/study-loop/SKILL.md) first whenever the parent pastes text from the app,
attaches a `.slksync` file, drops files in `inbox/`, or asks for a lesson. The older PDF / HTML game / film round is
optional: [`skills/mastery-tutor/SKILL.md`](skills/mastery-tutor/SKILL.md), only when the parent asks for it.

## Commands
- `python3 slk.py card --index` · `card --for <lesson.json>` · `card --lesson` · `card <names>`: what to read before writing items
- `python3 slk.py check <lesson.json>`: run after writing a lesson; fix every line until `OK`
- `python3 slk.py serve [dir]`: the app on 127.0.0.1, saving answers into `dir` (runs until stopped: start it in the
  background, e.g. `serve subjects/<subject>`, and give the parent the address it prints)
- `python3 slk.py summary <lesson.json>`: the summary + a practice sheet + its key, one page that prints to PDF
- `python3 slk.py install [--dry-run|--copy|--project DIR|--uninstall|--check]`: the skills for Claude Code, Codex,
  Cursor and Antigravity (`~/.claude/skills`, `~/.agents/skills`, `~/.gemini/config/skills`)
- Older tools: `python3 tools/validate_plan.py <spec.json>` first, then `tools/build_pdf.py`, `mark_exam.py`,
  `build_app.py`, `build_video.py`, `build_hub.py`

## Non-negotiable conventions
- **Digits**: Western `0-9` unless the lesson sets `"digits": "eastern"`.
- **Never rewrite a whole lesson or round**: new or fixed items only, with new ids.
- **Arabic TTS**: numbers in spoken Arabic as full vowelled words.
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
