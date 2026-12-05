# Study Loop Kit — Build Contract

This is the binding contract for the code. The product reasons are in `feedback/master-feedback.md` (v5) and the
acceptance criteria in its section 15. When this file and the plan disagree on a technical detail, this file wins;
change it first, then the code.

## 1. Hard constraints

| # | Constraint |
|---|---|
| C1 | **No build step for users.** The web app runs from a plain folder: `app/index.html` with classic `<script src>` tags. **No ES modules, no `fetch()` of local files, no bundler, no npm dependencies** in anything shipped. It must work opened by double-click (`file://`), served by `slk serve`, and hosted on GitHub Pages. |
| C2 | **One global namespace**: `window.SLK` (in Node tests: `globalThis.SLK`). Every shipped script is an IIFE that adds to it. |
| C3 | **Pure logic never touches the DOM.** Schema checking, loading, repair, scheduling, status, answer comparison, pack/sync encoding live in `app/core/*.js` as pure functions, testable in Node by loading the same files with `vm`. |
| C4 | **Python is 3.9, standard library only** for `slk.py` and every new tool. numpy and Pillow stay optional (audio, photo stamping) and are imported lazily. No `match`, no `X | Y` at runtime (use `from __future__ import annotations`). |
| C5 | **Same rules in both languages.** Where JS and Python implement the same rule (schema check, skill status), both are tested against the same fixtures in `tests/fixtures/`. |
| C6 | **Western digits `0-9`** in all shown text unless a lesson sets `"digits": "eastern"`. RTL is first-class: every screen and sheet works with `dir="rtl"`. |
| C7 | **Child data never leaves the device** except inside a sync file or a backup the parent makes. It is never put in a lesson, a link, a URL query, a log or a test fixture with a real name. Examples use `التلميذ(ة)`. |
| C8 | **The app has no AI.** The only network calls the app may make: GitHub Pages (its own files, the registry index), and the speech service when the parent has pasted a voice key, and the parent's own laptop on the same Wi-Fi once they connected it (`slk serve --lan`, §8.4); in the Android app only, GitHub's releases API at most once a week when `repo` is set (§8.5). |
| C9 | **Words on screen** (see plan §15): *Lesson* (never pack), *Send to my assistant* / *Paste the answer* (never sync), *Alone / With help* (never support/evidence). Never show: recipe, component, barrier, registry, JSON. |
| C10 | **Old tools keep working.** `tools/*.py` and the demo in `examples/history-3ap-demo/` must still build after every stage. |

## 2. Repository layout (target)

```text
slk.py                      # the one command (Python 3.9 stdlib). `python3 slk.py <command>`
app/
  index.html                # the app: first opening · Home · Lessons · Progress (+ Settings, marking card, sheet)
  app.css
  demo-lesson.js            # the demo lesson of the first screen (SLK.demoLesson)
  core/                     # pure logic (Node-testable), one concern per file
    slk.js                  #   namespace, version, small utils (rng, ids, digits, text normalise)
    schema.js               #   JSON-schema subset checker (§4)
    lesson.js               #   load + repair + partial acceptance of lessons (§3)
    evidence.js             #   events, merge, skill status (§5)
    compare.js              #   forgiving answer comparison (§7)
    kit.js                  #   pure helpers for shells and components: esc, digits, variant, ctx, check, lessonKey
    scheduler.js            #   sessions and printed sheets (§6)
    store.js                #   the device's memory over any {getItem, setItem, removeItem}: lessons, events,
                            #   settings, requests, session, sheets + marks, backup time, snapshot/restore; safe
                            #   with two tabs open (re-reads changed keys, merges events by id)
    exchange.js             #   sync files, paste text, forgiving reader (§8) — Stage 4
    pack.js                 #   lesson links, zip read/write (§8) — Stage 4
    registry.js             #   the shared lessons' index reader, issue-form addresses (§8.2) — Stage 5
    assets.js               #   the device's store for binary files (clips, pictures from lesson files): IndexedDB,
                            #   memory in Node; never in a backup or sync file (§8.3) — Stage 5 (4c)
    voice.js                #   read-aloud clips: what is read, number words, clip keys, request, WAV, split, queue (§8.3)
    release.js              #   the app version's order and the notice of a new release (§8.5)
    photos.js               #   photos of a sheet: light/size/blur check, photo references, the "read" request (§8.6)
    qrread.js               #   a QR reader for "Connect to the laptop" where BarcodeDetector is missing (§8.4)
    summary.js              #   the lesson summary: data, HTML blocks for screen and A4, speech (§8.9)
  config.js                 # SLK.config = {repo, pages}: the one place for the repository and site addresses (§8.2)
  api.json                  # static {"ok": false}; `slk serve` answers this path with {"ok": true, "api": "/api/"}
  ui/                       # DOM code: shells and screens
    i18n.js                 #   UI strings ar / en / fr, with feminine/masculine variants
    sink.js                 #   only the `slk serve` mirror: answers also go to the lesson folder's evidence.jsonl
    paper.js                #   paper shell: fixed A4 pages, key page, tick boxes, print; paper.record for the store
    play.js                 #   play shell: session runner, scoring, read-aloud (3 levels), "My answer was right"
    screens.js              #   SLK.ui (pure helpers, Node-tested) + SLK.screens: first opening (three buttons +
                            #   demo), Home, Lessons, Progress, Settings, child question, sessions, sheet, marking
                            #   card; hooks SLK.screens.hash / cards / firstButtons for Stage 4; SLK.app for checks
    voice.js                #   Settings → Voice, the background clip queue, the clip player, pictures (§8.3)
    loop.js                 #   the owner's loop: SLK.loop.model (pure), the loop strip and its Home cards (§8.12) — Stage 9
    native.js               #   SLK.native: save, share, clipboard, files from other apps, release card (§8.5)
    photos.js               #   the marking card's photos: take, make smaller, check, keep, send with them (§8.6)
    wake.js                 #   the screen kept awake on a sheet (paper view) and during a session (§8.6)
    boot.js                 #   start-up only: SLK.screens.start()
  components.js             # GENERATED by `slk.py bundle` from components/*: never edit by hand (also carries
                            # SLK.cards = the texts of `card --lesson` and `card --all` for "Make one with my assistant")
  filmkit.js                # GENERATED by `slk.py bundle` from film/styles/*, film/effects/* and film/avatars/* (§8.10,
                            # §8.18): never by hand
components/<name>/
  component.json            # schema, defaults, card, answer kind, marking, example (§4)
  paper.js                  # SLK.components.<name>.paper = { render(item, ctx), key(item, ctx) }
  play.js                   # SLK.components.<name>.play  = { mount(el, item, ctx, report) }
  sample.js                 # optional: SLK.components.<name>.sample(item, rng) -> variant
  slide.js                  # slide.render(variant, ctx, t) for the film page (§8.7); every component has one
  golden/                   # example item + expected paper HTML snapshot / play behaviour notes
film/styles/<name>/         # a film look: style.json, style.css, bg.js?, golden/ (§8.10, film/README.md)
film/effects/<name>/        # a beat effect: effect.json, effect.js, effect.css?, golden/
film/avatars/<name>/        # a film host: avatar.json (+ its persona), art/*.svg|png|webp (one per pose frame), golden/ (§8.18, §8.22)
curricula/<profile>.json    # curriculum profiles (§9)
conventions/<country>.json  # local conventions as data (time line direction, column sums…), default.json, the
                            # loader conventions.js (bundled) + tools/slk_conventions.py (§8.16, conventions/README.md)
packs/<country>/<grade>/<subject>/<unit>/lesson.json   # the registry (data only: lesson.json, index.json, pictures, wav)
site/                       # GENERATED by `slk.py registry build`: index.html (gallery), coverage.html, shared.js (§8.2)
guides/                     # GENERATED by `slk.py guides` from docs/PARENTS.md, CONTRIBUTING.md, components/README.md,
                            # film/README.md: the guides as pages in the front page's look (assets/home/site.css)
                            # (it also rewrites index.html's guides section, between the <!-- GUIDES --> markers)
skills/                     # agent skills (router + existing ones)
tests/
  run.mjs                   # Node test runner (node:test), loads app/core via vm
  test_*.py                 # Python unittest
  fixtures/                 # shared fixtures for JS and Python (fixtures/components/ are frozen test components)
docs/                       # this file, CONTRIBUTING.md, guides
tools/                      # existing Python/Node tools (kept working)
android/                    # maintainers only: the Android app (Capacitor 6), built by `slk.py apk` (§8.5, docs/ANDROID.md)
```

## 3. The lesson file

One JSON file per curriculum unit. File name `lesson.json` (or `<anything>.lesson.json`).

```json
{
  "slk": 1, "kind": "lesson",
  "id": "dz/3ap/history/t1-d1", "version": "1.0.0",
  "title": "التاريخ — الحدث والمكان والزمان",
  "lang": "ar", "dir": "rtl", "digits": "western",
  "curriculum": "dz-primary", "grade": "3ap", "subject": "history", "unit": "t1-d1",
  "license": "CC-BY-SA-4.0", "authors": ["…"], "reviewed_by_teacher": false,
  "extends": null,
  "skills": [ { "id": "S1", "name": "أنواع الأحداث", "pages": "8-9", "teacher_wording": "…", "traps": ["…"] } ],
  "items":  [ { "id": "a1", "skill": "S1", "type": "classify", "…": "fields of the component" } ],
  "assets": { "img/clock.png": { "license": "CC0", "credit": "…" } }
}
```

Rules:
- `id` is `country/grade/subject/unit`, lower case, `[a-z0-9-]` segments. `version` is semver.
- Item `id`s are unique in the lesson and **never reused for different content**. Item `skill` must name a skill of the lesson.
- No styling keys (colours, fonts, sizes, timings) in a lesson. Themes decide them.
- Instructions in shared lessons are written in the first person (`أُصَنِّفُ`), never addressing a boy or a girl.
- `needs` is computed on export, never written by hand: `{ "classify": 1, … }` (component name → component major version).

**Loader (`SLK.lesson.load(input, registry, opts) -> {ok, lesson, accepted, rejected, repairs, errors, warnings}`)**
1. Parse forgivingly, in this order: the whole text; else the fenced code blocks that hold an object (one with
   `"slk"` wins, then one with `"items"`, then the first); else balanced `{…}` candidates in the text, taking only
   one with `"slk"` (else `"items"`).
2. Repair silently and list in `repairs`: Eastern → Western digits (unless `digits: eastern`), missing item ids
   (`auto-<n>`), unknown top-level keys dropped, item `type` aliases (§4), trimmed strings, direction controls
   (U+202A–202E, U+2066–2069) removed from every text and field name. A field name that would become equal to
   another one of the same object is kept as written and listed in `warnings` (nothing is lost silently).
3. Check each item against its component schema, then the component's declared `checks` (§4). Valid items go to
   `accepted`; invalid ones to `rejected` with `{id, path, expected, got, fix}` messages written for a model to act
   on. Type names match exactly, then ASCII-only case-folded (`A-Z`), then by aliases. `opts.check(item, path)` is
   an extra JS-only hook: the app passes `SLK.kit.check`, which rejects an item whose component sets
   `variant.problem` (an answer that fits two options, a passage with nothing left to ask). `slk.py check` runs
   the schema and declared checks only.
4. `ok` = no fatal envelope error (`slk`, `kind`, `skills`, `items`, unreadable) and ≥1 accepted item. Other
   envelope problems go to `errors` without blocking; unknown item keys go to `warnings`. The UI says "37 of 40
   items ready" and offers *Copy the fix request*.
5. Lint, on accepted items, as `warnings` only (never a rejection; same in `tools/slk_lesson.py`, fixtures
   `tests/fixtures/lessons/28-*`, `29-*`): letters glued outside the braces of a blank (`وَ{انْتَهى}`, `{كتب}وا`) in a
   field named by a `has_blank` check; and an item whose text repeats another item's text once vowel marks and
   punctuation are gone (equal, or one edit in ten letters with the same numbers; a stem such as a question or a
   cloze text against every text of the other item, list entries never against each other; whole-item copies).
   Shared packs keep 0 warnings (`tests/lesson_packs.test.mjs`, `tests/test_lesson_packs.py`).

## 4. Components

`components/<name>/component.json`:

```json
{
  "name": "classify", "version": 1,
  "aliases": ["classify_table", "sort_game"],
  "answer": "selected",                 // selected | produced | action
  "marking": "auto",                    // auto (app) | boxes (parent ticks) | by_hand
  "verb": { "ar": "أُصَنِّفُ", "fr": "je classe", "en": "I sort" },
  "schema": { "type": "object", "required": ["groups"], "properties": {
      "prompt": { "type": "string" },
      "groups": { "type": "object", "minProperties": 2, "additionalProperties": { "type": "array", "items": { "type": "string" }, "minItems": 1 } },
      "show":   { "type": "integer", "minimum": 2, "default": 6 } } },
  "card": "≤15 lines for a model: what the item is, every field, one tiny example, common mistakes.",
  "example": { "id": "x1", "skill": "S1", "type": "classify", "groups": { "…": ["…"] } }
}
```

**Display-only components** (`"answer": "none"` and `"marking": "none"`, both or neither; `slk.py bundle` refuses
one without the other): items that are READ, never answered: a callout box, a diagram. The same item is a card in the
app, a slide in the film and a box in the summary. Such an item is never scheduled (`SLK.scheduler` skips it in
sessions and in both sheet recipes), never printed on a sheet (`SLK.paper.build` leaves it out, points too), never
recorded (the play shell, if handed one, shows it with *Next* and no help buttons, and ignores `report`), never
suggested to the assistant as a practice format (`SLK.exchange` / `slk_exchange.py`), and its texts may repeat a
question's words (the loaders' repeat lint skips it). Both loaders warn (`skills[k]`) on a skill whose accepted items
are all display-only: nothing to practise or check (fixture `tests/fixtures/lessons/33-display-only.json`). The
predicate is `SLK.kit.display(type)` / `SLK.lesson.isDisplay(spec)` / `slk_lesson.is_display(spec)`. A display-only
component still ships `paper.js` (`render` = the box as it would print, `key` = "": goldens and the film's fallback),
`play.js` (`mount` draws the card; it need not call `report`), `slide.js` and, normally, `summary.js`.

**The two display-only components** (Stage 11; tests `tests/callout_diagram.test.mjs`, `tests/test_callout_diagram.py`):
`callout` (`kind` remember · careful · tip · definition · did_you_know · example, `text`, optional `title` and `media`:
a coloured box with a drawn icon; the kind's own word as heading, «اِنْتَبِهْ/اِنْتَبِهي» and «هَلْ تَعْلَمُ/تَعْلَمينَ» by
the child's gender) and `diagram` (`kind` map: `centre` + `branches` {name: [details]}, 2-8; flow: `steps` 2-8, `arrow`,
`cycle`; picture: the item's `media` + `spots` {label: [x, y]} drawn with `SLK.kit.callouts`). Each draws ONCE, in its
`draw.js` (`SLK.components.callout.box`, `SLK.components.diagram.map/flow/picture`), and every place reuses it: the
summary's view, the app's card, the film's slide (revealed in reading order) and `paper.render`. Their `summary.css` is
the one stylesheet of the box or drawing: `play.js` puts it in front of the component's `css` (the app) and `slide.css`
starts from it (the film). The concept map needs no measuring: a 3-column CSS grid of equal half-rows (the reading side
first, RTL mirrored) with the curved lines in an SVG in % under the boxes; under 560 px it stacks. A component that
draws its item's `media` itself says so in component.json, `"own_media": {field: [values]}` (diagram:
`{"kind": ["picture"]}`), read by `SLK.kit.ownMedia(item)` and `slk_lesson.own_media(comp, item)`: the play shell
does not draw the picture above the card, the film shows no plain picture part before its slide (`parts`,
`slk_film.beat_parts`: film-check counts the same parts) and the summary keeps that picture for it.

Optional keys: `"own_media"` (above); `"aliases"` each name ONE component (`slk.py bundle` refuses an alias that is
another component's name or alias; an alias that equals a value of one of the schema's `enum` fields, or starts with
it and "_", also fills that field when the item left it out: `"type": "tip"` is a callout of `"kind": "tip"`, a
repair both loaders list); `"summary_top": true` (the component's `summary.top(d, ctx)` draws a block under the summary's title
for EVERY lesson, the lesson map; the summary page then loads the component even when the lesson has no item of it;
it needs a `summary.js`); `"listen": false` hides the play shell's Listen button for the component (`read_aloud`: the device
must not read a timed text to the child; Quran text, `quran: true`, is never read by the device either);
`"checks"`, rules across fields that the schema subset cannot say, run by both loaders on items
that passed their schema: `{"rule": "one_of", "field": "answer", "in": "options", "key": "text"}` (every answer
text equals an option once vowel marks, accents, hamza forms, ى/ي, ة/ه, case, spaces and punctuation are ignored;
coarser than the component's own matching, so a rule never refuses what the component accepts) and
`{"rule": "has_blank", "field": "text"}` (at least one `{blank}`, read like `SLK.compare.blanks`) and
`{"rule": "item_ref", "field": "from", "types": ["choice", …]}` (the text is the id of another item of the same
lesson, whose type, aliases resolved, is one of `types` when listed: `do_the_verb` builds on an existing item); `"fix"`
replaces the message. Finer problems come from `sample()`'s `variant.problem`: `slk.py check` runs them too, by
running the app's own loader with Node (`tools/app_check.mjs`), and refuses a `label_image` picture that is not next to
the lesson file; without Node it says the app's checks did not run. The `card`'s first line is the one-line purpose that `card --index` prints. The whole shape
of `component.json` is `COMPONENT_SCHEMA` in `tools/slk_cmd_bundle.py` (bundled as `SLK.componentSchema`; the
specs as `SLK.specs[name]`).

**Schema subset** (implemented identically in `app/core/schema.js` and `tools/slk_schema.py`): `type`
(object, array, string, integer, number, boolean), `required`, `properties`, `additionalProperties` (bool or
schema), `items`, `enum`, `minItems`, `maxItems`, `minProperties`, `minLength`, `maxLength`, `minimum`, `maximum`,
`pattern`, `default`, `oneOf` (of schemas, first match). Every item implicitly has `id`, `skill`, `type`, optional
`media` (`{ "image": "sources/p21.jpg", "alt": "…", "crop": [x, y, w, h] }`: a book picture, the crop in percent, §8.13; `assets/…` for a drawing of the assistant) and optional `hint`. Unknown item keys are a warning, not an error.
Malformed `type`/`required` entries (not texts) are ignored.

`pattern` uses one **portable regex subset** so JS and Python agree: literals; escapes `\d \D \w \W \s \S \b \B
\n \t \r \f \v \uXXXX \xHH` and `\` before `^$\.*+?()[]{}|/` (and `\-` in a class); `.`; `^ $` (whole text);
`[classes]` with ranges and `\d \w \s`; groups `(…) (?:…)`, look-ahead `(?=…) (?!…)`; `|`; quantifiers
`* + ? {n} {n,} {n,m}` (≤ 1000), optionally lazy. Meanings are JavaScript's: `\d` = `[0-9]`, `\w` =
`[A-Za-z0-9_]`, `\b` on ASCII word characters, `\s` = the JS white-space set, `.` = any character but
`\n \r U+2028 U+2029`, `$` never before a final newline. Anything else (`\p{…}`, named groups, back-references,
look-behind, inline flags, empty classes, a lone `{ } ]`, unknown escapes) is an error of the value (rule `pattern`).

**Runtime API** (each component's scripts add to `SLK.components[name]`):

| Function | Contract |
|---|---|
| `sample(item, rng, env) -> variant` | optional. Returns a fresh variant (e.g. 6 of 12 members), deterministic for a given `rng` (and `env`). Default: the item itself. Variant id = `item.id + "#" + seed`. An item that cannot be shown gets `variant.problem` (a sentence for a model); `play.mount` then throws and the app's loader rejects the item. `env` is `null` or `{lesson, events}` (`SLK.kit.variant(item, seed, env)`; the app's screens pass the item's lesson and the device's answers, the loader's check passes the lesson): `do_the_verb` reads its `from` item there, and `cloze` fades its word box with the child's history (stage 0 all tiles → 1 half typed → 2 typed only; the variant's `response` is `selected` while a tile is left, else `produced`). `copy_text` reads its help stage the same way (0 trace → 3 alone). The same env draws the session and the printed sheet, so both show the same stage; `paper.record` keeps a variant's `response` for the marks (a generator sets it per task: `number_line` compare is `selected`, a clock to set or money to make is `action`), and `variant.helped: true` (a sheet that prints its own help: `copy_text` below stage 3) makes the sheet's event `support: "unknown"`, never alone. Without `env` a component draws as it always did. |
| `paper.render(variant, ctx) -> html string` | the child's sheet part. `ctx = {lang, dir, digits, g, t (i18n), number (item number), points, assetUrl}`; `assetUrl(path)` gives a picture's address or null. Must not include the item number, points, tick boxes or the item's `media` picture: the paper shell adds them. Pure string, no DOM. |
| `paper.key(variant, ctx) -> html string` | the answer for the key page and the marking card. |
| `paper.points(variant) -> number` | optional (default 1): the points of the item on the sheet. |
| `paper.missing(variant, ctx) -> string or null` | optional: why the item cannot be printed here (`label_image`: its picture is not on this device). The paper shell (`SLK.paper.unprintable`) then leaves it off the sheet, its points and the sheet record, and names the file to the parent. |
| `play.mount(el, variant, ctx, report)` | builds the interactive version inside `el`. Calls `report({correct: bool, score, max, response, detail, support?, by?})` exactly once per attempt; may allow a retry (the shell decides). `support` `oral_only`/`unknown` and `by` `parent_tap`/`parent_override` are kept by the shell (an adult judged a spoken answer); otherwise the shell records `by: auto` and the help it saw (`hint` > `read_aloud` > the component's > `none`). Must work with touch and mouse, RTL, 360 px wide. Must clean up nothing global. |
| `css` | optional `style.css`, bundled as the string `SLK.components.<name>.css`; `break-before: avoid` keeps a part with the one before it when the paper shell splits a block taller than a page. |
| `summary.render(item, ctx) -> {html, caption?, size?, cls?, speech?, place?, media?} \| null` | optional (`summary.js`, + optional `summary.css`, bundled as the string `SLK.components.<name>.summaryCss`): the REVISION view of the item in the lesson summary (§8.9): the answer shown, compact, no interaction, pure, every lesson text escaped (`SLK.kit.show(text, ctx)`), printable on A4 and readable at 360 px. `item` is the lesson's item with its schema defaults (not a variant: the summary shows the whole item, no random draw). `ctx` = `SLK.kit.ctx` (`lang, dir, digits, g, t, assetUrl`) + `screen` (true on screen: lists may fold their rest with `ctx.more`; false on paper, where `more` gives ""), `words(key)` (the summary's own words: `more`, `example`, `order`, `trap`, `practise`), `more(list, one)`, `arrow` ("←" in RTL, "→" in LTR), `gap(text)` (true for a text with a gap `…` `...` `__` `{}`: a question, not a fact), `picture(media, {maxH})` (`SLK.kit.picture` with the page's address; "" when the picture is not on the device or the summary already showed it), `shown(media)` (true when the summary already showed that picture: ask it before drawing a picture another way, e.g. `SLK.kit.callouts`), `limits` (`members` 3, `pairs` 4, `more` 9, `steps` 20). Return null when there is nothing worth revising (a gap, too little data, a picture that is missing and is the whole point). The result: `html` (the inner HTML; the core wraps it in `<div class="sm-view <cls> [sm-sz-s\|sm-sz-l]" data-item="<id>">` with the `caption` as `<p class="sm-cap">` first, escaped by the core), `caption` (plain text, usually `item.prompt`), `size` (`s` small: consecutive small views share a row; `m` default; `l` wide: a diagram), `cls` (wrapper classes, `[A-Za-z][A-Za-z0-9 _-]*`; default `sm-x-<name>`), `speech` (plain-text lines the device voice reads after the caption), `place` (`start`: right under the skill's name, before its facts; `end`: after its practice lines, before its traps; default: after the facts), `media: true` (the view drew the item's own `media` picture itself: the summary does not repeat it). Optional on the same object: `always: true` (shown outside the skill's budget, up to `max`, default 3: orders to learn, display items, a labelled picture), `spare: true` (only takes a place the skill's other views left: a filled-in text, true sentences) and `top(d, ctx) -> {html} \| null` (with `"summary_top": true`: a block under the title, from the summary data `d` = `SLK.summary.data`; `d.skills[k].views[j].src` is the item). Prefix your classes (`.c-<name>`, `.xx-…`, or the `sm-` ones a moved view kept); colours from the skill: `var(--c)` (strong) and `var(--cs)` (soft). Shared drawing: `SLK.kit.callouts(media, url, spots, opts)` (a book picture with dots, leader lines and labels beside it). Tests: `golden/<case>.summary.html` (`SLK.summary.view(item, {lang, dir, digits})`, "" = no view), the hostile-text test (paper and screen, ar/fr/en), the return shape. A component without `summary.js` does not appear in the summary (its items still count for the skill's "practise" line). |
| `slide.render(variant, ctx, t) -> html string` | for the film page (§8.7), in every component (a test checks): the item on a 1280 × 720 stage, revealed step by step as `t` goes 0 → 1 (the answer shown at 1); a pure function of `t` (seek-safe), every text escaped, `dir`/`lang` on its root; `slide.css` its own styles. Without it the film shows the paper view, scaled, with the key from `t` = 0.65. |

A component is **one folder**. Nothing outside the folder names it, except generated files (`app/components.js`,
generated cards, gallery). Real components live in `components/<name>/`; `tests/fixtures/components/*.json` are
frozen test fixtures for the loader and are never edited to follow a real component. `python3 slk.py bundle` regenerates `app/components.js`; a test fails if it is stale.

**Starting one** (Stage 11): `python3 slk.py component new <name> [--display]` (`tools/slk_cmd_component.py`)
writes a working folder (component.json with card and example; `draw.js` = `C.draw(v, ctx, opts)`, the ONE drawing
that `paper.js`, `play.js`, `slide.js` and `summary.js` reuse; `sample.js` for a question; `style.css`,
`summary.css`; `golden/ar-example.json` and `fr-example.json`), refuses a taken name or another component's alias,
then bundles and writes the golden outputs, so every test passes before the author changes a line
(`tests/test_component_new.py` checks it in a scratch copy of the kit). Walkthrough: `components/README.md`
"Your first module in 10 minutes". Summary views reuse their component's own drawing: `compare` the key's table,
`number_line` the sheet's `C.line`, `label_image` the shared `SLK.kit.callouts` (a callout diagram).

**Acceptance gate for every component:** `python3 slk.py card <name>` prints the card; a model given only that
card produces a valid item on the first try (checked by a reviewer agent with a cheap model).

## 5. Evidence and skill status

Append-only events. In the app: inside the store. On a laptop: `subjects/<subject>/evidence.jsonl`.

```json
{ "id": "e-<12 base36>", "t": "2026-12-03T18:40:00Z", "lesson": "dz/3ap/history/t1-d1",
  "skill": "S3", "item": "a3#k7f2", "component": "cloze",
  "score": 0, "max": 1, "support": "none", "response": "produced",
  "where": "app", "by": "auto", "status": "final" }
```

| Field | Values |
|---|---|
| `support` | `none` · `read_aloud` · `oral_only` · `hint` · `unknown` |
| `response` | `selected` · `produced` · `action` |
| `where` | `app` · `paper` · `school` |
| `by` | `auto` · `parent_tap` · `parent_override` · `assistant` · `school_paper` |
| `status` | `final` · `waiting` (photographed, not yet marked) |

**Merge** = union by `id`. Never edit an event; a correction is a new event with `"replaces": "<id>"`.

**Skill status** (`SLK.evidence.status(events, skillIds, now, {exam_date, lesson})` →
`{skill: {state, barrier, next_due, last_alone, attempts, secure_since}}`, mirrored in `tools/slk_evidence.py`):
- Only final events count, at or before `now`; an unreadable `now` means the current time. Readable times run
  from 1970 to 9998-12-31. A correction (`replaces`) hides its target only when it is final and at or before `now`.
  `opts.lesson` keeps only that lesson's events.
- An attempt is *alone* if `support == "none"` (`unknown` is not alone); *right* if `score/max >= 0.75`.
- `new`: no final events. `gap`: last alone attempt wrong, or only right with help.
- `secure`: since the last wrong alone attempt, either one right alone `produced`/`action` answer, or right alone
  `selected` answers in two different components (only events with a non-empty `component` count toward the two).
  The moment it first holds is `secure_since`.
- `retained`: secure, and a right alone attempt ≥ 7 days after becoming secure.
- `barrier` for a gap (first rule that matches, using the attempts on that skill):
  `null` when the last alone answer is right but not yet secure (needs a second format, B9), or when there are
  only right answers with unknown help — the scheduler then serves an alone item in a different component, never
  a re-teach; right only after `read_aloud` → `reading`; right only `oral_only` → `writing`, but only when no
  alone answer other than a `produced` one was wrong (a fact card said aloud after a wrong chosen answer is not a
  writing problem); right `selected` but wrong `produced` → `recall`; otherwise → `concept`.
- `next_due`: secure → +1, +3, +7, +14, +30 days after each consecutive right alone check; any wrong alone check →
  back to `gap`. Days are UTC days. `exam_date` is a calendar day (`YYYY-MM-DD`); for a base moment before the exam
  day, a due date past `exam − 2 days` becomes `max(exam − 2 days, the day after the base)`.

## 6. Scheduler

`SLK.scheduler.session(state, now, opts) -> {items, minutes, reasons, ask, next_check, day, seed}` — pure, no clock,
no storage. `SLK.scheduler.sheet(state, now, opts)` gives the same shape plus `recipe` (`check` = one item per skill,
a diagnostic; `review` = what a session would pick, 10 items). The full contract is the header of
`app/core/scheduler.js`; tests: `tests/fixtures/scheduler/*.json` (each case says why).

- `state = {lessons, events, profile: {exam_date?}, pending: {requests}}` (`SLK.store.state()` gives it).
- `opts`: `tzOffsetMinutes` (local time minus UTC, Algeria +60, New York −300: the opposite sign of
  `Date.getTimezoneOffset()`), `size` (default 8) or `minutes`, `seed` (default the local date), `lesson`,
  `perSkill` (default 3), `weights` (exam-format weights; defaults cloze 3, passage/sequence/classify/match 2,
  choice/truefalse 1, fact 0), `components` (the names the app can show), `extra` (More: early practice).
- `items[k] = {lesson, item, seed, purpose, skill, type, why, read_aloud?}`; the variant is `SLK.kit.variant(item,
  seed)`. `reasons` are short codes the UI turns into one line (never a count); `ask` lists skills that need the
  assistant's re-teach; `next_check` is the earliest next check of a secure skill.

Order, until the session is full: (1) due checks of secure skills, exam-like format; (2) re-teach requests waiting:
the fact card, then the easiest other format (D6: never blocked on the assistant); (3) gaps by barrier (recall and
writing → `cloze`/`copy_text`/produced; reading → read-aloud offered, `do_the_verb` first; concept → `fact`, then a
format other than the wrong one; `null` → an alone item in a new component, B9); (4) the **first check** of a
lesson never played: one item per skill; (5) at most one new skill (none when a first check was added; in the last
two days before the exam, every skill never checked, since a first check cut short at midnight leaves some);
(6) more rounds for the same gaps, up to `perSkill` each; (7) with `extra` only, early checks of secure skills.
Within a group: exam-format weight × weakness × days. Formats rotate for a skill (the last format and the ones
already in the session count against an item). Skills on a photographed sheet that is not marked yet are held for
up to 7 days (C5). Never a backlog: the size is fixed, and `back_after_break` is given only when 2+ local days
passed without an answer while something could be practised. An unfinished session is saved after every item by
the store; at local midnight its remaining items return to the pool and nothing is recorded as wrong (B3).
Determinism: the same `(state, now, opts)` → the same result. There is no Python scheduler: only the app plans.

The app (`app/ui/screens.js`) plays a session of 8; Home says *Done for today* once 8 items were answered today
(a short first check is followed at once by the rest of today's ten minutes). **Start** on one lesson resumes only
that lesson's unfinished session.

## 7. Answer comparison (`SLK.compare`)

`normalize(text, lang, opts)`: trim, collapse spaces, drop bidi/zero-width marks; Arabic: remove tashkeel
(U+064B–065F, U+0670) and tatweel, unify `أ إ آ ٱ → ا`, `ى → ي`, `ة → ه` (for comparison only), `ؤ → و`,
`ئ → ي` (and Persian `ی ک`), Western digits; French/English: case-fold, `’ → '`, strip accents only when the item
sets `accents: false`. Folding goes by script, so mixed-language answers work. `match(given, expected, lang, opts)`
→ `exact` · `near` (one edit apart — insert, delete, replace or swap two neighbours — from an alternative with ≥ 4
letters and the same digits: a number is never "almost") · `wrong` (also for an empty answer). `expected` is a text
or a list; braces list alternatives, `{الماضي|ماضٍ}`, also inside longer text. `near` → "almost: check the
spelling", one more try, nothing recorded until the final try.

`blanks(text)` splits cloze text into `[{text} | {blank: [alternatives]}]`; alternatives are trimmed, `\{ \} \|`
stay literal, and an unclosed or empty `{}` is literal text. Tests: `tests/fixtures/compare/`.

Stricter where the rule is the point: a component keeps a folded letter by swapping it for a private-use character
on both sides before `match` (`transform`: `ة`≠`ه` and `ى`≠`ي` by default, hamza forms with `strict: true`; an
answer right only once folded is `near`). `compare.js` and its Python twin stay one rule: typed answers are marked
only in the app. Tests: `tests/lang_components.test.mjs`.

## 8. Lessons, links, sync and backup

**Pack file** `.slkpack` = zip (store method) with `lesson.json` + `assets/…`. A lesson without assets may be shared
as plain `lesson.json` text. Readers must accept both, and deflated zips (via `DecompressionStream` when present).

**Lesson link**: `https://<pages>/app/#lesson=<base64url(deflate-raw(json))>` for lessons without assets, up to
1800 URL characters; longer → offer the file. Community lessons: `#open=<lesson id>` (fetched from the registry).

**Sync** — one JSON format both ways; inside a `.slksync` zip when photos are attached, plain JSON otherwise:

```json
{ "slk": 1, "kind": "sync", "from": "app", "id": "s-<12 base36>", "created": "…", "in_reply_to": null,
  "child": { "gender": "f", "exam_date": "2026-12-14", "lang": "ar" },
  "lessons": [ { "id": "…", "version": "…" } ],
  "events": [ "…the whole log…" ],
  "requests": [ { "id": "r-…", "kind": "items", "lesson": "…", "skill": "S3", "component": "cloze", "count": 5 },
                { "id": "r-…", "kind": "reteach", "lesson": "…", "skill": "S1", "wrong": ["a1#k7f2"] },
                { "id": "r-…", "kind": "read", "sheet": "…", "photos": ["photos/p1.jpg"], "items": ["a1", "a4"] } ],
  "answers": [], "new_lessons": [], "note": null, "digest": "…markdown, for the assistant…" }
```

From the assistant: `from: "assistant"`, `in_reply_to`, `answers: [{request, done, note}]`, `events` (marks from
photos, `by: assistant`), `new_lessons` (full lesson objects or lesson patches with `extends`), `note` for the parent.
Import is idempotent (`id` already applied → ignored), partial (valid parts applied, the rest listed with a fix
request), and never deletes anything.

**Paste text** (what *Send to my assistant* copies): ~10 plain instruction lines (what this is, what to return,
the exact reply format), then the digest, then the JSON in a fenced block. The forgiving reader finds the first
JSON object with `"slk"` in any pasted text. The instruction lines are in `app/core/exchange.js` and are tested so
that any assistant can follow them without the skills installed.

**Backup** = a sync file from the app with everything (profile, lessons, events, requests). *Restore* merges it.

### 8.1 As built (Stage 4)

Code: `app/core/pack.js` · `tools/slk_pack.py` (files and links), `app/core/exchange.js` · `tools/slk_exchange.py`
(the exchange), `app/core/store.js` (restore). Same rules in both languages through `tests/fixtures/{pack,exchange}/`
and parity tests (`tests/test_pack.py`, `tests/test_exchange.py` run the JS and compare whole results).

**Pack files.** Written with the store method, `lesson.json` gets `needs` (component counts). Read: store or
deflate (`DecompressionStream`, else a pure-JS inflate that refuses what zlib refuses: incomplete or over-full
Huffman codes, bytes after the end of the stream). Limits: 200 entries, 16 MB a file, 40 MB in all, 2 MB for
`lesson.json`. The whole file is refused for: absolute paths, drive letters, backslashes, `.`/`..`/empty segments,
control characters, names Windows cannot hold (`a:b`, `<>"|?*`, `con.png`…, a trailing dot or space), the same name
twice (case and Unicode form ignored: NFC), lying sizes, bad checksums, encryption, unknown methods. Unexpected
kinds of file (and every SVG) are skipped and listed. `pack check` refuses child-data keys (`CHILD_KEYS`, any
depth), missing or unsafe assets, a lesson that does not load or is too big; it warns on large audio, unused assets
and instructions that say "you" to the child. The app's Share sends `pack.withoutChildData(lesson)`.

**Links.** `#lesson=<base64url(deflate-raw)>`, or the marked plain form `#lesson=u.<base64url>` where
`CompressionStream` is missing; at most 1800 characters and no pictures, else the file. `#open=<id>` gives a gentle
"coming soon" page (Stage 5). `#file` opens a one-button page that picks a lesson file: a lesson too long for a link
is shared as `.slkpack` with a line saying how to open it (the app's address + `#file` when it runs from http(s)).
The `#…` part is removed from the address once read.

**Requests.** The store's open ones (kinds `items`, `reteach`, `read`, `fix`) plus derived ones: a re-teach for a
concept gap (2 fact cards + 3 items in the easiest other component), 5 cloze items for a recall/writing gap with
fewer than 2 unplayed written items. The same need always gets the same id. Applying an answer stores a `done`
record `{kind: "done", reply: <hash of the reply>, reply_id, in_reply_to, closed: [{id, kind, lesson, skill}],
note, notes, t}` in the store's requests (at most 30): it stops a need being asked again until a newer wrong
answer, keeps a stored request closed even when another phone's file brings it back (E4), and keeps the
assistant's notes (shown again on a second paste and under Progress as *Your assistant's last note*; they travel
in the backup).

**Paste text** (`pasteText`, about 7.4 K characters for a week of the history lesson; tokens in `docs/TOKENS.md`):
one line for the parent, ten instruction lines with the exact reply form, `--- Progress ---` (the digest: per
skill the status, the barrier in words, the last 8 marks, the wrong alone answers with what the child wrote from
each event's `note`; then each request and what it needs, a wrong classify item first as its exact group names),
`--- Cards` (only the components asked for, plus the lesson card without its `slk.py` line and with a placeholder
id), `--- App data ---` (a ```json block with ids and requests; the event log stays in the file form). `child.lang`
is the language of the app's pages and is written as "parent reads …".

**The forgiving reader** (`read`): the whole text, ``` and ~~~ blocks (and two blocks that make one object), then
each `{"slk":` in the text (at most 12 places of each kind, nesting deeper than 64 refused: hostile input stays
fast). Smart quotes, odd spaces and trailing commas are repaired. A reply cut off at the end is closed after its
last whole event, answer, lesson, skill or item (never inside one) and flagged `cut_off`. Ranking: an answer, a
lesson or a file with `"slk"` wins; the app's own message (or the reply form printed in its instructions, which
holds `"<request id>"`) only when nothing else is there; then reply-shaped objects without `"slk"`. The app's
block that an assistant filled in (answers or lessons added, `from` left as `app`) counts as an answer.

**Applying** (`plan` then `apply`): idempotent (the same content again: *already added*, nothing changes, notes
shown again), partial (valid lessons, items and marks are taken; the rest goes into the fix text for *Copy the fix
request*), never deletes. A lesson with `extends`, or a whole lesson with an installed id and the same title, is
merged by item id into a new version (the old one kept); a whole lesson whose id is taken by a lesson with another
title is refused (it must have its own id), and an item whose id is taken by another kind of question is refused.
Marks are checked like every event and recorded with `by: "assistant"`, `where: "paper"`; their id comes from the
mark itself, so the same mark resent in a reply that differs elsewhere is not recorded twice; `replaces` may only
name a mark waiting for marking or one of the assistant's own marks, never the child's answers. Writes come first:
if one fails (storage full), nothing is closed and nothing remembered, so the same paste works later.
`in_reply_to` is kept in the `done` record but not required: a parent may paste a reply to an older message.

**Backup and restore.** `backup(st)` = `make` + the store snapshot. `apply` of a backup goes through
`st.restore`: events by id, lessons by version, requests by id (closed ones stay closed), sheets, the child's
settings where this device has none. The same version number with other content (two phones each applied a reply,
E4) gives a new version (patch + 1) on top of the current one with the other phone's items this device lacks. The
line counts lessons (not versions) and *answers added*. Opening a history file that adds nothing says so instead
of asking *Add this history?* again.

**The laptop side** (`slk.py sync`, a folder with lesson files, `evidence.jsonl`, `inbox/`, `outbox/`):
`.slk-sync.json` keeps the child settings and requests (with `done` records); a lesson file that changes is first
copied to `.slk-old/<path in the folder, / as __>.<old version>.json` (never over another copy); a phone backup's
lessons are merged into the folder (a new lesson gets `<unit>.lesson.json`; for an installed one, items the folder
lacks are added, and items it has are replaced only when the phone's version is newer); imported inbox files move
to `inbox/done/` under a free name. A write error leaves the folder's requests as they were.

**On screen** (`app/ui/screens.js`): Home cards *Send to my assistant* (only when a non-repair request exists;
names in French/English end the line), *Paste the answer* (after sending or after *Copy the fix request*, until an
answer is applied; the note `slk.ui.sent` in `localStorage`, not in backups), the repair card, *Save a backup*
(14 days; only a saved file resets it: *Save a backup* or *Save as a file*, since the pasted text carries no
answer history). The summary (`view-answer`) puts Start right under the line, then the repair box, then the note. The
file input accepts `.slkpack`, `.slksync`, `.json` and zip types. `app/sw.js` (network-first, cache
`slk-shell-<n>`, registered only on http(s), `/api/` never cached), `app/manifest.webmanifest`, `app/icons/`.

### 8.2 As built (Stage 5: shared lessons)

Code: `tools/slk_registry.py` (+ `slk_cmd_registry.py`, `slk_cmd_ci.py`) · `app/core/registry.js` (the pure part:
`parse`, `validate`, `select`, `find`, `issueUrl`), same results through `tests/fixtures/registry/` and a parity test
on the real index (`tests/test_registry.py`).

- **`python3 slk.py registry build`** checks every `packs/<country>/<grade>/<subject>/<unit>/lesson.json` (the
  `pack check` rules, plus: id = folder, `license: CC-BY-SA-4.0`, a `curriculum` profile; a unit missing from the
  profile is a warning) and writes three generated files, deterministic (sorted, no time): `packs/index.json`
  (format at the top of `slk_registry.py`; `path` relative to `packs/`), `site/index.html` (gallery) and
  `site/coverage.html` (coverage board). The pages are static, scriptless (CSP `default-src 'none'`), RTL, 360 px,
  every text escaped, nothing loaded from another site. `registry check` exits 1 when a file is stale or a lesson
  fails. `slk serve` also serves `packs/` and `site/` (never a hidden file).
- **Only data under `packs/`** (it is published on the app's own address, so a page or script there could read the
  device's storage): `index.json`, `<c>/<g>/<s>/<u>/lesson.json` and, in a lesson's `assets/`, png/jpg/gif/webp
  pictures and `.wav` clips (`slk_registry.allowed_pack_file`). Any other file or any link (file or folder) is a
  `registry check` error (`not_allowed`, `link`); `slk serve` answers 404 for them; `registry files` lists what may
  be published and the Pages workflow copies only those. Hidden names are skipped. A curriculum profile with a
  problem is reported, never a crash.
- **`site/shared.js`** (generated with the index): `SLK.sharedFiles = {index, <lesson id>: text…}` as JSON strings.
  The app opened from the folder (`file://`, which may load a classic script but never fetch: C1) loads
  `../site/shared.js` when the list or a `#open=` link needs it, so *Lessons for my child's class* and `#open=` work
  from the downloaded folder too. Without it (the app folder alone): the shared lessons page and *Open a lesson
  file*, or, when `SLK.config.pages` is set, a button to the same screen at the hosted address. Its size grows with
  the registry (90 KB for 4 lessons).
- **Pages**: the gallery heads each subject with its class (`اللغة العربية — السنة الثالثة ابتدائي`), titles drop
  a leading subject name, the meta line says `الوَحْدَة: <unit title>`; app links are `../app/index.html#open=<id>`
  (a folder address shows a file list on `file://`). The coverage board's empty cells link to
  `../app/index.html#make` (the app's *Make one with my assistant*, opened); cell links are 44 px; the lesson ids
  to make are listed once at the bottom, "For contributors", with the CONTRIBUTING link.
- **The app** reads `../packs/index.json` from a web address (C8), or `../site/shared.js` from a folder: Lessons →
  *Lessons for my child's class* (installed lessons first; the first screen's *Find a lesson for my child's class*
  goes there), grouped by subject and class; a tap shows *Preparing…* on the tapped card (an error stays there),
  then *Add this lesson?* with **Start** and **Add it and start later** (both keep the lesson; ✕ leaves without
  it). `#open=<id>` resolves through the same index; unknown ids get their own page; offline (or a server error)
  keeps `#open=` in the address and offers **Try again** (also tried when the connection returns). A server error
  on the index says "try again in a moment", not "no internet". `#make` opens *Make one with my assistant*,
  `#settings` the settings. A lesson added from the list is not offered back (*Offer* says it is already shared)
  unless its version or item count changed (`localStorage["slk-from-shared"]`, never in a backup).
- **Offer this lesson / Report a mistake** (Lessons → a lesson → *More*; Report also as a quiet button under each
  answered item, its next step written under it): the lesson is saved as a file (`withoutChildData`), then the
  pre-filled issue form (`.github/ISSUE_TEMPLATE/offer-lesson.yml`, `report-mistake.yml`: labels Arabic first, the
  attach step for a phone; URL ≤ 8000 characters, lesson facts only) opens when `SLK.config.repo` is set; else a
  short text is copied with a line saying where to send it (no code line when there is no variant). *Which
  question?* lists each item by its place and words (`3. أُكْمِلُ …`), never by an item id; 48 px high.
- **CI**: `python3 slk.py ci` = node tests, unittest, `bundle --check`, `registry check`, `check` + `pack check` of
  every shared lesson. `.github/workflows/ci.yml` runs it on `pull_request` (read-only token);
  `.github/workflows/pages.yml` publishes `app/ site/ assets/` and the `registry files` of `packs/` on a push to
  `main`, after `registry check`. Third-party actions are pinned to a commit (the tag in a comment).
- **Hosting note**: the voice key and the child's data live in the browser storage of the app's address; on
  `https://<owner>.github.io/<repo>/` every Pages project of that owner shares it. Publish on a custom domain or a
  user/organisation site that holds nothing else (README, `app/config.js`).

### 8.3 As built (Stage 5, phase 4c: voice)

Code: `app/core/voice.js` · `tools/slk_voice.py` (pure, same results through `tests/fixtures/voice/` and a parity
test on every number 0–9999 in ar/fr/en and the history lesson's lines: `tests/test_voice.py`), `app/core/assets.js`,
`app/ui/voice.js`, `tools/slk_cmd_voice.py`. Browser stories with Google mocked: F1–F3, pictures, share, key privacy.

- **What is read aloud**: `SLK.voice.lines(variant)`, per component, in the order shown (question or instruction,
  options, cards, statements…; a cloze gap is read as "…", never the answer). The device voice reads the same lines
  (`speechText`); an unknown component falls back to the card's text. `lines(item, true)` = every text the item can
  ever show: the clips to make. A cloze is always read with every gap as "…" (also a gap a variant shows filled),
  so its clip always exists. Numbers become words for speech only (`spoken`): Arabic fully vowelled, 0 –
  999 999 999, nominative, **genitive** after a preposition or a noun in idafa (في، مِن، إلى، على، بين، سنة، عام، يوم،
  ليلة…, a glued بـ/لـ, a year after a month, a number joined by و to a genitive one: في 1954 → في أَلْفٍ
  وَتِسْعِمِائَةٍ وَأَرْبَعَةٍ وَخَمْسِينَ); 3–10 before a counted noun in the construct form, feminine for plurals in -ات (but
  a short masculine list) and a few broken plurals (بين 6 أشهر و3 سنوات → بَيْنَ سِتَّةِ أَشْهُرٍ وَثَلَاثِ سَنَوات); a day
  before a month as an ordinal (`1 نوفمبر` → أَوَّلُ, `5 جويلية` → الخامِسُ مِنْ); `الـ70` is an ordinal (`الـ1000` →
  الأَلْفُ); `م` after a year (4 digits, or after سنة/عام) → لِلْمِيلادِ, else metres (3م → ثَلَاثَةُ أَمْتَارٍ); `-5` →
  سالِبُ خَمْسَةٍ; `1/2` نِصْفٌ (fr un demi, en one half), other fractions "a عَلَى b"; `8-9` and `1954-1962` "إِلَى",
  `2026-11-01` three numbers; a space before exactly three digits groups thousands (`4 560`, `12 300`, also en);
  French `1er/2e`, English `1st`, English years 1100–2099. Python and JavaScript agree on 20 000 fuzz strings.
- **Clip key** = `"v" + hash16(lang \n voice \n spoken)`. A line plays from a clip of the chosen voice, else of any
  voice (a lesson file's), else the device voice, else *Ask a grown-up to read it* (B8).
- **The request** (from the page, CORS checked from `file://`, `http://127.0.0.1` and `https`): `POST
  …/v1beta/models/{model}:generateContent`, header `x-goog-api-key`, body `{contents, generationConfig:
  {responseModalities: ["AUDIO"], speechConfig}}`, prompt `## Director's notes … ## Transcript:` (no
  `systemInstruction`). Models in order `gemini-3.8-flash-tts` → `gemini-3.1-flash-tts-preview` →
  `gemini-2.5-flash-preview-tts`; quota is per model, a daily 429 is never retried on the same model that day
  (`slk-voice-day`, per key: a hash of the key, so a new key starts afresh; the day follows Pacific daylight saving
  time, `SLK.voice.pacificDay`). A 429 is the daily quota only when its text names the day; any other 429 is waited
  out like a per-minute one. A 400 `FAILED_PRECONDITION` / location refusal stops the run (`region`). A line the
  service answers without usable audio (no audio, a silent take, not a WAV: never saved as a clip) is remembered for
  the day (`slk-voice-failed`) and not asked again until tomorrow. Default voice Sulafat (calm, warm). Up to 5 lines (500 letters) per request, cut at the n−1
  clearest pauses (energy on the PCM, 20 ms frames); a take that does not cut into one piece per line is asked again
  one line per request. A finished WAV (3.8) is kept as is; raw `audio/L16;rate=…` gets a 44-byte header.
- **The queue** runs in the page at every opening (4 s after start, and after a lesson is added), sequential, 21 s
  apart, one tab at a time (`slk-voice-lock`); a clip that exists is never asked again (F3); at the daily limit the
  page says "12 of 30 ready. The rest continue tomorrow." (F2). Errors in plain words: wrong key, limit reached, no
  connection, service busy (backs off 30 s, 90 s, then later), device full.
- **The key** lives in `localStorage["slk-voice-key"]` only (outside the store's `slk.` keys): never in a backup, sync
  file, paste text, snapshot, lesson file, link, log or message (tests grep them); shown masked; *Forget the key*.
  The test shows its steps (*1 of 2: checking the key…*, *2 of 2: recording a test sentence… (n s)*) with the
  buttons waiting; a refused key stays in the field with its length; pasted offline it is kept
  (`slk-voice-check`) and tested when the connection returns (a refused one is then forgotten with a plain message).
  From `file://` the message names no command, and offers the hosted address when `SLK.config.pages` is set.
  *Listen and redo*: per lesson **▶ Listen to all**, a row per recorded line, one count for the lines still waiting;
  **Redo** asks for a new take and keeps the old clip until the new one is saved (busy or out of quota: said, kept).
- **Device store** (`SLK.assets`, IndexedDB `slk-assets`, memory fallback): bytes once per content hash, names
  `clip/<key>` and `lesson/<id>/<path>`; size shown on the Voice page (hidden while nothing is kept); a full device
  gives a plain message; writes at the same time reserve their bytes first, so together they never pass the limit. Opening a
  `.slkpack` now keeps its pictures (shown in play and on paper) and its clips.
- **Lesson files**: without audio (default, a few KB) a file and a link drop every sound entry (`pack.withoutAudio`);
  with audio the clips go in `assets/audio/<key>.wav` and `lesson.assets` maps each one: `{"kind": "voice", "text",
  "voice", "lang"}` (`voice.clipsOf` ignores an entry whose key does not match its text, whose text is not a line of
  that lesson in its language, or whose voice is not a name; the page keeps only a WAV with sound,
  `voice.playable`). Share offers *Save the
  lesson file with the voice* when clips exist. `slk.py pack --with-audio` takes the clips `slk.py voice` made;
  `pack check` still warns above 5 MB of sound.

### 8.4 As built (Stage 6, phase 6: one-scan exchange on the same Wi-Fi)

Code: `tools/slk_lan.py` (server, + `slk_cmd_serve.py --lan`), `tools/slk_qr.py` (QR encoder), `app/core/qrread.js`
(QR reader), `app/core/lan.js` (pure:
the same helpers as `slk_lan.py` through `tests/fixtures/lan/cases.json`, parity in `tests/test_lan.py`),
`app/ui/lan.js` (Settings → *Connect to the laptop*), glue in `screens.js` (`sendLan`, `getLan`). Tests:
`tests/test_lan.py`, `tests/lan.test.mjs`; a headless Chrome story outside the repo (scan with a canvas camera, photo,
typed code, send, not ready, quiet retry, applied, already added, hosted https refused).

- **QR**: byte mode, level M, versions 1–10, mask by the standard's penalty; checked against the standard's numbers and
  frozen codes that BarcodeDetector (headless Chrome, macOS) decodes (`tests/fixtures/lan/qr.json`, all 320 level ×
  version × mask cases decoded once). Terminal: half blocks, 4-module quiet zone, ANSI black on white on a tty (a dark
  terminal reads too), plain ink with `NO_COLOR` or a pipe; the same code large at `http://127.0.0.1:<port>/lan/?k=<key>`
  (the key is printed in the terminal only, so another account on the laptop cannot read the code; `X-Frame-Options:
  DENY`, `frame-ancestors 'none'`). The address: the default route's private address first (a VPN rarely takes it), the
  others printed with `--lan-host` (`ip_candidates`).
- **Reading the code** (`app/core/qrread.js`, pure): local threshold, finder patterns checked across rows, columns
  and the diagonal, the alignment pattern by template, a perspective transform, format bits, Reed-Solomon; versions
  1–10, all levels and masks, byte / numeric / alphanumeric, dark terminals, mirrored pictures. `BarcodeDetector` is
  used first where it exists. Tests: `tests/qrread.test.mjs` (synthetic phone photos: turned, tilted, blurred, noisy,
  inverted) and `tests/test_lan.py` (all 320 level × version × mask codes of `slk_qr.py` read back).
- **`serve --lan [dir] [--lan-host IP] [--lan-port N]`**: a second server on the laptop's private address only (10/8,
  172.16/12, 192.168/16; anything else refused, also 127.0.0.1), random port by default. Payload
  `slk-lan:1:<ip>:<port>:<token>` (port 1024–65535 everywhere: a lower `--lan-port` is refused, as a browser leaves
  `:80` out of Host; token: 128 random bits, URL-safe); also a 10-letter code (Crockford letters, 50
  bits) to type with the address. Every request: Host = that address, token or code in `X-SLK-Token` (constant-time),
  an Origin only from the app (`null` for a page opened from a file, `https://localhost` for the Android app, this
  command's 127.0.0.1 page, the `pages` origin of `app/config.js`; JS and Python trim and read `pages` the same way); 120 requests a minute per address; 10 wrong tokens in 10 minutes per address
  → 429; 30 wrong in all → the typed code stops (the QR still works); 12 hours or the end of the command → 410.
  Endpoints: `GET /lan/hello`; `POST /lan/sync` (≤ 16 MB, a length required; the app's file only: JSON or a
  `.slksync` zip whose `sync.json` is `from: app` with an `s-…` id) → `dir/inbox/phone-<time>-<id>.json|.slksync`,
  never twice for one id (the same bytes again: `duplicate`; other bytes under a known id: 409 `same_id`, never
  dropped or mixed up — the app sends again with a new id; ids carry a random word of each phone,
  `SLK.exchange.make` `opts.device`), and the terminal says *Tell your assistant: answer the phone*; `GET /lan/reply?id=…` (≤ 10
  ids) → the newest `dir/outbox/reply-*.json` (no links, ≤ 4 MB) from the assistant whose `in_reply_to` is one of
  them, else 204; preflights answer `Access-Control-Allow-Private-Network: true` when asked. Anything else: 404.
- **The app**: *Connect to the laptop* is offered where a page can reach the laptop (`SLK.lan.where`: `file://`,
  `http://`, the Android app); a page from an internet address (hosted https) gets a plain explanation, because
  Chrome refuses `http://192.168…` from https (mixed content; with `targetAddressSpace` it asks for a Local Network
  permission that a page cannot count on). Ways in: the camera + BarcodeDetector, a photo of the code through the file
  chooser (in the Android app, which has no camera permission, this photo **is** *Scan the code*), read by
  BarcodeDetector or `SLK.qrread`, `SLK.native.scanQr()` if an app ever has one, or the typed code and address (a
  comma or a dash for the `:`). The
  connection is kept 12 hours in `localStorage["slk-lan"]` (never in a backup or a file). Then Home's *Send* card has
  **Send to the laptop** (the file, or a `.slksync` with the photos waiting for marks; it counts as a saved backup)
  and the *Paste* card **Get the answer from the laptop** (204: *Not ready yet — tell your assistant: answer the
  phone*, asked again every 10 s for 5 minutes while Home shows, the screen kept on); a reply goes through the paste
  reader (D3, D5). While connected, *Send to the laptop* is the Send card's one big button and *Send the photos to
  my assistant* on the marking card goes to the laptop too; after it Home's card says the file is on the laptop and
  asks for the answer on its own (`slk.ui.sent.lan`), *Paste the answer* below it.
- **The assistant**: the router's line "connect the phone" / "answer the phone" points to
  `skills/study-loop/references/sync.md` (newest `inbox/phone-*`, `sync digest`, `sync make --reply-to`).

### 8.5 As built (Stage 6, phase 5: the Android app)

Code: `android/` (Capacitor 6 project, maintainers only; `SlkNativePlugin.java`, `MainActivity.java`, `SlkChromeClient.java`),
`tools/slk_cmd_apk.py`, `app/ui/native.js` (`SLK.native`), `app/core/release.js` · `tools/slk_release.py` (same results
through `tests/fixtures/release/cases.json`, parity in `tests/test_android.py`; `tests/android.test.mjs`). The guide
for maintainers (build, signing key, releases, what a phone still has to confirm) is `docs/ANDROID.md`.

- **The APK carries a copy** of `app/`, the fonts it names, `site/` and the publishable `packs/` files, in the published
  site's layout, written from scratch by `slk apk` into `android/app/src/main/assets/public/` (git-ignored, never
  edited by hand) and served by Capacitor at `https://localhost/` (a first page opens `app/index.html`). `slk apk
  --check` compares the copy, and the APK in `dist/`, with the sources by SHA-256. `--hosted` builds a shell whose
  `server.url` is `pages` + `app/index.html` instead (trade-offs in `docs/ANDROID.md`). No service worker or manifest in
  the bundled copy (`boot.js`).
- **Identity and version, one place each**: the application id in `android/studyloop.properties` (placeholder
  `org.studyloopkit.app`); the version is `SLK.version` (`app/core/slk.js`): versionName, and versionCode =
  major·1000000 + minor·1000 + patch (`release.versionCode`). Min SDK 24, target 34. Label «حَلْقَةُ المُراجَعَة» /
  Study Loop (`res/values*/strings.xml`, same as `i18n` `app_name`, tested).
- **`SLK.native`** routes every save, share and clipboard call of the app (`screens.js` `copy`, `clip`, `saveFile`,
  `pasteAnswer`, Send to my assistant, Share, Offer, Report; `voice.js` key paste): inside the app (Capacitor native
  and the `SlkNative` plugin) the plugin, elsewhere the web way (the old code moved there). Lesson links made in the
  bundled copy use `pages` + `app/index.html`, or none (the file is shared) while `pages` is empty
  (`SLK.ui.linkBase`). `.slkpack`/`.slksync` are saved as `application/octet-stream` so the system keeps the name.
  `shareFiles([{name, data, mime}], {text})`: several files with a text (the sheet's photos, `ACTION_SEND_MULTIPLE`; a
  browser's share sheet with files, else each file downloaded).
  `lanUrlOk(url)` = plain http to a private IPv4 address (no leading zero in a part: `new URL()` reads it as octal)
  with a port ≥ 1024 (§8.4, the same rule as `SLK.lan`); `keepAwake(on)` = the window's
  keep-screen-on flag in the app, the Wake Lock API elsewhere.
- **From other apps**: VIEW (content) and SEND for `application/json`, `application/zip`,
  `application/x-zip-compressed`, `application/octet-stream`, and SEND `text/plain`; the plugin reads the file (≤ 40 MB)
  and hands `{kind: file|text|link}` to the page (`takeOpened()` at start, then the `opened` event): a file to
  `SLK.app.openBytes`, a text to `SLK.app.take`, a lesson link (`#lesson=`, `#open=`) to the address's `#` part. Any
  app can send these, so an assistant's answer that arrives this way is shown first (*Add this answer from your
  assistant?*, what it holds) and applied only after *Add it* (`{shared: true}`; backups already ask *Restore?*). An
  https filter on `pages`' host and `<path>/app/` (`autoVerify="false"`; `pages.invalid` while there is no site).
- **Android rules**: one permission (`INTERNET`); `allowBackup="false"` and data extraction rules that exclude
  everything (C7); `FileProvider` for `cache/share/` and `cache/capture/` only; `<queries>` for the camera intent
  (photos come through the file chooser with `capture`: no camera permission). `SlkChromeClient` (MainActivity) sends
  the camera's full-size photo to `cache/capture/` inside the app, never the shared `Pictures/`; `cleanCaptures` deletes
  it once the page kept its smaller copy (photos, a photo of the laptop's code), and the plugin's `load()` deletes
  leftovers and share files older than a day at every start (also on resume); cleartext allowed in general because
  Android cannot name private ranges, https only for GitHub and Google, system CAs only, Capacitor
  `allowMixedContent` (for §8.4); WebView debugging off; back = the page's back, else the app goes to the background.
- **Release notice**: `release.active({native, bundled, repo})` — only the app's own copy with `repo` set; at most
  once a week (`release.due`, `localStorage["slk-release"]`); one simple `GET
  https://api.github.com/repos/<repo>/releases/latest` (no cookie, referrer or header of ours); drafts and
  pre-releases ignored; the link is the answer's `html_url` only when it is that repository's release page, and
  `apk` the first non-debug `*.apk` asset under `https://github.com/<repo>/releases/download/` (both languages,
  `tests/fixtures/release/cases.json`); a quiet Home card (`SLK.screens.cards`, plural words) *A new version is
  available* → *Download the new version* (the `.apk`, else the release page) and *Hide* (`slk-release.hidden`: that
  version only). Offline or any error: silent.
- **Signing**: release builds read `SLK_KEYSTORE`, `SLK_KEYSTORE_PASSWORD`, `SLK_KEY_ALIAS`, `SLK_KEY_PASSWORD`;
  `slk apk --release` refuses without them and never creates a key; `*.jks`, `*.keystore`, `*.p12` are git-ignored.

### 8.6 As built (Stage 6, phase 5: photos of a sheet, the screen kept awake)

Code: `app/core/photos.js` (pure) · `app/ui/photos.js` · `app/ui/wake.js`; the exchange's `read` request in
`app/core/exchange.js` · `tools/slk_exchange.py`; `tools/slk_cmd_sync.py` (photos, `--mark`). Tests:
`tests/photos.test.mjs`, `tests/test_photos.py` (parity on `tests/fixtures/photos/scenario.json`, made by the app's
own code with `make_cases.cjs`; .slksync files read both ways). Browser stories C1–C5, D1, D3, D5 with synthetic
photos of a rendered sheet: headless Chrome outside the repo.

- **Marking card → Add photos instead**: two buttons on one `<input type=file accept=image/*>`: *Take a photo*
  (`capture=environment`, one) and *Choose photos from the phone* (no `capture`, `multiple`: the gallery); each photo
  is decoded (`createImageBitmap`, EXIF turn applied), drawn at most 1600 px on the long side, saved as JPEG 0.8
  (about 150–300 KB) in the asset store as `photo/<sheet id>/<n>`. The sheet keeps references only
  (`store.sheets.photos`: `{n, name: "photos/<sheet id>-<n>.jpg", asset, w, h, size, problems, kept}`). While photos
  are in use the rows and *The rest are right* step aside (a second tap on the button goes back to tapping).
- **Photo check (C4)**, no text reading, on an 800 px grey copy (`photos.check`): `small` (the photo's short side
  < 700 px or long side < 1000), `dark` (median grey < 70 or 95th percentile < 110), `bright` (5th percentile > 185:
  no ink shows, or median ≥ 250), `blurry` (variance of the Laplacian < 0.06 × the image's variance; not tested
  on a dark or washed-out photo). A photo with a problem is shown with what is wrong, **Retake** and **Remove**;
  *Retake?* is asked before Send and before leaving the screen (✕ and the phone's back); *Keep it anyway* marks it
  `kept`. Taps made before: *Continue* clears them, *Cancel: keep my taps* keeps them.
- **Send the photos to my assistant**: `store.sheets.photographed(id, now, {photos})` gives every item of the sheet
  a `waiting` event (`by: "school_paper"`, `where: "paper"`, `support: "unknown"`, score 0; taps made before are
  dropped), the sheet's status becomes `photos` (it leaves the marks card) and the scheduler holds those skills
  for up to 7 days while it schedules the others (C5). A `read` request is stored: `{id, kind: "read", lesson,
  sheet, code (the sheet's footer code), photos: [names], items, key: [{n, item, skill, type, answer, replaces}]}`
  (`answer` = the component's `paper.key` as plain text, a cloze's answers in «»; `replaces` = the waiting event).
  Then the app's Send runs (the laptop's when connected, §8.4): the paste text (copied) lists the sheet code, the
  numbers the photos show and the key; the share sheet gets **the photos as JPEG pictures** (`<sheet id>-<n>.jpg`)
  with the text (`SLK.native.shareFiles`; a computer without a share sheet downloads them), and one line says to send
  the photos with the text. The `.slksync` (zip: `sync.json` + `photos/<sheet id>-<n>.jpg`) goes to the laptop or is
  saved by *Save as a file*; it is never pushed into a chat. **Backups carry photo references only**, never the bytes: a backup is
  saved often and kept long, the photos are the child's handwriting and are needed only until the marks come back;
  they travel only in the `.slksync` that Send makes while marks are waiting.
- **The reply**: marks are applied by *Paste the answer* like every mark (`by: "assistant"`, final). A mark with
  no `replaces` takes the newest waiting mark of its item (also one already replaced, so a resent mark keeps its
  id). `requests()` keeps only the key rows still waiting: an unreadable item stays asked, alone; an answer
  `done: true` does not close a `read` request with a key; it closes when every waiting item got a mark. The same
  reply again changes nothing (D5).
- **Home and Progress while marks wait (C5)**: a card «صُوَرٌ تَنْتَظِرُ تَصْحيحَ مُساعِدِكُم» / *Photos are waiting
  for your assistant's marks* per open `read` request; when only held skills are left the main card says why
  (`waiting_marks`: *The skills of the photographed sheet wait for your assistant's marks*), and Progress rows of
  held skills say so.
- **Numbers nobody could read** (`photos.rows`): after an answer the result lists every number with its mark or *not
  read yet*; Home's card *Your assistant could not read some answers* offers **Mark them myself** (a small sheet of
  those items, their paper numbers kept in `items[].n`, on the usual marking card: the taps replace the waiting
  marks) and **Leave them out**. Either closes the request with a "done" record (`photos.closeRecord`; `dropped` =
  the waiting marks left out, which then hold no skill in the scheduler; its time is the last answer's) and settles the
  sheet (`sheets.settle`). An assistant's note written for the app (field names, ids, JSON) or, next to an Arabic note,
  in another script is not shown (`SLK.ui.noteForParent`).
- **Deleting**: when Home is drawn, `photos.sweep` names the sheets whose marks all arrived — or that were settled — 7
  days ago or more, a sheet marked by taps (its photos were never sent) at once, and any photo 30 days after the sheet
  was sent or made; their `photo/<sheet id>/` assets are removed and the references marked `gone`. `photos.orphans`
  removes `photo/…` assets no sheet refers to (a forgotten sheet — *Forget this sheet* also deletes them at once — or
  one the store trimmed). The panel says so before sending (*… deleted 7 days later (30 days at most)*).
- **Laptop**: `slk sync import <file>.slksync` copies the photos to `<dir>/inbox/photos/<sync date>/` (an identical
  file is kept, another name is free) and prints them with the sheet and numbers; `sync digest` of the file or the
  folder ends with *Photos to mark*; `sync make --reply-to <app file> --mark <item>=<score>[/<max>][:<support>]`
  (or `--marks file.json`) writes marks with `lesson`, `skill` and `replaces` taken from the waiting marks.
- **Screen kept awake**: `SLK.wake.want(view === "paper" || view === "play" || view === "mark")` at every view change,
  and on Home while it asks the laptop for the answer; the Screen Wake
  Lock API, asked again on `visibilitychange` when the page is visible, released on leaving; unsupported or
  refused: nothing is said. Inside the Android app: `SLK.native.keepAwake` (a window flag).

### 8.7 As built (Stage 7: films — outline → storyboard → film page)

Code: `app/core/film.js` · `tools/slk_film.py` (the same checks and estimate: `tests/fixtures/film/`, parity in
`tests/test_film.py`), `components/<name>/slide.js` (every component; `tests/film_slides.test.mjs` checks each one's teaching order), `app/ui/film.js` (storyboard, player,
the static pages' start, the app's hooks), `tools/slk_cmd_storyboard.py`, `tools/slk_cmd_video.py`. Plan §9, §7.3.

- **Choreographies** (`app/core/filmact.js`, `SLK.act`, bundled into `app/components.js` after the conventions): a
  slide's content ACTS instead of fading in, inside the same `slide.render(v, ctx, t)` (no new input; each part's
  progress still comes from `t`, through `SLK.act.stagger`, the same slots as `SLK.film.steps`): classify's cards wait
  in a pool at the foot of the board and fly one by one into their columns; match's columns come in, then each line
  draws itself to its partner; a time line draws itself in the country's direction (`SLK.conventions.timelineDir`)
  before its chips drop onto it; compare builds its first column, then its second; cloze's gaps glow, then each answer
  slides into its gap (from 0.24, after the question flow's ask point); true / false verdicts and choice's tick are
  stamped (answer_reveal hides that tick: no double motion); a callout unfolds, its key words marked as they come; a
  diagram's lines draw before their boxes pop (picture labels through `SLK.kit.callouts` `p`); fact flips its card;
  the maths slides' written answers land in their boxes, the clock's hands settle; Quran verses come one by one, their
  text never split. Rules: a helper returns `""` at rest (t = 1 is byte for byte the slide as before:
  `tests/fixtures/film_rest.json`, `SLK_UPDATE_GOLDEN=film_rest`), ` style="opacity:0"` before, and `--a:1` in a moving
  part's style, which `SLK.act.css` (the end of each choreographed slide's css) stills in light mode
  (`.slk-light`: no transform, no clip, lines whole: the end state or a simple fade). Tests: `tests/film_acts.test.mjs`;
  every slide on `site/film.html` (`slk.py film-gallery`) with a slider through its progress.

- **Outline** (`card outline`): `{slk, kind: "outline", lesson, title?, id?, beats: [{id, intent, items, component?}]}`,
  read with the lesson loader's forgiving parse; repairs (slk/kind added, auto ids, a number id, `"a1, c3"`, an intent
  on several lines, direction marks, Eastern digits in ids) and warnings (unknown fields, a component that does not
  draw the beat's items) never block; a beat is rejected for a bad or repeated id, no intent or one over 200
  letters, more than 4 items, an item the lesson lacks. `items: []` is the title card.
- **Storyboard** (`slk.py storyboard <outline> [--lesson F] [-o F] [--check]`, no model): a still frame per beat (each
  item's slide at t = 1; ⤢ opens a still full width), its intent, an estimate in seconds (the film's reading time,
  `⌊n/2.2 + 2⌋`, of a guessed narration of `n` = 10 + ⌊words/5⌋ words, 12 to 24, where words are what the items
  show: `voice.lines(item, true)`, at most 60 per item; about 7-13 s a beat, marked as an estimate) and the total. Remove / put back, earlier / later (buttons), *too long*, one comment
  (≤ 140) per beat, *Approve*; *Copy for my assistant* copies `SLK.film.result` (≤ 7 lines, English, the comments
  as written; a toast says it was copied and the result box comes into view). A removed beat cannot be moved until
  it is put back. **The answer goes back as copied text only**, not through *Send to my assistant*: the sync file
  carries the child's work, and a storyboard is a one-off choice by the parent, so it stays out of the exchange
  (no new sync kind, no parity change). The page keeps its state in `localStorage` per outline.
- **Narration** (`card narration`): `{slk, kind: "narration", outline: <outline id = its id, else its lesson>,
  beats: [{id, text ≤ 700}]}`: only the kept beats, in the kept order, which is the film's order.
- **Film page** (`slk.py video <outline> <narration> [--no-storyboard] [--mix F] [--make-voice [--dry-run]]`): beats
  drawn by `SLK.film.frame` (several items: one after the other, dots below). Each beat lasts its clip + 0.9 s
  (0.3 s before, 0.6 s after) when a narration clip exists (`voice.spoken` then `clipKey`, any offered voice, in
  `assets/audio/` beside the lesson; durations read from the WAV), else the device voice reads it (the beat holds
  until it ends, 8 s at most), else the caption shows for `max(4, words/2.2 + 1.5)` s. Captions always on
  (sentences joined up to ~90 letters). Before the first Play the first beat stands as a poster (its still at t = 1).
  Play/pause, previous/next, full screen (⛶: the stage gets the screen, the phone turns sideways where it may, the
  caption over the stage's foot; a phone held sideways gets that layout without the button), Space and arrows.
  A `do_the_verb` item with `from` is drawn with its lesson, and the pages keep its source item. Light mode (no gradients or
  shadows, 5 redraws a second) when the median of 40 frames is over 42 ms, with `prefers-reduced-motion` or
  `?light=1`. `--no-storyboard`: every beat must be narrated. `film.json` (`{kind: "film", outline, narration}`) is
  written beside the page. Narration clips are never put in a lesson file (`pack --with-audio` takes lesson lines only).
- **Pages**: one HTML file each, from file://, in the hub (`build_hub.py` plays `film*.html` and links
  `storyboard*.html`) and copied anywhere: the app's scripts inlined (`slk`, `schema`, `lesson`, `compare`, `kit`,
  `voice`, `film`, the film's components cut from `app/components.js`, `ui/film.js`), Readex embedded, data as
  `window.SLK_FILM_PAGE` (JSON with `<`, `>`, `&`, U+2028/9 escaped). About 500 KB.
- **In the app**: `SLK.screens.take` (a pasted or opened outline, narration or film file) and
  `SLK.screens.lessonButtons` (the lesson's *Film* or *Storyboard* button). Kept in `localStorage["slk-films"]`
  (not child data, not in backups); the player uses clips the device already keeps (`clip/<key>`, matched by text).
- **MP4** stays optional: `--mix F` writes the narration WAV on the film's timing (one rate, the clips', also for the
  silence of beats before the first clip), then
  `node tools/render_stream.mjs film.html --audio F --out out/` (the page has `__ready`, `__duration`, `__cues`,
  `__size` 1920 × 1080 and `__seek(t)`: the stage on top, the caption under it). A screen recording is enough to share.

### 8.8 As built (Stage 7: new components, generators, ctx history)

- **Language and reading**: `word_order` (tiles to a sentence; the end mark and the capital handled by the app),
  `transform` (base → result; ة/ه, ى/ي kept, hamza with `strict`; a slip of those letters, or an ordinary one-letter
  typo, gets one more try), `compare` (a two-column table), `copy_text` (trace one piece at a time → copy → first
  letters, with the article and the next letter for ال words → alone; ≤ 60 words, 8 lines; Quran text exact; the
  verdict after the adult's press-and-hold; a lower stage opened during the attempt makes it not alone),
  `read_aloud` (30-150 words; 44 px word buttons; a run under 10 s is not counted; saved by the adult's
  press-and-hold; score / max = words read right / words read; no Listen button), `label_image` (PNG/JPG/WebP/GIF
  next to the lesson, 600-1200 px), `chain`, `do_the_verb` (circle, underline, cross out, colour, extract, connect,
  number, in the teacher's first-person or imperative form, the sheet's form shown beside the app's; the right words
  told apart by their exact text, as `choice` does; a sentence keeps its own direction).
- **Generators** (the item holds settings, `sample.js` draws and computes): `column_arithmetic` (sub `method:
  "compensation"`, the book's الطَّرْحُ بِالإِضافَة with marks above and below; mul `by: 2` with the partial products as
  work rows), `place_value` (to 99 999; each box under its place name), `number_line`, `times_table`, `clock`,
  `money` (value-only coins; a row of pieces under each amount to make), `measure` (Latin unit symbols m, cm, kg, g,
  l, cl on Arabic pages too, as the Algerian book writes them, written left to right; the instruction follows the task).
- **ctx history**: `SLK.kit.variant(item, seed, env)` with `env = {lesson, events}` (§4): cloze fading and the
  copy_text stage read the child's answers there; `do_the_verb` reads its `from` item.
- **Tests**: `tests/s7_fixes.test.mjs`, `tests/test_app_check.py`, `tests/test_s7_fixes.py` pin the review's fixes;
  each component keeps its goldens and its own test file.
- **Still open**: a run on a real phone (touch, the device voice), and the card gate with a real cheap model (so far
  a model reading only the cards: `docs/TOKENS.md`).

### 8.9 As built (Stage 8: lesson summary, Download as PDF)

Code: `app/core/summary.js` (pure: data, HTML blocks, speech, CSS) · `app/ui/summary.js` (screen, PDF, Home card, the
static page's start) · `tools/slk_cmd_summary.py`; `SLK.native.print` (`app/ui/native.js`) and the plugin's `print`
(`SlkNativePlugin.java`). Tests: `tests/summary.test.mjs`, `tests/test_summary.py`, fixture
`tests/fixtures/lessons/31-skill-summary.json`; headless Chrome print-to-PDF outside the repo.

- **Skill `summary`** (optional, both loaders, ≤ 400 letters): 1-3 sentences the assistant may write; shown first.
- **The summary** «مُلَخَّصُ الدَّرْس» is built from the lesson only: the title, then per skill (lesson order) its
  name, book pages, `summary`, its `fact` items (front, back, example) and its `traps` as «اِنْتَبِهْ» / «اِنْتَبِهي»
  (the child's gender) / «اِنْتِباه» (none) lines. **Rule for the other items** (Stage 8 review): only texts with no
  gap (`…`, `...`, `__`, braces); per skill, every `sequence` (up to 5: an order the child learns, which the practice
  sheet asks for — the months, the holidays, the parts of the day) as one line of steps; then the first `classify`
  and `match` — at most 1 when the skill has fact items, 2 when it has none: a classify's groups with **3 examples**,
  a match's first **4 pairs**; the rest (up to 9) behind «المَزيد» on screen (`<details>`), never on paper. A skill
  with neither shows its teacher's words (else its first 3 instructions) as «التَّمْرين». A `summary` over 400
  letters (the loader refuses it, but `L.load` still returns the lesson) is cut at a word with «…», so no A4 page is
  ever cut; `slk.py summary` prints the lesson's problems first. A lesson with `reviewed_by_teacher` not true says so
  under its title («لَمْ يُراجِعْ مُعَلِّمٌ هذا الدَّرْسَ بَعْد…»). Book pages: each range in its own `<bdi dir="ltr">`,
  joined by «، » in Arabic. Colours come from the theme (6, by skill position), never the lesson.
- **Pluggable views** (Stage 11): the core names no component except `fact` (the facts list) and `callout` (the
  traps). It asks each item's component for its `summary.render` (§4); `sequence`, `classify` and `match` moved
  into `components/<name>/summary.js` + `summary.css` with the same HTML. Views of the other components: `compare`
  (the filled table, a broken row left out), `chain` (cards and arrows in the reading direction, the arrow word on
  each), `label_image` (`always`, one a skill, wide: the picture with every name on its spot, dot + leader line,
  by `SLK.kit.callouts`; the names alone when the picture is not here), `number_line` (the line with 3 ticks read,
  or for add / sub one worked jump and «370 + 30 = 400»), `transform` (the rule as a small table), and the `spare`
  ones `cloze` (the text filled in, the words marked), `truefalse` (only true sentences and corrections) and
  `word_order` (model sentences). Checked by `tests/summary_views.test.mjs` and every component's goldens. **The rule** per skill, in lesson order:
  first every view of an `always` component (up to its `max`; `sequence` 5), then the other components' views, one per
  component, at most 1 for a skill that has fact items, 2 for one that has none; a `spare` component's view (`cloze`,
  `truefalse`, `word_order`: a filled-in text says less than a table or a chain) only takes a place the others left,
  at most one a skill, and never when half of its words or more (light stems: Arabic «و»/«ال» in front, a tanween
  alif or ة at the end) are already in the skill's summary, facts or traps;
  the chosen views keep lesson order; a view that throws is left out and listed in `data.problems`. `place` and `size` order and group them (start views, facts, views, practise, end
  views, traps). **Traps**: when a `callout` component with a summary view is installed, ALL the skill's traps are ONE box
  drawn by it as `{id: "<skill>-traps", type: "callout", kind: "careful", title: «اِنْتَبِهْ/اِنْتَبِهي/اِنْتِباه», text:
  the traps joined by "\n"}` (a callout's text of several lines is a short list); else one «اِنْتَبِهْ» line each. A
  trap is written as the right fact against the mistake («…، لا …», "X, not Y"): the box shows it as a rule. **Top blocks**: every component with `"summary_top": true` draws `summary.top(d, ctx)` under the
  title, in name order (the lesson map), not for an empty summary. **The lesson map** is `diagram`'s `summary.top`:
  the title in the centre, each skill a branch (its number and colour), with up to 3 key words of at most 24 letters
  from what the lesson already says (`d.skills[k].items` = the skill's items: its fact terms that are not questions, a
  definition callout's title, its map diagram's branches, the names on a picture, its classify groups not named by
  what they are not, the left side of its pairs, the short right answers of its choices; never the title or the
  skill's name again; each key word kept whole on a line); none for a lesson with fewer than 2 skills, at most 8. `slk.py summary` loads `callout` (the traps) and every `summary_top` component for every lesson. `SLK.summary.styles()` = the core CSS + every
  component's `summaryCss`; `SLK.summary.view(item, opts)` = one item's placed view (the goldens);
  `SLK.summary.kinds()` = the components with a view. `data(lesson, {g, assetUrl})` decides which views show (with
  the page's picture addresses), `blocks` draws them again with the page's own ctx (screen or paper).
- **Book pictures** (Stage 11, §8.13): the `media` of a skill's items show beside the skill: a fact's above its term
  (42 mm), the others in a strip under the skill's name (at most 3, 30 mm on paper, 150 px on screen, `.sm-pics`
  `.sm-fig`, the `alt` as caption), each picture ONCE in the whole summary: the same image with crops overlapping by
  half or more (`SLK.kit.samePicture`, intersection over union >= 0.5) is one picture; an item whose component draws
  its own picture (`own_media`) has it first (reserved before anything is drawn), the others get "" from
  `ctx.picture` (a callout then shows its box alone, a second picture diagram its labels as a list); a view that drew
  its own returns `media: true`. A picture with no address (not on this device) is left out silently. The app's overlay and
  the PDF use `SLK.app.assetUrlFor(lesson)`, the static page its embedded pictures.
- **Blocks**: the header, then each skill as small blocks (its name with its first part, then each fact, view and
  line), so `SLK.paper.layout` packs the A4 pages and splits nothing silently (history: 2 pages, maths: 1).
- **In the app**: Lessons → «المُلَخَّص» (an overlay showing the PDF's own design as a web page: the paper's HTML,
  `screen: false`, every list whole, on one white sheet that flows with the window, class `sm-web`, no A4 pages; the
  summary file opened on a phone shows the same; 18-20 px type, a small Listen button at the end of each skill's name read by
  `SLK.play.deviceVoice`, numbers as words; no device voice → *Ask a grown-up to read it*) and «المُلَخَّصُ + وَرَقَة
  (PDF)» next to «وَرَقَةُ تَدْريب» (the sheet alone). Home: a quiet card *Read the summary first* for the first lesson
  never played whose summary was never opened (`localStorage["slk-summary-seen"]`, lesson ids, not in backups);
  *Later* hides it. Its minutes come from the words (`SLK.summary.minutes`: 60 words a minute), not a fixed claim.
- **Download as PDF** = `SLK.app.openSheet(lesson, "review", {seed: "pdf-<4>", before, job})`: the review sheet with a
  fresh seed (recorded like every printed sheet, so the marking card follows), laid out, then the summary's pages
  moved in front (empty pages dropped, every footer renumbered), the key on its own page; then `SLK.native.print(job)`.
  Every print of the app goes through `SLK.native.print`: the web calls `window.print()` with the title set to the job
  (the lesson's title + «- مُلَخَّصُ الدَّرْس», the PDF's name; `SLK.summary.jobName`); the Android app calls the plugin's `print({name})`
  (`WebView.createPrintDocumentAdapter` + `PrintManager.print`, A4), whose screen offers *Save as PDF*; an older app
  without it falls back to `window.print()`.
- **`slk.py summary <lesson> [-o F] [--seed S]`**: the same document as one static page (default
  `<lesson folder>/summary.html`, about 1 MB): app.css, Readex, Baloo and Scheherazade embedded, the app's scripts
  inlined (`core` slk, schema, lesson, evidence, compare, kit, scheduler, summary; the lesson's components;
  `ui` i18n, paper, summary), the lesson as `window.SLK_SUMMARY_PAGE` (escaped JSON), pictures next to the lesson
  embedded. It lays itself out when opened (`window.__slkSummary` = `{ready, pages, summaryPages, problems}`) and
  prints to PDF from any browser; no PDF library, no headless browser. Under 700 px wide (a file opened on a phone)
  the screen shows the summary reflowed like the app's overlay; Print still prints the A4 pages. Footers: the
  summary's name and title; the sheet's number «#<seed>». `slk.py pdf` is the same command.
- **The brand mark** (every printed page): `SLK.kit.brand()` (twin `slk_registry.brand`, cases in
  `tests/fixtures/brand/`) is the host of `app/config.js` `pages` (`studyloopkit.org`; `""` = no mark anywhere, a fork
  with its own site shows its host). `SLK.paper.marks()` puts it, in every page `newPage` makes (sheets, keys, the
  summary, the app's printed sheets), centred in the footer like a footnote (one line, the code cut with «…»; outside
  `.page-flow`, so the pages and breaks are the ones measured without it: `tests/test_brand.py`). Nothing is drawn
  over the content: no diagonal watermark (the owner's choice). The summary and film pages inline `app/config.js`; the summary's screen view and the unit's
  `index.html` (`slk.py make`) end with a small link to the site.
- **The sheet on paper** (Stage 8 review): a cloze written as a list of pairs (`a ← {b} · c ← {d} · …`) prints each
  pair on one line, the pair given filled in first as «مِثال:»; a cloze with `"bank": true` gets up to 2 answers of
  its printed blanks in the word box (alphabetical), so the last word is never free by elimination; Arabic points
  read «نُقْطَةٌ واحِدَة», «نُقْطَتان» (no digit with the dual).

### 8.10 As built (Stage 8: film looks and effects)

Code: `film/styles/<name>/`, `film/effects/<name>/` (one folder each, `film/README.md`), `tools/slk_filmkit.py`
(discovery, the module checks, the bundle `app/filmkit.js`), `app/core/filmstage.js` (pure: `SLK.film.compose`,
`fxRun`, helpers `SLK.film.fx`), the outline checks in `app/core/film.js` + `tools/slk_film.py` (parity:
`tests/fixtures/filmkit/`, `tests/test_filmkit.py`), `app/ui/film.js` (layers painted separately),
`tools/slk_cmd_film_gallery.py`. Tests: `tests/filmkit.test.mjs` (goldens, determinism, rest at p = 1, hostile
text, light mode, Arabic joins), `tests/test_filmkit.py`.

- **Outline**: optional `"style": "<look>"` and, per beat, `"effect": "<name>"` + `"params": {…}`; checked against the
  kit (`opts.kit`, else `SLK.filmkit`; Python: `film/`). An unknown name, a bad or unknown param, params without an
  effect: dropped, one warning each (`storyboard` and `video` print them); never a rejection. `"custom"` (creative
  mode, later) passes through with its params and the beat's `custom` object. `film()` and `plan()` carry them.
  `card outline` names the looks and effects in one line each (≤ 15 lines); `card effects` gives each one's params;
  `card --items <lesson file or id>` lists each item (id · type · skill · its words) for choosing a beat's items.
  More than half the beats (rounded up) with an effect → one warning (JS and Python), the effects kept.
- **Timing** (Stage 8 review): a beat's items share its time by their words (`SLK.film.split`: 4 + the words each
  shows), and an effect on a heading follows the same split. The storyboard's estimate uses the player's reading pace
  (`round(words / 2.2 + 1.5)`), and its copied lines give the assistant the words per beat it was estimated with.
  The last beat with no items is the **recap** (`beat.recap`, set by `plan` and `film`): one card per skill (its name
  and its summary, else its first fact), never the title card again.
- **Looks**: `clean` (the app's own, the default), `chalkboard`, `notebook`, `museum`. `style.json` (palette, fonts the
  app ships or system fonts, caption, frame), `style.css` (every selector `.fs-<name>…`; light-mode rules), optional
  `bg.js` (`bg(time, ctx)`: pure, quantised, still in light mode).
- **Effects**: `stamp`, `kashida`, `boxed`, `typewriter`, `chalk_write` (text), `push_in` (two-plane camera),
  `timeline_train` (RTL: right to left, the oldest car on the right), `spotlight`, `page_turn`. `effect.js`:
  `SLK.filmfx.<name>(p, params, ctx) -> {style, html, cls, bg}`, `p` from the beat's `t` through the effect's `window`.
  A text effect draws the title card's line, else the slide's `.sl-head` (else its first plain text), else
  `params.text` in a band above the board. Arabic words are never split (a whole word uncovered by a clip, or grapheme
  clusters); a kashida goes at a joint after the vowel marks, never inside lam-alef, never in the name of God (الله،
  لله: a word with no joint only gets the light). `boxed` draws only where its `params.word` is (no stroke on a
  beat's other item), clear of the word's vowel marks; `push_in` blurs and dims the background plane only (no
  vignette over the board); `timeline_train` takes an event's name from the beat's sequence when a label is only a
  year, keeps day and month together, and fades the board's own copy of the sequence.
- **Purity**: `slk_filmkit.impure` reads an `effect.js` / `bg.js` as tokens (`slk_creative.tokens`) and refuses the
  clock, chance, timers, the page and the network in any spelling (`Math["random"]`, `performance.now()`, a name
  built from strings in `[ ]`, `\u` escapes): effects run in the app's own page. Each module also carries
  `about_ar` and `about_fr`, which the gallery shows in its language (`about` stays the model's English line).
- **Frames**: four layers (`.fs-bg`, `.fs-board`, `.fs-band`, `.fs-over`) and the brand mark on top (`.fs-mark`:
  `SLK.kit.brand()`, small and muted at the bottom corner where the reading line ends, inside the slides' 44 px bottom
  margin, on every frame of every look: the player, film pages, `film-check` stills and MP4s; none when `pages` is
  `""`; the stills' report never counts its letters); the player rewrites only the layer whose
  HTML, style or class changed. Light mode (the same switch: median frame over 42 ms, `prefers-reduced-motion`,
  `?light=1`) turns a `heavy` effect into a fade of its rest (its start, for a transition) and stills the background.
  Measured in headless Chrome at 1280 × 720 on the example film: median frame 16.7 ms, about 1 ms of main-thread work
  per frame with every effect; light mode switches on under a 100× slower CPU.
- **Pages**: the storyboard and film pages inline `core/filmstage.js` and `app/filmkit.js` cut to the film's look and
  effects (Baloo embedded when the look names it); the storyboard shows each beat's effect as a chip. The app loads
  both (`sw.js` keeps them). `site/film.html` (`film-gallery`, rebuilt by the Pages workflow; `film-gallery --check` is a
  `slk.py ci` step) plays every module on `film/gallery/sample-{ar,fr}.lesson.json`; it works from file:// with no
  network.
- **The player** (Stage 8 review): the caption is always a band under the stage, never over it (a phone on its side
  and full screen included: there the bar stands at the side); the 1280 × 800 page fits without scrolling; Next or
  Play before the player is ready does nothing.
- **Question beats, stage and motion effects, sounds** (the owner's decisions of 2026-12-04, from the hand-made engine
  `arabic/lib`): effects `countdown_ring`, `your_turn`, `answer_reveal`, `star_reward` (effect.json `"auto":
  "question"`), `pause_card`, `wipe`, `part_banner`, `parts_map`, `ken_burns`, `walk_trail`, `heartbeat`, `counter`,
  `balance`; effect.json may carry `when` (a line for `card effects`) and `sfx` (its sound cues). A beat whose last
  part is a choice, true / false or cloze item is a **question beat** (`SLK.film.quizPlan`, twin `slk_film.quiz_plan`):
  after its narration the film holds 5 s (the slide stopped just before its answer, the countdown and the your-turn
  badge in the `.fs-quiz` layer over a board that makes room), then 2.2–2.8 s of answer (the slide's reveal,
  `answer_reveal`, a star into the counter that stays on every beat). Not a beat effect: never counted in the
  half-the-beats rule; `"quiz": false` in the script / outline (or `?quiz=0`) turns it off. The player, `--mix` and the
  MP4 use the same seconds. The badge and the pause card follow the child's gender when the player knows it (the
  app's settings; `?g=f|m` on a film page), else the kit's first person. `clean` has a `bg.js` (soft colour fields
  by subject, turned per part). Sounds: `app/core/filmsfx.js` + twin `tools/slk_sfx.py` (cues and samples, parity
  `tests/test_filmsfx.py`): synthesised whoosh, click, chime, shimmer, pop; at most 0.35 cues a second in any 10 s,
  1.2 s apart (a countdown counts once), 11 dB under the narration (clicks 18 dB); WebAudio in the page after the
  first Play, a mute button, none in light mode; `video --mix` mixes them (`--no-sfx`).

### 8.11 As built (Stage 8: creative film mode, opt-in)

Code: `app/core/creative.js` (pure: the static scan, the time guard, the frame's srcdoc, the message check,
`prepare`, the estimate) · `tools/slk_creative.py` (the same scan and estimate: `tests/fixtures/creative/`, parity in
`tests/test_creative.py`; reading scene files) · `app/ui/creative.js` (the frames, `SLK.film.custom`, the storyboard's
chips and panel) · `skills/study-loop/references/creative-film.md` (read only in creative mode). Tests:
`tests/creative.test.mjs`, `tests/test_creative.py`; the frames in headless Chrome (hostile scene, endless loops,
the dynamic checks).

- **Outline**: `"mode": "creative"` (the only mode; anything else dropped with a warning) lets a beat with
  `"effect": "custom"` have a scene written by hand. Without it, a custom beat plays its slide. Lesson items are
  unchanged: a scene adds to a beat, it never replaces the lesson's content.
- **A scene is a file**, `creative/<beat id>.html` next to the outline (or `custom.scene` names it): `<style>`, markup,
  one `<script>` defining `function scene(t, el, api)`. Chosen over code inside the outline's JSON because a model
  and a reviewer read and diff a real file (no escaped JS in a string), the outline stays short data, and the same
  file can later become `film/effects/<name>/`. `slk.py storyboard` / `video` read the files into the beats'
  `custom` object `{scene, html?, css?, js, data?}` (the inline form): that is what the pages, `film.json` and the
  app carry, since the app has no files to read (C1).
- **Never in the app's page**: each scene runs in `<iframe sandbox="allow-scripts">` (no `allow-same-origin`: an
  opaque origin, so no localStorage, IndexedDB or cookies of the app and no access to its DOM; no popups, top
  navigation or forms), `referrerpolicy="no-referrer"`, `srcdoc` with a CSP meta first: `default-src 'none';
  script-src 'nonce-…' 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;
  connect-src 'none'` and every other fetch directive `'none'`. The nonce (random per frame; `'unsafe-inline'` is only
  for browsers without nonces) also blocks inline event handlers and scripts a scene would add. `</script`, `</style`
  and `<!--` in the scene's text are escaped. Protocol: `{slk: "scene", n, check: 1}` / `{slk: "scene", n, seek: t}` →
  `{slk: "scene", n, k, ready: true, ms}` or `{…, error: code}`; the parent takes a message only from its own frame's
  window with origin `"null"`, only that shape, the `n` it waits for and the frame's own key `k` (random per frame,
  in the boot script, which removes itself before the scene's code runs), maps codes to its own words, and never
  shows or runs anything from it. The boot's listener is registered first, in the capture phase, and the checks use
  natives it kept before the scene ran.
- **Frame navigation** (Stage 8 review): a frame's own CSP cannot stop the frame from navigating itself (a meta
  refresh, `location`), so every page that holds scene frames sends `frame-src 'none'` (`app/index.html`, the
  storyboard and film pages, `site/film.html`): `srcdoc` frames still load, any navigation of them is blocked, and a
  frame that loads again is hidden until it passes the checks again (else its slide). `api.make` makes drawing
  elements only (no `a`, `meta`, `base`, `form`, `iframe`, media, `animate`…; `href` only `#…`).
- **The parent's yes** (Stage 8 review): in the app, a film or storyboard whose outline carries scene code runs no
  scene before the parent answers «أَعْرِضُ المَشاهِدَ الخاصَّة» / «الشَّرائِحُ العادِيَّةُ فَقَط» above it
  (`SLK.creative.prepare(…, {run: false})` → note `ask`; the answer is kept in `slk-films` for that scene code,
  `SLK.creative.fingerprint`): a film another app shares or one pasted in waits for it. The static pages `slk.py`
  writes on the parent's own computer run their scenes (still sandboxed, still under `frame-src 'none'`).
- **What the checks are**: quality checks against a model's mistakes, not a security boundary. A scene written to
  cheat them (computed member names reach `window`) still runs sandboxed, with no network and no navigation, and
  only after the parent's yes. Native code no guard can stop (a catastrophic regular expression) is cut at the root:
  regular expressions, `RegExp` and `\u` escapes in names are refused; a huge built-in call remains possible in a
  disguised scene (not yet closed; it runs only after the parent's yes).
- **Checks, in order**: (1) the static scan (JS in the page, the Python twin in `slk.py video`/`storyboard`): at most
  20 KB (html + css + js + data), `function scene(` at the top level, no forbidden name (network, storage, timers,
  `Date`/`performance`, `Math.random` — `api.rng(seed)` instead —, `eval`/`Function`/`import`, `window`, `document`,
  `top`, `parent`, `self`, `location`; members `.constructor`, `.ownerDocument`, `.defaultView`, `.cookie`…), loop
  bodies in braces, no `<script>`/`<iframe>`/`on…=`/`javascript:`/web address in strings, html or css, no `url()`
  other than `data:`, no regular expression or `RegExp`, no `\u` in names, no motion the browser's clock drives
  (`@keyframes`, `animation`, `transition`, `<animate>`, `<set>`, `.animate()`). The same in Python, with
  JavaScript's own `\s` and `trim` (no-break space, BOM). (2) The time guard: a call at the start of every loop and function body; past 150 ms in one
  seek it throws, and keeps throwing, so an endless loop (even inside try/catch, even at the top level) ends. This
  matters where the browser runs the sandboxed frame in the page's own process (Android); elsewhere the parent's
  timers also replace a frame that does not answer (3 s for the first check, 1.5 s a seek). (3) In the frame, before
  it is shown: t = 0, 0.3, 0.8, 0.3, 1, 1.4, 1 — the two 0.3 give the same DOM, 1 and 1.4 the same (still from
  t = 1), at most 1,500 elements, every visible text at t = 1 whole (no opacity between 0.02 and 0.98, no blur) and at
  least 22 px at 1280 × 720 (font size × its transform scale, SVG included), each render under 150 ms. A failure
  anywhere → `SLK.film.custom` gives nothing and the beat plays its normal slide for the rest of the film; the
  storyboard's chip says why in plain words (ar, fr, en). The frame also stops CSS motion and fails a scene that
  still animates by itself (`getAnimations`, SVG animation elements) as `moves_after_1`.
- **`slk.py scene-check <outline | page> [--frames DIR]`**: the page checks before the parent sees the film, in a
  Chrome, Edge or Chromium already installed (`SLK_CHROME`; nothing downloaded): each scene exactly as the app runs
  it, plus two warnings only this gives (words over words, words cut by the edge) and, with `--frames`, PNGs at
  t = 0, 0.5, 1 (640 × 360). `storyboard` / `video` say their scene line is the static check only and point to it.
- **On screen**: `SLK.film.custom` (the `compose` hook) gives the overlay a stable host `<div class="fc-host">` (so
  `paint` keeps the frame) and keeps the plain slide until the frame showed its first picture, then an empty
  board. After each paint the player calls `SLK.creativeUi.sync(stage, t)`; a frame gets the newest `t` once it
  answered the last one. `window.__seek` returns `SLK.creativeUi.settled()`, so the MP4 export waits for the frames.
  A frame moved in the DOM reloads; every load runs the checks again. Light mode reaches the scene as `api.light`.
- **Cost honesty**: the storyboard of a creative outline shows a panel: which beats get a scene, the cost in a
  parent's words («عَمَلٌ إِضافِيٌّ قَصيرٌ لِمُساعِدِكُم: نَحْوَ 1 د وَ25 ث (قُرابَةَ 3400 tokens)», at about 40 tokens a
  second), that each scene runs closed off, and two explicit answers «نَعَم، أَسْمَحُ بِها» / «لا، الشَّرائِحُ العادِيَّةُ
  تَكْفي» (44 px, `aria-pressed`); Approve waits for one. `estimate(n)` = 1,600 (the reference, read once) + 900 a
  scene, calibrated on the Stage 8 gates (a cold model wrote 3 scenes in about 1,350 tokens with one fix; the two
  hand-polished example scenes, about 1,700 each, are an upper bound). A beat whose scene is not written yet shows
  a card with its intent and «مَشْهَدٌ يَرْسُمُهُ مُساعِدُكُم», not an empty frame. The copied lines say `ALLOWED … only
  for b6, b7`, `NOT allowed. Write no scene` or `the parent has not answered yet`.
- **Data only in lessons and packs**: `pack check` (JS `SLK.pack.check` and Python, shared fixtures) refuses a
  `custom` object with `js`/`html`/`css` or a text holding `function scene(` (`scene_code`); `registry check` runs it
  on every shared lesson and refuses any file under `packs/` that is not a lesson, a picture or a voice clip. A
  creative film lives in its folder (scenes + `film.json` + pages) and in the app's `slk-films` on this device.
- **Example**: `examples/history-3ap-film/outline-creative.json` (b6: a map of the passage's places, from home to the
  school in the day and the library in the evening; b7: a clock turning one hour beside a dial of years from 1945
  to today, its ribbon oldest on the right), `creative/b6.html`, `creative/b7.html`, `storyboard-creative.html`,
  `film-creative.html`. A good scene becomes a community effect: `film/effects/<name>/` by pull request (film/README.md).

### 8.12 As built (Stage 9: the owner's loop)

The loop the product is built around, in the owner's order: lesson sources → the lesson film → a diagnostic test →
photos of the answers to the assistant → a film made for this child plus practice → and the loop goes on
(مصادر الدرس → فيديو الدرس → اختبار تشخيصي → تصوير الحلول إلى الذكاء الاصطناعي → فيديو مخصّص وتمارين تدريبية).
Stage 9 adds the missing pieces (the child's film, the loop walked in the app) and joins the existing ones.

Code: `app/core/exchange.js` · `tools/slk_exchange.py` (requests, the reply's `films`; fixtures
`tests/fixtures/exchange/`, the existing parity harness), `tools/slk_card*.py` (`card film_reply`),
`tools/slk_cmd_sync.py` (`sync check`), `app/ui/film.js` (films kept for the child), `app/ui/screens.js` (hooks),
`app/ui/loop.js` (new), `app/app.css` (the app's one stylesheet: a scoped `.loop-*` section). Tests:
`tests/loop.test.mjs`, `tests/exchange_films.test.mjs` + `tests/test_exchange_films.py` (fixtures
`tests/fixtures/exchange/films.json`, made by `make_films.py`), and the opt-in browser story
`SLK_BROWSER=1 node --test tests/loop_browser.test.mjs`.

- **Request `film`** (the lesson film): never derived. Home's new-lesson card adds it when the parent taps *Ask my
  assistant for the lesson film*: `{id, kind: "film", lesson, t}` through the store's `requests.add`. Text for the
  assistant (`requestLines`): ONE film for the whole lesson, 6–10 beats in teaching order covering every skill, in
  the reply's `films` with `"for": "lesson"`.
- **Request `focus_film`** (the film made for this child): DERIVED in `requests()` (the same need always gets the
  same id, like `reteach` / `items`), only when `opts.focusFilms !== false` (default true; the UI passes the
  parent's setting). For a lesson L: at least one skill of L is a gap with a wrong ALONE attempt, the newest such
  attempt is newer than the last `done` record of a focus_film for L, and no focus_film for L was done in the last
  7 days (the first one has no cooldown). Fields: `{kind: "focus_film", lesson, skills: [≤ 3 skill ids, newest
  wrong first], wrong: [≤ 6 variant ids of the wrong alone answers on those skills], beats: 5, derived: true}`.
  Text: a SHORT film (3–5 beats, narration ≤ 60 words a beat) only on those skills: start from what the child did
  (the wrong answers listed in the digest, never the child's name), show the right way with the lesson's own items
  (new practice items of the same reply may be used), name the trap, end with one encouraging line; in `films`
  with `"for": "child"` and `"request": "<request id>"`. With the setting off it is never asked; `digest()` lists
  it like the other requests. A stored focus_film is dropped when the setting is off or its skills are secure
  again, and while one is open no second one is derived for that lesson. A stored `film`, `focus_film`, `items` or
  `reteach` request of a lesson no longer on the device (removed) is dropped. The request line lists the wrong
  answers as item ids without the `#…` part (what a beat may show) and asks beat 1 to say kindly what was written.
  The `done` records are pruned to 30, but per lesson the newest one that closed a focus_film is kept (the week's
  wait and "already answered" rest on it). (`derived` is internal, as for the other
  kinds: it never goes into a sync file.) A film or focus_film request adds instruction 9 to the paste and the
  card `film_reply`, nothing else.
- Both kinds are in `OPEN_KINDS` (JS and Python), so they may be stored open requests.
- **Paste size**: the text grows only by the request lines and, when such a request exists, the card the assistant
  needs (`card film_reply`: a minimal valid reply with `"films": [...]`, the same text in `slk.py card film_reply`
  and in the paste). `card --for packs/dz/3ap/history/t1-d1/lesson.json` stays under 8,000 bytes. Measured in
  `docs/TOKENS.md` (Stage 9).
- **Reply `films`** (`kind: "sync"`, from the assistant): at most 2. A film = `{"slk": 1, "kind": "film", "for":
  "lesson" | "child", "request": "<request id, optional>", "outline": {…}, "narration": {…}}` (the §8.7 film file
  plus `for` and `request`). `plan()` checks each with `SLK.film.outline` and `SLK.film.narration` against the lesson
  AS IT WILL BE after this reply's lesson changes (new items of the same reply can be shown). The outline's lesson
  must be installed or in the same reply. `"for": "child"`: at most 6 beats; `"for": "lesson"`: at most 12; both
  refuse `"mode": "creative"` and `custom` beats here (creative films keep their own path and the parent's yes,
  §8.11). Accepted: `plan.films = [{lesson, for, request | null, skills: [the request's skills, or the skills of
  the beats' items], outline, narration}]`; refused: one fix line each (what to change). A film with `request`
  closes that request (a `done` record) only when accepted. Idempotent like the rest (`already: true`). As built:
  every beat must be narrated (else refused); a film with no `for` takes it from the request it names (else
  refused); an accepted film with NO `request` field closes the open request of its kind for that lesson, while one
  naming an answered or unknown id closes nothing (`request: null`); one film per request (a second one for the
  same request is refused); a film for the child is refused while the parent's setting is off, and so is a beat of
  it over 60 words (`SLK.film.words`); a beat item written as a variant id (`c9#hlra`) is read as its item (`c9`)
  when the lesson has it; an answer `{done: true}` with no film never closes a `film` or `focus_film` request.
- **`apply()`** returns the accepted films as `result.films` (same shape). The exchange stays pure and keeps no
  film. `line()` names it in the one-line summary (*+ a film made for your child* / *+ the lesson film*, ar/fr/en).
- **No phone needed**: `python3 slk.py sync check <reply.json> --app <app file .json|.slksync>` prints what applying
  would do (the plan, films included); exit 1 on a refused part.
- **Storage** (`app/ui/film.js`): `localStorage["slk-films"]` gets `child: {<lessonId>: [{id, t, skills, outline,
  narration, seen: false, request}]}`, newest first, 3 kept per lesson; lesson films also get `seen`. API:
  `SLK.filmUi.keepFilms(films)` (from `apply`), `childFilms(lessonId)`, `openChildFilm(lessonId, id)` (the existing
  player; marks it seen). A pasted bare film (`{"slk": 1, "kind": "film", …}`, a child film or a plain lesson film)
  goes through the exchange as a one-film reply (`screens.js` `filmReply`; `film.js` `take()` hands it there): it is
  checked like a reply's film, closes its request, adds nothing when pasted twice, and one handed over by another
  app is confirmed first (*Add it*, F3). A creative lesson film keeps its own path (§8.11). The lesson row
  (`lessonButtons`) gets *🎯 a film for your child* when one exists, and *🎬 Ask for the lesson film* when the
  lesson has no film (disabled *Film asked for* while that request is open; a lesson button may say `disabled`). Device only: not child data in a backup, not
  in a sync file, never in a shared pack.
- **Hooks** (`app/ui/screens.js`, documented in its header): `SLK.screens.applied` `[fn(result)]`, called after a
  reply is applied (the result of `SLK.exchange.apply`); `SLK.screens.settings` `[fn(api) -> node | null]`, rendered
  in Settings; every exchange call that derives requests (requests / send / make, and plan / apply) passes
  `focusFilms: SLK.loop ? SLK.loop.focusOn() : true` (Save a backup too). As built, a `SLK.screens.cards` hook may also return
  `{node, top?, id?}`: its own section, put as it is; `top: true` puts it above the main card (in hook order).
- **`app/ui/loop.js`** (classic script, its own ar/fr/en words, vowelled Arabic, Western digits; loaded before
  screens renders, registers its hooks at load; order in `app/index.html` and `app/sw.js` SHELL):
  - `SLK.loop.model(input) -> {lesson, step: 1..5, round, steps: [{key, state: "done" | "now" | "later"}], cards,
    hint, done}` (`hint`: the strip's line; `done`: every step ticked),
    PURE (no DOM, `now` passed in). Steps: `film` فيلم الدرس · `diagnostic` الاختبار التشخيصي · `marks` التصحيح ·
    `focus` فيلم خاصّ وتمارين · `review` المراجعة. `film` is done when the lesson film was watched or the parent
    chose later / no film; `diagnostic` when every skill of the lesson has at least one final attempt (the first
    check, scheduler reason `first_check`) or a `check` sheet of it was marked; `marks` when no sheet or photos of
    the lesson wait for marks; `focus` when the newest child film was watched (or the setting is off, or none was
    needed) AND a session ran after it; `review` = everything secure or retained waits for its next check. New
    wrong alone answers after `focus` was done: `round` + 1 and the step goes back to `focus`. The lesson shown is
    the one with the most recent activity (else the newest added). As built: `film` also counts as done once the
    diagnostic is done (the child went on; the loop never waits for a film nobody watched), then `skipped: true`
    (a grey dash on the strip that asks for the film); a `check` sheet counts for `diagnostic` once marked or
    photographed (one only opened for printing does not, and the new-lesson card stays); `round` = 1 + the focus
    passes (a watched child film followed by an app session; films watched before the same session are one pass)
    after which wrong alone answers came in a LATER session (answers < 30 min apart are one session), counted over
    the 3 kept films. The model also takes `open` (the exchange's requests now) and `sent`; the focus step's hint
    names a film only when one is coming: `focus_watch` · `focus_practice` (watched, no session yet) · `focus_send`
    (a focus_film is asked: a Send button in the strip) · `focus_wait` (sent: a Paste button) · `practice` (the
    setting off, or the week between two films). After the lesson film is watched, the new-lesson card becomes the
    next step (*Start the test*, *Print the test sheet*, no Later); while the film is asked, the card holds Send (or,
    once sent, Paste). A caption under the dots says the loop goes back to catch-up, until a first round is complete
    (`localStorage["slk.ui.loop.seenCaption"]`). The new-lesson card's *Later* is kept in `localStorage["slk.ui.loop"]`
    (`{skip: {lessonId: "later"}}`, device only). `loop.js` is loaded after `screens.js`, `film.js` and
    `summary.js`.
  - Home cards (`SLK.screens.cards`): the loop strip (5 steps, a tick when done, the current one highlighted,
    *round 2* when round > 1, readable at 360 px, RTL-correct); a new-lesson card (no attempt yet): *Watch the
    lesson film* (one exists, unseen) or *Ask my assistant for the lesson film* (adds the `film` request, the
    existing Send card follows), *Read the summary*, *Print the diagnostic sheet* (`SLK.app.openSheet(lessonId,
    "check")`), *Later*; summary.js's own "read the summary first" card yields to it when `SLK.loop` is present; a
    child-film card when an unseen one exists («فيلْمٌ خاصٌّ بِطِفْلِكُم» / « Un film pour votre enfant » / *A film
    made for your child*, the skills in plain words, Watch, then the normal Start). Nothing else new.
  - The first session's main card (reason `first_check`) says it is the diagnostic test (`why_first`, ar/fr/en).
  - Settings (through `SLK.screens.settings`): «أَفْلامٌ خاصَّةٌ بِطِفْلِكُم بَعْدَ التَّصْحيح» on/off, default on,
    `localStorage["slk.ui.focusFilms"]` (`"off"` = off); `SLK.loop.focusOn()`.
  - `SLK.screens.applied`: saves `result.films` with `SLK.filmUi.keepFilms`; Home then shows the child-film card.
  - Style: the app's own variables and classes, a short scoped `.loop-*` section in `app/app.css`; buttons ≥ 44 px.
  - A pasted bare child film (`{"kind": "film", "for": "child"}`) goes through the exchange (see Storage); the answer
    screen then offers *🎯 Watch the film made for your child* first and today's practice second (the same for a
    lesson film: *🎬 Watch the lesson film*).
  - The diagnostic test as the child and the parent see it: the main card says *The diagnostic test* / *Start the
    diagnostic test* (reason `first_check`); the session opens on one line («it only looks at what you already
    know», `play.run` `opts.intro`) and ends with no score (*The test is done ✓*, Home first); the printed `check`
    sheet says what it is under the title, has no total, and its parent page says there is no grade.
- **The assistant's side**: `skills/study-loop/SKILL.md` A.2, three lines (short: cheap models fill these): point at
  `card film_reply`, 3–5 beats, never the child's name, the digest's wrong answers, new items with NEW ids.

### 8.13 As built (Stage 10: auto mode — the whole pack from the book photos, book pictures with a crop box)

The parent sends photos and gets the complete pack with no questions about options. The assistant writes the content
(the lesson and one film script); `slk.py make` does the mechanical rest. Code: `tools/slk_media.py`,
`tools/slk_cmd_make.py`, `tools/slk_cmd_film.py`, `tools/slk_cmd_film_check.py`, `tools/slk_cmd_sheet.py`,
`tools/slk_chromium.py`; `SLK.lesson.media` (`app/core/lesson.js`) / `media()` (`tools/slk_lesson.py`),
`SLK.kit.picture` (`app/core/kit.js`), `SLK.film.parts` / `split` / `picSlide` (`app/core/film.js`) and `beat_media`
(`tools/slk_film.py`). Tests: `tests/media.test.mjs` (golden `tests/fixtures/media/picture.golden.json`),
`tests/test_auto_pack.py`, fixtures `tests/fixtures/lessons/32-media-crop.json` and `tests/fixtures/film/09-outline-media.json`
(both twins, compared case by case).

- **Book pictures**: an item's `media` (§4) and a film beat's `media` (one object or a list of up to 3) are
  `{image, crop?, alt?, size?}`. `image`: a path from the lesson's folder (`sources/p21.jpg`; a beat's must be a safe
  relative path: no `..`, no drive, no address). `crop`: `[x, y, w, h]` in **percent** of the photo (left, top, width,
  height; the assistant reads them off the photo it sees); none = the whole photo. Rules (both loaders, the same
  messages): four numbers 0-100, w and h ≥ 5, x + w and y + h ≤ 100; repairs: `src` read as `image`, `{x, y, w, h}`
  as a list, `"12%"` as 12, a box up to 2 past an edge cut at it, a `size` that is not `[W, H]` dropped; a crop in
  pixels (a value over 100) is refused with the conversion in its fix. A bad crop rejects its item or beat.
  `size`: `[W, H]` px, written by `make` / `film` from the file's header (PNG, GIF, JPEG with its EXIF turn, WebP),
  never by hand.
- **Drawing** (`SLK.kit.picture(media, url, {box | maxH, cls})`, pure, inline styles only): a box with the cropped
  part's own proportions (`size` × crop), the photo inside it at `100/w` × `100/h` of the box, moved by `−x/w`,
  `−y/h`; in a pixel box (the film) or `width:min(100%, maxH × ratio)` (sheets 50 mm, summary 42 mm, the app 38vh).
  No `size`: the whole photo (`object-fit: contain`). No address: "" (the callers show `alt` in words). The play screen,
  the paper shell (`.p-media-crop`), the summary (a fact's picture above its term, `.sm-pic`) and the film use it.
- **Film**: a beat's parts are its own pictures, then each item with its own picture just before it, each picture once
  (`SLK.film.parts`); `split` shares the beat's time between them: when the narration has ONE SENTENCE PER PART
  (`SLK.film.sentences`, twin `sentences()` in `tools/slk_film.py`, fixture `tests/fixtures/film/21-sentences.json`)
  part k starts with sentence k, at its share of the letters (`sentenceCuts`, the pace of the captions and the voice);
  else a picture weighs 12, an item 4 + its words. `frame`, the effects and the contact sheet follow the same cuts.
  The card asks for one sentence per part, pictures first; `film-check` warns (`sync`) otherwise. A picture part (`picSlide`) is the photo as a print
  with a slow push-in (pure of t) and its `alt` under it; without an address, `alt` in a card. A beat with a picture is
  never the title card, and a last beat with a picture is not the recap. Film pages carry `pictures`
  (`{path: address relative to the page}`), so `film.html` plays from file:// while the unit folder stays together;
  the app passes `SLK.app.assetUrlFor(lesson)`. `lesson_for_page` now keeps the skills (names, summaries) and each
  skill's first fact, so the closing recap draws on the film page (before, it fell back to the title card).
- **Film script** (`card script`, `slk.py film <film-script.json> [--lesson F] [-o DIR] [--no-voice]`):
  `{slk, kind: "script", lesson, title?, style?, beats: [{id, items, media?, text, intent?, effect?, params?}]}` = the
  outline and the narration together, no storyboard. It is split into both (an intent made from the text's first 14
  words when missing), read by the same readers, and written as `film.json` + `film.html` beside it (`--no-storyboard`
  rules: every beat narrated). Voice, never asked: a key in `KIT/.env` (only there: a key exported in the shell for
  another project is never spent; `doctor` reads it the same way) records the narration (the read-aloud clips,
  `assets/audio/`), within about 60 s (the rest: the device voice, and the next `make` goes on from the clips made);
  none, `--no-voice` or a failed request: the device voice. The voice's progress lines go through `make`'s own output
  (`--json` stays one object). A beat the outline reader refuses (a bad crop or path) is reported once, never again
  as "not a beat of the outline". Storyboard, looks,
  MP4 and creative mode stay available on request (§8.7, §8.10, §8.11). A script named `focus-script.json` (after a
  test: a film for the child on the skills to fix, 3-5 beats) gives `focus.json` + `focus.html`; `make` builds and
  checks it too (`no_picture` does not apply to it), the unit page links it and the app keeps it as the child's film.
- **The player never shows an empty entrance**: before the first Play, and on a beat stepped to while paused (its time
  0), a beat stands at the end of its first part (`restT`: t = 1 for one part). Cold runs had shown captions over
  empty stages and a sorting scene with empty boxes: the first instant of every entrance, drawn while paused.
- **`slk.py film-check <film.json | folder> [--json] [--frames DIR] [--no-frames] [--auto]`**: FAIL (exit 1) on `empty` (a beat
  that shows nothing: no item, no picture, not the opening title nor the closing recap, no effect text),
  `item_missing`, `rejected`, `picture_missing`, `picture_big` (> 8 MB or 6000 px), `no_text`, `caption_long`
  (> 40 s at the reading pace), `no_picture` (the folder's `sources/` holds photos but the film shows none),
  `broken_picture` / `blank` (from the page itself, below), `not_drawn` (a browser ran but the page wrote no report,
  or none for a beat; a browser that itself could not run, i.e. a non-zero exit code or a time-out, is the warning
  `no_stills` with its exit code and last stderr line, never a FAIL of a film that is fine), `no_crop` with `--auto` (`make` runs it so: a `sources/` photo shown whole, with no crop box,
  is a page of text and small pictures; a warning otherwise); warnings: `digits` (a number the voice cannot say as
  words), `long_film` (> 4 min), `big_crop` (a crop over 80% of a portrait page), `sync` (a beat of several parts
  whose narration has not one sentence per part). Each finding: `{beat, rule, level: fail|warn, note, fix}`. With a Chromium browser it
  photographs the page: `frames/sheet.png` (every part of every beat at rest, with the caption's first words: the film
  page's `?sheet=1`, which also writes a report of each still's letters, pictures and pictures that did not load into
  `#fu-sheet-report` with each part's time `at`, read with `--dump-dom`) and one still per part at 1920 x 1080 as the
  MP4 export draws it (`?still=<beat id|number>[&at=0..1]`): `frames/<beat>.png` for a beat of one part,
  `frames/<beat>-<n>.png` for part n of a beat with several (the picture, then its item); stills of an earlier run
  are removed first. The skill says: never call the film ready before film-check passes and `sheet.png` was looked
  at (a still only to check a picture or a doubt).
- **Printables**: `slk.py pdf|summary <lesson> --pdf` prints the summary page to `summary.pdf`; `slk.py sheet <lesson>
  [--recipe check|review] [--seed S] [--pdf]` writes the sheet alone (`check.html`: the diagnostic test, one question
  per skill, the scheduler's `check` recipe; `sheet.html`: review) with its key, and `--pdf` prints `check.pdf` (the
  child's pages, `?part=sheet`) and `check-key.pdf` (the parent's guide and key, `?part=key`; the pages are numbered
  again). The summary page's data has `mode` ("summary" | "sheet") and `recipe`. PDFs come from a browser already on
  the computer (`tools/slk_chromium.py`: `$SLK_CHROME`, then Chrome, Edge, Chromium, Brave in the usual places, then
  PATH; headless, a throw-away profile, `--use-mock-keychain` (a changed HOME made each start wait ~10 s on the macOS
  keychain), no background traffic or name lookups, a time budget that stops the whole process group); none: the
  `.html` pages, which print from any browser. Pictures up to 8 MB are embedded. A sheet whose child's pages would end
  with a page holding little (one question alone) is poured again with tighter spacing (`.page.p-tight`), kept only
  when that saves a page. A true/false item never draws a true sentence that is the correction of a drawn false one.
- **The unit folder** `subjects/<subject>/<unit>/`: `sources/` (the photos), `lesson.json` and `film-script.json`
  (the assistant's), then made: `film.json`, `film.html`, `assets/audio/`, `frames/`, `summary.html|pdf`,
  `check.html|pdf`, `check-key.pdf`, `index.html` («the kit of this lesson»: open the app, watch the film, print the
  summary, print the test, the key; no script, light and dark) and `state.json` `{slk, kind: "unit", subject, unit,
  lesson, lesson_id, stage: sources|incomplete|pack, parts: {lesson, film, pdf, index}, files, app, voice,
  check_seed, app_port, opened, updated}` so a new session knows where the unit stands (`make` reuses the app
  already serving the subject: this unit's `app_port`, then its sibling units', then 8765 — one server per subject). Under the app's link the page
  says, in the lesson's language, what to do if it does not open (the server stopped): tell the assistant "open
  Study Loop".
- **`slk.py make <unit> [--photos FILE|DIR …] [--no-voice] [--no-pdf] [--no-frames] [--no-serve] [--no-open] [--open]
  [--port N] [--json]`**: the unit is always `subjects/<subject>/<unit>` (`<subject>/<unit>` is read as that; any other
  folder is refused with a `fix:` before a photo is copied: elsewhere it would be neither git-ignored nor listed). It copies the photos into `sources/` (names in lower case, `.heic` → `.jpg` with `sips` on macOS, the same
  file never twice) and lists their sizes; without `lesson.json` it stops there (`stage: sources`, a `NEXT:` line).
  Else: `check` → sizes → film → film-check (+ stills) → printables → the app (`serve subjects/<subject>` started
  detached when nothing serving that folder, or `subjects/`, lists the lesson; the port of the earlier run first,
  then 8765, a port any other program holds: a free one; its log in `subjects/<subject>/.serve.log`) → `index.html`
  + `state.json` → opens `index.html` (once: a run again after a fix does not open a new tab; `--open` does). A unit
  or lesson problem (unit, photos, check, sizes, pictures) stops at once; a film problem (film, film-check,
  focus-film) never costs the rest: the printables, the app and `index.html` (without the film's row) are still made,
  a `READY (the rest of the pack): …` line lists them, then `PACK NOT OK: <step>` (`parts.film: fail`); a browser that
  cannot print gives the `.html` pages that print (`parts.pdf: html-only`, the browser's own words in the line).
  Never `PACK OK` with exit 1; the last line on success is `PACK OK <unit>/index.html`. A server is reused only when
  its `/api/lessons` `root_id` (a hash of the folder it serves, never the path) is this subject folder or `subjects/`,
  so two kits with the same unit names never share an app. The lesson is read with the same
  forgiving reader as `check` (a BOM, trailing commas). A relative `subjects/…` path is read from the kit folder
  wherever make runs. With the voice and the PDFs it can take a few minutes: the skill tells the agent to allow 10.
- **The app**: `/api/lessons` gives a `lesson.json`'s `film` and `focus` (the `film.json` / `focus.json` beside it)
  and `/api/film?path=` serves film files only (`film.json`, `focus.json`, `*.film.json`); the folder list keeps them
  (`SLK.filmUi.keepFilms`, `for: "lesson"` / `"child"`), so the lesson's row gets its *Film* and *A film made for your
  child* buttons, and both players draw the book pictures through `/api/asset` (`SLK.app.assetUrlFor`).

### 8.14 As built (Stage 11: the library — a folder of all the child's materials → a plan → the packs)

The parent puts every book PDF, activity book, exam photo and the teacher's lesson list in one folder (any layout,
folder names in ar/fr/en) and names it. The assistant digests it, LOOKS, writes the plan, then makes one auto-mode
pack per lesson (8.13) fed from the library. Python 3.9 stdlib only; nothing is installed or downloaded.

- **Files** (`KIT/library/`, git-ignored `/library/`, private: it names the parent's files and shows their pages):
  `library.json` (written only by `digest`), `plan.json` (written by the assistant), `sheets/<source>-NN.jpg`
  (contact sheets), `look/` (readable pages of the last `--look`, emptied each time). The parent's files are never
  copied by digest; `library.json` holds the folder and each file's path inside it.
- **`slk.py digest <folder> [--force] [--json]`** (`tools/slk_cmd_digest.py`, `tools/slk_library.py`): walks the folder
  (hidden files, `__MACOSX`, `node_modules` and the kit itself left out — a folder holding the kit never digests its
  own sheets; anything but PDF and photos listed as `skipped` with why; a disk, a home folder or its Downloads,
  Desktop, Documents… are refused, and the walk stops at 2,000 files, 80 PDFs or 4 GB: `DIGEST NOT OK` with a `fix:`
  "one folder with only the child's materials"), SHA-1 of every file
  (identical files: the plainest name is kept, `x (1).jpg` is a duplicate), classification by names (the top-most
  folder naming a subject wins, then the file name: `SUBJECT_WORDS`, Arabic normalised without vowel marks, alef and
  ta marbuta forms; kind from the file name, then the nearest folder: activity book, teacher's list, exams, book; a
  PDF is a book by default; a loose photo is `photos` with a hint "the teacher's list?"). Each PDF is a source; the
  photos of one folder with one subject and kind are one source whose pages are the photos (1…n, natural name
  order). Kind and subject words go through the same normalisation as the names (ئ → ي: «قائمة» is a teacher's
  list), with French and English plurals (Évaluations, Contrôles, Compositions, Quizzes, Worksheets → exams). The
  same photo sent again (a 16 x 16 difference hash of cell MEANS — PDFKit's smooth downscale, or the pixels averaged
  with PyMuPDF — ≤ 16 of 256 bits apart, within one source) is a `near` duplicate; 17–28 bits are listed in `similar`
  and kept (often the same exam another year; two exams that differ only in a header line can fall under 16: a known
  limit of a 256-bit hash, both outcomes harmless). Source ids `<subject>-<book|activity|exams|list|photos>[-2]` are
  STICKY: a source keeps the id of the previous `library.json` (a PDF by path, or by content when renamed or moved;
  photos by folder, subject and kind) while it fits its subject and kind, so a book added later never takes an id
  the plan uses. Contact sheets: at most 20 PDF pages (5 columns of 300 x 400 px cells) or 12 photos (4 columns of
  375 x 500) per picture, the pages spread evenly over the sheets (81 pages: 5 sheets of 16–17), each cell with a
  big white-on-black page number (the number to use in the plan) and the title `<source> · pages a-b of n`.
  Incremental: a file whose size and mtime did not change is not hashed again; a source whose files and layout did
  not change keeps its sheets; sheets of sources that are gone are removed. Another folder: the same books moved or
  renamed keep the library and the plan (half of the old books' SHA-1s found); a different folder replaces the
  library and sets the old plan aside as `library/plan.old.json` (a `note:` says so; the revision page is removed). The real 117 MB test folder (5 PDFs, 210 photos): 9.5 s, again 0.5 s.
  Last line `DIGEST OK <n> sources, <s> subjects -> …library.json (<t>s)`, after one line per source and a `NEXT:`.
  No picture tool at all: still `DIGEST OK`, with `fix:` lines (no sheets; pages that are not scans).
- **`slk.py digest --look <source>:<pages>`** (at most 6): readable page pictures (1600 px) in `library/look/`, to read a
  table of contents or a lesson's first page.
- **PDF pages as pictures** (`tools/slk_pdf.py`): a small stdlib PDF reader (objects, object streams with PNG
  predictors, xref streams by scanning, the page tree with inherited resources, content streams with `q/Q/cm`,
  form drawings followed 3 levels, watermark artifacts `BDC /Artifact <</Subtype /Watermark>>` ignored). A page is
  *scanned* when it draws ONE upright DCTDecode picture over ≥ 80 % of the page (pictures under 8 % — a logo — are
  ignored) with no visible text and at most 4 painted paths: that JPEG is copied as it is. Renderers, first found:
  `pdfkit` (macOS PDFKit through `osascript -l JavaScript tools/slk_pdfkit.js`, built in, offscreen: render, scale,
  hash, contact sheet), `fitz` (PyMuPDF, when already installed), `pdftoppm` (when present), else `chromium` (a
  Chrome/Edge already there puts together pages made ONLY of plain JPEG pictures — a scan, a scan cut in strips,
  turned by its matrix or the page's /Rotate: `slk_pdf.layouts` gives each picture's matrix, `page_html` places
  them as `<img>` with CSS `matrix()`, the browser photographs the page as JPEG), else `jpeg` (single-JPEG scans
  only). The parsed PDF is kept between calls (two documents), so a book is read once per run. Contact sheets:
  `pdfkit`, else `fitz`, else a Chromium (an HTML grid photographed as JPEG; PDF cells from those layouts, or
  pdftoppm when present; a page drawn as text and shapes shows "?" and digest's `fix:` line counts them), else none.
  A sheet one backend cannot make is tried with the next (`_compose_all`; `library.json` `backend.sheets_made_by`);
  sheets still missing leave `DIGEST OK …; n contact sheet(s) missing` with a `fix:` that goes on with `--look`
  (never "run it again" for a refused write), and the next digest makes only the missing sheets. Every picture the
  macOS helper writes goes to `<name>.part` beside it, then a rename (NOT `writeToFile:atomically:YES`, whose
  temporary file in a system folder an assistant's sandbox refuses; `tests/test_library.py` SandboxTest runs digest
  and `--look` under `sandbox-exec` with writes allowed in one folder only). `SLK_PDF_BACKENDS=a,b` limits the backends (tests). `doctor` shows the
  row `pdf` (`ok` with a renderer, a `note` with scans only; never a problem).
- **`plan.json`** (`slk.py card plan`): `{slk, kind: "plan", lang (ar|fr|en), exam_date?, teacher?: {source:
  "<photo source>:<n>" (the id digest printed, e.g. "photos:1"), notes (in lang)}, subjects: [{id, books, on_list?:
  false, exam_formats: {component: 0–5}, lessons: [{unit, title, pages: ["<source>:<a-b>"…] or [], on_exam,
  requirements: ["مكتوبة"…]}]}], order?: ["<subject>/<unit>"…]}`. Page numbers are the contact sheets' (the PDF's
  pages, from 1), not the numbers printed in the book (a lesson's skill `pages` are the printed ones). `on_exam`:
  true (default), false (known not examined) or null = not known — the default for a subject with `"on_list": false`
  (the teacher's list does not name it): revised after the listed lessons, never labelled "not on the exam". A
  listed lesson missing from these books (another edition) has `"pages": []` (a warning) or exam photos' pages.
- **`slk.py plan check | next | status [--json]`** (`tools/slk_cmd_plan.py`): `check` validates against `library.json`
  (subject ids known, ASCII units unique per subject, pages parse and exist, sources exist, exam formats are question
  types of the kit with weights 0–5, `order` names lessons once, `exam_date` YYYY-MM-DD, `lang`, the teacher's
  photo exists, no page 0, every library subject with a book has lessons — one the teacher's list leaves out gets
  `"on_list": false`, never nothing), one `fix:` per problem — a malformed plan (a list where a text is due, a number for
  `pages` or `lessons`) gives fix lines, never a traceback, and `lessons_in_order` skips what it cannot read, so
  `make` never fails on a plan being written; warnings (no exam formats, a lesson over 12 pages or of 1 book page,
  a lesson with no pages); last line `PLAN OK <s> subjects, <l>
  lessons (<e> on the exam)` or `PLAN NOT OK: <n> problem(s)`. `next` names the next lesson (§8.15: one being made
  first, then the exam's lessons in order, then the rest) with its `make … --pages` command, or `PLAN DONE`;
  `status` lists `ready | making | to do` (`slk_library.lesson_status`).
- **`slk.py make <unit> --pages <source>:<pages> …`**: the page pictures into `sources/` as `<source>-pNNN.jpg`
  (photos keep their kind; a HEIC or a photo over 2400 px is scaled with PDFKit), then the pack as in 8.13;
  `state.json` keeps `pages`. Without `--pages` and with no picture in `sources/`, a unit listed in the plan gets the
  plan's pages (a `note:` line). A wrong source or page stops at once: `PACK NOT OK: pages` with `fix:` lines.
- **Exam formats on the diagnostic test**: `slk_cmd_summary.exam_weights(lesson)` reads the plan's `exam_formats` for
  a lesson in `KIT/subjects/<subject>/…`; the check page carries them (`SLK_SUMMARY_PAGE.weights`) and
  `SLK.scheduler.sheet(…, {recipe: "check", weights})` takes each skill's question type by `(times on the sheet + 1)
  / weight` (a type the exams do not use weighs 0.5; weight 0 only when a skill has no other type), so the exam's
  formats come first and in proportion. The summary's
  practice sheet and the app's sessions are unchanged. `make` names the formats in its printables line.


### 8.15 As built (Stage 11: the flow — the router's folder path, lesson after lesson, the revision page)

- **Router** (`skills/study-loop/SKILL.md`, still ≤ 5,600 bytes): one FIRST MATCH row, before the answered-test row
  (a folder of exams is not the child's test) and the book-photos row: "a folder of books (PDF) and exams; "continue"
  and `KIT/library/plan.json`" → `references/folder.md`. The description names "a folder of books and exams" and
  "continue the revision". A few photos stay part B.
- **`references/folder.md`** (the steps a cheap model follows): `digest` (timeout 600000) → `card plan`, LOOK at the
  first contact sheet of each book, `digest --look` on its table of contents, the exams, the loose photos (the
  teacher's list) → `plan.json` → `plan check` until `PLAN OK` → for each lesson `plan next` → `make subjects/<s>/<u>`
  (the plan's pages into `sources/`) → part B from 2 (the subject's `exam_formats` first; a requirement «مكتوبة» = a
  written answer: `copy_text` or `passage`) → `make` until `PACK OK`, LOOK at the frames → ONE progress line, then the
  next lesson with no question; stop on the parent's word or `PLAN DONE`. A new conversation ("continue") starts at
  `plan next`.
- **Continuation state** is only the plan + each unit's `state.json` (`slk_library.lesson_status`): `plan next`
  (`slk_revision.next_lesson`) takes a lesson being made first (a conversation that stopped half-way finishes it),
  then the exam's lessons in order, then the rest (lessons whose `on_exam` is not known come there); it prints
  `n/m ready`; a lesson with no pages gets no `--pages` and a line "write it from the teacher's list, the exams and
  the curriculum". `make`'s `NEXT:` line names the cards (`card --lesson`, `card script`) and the full `slk.py` path.
- **The revision page** `KIT/library/index.html` (`tools/slk_revision.py`): static (no script, opens from the file
  system, every text escaped), in the plan's `lang` (ar RTL / fr / en): a kicker and title, `n of m lessons ready`
  with a bar, the exam date (kept LTR inside Arabic: `<bdi>`) and how far it is (Arabic counts: غدًا، بعد يومين، 3-10
  أيام، 11+ يومًا) or, unknown, one line saying the parent can tell the assistant the date, the next lesson and the
  two after it in the work order (it goes from subject to subject while the page groups by subject), «open the
  app» (the newest unit's app address in `state.json`), "what the teacher asked for" (`plan.teacher.notes`, each in
  `<bdi>` so the bullet stays on the page's side), then each subject (plan order, `done/total`) with its lessons
  (plan order; the lessons not started after the first one fold into a `<details>` "n more lessons to do"):
  status (✓ ready, ◐ being made, ○ to do), the title, each requirement as a chip, "not on the exam" (only
  `on_exam: false`), and for a ready
  lesson the links of its `state.json` `files` (film, summary, test, answers) plus the unit's `index.html`, relative
  (`../subjects/<s>/<u>/…`; a file name with `..` or `/` at the start is dropped). The lesson just made is marked
  "new". The studyloopkit.org mark at the foot (`slk_registry.brand`). The parent's folder is never shown.
- **Who writes it**: `plan check` when the plan is OK (a line before `PLAN OK`), `plan page [--no-open]` (writes and
  opens), and `make` for a unit the plan lists (the unit's kit = the folder above `subjects/`): after copying the pages
  (status "being made") and after `PACK OK`, when it opens the revision page in place of the unit's page (once per
  pack, as before) and prints `READY revision page: …` and `PLAN n/m ready; NEXT subjects/<s>/<u> «title»` (or
  `PLAN DONE n/m ready …`) before the last line `PACK OK`. `res["revision"]` holds its path.
- **source-curator** is folded in: its description says it is used only when the router or the older mastery-tutor
  round sends there and that a folder goes through `slk.py digest`; its body points to `references/folder.md`.
  `tools/ingest_sources.py` (the older round's page pictures and figure crops) draws pages with the kit's reader
  first (`slk_pdf.render`: scanned JPEGs, PDFKit, PyMuPDF, pdftoppm), then its older backends.
- **Docs**: one line in each language in `docs/ASSISTANT.md` (step 3 and the useful sentences), `docs/PARENTS.md`
  (the loop's step 1), README's quick start and SETUP.md step 4 ("put all the books and exams in one folder and tell
  your assistant where it is"); `slk.py guides` regenerates the pages.
- **Cold-agent eval**: `run_eval.py --scenario folder --folder DIR` copies the folder into the test home
  (`<test>/home/<its name>`) and the parent's first message names it (`harness.FOLDER_MSG1`); `grade.py` adds
  `digest`, `plan` (`plan check` OK, the 4 subjects), `revision_page` and takes the first plan lesson as the unit.
  Models one at a time (sonnet, then haiku); after grading only `grade.json`,
  `revision.png` and one contact sheet are kept. The `--smoke` run digests a one-page drawn PDF and `--look`s it
  inside the sandbox (`digest_ok`, `look_ok`, `sheets_made_by`). The run's cost is the session's last
  `total_cost_usd` (resumed turns report the running total). Tests: `tests/test_revision.py`, `tests/test_flow.py`
  (harness, no assistant started).

### 8.16 As built (Stage 11: plan from the exams, list first, from the book, local conventions)

The test runs on a real revision folder planned from the books' tables of contents (Arabic got two reading texts
while the exams test grammar); hand-made revisions planned from the exams did better. The owner's decisions
`plan-from-exams`, `list-first`, `no-photo-ask`, `from-the-book`, `grade-gaps`, `short-final`, `conventions`.

- **What the exams assess** (`plan.json` per subject, `slk_library.check_exams`): `"exams": {sources?: [exam source
  ids], topics: [{id (a-z0-9-), title, skills: [abilities the questions test], formats: [kit question types],
  weight?: 1-3, seen?: ["<exams>:<n>"…]}], note?}`; each lesson names `"exam_topics": [ids]`. `plan check`: a
  subject whose library has exam sources (`kind: "exams"`, `exam_sources`) and no `exams` is a problem (fix: LOOK
  at them, write the topics; not real exams: `topics: []` with a `note`); a topic no lesson names is a problem; an
  unknown topic id, format, weight or exam page is a problem; a lesson naming no topic in a subject with topics is a
  warning. A subject with no exams has no `exams`, no problem and no warning (planned from the book's content, which
  is normal); "no exam formats" warns only when the subject has exams and no topics. The `PLAN OK` line adds
  `every exam topic prepared (n)`. With no `exam_formats`, `plan_weights` takes them from the topics
  (`topic_weights`: each topic's formats count its weight, the most used = 3). A lesson's pages may come from several
  places (`"arabic-book:30,45-46"`, several specs): `parse_pages` and `make --pages` take both.
- **Aims**: `lesson_aims(plan, subject, unit)` / `aims_lines` print, under `plan next`'s NEXT line and under `make`'s
  NEXT line for a unit made from library pages, each topic with its skills and formats ("aim the lesson's skills
  and question types at it"). `card --lesson`: one skill per thing the exams test, the book pages, no general
  knowledge (the card stays ≤ 1,400 bytes and `card --for` of the history lesson under 8,000).
- **List first** (`slk_revision.plan_step`, plan field `"scope"`): a lesson being made first, then the lessons on the
  teacher's list (`on_exam: true`) in order; when they are all ready and others remain, `plan next` prints `ASK …`
  (one short question for the parent, with how to record the answer) and `--json` `{"ask": true, "left": n}`;
  `make`'s progress line says ASK; the revision page says the assistant will ask. The parent's own word skips the
  question: `"scope": "all"` (everything), `"list"` (the teacher's list only: then `PLAN DONE … n other lesson(s) left
  out`), `["history", "arabic/plurals"]` (only those, listed ones first). No lesson on the list: everything, no
  question. `plan check` validates `scope`.
- **No photo asks**: `card plan`, `references/folder.md` (intro and step 3), `plan next` and `make`'s NEXT line
  (the pages are the book's own: never ask the parent for photos of them) and the router's B.1 ("never for photos
  in a folder").
- **From the book** (`slk_library.library_pages` / `page_refs`): a unit whose `state.json` `pages` name a book or
  activity book of the library must give every skill its items use a `"pages"` (the numbers printed on the book's
  pages; the existing skill field). `slk.py check` lists each missing one as a warning (exit unchanged); `make` stops
  after the check with `PACK NOT OK: book pages`. Exam photos only, photos given with `--photos` or no state: not
  checked.
- **Grader** (`tests/agent_eval/grade.py`): `no_photo_ask` (folder scenario: no sentence asks for photos of pages,
  exams or the list, `PHOTO_ASKS` in en/fr/ar; a sentence about the child's answered test is fine), `book_pages` (every
  library unit passes `page_refs`), `short_final` (the last turn's final text after its last tool call: at most
  `FINAL_MAX_WORDS` = 120 words and `FINAL_MAX_LINES` = 12 lines, no code block, no table; the router's B.6 and
  folder.md step 5 say "at most 120 words").
- **Local conventions** (`conventions/`, one folder: `default.json`, `dz.json`, `fr.json`, `conventions.js`,
  `README.md` with how a country adds its file): `timeline_dir` (rtl | ltr | reading), `digits`, `column_sums`,
  `division`, `grid`, `decimal_mark`, and a `lang` part per language (Algeria's French lessons run left to right).
  Twins with one merge (default ← country ← `lang`[lang]): `SLK.conventions` (`resolve`, `countryOf`, `forLesson`,
  `timelineDir`; `slk.py bundle` writes `SLK.conventions.data` = every file + the curricula's countries into
  `app/components.js`, then the loader) and `tools/slk_conventions.py` (`data`, `resolve`, `country_of`,
  `for_lesson`, `timeline_dir`, `lines`). The country: the lesson's curriculum profile's `country`, else its
  `country`, else its id's first part when a file exists; else the neutral default. `SLK.kit.ctx({lesson | country
  | conventions})` puts the result in `ctx.conventions` (play, film and summary pass the lesson). The `sequence`
  time line (paper arrow and line, play places, film slide bar) asks `SLK.conventions.timelineDir(ctx)` and adds a
  `dir` only when it differs from the reading direction, so every golden is unchanged. `card --for` adds one
  `conventions (<country>): …` line only for what differs from the usual ways. Shared cases:
  `tests/fixtures/conventions/cases.json` (`tests/conventions.test.mjs`, `tests/test_conventions.py`).
- Tests: `tests/test_plan_exams.py`, `tests/test_conventions.py`, `tests/conventions.test.mjs`.

### 8.17 As built (Stage 11: the subject's papers — mock exam, writing sheet, subject summary; the Qur'an text)

- **One page each, the summary page's way** (`tools/slk_papers.py`, `app/ui/papers.js`): fonts, `app.css`, the app's
  scripts (only the components the page uses: `slk_film.used_types`, which also counts the types of the questions an
  item holds in a list, `source_doc`) and `window.SLK_PAPERS_PAGE = {kind: exam | writing | subject, …}`, laid out by
  the paper shell (`SLK.paper.layout`: fixed A4 pages, the brand mark only in the footer). `?part=sheet|key` keeps one
  part; empty pages are dropped and renumbered. `--pdf` prints with a Chromium already on the computer.
- **`slk.py exam <subject> [--seed S] [--pdf] [-o F] [--json]`**: a mock exam in the real exam's format, from the
  subject's ready lessons (`subjects/<s>/<u>/lesson.json`, the plan's order, `on_exam: false` left out) and their
  OWN items, no new writing: `pick` takes every lesson in turn, the kind with the highest weight the exam has used
  the least (seeded, deterministic). Weights: the plan's subject `"exam": {"formats": {kind: 0-5}, "minutes",
  "points", "exercises", "level"}` (optional, written by the planning step), else `"exam_formats"`, else defaults
  (45 minutes, 10 points, 3-6 exercises; read-aloud and copying only from the exam file). The optional exam file
  `subjects/<s>/exam.json` (`card exam`: 1-3 items, the parts the lessons do not hold: `source_doc`, `order_write`,
  `read_aloud` with oral questions) is checked like a lesson (schemas, the app's checks, the Qur'an rule); its items
  come last. The sheet: a header box (subject, level, title, name, the time limit «المُدَّة: 45 دَقيقَة», the mark
  `/10`), «التَّمْرينُ n» with its marks (`SLK.papers.marks`: each item's sheet points in proportion, in halves,
  summing exactly to the total), each exercise its component's `paper.render`; the adult's pages: how to give it, the
  marking scheme and the key. Writes `subjects/<s>/exam.html`, `exam.pdf`, `exam-key.pdf`.
- **`slk.py writing <lesson> [--pdf]`** and `make`: the teacher's «مكتوبة» (plan `requirements` or a skill's
  `teacher_wording` matching مكتوب/كتابة/écrit/written: `wants_writing`) → `writing.html`/`.pdf` beside the lesson,
  `state.json` `files.writing`, a row on the unit's page and a link on the revision page. Its items
  (`writing_items`): quran items as task `write` (≤ 10 verses each), a `copy_text` whose text holds bundled verses
  becomes those verses from the verified text (its typed letters are never printed), other texts and `trace_write`
  items as they are, else the lesson's definitions (`fact` back, cut into lines of about 40 letters at spaces), else
  its skills' summaries.
- **`slk.py summary --subject <s> [--pdf]`**: `subjects/<s>/subject-summary.html`: ONE dense page from the lessons'
  own summary data (`SLK.summary.data`, `SLK.summary.view`): a colour box per lesson (two columns), per skill an icon,
  its summary, its facts as a table, its first view, its first trap; the type shrinks from 10 to 6.5 pt until it fits
  one page.
- **The revision page** links, under each subject's name, its mock exam, the exam's key and the subject summary when
  they exist (`slk_papers.subject_files`), and a lesson's writing sheet.
- **New components**: `quran`, `trace_write`, `source_doc` (a document, text or picture, then 1-6 questions of the
  kit's kinds), `order_write` (put in order, then write a paragraph); `read_aloud` takes optional oral `questions`.
- **The Qur'an text** (`components/quran/data.js`, generated once by `python3 tools/slk_quran.py build`): the Tanzil
  Project's Uthmani text 1.1 (tanzil.net, CC BY 3.0, verbatim with its notice; pause marks, sajdah, superscript alef,
  small tanween signs) for al-Fatiha and Juz' 'Amma (78-114, 571 verses). Every verse was compared with
  alquran.cloud's `quran-uthmani` character for character (7 differ only in encoding: a byte-order mark, the ۞ sign,
  hamza on a tatweel; reported, not changed) and with api.quran.com's `text_uthmani` on the letters' skeleton; a
  mismatch writes nothing. A `quran` item names `surah`, `from`, `to` and `task` (`recite` · `complete` · `write`);
  the component fills in the verses, shows Tanzil's basmala at the start of verse 1 as a heading, keeps the verse
  numbers in the lesson's digits and never a digit inside a verse; `listen: false` (the device never reads a verse);
  `reciter` is the films' later recitation hook. **The rule** (`C.lint` + `slk_quran.lint`, fixtures
  `tests/fixtures/quran/`): `SLK.kit.check` runs every component's optional `lint(item, lesson)` on every item (a
  generic hook), and `slk.py check` runs the Python twin first: verses typed into another kind (a run of bundled
  verses of 12+ letters, compared on the skeleton: no vowel marks, alef/hamza forms, final ya, spaces, so the common
  and the Uthmani spelling meet; the basmala and «الحَمْدُ لِلّٰهِ رَبِّ العالَمينَ» alone are a dhikr, not looked
  for), a `copy_text` with `quran: true`, or a book picture whose `alt` names a surah or verse are refused with the
  quran item to write. A verse outside the bundle cannot be detected.
- Tests: `tests/quran.test.mjs`, `tests/test_quran.py`, `tests/papers.test.mjs`, `tests/test_papers.py`, the
  components' goldens.

### 8.18 As built (Stage 11: the film's host — avatars as modules)

The owner's decision: a host like his hand-made films' هُدى (`arabic/lib/nq.py` `huda()`: talks during the narration,
cheers on right answers and the recap), made "like avatars where people can add theirs", as the other modules.
Code: `film/avatars/<name>/` (one folder each), `tools/slk_avatars.py` (the contract's checks, the pictures as CSS
classes, the choice, the mouth levels, the card, the starter), `tools/slk_cmd_avatar.py` (`slk.py avatar new <name> |
list | check`), `app/core/filmhost.js` (pure: `SLK.film.hostPick`, `hostBeat`, `hostFrame`, `hostApply`), the
`.fs-host` layer in `SLK.film.compose` (`filmstage.js`: after the quiz layer, `opts.host`), `app/ui/film.js` (the
player, the contact sheet, Settings). Tests: `tests/avatars.test.mjs` (goldens, determinism, the host never on the
board, mirrored, light mode, compose), `tests/test_avatars.py` (folder checks, the starter draws in Node, the choice's
parity on `tests/fixtures/avatars/pick.json`, the mouth levels, pages), outline parity `tests/fixtures/filmkit/08-09`.

- **An avatar** (`film/README.md` "A host"): `avatar.json` (`AVATAR_SCHEMA`: labels, licence {name, credit, url?},
  `drawing: true`, `size`, `anchor`, `faces`, `poses` idle · talk 2-4 · cheer · point, blink? · wave?) and one SVG or
  PNG per frame (transparent, PNG exactly `size`, SVG without scripts, events or links; 200 KB a picture, 600 KB in
  all). `bundle` puts `SLK.filmkit.avatars[name]` and `SLK.filmAvatars[name].css` (a class `.av-<name>-<pose>-<k>` per
  frame holding a `data:` URL) in `app/filmkit.js`; a film page carries only its host. The default `finch` is drawn
  in code (SVG, MIT); not هُدى, not a copy of any character.
- **Choosing** (`hostPick`, twin `slk_avatars.pick`): the parent's choice on the device (Settings → the films' host:
  Auto · each avatar · None, `localStorage["slk-film-host"]`; `?host=` on a film page), then the film's `"host"`
  (script / outline: a name, `none` or `auto`; an unknown name dropped with a warning), then the kit's
  (`app/config.js` `filmHost`, default `"auto"`); `none` stops; `auto`, nothing or a name the kit lacks asks the
  next; in the end **auto = `finch`, and no host in maths** (the owner found characters everywhere overwhelming
  there). So the default film has the host on (outside maths): the owner's films have one, and the attention
  lessons are met by the layer's rules below rather than by leaving it out. Avatars are not private.
- **The layer** (`hostFrame`, pure of the beat's seconds): the end of the reading line (left in Arabic, right in
  French), 20 px from the edge, feet 26 px above the foot (over the brand mark's line), drawn under the board (the
  back plane); the board makes room (`.fs-host-room`: scaled toward its reading-start top corner to 1 − (w + 46) /
  1280, never under 0.82; the room is released while the countdown ring takes its own), so the host never covers the
  board's content. Height 124 px on a beat, 200 on the title, 150 on the recap, 136 at "your turn" (lifted above the
  ring, pointing at the board); the first beat enters with a hop, the last waves (2 s before the end) and hops out.
  Still while the board explains: only the mouth moves while the voice speaks (`talk`: [0.3, 0.3 + clip] with a
  recorded clip, whose levels `slk_avatars.envelope` writes into the page's clips as `env`, one digit 0-3 per 80 ms;
  the device voice: the narration's time and sentences; captions only: never); blinks at seeded moments; points at a
  book picture while it comes in; cheers on the star (the reveal) and at the recap's start. Off for a beat
  (`hostBeat`) with a hand-made scene, a stage effect other than push_in (it then blurs with the background),
  ken_burns and part_banner, or a dense board (compare, source_doc, passage, classify, match, times_table,
  column_arithmetic, or an item showing 45 words or more). Not an effect: never counted in the half-the-beats rule.
  Light mode: the idle pose, no motion. Stills (`film-check`'s sheet) show it at rest; MP4s draw it like the player.
- **Since §8.22** an avatar is a character: `persona` in `avatar.json` (required), optional `point` / `think` /
  `wave` poses, WebP pictures; at "your turn" the host thinks when it has the pose, and the badge says its words.

### 8.19 As built (Stage 11: teach, then ask — the film's teaching order, the child's gender, the rule table)

The kit's films had become a list of tasks («أَضَعُ عَلامَةً… / أُكْمِلُ الجُمْلَةَ… / تَذَكَّرْ: …», the rule last);
the owner's hand-made films (`arabic/lib/hist1build.py`, `evalprep2.py`) teach every station as book pictures → the
rule in the book's words → an easy trick → practice. The owner's decisions `teach-then-ask`, `gender`, `trick-trap`,
`picture-hygiene`, `religious-rules` (film side), `auto-pick`, `look-per-subject`, `old-compiler`, `voice-check`.
Code: `tools/slk_filmauto.py` (Python only: make decides, film-check checks; the page reads film.json),
`tools/slk_cmd_film.py`, `tools/slk_cmd_film_check.py`, `SLK.film.gendered` (`app/core/film.js`, twin
`slk_film.gendered`, fixture `tests/fixtures/film/22-gender.json`), `SLK.filmUi.edgeCut` (`app/ui/film.js`),
`hushed` (`app/core/filmsfx.js` + `tools/slk_sfx.py`, fixture `tests/fixtures/filmsfx/04-hushed.json`). Tests:
`tests/test_teach.py`, `tests/teach.test.mjs`.

- **Teach, then ask** (`card script`): each skill is a station: ONE explain beat (the book's picture, the rule as a
  `callout` kind `remember` in the book's or teacher's words, one example said by the voice, one `callout` kind
  `trick`) before its practice beats; the voice teaches (the rule, an example, why), the screen shows the task.
  `film-check` FAILS `ask_first` (the first item of a skill the film shows is a question — any component whose
  `answer` is not `none`, other than `fact` and `quran` — with no callout, diagram, fact or quran item of that skill
  shown before it; once per skill) and `instructions` (more than half of the narration's sentences between the title
  and the recap, at least 3, are a task verb of ≤ 8 words — the components' own `verb`s and a list per language — or
  an item's prompt); warns `teach_parts` (an explain beat without the book's picture or a trick). A focus film only
  warns. The router's B.2 asks per skill a rule and a trick callout.
- **Easy-trick and watch-out cards**: `callout` kinds `trick` (yellow, a key, «حيلَةٌ سَهْلَة» / « Le truc facile » /
  "Easy trick") and `careful` (now pink: the watch-out card; a skill's `traps` print as it). Both draw in the film
  (the slide), the app and the summary (a trick sits with the rule under the skill's name, careful at its end).
- **Gender**: film text may say a word TO the child in both forms, `{girl|boy|unknown}` (the third: the first person
  or a neutral word; without it a child the kit does not know hears the boy's form and `film` warns). `make` / `film`
  resolve every form of the narration, the effects' texts and the title with `child.json` (`{"gender": "f"|"m"}`, no
  name) found going up from the unit to `subjects/`; the script keeps both forms; the page data carries `gender`, so
  the labels (your-turn badge, pause card, the careful callout's «اِنْتَبِهي») follow it without `?g=`. The player
  resolves any form left in a film made outside make with the gender it knows. The assistant writes
  `subjects/child.json` when the app's paste says girl or boy (`references/sync.md`). `film-check` warns `gender` on
  a direct word to a boy or a girl that is not this child's (تَذَكَّرْ، اِنْتَبِهي، أَحْسَنْتَ, دَوْرُكِ…).
- **The rule table** (`auto_pick`, when the script names no effect; never on a question beat, at most half the
  beats): `parts_map` on the title of a long film (3+ parts, 8+ beats); `part_banner` (the part's name and its book
  page) on a part's first beat (2+ parts; a part with no pages: `wipe` / `page_turn`); `timeline_train` on a
  sequence; `heartbeat` (the beat's rate when it says one) and `walk_trail` (hop, fly, crawl, walk) once each where
  the narration speaks of the pulse or of moving; `stamp` on the recap («أَحْسَنْتِ!» / «أَحْسَنْتَ!» / «مُمْتاز!»,
  « Bravo ! »); `ken_burns` on a beat that shows only a book picture; `highlight` on a rule callout's title. `counter`,
  `balance`, `kashida`, `boxed`, `push_in` stay the assistant's choice (`card effects` prints the table). **Look per
  subject** (no `style` in the script): history `museum`, arabic `notebook`, math `chalkboard`, others `clean`.
  `make` prints `Look …; effects picked by the rule table: …`.
- **Picture hygiene**: the film page's sheet (`?sheet=1`) measures each picture part's crop on the whole photo
  (`edgeCut`, a canvas, `--allow-file-access-from-files`): along each edge, strokes that cross it (ink within 3 px on
  both sides), in bands 4-12 px inside and outside: ink, mid tones, paper (a high percentile of the crop). Text cut
  on paper = 4+ short crossings, cover 3-35 %, ≥ 60 % paper and ≤ 20 % mid tones on both sides → `cut_text` FAIL;
  weaker → `cut_text_maybe` (warning); a crop inside a photograph or a coloured drawing (mid tones) or at the photo's
  border is never called a cut (checked on the 29 crops of a real test kit: the سورة التكاثر, adhan and arkan crops
  that cut lines are found, no photo crop fails). Pages that carry a website's mark: `plan.json` `"marks":
  [{"pages": "<source>:<a>-<b>", "where": top|bottom|left|right|across}]` (`plan check` validates; `card plan`);
  a crop of such a page (`sources/<source>-pNNN.jpg`) reaching that side (outer 12 %) warns `marked_page` (no OCR in
  the kit: nothing is guessed from the pixels).
- **Religious rules (film)**: `quran_picture` FAIL (a picture whose `alt` names a surah or verse, or any book picture
  on a beat that shows a quran item: the verses only through the quran component's verified text), `quran_typed`
  FAIL (bundled verses typed into the narration or an effect's text), `sacred_picture` FAIL (an `alt` naming the
  Prophet ﷺ, a prophet or an angel, unless it names a place: المسجد النبوي; an effect icon 👼 😇). No sound effect
  under a recitation or the adhan: a beat that shows a quran item, carries a recitation or speaks of the adhan is
  `hushed` (no cue at all, the page and `video --mix`); the films have no music. **Recitation hook**: a beat showing a
  quran item (task recite) plays `assets/recitation/<surah>-<from>-<to>.wav` (the unit's, else the kit's) when
  `credits.json` beside it gives its credit (`{"102-1-8.wav": "<reciter> — <source>, <licence>"}`); the caption shows
  «🎧 <credit>»; none bundled; no credit: not played, one warning.
- **The older compiler retired** (`old-compiler`): `tools/build_video.py` (`video_plan.json` -> a Prezi-canvas page,
  never used by `make`) only prints what replaces it and exits 2. Its blocks live on as film modules: compass_intro
  -> title + `parts_map`; cards_zoom_tour -> book pictures + `ken_burns` / `push_in`, `stamp`; highlight_extract ->
  the new `highlight` (up to 3 words swept by coloured markers, each with its question tag); kashida_compare ->
  `kashida`, `balance`; timeline_train -> `timeline_train`; flip_quiz -> the question flow; finale_medal -> recap +
  `stamp`, the star counter. `tools/motion.js` and `tools/fx/` stay for hand-made films (`skills/explainer-video`).
  Test: `tests/test_old_compiler.py`.
- **Voice check** (`voice-check`; `tools/slk_voicecheck.py`, called by `slk_cmd_video.make_voice` after the
  recording, so `make`, `film` and `video --make-voice`): each recorded narration clip is transcribed with the same
  key (one `generateContent` of a text model, `MODELS`, up to 5 clips inline, "verbatim, numbers as digits", a JSON
  list back) and compared with its line: every number (digits, or its words on either side), names (a capitalised
  word inside a French / English sentence) and words on a skeleton (no vowel marks, one alef, ة→ه, ى→ي; lower case
  without accents), with spelling noise (similarity ≥ 0.75), glued clitics and one dropped short word tolerated. A
  failing line is recorded again once, checked again, then kept and reported (`voice check b3: said 15 for 50;
  dropped: …`); never a failure of the film. Results per clip key in `assets/audio/checks.json` (a clip is
  transcribed once). The checks share the voice's time budget; a 429 stops them ("not checked (quota)"), the next
  make goes on. Tests: `tests/test_voice_check.py` (network mocked).
- **Small fix**: the mock exam's footer names the subject in the sheet's language (`LB.SUBJECTS`), never its id.

### 8.20 As built (Stage 11: the review film — one per subject, from its lesson films; the end of a subject)

The owner's decision `review-film`, modelled on his hand-made review films (`arabic/rev-history-1`, builder
`arabic/lib/hist1build.py` `chapters()`: open, map, per station + quiz, exam, pause, key, recap, outro; 10-18 min),
and the lead's addition (the end of a subject). Code: `tools/slk_review.py`, `tools/slk_cmd_review.py`; engine:
the beat key `quiz` (`app/core/film.js`, `app/core/filmstage.js`, twin `tools/slk_film.py`), `slk_cmd_film.build`'s
`page_extra`, chapter marks (`app/ui/film.js`), `parts_map`'s `title` param. Tests: `tests/test_review.py`,
`tests/review.test.mjs`, parity fixtures `tests/fixtures/filmkit/10-beat-quiz.json` and `tests/fixtures/filmsfx/05-beat-quiz.json`.

- **`slk.py review <subject> [--intro TEXT] [--outro TEXT] [--no-voice] [--no-frames] [--json]`**: no writing by a
  model. The subject's READY lessons with a `film.json` (`state.json` stage pack; `slk_papers.subject_lessons`: the
  plan's order, `on_exam: false` left out, the lessons on the exam first) become the parts, in this order:
  `open` (the title; `parts_map` part 0 with the lessons' titles and the heading «خَريطَةُ المُراجَعَة»; the intro
  line names the parts) → per lesson k its film's beats without the title and the recap: every explain beat (a
  rule, trick, fact, diagram or Qur'an item, or a book picture alone) and at most 2 practice beats (on skills its
  kept beats taught before; one per skill first, the question-flow kinds first), at most 6 beats a part (fewer when
  60 beats would be passed), the first with `part_banner` «k · title» and its pages; the lesson film's own
  `parts_map`, `part_banner`, `wipe`, `page_turn`, `stamp` dropped, its other effects kept while the film stays
  within "effects on half the beats" (lesser ones dropped first); its narration word for word → the mock exam: the
  exercises of `subjects/<s>/exam.html` (`slk.py exam` makes it when missing, so paper and film agree; the exam
  file's own items stay on paper), one beat each, `"quiz": "ask"`, the first with `part_banner` «اِخْتِبارٌ
  تَجْريبِيّ» → `pause` (`pause_card`, «… on the mock exam sheet»; the player stops) → the key: each exercise
  again, `"quiz": false` (its slide plays to the answer), `part_banner` «أَخْطَأْتُ؟ أَعودُ إِلى الجُزْءِ k» with
  that part's pages → `recap` (one line per part: its name and its rule, the first remember/definition callout its
  film shows, else the lesson's first skill summary or teacher's wording; the narration says the rules within 70
  words; `stamp`). A lesson whose film teaches nothing before it asks is left out with a note. Fixed sentences per
  language (`WORDS`: ar first person, fr, en); Arabic exercise numbers as ordinals.
- **Files** (`subjects/<s>/review/`): `review-lesson.json` (kind lesson; one skill `P<k>` per part, named by the
  lesson's title with its pages and rule as summary; the items as `p<k>-<id>` with their pictures and `from`
  renamed; not `lesson.json` nor `*.lesson.json`, so neither the app, `exam` nor the plan count it as a lesson),
  `review-script.json`, `film.json` (+ `chapters`, `review: {subject, parts: [{n, unit, title, lesson, beats,
  explain, practice, pages}]}`), `film.html` (+ `chapters`), `sources/<unit>-<photo>` and `assets/audio/` (hard
  links, a copy where links fail: no space; the pictures of an earlier run that are no longer shown removed),
  `frames/` and `youtube-chapters.txt` (`m:ss title`, `h:mm:ss` past an hour).
- **The same text, the same clip**: before recording, every clip a lesson film already has for a line the review
  says again (`slk_voice.clip_key` of the spoken text, any voice) is linked into `review/assets/audio/`; the voice
  then records only the new lines (intro, exam, pause, key, recap), within `make`'s budget, with the key in `KIT/.env`.
- **Chapters**: open, each part (`k. title`), its practice (`k. تَدَرُّب: title`), the mock exam, the pause, the key,
  the recap, timed as the page plays them (`slk_cmd_video.beat_seconds` with the clips and the question flow); a
  chapter under 10 s (YouTube's minimum) is merged: a minor one (practice, pause) into the one before it, a major one
  takes the minor one after it, else joins the one before (a short opening: the next chapter starts at 0:00). The
  page draws a mark on the progress bar where each starts (its title on hover).
- **The beat key `quiz`** (both readers; any other value dropped with a warning): `false` = no question flow on this
  beat; `"ask"` = a mock exam's question: the item drawn as its paper view without the key (`paperSlide(…, noKey)`,
  bigger for a short item: `.sl-paper-ask`, `-l`, `-xl`), then the thinking time (countdown, your-turn badge) and no
  answer, no star, no chime (`quizPlan` `{reveal: 0, mode: "ask"}`, any item kind; twins `quiz_plan`,
  `filmsfx.cues` / `slk_sfx`). The film page now carries every component's paper CSS (the paper view is a slide).
  `MAX_BEATS` 40 → 60 (both twins). The recap slide shows up to 8 skills (compact past 5).
- **film-check on a review film** (`film.json` has `review`): its lesson is `review-lesson.json` beside it; the
  `instructions` rule reads only the parts' beats (the exam and the key say the tasks by design); `long_film` warns
  past 20 minutes. Everything else as a lesson film; `review` runs it with stills and the strict crop rule. Last line
  `REVIEW OK <film.html>` or `REVIEW NOT OK: …`; it refreshes the revision page.
- **The end of a subject** (`slk_review.due` / `due_lines`): a planned subject whose lessons on the teacher's list
  (else all not known to be off the exam) are all ready gets, each when missing or older than its newest lesson's
  `state.json`: `exam <s> --pdf`, `summary --subject <s> --pdf`, `review <s>` (also after a new exam: the film asks
  the paper's exercises). `make` (a plan's unit) and `plan next` print them as `END OF SUBJECT <s> (<step>): python3
  <KIT>/slk.py …` before the next lesson; `plan next --json` has `end_of_subject`; `references/folder.md` step 4
  runs them with no question; the grader's `end_of_subject` (folder scenario) checks `due` is empty.
- **The revision page** links the review film first under the subject's name (🎬, `slk_papers.subject_files`
  `review`).

### 8.21 As built (Stage 11: word-timed films and layouts — "films are very monotone")

The owner's words: the kit's films were "very monotone, not creative like the videos I have showed to you". His
hand-made films (`arabic/lib/nq.py`, `hist1build.py`) reveal every card, arrow and word when the host says it
(`T(line, word)`), vary each station's layout and keep the camera moving; the kit revealed a beat's parts at fixed
shares, so the board sat still for 15-20 s, and nearly every beat was the same centred card. Nothing new is written by
a model: the timing comes from the voice, the layout from the rule table.
Code: `tools/slk_filmsay.py` (Python only: a clip's word map), `app/core/filmsay.js` (the estimate, twin of
`slk_filmsay.estimate`; the cues, key words, steps, captions), `film/layouts/<name>/` (modules, bundled into
`app/filmkit.js` as `SLK.filmLayouts`), the layout engine in `app/core/filmstage.js` (`boardHtml`, `layoutHtml`),
`tools/slk_filmauto.py auto_layout`, the player and contact sheet (`app/ui/film.js`), the host's explain role
(`app/core/filmhost.js`). Tests: `tests/filmsay.test.mjs`, `tests/test_filmsay.py` (a synthetic WAV with known
pauses), parity fixture `tests/fixtures/filmsay/estimate.json`, the layouts' goldens.

- **The word map.** `make` / `film` / `video` analyse each recorded clip once (`slk_avatars.page_clips(clips, texts)`
  -> `clips[id].say = {n, w: [s0, e0, …], how: pauses | letters}`, the clip's seconds, 2 decimals): 10 ms levels,
  silence under 6 % of the loud level, pauses of 0.1 s or more inside the speech; the text's phrase ends (after `. ! ?
  ؟ … :` strong, `، , ; ؛` weak) matched to pauses by a dynamic programme (cost: letters × ln(rate / mean rate)² per
  phrase, 2.5 / 0.8 for a phrase end the voice runs through, a reward for a long pause at a phrase end); the words of a
  phrase spread by weight (letters, 3.5 a digit) over its speaking time, breaths left out. The page: a clip with a map
  of as many words as the beat's text uses it (`SLK.film.sayBeat`, 0.3 s lead), else the estimate over the clip; the
  device voice: the estimate over its time, moved by its `onboundary` word events (`sayLive`); captions only: the
  estimate. The MP4 export draws from the same map.
- **Each part when the voice names it** (`SLK.film.cues`, kept per beat object): a part's words (a picture's `alt`, an
  item's shown words, a callout's kind word) found in order in the narration (two of its content words within six,
  or a kind word); with one sentence per part, looked for inside its own sentence (else its first word); a part never
  found sits between its neighbours; the first part is there from the start; each appears 0.15 s before its word.
  `SLK.film.split` uses these cuts for a beat with a layout or a map (the frame, the question flow, the host, the
  sheet); a beat without either keeps the old split. The caption follows the voice's words (`captionSay`).
- **Key words** (`markWords`): up to 3 words of a rule or fact card the voice says in its span (numbers first, then
  words of the lesson's title and skills, then the longest), each lit by a marker sweep (0.55 s, from the right in
  Arabic) when it is said; whole words only, never inside a tag; light mode: at once.
- **Steps** (`stepWarp`, `stepsOf`): a component whose slide lists its steps (`slide.steps(v, ctx) -> [{at, text}]`, `at`
  = the slide's own t where step k starts) plays step k when the voice says its words: the stage maps the part's
  local time piecewise to the slide's t; without steps, the slide's own time over the part's span.
- **Layouts**: `card`, `desk`, `bleed`, `side`, `zoom`, `compare`, `word`, `stack` (film/README.md). `auto_layout` (make, after
  the effects): the beat's shape (title, recap, question, busy = a stage effect that owns the board, picture,
  picture_rule, picture_only, two, rule, any; a question with its picture is a picture beat) -> the layouts that fit
  (`fits`, `needs: crop`, no paper desk on a dark look), the best `rank` + 3 per earlier use, never the previous beat's
  when another fits; a named layout stays; none on a hand-made scene. `make` prints `Layouts: …`. The outline key
  `layout` (both readers: an unknown name dropped with a warning). A page carries only its beats' layouts (+ `card`,
  `side` under `zoom`). A layout that throws or lacks a picture draws the card or the plain frame, never a crash.
  The board's book pictures always move (a push or pan, the page's dive), never against a named camera effect.
- **The host**: `layout.json "host"`: `off` (bleed, compare: the board fills the screen) or `explain` (role `explain`,
  146 px instead of 124, pointing at each part 0.2-1.8 s after it comes; only on a beat that teaches: a rule, a fact,
  a diagram or a book picture, never a question).
- **film-check** reads the layouts through the outline (no warning for the key); its rules (empty beats, pictures,
  teaching order…) are unchanged; the stills are the layouts' frames at each part's end.
- **Quality pass** (a frame-by-frame review of two real films, 5 moments per beat; `tests/filmqa.test.mjs`,
  `tests/test_filmqa.py`). The page around a book picture is never readable: `zoom` and `bleed` blur (14 px), grey and
  veil it from the first frame, only the crop sharp (light mode: the page at opacity 0.18). No empty dashed frame
  waits for a part (`side`, `zoom`, `compare`, the classify tray: nothing, or a soft borderless shade); `compare`'s
  first column stands in the middle until the second comes. `layout.json "together": true` (side, zoom, compare): a
  part the voice never names comes right after the part before it (`STAGGER` 0.45 s), not between its neighbours;
  one-part-at-a-time layouts keep the old rule. A slide without voice-matched steps reaches its own t = 0.3 (its first
  line, option, row) within 1 s of its part (`leadIn`, filmstage.js). The recap's rows (`SLK.film.recapCues`): the
  first at once, each next when the voice names it, else right after the one before. Stage effects get `ctx.recap`;
  the stamp then lands smaller on the heading's line at its free end, its specks above the rows. The rule table never
  puts a topic effect (heartbeat, walk_trail) on a beat that shows an asking item (a match with no question flow
  included). The heartbeat writes its rate in words («80 نَبْضَةً في الدَّقيقَة», « 80 battements par minute »;
  `params.label` replaces the words). A look's `style.css` sets only the caption's colours (no size, font shorthand,
  zoom; contrast 7:1 or more); museum's band is dark with light words, notebook's has no lines behind the words; the
  1080p caption rule (`.fu-render .fu-stagewrap .fu-cap`, 36 px) outranks any look. `slk.py film-qa <unit|film.html>
  [--moments N] [--json]` (`tools/slk_cmd_film_qa.py`): the film page with `?qa=1` draws each beat at N moments (12)
  as the MP4 export does and measures them (`SLK.filmUi.qaMeasure`: words on the board and the share of the stage
  they cover, pictures, text size on the 1080p frame, empty dashed frames; `qaCaption`: size and contrast) into
  `<pre id="fu-qa-report">`; FAIL `empty_board` (no picture and words on under 3 % of the stage — a heading alone —
  for more than a quarter of the narration), `dashed`, `small_text` (under 18 px at 1080p, the brand mark left out),
  `caption` (under 30 px or 7:1). Exit 0 OK, 1 FAIL, 2 no page or no browser.
- **No answer before its moment** (the lead's review: a cloze showed its answer before the child's turn). A component
  slide whose item hides an answer declares `slide.ask` (its own t up to which none of its answers shows: choice 0.66,
  cloze 0.235, truefalse 0.63 — every sentence now comes before any verdict —, match 0.45 — the partners wait in a
  box in a mixed order and come to their row only with their line —, classify 0.19, a time line 0.35, label_image
  0.19) and marks its answer elements `data-ans="1"`. The stage (`askWarp`, filmstage.js; also the plain frame):
  the question flow's part is never played past `ask` before `answer_reveal` (the quick opening is capped at it);
  any other question part is held at `ask` for its first `holdOf` share (3 s, 25-60 % of its time), then plays its
  answer step. `askPoint` reads `slide.ask`. `SLK.film.asking(beat, lesson, ctx, t, {quiz, base})` says which
  parts are still before their answer moment (from the beat's clock); slides on a layout carry `data-part`;
  `film-qa` FAILs `answer_leak` when a visible answer (`data-ans`, `.sl-ok`, `.sl-bad`) belongs to such a part.
- **A film with no pictures** (the fi3l-madi review). The title (`word`) is on screen from the start: its words pop
  in within the first second, a word the voice says lifted and lit on top. `compare` only for a real comparison
  (shape `two`: two facts or definitions); a rule and its trick, or any 2-3 rule / trick / fact cards, are shape
  `rules` -> the new `stack` layout (the cards one under another, sized to their words, each sliding in when named,
  the one being said lit; `together`). No layout draws a frame larger than its content: `compare` lost its column
  frames (a short bar marks the column being said); classify's columns are as tall as their cards, so the waiting
  pool sits clear under them. `film-qa`'s empty board: no picture, no card shown and fewer than 4 letters outside a
  heading (a statement, an option or a row is content however short; a heading alone is not).

### 8.22 As built (Stage 12: the host is a character — personas, the narration's voice, the hoopoe)

The owner's decision: "I might also include [the hoopoe] character. I want to make this as avatar, where people can
also contribute to add other avatars with personalities." Until here an avatar was pictures (§8.18). Code:
`tools/slk_avatars.py` (`PERSONA_SCHEMA`, `persona_problems`, `line`, `stamp_text`, `voice_of`, `persona_block`,
`fills`, `has_greeting`, `has_signoff`, `webp_info`, `starter_persona`), `app/core/filmhost.js` (`hostPersona`,
`hostLine`, the think pose, the praise bubble), one line of `filmstage.js` (the badge's words), `tools/slk_voice.py` +
`app/core/voice.js` (`clean_style` / `cleanStyle`, `notes`, the `style` argument of `prompt`, `request`, `make_clips`,
`voices`), `tools/slk_voicecheck.py` (`notes_heard`), `tools/slk_cmd_film.py` (the fills, the voice),
`tools/slk_film.py` (`SCRIPT_CARD`, `script_card`), `tools/slk_filmauto.py` (`style_findings`, `addresses`, `hooks`;
`teach_parts` over the station), `tools/slk_cmd_film_check.py`, `tools/slk_cmd_film_gallery.py` (each character's
card), `film/avatars/finch` (v2) and `film/avatars/huda`. Tests: `tests/test_persona.py`, `tests/avatars.test.mjs`,
twins on `tests/fixtures/avatars/persona.json` (the schema, 28 lines, 12 broken personas, 16 voice directions).

- **The persona** (`avatar.json` `"persona"`, required; `PERSONA_SCHEMA`, read by both schema checkers): `name`
  {ar, fr, en}; `gender` f | m (its own first-person words: a female host says «أَنا مُتَأَكِّدَةٌ»); `voice` {`name`: a
  Gemini prebuilt voice, `style`}; `about` {en, ar?, fr?}: one paragraph for the script writer (tone, energy, humour,
  favourite images); `calls` {lang: what it calls the child}; `lines` {lang: {`greeting`, `signoff`, `turn`,
  `catchphrase`?, `praise` [2-6], `retry` [2-6]}} for each language it speaks (one at least: a film in another gets
  the kit's plain words and no fill). A word said TO the child is written `{girl|boy|unknown}` (§8.19): a shared
  film never guesses. `persona_problems` (`avatar check`) adds what a schema cannot say: three forms everywhere,
  `calls` for every language of `lines`, `turn` ≤ 24 letters in every form (the badge), one praise ≤ 24 (the stamp),
  Arabic lines in Arabic and vowelled (under 0.15 marks a letter is surely not), one line each.
- **Lines** (`slk_avatars.line(spec, kind, lang, gender, seed)`, twin `SLK.film.hostLine(name, kind, ctx, seed)`):
  the form of the child (`ctx.g`), `praise` / `retry` picked by `seed mod n` (the stars earned so far), "" when the
  host has none in that language.
- **Poses and pictures**: required `idle`, `talk`, `cheer`; optional `point`, `think` (1-2: the child's thinking
  time), `blink`, `wave`. Fallbacks in `hostFrame`: think → point → idle (talk when the voice speaks), wave → cheer.
  Pictures may be WebP (`webp_info`: VP8X, VP8L, VP8; alpha and the avatar's `size` required, as for PNG); the
  limits stay 200 KB a picture, 600 KB in all.
- **On the stage**: the your-turn badge says the host's `turn` (`quizLayer` passes `hostLine(opts.host.name, "turn")`
  to `your_turn`; no host or no line: the effect's own words); when a star is earned the cheering host shows one
  `praise` in a small bubble above it (`.fs-host-say`, in the host's own column, §8.23, the next praise
  on the next star, escaped, never in light mode, never on a mock exam's question).
- **What make fills** (`slk_cmd_film.build`): the host is picked as the page picks it without a device (the script's
  `host`, the kit's, auto; none in maths). `fills` puts its `greeting` before the title beat's words (the first
  beat, when it shows no item and no picture) and its `signoff` after the last beat's, unless the words already
  greet (`GREET`, in the first 10 words) or take leave (`BYE`, in the last 12), or the text would pass 700 letters;
  `auto_pick(…, praise=stamp_text)` prints its praise on the recap's stamp. Nothing is written back into the script.
  `film.json`'s outline gets `"host": "<name>"`: the film says that character's words, so it names it (a later
  change of the kit's default does not put another face on them). The page's own choice is unchanged (§8.18): a
  parent's Settings choice still wins on that device, so a film voiced as one character can be shown with another's
  picture; `none` still hides it. Open point for the owner: let a film that names its voice keep it.
- **The voice**: `build` records with the host's `voice.name` and `voice.style` (`--voice` still decides; a film
  already partly recorded is finished in the voice its clips have, `voice_in_use`: never two voices in one film).
  The style is a director's note, never text to say: `notes(lang, style)` adds one line, `Character: <style>.`, to
  the `## Director's notes` block, before `## Transcript:`; the transcript is the lines and nothing else, and the
  clip key (language, voice, text) does not change. The speech models refuse `systemInstruction` and have no field
  for one speaker's style, so the notes block is the place; `clean_style` therefore keeps a style only when it is
  one line of 12-160 plain English letters, spaces, `, ; ' -` (no line break, heading, colon, quote, digit or other
  script: nothing in it can pass for a transcript line) and drops anything else whole, at the request too.
  gemini-3.8 once read its English notes aloud: `voicecheck.compare(text, heard, lang, notes)` fails a clip in which
  2 or more words of the notes sent with it are heard and are not in the script (in an Arabic line: any 2 Latin
  words), `read its notes aloud: …`, and the one new recording carries the same style.
- **The narration's voice** (`card script`, rewritten): the host talks TO the child, 10-16 short beats, one idea
  each: a hook (a question, or something to do now) → an example from the child's life (the book's picture) → the
  rule in short spoken lines → a vivid image or a surprise → "let's count / try together" → the questions → praise
  and the recap. Second person in three forms; cards are short and the voice never reads one word for word; a line
  ≤ 22 words, a beat about 14 s; one fresh example line per language. `script_card(host, lang)` appends the host's
  `persona_block` (who it is, the paragraph, per language what it calls the child, its catchphrase, two praises; what
  make adds by itself) only for the chosen host: `card script` = the kit's host, `--host <name>` another, `--host
  none` none, `--lang` one language. Sizes: the card 4.2 KB (was 2.9), 5.4 KB with a character; the router's line
  changed in place (5,595 bytes).
- **film-check** (`style_findings`; a focus film only warns; a review film, whose narration `slk.py review` puts
  together from the cards, is not judged): `reads_cards` (a callout's or a fact's words, 5 or more: the longest run
  the narration says in the card's order ≥ 85 % FAIL, ≥ 70 % warning; the same idea in other words and another
  order passes); `third_person` (explain beats, 5 words or more, that never speak to the child: none of 3 or more
  FAIL, most of 2 or more warning; `addresses` is lenient: a question, a call, an invitation, "you / your", a "we"
  form); `long_line` (a line > 22 words or a beat > 14 s warning, > 34 words or > 24 s FAIL); `no_hook` (the title
  beat and the first beat after it neither ask nor invite: warning, FAIL when their 8 words or more do not speak to
  the child at all). `teach_parts` now reads the whole station (every beat of the skill and the picture-only beats
  right before one), since a station may spread its picture, rule and trick over short beats.
- **Two characters**: `finch` v2 = Zaza (she; a curious finch who learns with the child, «زِقْ زِقْ!», calls the child
  her friend); `huda` = the owner's hoopoe teacher هُدى (Fusha, warm and lively, «يا بَطَلَة» / «يا بَطَل» / «يا أَبْطال»):
  10 WebP frames 320 × 352 (165 KB) cut from his own 3D sheets (front view: idle, blink, three real mouth frames,
  think, cheer) and one three-quarter pointing frame; no wave (she cheers). Both record with `Sulafat` (the kit's
  tested voice; another voice for the default host would change every film's voice: the owner's call). `huda`'s
  licence is "Study Loop use only (ask for other uses)": her author shares her for Study Loop films and lessons. The default host is
  unchanged (finch / auto, none in maths).
- **Contributing**: `avatar new` writes a starter persona (plain, kind, three languages, `about.en` a TODO) that
  passes the checks; `card avatars` and `CONTRIBUTING.md` "A film host" hold the art rules, the character rules and
  the review checklist; `site/film.html#hosts` shows each character's paragraph, voice and lines.
- **Sizes**: a film page hosted by `huda` carries 165 KB of pictures (about 220 KB as `data:` URLs; `finch`: 45 KB);
  `tests/test_film.py`'s page budget went from 900 to 940 KB (the storyboard page was already within a few KB of it).

### 8.23 As built (Stage 13: the scene — a framed board, captions on the stage, illustrations as actors, moments)

The owner's verdict on the kit's films: "I still see the quality of the video is low, not AAA quality", beside frames
of his hand-made film of the same lesson (`arabic/lib/nq.py`, `sci1build.py`): there the content fills a framed board
(rule text 60-90 px at 1080p, key numbers 150 px and more, characters 40-50 % of the frame), clean illustrated
characters act the lesson, every line has its own staged moment, and the caption is a light pill with the word being
said lit. The kit drew small cards floating in an empty stage, blew book scans up until they pixelated and wrote the
caption in a black bar under the stage. Everything below comes from the kit by default: a model writes nothing new.
Code: `app/core/filmscene.js` (pure: `SLK.film.GEOM`, `AREA`, `scenePlan`, `sceneActors`, `sceneFrame`, `sceneTop`,
`sceneCap`, `cueOf`, `honest`, `bookPrint`, `softPic`, `art`, `sceneCss`; loaded after filmstage.js, before
filmhost.js; a page without it plays as before), `app/core/filmstage.js` (`compose` -> `withScene`, `inArea`, the
layers `SLK.film.LAYERS`, `quizRoom` / `QUIZ_COL`, the effects' helpers `fx.room`, `fx.area`, `fx.cue`, a layout's
`lc.fit`, `lc.print`, `lc.honest`), `app/core/filmhost.js` (sizes, `hostRoom`), `tools/slk_art.py` (packs, the unit's
art/, make's choice, the card), `film/art/<pack>/`, the effects `sound_pills`, `key_pill`, `dot_trail`, `counter`
(rewritten), `tools/slk_filmauto.py` (`sound_word`, `counted`, `key_words`, `auto_moments`), the raised standards in
`tools/slk_cmd_film_qa.py` + `SLK.filmUi.qaMeasure`. Tests: `tests/filmscene.test.mjs`, `tests/test_art.py`, the
updated `tests/avatars.test.mjs`, `filmqa.test.mjs`, `test_filmqa.py`, every layout's, look's and effect's goldens.

- **The stage** (1280 × 720; the MP4 and the stills are the stage itself at 1.5 = 1920 × 1080: no band under it).
  Layers, back to front (`SLK.film.LAYERS`): `bg` (the look's backdrop), `frame` (the framed board: `.fs-panel`, warm
  paper lit from its middle, a soft double border, a deep shadow; a look with its own board — chalkboard's slate,
  museum's frame and mat, notebook's page — hides it and keeps its own), `host`, `board` (clipped to the panel),
  `band`, `over`, `quiz`, `top`, `cap`, `mark`. **The top row** (y 9-59, over the panel's upper edge): the film's
  ribbon and the book's page chip (the beat's skill's `pages`, kept in the page's lesson) on the reading-start
  side, the star counter (`star_reward`) on the other; none over the title card; `part_banner` (effect.json
  `"top": true`) takes the ribbon's place on a part's first beat. **The board's area** (`SLK.film.AREA`: x 56, y 78,
  1168 × 496): everything a slide, a layout or an effect shows lives in it; `compose` wraps the frame in
  `<div class="fs-area" style="left…;top…;width…;height…">` and a layout draws in the area's own coordinates
  (`lc.w` × `lc.h`). Nothing scales the board any more to make room (the host, the countdown ring, a counter, a
  heartbeat all did): room is **cut from the area** (`scenePlan`), so the type keeps its size.
- **The type scale tied to the stage** (px on the 1080p frame; stage px × 1.5): the body of a rule or fact card that is
  the beat's subject 56 and more (callout: 60 / 52 / 46 / 41 / 38 stage px by its length), a question 52 and more, its
  options 44 and more (short answers are a row of big tiles, 54-76 stage px), a key number or key word 120 and more
  (the counter's number 150-340, a key-word pill up to 120), the caption 39. A card in a layout's slot fits it by
  its own estimate (`slide.fit(v, ctx, w, h)` -> zoom, read by `lc.fit`; callout has one), never by overflowing.
- **Captions** (`sceneCap`, the `.fs-cap` layer): a light rounded pill (940 px wide, 26 px Readex 600, at most two
  lines) 30 px above the stage's foot, under the area (never over the board), the same on every look (dark words on
  cream, 15:1): the sentence being said (`SLK.film.captions` chunks, chosen by the word being said), the words said
  dark, **the word being said lit** (`.fs-cap-now`, from the beat's word map `beat.say`), the words to come lighter;
  the host's name on a small tag (its avatar's label); a recitation shows its credit; none during a question's
  thinking time and answer (the your-turn badge stands there). The pill leaves the host its corner (`fs-cap-host`,
  `fs-cap-big`). The player keeps the band under the stage only for screen readers and for a frame under 640 px wide
  (13 px letters), where the stage's pill is hidden and the band shows the words as a light pill.
- **Illustrations as actors** (`"art"` on a beat, or on a lesson item): `[{"sprite": "<name>", "side"?: start | end,
  "size"?: 0.15-1 of the area's height, "at"?: [x, y] (a free place, 0..1 of the area), "when"?: a word of the
  narration, "glow"?: true | [x, y], "beat"?, "flip"?}]` (a name alone is fine; at most 3; both outline readers keep
  the key, a bad entry is dropped with a warning; twins `beatArt` / `beat_art`). A name is looked for (1) in the
  unit's own `art/` folder (`subjects/<subject>/<unit>/art/<name>.png | .svg | .webp`, a transparent background;
  dropped there by a parent, an assistant or, later, a generator; `art/art.json` may describe each: `{"sprites":
  {"<name>": {"tags": {"ar": […], "fr": […], "en": […]}, "credit", "source": "parent" | "pack" | "generated",
  "anchor"?, "glow"?, "faces"?, "beat"?, "for"?: "f" | "m"}}}`; the page shows them by relative address, as book
  pictures: `SLK_FILM_PAGE.art`; child privacy: subjects/ is never shared); (2) in the kit's packs,
  `film/art/<pack>/` (`pack.json`: name, version, label, about, licence {name, credit, url?}, `drawing: true`,
  `sprites` {name: {file, size (its viewBox / px), anchor, faces, kind, label, tags {ar, fr, en}, glow?, beat?,
  for?}}; SVG without scripts, events or links, or PNG with alpha; 60 KB a sprite, 400 KB a pack; `bundle` checks
  them and puts `SLK.filmkit.art[pack]` and `SLK.filmArt[pack][sprite]` (data: URLs) in `app/filmkit.js`; a film page
  carries only the sprites it shows). The kit's own `demo` pack is drawn in code (MIT): heart, child_sit_girl,
  child_sit_boy, child_sleep, stopwatch, fingers, stethoscope. `python3 slk.py card art` lists every sprite.
  **Where they stand** (`scenePlan`): one beside content: a column at the end of the reading line (or `side:
  "start"`), as tall as the area, the content in the rest; two or three with content: an upper band, the content
  under; with no content (a scene: a beat with no part but illustrations or a moment draws no title card): side by
  side across the board, the first at the reading start; in the upper corner when a moment owns the board. **Life**
  (`sceneActors`, pure of the beat's seconds): each enters with a spring at its moment (`when`, else one after the
  other), breathes and bobs, stands on a soft contact shadow, looks toward the middle of the board (a drawing that
  faces a side is mirrored), pulses like a heart (`beat`), carries a soft pulsing light at a point (`glow`: a hand
  on a chest). Light mode: still.
- **make's own choice** (`slk_art.auto_art`, when the script names no art; never on the title, the recap, a question,
  a dense board, a beat with two cards or whose effect owns the board; none in maths): for each beat, the sprites
  whose tags are among the words the voice says there (without vowel marks and prefixes): two of a sprite's tags, or
  one when the lesson's title or skills name the picture too; the unit's own before a pack's; a drawing of the child's
  gender when there are two; at most two (one beside a card or a book picture); `glow` where the beat speaks of the
  heart. `make` prints `Illustrations picked by their tags: …`; a name neither the unit nor a pack has: one warning.
- **Book pictures** are never drawn past their own pixels × 1.25 on the 1080p frame (`SLK.film.HONEST`, `honest`, the
  region of `bleed` / `zoom`, `lc.pic`): a small crop is a small print. `bookPrint` draws "a print from my book": a
  white border, a little tilt, a page tag («مِنْ كِتابي»), its words under it; `side`, `zoom` and the plain picture
  slide use it, beside the cards and the illustrations. A picture drawn above its own size gets a 0.5 px soften
  (`softPic`: measured on two halftone book scans at × 1.25, a 0.8 px blur of the frame removes about 85 % of the
  print screen's high-band energy for about a quarter of the edges'); at its own size or smaller: none. `bleed` and
  `zoom` keep the blurred page behind, in the area, the sharp crop at its honest size.
- **Moments** (effects with their own room: effect.json `"room": {"side": top | bottom | start | end | all, "share",
  "wide"?}`: the scene cuts that rectangle out of the area and gives it to the effect as `ctx.room`; the content and
  the illustrations share the rest; `ctx.area`, `ctx.actors` [{name, x, y, w, h, gx, gy}], `ctx.cue(word, nth)` ->
  0..1 of the narration (a number is found in digits or as the voice says it), `ctx.base`): `sound_pills` (a sound
  word in big pills at the board's foot, each popping when the voice says it), `counter` (a very big number counting
  on the voice's own numbers, then the operation card «80 = 2 × 40» built from what was counted, its unit), `key_pill`
  (the rule's 1-3 key words in a big pill, an icon), `dot_trail` (a line from one illustration to the other, dots
  travelling along it), `heartbeat` (now in its own column). **The rule table** (`auto_pick`, when the script names
  no effect): `sound_pills` where the narration repeats a short word three times in a row (`sound_word`), `counter`
  where it counts three numbers or more with one step, with `equals` when a later number is 2-10 times the last
  (`counted`: digits or one-word numbers through `slk_voice.words`), `key_pill` for the 1-4 words after a rule's
  colon (`key_words`); `auto_moments` (after the illustrations): `dot_trail` on the first beat with a drawing whose
  narration says something goes from one to the other.
- **The host** (`filmhost.js`): about 40 % of the frame on the title (300 px: it greets), 37 % on the recap (264),
  28 % at "your turn" and the cheer (204; a wide character's cheer grows only as far as `QUIZ_COL` lets it), modest while the board explains (118 / 124 px: it stands in the caption's row, beside the pill, under the
  area); a big host gets a column cut from the area (`hostRoom`), a question beat keeps `QUIZ_COL` (216 px) free for
  the whole beat (the ring at its foot, the host big above it, then cheering): the board is never scaled. The host
  stays with an effect that has its own room.
- **film-qa's standards** (`slk_cmd_film_qa.findings`; the page measures `roles` (the smallest size by role: rule,
  question, option, big; `QA_ROLES` in app/ui/film.js, or `data-qa="<role>"` on a component's element), `cover` (the
  share of the area the content was given on this beat, without a big host's or a question's column, that the main
  content's box covers), `up` (a book picture's frame px per photo px)): `small_text`
  under 24 px; `small_rule` under 56 for one card (44 for a rule over 130 letters, or two cards and more); `small_question` under 52, its
  options under 44 (33 when more than four); `small_key` under 120; `sparse_board` when the content's box covers less
  than 35 % of the area as the narration ends; `upscaled_picture` over 1.25; `caption` under 30 px or 7:1 (the pill
  on the stage). The earlier rules stay (empty_board, dashed, answer_leak).

## 9. Curriculum profiles

`curricula/dz-primary.json`: `{ id, country, lang, digits, timeline_dir: "rtl", marking_scale: 20, instruction_verbs:
[{verb, action}], grades: { "3ap": { subjects: { "history": { units: [{id, title, term}] } } } } }`. Used by the
coverage board, `do_the_verb`, number-to-words for speech, and defaults for new lessons.
As built: also `number_words` (the language spoken numbers are written in, `"ar"`), `sources` (what confirms a unit),
per subject `title {ar, fr, en}`, `books`, `note`, optional `marking_scale`; per unit `group`, `pages`, `source`,
optional `topics` / `lessons`. Units are listed only where a book page or a teacher's list confirms them; a subject
not read yet has `units: []` and a note. Unit ids never change once a lesson uses them.
`currency` (optional): `{code, name {ar, fr, en}, symbol {ar, fr, en}, coins: [values], notes: [values]}`. `slk.py
bundle` puts every profile's block in `app/components.js` as `SLK.currencies` (by code); the `money` generator takes
its coins and notes from there (its item names the code, `"DZD"`), so a country adds its money to its own profile.

## 10. Commands (`python3 slk.py …`)

Every command runs from any folder (`python3 /full/path/StudyLoop/slk.py …`): an argument that starts with
`subjects/` or `inbox/` and does not exist from the current folder is read from the kit folder (`slk.py`
`_kit_relative`), so an assistant never needs a `cd … &&` chain or a shell variable, which some assistants refuse.

| Command | Does |
|---|---|
| `serve [dir]` | serves `app/`, `assets/`, `packs/` and `site/` on 127.0.0.1 with a tiny JSON API so the page can read lessons from `dir` and append events to `evidence.jsonl`. The page asks `app/api.json` (a static file saying `ok: false`, which `serve` answers with `ok: true` and the API address), so static hosting logs no error; without the API the page uses its own store. API: `GET /api/lessons` (with each `lesson.json`'s `film`), `GET /api/lesson?path=` (lesson files only), `GET /api/film?path=` (film files only, §8.13), `GET /api/asset?path=` (png/jpg/gif/webp inside `dir`), `POST /api/events` (keeps only the §5 fields plus `replaces` and `note`, texts capped, appended without duplicates; a silent request is dropped after 15 s), `POST /api/voice-key` (the Voice page's key once it tested OK, written as the one `GEMINI_API_KEY` line of `KIT/.env`, mode 600, atomic, so the films use the same key: loopback clients only, an Origin of this server required, `application/json`, ≤ 512 bytes, the strict `AIza` + 35 form; answers only `{ok}`, never logs or echoes it; `api.json` says only `film_key: true/false`). Host and Origin are checked. `--lan`: the phone on the same Wi-Fi (§8.4). |
| `check <lesson>` | validate with the component schemas and declared checks, then the app's own item checks (each component's `sample()` problems, through Node: `tools/app_check.mjs`) and the `label_image` pictures next to the lesson file; model-friendly messages; exit 1 on errors or when any item is rejected; `--fix-request` prints the text for the assistant |
| `card <component…>` | print model cards (≤ 15 lines each); `card --for <lesson>` prints the lesson's facts (id, skills, item ids in use), the lesson format and only the cards it needs; `card --index` one line per component; `card --lesson` the lesson format; `card --all` every card |
| `bundle` | regenerate `app/components.js` and `app/filmkit.js` (§8.10); `--check` exits 1 when either is stale |
| `film-gallery [--check] [-o F]` | `site/film.html`: every film look and effect playing on a sample beat, every host's poses, its name for the outline, how to add one (§8.10, §8.18); `card effects`, `card avatars` and `card art` (the illustrations' sprites, §8.23) list them for a model |
| `avatar new <name> [--no-goldens]` · `avatar list` · `avatar check` | (the hosts are characters: pictures and a `persona`, §8.22; `card script [--host NAME] [--lang L]` carries the host's character) the films' hosts: a working starter folder in `film/avatars/<name>/` to replace with your drawings; the list; the folder contract (§8.18) |
| `pack <lesson> [-o FILE] [--with-audio]` · `pack <lesson> --link [--base URL]` · `pack check <lesson|file>` | make a `.slkpack`, a lesson link (`--base` or `$SLK_APP_URL`; else only the `#lesson=` part), or check a lesson before sharing |
| `child [--grade <id> [--curriculum <id>]] [--json]` | the child's school year, kept in `KIT/subjects/child.json` (git-ignored, merged with the child's other settings, never a name): none yet → `year: not known` and the ASK line (setup prints both): the assistant asks it once, in the same sentence that asks for the book photos, and saves the answer with `--grade` (e.g. `3ap`); every lesson's `"grade"` is that year, never a guess from a page; `make` notes a lesson whose `"grade"` differs, or a year never given (then the message says it is a guess) |
| `voice-key [--stdin] [--json]` | the films' key in `KIT/.env`: none yet → the note the assistant gives the parent once (ar/fr/en, also `card voice-key` and `setup`; told once: `subjects/.voice-key-told`); `--stdin` saves a key pasted in the chat (`tools/slk_voicekey.py`: that line only, mode 600, never printed); with a key, the units still made with the device voice (REMAKE; `make` prints the same line) |
| `voice <lesson> [--dry-run] [--env FILE] [--model M] [--voice V] [--batch N] [--max-requests N]` | make the lesson's read-aloud clips into `<folder>/assets/audio/<key>.wav` with `$GEMINI_API_KEY` (or `GEMINI_API_KEY_1…`, or the `--env` file); `--dry-run` prints the cost; the key is never printed (`tools/slk_cmd_voice.py`) |
| `unpack <file> [-o DIR] [--force]` | read a `.slkpack` into `DIR` (default `./<unit>` when the id's last part is a plain name, else `./lesson`); nothing outside `DIR`, nothing overwritten without `--force` (`tools/slk_cmd_unpack.py`) |
| `sync digest <file|text|folder>` · `sync import [reply…]` · `sync check <reply.json> --app <file>` (what applying would do, films included; exit 1 on a refused part, §8.12) · `sync make [--reply-to ID --lesson F --answer r-…[:note] --mark ITEM=SCORE … --note …]` | the laptop side of the exchange on `--dir D`: the page for the assistant; apply replies, phone files and backups (default: every file in `D/inbox/`; a `.slksync`'s photos go to `D/inbox/photos/<date>/`); write `D/outbox/sync-<time>.json` + the paste text, or a reply file for the phone (marks for photos with `--mark`, §8.6) |
| `make <subjects/<subject>/<unit>> [--photos …] [--pages <source>:<pages> …] [--no-voice] [--no-pdf] [--no-frames] [--no-serve] [--no-open] [--open] [--json]` | the whole pack of a unit after the assistant wrote `lesson.json` + `film-script.json`: photos or the library's pages (`--pages`, or the plan's pages), check, film, film-check + stills, PDFs (the test in the exam's formats), the app, `index.html`, `state.json` (§8.13, §8.14) |
| `digest <folder> [--force] [--json]` · `digest --look <source>:<pages>` | a folder of books, exams and the teacher's list → `library/library.json` + numbered contact sheets (no install: scanned pages' own JPEGs, macOS PDFKit, PyMuPDF, pdftoppm); readable pages of a table of contents (§8.14) |
| `plan check` · `plan next` · `plan status` · `plan page [--no-open]` | the revision plan `library/plan.json` (`card plan`): validated with `fix:` lines (and the revision page written when OK); the next lesson to make (one being made first); ready / making / to do; the revision page `library/index.html` written and opened (§8.14, §8.15) |
| `film <film-script.json> [--lesson F] [-o DIR] [--no-voice]` · `film-check <film.json|folder> [--json] [--frames DIR] [--no-frames] [--auto]` · `film-qa <folder|film.html> [--moments N] [--json]` | the default film from one script (no storyboard); is it ready (no empty beat, pictures there), stills to look at (§8.13); `card script`; the film frame by frame: empty boards, empty dashed frames, small words, the type scale and the fill, upscaled pictures, the caption (§8.21, §8.22) |
| `pdf <lesson> [-o F] [--seed S] [--pdf]` · `sheet <lesson> [--recipe check|review] [--seed S] [-o F] [--pdf]` | `pdf` = `summary`; `--pdf` prints with a Chromium already on the computer (summary.pdf; check.pdf + check-key.pdf), else the page prints from any browser (§8.9, §8.13) |
| `install [--dry-run] [--copy] [--project DIR] [--only claude,agents,antigravity,cursor] [--home DIR] [--uninstall]` · `install --check [--strict]` | link (or copy, with a marker file) `skills/` into `~/.claude/skills` (Claude Code), `~/.agents/skills` (Codex, Cursor) and `~/.gemini/config/skills` (Antigravity, always copied; `~/.cursor/skills` only with `--only cursor`), the folders each assistant's docs name; only what is ours is ever replaced or removed (a broken link counts as ours only when it pointed into a folder named like this kit); `--check` lists the optional tools |
| `test` | run Node and Python tests |
| `setup [--json] [--home DIR] [--here]` | the whole setup from the kit the assistant just downloaded, in one command with no shell variables or `cd` chains: the parent's own computer (a cloud or remote sandbox stops it), the kit put in `~/StudyLoop` (the download moved there, or copied; a kit already there is used as it is; a foreign `~/StudyLoop`: `~/StudyLoop-kit`), `install`, `doctor`; last line `SETUP OK KIT=<path>` or `SETUP NOT OK: <step>` with `fix:` lines (`tools/slk_cmd_setup.py`, `tests/test_setup.py`) |
| `app [subjects/<subject>] [--port N] [--no-open]` | "open Study Loop": the app for that folder (default `subjects/`) started detached (the server of this folder reused when it answers), opened in the browser; returns at once, so the assistant never keeps a background task alive (`tools/slk_cmd_app.py`) |
| `doctor [--json] [--home DIR]` | is Study Loop ready here: the parent's own computer (a note), Python 3.9+, the kit's files, `subjects/` writable, every skill installed where each assistant reads it and pointing to THIS kit (current copies, no Cursor duplicate, no second kit in `~/StudyLoop`), the app served for a moment on a free port; optional notes (never blocking): a Chromium for PDF files and frames (it must really print a tiny page), Node.js, how book PDFs become pictures (`pdf`, §8.14), a voice key (only whether it is set). Prints `ALL OK`, or each problem with one `fix:` line; exit 1 on a problem. SETUP.md is DONE WHEN it says ALL OK (`tools/slk_cmd_doctor.py`, `tests/test_flow.py`) |
| `registry build` · `registry check` · `registry files` | the shared lessons: `packs/index.json`, `site/index.html`, `site/coverage.html`, `site/shared.js`; `files` lists what of `packs/` may be published (§8.2) |
| `storyboard <outline> [--lesson F] [-o F] [--check]` · `video <outline> <narration> [--no-storyboard] [--mix F] [--make-voice [--dry-run]]` | the film's storyboard page; the film page and `film.json` (§8.7); `card outline` / `card narration` print their cards; `card film_reply` the reply's `films` (§8.12) |
| `summary <lesson> [-o FILE] [--seed S] [--pdf]` | the lesson summary + a practice sheet + its key as one static page that prints to PDF from any browser (§8.9); `--pdf` also writes the PDF (§8.13) |
| `summary --subject <subject> [--pdf]` · `exam <subject> [--seed S] [--pdf]` · `writing <lesson> [--pdf]` | the subject's one-page summary; a mock exam in the real exam's format with its key; the tracing and writing sheet of a lesson the teacher wants written (§8.17) |
| `review <subject> [--intro T] [--outro T] [--no-voice] [--no-frames] [--json]` | the subject's review film from its ready lesson films: the parts, the mock exam with a pause card, the key «go back to part N», the recap; `subjects/<s>/review/film.html` + `youtube-chapters.txt`, film-checked (§8.20) |
| `component new <name> [--display] [--no-goldens]` | start a component (§4 "Starting one"): a working folder that passes the tests at once, bundled, its golden outputs written |
| `ci [--list]` | everything CI runs (§8.2) |
| `apk [--release] [--hosted] [--check] [--prepare] [--capacitor DIR] [--online] [--clean]` | maintainers: build the Android app into `dist/study-loop-<version>[-debug].apk`, or check that its web copy equals the sources (§8.5, `docs/ANDROID.md`) |

## 11. Testing

- `node tests/run.mjs` and `python3 -m unittest discover tests` must pass after every stage.
- `tests/run.mjs` also imports every `tests/*.test.mjs` and `tests/js/*.test.mjs` (e.g. `tests/compare.test.mjs`).
- Browser checks use headless Chrome (`/Applications/Google Chrome.app/…`) and, where needed, playwright-core from
  `$PLAYWRIGHT_CORE` (on this machine: `~/projects/wordice/node_modules/playwright-core`). Never add
  `node_modules` to the repo; never open a visible browser window.
- Every behaviour in plan §15.1 gets a test or a scripted browser check, named by its id (A1, B2, …).

## 12. Stages

| Stage | Contents (plan phase) |
|---|---|
| S1 | Phase 1 (honest data in the existing tools) + core foundation (`slk.js`, `schema.js`/`slk_schema.py`, `lesson.js`, `evidence.js`/`slk_evidence.py`, tests, `slk.py` with `check`) |
| S2 | Phase 2: the 8 unified components, paper shell, play shell, `bundle`, `card`, `serve`, compare, token measurement — **done** (2026-12-02; history lesson in `packs/`, `docs/TOKENS.md`) |
| S3 | Phase 3: scheduler, store, screens (Home / Lessons / Progress, first opening, marking card), read-aloud — **done** (2026-12-02; `app/core/scheduler.js`, `store.js`, `tools/slk_compare.py`, `app/ui/screens.js`; browser checks named by §15.1 ids) |
| S4 | Phase 4a: pack, link, exchange, backup, `pack`/`sync`/`install`, router skill, docs, history lesson — **done** (2026-12-02; §8.1; `app/core/pack.js`, `exchange.js`, `tools/slk_pack.py`, `slk_exchange.py`, `slk_cmd_{pack,unpack,sync,install}.py`, `skills/study-loop/`, `docs/PARENTS.md`; per-sync tokens in `docs/TOKENS.md`; browser checks named by §15.1 ids) |
| S5 | Phase 4b + 4c: registry, coverage board, gallery, CI, offer form, three more lessons; voice — **done** (2026-12-02; §8.2, §8.3; 4b: `tools/slk_registry.py`, `app/core/registry.js`, `site/`, `.github/`; 4c: `app/core/voice.js`, `assets.js`, `tools/slk_voice.py`, `app/ui/voice.js`; lessons science/islamic/arabic 1.1.0 after review; per-contributor tokens in `docs/TOKENS.md`; browser checks named by finding id) |
| S6 | Phases 5–6: Android shell, photos, wake lock, QR exchange, release notice — **built, not yet tried on a real phone** (2026-12-02; §8.4–§8.6; reviewed and fixed: camera photos kept inside the app, photos shared as pictures, the laptop route for photos, numbers nobody could read, a QR reader for the WebView; `docs/ANDROID.md` lists what a phone must still confirm). Phase 5's "done when" (a parent downloads it and completes a loop) and phase 6's (one scan, one word) wait for that phone test |
| S7 | Phase 7: new components, generators, video outline → storyboard → film page — **built and reviewed** (2026-12-02; §8.7, §8.8; 15 new components, cloze fading, the Year-3 maths lesson, films; the review's fixes: `check` runs the app's checks, sheet records keep the answer kind and the help, A4 pages wait for pictures, the adult's press-and-hold, the sheet's imperative verbs, compensation and × two digits, ten thousands, Latin units, full-screen films). Still to try on a real phone and with a real cheap model (§8.8) |
| S8 | Lesson summary + Download as PDF, film looks and effects (one folder each), creative film mode — **built, reviewed and fixed** (2026-12-03; §8.9–§8.11; the review's fixes: frame navigation blocked by the pages (`frame-src 'none'`), scenes run only after the parent's yes, keyed frame answers, CSS motion and regular expressions refused, `scene-check`; the caption never over the stage, the recap beat, time split by length, the busy-film warning, `card --items`; the summary's orders to learn and shorter lists, the PDF's names, the phone view of the summary file, the sheet's pairs and word box; the gallery in the page's language). Not yet tried: Android's print screen (Save as PDF) on a real phone, the effects' GPU cost on a mid-range phone, a real cheap model writing scenes on its own |
| S9 | The owner's loop: lesson sources → lesson film → diagnostic test → photos to the assistant → a film made for this child + practice → again — **done, reviewed** (2026-12-03; §8.12; requests `film` / `focus_film`, the reply's `films`, `card film_reply`, `sync check`, films kept for the child in `app/ui/film.js`, hooks `SLK.screens.applied` / `settings`, `app/ui/loop.js` with the loop strip). A cold Haiku answered a real paste (5-beat child film + 10 items) accepted on the first try; 29 review findings fixed. Not yet tried: a real phone |
