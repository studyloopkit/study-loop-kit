---
name: study-loop
description: Start here for the Study Loop Kit (a parent helping a child revise with the study app; Arabic «حلقة المراجعة»). Use when the parent pastes text from the app ("Send to my assistant"), attaches a .slksync file, wants a new lesson for the app, or asks to open, set up or update Study Loop or its ready lessons.
---

# Study Loop: the router

The app has no AI. You are the parent's assistant. Read only what this page names; tokens are the parent's money.

**KIT** (the folder with `slk.py`): this skill folder's real path (resolve the link) is KIT/skills/study-loop; in
a copy, `.study-loop-kit.json` here names it as `source`; else KIT is `~/StudyLoop`. Run every command from KIT;
`subjects/`, `inbox/`, `skills/` are in KIT. Set up or update: follow KIT/SETUP.md (step 8: update). "Open Study
Loop" or the ready lessons: B.4 with the subject in use (none: `serve subjects`); ready ones: "Lessons for my
child's class".

## A. A paste from the app, or a .slksync file

1. Read the paste's instruction lines and digest. Open the events list only if the digest is not enough.
2. Answer every request, nothing more:
   - `items`: write exactly the asked items (count, skill, component). Cards: those in the paste, or
     `python3 slk.py card <component…>`.
   - `reteach`: what the request line asks (usually 2 `fact` cards, 3 easier items, a short note for the
     parent). Keep the book's own groups and words the page names.
   - `read`: per photographed item one event, `by:"assistant"`, `replaces` = its key's id after →;
     left empty: score 0; unreadable: no event, say which.
   - `film` / `focus_film`: `"films"` in the reply (`slk.py card film_reply`). `film`: `"for":"lesson"`, 6–10 beats,
     every skill. `focus_film`: `"for":"child"`, `"request"`: its id, 3–5 beats of ≤ 60 words, only its skills: the
     digest's wrong answers → the right way → the trap → one kind line. No name, no creative. New items: NEW ids.
3. Reply: ONE fenced `json` block in the exact format the paste gives, then ONE line for the parent.
   Format and examples: [references/sync.md](references/sync.md).
4. "connect the phone" / "answer the phone" (same Wi-Fi): end of references/sync.md.

## B. A new lesson

1. Sources: photos in the chat or in `inbox/` (sorting many: `skills/source-curator`).
2. `python3 slk.py card --index`, then `python3 slk.py card --for <lesson.json>` (adding) or
   `card --lesson` + `card <names>` (new).
3. Write ONE lesson file. `python3 slk.py check <file>`; fix each listed line; again until `OK`.
   No Python: write it; the app checks it and offers *Copy the fix request*.
4. Computer: save it as `subjects/<subject>/lesson.json`; run `python3 slk.py serve subjects/<subject>` in the
   BACKGROUND (it never stops) and open the address it prints in the browser (SETUP.md step 7). Cannot keep it
   running: open `app/index.html`, say: press "I received a lesson". Never ask the parent to run a command.
   Print: `slk.py summary <file>`.

## C. A film (if asked)

`card outline` → `slk.py storyboard`; then narration of the kept beats only (`card narration`) →
`slk.py video`. Looks, effects: `card effects`. AAA render: `skills/explainer-video`.
Creative mode (hand-made scenes, if asked): references/creative-film.md.

## Rules

- Never rewrite a whole lesson or round. New items get new ids; never reuse an id.
- Child data (events, photos, notes) goes only in the reply, never in a lesson. No names: التلميذ(ة).
- Western digits 0-9. Instructions in the first person (أُصَنِّفُ).
- Budget: a reply is usually under 2,000 tokens; a lesson about 7,000. Do not echo the paste.
- If asked: PDF, HTML game or film rounds (`skills/mastery-tutor`), voice (`skills/voice-and-audio`).
