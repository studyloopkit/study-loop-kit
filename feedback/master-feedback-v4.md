# Study Loop Kit — Master Feedback and Build Plan (v4)

- **Date:** 2026-12-02
- **Merged from:** `neon-feedback.md` [N], `opus-5.5-feedback.md` [O], `fable-5.2-feedback.md` [F],
  `astra-feedback.md` [A], the reviews of v2 and v3 [R], and the owner's direction [U]
- **Compiled by:** Claude Fable 5.2
- **Previous versions:** `master-feedback-v2.md`, `master-feedback-v3.md`

**What changed from v3**

| Change | From |
|---|---|
| **The assistant is the brain. The app is the hands.** All AI work stays in the parent's AI assistant, which holds the skills. The app only delivers practice and collects feedback | [U] |
| **No OCR, no answer-zone reading and no AI in the app.** Photos of sheets are plain attachments that the assistant reads. The only key the app can take is an optional voice key | [U] |
| **One codebase for every phone**, not Android only | [U] |
| **Sync between app and assistant is one private file, in both directions** (section 5) | [U] |
| Read-aloud audio is specified | [R] |
| `child.json` and `scope.json` are back in the plan (Phase 1) | [R] |
| The laptop hub is served locally so it can save marks | [R] |
| The crowded release phase is split in two | [R] |
| **Optional storyboard before any video is made** (section 9) | [U] |
| **For now the app is downloaded directly from the project's GitHub page**, not from the app stores (section 6) | [U] |
| **Nothing to install for the general user: a browser is enough.** Voice works by pasting a Google AI Studio key. Films play in the page, so a modest PC is enough (section 7) | [U] |

---

## 1. The goal, as seven rules

| # | Rule | In practice |
|---|---|---|
| R1 | **Strong models build, cheap models fill, no model is needed to run** | Layout, games, scheduling and marking logic are code. A low-cost model fills small data files. A finished pack runs with no model. |
| R2 | **Tokens are the parent's money** | The assistant is called only when thinking is needed, and then reads a short digest, not raw data. |
| R3 | **Grow by components and packs, not by outputs** | The outputs stay: summary, practice, exam, marking report, optional video. |
| R4 | **One screen, one action** | The parent sees what to do tonight. No JSON, no tool names. |
| R5 | **Judge by the child** | Success is what the child does alone, on a fresh question, a week later. [A] |
| R6 | **The app has no mind of its own** | Anything that needs understanding (reading a page, diagnosing an error, writing content) happens in the assistant. Speaking a written sentence aloud is not understanding, so an optional voice key is allowed. [U] |
| R7 | **A browser is enough** | The general user installs nothing. Extra tools are only for people who want extras, and a modest PC must be able to do everything else. [U] |

## 2. The evidence (measured in this repo)

| Fact | Breaks |
|---|---|
| A model reads 57 KB of skill docs and writes 41 KB of JSON (four specs) per round | R2 |
| The four specs restate one lesson: 85 of the summary's 122 content words are also in the app spec | R2 |
| Four unrelated vocabularies (12 exam blocks, 4 app modes, 7 slide types, summary cards); "classify" exists three times | R1, R3 |
| One block type lives in 3–4 hand-synced places; the specs share no skill ID [F] | R3 |
| The score mixes help and no help: `5ب` is green with 0 / 0.5, `6.1 / 6.2` is green with 1.5 / 1.5 [A] | R5 |
| Mastery is defined two ways (85% and 90%) [A] | R5 |
| On the first real paper the child used one pencil, so the two pens could not be told apart [F] | R5 |
| The practice app saves nothing; its result export is read by no tool [O] | the loop has no return path |
| Real run: 4 first rounds, 1 marking, 0 second rounds [F] | the loop does not repeat |
| Voice today needs three installs (Python → Node → ffmpeg) and a hand-edited `.env` file | R7 |
| A printable PDF needs Python and Chrome; an MP4 needs Node, Playwright, Chrome and ffmpeg | R7 |
| `install.sh` and `scripts/setup.sh` are bash scripts, so they do not run on a plain Windows PC | R7 |

Two of these facts are the same problem: the practice app's results are read by no tool, and no subject reached a
second round. **Feedback has no easy way back to the assistant.** Section 5 is the fix.

## 3. Who does what

```text
        THE ASSISTANT (brain)                              THE APP (hands and memory)
        any AI assistant + this skill package              one codebase: phones, tablets, laptop browser
        ─────────────────────────────────────              ─────────────────────────────────────────────
        reads the book, the teacher's list, exams          shows "Tonight: 10 minutes"
        builds the skill map                               plays the practice, or shows the sheet to print
        writes lessons and items                 pack ──►  records what the child did, with what help
        reads photos of the child's work         ◄── sync  collects photos of written work
        diagnoses why an answer went wrong       sync ──►  schedules the next checks
        writes custom re-teaching and new items            says when it is time to sync
        talks with the parent                              no AI, no OCR, no account (optional voice key)
                              ▲
                              │ packs
                     THE COMMUNITY (a git registry of packs, checked automatically)
```

| Part | Role | Needs a model? |
|---|---|---|
| **Assistant + skills** | understanding and writing | yes, at sync points only |
| **`slk` command** | the bridge: validate, pack, import, print, digest | no |
| **App** | training and feedback, day to day | no |
| **Registry** | sharing packs | no |

## 4. The core

### 4.1 One lesson file

The assistant writes a lesson once, as skills plus a pool of small typed items. Code produces every output.

```json
{ "slk": 1, "skills": [ { "id": "S1", "name": "أنواع الأحداث", "pages": "8-9" } ],
  "items": [
    { "id": "a1", "skill": "S1", "type": "classify",
      "groups": { "شخصيّ": ["يوم دخولي المدرسة", "عيد ميلادي", "…"], "وطنيّ": ["أوّل نوفمبر", "…"] } },
    { "id": "a3", "skill": "S3", "type": "cloze", "text": "الزمان: من {الماضي} إلى {الحاضر}" } ] }
```

**Freshness by sampling:** one rich item (12 members) gives many different questions (6 drawn each time), at no token cost.

### 4.2 Components: JavaScript and data, so they run everywhere

```text
components/classify/
  component.json   # data schema, defaults, one example, instruction verb, answer kind (selected | produced | action)
  paper.js         # item -> HTML for the sheet, and the answer key
  play.js          # item -> the interactive version; reports the result to the shell
  slide.js         # optional: a visual beat for the video
  golden/          # expected output for the tests
```

- The validator, the 15-line model card, the gallery and the bundles are generated from `component.json`.
- **Acceptance gate:** a low-cost model, given only the generated card, writes a valid item on the first try.

### 4.3 Two shells, built once

| Shell | Gives every component |
|---|---|
| **Paper shell** | fixed A4 pages with bundled fonts (every family prints the same sheet), item numbers, points, key page, parent guide, two tick boxes per item (`☐ قُرِئَ لَهُ السُّؤال` `☐ أَجابَ شَفَهِيًّا`), a sheet code in the footer |
| **Play shell** | navigation, scoring, saved progress, read-aloud, logging of first attempt and help used |

**Read-aloud, decided [R]:** three levels, each falling back to the next.

1. Recorded clips in the pack (`assets/audio/`), made once with the parent's voice key (section 7.2).
2. The device's own text-to-speech, where a good voice for the language exists (to be tested per platform).
3. A button "an adult read it to me". This is the original two-pen method and always works.

All three log `support: read_aloud` the same way.

### 4.4 Four extension points

| Extension | What it is | Added by |
|---|---|---|
| **Component** | how one item type prints and plays | developers and strong models, from a template |
| **Pack** | a lesson for one curriculum unit, packaged for sharing | any parent with their assistant |
| **Recipe** | which items make a session or a sheet | anyone, about 10 lines |
| **Curriculum profile** | the syllabus and rules as data: units per grade, timeline direction, digits, instruction verbs, marking scale | one per country and level |

### 4.5 Evidence: an append-only log [A]

```json
{ "id": "e-7f3a", "t": "2026-12-03T18:40", "skill": "S3", "item": "a3#v2", "component": "cloze",
  "score": 0, "max": 1, "support": "none", "response": "produced", "where": "paper", "by": "parent_tap" }
```

| Field | Values |
|---|---|
| `support` | `none` · `read_aloud` · `oral_only` · `hint` · `unknown` |
| `response` | `selected` · `produced` · `action` |
| `by` | `auto` (played in the app) · `parent_tap` · `assistant` (marked from a photo) · `school_paper` |

Points and help are separate, so a solo score can always be computed. Status is derived, never typed. The barrier
follows by rule:

| Observed | Barrier | Training that follows |
|---|---|---|
| right, alone, produced | none | spaced checks only |
| right when selected, wrong when produced | recall | `cloze` with fading word bank, `copy_text` |
| right only after read-aloud | reading or instruction | `do_the_verb`, `read_aloud` |
| right only orally | writing | `copy_text`, tiles then typing |
| wrong even with help | concept | **ask the assistant to re-teach** (a sync request, section 5) |

### 4.6 The scheduler: spaced repetition for skills, not cards

```text
            ┌──────────────── fails a check ────────────────┐
            ▼                                               │
  NEW ──► DIAGNOSE ──► GAP (barrier known) ──► TRAIN ──► CHECK (fresh, alone) ──► SECURE ──► RETAINED
                                                                                     │
                                                              next check in 1 → 3 → 7 → 14 → 30 days
```

1. A skill moves forward only on a **fresh item answered alone**.
2. Formats rotate, so the child learns the idea and not the question.
3. Training is chosen by the barrier table above.
4. The exam date (from `scope.json`) compresses the schedule; the last two days re-check everything.
5. Ten minutes a day: due checks, then open gaps, then at most one new skill.
6. A session can be played or printed; a printed diagnostic is the same engine checking every skill once.

The scheduler is ordinary code inside the app. It is deterministic and needs no model. The assistant can adjust it
through a sync (pin a skill, change the exam date), but does not have to run it.

## 5. Sync between the app and the assistant [U]

### 5.1 Two file types, and that is all

| File | Contains | Private? | Travels |
|---|---|---|---|
| **Pack** `.slkpack` | lesson, images, optional audio. Data only, never code | no: made to be shared | assistant → app, and family → family |
| **Sync** `.slksync` | the child's evidence, requests, photos, answers | **yes: never shared** | app ⇄ assistant, same format both ways |

A pack with no images is plain JSON text, so it can also be pasted.

### 5.2 What a sync file holds

```text
from the APP                               from the ASSISTANT
─────────────                              ──────────────────
digest.md    one page, readable            note.md      a short message for the parent
events       the whole evidence log        events       marks for photographed answers
requests     what the app needs            answers      one per request
photos/      pages the parent captured     packs        new or updated lesson content
profile      (echo of child and dates)     plan         optional: exam date, pinned skills
```

The app writes **requests**; the assistant writes **answers**. Three kinds of request are enough:

| Request | Raised when | The assistant does |
|---|---|---|
| `items` — "5 more `cloze` items for S3" | a skill is running out of unused variants | writes the items |
| `reteach` — "S1: concept gap, wrong on a1, a4" | a skill fails even with help | looks at the wrong answers, writes a fresh explanation and new items |
| `read` — "sheet R2-A, pages 1–2 attached" | the parent photographed written work instead of tapping | marks the photographed answers and returns events |

The assistant may also act unasked (a new lesson, a note to the parent), but it never has to guess what the app needs.

### 5.3 Rules that make it impossible to get wrong

1. **The app sends the whole log every time.** It is a few kilobytes. Nobody tracks "what was already sent".
2. **Merging is by event id.** Importing the same file twice changes nothing.
3. **Neither side waits for the other.** The app keeps scheduling from what it has; the assistant works from the last file it received.
4. **Skill ids never change meaning.** A new pack version can add or fix items without disturbing the history.
5. **Child data never enters a pack.** Profile and evidence live only in sync files and on the device.

### 5.4 Three ways to move the file, simplest first

| Way | Steps for the parent | Works with |
|---|---|---|
| **Share sheet** | app: *Sync → Share* to the assistant. Later, tap the file the assistant returns: it opens in the app | any assistant that accepts and returns files, on the same phone or on a laptop |
| **Same Wi-Fi** | laptop: `slk sync` shows a QR code. App: *Sync → Scan*. Both directions in one step | coding assistants on a laptop |
| **Paste** | app: *Sync → Copy as text* (no photos). Paste into the chat; paste the reply back | any chat assistant at all |

On the laptop there is nothing to sync when the app is used in the browser: `slk` serves it locally and it saves
straight into the subject folder [R].

### 5.5 What the assistant sees at a sync

`slk sync` (or the `digest.md` inside the file, for chat assistants) gives the assistant one short page:

```text
Child: التلميذ(ة) · history · exam in 9 days · 6 sessions since last sync
Alone on fresh items: S2 ✓✓  S4 ✓✓✓  S3 ✗✓  S1 ✗✗
Requests:
 1. reteach S1 (concept): wrong on a1#v2, a4#v1 — linked "وطني" to "يخص المسلمين" twice
 2. items S3: 5 more cloze (card below)
 3. read: sheet R2-A pages 1–2 (photos attached)
[card: cloze — 15 lines]
```

The assistant answers the requests, runs `slk pack`, and hands back one file. That is the whole routine, and it is
small enough for a low-cost model. The router skill teaches exactly this routine and nothing else.

### 5.6 The loop, with its sync points

```text
1  parent + assistant   sources → skill map → lesson            ──► pack ──►  app
2  app                  diagnose: play, or print and mark
3  app                  train and re-check, daily, on its own
4  app → assistant      only when a request exists               ──► sync ──►  assistant
5  assistant            custom teaching, new items, photo marks  ──► sync ──►  app
   back to 3
```

With a rich pack, steps 4–5 are rare. With a community pack, step 1 needs no assistant at all.

## 6. The app [U]

**One codebase, every phone.** The core is the web code of section 4.2. The same code runs:

- in the laptop browser, served by `slk`;
- as an installable web app on any phone;
- as a native build for Android and iPhone through a thin wrapper (for example Capacitor) that adds file
  opening, sharing, printing and the camera.

A separate Flutter or native app would need every component written a second time, which breaks R3.

**Where people get it, for now: the project's GitHub page only.**

| Device | How | Notes |
|---|---|---|
| Android | download the `.apk` from the repository's Releases | the phone asks once to allow installing from the browser. Sign every release with the same key so updates install over the old version |
| iPhone, iPad | open the web app hosted on GitHub Pages and "Add to Home Screen" | iPhones cannot install a downloaded app file; the web app is the route until a store release |
| Laptop | `slk` serves it locally, or open the GitHub Pages address | nothing to install |

- The README's first screen has one download button per device.
- The app checks a small version file on GitHub Pages and tells the parent when a newer release exists.
- The pack registry index is served from the same GitHub Pages site, so everything lives in one place.
- App stores come later, once the app is proven. They add review rules, fees and delays that are not worth paying yet.

| Screen | Does |
|---|---|
| **Tonight** | the scheduler's 10 minutes: play, or open the sheet to print or to copy into a notebook |
| **Mark** | the key beside each item; the parent taps ✓ or ✗ and the help given. Or: *Add photo*, and the assistant marks at the next sync |
| **Progress** | per skill: what was observed, with which help, and when the next check is |
| **Packs** | open a file, browse the registry, share |
| **Sync** | one button; shows a badge when requests are waiting |

What the app deliberately does not have: text recognition, handwriting reading, content generation, a model,
accounts, ads, analytics, a server. The only key it ever takes is the optional voice key (section 7.2).

- **Photos are just photos.** The parent picks the sheet from a list and takes a picture of each page. No corner
  marks, no zone detection. The assistant, which can see, does the reading.
- **Copybook mode:** no printer. The child reads the sheet on screen and writes in a notebook; the parent taps or photographs.
- **School papers:** a real exam returned by the teacher is photographed and sent as a `read` request.
- The app is addressed to the parent; a child mode locks the screen to the current session.
- Later, if the app goes to the stores: check their rules for apps used by children first. An iPhone store release
  needs a Mac and a paid developer account.

## 7. Nothing to install: a browser is enough [U]

### 7.1 Three levels, and the first one is complete

| Level | The user needs | They get |
|---|---|---|
| **0. Browser only** | open the project's web page (GitHub Pages); it keeps working offline after the first visit | summary, practice, printable sheets, tap marking, the scheduler, packs, sync by file or paste, voice with a key, films that play in the page |
| **1. Plus Python** (no extra packages) | Python 3, already present on most Mac and Linux machines | the `slk` command: instant checking for the assistant, saving straight into the folder, QR sync, pack checking |
| **2. Creator extras** | ffmpeg and similar | MP4 export, music and sound-effect mastering |

Level 0 is the product. Levels 1 and 2 are conveniences, and the README says so on its first screen.

How level 0 works:

- **No build step for the user.** Components draw in the page (section 4.2). The assistant writes the lesson
  file; the parent opens the page and drops the file onto it.
- **Two ways in, one build:**

  | Entry | For whom | Notes |
  |---|---|---|
  | **The hosted page** (GitHub Pages), the main way | everyone | a normal `https` page: saved progress is reliable, it caches itself for offline use, and the voice call works. Lessons and packs stay on the device; they are opened by drag-and-drop or a file picker and are never uploaded |
  | **The unzipped folder**, opened by double-click | no internet at all | browsers restrict pages opened this way: no modules, no loading of neighbouring files, unreliable saved progress. So this copy is one pre-bundled script, files are opened by drag-and-drop, and results are kept by exporting the sync file |

  With level 1, `slk` serves the same page locally and neither restriction applies.
- **Checking happens in the page too.** If the lesson has a mistake, the page lists it with a *Copy for the
  assistant* button. The rules live as data in each `component.json`, read by a small checker in the page and the
  same small checker in `slk`, so they cannot disagree.
- **Printing is the browser's own Print**, to a printer or to "Save as PDF". Headless Chrome is no longer needed.
- **No install script.** The assistant is pointed at the folder and reads `AGENTS.md`. For people who want the skills
  available everywhere, `slk install` replaces the two bash scripts and works on Windows, Mac and Linux.

### 7.2 Voice with a Google AI Studio key, directly

What the parent does:

1. Open *Settings → Voice* in the hub or the app.
2. Paste the key from Google AI Studio.
3. Press *Test*. A sentence is spoken. Done.

What happens behind it:

| Point | Design |
|---|---|
| Who calls the speech service | the page itself. No Node, no ffmpeg, no `.env` editing. `slk` reads the same key for assistants that work from the command line |
| Where the key lives | on that device only, shown masked. Never in a pack, never in a sync file |
| What is voiced | the read-aloud clips for items, and the narration of film beats |
| Where clips go | into the pack (`assets/audio/`). The phone, and any family the pack is shared with, hear them without a key |
| Audio format | the service returns raw sound; the page adds a WAV header and stores it (about 3 MB per minute). No external tool |
| Keeping packs light to share | a pack is exported **without audio** (a few kilobytes) or **with audio**. Film narration is never put in a pack. `slk pack check` warns above a size limit. Where the browser can compress sound itself, export uses that; otherwise WAV. Test compressed playback on iPhones before relying on it |
| Free keys allow few requests per day | several lines go in one request, with marked pauses, and code splits them. Check the current limits before promising a number |
| Checking the result | a *Listen and redo* list: each clip has play and re-record buttons. This replaces the alignment and cut-edge tools for the general user |
| Numbers in Arabic speech | code turns `1954` into words before sending, using the language rules in the curriculum profile. The assistant no longer has to remember this rule |
| No key at all | the device voice, then the "an adult read it" button (section 4.3). Nothing breaks |

What is sent to Google is lesson text only. Nothing about the child is ever sent.

### 7.3 Films on a modest PC

The heaviest job in the kit today is rendering a film to MP4 with a headless browser and ffmpeg. The general user
does not need it.

- **The film is a page that plays.** Beats are drawn by `slide.js`, narration clips play in step, and each beat lasts
  as long as its clip. It opens in the hub and in the app.
- **MP4 is an export, not a requirement** (level 2). For a quick share, the phone's or PC's own screen recorder is enough.
- **Light mode.** When the page detects slow frames it turns off the heavy effects.

### 7.4 Rules for a modest PC

- Nothing runs in the background and nothing is compiled.
- Everything works offline after the download, except creating new voice clips.
- Any one page stays small enough to open quickly on an old laptop or phone.

## 8. Sharing packs [U][N]

```json
{ "slk": 1, "id": "dz/3ap/history/t1-d1", "version": "1.2.0",
  "title": "التاريخ — الحدث والمكان والزمان", "lang": "ar",
  "curriculum": "dz-primary", "grade": "3ap", "subject": "history", "unit": "t1-d1",
  "needs": { "classify": 1, "sequence": 1, "cloze": 2 },
  "license": "CC-BY-SA-4.0", "authors": ["…"], "reviewed_by_teacher": false }
```

| Rule | Why |
|---|---|
| Data only, never code | a shared file can never run anything on a phone |
| No scanned book pages or copied exam sheets | copyright |
| No child data | privacy |
| One content licence (suggest CC BY-SA 4.0); code stays MIT | remixing allowed, improvements flow back |
| `needs` lists components and versions | an older app says "update to open this" instead of breaking |

- **Send the file:** any messaging app. This alone covers a class parent group.
- **The registry:** a public git repository, `packs/<country>/<grade>/<subject>/<unit>/`. A pull request triggers
  `slk pack check`; a static index is rebuilt for the app. No server, no accounts.
- **A sheet code:** pack id + recipe + seed. A teacher sends one line and every family gets the identical sheet.
- **Coverage board:** the curriculum profile lists every unit; the registry shows which have a pack. Empty cells are the to-do list.
- **Remix:** `"extends": "<pack id>"` adds items or a teacher's wording without copying.
- **Report a mistake:** a button on any item prepares a report with pack id, version and item id.

## 9. Video keeps a creative layer [R]

Video is optional and never blocks a session. When a parent wants one, it is made in three steps, and the first two
are cheap. The expensive work (full narration, voice, rendering) starts only after the parent has seen the storyboard.

| Step | Who | Produces | Cost |
|---|---|---|---|
| **1. Outline** | assistant | a beat list: for each beat one line of intent, the item ids it uses and the `slide.js` component that draws it. No narration yet | a few hundred characters |
| **2. Storyboard** (optional, recommended) | `slk storyboard`, no model | one page: a still frame of every beat, its intent line, its estimated seconds and the total length. Opens in the hub and in the app | 0 tokens |
| **3. Film** | assistant, then tools | narration written **only for the beats that were kept**, then voice and render | the real cost |

What the parent can do on the storyboard page, with no model involved:

- remove a beat, reorder beats, or mark one "too long";
- tap *Approve*, or write one short comment per beat.

The approved order and the comments go back to the assistant as a few lines (in the next sync, or pasted). The
assistant then writes narration for the final beats only.

Why this saves tokens:

- A change at the outline stage costs one line. The same change after narration and voice costs a rewrite, a
  re-recording and a re-render.
- Beats that are cut never get narration written.
- A parent who only wanted a 2-minute clip sees "9 beats, about 6 minutes" before anything expensive happens.

The storyboard step can be skipped: `slk video --no-storyboard` goes straight from outline to film.

## 10. Component backlog

| Group | Components |
|---|---|
| **Unify what exists** | `classify`, `sequence`, `match`, `truefalse`, `choice`, `cloze`, `passage`, `fact` |
| **New, by value** | `cloze` fading mode · `do_the_verb` · `label_image` · `copy_text` · `read_aloud` · `word_order` · `transform` · `compare` · `chain` |
| **Generators** (parameters in, items and key out) | `column_arithmetic` · `place_value` · `number_line` · `times_table` · `clock`, `money`, `measure` |

Details are in `master-feedback-v2.md`, section 6.

## 11. The plan

| Phase | Build | Done when |
|---|---|---|
| **0. Baseline** | Run history round 2 with the kit as it is. Time the parent's preparation; note every obstacle [F][A] | a second round exists and a baseline is measured |
| **1. Honest data** | Evidence log (4.5). Scoring fix in `mark_exam.py`. `skill` on exam and marking items. Tick boxes. `child.json` (gender, background, language policy) and `scope.json` (teacher's list with handwritten notes, exam date) [R]. One mastery wording. "Tonight" panel in the hub | the report shows a solo score and the help given, per skill |
| **Exit ramp A** | *Enough for your own child's exams.* | |
| **2. One slice, then all** | `classify` in JavaScript from a lesson file, on paper and in play. It must work three ways with nothing installed: from the hosted page, from the unzipped folder by double-click, and served by `slk` locally so marks are saved. **Measure tokens against today.** Then move the other blocks; generate validator and cards | adding a component touches one folder; the saving is a number |
| **3. Scheduler and play shell** | Section 4.6, sampling variants, recipes, saved progress, read-aloud with the device voice and the "an adult read it" button | a week of sessions runs with no model call |
| **4a. Pack, sync, release** | `.slkpack`, `.slksync`, `slk pack`, `slk sync` (inbox and outbox folders), `slk pack check`, the router skill with the sync routine. `slk install` replaces the bash scripts; tested on Windows. `git init`, tests, `CONTRIBUTING.md`. History pack | assistant → pack → practice → sync → assistant works end to end on a laptop |
| **Exit ramp B** | *A real open-source release for people who use an assistant on a laptop.* | |
| **4b. Registry** | registry repository, CI index, coverage board, gallery; science, Islamic studies and Arabic packs, anonymised | a stranger installs a pack and completes a loop from the README |
| **4c. Voice** | *Settings → Voice* with a pasted key, lines batched and split, number-to-words, *Listen and redo*, pack export with or without audio (section 7.2) | a parent gets recorded read-aloud clips by pasting a key and pressing Test |
| **5. Phone app** | the same core wrapped for phones: Tonight, Mark (tap and photo), Progress, Packs, Sync by share sheet and by paste. Android `.apk` in GitHub Releases; web app on GitHub Pages | a parent downloads it from the GitHub page and completes a full loop with any assistant |
| **6. One-tap sync** | QR pairing over Wi-Fi with `slk sync`; in-app notice of new releases | sync is two taps |
| **7. Breadth** | components and generators from the backlog; profiles for other countries; video outline → storyboard → film that plays in the page (sections 7.3 and 9) | outside contributors add most of them |
| **Later** | app store releases | only after the GitHub release is in real use |

## 12. How to know it worked

| Kind | Measure | Now | Target |
|---|---|---|---|
| **Child** | solo score on fresh items, round 1 → round 2, per skill | not measured | every targeted skill up |
| **Child** | skills still answered alone one week later | not measured | 9 of 10 |
| **Parent** | preparation time per session | measure in Phase 0 | under 5 minutes |
| **Parent** | taps to sync | no path exists | 2 |
| **Parent** | things to install before the first session | Python and Chrome | 0 |
| **Parent** | steps to get a voice | 3 installs and a hand-edited file | paste a key, press Test |
| **Parent** | heaviest job on the PC | rendering a film with a headless browser | opening a page |
| **Parent** | families that complete a second round | 0 of 1 | most |
| **Tokens** | to write a lesson | 57 KB read, 41 KB written | under 8 KB read, one file written; 0 with a pack |
| **Tokens** | per sync | a full round rewritten | one digest page read, only the requested items written |
| **Tokens** | day-to-day practice and scheduling | — | 0 |
| **Builder** | first-try valid items from a low-cost model | not measured | 9 of 10 per component |
| **Builder** | folders touched to add a component | 3–4 places | 1 |
| **Community** | units covered on the coverage board | 0 | grows monthly, mostly from outside |

No "10x" claim before the Phase 0 baseline and a comparable later session exist [A].

## 13. Decisions to make now

| Decision | Recommendation | Why now |
|---|---|---|
| Where the AI lives | only in the assistant; none in the app. Voice is the one optional exception | keeps the app simple and free to run |
| App codebase | one web core, wrapped for phones | components are written once |
| App distribution | GitHub only for now: `.apk` in Releases, web app on Pages | free, immediate, no store review; one signing key must be chosen and kept safe from the first release |
| Video | outline → optional storyboard → film | the parent approves before the expensive steps |
| Install levels | 0 browser only · 1 plus Python · 2 creator extras | every new feature must say which level it needs; level 0 must stay complete |
| Voice | pasted key in Settings, called from the page; clips stored in the pack | removes Node and ffmpeg from the general user's path |
| Film | a page that plays; MP4 is an optional export | a modest PC can do it |
| Component language | JavaScript and data | must run on every device |
| Files | two types: pack (public) and sync (private) | the whole protocol rests on this |
| Child data | append-only event log; full log in every sync | no sync state to get wrong |
| Pack licence | CC BY-SA 4.0 (owner's choice) | before the first outside contribution |
| Backend | none | no cost, no accounts, no data about children |

## 14. Risks

| Risk | Guard |
|---|---|
| The refactor delays the real loop | Phases 0–1 need no refactor; exit ramp A |
| The lesson file saves less than hoped | Phase 2 measures one component first |
| Moving a file feels like work and parents stop syncing | the app schedules on its own for days; it asks for a sync only when a request exists; three transports; Phase 6 makes it two taps |
| Assistants differ in handling files | the paste path needs only text; test the routine on at least three assistants in Phase 4a |
| Installing an `.apk` from outside the store worries some parents, and the phone shows a warning | a short illustrated install guide in the README; the web app as the no-install alternative; signed releases with published checksums |
| Pages opened by double-click are restricted by browsers (modules, neighbouring files, saved progress, possibly the voice call) | the hosted page is the main entry; the folder copy is a single bundled script with drag-and-drop and export; `slk` serving removes the limits. Prove all three in Phase 2 with `classify` |
| Audio makes packs heavy on mobile data | export without audio by default; narration stays out of packs; size warning in `slk pack check` |
| Free voice keys have small daily limits | several lines per request; clips are made once and stored in the pack; shared packs already carry their audio |
| Splitting one recording into lines cuts a word | the *Listen and redo* list; one line per request for people with a paid key |
| Device text-to-speech is poor for a language | the "an adult read it" level always works; packs can carry audio |
| Wrong or low-quality packs spread | `slk pack check`, teacher-reviewed flag, report-a-mistake, versions |
| Spaced intervals are guesses | fixed and explainable first; full log kept to tune later |

---

**Next step:** stop refining this document and start Phase 0, then Phase 1.
