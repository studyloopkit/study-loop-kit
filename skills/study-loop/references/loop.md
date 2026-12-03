# D. The child's answered test: mark, the child's film, new practice, the same one message

Read this only for router row D. Ask nothing about options: do it all, then send ONE short message.

## 1. Which unit, which key

- The parent sent the app's file (`.slksync`, `inbox/phone-*.json`) or pasted its text: follow router part A and
  [sync.md](sync.md) "read" (the key lines are in the file). Then go on with step 3 here.
- Only photos: find the unit whose test they show (the title and the sheet code at the foot of each page; else the
  newest `subjects/<s>/<u>/state.json`). The answers are in that unit's key (`check-key.pdf`; its text is in
  `check.html`, the key part).

## 2. Mark from the photos

Per question on the photos: read the child's own handwriting next to its number, compare with the key, one mark:
`{"lesson": "<lesson id>", "skill": "S2", "item": "<item id>", "component": "<type>", "score": 1, "max": 1,
"where": "paper"}` (a point per blank, box or row right; nothing written = 0; help ticked on the sheet:
`"support": "read_aloud"` or `"oral_only"`). Never guess: a question you cannot read gets no mark; name its number.
Write the list to `subjects/<s>/<u>/marks-<date>.json`, then record it (the app shows it):

    python3 slk.py sync make --dir subjects/<s> --marks subjects/<s>/<u>/marks-<date>.json --note "<one line>"
    python3 slk.py sync --dir subjects/<s> import <the reply file it printed>

## 3. The child's film and new practice (only the skills answered wrong)

- New practice: 3–5 NEW items per wrong skill, NEW ids, added to the unit's `lesson.json` (never rewrite the rest;
  `python3 slk.py card --for <lesson.json>` lists the ids in use). Fresh content, the book's own words.
- The child's film: `film-child.json`, the same shape as `film-script.json` (`python3 slk.py card script`), 3–5
  beats of at most 60 words: what was written (kindly, no name) → the right way, with the book's picture or the
  lesson's items → the trap → one encouraging line.
- `python3 slk.py make subjects/<subject>/<unit>` (allow 10 minutes), until `PACK OK`; LOOK at `frames/focus/sheet.png`.

## 4. One message

In the parent's language: how many questions were right, which skill needs work (one plain sentence), what is new
(the film for the child, the practice in the app, a new test on the unit's page) and the one next step. Numbers you
could not read: ask for a new photo of just those.
