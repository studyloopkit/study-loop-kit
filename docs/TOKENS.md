# Tokens: writing a lesson, today and with the lesson file

Plan §11 Phase 2 asks us to "measure tokens against today". Plan §12 has the target rows. This page holds the
numbers, measured on 2026-12-02 on the same unit: Algerian Year 3 history, term 1 (the demo in
`examples/history-3ap-demo/`).

## Method

- **What we count.** What a model must read before it writes, plus what it writes. We leave out the chat, the
  book pages and the model's own thinking. They are the same in both paths. We also leave out `CLAUDE.md` /
  `AGENTS.md`, which the assistant loads in both paths.
- **Bytes.** UTF-8 file size (`wc -c`).
- **Tokens (measured).** `o200k_base` from `tiktoken` 0.12.0, run locally. This is OpenAI's tokenizer.
  Claude's tokenizer is not available offline, so take these counts as a close proxy, not as Claude's exact count.
- **Tokens (estimate).** bytes / 3.2 for Arabic-heavy text (half or more of the letters are Arabic), bytes / 4 for
  English. The measured ratios agree: 2.95–3.33 bytes per token for the Arabic JSON files and 3.4–4.1 for the
  English skill docs. The estimate stays within about 10 % of the measured count.
- **Today.** The reading list is the one in `skills/mastery-tutor/SKILL.md`, step 2 ("Round 1"): the router skill
  and the four skills its table names. What the model writes is the four demo specs.
- **New.** What the model reads: `python3 slk.py card --for <lesson>`. It prints the lesson's own facts (id,
  skills, item ids in use), the short lesson format (§ "The lesson format a model reads") and the cards of the
  types the lesson uses, here all 8. What it writes: one file, `packs/dz/3ap/history/t1-d1/lesson.json`. A model
  that starts a lesson from nothing reads `card --lesson`, `card --index` and `card <the names it picked>`
  instead (counted below too).
- **Card diet (2026-12-02, Stage 3).** The cards were cut by half after the first count. The numbers below are
  after the diet; the "before" numbers are in § "Files counted".

## Results

| Path | Reads | Writes | Total |
|---|---|---|---|
| **Today, a full round** (summary + exam + app + film plan) | 44,444 B · 12,451 tok (est. 11,111) | 57,990 B · 18,227 tok (est. 18,121) | **102,434 B · 30,678 tok** |
| **Today, the same outputs as a lesson** (practice app + printed sheet with key) | 29,524 B · 8,212 tok (est. 7,381) | 36,922 B · 11,463 tok (est. 11,538) | **66,446 B · 19,675 tok** |
| **New: lesson file** (36 items, all 8 types, practice + sheet + key) | 7,976 B · 2,375 tok (est. 1,994) | 22,003 B · 7,448 tok (est. 6,876) | **29,979 B · 9,823 tok** |
| **New: a shared lesson** (opened from a link or file) | 0 | 0 | **0** |
| **Day-to-day practice and new sheets** (any path with a lesson) | 0 | 0 | **0**: no model call |
| **Per sync** (Send to my assistant → Paste the answer; history lesson, a week, 2 requests) | 8,463 B · 2,473 tok (the paste text) | 4,005–6,130 B · 1,071–2,064 tok (cold replies) | **about 3,500–4,500 tok** |

Compared with a full round today, the new path costs **68 % fewer tokens** (30,678 → 9,823, about 3.1 times
fewer). It reads 81 % fewer and writes 59 % fewer. Compared like for like (practice and a printed sheet only),
it costs **50 % fewer** (19,675 → 9,823). It reads 71 % fewer and writes 35 % fewer. Before the card diet the
lesson file row read 16,597 B · 4,541 tok and cost 11,989 tok in all (61 % and 39 % fewer).

Against the plan's §12 targets:

| Target (plan §12) | Measured | Met? |
|---|---|---|
| Under 8 KB read | 7.98 KB (7,976 B): `card --for` with all 8 types (was 16.6 KB). From nothing: 8.4 KB (`--lesson` + `--index` + 8 cards) | **Yes** for `card --for`. Fewer types read less: 4.2 KB for 3 types (classify, choice, cloze) |
| One file written | 1 file (`lesson.json`) | Yes |
| 0 with a pack | 0 | Yes |
| Day-to-day practice and scheduling: 0 | 0 (the app has no model) | Yes |

The plan's "today" figures (57 KB read, 41 KB written) came from an earlier count. We measure 56 KB for all six
skill docs together and 58 KB for the four specs. The specs in the snapshot from before this stage have the same
sizes, so the gap is not a change made in this stage.

## Per sync (Stage 4, measured 2026-12-02)

One exchange: the parent taps *Send to my assistant*, pastes the text in any chat, copies the reply and taps *Paste
the answer*. Measured on the scenario of `tests/fixtures/exchange/scenario.json` (the history lesson, 36 items,
a week of 37 answers, a re-teach for S1 and 5 cloze items for S3). Tokens: `o200k_base` (tiktoken 0.12.0), as
above; a close proxy, not Claude's exact count.

| What | Bytes | Tokens | Note |
|---|---|---|---|
| Paste text, Arabic parent line (`exchange.pasteText`) | 8,463 B (7,440 characters) | **2,473** | French 2,468, English 2,468: only the first line and the note language change |
| — instruction lines (what this is, the reply form) | 1,356 B | 342 | about ten lines any assistant can follow; no command to run |
| — progress page (the digest) | 2,988 B | 876 | per skill: status, barrier, last 8 marks, wrong answers with what the child wrote; then the requests |
| — cards the requests need (lesson format, fact, match, cloze) | 3,547 B | 1,033 | only the components asked for; the lesson card without its `slk.py` line |
| — app data block (ids, requests; no event log) | 572 B | 222 | the events stay out of the paste: the digest carries what the assistant needs |
| File form (*Save as a file*, `.json`, the whole log) | 12,946 B | 4,586 | for a laptop or an assistant that takes files; it is also a backup |
| Reply, haiku with no kit (cold) | 4,005 B | 1,071 | 10 items + re-teach note; applied in full |
| Reply, haiku with the router skill (cold) | 4,226 B | 1,279 | same |
| Reply, sonnet with no kit (cold) | 6,130 B | 2,064 | longest re-teach explanation (vowelled Arabic costs about 2 bytes per token) |
| Router skill `skills/study-loop/SKILL.md` (only with the kit installed) | 2,133 B | 570 | read once per conversation |
| `skills/study-loop/references/sync.md` (only when the paste lacks the format) | 3,440 B | 1,001 | not read in a normal exchange |

So one exchange costs about **3,500 tokens** (paste 2,473 + a short reply) to **4,500 tokens** (a long vowelled
explanation), plus the router's 570 when the kit's skills are installed. A backup file is 42 KB and is never sent
to a model. Day-to-day practice still costs nothing. The router's budget says "a reply is usually under 2,000 tokens":
two of the three cold replies are (1,071 and 1,279); sonnet's is just over (2,064) because of its long vowelled
explanation.

To measure again: write `SLK.exchange.pasteText(SLK.exchange.make(scenario.state, scenario.now, {tzOffsetMinutes:
60}), "ar")` to a file (Node, with `app/core/*.js` and `app/components.js` loaded), split it at `--- Progress ---`,
`--- Cards` and `--- App data ---`, and count each part with the tiktoken line below.

## A photographed sheet marked by the assistant (Stage 6 gate, measured 2026-12-02)

The Stage 6 gate: a synthetic 10-item history sheet (2 A4 pages, handwriting-like answers, one scribble, one blank,
one "read aloud" tick), photographed twice; *Send the photos to my assistant* (paste text + the two photos); a cold
assistant with no kit marked it; the reply was pasted. Same tokenizer as above (`o200k_base`, tiktoken 0.12.0, a
close proxy). The paste text is the one the app writes **after** the gate fix (an empty answer scores 0; the parent
sees the per-request note; plural address, no field names).

| What | Bytes | Tokens | Note |
|---|---|---|---|
| Paste text, Arabic parent line | 7,761 B (6,434 characters) | **2,479** | French 2,474, English 2,474 |
| — instructions + the `read` rules | 1,789 B | 460 | what to return for each number; an unreadable answer: no event, named in the note; an empty one: score 0 |
| — progress page with the answer key | 2,854 B | 885 | the sheet code, the numbers the photos show, one key line per item ending with its waiting mark's id |
| — app data block | 3,116 B | 1,134 | ids, the `read` request with its key and `replaces` ids |
| The 2 photos (1200 × 1600 JPEG, about 200 KB each) | about 400 KB | about 1,600 each for Claude | Claude's own count is about width × height / 750 after it scales a picture to about 1.15 megapixels; other assistants count pictures differently. The app never sends larger than 1600 px |
| Reply, cold assistant (`reply-cold`, 8 marks + notes) | 1,700 B | 590 | before the fix: the blank number 9 was left unmarked |
| Reply, corrected (9 marks) | 1,918 B | 773 | what the fixed paste text asks for |
| *Save as a file* / laptop `.slksync`'s `sync.json` | 8,510 B | 2,923 | plus the two photos in the zip; for a laptop assistant |
| Router `skills/study-loop/SKILL.md` | 2,285 B | 615 | only with the kit installed |
| `references/sync.md` (photo and Wi-Fi parts included) | 5,761 B | 1,683 | read only when the paste is not enough |

So marking a photographed sheet costs about **2,500 tokens of text + about 3,200 for two photos + about 600–800 for
the reply ≈ 6,500 tokens** with a chat assistant, once per sheet; the day-to-day practice that follows costs nothing.
The parent's part is 1 tap to open the marking card, 2 to choose the photos (or a camera trip of 3 taps per page),
1 to send, about 3 in the chat app, and 2 to paste the answer back (or, with the laptop connected: 1 tap to send, one
phrase to the assistant, and the answer comes back by itself).

To measure again: restore the gate sheet's `app-state.json` into `SLK.store` (Node, `app/core/*.js` and
`app/components.js`), write `SLK.exchange.pasteText(SLK.exchange.make(SLK.exchange.stateOf(st), now, {tzOffsetMinutes:
60}), "ar")`, split it at `--- Progress ---` and `--- App data ---`, and count each part with the tiktoken line below.
The gate's files (synthetic sheet, photos, replies, truth) stay outside the repository.

## Add a lesson through CONTRIBUTING.md (Stage 5, measured 2026-12-02)

A cheap model with no other context followed CONTRIBUTING.md "Add a lesson" in a copy of the kit and added
`dz/3ap/islamic/t1-arkan` (13 items, 2 skills, 4 kinds of question): valid at the first `check`, 0 fix rounds, and
`slk ci` passed. Tokens: `o200k_base` (tiktoken 0.12.0), as above.

| What | Bytes | Tokens | Note |
|---|---|---|---|
| CONTRIBUTING.md, section "Add a lesson" | 3,267 B | 875 | the steps, licences and privacy rules |
| `curricula/dz-primary.json` (to pick the unit) | 11,899 B | 3,574 | the largest read; the coverage board's list "For contributors" names the same ids in a few lines |
| `card --lesson` + `card --index` | 1,471 B | 413 | the lesson format and one line per kind of question |
| `card choice truefalse match fact sequence` | 4,104 B | 1,204 | the kinds it chose |
| `check`, `pack check`, `registry build` outputs | 487 B | 156 | all `OK` at the first run |
| **Reads** | **21,228 B** | **6,222** | 2,648 without the whole profile |
| **Writes:** the lesson file | 6,734 B | 2,239 | 13 items |
| **Total** | **27,962 B** | **8,461** | about 650 tokens per item; a 36-item lesson costs about the history lesson's 9,823 |

## Stage 7: the new cards and the cheap-model gate (measured 2026-12-02, after the review's fixes)

| Text | Bytes | Card lines (limit 11) |
|---|---|---|
| `card --for packs/dz/3ap/history/t1-d1/lesson.json` | 7,996 (limit 8,000; a test now fails above it) | — |
| `card --index` (23 components, one line each) | 2,067 | — |
| `card --lesson` | 815 | — |
| `card outline` / `card narration` | 1,005 / 726 | 7 / 5 |
| `card do_the_verb` (alone, with the shared rules) | 2,531 | 9 |
| `card column_arithmetic` | 1,974 | 9 |
| `card read_aloud` · `word_order` · `transform` · `compare` | 1,853 · 1,822 · 1,733 · 1,733 | 4 · 7 · 7 · 6 |
| `card number_line` · `label_image` · `chain` · `times_table` | 1,708 · 1,676 · 1,675 · 1,572 | 7 · 6 · 6 · 6 |
| `card place_value` · `copy_text` · `cloze` · `measure` · `money` · `clock` | 1,522 · 1,509 · 1,460 · 1,458 · 1,419 · 1,398 | 6 · 6 · 6 · 6 · 6 · 6 |

The history lesson uses none of the new components, so its `card --for` grew only by the cloze fading line (7,976 →
7,992) and the lesson format's "one subject per lesson" (7,996). `tests/test_s7_fixes.py` fails at 8,000 bytes and
when an `--index` line passes 160 characters; `tests/s7_fixes.test.mjs` fails on a card over 11 lines.

**The gate** (a model given only the cards writes items; `slk.py check` must say OK on the first run):

| Run | Result |
|---|---|
| Builders' gate (before the review) | 15 of 15 components first try; 30 of 30 Arabic items, 5 of 5 French. Since then `check` runs the app's own checks: re-checked, its two `read_aloud` texts (12 and 20 words, under the card's 30) are now refused, and the label pictures (400 px) get a size warning |
| Fixer's re-run on the corrected cards (only the cards read; files in the Stage 7 scratch folder) | 28 of 28 items first try, every new component and generator: word_order, transform, compare, copy_text (Quran), read_aloud, label_image, chain, do_the_verb ×7 (`from` choice and sequence, the sheet's imperatives صِلْ بِسَهْمٍ, ضَعْ خَطًّا تَحْتَ, لَوِّنْ, اِسْتَخْرِجْ, Entoure, Relie), cloze, column_arithmetic (compensation, × two digits), place_value (to 99 999), number_line (add), times_table, clock, money, measure |

Card lines the builders' gate found unclear, and what changed: do_the_verb `from` (the card now says the item must
be of a type that fits the verb, else inline; check refuses it); label_image size (600-1200 px, landscape or square;
check warns); read_aloud 30-150 words (the app and check now refuse fewer or more). Cloze has no fading field: the
word box fades by itself, so there is nothing for a model to write. Both gate runs were done by a strong model reading
only the cards, not by a cheap one: that run is still to do.

## Stage 8: films with modules, creative scenes (measured 2026-12-03, after the review's fixes)

Tokens at about 4 characters a token for code, JSON and English, 1.5 for Arabic (the method above).

| Text a model reads or writes | Characters | Tokens (about) |
|---|---|---|
| `card outline` (names every look and effect, 14 lines) | 1,487 | 370 |
| `card effects` (each effect's params, one line each) | 2,815 | 700 |
| `card narration` | 726 | 180 |
| `card --items <lesson>` (history: 31 items, id · type · skill · first 60 letters) | 2,948 (1,807 Arabic) | 1,500 |
| An outline with modules (the example: 9 beats, a look, 5 effects) | 1,615 | 450 |
| `skills/study-loop/references/creative-film.md` (read once per creative film) | 6,487 | 1,600 |
| A hand-made scene, written cold by the gate model (3 scenes, one fix round) | ~1,800 for 3 | ~450 each |
| A hand-polished scene (the two examples, `examples/history-3ap-film/creative/`) | 7,137 · 6,512 | ~1,700 each |

**A film with modules**: the outline card (+ `card effects` when params are needed) and the outline itself: about
**800-1,500 tokens** for the plan, the same order as Stage 7's outline (the looks and effects are names, so a
cheap model only names them). **Creative mode**: + 1,600 for the reference, read once, + **about 900 a scene**
(written ~450, a fix round ~200, the beat's items and narration ~250): `SLK.creative.estimate(n)` = 1,300 + 900 n,
shown to the parent as minutes of the assistant's work. Two scenes: about 3,100 tokens more (the builders' first
estimate, 2,900 a scene from the polished examples, was about 3 times too high: the parent approved a cost that
was not the usual one).

**The gates** (Stage 8 review, before the fixes; files in the Stage 8 scratch folder):

| Gate | Result | What changed |
|---|---|---|
| Haiku: an outline from the cards only, then a new effect from `film/README.md` only | Outline: storyboard and video exit 0 first try, but 6 of 7 beats had an effect (the card's "half the beats at most" was not checked); fixed in 1 round (8 beats, 4 effects). Effect: 1 failure (golden `p` must be a list, unsaid), then 1,296 Node / 276 Python tests pass | the outline warns over half the beats (rounded up), the card says "rounded up"; `card --items` shows what each item holds and `card --for`/`--items` take a lesson id; the README says `p` is a list and names every `fx` helper; the test says what is wrong |
| Sonnet: three creative scenes cold | 3 of 3 passed the static scan; 2 of 3 passed the page check first try (b2: a twinkle on raw `t` moved after t = 1); one overlap (clipped words) no check saw | `slk.py scene-check` runs the page checks, warns on overlap and words cut by the edge, saves frames; the reference says to clamp every `t` term and documents the palette |

## Stage 9: the owner's loop (measured 2026-12-03)

A paste with a `film` or `focus_film` request grows only by the request lines and the card the assistant needs
(`card film_reply`); the reply grows by its `films` (3–5 beats for the child's film, ≤ 60 words a beat).
Tokens: `o200k_base` (tiktoken 0.12.0, the method above). Pastes: `tests/fixtures/exchange/scenario.json` through
`tools/slk_exchange.py` (the JS gives the same text).

| Text a model reads or writes | Bytes | Tokens (o200k) | Note |
|---|---|---|---|
| Paste text with a `focus_film` request (history lesson, a week, Arabic parent line) | 10,723 | 3,167 | the same scenario with the setting off: 8,622 B, 2,515 tok (Stage 4: 8,463 B, 2,473 tok). French 10,699 B, English 10,693 B. After the first check only (the integrator's story, 2 reteach + 1 focus_film): 9,650 B, about 2,772 tok |
| — the `focus_film` request lines + `card film_reply` | 2,101 | 652 | only when such a request exists; with a `film` request as well: 2,411 B. The card alone: 1,158 B. (+147 B, +17 tok after the review fixes: beat 1 says kindly what was written, base item ids, "a child film speaks to the child") |
| Paste text with a `film` request (a new lesson) | 3,953 | 1,131 | no answer yet, the lesson film is the only request (the same text with no request: 2,341 B, 645 tok) |
| Reply with a child film (outline + narration, with the new items it shows) | 1,679 | 620 | the integrator's story reply: a 4-beat child film + 2 new items (the `films` part alone: 975 B, 362 tok); a cold, cheap model's reply not yet measured |
| `card --for packs/dz/3ap/history/t1-d1/lesson.json` | 7,987 | 2,390 | unchanged by Stage 9; must stay under 8,000 |
| Router `skills/study-loop/SKILL.md` (with the `film` / `focus_film` lines) | 2,860 | about 720 | read once per conversation |

## Files counted

**Today: read** (mastery-tutor step 2)

| File | Bytes | o200k tokens |
|---|---|---|
| `skills/mastery-tutor/SKILL.md` | 11,283 | 2,849 |
| `skills/diagnostic-pdf/SKILL.md` | 9,799 | 2,898 |
| `skills/interactive-study-app/SKILL.md` | 8,442 | 2,465 |
| `skills/explainer-video/SKILL.md` | 7,766 | 2,167 |
| `skills/voice-and-audio/SKILL.md` | 7,154 | 2,072 |
| *not counted, other steps:* `skills/source-curator/SKILL.md` (step 1), `skills/mastery-tutor/references/two-pen-rubric.md` (step 3) | 4,780 + 6,765 | 1,225 + 1,647 |

The like-for-like row reads only the first three. Today, a printed sheet comes from `diagnostic-pdf` and the
practice app from `interactive-study-app`.

**Today: written**

| File | Bytes | o200k tokens |
|---|---|---|
| `examples/history-3ap-demo/summary.json` | 5,307 | 1,686 |
| `examples/history-3ap-demo/exam.json` | 22,080 | 6,631 |
| `examples/history-3ap-demo/app.json` | 14,842 | 4,832 |
| `examples/history-3ap-demo/video_plan.json` | 15,761 | 5,078 |

**New: read** (after the card diet)

| Text | Bytes | o200k tokens |
|---|---|---|
| `python3 slk.py card --for packs/dz/3ap/history/t1-d1/lesson.json` (facts + format + 8 cards) | 7,976 | 2,375 |
| of which the lesson's facts (id, 4 skill names, item ids) | 521 | 174 |
| `python3 slk.py card --lesson` (the lesson format) | 811 | 246 |
| `python3 slk.py card --index` | 660 | 167 |
| `python3 slk.py card choice classify cloze fact match passage sequence truefalse` (= `--all`) | 6,905 | 2,025 |
| From nothing: `--lesson` + `--index` + the 8 cards | 8,376 | 2,438 |
| The app's *Make one with my assistant* message (6 instruction lines + `--lesson` + `--all`, bundled as `SLK.cards`) | 8,500 | ≈ 2,500 (estimated: the same texts plus 6 short English lines) |
| *before the diet:* `card --for` (same lesson) / `card --index` | 16,354 / 886 | 4,586 / 218 |

One card inside `--for` costs 545–1,182 bytes, or 157–344 tokens: fact 157, classify 196, match 197,
sequence 203, truefalse 222, choice 228, cloze 255 and passage 344. Printed alone (`card <name>`), a card also
carries the shared rules (529 bytes, 153 tokens), so 317–510 tokens. Before the diet one card cost 1.4–2.4 KB, or
357–652 tokens: fact 357, truefalse 461, classify 453, cloze 479, choice 490, match 519, sequence 545, passage 652.

The bytes / 4 estimate is 16 % under the measured count here: the text is mostly English, but the Arabic examples
are dense in vowel marks.

What the diet changed, without changing a schema or a component's behaviour:

- **Rules shared by all cards are printed once.** The item envelope (`id`, `skill`, `type`), `hint`, `media`,
  `prompt` in the first person and the meaning of `show` were repeated in every card. Now they end the first
  card's fields line only. A card printed alone still carries them, so it stays self-contained.
- **A compact fields line from the schema**: `options* [text|{text,image,alt}] · show int 2-8 =4`. Types,
  allowed integer values and defaults are not repeated in the card text. A field without a type is a text.
- **No aliases, answer kind or marking in the card.** The loader reads aliases; a model writes the name. With
  `--for`, only the verb in the lesson's language is printed.
- **Lines about what the child sees on paper or on screen were dropped.** They do not change what a model writes.
  Each card keeps its traps (answer as an index, `[brackets]` in a cloze, the right option first in a passage…).
- **Smaller examples.** Fewer members, no `prompt` except in one card, the same vowelled Arabic. The shared rules
  say the examples are kept tiny and the card's counts are the ones to write.
- **Item ids in use are written as ranges** (`a1-a9, b1-b6, c1-c8, d1-d13`).

A probe lesson written only from the new cards (8 items in French, using the rarer forms: picture options and
several answers, `bank` as a list, `find`, `ends`, false sentences with corrections, `media`) passes
`slk.py check` and the JS loader with 0 rejections and 0 warnings.

**Cheap-model gate (contract §4), first run, 2026-12-02.** A cheap model was given only the new cards and the lesson
format. It wrote a new lesson, *the five pillars of Islam* (Year 3, 2 skills, 6 items). Results:

| Component | Written | Valid on the first try | Notes |
|---|---|---|---|
| choice | 2 | **2 of 2** | both carry a `prompt`, which choice does not have: kept with a warning, not used |
| match | 2 | **2 of 2** | 5 pairs each, with column titles |
| truefalse | 2 | **2 of 2** | one false sentence is a negation, one is a joke (see below) |
| classify, sequence, cloze, passage, fact | 0 | not tested | the model wrote no item of these: its task asked for "item cards" it took to be missing, so it wrote none |
| Lesson envelope | 1 | **yes** | `slk.py check`: 6 of 6 accepted, 0 errors, 2 warnings. JS `SLK.lesson.load` (with `kit.check`): ok, 6 accepted, 0 rejected, 0 errors. 60 seeds per item: 0 problems |

The cards that were tested pass (100 % first-try valid, no repair needed). The five other cards still need a
cheap-model run with a clear task ("write 2 items of each type"). A self-written probe of those five on the same
topic passes both loaders with 0 rejections and 0 warnings, but that is not the gate.

**Cheap-model gate, second run, 2026-12-02 (closes the gate).** A cheap model (Haiku) was given only `card --lesson`
and the 8 shortened cards, with a clear task: one Arabic science lesson (*living things and their needs*, 3 skills,
2 items of each of the 8 types) and 5 more French grammar items (classify, cloze, passage, sequence, fact).

| | Written | Valid on the first try |
|---|---|---|
| Arabic lesson, all 8 types | 16 items + envelope | **16 of 16**; `slk.py check` exit 0, 0 warnings |
| French items | 5 | **5 of 5** |
| App loader with `kit.check`, 40 seeds per item | 21 | 0 problems, 0 page errors |

Every card now passes (21 of 21, no repair needed). The no-"not" rule for true/false worked: no false sentence was
a negation or a joke. Remaining quality notes: two classify items have 3 members per group (the card asks 4-12, so
every draw shows all of them), and skill `pages` were left empty because the model had no book.

What a teacher would fix in that lesson, and what the cards now say about it:

- *Choice has no `prompt`.* The shared rules said any item may carry a `prompt`. They now say `"prompt" (only if
  the fields list it)`.
- *A false sentence that is a negation* («الشَّهادَتانِ لَيْسَتا مِنَ الإِسْلامِ») and *a joke*
  («الصَّوْمُ يُعَلِّمُ الأَكْلَ كَثيرًا»). The truefalse card said "no hard negations". It now says: no "not"
  (لَيْسَ, ne…pas); a false one is a believable mistake (a wrong word, place or date), never a joke.
- Not a card matter: the shahada is given as «لا إِلَهَ إِلَّا اللهُ» only (the second half is missing), and a true
  sentence can be drawn next to the false sentence it corrects. The first is why `reviewed_by_teacher` stays false.

The two fixes cost 54 bytes in `card --for` (7,922 → 7,976). Two lines were cut to pay for them (cloze: "hamza
forms … already"; choice: "Picture option" → "Picture").

**New: written**

| File | Bytes | o200k tokens |
|---|---|---|
| `packs/dz/3ap/history/t1-d1/lesson.json` (as saved, light indentation) | 22,003 | 7,448 |
| the same, minified | 19,974 | 6,549 |

## What the numbers mean

A model now writes this unit for about 10 k tokens, against about 31 k for a full round today (20 k for the same
practice and sheet outputs). It reads 5.2 times less and writes one file instead of four. The bigger saving
comes after that. Every later sheet and session is drawn from the lesson's pool at no token cost. 25 of the 36
items change from seed to seed: in 100 seeds, each of them gives 6 to 100 different versions. The 8
fact cards and 3 short items (two fill-ins and a two-option choice) stay the same by design. Today, a second
round means writing a new exam and a new app, about 11 k tokens.

Limits of this measure:

- One unit, one language (Arabic). The new path does not yet make the one-page summary or the film. Their specs
  are counted in the "full round" row only.
- The lesson holds 36 items. Today's exam has 19 marked questions and the app 24 cards and questions, but they are
  fixed and give one sheet. The lesson gives a new sheet for each seed.
- Vowel marks cost a lot. The same minified lesson without tashkeel is 3,488 tokens instead of 6,549. Today's files
  pay the same cost, so the comparison stays fair. Young readers need the marks, so we keep them.
- Writing is now three quarters of the cost (7,448 of 9,823 tokens). The vowel marks are close to half of it
  (see above).
- The read side meets the 8 KB target with `card --for` for this lesson with all 8 types. A model that starts from
  nothing and reads `--lesson`, `--index` and all 8 cards reads 8.4 KB. Every new component adds its card (about
  0.5–1.2 KB) only to the lessons that use it.

## The lesson format a model reads

This is the short form of contract §3 (811 bytes, 246 tokens; 1,228 bytes before the diet). `python3 slk.py card
--lesson` prints it, and `card --for <lesson>` prints it too, after the lesson's own facts and before the cards.
The rules for single items (unique id, skill, type, first person, `show`) are in the shared card rules.

```text
LESSON FILE: one JSON object, nothing else.
{"slk":1,"kind":"lesson","id":"dz/3ap/history/t1-d1","version":"1.0.0","title":"…","lang":"ar","dir":"rtl",
 "digits":"western","curriculum":"dz-primary","grade":"3ap","subject":"history","unit":"t1-d1",
 "license":"CC-BY-SA-4.0","authors":["…"],"reviewed_by_teacher":false,
 "skills":[{"id":"S1","name":"…","pages":"8-9","teacher_wording":"…","traps":["…"]}],"items":[…]}
- id: country/grade/subject/unit, lower case [a-z0-9-]; one subject per lesson. version: semver, from 1.0.0.
- One skill per thing the teacher tests (name, book pages, the teacher's words, known traps); 2+ item types each.
- Item ids unique. Western digits unless "digits":"eastern". No real names, styling or "needs".
- Then: python3 slk.py check lesson.json; fix every line it lists.
```

(Stage 7: "one subject per lesson" was added after the gate wrote mathematics items into an Arabic lesson; the
lines around it were cut so the format stays 815 bytes.)

## How to measure again

```bash
python3 slk.py card --index > /tmp/index.txt
python3 slk.py card --lesson > /tmp/format.txt
python3 slk.py card --all > /tmp/all.txt
python3 slk.py card --for packs/dz/3ap/history/t1-d1/lesson.json > /tmp/cards.txt
wc -c skills/mastery-tutor/SKILL.md skills/diagnostic-pdf/SKILL.md skills/interactive-study-app/SKILL.md \
      skills/explainer-video/SKILL.md skills/voice-and-audio/SKILL.md \
      examples/history-3ap-demo/{summary,exam,app,video_plan}.json \
      /tmp/index.txt /tmp/format.txt /tmp/all.txt /tmp/cards.txt packs/dz/3ap/history/t1-d1/lesson.json
# tokens, if tiktoken is installed (optional, not a kit dependency):
python3 -c "import sys,tiktoken; e=tiktoken.get_encoding('o200k_base'); [print(len(e.encode(open(f,encoding='utf-8').read())), f) for f in sys.argv[1:]]" <files>
```
