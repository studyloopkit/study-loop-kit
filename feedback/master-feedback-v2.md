# Study Loop Kit — Master Feedback and Build Plan (v2)

- **Date:** 2026-12-02
- **Merged from:** `neon-feedback.md` [N], `opus-5.5-feedback.md` [O], `fable-5.2-feedback.md` [F]
- **Compiled by:** Claude Fable 5.2
- **v2 change:** rewritten around the project's stated goal. v1 was a feature roadmap. v2 is an architecture plan.

---

## 1. The goal, as four rules

This is an open-source project to help parents teach their children. Every decision below is tested against these rules.

| # | Rule | What it means in practice |
|---|---|---|
| R1 | **Strong models build, cheap models fill** | The hard work (layout, games, marking logic, pedagogy) is done once, in code, by the best models. A low-cost model only fills small data files. |
| R2 | **Tokens are the parent's money** | Every step is measured in what the model must read and write. Anything code can decide, code decides. |
| R3 | **Grow by components, not by outputs** | The outputs stay the same: summary, practice app, exam, marking report, optional video. What grows is the library of parts inside them. |
| R4 | **One page, one command** | The parent sees the hub page and types one command. They never see JSON or a tool name. |

## 2. What the measurements say

| Fact (measured in this repo) | Rule it breaks |
|---|---|
| A model must read 57 KB of skill docs to run a round | R2 |
| A model must write 41 KB of JSON for one round: four specs (exam 15 KB, video 12 KB, app 10 KB, summary 4 KB) | R2 |
| Those four specs restate the same lesson. 85 of the summary's 122 content words are also in the app spec; 86 of the app's 218 are in the exam | R2 |
| The four outputs use four unrelated vocabularies: 12 exam blocks, 4 app modes, 7 slide types, summary cards. "Classify" exists three times under three names (`classify_table`, `sort_game`, `cards_zoom_tour`) | R1, R3 |
| One block type lives in 3–4 hand-synced places: an `elif` in `build_pdf.py`, a set in `validate_plan.py`, a table in a `SKILL.md` | R3 |
| The four specs share no skill ID (`1أ…6.4`, `S1–S4`, free text, none) [F] | R1 |
| 20% of the video spec is styling and timing the model had to choose (colours, start/end, focus points) | R2 |
| Vowel marks are 10–16% of every Arabic spec's characters, and a cheap model makes vowelling mistakes | R1, R2 |
| Marking needs a vision model to read handwriting from photos, then 5 KB of marking JSON | R1, R2 |
| The app saves nothing and its result export is read by no tool [O] | R1 |
| Rules a model must remember are written as prose (timeline right to left, Western digits, instruction verbs) | R1 |
| A round takes 6–8 separate commands [N] | R4 |
| The core tools already use only the Python standard library; only audio (numpy) and photo stamping (Pillow) need more | supports R4 |
| Real run: 4 first rounds, 1 marking, 0 second rounds [F] | the loop is too costly to repeat |

## 3. The core idea: one lesson file, a shell, and four ways to extend

### 3.1 One lesson file instead of four specs

The model writes the lesson **once**, as a pool of small typed items. Code turns that pool into every output.

```json
{ "slk": 1, "subject": "history", "unit": "dz-3ap-t1-d1",
  "skills": [ { "id": "S1", "name": "أنواع الأحداث", "pages": "8-9" } ],
  "items": [
    { "id": "a1", "skill": "S1", "type": "classify",
      "groups": { "شخصيّ": ["يوم دخولي المدرسة"], "وطنيّ": ["أوّل نوفمبر"] } },
    { "id": "a2", "skill": "S4", "type": "sequence",
      "steps": [["1945", "مجازر 8 ماي"], ["1954", "اندلاع الثورة"], ["1962", "الاستقلال"]] },
    { "id": "a3", "skill": "S3", "type": "cloze", "text": "الزمان: من {الماضي} إلى {الحاضر}" }
  ] }
```

What this one file gives, with no extra writing:

- **Every output from the same items.** `classify` prints as a table on paper, plays as a sort game in the app and
  becomes a card tour in the video.
- **The skill ID problem disappears.** Every item carries its skill once [F].
- **The question bank is the same file.** The tool holds some items back for the test and uses the rest for practice,
  and records which were used. "Never recycled" becomes enforced [O].
- **No styling in what the model writes.** Colours, fonts, footers, page breaks and timings come from the theme.

### 3.2 The shell: built once, inherited by every component

Two shells hold everything that is common. A component author never rebuilds these.

| Shell | Provides to every component |
|---|---|
| **Paper shell** | page layout, fonts, digits, item numbers, points, answer key page, parent guide, two tick boxes per item (`☐ قُرِئَ لَهُ السُّؤال` `☐ أَجابَ شَفَهِيًّا`) [F] |
| **App shell** | navigation, scoring, sounds, saved progress [O], read-aloud button with automatic blue/green logging [N], result export to the mastery file |

### 3.3 Four extension points, and nothing else

Every future idea must fit one of these. If it does not, it is not added. This is what keeps the project small and fast-growing.

| Extension point | What it is | Who can add one | Examples |
|---|---|---|---|
| **Component** | how one item type looks on paper and plays in the app | a developer or a strong model, from a template | label a picture, column addition, sentence builder |
| **Pack** | a finished lesson file for one curriculum unit (no scanned book pages) | any parent with any model | `dz-3ap-t1-history` |
| **Recipe** | which items make up a round | anyone, about 10 lines | diagnostic, remediation, daily 5, night before the exam |
| **Curriculum profile** | the rules as data: timeline direction, digits, instruction verbs, marks out of 20 or 10 | one per country and level | `dz-primary`, `fr-ce2` |

Earlier feature requests become small data files: the "night-before booster" [N] and "daily 5 questions" [O] are
recipes, the right-to-left timeline rule is a profile field, and a community pack [N] is a lesson file.

### 3.4 The component contract

One folder per component. Its name appears nowhere else in the repository.

```text
components/classify/
  component.json   # data schema, defaults, one minimal example, the instruction verb it uses
  paper.py         # render(item, ctx) -> HTML for the child's sheet;  key(item) -> the answer
  app.js           # mount(el, item, report) -> the playable version; calls report(correct)
  slide.py         # optional: the video version
  golden/          # expected output for the example, used by the tests
```

Generated from `component.json`, never written by hand: the validator rules, the model's instruction card
(about 15 lines per component), the gallery page, and the app bundle.

Acceptance rule for a new component (this is what makes R1 true):

1. `slk new component <name>` creates the folder from a template.
2. `slk test` builds the golden example on paper and in the app.
3. **A low-cost model, given only the generated card, writes a valid item on the first try.** If it cannot, the
   schema is too complicated and must be simplified before merging.

## 4. The token diet

| Step | Today | Target | How |
|---|---|---|---|
| Read instructions | 57 KB of skill docs | under 8 KB | one short router skill; `slk describe <component>` prints only the cards needed |
| Write round 1 | 41 KB in four specs | one lesson file, about a third of that | section 3.1; no styling keys; compact forms like `{answer}` |
| Write round 1 with a pack | same | **0** | install the pack |
| Fix mistakes | re-read, re-write | one short retry | validator errors give path, expected value and fix; `slk fix` repairs mechanical ones (digits, ids, defaults) |
| Mark the paper | vision model + 5 KB JSON | **0** | a marking form in the hub: the key beside each item, the parent taps ✓ or ✗ and the two boxes. Photo marking stays as an option for strong models |
| Choose gaps, write the report and notes | model prose | **0** | computed from the mastery file with sentence templates |
| Build round N | 41 KB again | only new items, or **0** when the pool has unused ones | the remediation recipe picks unused items for the weak skills |
| Math items | written by the model, often wrong | a few parameters | generator components (section 6) |
| Vowel marks | paid in every spec | paid once | vowelled text lives in packs; a `vowels` setting in the child profile for families who do not need full marks |
| Video | a fifth spec, 12 KB | **0** extra | optional; built from the same items by `slide.py`; narration from the lesson file |

`slk` should print the size of what the model read and wrote for each round, so the saving is visible and regressions are caught.

## 5. The plan

| Phase | Build | Done when |
|---|---|---|
| **0. Use it** | Run history round 2 with the kit as it is, sheet and app only. Time it and list the friction [F] | a second round exists; the friction list is written |
| **1. Registry** | Move the 12 exam blocks into `components/`. Generate the validator and the cards from them. No change in output | golden tests pass; adding a block touches one folder |
| **2. Lesson file and recipes** | The lesson file (3.1), the `diagnostic` and `remediation` recipes, the held-back test split, curriculum profile `dz-primary` | the demo's exam, app and summary build from one file |
| **3. Shells and memory** | Paper shell and app shell (3.2), `mastery.json`, marking form in the hub, `child.json` (gender, background, language policy) and `scope.json` (teacher list, exam date) [F] | a full loop runs with zero model tokens after the lesson file is written |
| **4. Parent surface** | `slk new · round · mark · next · status` [N][O]. The hub is the only screen and always shows the next step. Print from the browser when Chrome is missing. README opens with three steps for a parent | a parent completes a round from the README's first screen |
| **5. Prove the contract** | Four new components made only with the scaffold: `cloze` with fading word bank, `label_image`, `column_arithmetic`, `copy_text`. First packs: history from the demo, then the real science, Islamic studies and Arabic lessons, anonymised [O] | each new component took one folder and no edits elsewhere |
| **6. Open the doors** | `git init`, real URL, `make test` in CI, fix the `verify.mjs` flake [O], `CONTRIBUTING.md` for the four extension points, gallery page, `IDEAS.md` backlog, schema version in every file | a stranger adds a component or a pack from the docs alone |
| **7. Video as a renderer** | `slide.py` per component, narration from the lesson file, one short clip per gap inside the app [F] | no separate video spec exists |

Phases 1–3 are the investment. Phases 5–6 are where growth starts: each new component then improves the paper exam,
the app and the video at once, for every pack already written.

## 6. Component backlog

Ready-to-build ideas. "Model writes" is all the model has to produce for one item.

**Unify what exists (Phase 1–2)**

| Component | Model writes | On paper | In app | Replaces |
|---|---|---|---|---|
| `classify` | groups → members | word bank + table | sort into buckets | `classify_table`, `sort_game`, `cards_zoom_tour` |
| `sequence` | ordered steps, optional dates | numbering boxes or timeline | timeline builder | `order_boxes`, `timeline_*`, `timeline_game`, `timeline_train` |
| `match` | pairs | two columns to join | tap-to-pair | `match_arrows` |
| `truefalse` | statements + truth + correction | tick list | quick fire | `true_false`, quiz `tf` |
| `choice` | question, options, answer | options to circle | quiz | `mcq`, quiz `mcq`, `flip_quiz` |
| `cloze` | sentence with `{answers}` | dotted blanks | tiles, then typed | `fill_blank` |
| `passage` | text + items that refer to it | boxed text + questions | reader + questions | `sanad` |
| `fact` | term, meaning, example, trap | summary card | flip card | summary cards, `flashcards` |

**New, highest value first (Phase 5 onward)**

| Component | Model writes | Why it matters |
|---|---|---|
| `cloze` fading mode | nothing new | the word bank shrinks over attempts. Fixes the top real gap: recall without help [F] |
| `do_the_verb` | nothing: built from the profile's verbs and existing items | the child circles, joins, numbers or underlines as the verb says. Fixes the instruction barrier [F][N] |
| `label_image` | image + labels with positions | science and geography exams are mostly pictures [F][N] |
| `copy_text` | the text | trace → copy → with hints → alone. Suras, poems, definitions to memorise [F] |
| `read_aloud` | a short text | timer and words-per-minute box; reading fluency |
| `word_order` | the sentence | jumbled words to arrange; all three languages [N] |
| `transform` | base → result pairs | masculine → feminine, singular → plural, tense changes |
| `compare` | two things + attributes | two-column table; past/present, animal groups |
| `chain` | cause → effect steps | science processes, food chains [N] |

**Generators: the model writes parameters, code writes the items and the key**

| Component | Model writes | Result |
|---|---|---|
| `column_arithmetic` | `{ "op": "add", "digits": 3, "carry": true, "n": 8 }` | endless fresh items, always correct |
| `place_value` | number range | units → tens → hundreds tables and blocks |
| `number_line` | range and step | place and compare numbers |
| `times_table` | which tables | sprints and grids |
| `clock`, `money`, `measure` | level | reading clocks, counting coins, units |

Generators are the cheapest and safest components: zero authoring tokens, and a cheap model's arithmetic errors can never reach the child.

## 7. Parked on purpose

| Idea | From | Why it waits |
|---|---|---|
| Multi-subject dashboard | [N] | a new output (R3). The hub can list subjects later |
| Subject-specific video engines | [N] | replaced by optional `slide.py` per component |
| Free voice fallback, messaging-app export | [N] | video is optional; do after Phase 7 if still wanted |
| QR codes on sheets | [O] | the marking form removes the need to read photos |
| Separate question bank file | [O] | the lesson file is the bank |
| Photo marking improvements | [O] | kept as an option only; the default costs zero tokens |

## 8. How to know it worked

| Measure | Now | Target |
|---|---|---|
| Model input + output for round 1 | 57 KB read, 41 KB written | under 8 KB read, one lesson file written; 0 written with a pack |
| Model tokens for marking and round N | vision + two more spec sets | 0 for marking; only new items for round N |
| First-try valid items from a low-cost model | not measured | 9 of 10 per component |
| Files touched to add a component | 3–4 across the repo | 1 folder |
| Rounds completed per subject in real use | 1, 0, 0, 0 | at least 2 each |
| Components / packs in the repo | 12 blocks in one file / 0 | growing every month from outside contributors |

## 9. The single most important decision

Do **Phases 1–2 before any new feature**. Every idea in the three reviews gets cheaper after them and most turn into
a 10-line recipe or a one-folder component. Built before them, each would be a fifth place to keep in sync.
