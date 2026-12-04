# The reply to the app

Read this only when the paste does not show the reply format. **If the paste's instruction lines differ from this
page, follow the paste**: the app wrote them and the app reads your reply. The binding format is
`docs/ARCHITECTURE.md` §8.

## The shape

One fenced `json` block, then one line for the parent. Nothing else in the block.

```json
{"slk":1,"kind":"sync","from":"assistant","id":"s-k3v9q2m8x1ab","created":"2026-12-03T19:05:00Z",
 "in_reply_to":"<the id of the app's JSON>",
 "answers":[{"request":"r-…","done":true,"note":"one short sentence"}],
 "events":[],
 "new_lessons":[],
 "note":"one line for the parent"}
```

- `id`: `s-` and 12 new lower-case letters or digits. `in_reply_to`: the `id` of the JSON you received.
- `answers`: one per request, with its `id`. `done:false` + `note` when you could not do it (say why in plain words).
- Leave out nothing: empty lists stay `[]`, `note` may be `null`.
- Never copy the app's events back. Send only what is new.
- The paste says the child is a girl or a boy (`gender` f or m) and `KIT/subjects/child.json` lacks it: write `{"gender": "f"}`
  there (nothing else, no name), so the films speak to a girl or a boy (`make` reads it).

## items: more items for a skill

Put the new items in `new_lessons` as a small patch of the same lesson, not the whole lesson:

```json
{"slk":1,"kind":"lesson","id":"dz/3ap/history/t1-d1","version":"1.1.0","title":"<same title>",
 "extends":"dz/3ap/history/t1-d1","skills":[{"id":"S3","name":"<same name>"}],
 "items":[{"id":"c21","skill":"S3","type":"cloze","text":"الماضي زَمَنٌ {مَضى} وَاِنْتَهى."}]}
```

- `version`: the lesson's version with the middle number +1. Skills: copy only the ones used, unchanged.
- Item ids: new ones. The paste (or `python3 slk.py card --for <lesson>`) lists the ids already in use.
- Write the count asked, in the component asked, from the card. Fresh content, not reworded old items.

## reteach: the skill fails even with help

Look at the wrong answers in the request. Write what its line asks (the app asks 2 `fact` cards and 3 items in
an easier component, and says which), in the same patch shape:
1. `fact` cards that state the idea the child misses (front: a question; back: the book's words);
2. easier items in the component asked (fewer options, a shorter text, or tiles instead of typing).
Keep the book's own groups and words exactly as the page names them (never split or merge a group).
In `answers[].note`: 1-3 plain sentences for the parent: what the child mixes up and how to show it at home.

## read: photos of a marked sheet

The parent attaches the photos (or a `.slksync` file: a zip with `sync.json` and `photos/<sheet id>-<n>.jpg`). The
request names the sheet code (printed at the foot of each page), the sheet numbers the photos show, and a key line
per item: `number. item · skill · kind: expected answer → waiting id`.

1. Open each photo. Find each number on the sheet and read the child's handwriting next to it: the word on a line,
   the box marked ✗ or circled, ص / خ or the true/false column.
2. Compare with the key: one event per item, `score` out of `max`, a point for each blank, box or row right
   (2 of 3 blanks right, `max` 3 -> 2). Nothing written or ticked = 0: an empty answer is read, not unreadable.
3. `support`: `none`, unless the sheet shows help: the box «read aloud» ticked -> `read_aloud`, «answered orally»
   -> `oral_only`.
4. Never guess. An answer you cannot read (a scribble, cut off, too dark): no event; name its number in the
   answer's `note`. It stays waiting and the app asks again with only what is left.
5. One line for the parent, e.g. «صُحِّحَتْ 9 أسئلة من 10؛ أعيدوا تصوير السؤال 6.»

```json
{"id":"e-k3v9q2m8x1ab","t":"2026-12-03T19:05:00Z","lesson":"dz/3ap/history/t1-d1","skill":"S1","item":"a1#k7f2",
 "component":"classify","score":1,"max":1,"support":"none","response":"selected","where":"paper","by":"assistant",
 "status":"final","replaces":"e-7f3k9q2m1x0a"}
```

- `item` and `replaces`: copied from the key line. `id` (`e-` and 12 new lower-case letters or digits), `t`,
  `component` and `response` (`produced` for `cloze`, else `selected`) may be left out: the app adds them, always
  with `by: "assistant"`, `where: "paper"`, `status: "final"`.
- `replaces` may only name a mark waiting for marking (or one of your own marks); never the child's answers. Left
  out, the app takes the waiting mark of that item.
- On a laptop: `python3 slk.py sync import <file>.slksync` copies the photos to `inbox/photos/<date>/` and lists
  them; then `python3 slk.py sync make --reply-to <that file> --mark a1#k7f2=1 --mark a3#x2=0 [--mark …=1:read_aloud]
  --answer r-…:"number 6 cannot be read" --note "…"` writes the reply with each `replaces` filled in. Import the
  `.slksync` **before** a reply to it: a reply imported first finds no waiting marks, is refused, and is still
  remembered as applied.
- From a chat the photos come as pictures next to the text (`<sheet id>-<n>.jpg`); the parent can also mark or leave
  out the numbers you could not read, so name them in the note and do not guess.

## On a laptop

When `python3 slk.py sync` exists: `sync digest <file>` prints the short page to read, `sync import <reply>`
applies a reply into the subject folder, `sync make` writes a reply file. A reply file goes in `inbox/`.

## Same Wi-Fi: "connect the phone", "answer the phone"

- "connect the phone": run `python3 slk.py serve --lan <subject folder>` and keep it running. It prints a square code
  (and a 10-letter code with an address); the parent scans it in the app (Settings > Connect to the laptop).
- "answer the phone": the phone's file is the newest `<folder>/inbox/phone-*.json` (or `.slksync` with photos).
  `python3 slk.py sync digest <that file>` (a `.slksync` is a zip: its `photos/` are the pages to mark), answer its
  requests as above, then write the reply with
  `python3 slk.py sync make --dir <folder> --reply-to <that file> [--lesson new.json] [--answer r-…:note] --note "…"`.
  Marks for photos: `--mark <item>=<score>` (repeatable), as in "read: photos of a marked sheet" above.
  Nothing else: the parent taps *Get the answer from the laptop* and the app applies it.
