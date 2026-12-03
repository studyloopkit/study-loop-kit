# Study Loop Kit — Master Feedback and Build Plan (v3)

- **Date:** 2026-12-02
- **Merged from:** `neon-feedback.md` [N], `opus-5.5-feedback.md` [O], `fable-5.2-feedback.md` [F],
  `astra-feedback.md` [A], the review of v2 [R], and the owner's new direction [U]
- **Compiled by:** Claude Fable 5.2
- **Previous version:** `master-feedback-v2.md`

**What changed from v2**

| Change | From |
|---|---|
| Child-learning measures are back beside the token measures | [R] |
| Scoring fixed: points and help given are stored separately | [A] |
| The mastery log moves to Phase 1, before any refactor; exit ramps are back | [R] |
| Components are written in JavaScript so the same code runs on a laptop and on a phone | [U] |
| Spaced repetition schedules **skills** through the whole loop, not flashcards | [U] |
| A standard pack file and a community registry | [U][N] |
| An Android app, and scanned answer sheets as feedback | [U] |
| Video keeps a creative layer | [R] |

---

## 1. The goal, as five rules

| # | Rule | In practice |
|---|---|---|
| R1 | **Strong models build, cheap models fill, no model is needed to run** | Layout, games, scheduling and marking logic are code. A low-cost model fills small data files. A finished pack runs with no model at all. |
| R2 | **Tokens are the parent's money** | Every step is measured in what a model must read and write. What code can decide, code decides. |
| R3 | **Grow by components and packs, not by outputs** | The outputs stay: summary, practice, exam, marking report, optional video. The library inside them grows. |
| R4 | **One screen, one action** | The parent opens one screen that says what to do tonight. No JSON, no tool names. |
| R5 | **Judge by the child** | Success is what the child can do alone, on a fresh question, a week later. [A][R] |

## 2. The evidence (measured in this repo)

| Fact | Breaks |
|---|---|
| A model reads 57 KB of skill docs and writes 41 KB of JSON (four specs) per round | R2 |
| The four specs restate one lesson: 85 of the summary's 122 content words are also in the app spec | R2 |
| Four unrelated vocabularies (12 exam blocks, 4 app modes, 7 slide types, summary cards); "classify" exists three times | R1, R3 |
| One block type lives in 3–4 hand-synced places | R3 |
| The specs share no skill ID [F] | R1 |
| **The score mixes help and no help.** In the demo marking, item `5ب` is green with 0 / 0.5 and `6.1 / 6.2` is green with 1.5 / 1.5. The 17 / 20 total is not a solo score, yet the mastery rule depends on one [A] | R5 |
| Mastery is defined two ways (85% in the rubric, 90% in the README) and called "100% mastery" either way [A] | R5 |
| On the first real paper the child used one pencil, so the two pens could not be told apart [F] | R5 |
| The app saves nothing; its result export is read by no tool [O] | R1 |
| Marking needs a vision model on full-page photos | R1, R2 |
| The kit needs a coding agent and a terminal [N] | R4 |
| Real run: 4 first rounds, 1 marking, 0 second rounds [F] | the loop does not repeat |

## 3. The shape of the project

Three surfaces share one core. Nothing is built twice.

```text
   AUTHORING KIT (laptop + agent)        REGISTRY (a git repository)         PHONE APP (Android)
   strong models, developers             community packs, checked by CI      parents and children
   ───────────────────────────           ──────────────────────────          ─────────────────────
   make components  ─────────────────►   (components ship with the app)
   make packs       ─────────────────►   packs/dz/3ap/history/…  ────────►   install, practise, print,
                                                     ▲                       schedule, scan, mark
                                                     └──── share back ◄───   make or extend a pack

                         THE CORE, IDENTICAL EVERYWHERE
      lesson file  ·  components  ·  two shells  ·  scheduler  ·  mastery log  ·  pack format
```

### 3.1 One lesson file (unchanged from v2)

The model writes a lesson once, as skills plus a pool of small typed items. Code produces every output from it.

```json
{ "slk": 1, "skills": [ { "id": "S1", "name": "أنواع الأحداث", "pages": "8-9" } ],
  "items": [
    { "id": "a1", "skill": "S1", "type": "classify",
      "groups": { "شخصيّ": ["يوم دخولي المدرسة", "عيد ميلادي", "…"], "وطنيّ": ["أوّل نوفمبر", "…"] } },
    { "id": "a3", "skill": "S3", "type": "cloze", "text": "الزمان: من {الماضي} إلى {الحاضر}" } ] }
```

**New in v3, freshness by sampling:** the model writes one *rich* item (say 12 members in a `classify`). Code draws a
different 6 each time. One written item gives many fresh questions, which is what spaced checks need and costs no tokens.

### 3.2 Components run everywhere: JavaScript and data only

v2 proposed `paper.py`. That cannot run on a phone. Decide now, before moving the 12 blocks:

```text
components/classify/
  component.json   # data schema, defaults, one example, instruction verb, how it is marked (auto | boxes | by hand)
  paper.js         # item -> HTML for the printed sheet, and the answer key
  play.js          # item -> the interactive version; reports the result to the shell
  slide.js         # optional: a visual beat for the video
  golden/          # expected output for the tests
```

- Python stays as the thin command (`slk`). Rendering happens in the page, so the same component works in a browser,
  in headless Chrome for PDF, and in the Android app.
- The validator, the 15-line model card, the gallery and the bundles are generated from `component.json`.
- **Acceptance gate:** a low-cost model, given only the generated card, writes a valid item on the first try.

### 3.3 Two shells, built once

| Shell | Gives every component |
|---|---|
| **Paper shell** | layout, fonts, digits, item numbers, points, key page, parent guide, two tick boxes per item (`☐ قُرِئَ لَهُ السُّؤال` `☐ أَجابَ شَفَهِيًّا`), a page code and corner marks for scanning (section 7) |
| **Play shell** | navigation, scoring, saved progress, read-aloud button, automatic logging of first attempt and help used, result export |

### 3.4 Four extension points

| Extension | What it is | Added by |
|---|---|---|
| **Component** | how one item type prints and plays | developers and strong models, from a template |
| **Pack** | a lesson file for one curriculum unit, packaged for sharing (section 6) | any parent, any model |
| **Recipe** | which items make a session or a sheet | anyone, about 10 lines |
| **Curriculum profile** | rules and the syllabus as data: units per grade, timeline direction, digits, instruction verbs, marking scale | one per country and level |

### 3.5 Evidence: what is stored about the child [A]

One append-only log of events. Status is computed from it, never typed.

```json
{ "t": "2026-12-03T18:40", "skill": "S3", "item": "a3#v2", "component": "cloze",
  "score": 0, "max": 1, "support": "none", "response": "produced",
  "where": "paper", "by": "parent_tap" }
```

| Field | Values | Why |
|---|---|---|
| `score`, `max` | numbers | the points, nothing else |
| `support` | `none` · `read_aloud` · `oral_only` · `hint` · `unknown` | help is recorded apart from points. `unknown` is allowed for old or one-pencil papers |
| `response` | `selected` · `produced` · `action` | recognising an answer is weaker evidence than writing it |
| `by` | `parent_tap` · `auto` · `boxes` · `ai_confirmed` · `school_paper` | how the mark was obtained |

- An event log merges cleanly: phone and laptop, or two parents, combine by taking all events.
- The report states what was observed ("answered alone today", "answered alone again a week later"), not "100% mastery".
- The barrier is derived by rule, which is the two-pen rubric as code:

| Observed | Barrier | Training that follows |
|---|---|---|
| right with `support: none`, `produced` | none | spaced checks only |
| right when `selected`, wrong when `produced` | recall | `cloze` with fading word bank, `copy_text` |
| right only after `read_aloud` | reading or instruction | `do_the_verb`, `read_aloud` |
| right only as `oral_only` | writing | `copy_text`, tiles then typing |
| wrong even with help | concept | re-teach: summary card, short clip, `classify` or `compare` on fresh examples |

## 4. The loop as a scheduler: spaced repetition for skills, not cards [U]

Classic spaced repetition repeats the same card. Here the unit is the **skill**, the question is always **fresh**, and
the schedule drives the whole loop.

```text
            ┌──────────────── fails a check ────────────────┐
            ▼                                               │
  NEW ──► DIAGNOSE ──► GAP (barrier known) ──► TRAIN ──► CHECK (fresh, alone) ──► SECURE ──► RETAINED
            │                                               ▲                        │
            └────────── right, alone ───────────────────────┘      next check in 1 → 3 → 7 → 14 → 30 days
```

Rules, all deterministic:

1. **A skill moves forward only on a fresh item, answered alone.** Help given keeps it where it is.
2. **Formats rotate.** The same skill is checked as a table, then a blank, then an instruction, so the child learns
   the idea and not the question.
3. **Training matches the barrier** (table in 3.5). That is the "custom content" step, chosen by rule.
4. **The exam date compresses the schedule.** Every skill gets a last check in the final two days. That list is the
   night-before sheet; it needs no separate feature.
5. **Ten minutes a day.** Due checks first, then training for open gaps, then at most one new skill. When more is due
   than fits, order by: weight of the format in real exams × weakness × days overdue.
6. **Paper and screen are one schedule.** A session can be played, or printed as a sheet of the same due items,
   because writing by hand needs paper.
7. **A printed round is the same engine in batch:** a diagnostic is "check every skill once"; a remediation round is
   "train and re-check the open gaps".

The home screen of the hub and of the app is the scheduler's output: **"Tonight: 10 minutes"** [A].

Notes:

- Start with the fixed intervals above. They are easy to explain to a parent. Keep the log complete so a learned
  schedule (for example FSRS) can be tried later; such models assume the same card is repeated, so they need testing
  before use here.
- When a skill runs low on unused variants, the app asks for a few more items **for that skill only**. That is a
  small request a cheap model handles well.

## 5. The token diet

Targets are design targets until the Phase 2 trial measures them.

| Step | Today | Target | How |
|---|---|---|---|
| Read instructions | 57 KB | under 8 KB | short router skill; only the cards of the components used |
| Write a lesson | 41 KB, four specs | one lesson file | 3.1; no styling keys |
| Fresh questions for checks | written again each round | 0 | sampling variants; generators |
| Lesson from a pack | same as above | 0 | install the pack |
| Fix mistakes | re-read, re-write | one short retry | validator errors name path, expected value and fix; `slk fix` repairs mechanical ones |
| Mark a sheet | vision model on full pages + 5 KB JSON | 0 | tap marking beside the key; boxes read on the device (section 7) |
| Choose gaps, plan the next session, write the report | model prose | 0 | the scheduler and sentence templates |
| Math items | written by the model, sometimes wrong | a few parameters | generator components |
| Vowel marks | paid in every spec | paid once | stored in the pack |

## 6. Sharing: the pack standard and the community [U][N]

### 6.1 One file

A pack is a single file, `name.slkpack` (a zip), that opens in the app when tapped in WhatsApp, Telegram or a file manager.

```text
dz-3ap-history-t1-d1.slkpack
  pack.json        # the label on the box
  lesson.json      # skills + items
  assets/          # images, each with a licence and credit
```

```json
{ "slk": 1, "id": "dz/3ap/history/t1-d1", "version": "1.2.0",
  "title": "التاريخ — الحدث والمكان والزمان", "lang": "ar",
  "curriculum": "dz-primary", "grade": "3ap", "subject": "history", "unit": "t1-d1",
  "needs": { "classify": 1, "sequence": 1, "cloze": 2 },
  "license": "CC-BY-SA-4.0", "authors": ["…"], "reviewed_by_teacher": false }
```

### 6.2 Rules that keep sharing safe and legal

| Rule | Why |
|---|---|
| **Packs are data only, never code** | a shared file can never run anything on a parent's phone. Code arrives only with the app itself |
| No scanned book pages or copied exam sheets | copyright. Page numbers and the author's own wording are fine |
| No child data, ever | the mastery log stays on the device and is never part of a pack |
| One default content licence (suggest CC BY-SA 4.0); code stays MIT | remixing is allowed and improvements flow back |
| `needs` lists components and versions | an older app says "update to open this pack" instead of breaking |
| Every image carries its licence and credit | the pack stays shareable |

### 6.3 Three ways to share, simplest first

1. **Send the file.** Any messaging app or Bluetooth. Works offline. This alone covers a class parent group.
2. **The registry:** a public git repository, `packs/<country>/<grade>/<subject>/<unit>/`. A contributor opens a pull
   request; CI runs `slk pack check` and rebuilds a static index that the app reads. No server, no accounts, no cost.
3. **A sheet code:** pack id + recipe + seed. A teacher sends one line and every family gets the identical sheet.

### 6.4 What makes the community grow

- **Coverage board.** The curriculum profile lists every unit of a grade. The registry page shows which have a pack.
  The empty cells are the contribution list.
- **Remix.** `"extends": "dz/3ap/history/t1-d1"` adds items or swaps in a teacher's wording without copying the pack.
- **Report a mistake.** A button on any item produces a ready report with the pack id, version and item id.
- **Sharing without the app.** Any pack exports to a PDF for families who only want to print.
- `slk pack check` verifies: schema, component versions, licences present, no oversized or scanned-page images,
  enough items per skill for the scheduler.

## 7. The Android app [U]

**What it is:** the play shell and the scheduler, installable, with a pack library, printing, and a camera.
It is not a new kind of output. It is the same core in the place where parents already are.

**How to build it:** the core is a web app (3.2). Android gets a thin wrapper around it with native access to files,
printing and the camera. The same core then also serves the laptop hub, and an iPhone later.

| Screen | Does |
|---|---|
| **Tonight** | the scheduler's 10 minutes: play, or print a sheet of the same items |
| **Library** | installed packs, the registry, "open file", share |
| **Mark** | scan or tap (below) |
| **Progress** | per skill: what was observed, with which help, and when the next check is |
| **Make** | create or extend a pack (below) |

### 7.1 Feedback from scanned sheets [U]

The paper shell prints a page code (pack, recipe, seed, page) and four corner marks, and saves a map of where each
item's answer zone is. The app can therefore locate every answer without understanding handwriting.

| Level | What happens | Cost |
|---|---|---|
| **1. Scan and tap** | the app straightens the photo, cuts out each answer zone and shows it beside the key. The parent swipes ✓ or ✗. The two tick boxes are read automatically | 0 tokens, no network |
| **2. Read the boxes** | components marked `boxes` (true/false, choice, numbering) are read on the device and only confirmed by the parent | 0 tokens |
| **3. Ask a model** (optional) | only the small cut-outs of handwritten answers are sent with the key; the parent confirms each suggestion | few tokens |

- The parent always has the last word on a mark.
- Each answer's cut-out is kept on the device as evidence beside the event in the log.
- **Copybook mode:** no printer at home. The child reads the sheet on the screen and writes in a notebook; the parent
  photographs the page and marks by tapping.
- **School papers count too:** a real exam returned by the teacher can be photographed and each question tagged with
  a skill and a result. It is the strongest evidence there is.
- Corner marks are needed because home printers scale pages. Test early on real printers.

### 7.2 Making content on the phone

| Path | How | Cost |
|---|---|---|
| **Paste** (first) | the app writes the request (the cards of the needed components, the scope, the child profile). The parent pastes it, with photos of the book pages, into any chat assistant they already use, and pastes the answer back. The app validates it and, if needed, writes the correction request | free with any assistant |
| **Own key** (later) | the same request sent directly with the parent's API key and a low-cost model | small |
| **Top up** | "five more items for skill S3" when variants run low | very small |

What a parent makes on the phone is a pack like any other and can be shared with one tap.

### 7.3 Guard rails

- No accounts, no ads, no analytics, no server. Everything stays on the device unless the parent shares it.
- The app is addressed to the parent. A child mode locks the screen to the current session.
- Check the Play Store rules for apps used by children before publishing.
- First version: Tonight, Library, tap marking, Progress. Scanning and Make come after.

## 8. Video keeps a creative layer [R]

Paper and practice are generated from items. A film is a story, so it is not.

- The model writes a short **beat sheet**: hook, story, order of ideas, what to say. Beats point at item ids.
- `slide.js` components draw the beats, and narration comes from the beat sheet, numbers already spelled out.
- Video stays optional and never blocks a session. For a gap, one 40–60 s clip shown after a wrong answer [F].

## 9. Component backlog

| Group | Components |
|---|---|
| **Unify what exists** | `classify`, `sequence`, `match`, `truefalse`, `choice`, `cloze`, `passage`, `fact` |
| **New, by value** | `cloze` fading mode · `do_the_verb` (built from the profile's verbs, nothing to write) · `label_image` · `copy_text` (trace → copy → hints → alone) · `read_aloud` · `word_order` · `transform` · `compare` · `chain` |
| **Generators** (parameters in, items and key out) | `column_arithmetic` · `place_value` · `number_line` · `times_table` · `clock`, `money`, `measure` |

Details for each are in `master-feedback-v2.md`, section 6. Every component must declare how it is marked
(`auto`, `boxes` or `by hand`) and whether its answer is `selected`, `produced` or an `action`.

## 10. The plan

| Phase | Build | Done when |
|---|---|---|
| **0. Baseline** | Run history round 2 with the kit as it is. Time the parent's preparation and note every obstacle [F][A] | a second round exists and there is a measured baseline |
| **1. Honest data** | Evidence log (3.5). Fix the scoring in `mark_exam.py`. `skill` on exam and marking items. Tick boxes on sheets. One mastery wording. "Tonight" panel in the hub | the report shows a solo score and the help given, per skill |
| **Exit ramp A** | *Enough for your own child's exams. Stop here if time is short.* | |
| **2. One slice, then all** | `classify` as a JavaScript component from a lesson file, on paper and in play. **Measure tokens against today.** Then move the other blocks, generate validator and cards | adding a component touches one folder; the token saving is a number |
| **3. Scheduler** | Section 4, sampling variants, recipes, play shell with saved progress and read-aloud logging | a week of sessions runs with no model call |
| **4. Packs and release** | `.slkpack`, `slk pack check`, registry repository with CI index and coverage board, four first packs (history, science, Islamic studies, Arabic, anonymised). `git init`, tests, `CONTRIBUTING.md`, gallery, `slk` commands | a stranger installs a pack and completes a loop from the README |
| **Exit ramp B** | *A real open-source release for people who use an agent.* | |
| **5. Android, first version** | Tonight, Library, tap marking, Progress, open and share `.slkpack` | a parent with only a phone completes a loop from a shared pack |
| **6. Scanning** | page code, corner marks, answer-zone map, scan-and-tap, then reading boxes | marking a 4-page sheet takes under 3 minutes |
| **7. Make on the phone** | paste path, validation and correction request, top-up, share | a parent makes and shares a small pack without a laptop |
| **8. Breadth** | new components and generators from the backlog; curriculum profiles for other countries; video beat sheet | outside contributors add most of them |

## 11. How to know it worked

| Kind | Measure | Now | Target |
|---|---|---|---|
| **Child** | solo score on fresh items, round 1 → round 2, per skill | not measured | every targeted skill up |
| **Child** | skills still answered alone one week later | not measured | 9 of 10 |
| **Parent** | preparation time per session | to measure in Phase 0 | under 5 minutes |
| **Parent** | families that complete a second round | 0 of 1 | most |
| **Tokens** | model input and output for a lesson | 57 KB read, 41 KB written | under 8 KB read, one file written; 0 with a pack |
| **Tokens** | marking and scheduling | vision model + two more spec sets | 0 |
| **Builder** | first-try valid items from a low-cost model | not measured | 9 of 10 per component |
| **Builder** | folders touched to add a component | 3–4 places | 1 |
| **Community** | units covered on the coverage board | 0 | grows monthly, mostly from outside |

No "10x" claim is made until the Phase 0 baseline and a comparable later session exist [A].

## 12. Decisions to make now

| Decision | Recommendation | Why now |
|---|---|---|
| Component language | JavaScript and data, rendered in the page | Python renderers would have to be rewritten for the phone |
| Child data | append-only event log on the device | merging and privacy both depend on it |
| Packs | data only, one zip, versioned | security and long-term compatibility |
| Pack licence | CC BY-SA 4.0 (owner's choice) | must be fixed before the first outside contribution |
| Backend | none: files and a git registry | no cost, no accounts, no data about children |
| App | web core with a thin Android wrapper | one codebase for laptop hub and phone |

## 13. Risks

| Risk | Guard |
|---|---|
| The refactor delays the real loop | Phases 0–1 come first and need no refactor; exit ramp A |
| The lesson file does not save what is hoped | Phase 2 measures one component before moving the rest |
| A second product (the app) spreads the effort | the app is only the shared core plus a wrapper; first version has four screens |
| Scanning fails on real printers and phone cameras | level 1 (scan and tap) works even when reading fails; test on real devices early |
| Low-quality or wrong packs spread | `slk pack check`, the teacher-reviewed flag, report-a-mistake, versions |
| Spaced intervals are guesses | fixed and explainable at first; full log kept so they can be tuned with real data |
