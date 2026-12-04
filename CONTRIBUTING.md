# Contributing

Thank you for helping families. Four kinds of help, from the smallest:

1. **A lesson** for one unit of a school book (no code).
2. **A translation** of the words on screen.
3. **A film host**: a character with its drawings and its personality (one folder, no code).
4. **A component**: a new kind of question (one folder of JavaScript and JSON).

The binding contract is [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). When this page and the contract disagree,
the contract wins.

## The rule above all: child privacy

- Child data never leaves the family's device, except in a file or text the parent sends on purpose.
- **Never** put a real child's name, photo, answers, marks or school papers in a lesson, a test, a fixture, an
  issue or a commit. Examples use `التلميذ(ة)` (or "the pupil", « l'élève »).
- A lesson holds no profile, no results and no photos of the child. Scanned book pages and copied exam sheets are
  not allowed either (copyright): write the questions in your own words, and cite the book pages.
- `subjects/` and `inbox/` are private and ignored by git. Do not force-add files from them.

## The rules every change keeps

- No build step, no npm packages, no ES modules, no `fetch()` of local files. `app/index.html` must work by
  double-click, on a static host and with `python3 slk.py serve`.
- Every shipped script adds to one global, `SLK`. Pure logic (no DOM) lives in `app/core/` and is tested in Node.
- Python is 3.9, standard library only (numpy and Pillow only in the optional media tools, imported lazily).
- Where JavaScript and Python share a rule, both are tested against the same files in `tests/fixtures/`.
- Western digits 0-9 on screen, unless a lesson sets `"digits": "eastern"`. Every screen works right-to-left.
- Lesson texts and pasted answers are hostile input: escape them, and set text with `textContent`.
- Screens: 360 px wide, touch, 44 px targets, 4.5:1 contrast. Words a parent sees: *Lesson*, *Send to my
  assistant* / *Paste the answer*, *Alone* / *With help*. Never: sync, pack, component, JSON, evidence.
- `tests/fixtures/components/` are frozen. `app/components.js` is generated: never edit it by hand.

## Add a lesson

Follow these steps in order. Run every command from the kit's folder.

1. **Pick the unit.** Open `curricula/<profile>.json` (Algeria: `curricula/dz-primary.json`) and find the unit under
   `grades` → your grade → `subjects` → your subject → `units`. Your lesson id is `<country>/<grade>/<subject>/<unit
   id>`, e.g. `dz/3ap/science/m1-u2`. The coverage board (`site/coverage.html`) shows the units with no lesson
   yet. A unit that is not listed: add it to the profile first, with its title and book pages.
2. **Read the format** (short texts for a model):
   `python3 slk.py card --lesson`, then `python3 slk.py card --index`, then `python3 slk.py card <names>` for the
   kinds of question you use.
3. **Write the file** at `packs/<country>/<grade>/<subject>/<unit>/lesson.json` with:
   `"id"` = the lesson id above; `"curriculum"`, `"grade"`, `"subject"`, `"unit"` = the same parts;
   `"version": "1.0.0"`; `"license": "CC-BY-SA-4.0"`; your name or nickname in `"authors"` (an assistant writing
   for someone: that person's nickname, or `"Study Loop Kit contributors"`);
   `"reviewed_by_teacher": true` only when a teacher read it. Each skill's `"pages"` = the book pages it comes
   from, as printed in the book (`"48-49"`, `"20, 33"`); no book at hand: the unit's pages from the profile.
   One skill per thing the teacher tests, with the book pages and the teacher's words; at least two kinds of
   question per skill. Instructions in the first person, as school books do (`أُصَنِّفُ`, « je classe », "I sort"),
   never "you", never a boy or a girl.
4. **Never put in a lesson:** a child's name, answers, marks or photos (examples use `التلميذ(ة)`); scanned book
   pages; copied exam sheets. Write the questions in your own words and cite the book pages.
5. **Check it** until each command prints `OK`:

   ```bash
   python3 slk.py check packs/<country>/<grade>/<subject>/<unit>/lesson.json
   python3 slk.py pack check packs/<country>/<grade>/<subject>/<unit>/lesson.json
   python3 slk.py registry build
   ```

   `registry build` adds the lesson to `packs/index.json` and to the gallery and coverage pages in `site/`.
6. **Send it:** a pull request with the lesson folder and the files `registry build` changed. No git? Use the
   **Offer a lesson** form instead: in the app, **Lessons** → the lesson → **More** → **Offer this lesson to other
   families** saves the file and opens the form; attach the file there. A copy of the kit with no repository set
   in `app/config.js` (and not a git folder) cannot send anything itself: hand the lesson folder (or the file the
   app saves) to the person who gave you the kit. Only files the registry allows go under `packs/`: `lesson.json`
   and, in the lesson's `assets/` folder, pictures (png, jpg, gif, webp) and `.wav` clips; never a page, a script,
   an SVG or a link (`registry check` refuses them).

Licences: lessons are shared under **CC BY-SA 4.0** (others may copy and adapt them, with credit); the code is
**MIT** (see `LICENSE`). To improve a lesson: never reuse an item id for different content, and raise the `version`.
The repository address used by the Offer and Report forms is set in one place, `app/config.js` (`repo`, `pages`).

## Add a translation

- Words on screen live in `app/ui/i18n.js`: one table per language, in two parts (`S` and `MORE`). Copy the `en`
  entries of both and translate every key; the tests check that every language has the same keys.
- A text may be `{ "m": …, "f": …, "n": … }` for a boy, a girl, or not known yet. Use it wherever the language
  changes with the child's gender.
- Each component's instruction verb is in its `component.json` (`verb`); words only one component needs live in
  that component's files.
- Plain words, short sentences. No internal words (see above).

## Add a component

A component is **one folder**, `components/<name>/`. Nothing outside the folder names it. Start it with
`python3 slk.py component new <name>` (add `--display` for a box the child only reads): a working folder that
passes the tests at once, with ONE drawing (`draw.js`) reused by the sheet, the app, the film and the lesson
summary. The full guide, with "Your first module in 10 minutes", is [`components/README.md`](components/README.md); in short:

| File | Holds |
|---|---|
| `component.json` | name, version, aliases, answer kind, marking, verb (ar/fr/en), schema of the fields, optional `checks`, the model `card` (≤ 11 lines), an example |
| `paper.js` | `paper.render(v, ctx)` and `paper.key(v, ctx)`: HTML strings, no DOM |
| `play.js` | `play.mount(el, v, ctx, report)`: the interactive version, inside `el` only |
| `sample.js` | optional: a fresh variant each time, from `rng` only |
| `slide.js` | `slide.render(v, ctx, t)`: its slide in the film (every component has one) |
| `summary.js` | optional: its revision view in the lesson summary (the answer shown; a table, a chain, a labelled picture) |
| `style.css` | optional; rules prefixed with your own class (`summary.css`: the summary view's) |
| `golden/<case>.json` | the example cases the tests render and keep |

Then:

```bash
python3 slk.py bundle                         # regenerate app/components.js
python3 slk.py card <name>                    # read your card as a model will
SLK_UPDATE_GOLDEN=<name> node tests/run.mjs   # write your goldens, then read them
```

The acceptance test of a component: a cheap model given only `python3 slk.py card <name>` writes a valid item on
the first try. To list it on the front page, add `assets/home/modules/<name>.webp` (its film slide at t = 1) and its
card in the three languages of `index.html`; `tests/test_home.py` then checks it is shown in all three.

## Add a film look or effect

Also **one folder**: `film/styles/<name>/` (a look: `style.json`, `style.css`, optional `bg.js`) or
`film/effects/<name>/` (`effect.json`, `effect.js`, optional `effect.css`, `golden/`). Start by copying
`film/effects/boxed/` or `film/styles/notebook/`; the full guide is [`film/README.md`](film/README.md). In short:
`about` (one English line, for the model's card) plus `about_ar` and `about_fr` (what parents read in the gallery);
`effect.js` is a pure function of `p` (no clock, chance, timers or page: `bundle` reads its tokens and refuses them);
Arabic words are never split and timelines run right to left.

```bash
python3 slk.py bundle                         # regenerate app/filmkit.js (and check your folder)
SLK_UPDATE_GOLDEN=<name> node tests/run.mjs   # write your goldens ("p": a list such as [0, 0.5, 1]), then read them
python3 slk.py film-gallery                   # site/film.html: see it move next to the others
```

A scene from a creative film that proved itself is the best start for a new effect (`film/README.md`).

## A film host (an avatar with a personality)

The films have a **host**: a small character beside the board who talks to the child. A host is **one folder**,
`film/avatars/<name>/`, and it is a character, not only pictures: its drawings (`art/`), and in `avatar.json` its
`persona` (its name, how it talks, its own lines, its voice). The kit has two: `finch` (Zaza, a curious finch who
learns with the child) and `huda` (a hoopoe teacher). Yours is welcome; `site/film.html#hosts` shows them all.

```bash
python3 slk.py avatar new owl_pen            # a working starter: plain pictures, a plain persona, its goldens
# 1. replace art/* with your drawings   2. rewrite avatar.json: label, about, licence, and the whole "persona"
python3 slk.py avatar check                  # the contract, picture by picture and line by line: fix until AVATARS OK
python3 slk.py bundle                        # app/filmkit.js
SLK_UPDATE_GOLDEN=owl_pen node tests/run.mjs # its golden outputs: read them
python3 slk.py film-gallery                  # site/film.html: its poses, its moments, its lines
python3 slk.py card script --host owl_pen    # what an assistant will read before it writes in your character's voice
```

**The pictures** (`python3 slk.py card avatars` has the full rules):

- a **drawing** of an invented character (an animal, a robot, a creature, a person drawn by hand or modelled in 3D),
  **never a photo** of a real person and never a child of your family, drawn or not; `"drawing": true` is your promise;
- a **transparent** background, the character only, no text, clean edges (no fringe of the colour it was cut from);
- **every frame the same size** (`size`, 64-1024 px), the feet at `anchor`, looking the way `faces` says;
- SVG, PNG or WebP, at most 200 KB a picture and 600 KB in all (every film page carries its host's pictures);
- poses: `idle`, `talk` (2-4 mouth openings), `cheer`; if you can: `point`, `think`, `blink`, `wave` (the film falls
  back: think → point → idle, wave → cheer);
- a **licence and a credit**: your own work (`"own"`), CC0, or CC BY with the author's credit and `url`. Art whose
  licence you do not know does not go in.

**The character** (`persona`):

- `name` {ar, fr, en} and `gender` (`"f"` | `"m"`: its own first-person words, «أَنا مُتَأَكِّدَةٌ» / «أَنا مُتَأَكِّدٌ»);
- `about.en`: one paragraph for whoever writes the narration: its tone, its energy, its humour, the images it likes,
  what it never does (`about.ar`, `about.fr`: what parents read in the gallery);
- `calls` and `lines` for each language it speaks (ar, fr, en; one is enough): `greeting`, `signoff`, `turn` (the
  your-turn badge, 24 letters at most), `catchphrase`, `praise` (2-6; one of 24 letters at most for the recap's
  stamp), `retry` (2-6, after a mistake: kind, never blame);
- a word said **to the child** in three forms, `{girl|boy|unknown}`: `{أَحْسَنْتِ|أَحْسَنْتَ|مُمْتاز}`. A shared film does
  not know the child; the third form is a "we" or a neutral word. Arabic fully vowelled (the voice reads the marks);
- `voice`: `name` (a Gemini prebuilt voice: Sulafat, Kore, Leda, Puck…) and `style`, one short line of plain English
  (letters and commas) that directs the recording. It is never spoken: it travels in the request's notes, and the
  voice check listens for it.

What the film does with it: `card script` gives the assistant the character, so the narration is written in its
voice; `make` adds its greeting to the title beat and its sign-off to the last one when the script has none, prints
its praise on the recap's stamp, and records with its voice; the page writes its words on the your-turn badge and
shows a word of its praise when a star is earned.

**Review checklist** (for the author, then for whoever reviews the pull request):

- [ ] `python3 slk.py avatar check` says `AVATARS OK`, and the test commands below pass.
- [ ] The art is the contributor's own or carries a licence that allows sharing, with its credit (and `url` for
      CC BY). It copies no known character, brand or mascot.
- [ ] A drawing, not a photo; no real person, no child of anyone's family; no child's name anywhere in the folder.
- [ ] In the gallery (`site/film.html#hosts`, light and dark): no fringe around the cut-out, the feet on the floor in
      every pose, the mouth moves between the `talk` frames and nothing else jumps, it faces the board in an Arabic
      film (host on the left) and in a French one (host on the right).
- [ ] The lines read aloud well: short, warm, said to a child of 6 to 12; praise for the effort and the answer, a
      mistake is one more try; nothing that mocks, frightens, sells or preaches; no religion, politics or brand.
- [ ] Every word to the child has its three forms; the Arabic is vowelled and was read by an Arabic speaker (the
      French by a French speaker).
- [ ] `voice.style` is a direction for a voice (warm, bright, unhurried…), not a sentence to say and not an order
      to the model.
- [ ] The two characters next to it in the gallery do not sound the same: it brings a personality of its own.

## Tests to run before a pull request

```bash
node tests/run.mjs
python3 -m unittest discover tests
python3 slk.py bundle --check
```

(A film host: also `python3 slk.py avatar check`.) `python3 slk.py test` runs the first two. `python3 slk.py ci` runs
everything the pull-request check runs (also
`registry check` and a check of every shared lesson). Browser checks run headless only, never in a visible window. Name a
test after the story it proves (the ids in `feedback/master-feedback.md` §15.1: A1, B2, …).

## Skills for assistants

Skills live in `skills/<name>/SKILL.md`. `skills/study-loop/SKILL.md` is the router every assistant reads first:
keep it about 2 KB, and put details in `skills/study-loop/references/`. Every other skill starts with one line
pointing to the router. `python3 slk.py install` copies or links them for Claude Code, Codex, Cursor and Antigravity.
