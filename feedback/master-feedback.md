# Study Loop Kit — Master Feedback and Build Plan (v5)

- **Date:** 2026-12-02
- **Merged from:** `neon-feedback.md` [N], `opus-5.5-feedback.md` [O], `fable-5.2-feedback.md` [F],
  `astra-feedback.md` [A], the reviews of v2 and v3 [R], and the owner's direction [U]
- **Compiled by:** Claude Fable 5.2
- **Previous versions:** `master-feedback-v2.md`, `master-feedback-v3.md`, `master-feedback-v4.md`
- **UX analysis behind v5:** `ux-analysis.md` (use cases, friction audit with three personas, redesign)

**What changed in v5 (the UX pass)**

Each change answers a friction found in `ux-analysis.md`; the codes in brackets are that document's finding ids.

| Change | Why |
|---|---|
| The first screen is three buttons and a demo lesson; every lesson has one **Start** | an empty first screen and a choice the app should make [I1, I6] |
| The profile is one question at the first Start (*بنت / ولد*); the rest is optional or set by the assistant | a form before any value [I2] |
| Three tabs instead of five; marking and the assistant exchange are cards on Home | places the parent had to remember to visit [I3] |
| Marking is "tap the wrong ones, then *The rest are right*" | three inputs per item [I4] |
| A lesson is shared as a **link** first; the file is the fallback | tapping a file in WhatsApp does nothing without the installed app [N1] |
| *Open* is the main action; *Install* is suggested after the second session | the Android warning before any value [N2] |
| The Android build is a shell around the hosted core | reinstalling to get new components [N10] |
| **Every exchange with the assistant carries its own instructions** | a fresh chat knows nothing about the kit [N3] |
| The paste exchange is redesigned; its target is corrected from "2 taps" to about six actions with no typing | the old target was wrong [I5] |
| A waiting re-teach request never blocks practice | child stuck while the parent has not pasted the answer [X4] |
| Lessons load partially; mechanical errors repair themselves | one bad item blocked a whole lesson [N7] |
| Typed answers are compared forgivingly; the parent can override | right answers marked wrong for a vowel mark [N9] |
| Save after every item, resume, and never show a backlog | interrupted sessions and missed days [X1, X2] |
| Backup, restore and merging two phones use the same private file | history lost with a cleared browser or a new phone [X3] |
| Voice: the key is tested on paste; clips are made in the background and resume after the daily limit | waiting and dead ends [N6, I7, X6] |
| A skill is not promoted on a lucky guess | false "secure" from choice items [P1] |
| Plain words on screen (*Lesson*, *Send to my assistant*, *Alone / With help*) | jargon [N4] |
| New **section 15**: acceptance criteria, state handling and the technical additions | locks the behaviour in |

**What changed from v3 (v4)**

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
| `by` | `auto` (played in the app) · `parent_tap` · `parent_override` ("my answer was right") · `assistant` (marked from a photo) · `school_paper` |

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
7. **No promotion on a guess.** A skill becomes secure on one produced or action answer, or on two selected
   answers in two different formats.
8. **No backlog is ever shown.** After missed days the app offers one normal session, chosen by priority.
9. **Never blocked on the assistant.** While a re-teach request waits, the skill is practised with what exists
   (its fact card, then an easier format).

The scheduler is ordinary code inside the app. It is deterministic and needs no model. The assistant can adjust it
through a sync (pin a skill, change the exam date), but does not have to run it.

## 5. Sync between the app and the assistant [U]

### 5.1 Two file types, and that is all

| File | Contains | Private? | Travels |
|---|---|---|---|
| **Pack** `.slkpack` | lesson, images, optional audio. Data only, never code | no: made to be shared | assistant → app, and family → family |
| **Sync** `.slksync` | the child's evidence, requests, photos, answers | **yes: never shared** | app ⇄ assistant, same format both ways |

A pack with no images is plain text, so it can also be pasted, or carried inside a link (section 8).
On screen a pack is called a **Lesson**, and the exchange is *Send to my assistant* / *Paste the answer*.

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
| **Paste** (works everywhere) | Home card → *Send to my assistant*: the text is copied and the share sheet opens. Send it in the chat. Copy the reply, return to the app, press the large **Paste the answer** button. About six actions, no typing | any chat assistant at all |
| **Share sheet with a file** | the same card → *Send with photos*. The reply file opens from the app's *Open file* | assistants that accept and return files |
| **Same Wi-Fi** | laptop: `slk sync` shows a QR code. App: **Scan** once. Both directions in one step, then tell the assistant "sync" | coding assistants on a laptop |

**Every exchange carries its own instructions.** The text begins with about ten plain lines: what this is, what to
return, and in what form. A chat assistant that has never seen the kit can answer the three request kinds. The
skill package is needed only to author a lesson from sources.

**The reader is forgiving.** It ignores chat formatting around the content, accepts the valid parts of a reply and
lists the rest with a *Copy the fix request* button, and ignores a reply it has already applied.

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

- The README's first screen has one **Open** button (the web page). The Android download is a second, smaller link.
- The app checks a small version file on GitHub Pages and tells the parent when a newer release exists.
- The pack registry index is served from the same GitHub Pages site, so everything lives in one place.
- App stores come later, once the app is proven. They add review rules, fees and delays that are not worth paying yet.

**First opening:** one question, three large buttons: *I received a lesson* · *Find a lesson for my child's class* ·
*Make one with my assistant*. A demo lesson sits below them. Nothing else is asked.

| Tab | Shows |
|---|---|
| **Home** | **Start** (tonight's 10 minutes), or **Continue (4 left)**. Below it, cards that appear only when needed: *A sheet is waiting for marks* · *Your assistant can help with 2 things* · *Save a backup* |
| **Lessons** | installed lessons, lessons from other families, *Open file*, *Share* |
| **Progress** | one line per skill: 🟢 alone · 🟡 with help · 🔴 not yet, and the day of the next check |

- **Marking card:** every item beside its key. Tap the wrong ones (tap again for "half"), optionally the
  *with help* chip, then **The rest are right**. Or *Add photo* and let the assistant mark.
- **Session:** saved after every item. The child sees progress dots and, at the end, one line: what went well and
  when the next session is.
- **Child mode:** the back gesture does nothing; a 2-second hold on the corner icon leaves it.
- **Install** is suggested after the second finished session, never before the first.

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

1. Open *Settings → Voice*. Three pictured steps and a direct link show how to get the key from Google AI Studio.
2. Paste the key. It is tested at once and a sentence is spoken. Done.

Clips are then made in the background. A session never waits for them, an existing clip is never made twice, and at
the daily limit the screen says "12 of 30 ready. The rest continue tomorrow." A wrong key, an exhausted limit and
no connection each get their own plain message.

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
| `needs` lists components and versions | the hosted page is always current; an older offline copy opens what it can and offers *Update* |

- **Send a link (first choice):** a community lesson is a short link with its id. A private lesson without images
  travels inside the link itself, compressed, after the `#` (that part is never sent to a server). Tapping the link
  opens the page with "Add this lesson? **Start**". Above a safe length the app offers the file instead.
- **Send the file:** for lessons with images or audio, and for hand-over with no internet.
- **Shared lessons fit every child:** instructions are written in the first person («أُصَنِّفُ»), as schoolbooks do.
  `slk pack check` warns when a lesson addresses a boy or a girl directly.
- **The registry:** a public git repository, `packs/<country>/<grade>/<subject>/<unit>/`. A pull request triggers
  `slk pack check`; a static index is rebuilt for the app. No server, no accounts. For people who do not use
  git, *Offer this lesson* opens a pre-filled issue form with the lesson attached (a GitHub account is still needed).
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
| **2. One slice, then all** | `classify` in JavaScript from a lesson file, on paper and in play. It must work three ways with nothing installed: from the hosted page, from the unzipped folder by double-click, and served by `slk` locally so marks are saved. **Measure tokens against today.** The loader repairs mechanical errors and accepts lessons partially. Then move the other blocks; generate validator and cards | adding a component touches one folder; the saving is a number |
| **3. Scheduler and play shell** | Section 4.6 (including rules 7–9), sampling variants, recipes, save after every item and resume, forgiving answer comparison, read-aloud with the device voice and the "an adult read it" button. The three-tab layout, first-opening screen and marking card of section 6 | a week of sessions runs with no model call |
| **4a. Pack, sync, release** | `.slkpack`, `.slksync`, `slk pack`, `slk sync` (inbox and outbox folders), `slk pack check`, the router skill with the sync routine. Self-explaining exchange text, the forgiving reader, lesson links, backup and restore. One `inbox/` folder for sources. `slk install` replaces the bash scripts; tested on Windows. `git init`, tests, `CONTRIBUTING.md`. History pack | assistant → pack → practice → sync → assistant works end to end on a laptop |
| **Exit ramp B** | *A real open-source release for people who use an assistant on a laptop.* | |
| **4b. Registry** | registry repository, CI index, coverage board, gallery; science, Islamic studies and Arabic packs, anonymised | a stranger installs a pack and completes a loop from the README |
| **4c. Voice** | *Settings → Voice* with a pasted key, lines batched and split, number-to-words, *Listen and redo*, pack export with or without audio (section 7.2) | a parent gets recorded read-aloud clips by pasting a key and pressing Test |
| **5. Phone app** | the same core on phones: the hosted page first, with *Install* offered later. Android `.apk` in GitHub Releases as a shell around the hosted core. Photos, share sheet, screen kept awake in copybook mode | a parent downloads it from the GitHub page and completes a full loop with any assistant |
| **6. One-scan sync** | QR pairing over Wi-Fi with `slk sync`; in-app notice of new releases | with a laptop, an exchange is one scan and one word to the assistant |
| **7. Breadth** | components and generators from the backlog; profiles for other countries; video outline → storyboard → film that plays in the page (sections 7.3 and 9) | outside contributors add most of them |
| **Later** | app store releases | only after the GitHub release is in real use |

## 12. How to know it worked

| Kind | Measure | Now | Target |
|---|---|---|---|
| **Child** | solo score on fresh items, round 1 → round 2, per skill | not measured | every targeted skill up |
| **Child** | skills still answered alone one week later | not measured | 9 of 10 |
| **Parent** | preparation time per session | measure in Phase 0 | under 5 minutes |
| **Parent** | actions for an exchange with the assistant | no path exists | about 6 with any chat assistant, no typing; 1 scan with a laptop |
| **Parent** | from tapping a shared lesson link to the child's first question | not possible | under 1 minute, 3 taps |
| **Parent** | time to mark a 19-item sheet | photos and a vision model | about 1 minute |
| **Parent** | sessions lost to an interruption | not specified | 0 |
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
| Android build | a shell around the hosted core, cached for offline use | new components arrive without reinstalling. Cost: the first launch needs a connection |
| Sharing | link first, file second | a link opens on any phone with nothing installed |
| Words on screen | Lesson · Send to my assistant · Alone / With help | fixed before any screen is built |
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
| Moving a file feels like work and parents stop syncing | the app schedules on its own for days; it asks for a sync only when a request exists; the text explains itself to any assistant; with a laptop, Phase 6 makes it one scan |
| Assistants differ in handling files | the paste path needs only text; test the routine on at least three assistants in Phase 4a |
| Installing an `.apk` from outside the store worries some parents, and the phone shows a warning | a short illustrated install guide in the README; the web app as the no-install alternative; signed releases with published checksums |
| Pages opened by double-click are restricted by browsers (modules, neighbouring files, saved progress, possibly the voice call) | the hosted page is the main entry; the folder copy is a single bundled script with drag-and-drop and export; `slk` serving removes the limits. Prove all three in Phase 2 with `classify` |
| Audio makes packs heavy on mobile data | export without audio by default; narration stays out of packs; size warning in `slk pack check` |
| Free voice keys have small daily limits | several lines per request; clips are made once and stored in the pack; shared packs already carry their audio |
| Splitting one recording into lines cuts a word | the *Listen and redo* list; one line per request for people with a paid key |
| Device text-to-speech is poor for a language | the "an adult read it" level always works; packs can carry audio |
| Wrong or low-quality packs spread | `slk pack check`, teacher-reviewed flag, report-a-mistake, versions |
| Spaced intervals are guesses | fixed and explainable first; full log kept to tune later |
| Long lesson links look odd or get cut by a messaging app | a length limit with automatic fallback to the file; community lessons use short id links |
| A browser clears the page's storage, or the phone is replaced | ask the browser to keep the storage; every exchange is a backup; a 14-day reminder; *Restore* from any backup file |
| The exchange with a chat assistant stays at about six actions | it is needed only when a request exists; practice never waits for it; the laptop path is one scan |

## 15. Experience requirements (from the UX pass)

Internal words stay in the code. On screen: **Lesson** (pack), **Send to my assistant / Paste the answer** (sync),
**Alone / With help** (support). Recipes, components and barriers are never named to the parent.

### 15.1 Stories and acceptance criteria

| # | Story | Given | When | Then |
|---|---|---|---|---|
| A1 | Start from a shared lesson | the parent has never opened the app and receives a lesson link | they tap the link | the page opens on "Add this lesson?" with one **Start** button; no account, form or install is requested |
| A2 | | the lesson is added and no child is set | they tap **Start** | one question appears (*بنت / ولد*); after one tap the first question is on screen |
| A3 | | the device is offline and the link holds the lesson after `#` | they tap the link on a device that has opened the page before | the lesson is added and the session starts |
| A4 | First opening with no lesson | nothing is installed | the app opens | three buttons and a demo lesson are shown; no empty screen exists |
| B1 | Session | a session of 8 items is at item 4 | the app is closed or the phone locks | the four answers are saved |
| B2 | | a session was left unfinished today | the app is reopened | Home shows **Continue (4 left)** and resumes at item 5 |
| B3 | | a session was left unfinished | midnight passes | the remaining items return to the pool; nothing is recorded as wrong |
| B4 | | the child has not practised for 9 days | the parent opens Home | one session of normal length is offered; no overdue count is shown |
| B5 | | the item expects «الماضي» | the child types it without vowel marks, or with a different hamza or ta marbuta form | it is accepted |
| B6 | | the typed answer is one letter away | the child submits | "almost: check the spelling" is shown and one more try is allowed; nothing is recorded yet |
| B7 | | the child insists a rejected answer was right | they tap *My answer was right* | the parent is asked to confirm; the event is recorded with `by: parent_override` |
| B8 | | no recorded clip and no device voice exist for the language | the child taps the speaker | "Ask a grown-up to read it" appears with a confirm button; the answer is logged `support: read_aloud` |
| B9 | | a skill has only been answered through choice items | one choice answer is right | the skill is not yet secure; a second format is scheduled |
| C1 | Mark a sheet | a 19-item sheet was shown or printed yesterday | the parent opens Home | a card *A sheet is waiting for marks* is present |
| C2 | | the marking card is open | the parent taps 3 items and then **The rest are right** | 3 events are saved as wrong and 16 as right, all `support: none` unless a chip was changed |
| C3 | | 9 of 19 items are marked | the app is closed and reopened | the card reopens at item 10 with the 9 marks kept |
| C4 | | the parent adds photos instead | a photo is very dark or very small | *Retake* is suggested before leaving the screen |
| C5 | | photos are waiting for the assistant | the next session is built | the photographed items are "waiting" and other skills are scheduled normally |
| D1 | Exchange | a request exists | the parent taps *Send to my assistant* | the text is on the clipboard and the share sheet is open; the text starts with instructions any assistant can follow |
| D2 | | the parent returns to the app after sending | Home is shown | a large **Paste the answer** button is visible |
| D3 | | the clipboard holds a reply wrapped in chat formatting | they tap **Paste the answer** | the content is found and applied; a one-line summary says what was added |
| D4 | | 3 of 40 returned items are invalid | the reply is applied | 37 load; a card offers *Copy the fix request* for the other 3; the session can start |
| D5 | | the same reply is pasted again | they tap **Paste the answer** | nothing changes and a short note says it was already applied |
| D6 | | a re-teach request has had no answer for 5 days | the scheduler builds a session | that skill is practised with its fact card and an easier format |
| E1 | Keep the history | the app has stored events | the page is opened | it has asked the browser to keep its storage |
| E2 | | no exchange or backup happened for 14 days | Home is shown | a *Save a backup* card appears; one tap produces the file |
| E3 | | a fresh install | the parent opens a backup or exchange file | *Restore?* is offered; after confirming, Progress shows the full history |
| E4 | | two phones hold different events for the same child | one opens the other's file | both sets are present and no event is duplicated |
| F1 | Voice | the clipboard holds a key | the parent pastes it in *Settings → Voice* | it is tested at once and a sentence plays, or a plain message says what is wrong |
| F2 | | 30 clips are needed and the daily limit allows 12 | generation runs | 12 clips are stored, the screen says the rest continue tomorrow, and sessions work meanwhile |
| F3 | | a clip exists for a line | the lesson is opened again | the clip is not requested again |
| G1 | Make a lesson | the parent chose *Make one with my assistant* | the screen opens | one **Copy** button gives the first message for the assistant and says where to put the photos (`inbox/`, or attach them in the chat) |
| G2 | | the lesson has wrong digit style, missing ids or unknown keys | it is loaded | these are repaired silently and listed in a details view |
| H1 | Share | a lesson without images is open | the parent taps *Share* | a link is produced; if it would be too long, the file is offered instead |
| H2 | | any lesson is shared | the link or file is inspected | it holds no profile, no events and no photos |
| I1 | Storyboard | a storyboard of 9 beats is shown | the parent taps **Approve all** | the order is saved and the assistant's next message can proceed |

### 15.2 States

| Screen | Loading | Empty | Error | Interrupted |
|---|---|---|---|---|
| **Home** | the last known Home is shown at once, then refreshed | three buttons and the demo lesson | "Something went wrong. Your progress is safe." with **Try again** | **Continue (n left)** |
| **Session** | the first item is ready before **Start** can be pressed | cannot happen: a lesson with no usable item cannot be started | an item that fails to draw is skipped and reported in details | saved after every item |
| **Marking card** | items listed immediately; photos load after | the card is absent when no sheet waits | a photo that cannot be saved keeps the marks | reopens at the next unmarked item |
| **Exchange** | "Preparing…" for under a second | the card is absent when no request exists | unreadable paste: "This does not look like an answer from your assistant" with **Paste again**; partly valid: accepted in part | the request stays on Home until answered |
| **Lessons** | installed lessons first; community list after | "No lessons yet" with the three first-screen buttons | no connection: installed lessons still open; the community list says "offline" | a half-added lesson is discarded and can be reopened from the same link |
| **Progress** | last known values | "Play the first session to see progress here" | — | — |
| **Voice** | background progress "n of m" | the three pictured steps | wrong key · limit reached · no connection, each in plain words | resumes; made clips are kept |

### 15.3 Technical additions

| Addition | Supports |
|---|---|
| Lesson-in-link encoder and reader, with a length limit and file fallback | A1, A3, H1 |
| Forgiving reader for pasted text: finds the content inside chat formatting, repairs mechanical errors, accepts partially, recognises a reply already applied | D3, D4, D5, G2 |
| Self-explaining exchange text (instructions, digest, requests, the needed cards) | D1 |
| Answer comparison with Arabic normalisation, listed alternatives and a one-letter tolerance | B5, B6 |
| Session state saved after every item; midnight roll-over | B1–B3 |
| Scheduler rules 7–9 (no promotion on a guess, no backlog, fallback practice) | B4, B9, D6 |
| Storage kept by request; backup, restore and merge through the private file; 14-day reminder | E1–E4 |
| Clip cache keyed by text and voice; background queue that resumes | F2, F3 |
| Photo check for brightness and size (no text reading) | C4 |
| Screen kept awake while a sheet is displayed | section 6 |
| Android shell that loads and caches the hosted core | section 6 |
| `slk pack check` rule for second-person address | H2, section 8 |

No server endpoint, account or new file type is added.

---

**Next step:** stop refining this document and start Phase 0, then Phase 1.
