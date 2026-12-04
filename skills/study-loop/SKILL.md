---
name: study-loop
description: >-
  Runs the Study Loop Kit (Arabic «حلقة المراجعة») for a parent who helps a child revise the school book. From
  photos of the book's pages it makes the complete pack in one go, with no questions: the lesson in the study app,
  a narrated film that shows the book's own pictures, the summary and the test sheet as PDF files, and one page
  that links them. It also marks photos of the child's answered test and makes the child's film and new practice.
  Use when the parent wants a lesson, homework or revision help for their child ("my child"; درس، طفلي، مراجعة، واجبات;
  leçon, mon enfant, révision, devoirs), sends photos of book pages or of an answered sheet, pastes text from the
  app or attaches a .slksync file, or asks to open, set up or update Study Loop or its ready lessons.
---

# Study Loop: the router

The app has no AI; you are the parent's assistant. Read only what this page names: tokens are the parent's money.

**KIT** (the folder with `slk.py`): this skill folder's real path (resolve the link) is KIT/skills/study-loop; in
a copy, `.study-loop-kit.json` here names it as `source`; else KIT is `~/StudyLoop`. Commands: `python3
<KIT>/slk.py …` with KIT written in full, one per call, from any folder (no `cd … &&`, no shell variables).
Set up or update: KIT/SETUP.md (step 6: update).

## FIRST MATCH: the first row that fits

| There is / the parent asks | Do |
|---|---|
| no KIT; "set up", "install", "update" | KIT/SETUP.md |
| text pasted from the app; a `.slksync` file | A |
| photos of an answered sheet; the app's file with answers | D |
| book photos (chat, a folder, `inbox/`) not yet in a unit | B from 1 |
| `subjects/<s>/<u>/lesson.json`, its `state.json` missing or not `"stage": "pack"` | B from 4 |
| "open Study Loop", the ready lessons | `python3 slk.py app` (starts it detached, opens it, returns; never `serve` as a background task) |
| another look, a voice, storyboard first, MP4 | C |

## B. AUTO MODE, the default: the complete pack, no questions

1. Unit folder in full, ASCII: `subjects/<subject>/<unit>`. `python3 slk.py make subjects/history/t2-u1 --photos
   <photos or folder>` copies them to `sources/`. Pasted photos with no path: ask once which folder.
2. `python3 slk.py card --index`, `card --lesson`, `card <names>` (adding: `card --for <lesson.json>`). Write
   ONE `lesson.json` in the unit: every skill on the pages, the book's own words, 2+ question types per skill
   (mix sorting/matching, choice, true/false, fill-in: the test sheet takes a different type for each skill).
   Add 1-3 `callout`s; a book scheme or map: 1 `diagram`.
3. `python3 slk.py card script`; write `film-script.json`: 6–10 beats, every skill. Every beat SHOWS something: its
   items, or the book's picture (tools, map, engraving): `"media": {"image": "sources/<photo>", "crop": [x, y, w,
   h]}`, ALWAYS cropped to the one picture, % of the photo. One sentence per part: pictures first, then items.
4. `python3 slk.py make <unit>` (allow 10 minutes: timeout 600000): `slk.py check`, film, film check, frames, PDFs, the
   unit's `index.html`, the app, opened. Not `PACK OK`: do each `fix:` line, run it again.
5. LOOK at `<unit>/frames/sheet.png`; open a still beside it only for a picture or a doubt. An empty or wrong
   scene: fix the script, `make` again. Never call the film ready before the film check passes and you saw it.
6. ONE short message in the parent's language: what is ready (lesson in the app, film, summary and test to print,
   all on the page now open) and the next step: print the test, the child answers alone, send its photos. At most
   one more line: "Want a different look, a voice, or the storyboard first? Just ask."

A Gemini key in `KIT/.env` gives a recorded voice by itself, else the device voice: never ask for a key,
never offer an MP4. Never ask the parent to run a command. A kit command fails with no `fix:`: say so and stop;
never improvise a replacement. No server possible: open `app/index.html`, say: press "I received a lesson".

## A. A paste from the app, or a .slksync file

1. Read the paste's instruction lines and digest (the events list only if needed). Answer every request, nothing
   more: `items` (the count, skill, component asked; `slk.py card <component>`), `reteach` (its line; the book's
   groups and words), `read` (one event per photographed item, `by:"assistant"`, `replaces` = the key's id after
   →; empty: score 0; unreadable: no event, say which), `film` / `focus_film` (`slk.py card film_reply`). New ids.
2. Reply: ONE fenced `json` block in the paste's format, then ONE line for the parent:
   [references/sync.md](references/sync.md) (also "connect the phone").

## D. The child's answered test

[references/loop.md](references/loop.md): mark, the child's film, new practice, `make`, one message.

## C. Only on request

Storyboard first: `card outline` → `slk.py storyboard`, `card narration` → `slk.py video`. Looks: `card effects`.
Creative film: [references/creative-film.md](references/creative-film.md). MP4: `skills/explainer-video`. Summary
page alone: `slk.py summary <lesson.json>`. Older rounds: `skills/mastery-tutor`; voice: `skills/voice-and-audio`.

## Rules

- Never rewrite a whole lesson or round; new items get new ids.
- Child data stays in `subjects/` and the reply, never in a lesson. No names: التلميذ(ة). Digits 0-9.
  Instructions in the first person (أُصَنِّفُ).
- Write only inside KIT. A refused write: say so in one sentence; never work around it.
