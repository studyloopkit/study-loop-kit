# Film looks and effects: how to add one

A film's **look** (style) and a beat's **effect** are each **one folder**. Nothing else names them: `python3 slk.py
bundle` finds them, the tests check them, the gallery shows them, and a film script (`film-script.json`, which
`slk.py make` turns into the lesson's default film) or an outline only writes their name (a cheap model spends a few
tokens; a strong model, or you, builds the module once). The default film uses the `clean` look; another look, and a
storyboard to approve first, come only when the parent asks. Contract: `docs/ARCHITECTURE.md` §8.10, §8.18, §8.19.

**What `make` picks by itself** (`tools/slk_filmauto.py`, when the script names no style, effect or layout): a layout
per beat (below, "Word-timed reveals and layouts"), the look of
the subject (history `museum`, arabic `notebook`, math `chalkboard`, others `clean`) and one effect on at most half
the beats, never a question beat: `parts_map` on the title of a long film, `part_banner` (or `wipe` / `page_turn`) on
each part's first beat, `timeline_train` on a timeline, `heartbeat` / `walk_trail` where the lesson is about the pulse
or moving, `ken_burns` on a picture-only beat, `highlight` on a rule's title, `stamp` on the recap. A new effect that
should join the table: add its rule to `auto_pick` with a test (`tests/test_teach.py`). An effect's texts may hold a
word said to the child in both forms, `{girl|boy|unknown}`: make picks the child's. No effect sound plays under a
recitation or the adhan (`hushed`), and no effect may draw the Prophet ﷺ, a prophet or an angel.

```json
{"slk":1,"kind":"outline","lesson":"…","style":"museum","beats":[
  {"id":"b1","intent":"…","items":[],"effect":"kashida","params":{"word":"الزَّمان"}},
  {"id":"b2","intent":"…","items":["a7"],"effect":"push_in"}]}
```

An unknown name or a bad param is dropped with a warning (`slk.py film`, `storyboard` and `video` print it, the app's loader
lists it): the film plays its default look (`clean`) or the beat plays without an effect. Never a crash.
`python3 slk.py card effects` lists every module with its params in one line each; `site/film.html`
(`python3 slk.py film-gallery`) plays them all.

## Word-timed reveals and layouts (contract §8.21)

**Every part comes when the voice names it.** A beat's narration has a timing map: when each word is said. A recorded
clip's map is made once by `make` / `film` (`tools/slk_filmsay.py`: the clip's own pauses, from its levels, matched to
the text's phrase ends — `. ! ? ؟ … :` and `، , ; ؛` — by a small dynamic programme that keeps the speaking rate even;
the words of each phrase spread by their letters, 3.5 a digit) and travels with the clip on the page (`clips[id].say =
{n, w: [s0, e0, …]}`, beside the mouth levels `env`). The device voice moves an estimate with its word boundaries
while it speaks; captions only, or an old page: the same letter-proportional estimate (`SLK.film.sayEstimate`, twin
of `slk_filmsay.estimate`). Each part of a beat (a picture, an item) then appears when the narration first names it
(its own words, a callout's kind word «أَتَذَكَّرُ» / « À retenir », found in order; with one sentence per part, inside
its sentence), the caption follows the voice's words, the rule's key words (a rule or fact card's words the voice
says: numbers, then the lesson's title and skill words, then the longest) light up with a marker as they are said,
and a component that lists its steps (`slide.steps(v, ctx) -> [{at, text}]`) plays each step on its words
(`app/core/filmsay.js`). Nothing new to write: the script card's "one sentence per part" is enough.

**A layout per beat** arranges the parts on the board; `make` picks one for every beat (`tools/slk_filmauto.py
auto_layout`), never the same twice in a row; a script may name one (`"layout": "side"`) but never needs to.
`python3 slk.py card layouts` lists them; the gallery plays them.

| Layout | What it draws | Fits |
|---|---|---|
| `word` | the title on screen from the start (its words pop in within the first second, each lifted as the voice says it); or a rule's key word large above its card | title, one rule card |
| `bleed` | the book page fills the screen, blurred, greyed and shaded from the first frame around its sharp picture, a ring draws round it, the rule as a caption band | a picture with its rule / trick (needs a crop) |
| `side` | the picture on the reading-start side, the rule building card by card on the other (a wide picture across the top, the cards under it) | a picture and up to 3 light items |
| `zoom` | two-plane camera into the book page (never readable: blurred and veiled from the first frame, only the picture sharp): a ring finds the picture, the page falls behind as the picture lifts off it | a cropped picture and a few items |
| `compare` | two items side by side, the first on the reading-start side (alone, it stands in the middle until the second comes), no frame round a column | a real comparison: two notions (two facts or definitions) |
| `stack` | two or three cards one under another, each sliding in when the voice names it, the one being said lit | a rule and its trick, a few cards that do not contrast two notions |
| `desk` | each part on a sheet of paper lying on the desk, tilted, settling flat while it is read | a question, one item, the recap |
| `card` | one part at a time, centred, a drifting camera, a Ken Burns on pictures (every layout's fallback) | anything |

A layout is one folder, `film/layouts/<name>/`:

| File | What it holds |
|---|---|
| `layout.json` | `name`, `version`, `label` {ar, fr, en}, `about` (+ `about_ar`, `about_fr`), `when`, `fits` (the beat shapes it draws: title, recap, question, busy, picture, picture_rule, picture_only, two, rule, rules, any), `rank` (1 first … 9 last), optional `needs: ["crop"]`, `host` (off \| explain) and `together` (true: the parts stay on the board together, so a part the voice never names comes right after the one before it, 0.45 s, never late into an empty board; side, zoom, compare, stack). Shape: `LAYOUT_SCHEMA` in `tools/slk_filmkit.py` |
| `layout.js` | `SLK.filmLayouts.<name> = function (parts, lc) -> {html, cls?}`: pure of `lc.t` (the same purity check as effects). `parts`: each part's kind, item type, picture, `at` / `end`, `on` (its entrance), `local`, `shown`, `cur`; `lc`: lang, dir, rtl, light, `cam` (false when the beat's own effect moves the camera), t, base (seconds), the helpers `slide(j)` (the part drawn by its component, steps on the voice, key words lit), `pic`, `region` (the page around a crop), `slot`, `said`, `keys`, `mark`, `frame`, `fx` |
| `layout.css` | every selector starts with `.fl-<name>`; light mode: `.fl-<name>.fl-lite` |
| `golden/<case>.json` | `{about, lesson, beat, base, t: [..], light?}`; the tests keep `<case>.out.json` (`SLK_UPDATE_GOLDEN=<name> node tests/run.mjs`) |

**Quality rules** (a frame-by-frame review of two real films; `tests/filmqa.test.mjs`, `tests/test_filmqa.py`): the
page around a book picture is never readable (blurred, greyed, veiled from the first frame: its other texts and a
site's mark never show); nothing waits where a part will come (no empty dashed frame: an empty area, at most a soft
borderless shade); a slide's opening (its first line, option or row) comes within a second of its part however long
the part is said; the recap's rows come at once, a row the voice names when it is said; an effect that lands on the
board finds free space (the recap's stamp on the heading's line, `ctx.recap`); words on the 1080p frame are 24 px or
more; the caption is the scene's own pill on every look (a look's `style.css` never restyles `.fs-cap`; contrast 7:1
or more). `python3 slk.py film-qa <unit>` measures a film page frame by frame (each beat at 12 moments
as the MP4 export draws it, `?qa=1`) and fails on a board empty for more than a quarter of its narration, an empty
dashed frame, small words, a weak caption, an answer seen before its moment (`answer_leak`: a component's
`slide.ask` and its `data-ans` marks, `components/README.md`), a rule, a question or a key word under its size, a
small card in an empty board or a book picture past its own pixels (the scene's standards, below).

The camera never sits still on a book picture (a push or pan in every layout), and stands back when the beat names a
camera effect (`push_in`, `ken_burns`). A stage effect that owns the board (a train of dates, a spotlight, a map)
keeps the `card`. The host is off where the layout fills the screen (`bleed`, `compare`) and, on an explain beat (a
rule, a fact, a book picture; never a question), a little bigger and pointing at each part as the voice names it.
Light mode: no blur, no 3D, entrances at once.

## The scene: a framed board, captions on the stage, illustrations, moments (contract §8.23)

**The stage** is 1280 × 720 (the MP4 is the stage at 1.5). On every beat of every look: the look's backdrop, a framed
board (`.fs-panel`; a look with its own board hides it), a **top row** (the film's ribbon and the book's page chip at
the reading start, the star counter at the other end), the **board's area** (`SLK.film.AREA`: x 56, y 78, 1168 × 496:
everything a slide, a layout or an effect shows lives in it) and the **caption pill** at the foot, under the area: the
sentence being said, the word being said lit, the words to come lighter, the host's name on a tag. Nothing ever scales
the board to make room: room is cut from the area (the host's column on the title and the recap, the question's column,
an effect's `"room"`, an illustration's column), so the words keep their size. `app/core/filmscene.js` draws it.

**Sizes** (px on the 1080p frame = stage px × 1.5): a rule's words 56 and more when the card is the beat's subject, a
question 52, its options 44, a key number or key word 120 and more, nothing under 24; the content's box covers 35 % of
the area at least (aim for 70-85 %). `python3 slk.py film-qa <unit>` measures all of it and fails otherwise.

### Illustrations (`"art"`)

A beat of the film script, or a lesson item, may show drawings that stand large on the board beside the text:

```json
{"id": "b3", "items": [], "text": "…دُق، دُق، دُق!", "art": [{"sprite": "child_sit_girl", "glow": true}, {"sprite": "heart"}]}
```

`"side": "start" | "end"`, `"size": 0.15-1` (of the area's height), `"when": "<a word of the narration>"` (it comes when
the voice says it), `"glow": true` (a soft pulsing light where the drawing has one: a hand on a chest), `"at": [x, y]`
(a free place) are optional; at most 3 on a beat. The kit gives them life: a spring entrance, breathing, a contact
shadow, a look toward the middle of the board, a heart's own beat. **A script needs none of it**: `make` picks the
drawings whose tags are among the words the voice says on the beat (`tools/slk_art.py auto_art`).

A name is looked for, in this order:

1. **the unit's own `art/` folder** (`subjects/<subject>/<unit>/art/<name>.png`, `.svg` or `.webp`, a transparent
   background): a parent or an assistant drops pictures there (later, a generator writes them there too). An optional
   `art/art.json` describes them: `{"sprites": {"<name>": {"tags": {"ar": ["قلب"], "fr": ["coeur"], "en": ["heart"]},
   "credit": "…", "source": "parent" | "pack" | "generated", "glow": [0.5, 0.4], "faces": "left", "beat": true}}}`
   (every key optional; without tags, the file's name is its tag). They stay in `subjects/` (never shared).
2. **the kit's packs**, `film/art/<pack>/`: one folder per pack, like the looks and the hosts.

| File | What it holds |
|---|---|
| `pack.json` | `name` (= folder), `version`, `label` {ar, fr, en}, `about` (+ `about_ar`, `about_fr`), `licence` {name, credit, url?}, `drawing: true` (drawings, never a photo of a real person), `sprites`: {`<name>`: {`file`, `size` [w, h] (the SVG's viewBox, the PNG's px), `anchor` [x, y] (where it stands, 0..1), `faces` (left \| right \| front), `kind` (character \| object), `label`, `tags` {ar, fr, en} (the words a narration says when this picture fits; matched without vowel marks or accents), `glow`? [x, y], `beat`? (it pulses like a heart), `for`? (f \| m)}}. Shape: `PACK_SCHEMA`, `SPRITE_SCHEMA` in `tools/slk_art.py` |
| `<name>.svg` / `.png` | one transparent picture per sprite, the figure only (no text, no ground shadow: the film adds a contact shadow); SVG without scripts, events or links; 60 KB a sprite, 400 KB a pack (a film page carries the sprites it shows as `data:` URLs) |

`python3 slk.py bundle` checks every pack and puts it in `app/filmkit.js`; `python3 slk.py card art` lists every sprite
with its tags. The kit's own `demo` pack is drawn in code (MIT): `heart`, `child_sit_girl`, `child_sit_boy`,
`child_sleep`, `stopwatch`, `fingers`, `stethoscope`. Quality bar for a pack: soft shading, highlights, one light,
no flat outlined clip-art.

### Book pictures

A book picture is never drawn past its own pixels × 1.25 on the 1080p frame (a small crop is a small print, never a
pixelated hero). It shows as **a print from the child's book** (`lc.print`, `SLK.film.bookPrint`: a white border, a
little tilt, the tag «مِنْ كِتابي» / « Dans mon livre », its words under it) beside the cards and the illustrations;
`bleed` and `zoom` keep the blurred page behind it. A print drawn above its own size gets a very light soften (it
takes the print screen's dots away; measured on halftone scans), one at its own size or smaller none.

### Moments (effects with their own room)

| Effect | What it stages | make adds it when |
|---|---|---|
| `sound_pills` | a sound word in big glossy pills at the board's foot, each popping when the voice says it («دُق! دُق! دُق!») | the narration repeats a short word three times in a row |
| `counter` | a very big number counting on the voice's own numbers, then the operation card («80 = 2 × 40») with its unit | the narration counts three numbers or more with one step (and a later number is 2-10 times the last) |
| `key_pill` | the rule's 1-3 key words in a big pill, an icon | a rule or trick card ends with a colon and 1-4 words |
| `dot_trail` | a line from one illustration to the other, dots travelling along it | a beat with a drawing whose narration says something goes from one to the other |

An effect that needs room on the board says so in `effect.json`: `"room": {"side": "top" | "bottom" | "start" | "end" |
"all", "share": 0.15-0.8, "wide"?: true}`. The scene cuts that rectangle out of the area and gives it to the effect
(`ctx.fx.room(ctx)`; `ctx.fx.area(ctx)` is what the content keeps; `ctx.actors` are the illustrations' boxes and glow
points; `ctx.fx.cue(ctx, word, nth)` is when the voice says a word, 0..1 of the beat, null in a golden). An effect
never scales the board, and draws nothing over the top row (y < 74) or the caption (y > 578). `"top": true`: the effect
draws the top row itself (`part_banner`).

## A look: `film/styles/<name>/` (`name` = `[a-z][a-z0-9_]+`)

| File | What it holds |
|---|---|
| `style.json` | `name` (= folder), `version`, `label` {ar, fr, en}, `about` (one line, English, for the cards), `palette` {bg, ink, accent, muted, card} (`#rrggbb`), `fonts` (only the app's fonts — Readex, Baloo, Scheherazade, JetBrains Mono — or system fonts; nothing is downloaded; a film page embeds Baloo when it is named), `caption` {position: below \| over, size: s \| m \| l}, `frame` (what the background shows), optional `dark: true`. Shape: `STYLE_SCHEMA` in `tools/slk_filmkit.py` |
| `style.css` | every selector starts with `.fs-<name>` (the stage) or `.fs-<name>-page` (the player around it: the caption `.fu-cap`). Set the variables effects read: `--fs-accent`, `--fs-ink`, `--fs-muted`, `--fs-sheet` (a page that turns), `--fx-chalk`, `--fx-sheen`, `--fx-stamp-blend`. Light mode: rules under `.fs-<name>.fs-light` (no shadows, no textures). Textures only as `data:` URLs or gradients; no `@import`, no `@font-face` |
| `bg.js` | optional: `SLK.filmStyles.<name>.bg = function (time, ctx) -> html` — the background as a pure function of the film's seconds (`ctx` = {lang, dir, light, w: 1280, h: 720, fx}). Same time → same HTML; a fixed hash, never `Math.random`; move nothing when `ctx.light`; quantise time (about 10 steps a second) so the layer is not rewritten every frame |
| `golden/<case>.json` | `{about, lesson, beat, t, times, light?}`; the tests keep `<case>.out.json` (the whole stage) |

The stage is drawn in four layers (`app/core/filmstage.js`): `.fs-bg` (your background), `.fs-board` (the
components' slides: `.sl`, `.sl-head`, `.sl-card`, `.sl-badge`, `.sl-title-main`…), `.fs-band` (an effect's own text)
and `.fs-over` (an effect's overlay). Restyle the shared `.sl-*` classes; on a dark look, check every component's
slide for contrast (the cards stay light paper).

## An effect: `film/effects/<name>/`

| File | What it holds |
|---|---|
| `effect.json` | `name`, `version`, `kind` (entrance \| emphasis \| transition \| camera), `target` (text: it draws a text; stage: it moves the board and draws an overlay), `window` [a, b] (the part of the beat it plays in: `p` = 0 → 1 between `t` = a and b), `heavy` (true when it blurs, turns in 3D or redraws much), `label` {ar, fr, en}, `about`, `params` (a schema: `{"type":"object","properties":{…}}`, every property with a `default`; texts with `maxLength`). Shape: `EFFECT_SCHEMA` |
| `effect.js` | `SLK.filmfx.<name> = function (p, params, ctx) -> {style?, html?, cls?, bg?}`: a pure function of `p` (seek-safe: no timers, no clock, no `Math.random`; `ctx.rng` is seeded); `params` come with their defaults; escape every text with `ctx.fx.esc`; `ctx` = {lang, dir, digits, text (target text: the title, the slide's heading, or `params.text`; its digits already set), parts (a sequence's steps, oldest first), recap (true on the closing recap: its rows fill the board's width; find free space), light, seed, t, w, h, fx: the helpers clamp, mix, ease, easeIn, easeInOut, smooth, spring(u, response, damping), settle(p, response, damping, span), n(x, d) (a short number), clusters, words, isArabic, kashida(word, n), stretchable, longest, findWord, hand(rng, w, h, wob), esc, pick(ctx, {ar, fr, en}) — app/core/filmstage.js}. Text target: `html` replaces the text, `style`/`cls` go on its element. Stage target: `style` on the board, `html` in the overlay, `bg` on the background |
| `effect.json` (optional keys) | `when` (one line: when to use it, shown by `card effects`), `auto: "question"` (the film adds it by itself to question beats; see below), `sfx` (its sounds: `[{"at": 0..1 of its window, "sound": whoosh \| click \| chime \| shimmer \| pop, "gain"?: dB, "each"?: "second"}]`) |
| `effect.css` | optional; every selector starts with `.fx-<name>` |
| `golden/<case>.json` | `{about, lang, text, parts?, params, light?, p?}` where `p` is a **list** of values 0..1 (`[0, 0.5, 1]`; default: ten values from 0 to 1); the tests keep `<case>.out.json` |

Rules the tests check (`tests/filmkit.test.mjs`, `tests/test_filmkit.py`):
- **Pure**: `python3 slk.py bundle` reads the code's tokens and refuses the clock, chance, timers, the page and the
  network in any spelling (`Math["random"]`, `performance.now()`, a name built from strings in `[ ]`, `\u` escapes).
- **Same p → same output**, in two fresh contexts; no `NaN`/`undefined`.
- **p = 1 is the rest**: the same for any later p, nothing half shown (no blur, no `opacity:0.…`, no hidden letters);
  an entrance ends on the plain text; a transition leaves nothing.
- **Escaped**: a hostile text or param never reaches the page as markup.
- **Light mode** (the player's slow-frame switch, `prefers-reduced-motion`, `?light=1`): a `heavy` effect is only a
  fade of its rest (of its start, for a transition) — `fxRun` does it; keep `heavy` honest.
- **RTL and LTR**: every effect works in Arabic and French. Arabic letters stay joined: never split a word into
  several elements; reveal a word whole (a clip from its right edge), or by grapheme cluster (`fx.clusters`: a
  letter with its vowel marks). A kashida goes at a joint (`fx.kashida`), never inside lam-alef. Timelines run right
  (oldest) to left in Arabic.
- `"custom"` is not a module name: it is kept for beats made by hand (creative mode); the checks pass its `params`
  and the beat's `custom` object through untouched, and `SLK.film.custom(beat, lesson, ctx, t, opts) -> {bg?, board?,
  band?, over?}` draws it once a script defines it (until then: the beat's plain frame). `app/ui/creative.js` defines
  it: creative mode (contract §8.11, `skills/study-loop/references/creative-film.md`) runs a hand-made scene in a
  sandboxed frame. A scene that proved itself (its words and numbers from `api.data`, the same rules: pure of `t`,
  still at the end, Arabic whole) is the best start for a new effect folder here: port `scene(t, el, api)` to
  `SLK.filmfx.<name>(p, params, ctx)`, its data to `params`, add goldens, and open a pull request.

Then, from the kit folder:

```bash
python3 slk.py bundle                       # regenerate app/filmkit.js (never edit it by hand); bundle --check
SLK_UPDATE_GOLDEN=<name> node tests/run.mjs # write your goldens, then read them
python3 slk.py card effects                 # read your line as a model will
python3 slk.py film-gallery                 # site/film.html: see it move next to the others
node tests/run.mjs && python3 -m unittest discover tests
```

Quality bar: light, depth, materials, soft shadows, texture, considered type and timing — not flat clip-art. The
owner's signature effects from the older film pipeline (`tools/fx/*.js`, `tools/motion.js`) are a good source of ideas:
springs that settle, presence (enter/exit windows), seeded noise, two-plane camera.

## Question beats, sounds and the default background

- **Question beats, by themselves.** A beat whose last part is a choice, true / false or cloze item gets, after its
  narration, 5 s of thinking time (`countdown_ring` and `your_turn`: «دَوْرُكِ!» / «دَوْرُكَ!» when the player knows
  the child, else «دَوْري!») and then its answer (`answer_reveal`, then `star_reward`: a star flies into the counter,
  which stays on every beat). `SLK.film.quizPlan` (`app/core/filmstage.js`; twin `tools/slk_film.py quiz_plan`) picks
  the beats; `compose(…, {quiz, base, stars, hud})` draws them in the `.fs-quiz` layer. It is not a beat effect, so it
  never counts toward "effects on half the beats". `"quiz": false` in the script or outline (or `?quiz=0` on a film
  page) turns it off. A beat with `pause_card` (a mock exam's questions on paper) stops the player at its end.
  A beat's own `"quiz": false` has no question flow; `"quiz": "ask"` is a mock exam's question (the item as on paper,
  the thinking time, no answer): `slk.py review <subject>` uses both for its exam and its key (contract §8.20).
- **Sounds.** `app/core/filmsfx.js` (twin `tools/slk_sfx.py`) synthesises five quiet sounds and places them: a soft
  whoosh when a beat starts, a shimmer on the opening title, a click each second of a countdown, a chime when a star
  pops, and what an effect's `sfx` lists. Sparse (at most 0.35 cues a second in any 10 s, 1.2 s apart; a countdown
  counts once) and 11 dB under the narration. The film page plays them (WebAudio, a mute button, none in light mode);
  `slk.py video --mix` puts them in the MP4's sound (`--no-sfx`: without).
- **The default look moves a little.** `clean` has a `bg.js`: three soft colour fields that drift over 70–110 s, a
  faint dot pattern and a floor glow; colours by subject (history, science, math, arabic…), turned per part (the
  beat's skill); still in light mode.


## A host (avatar): `film/avatars/<name>/`

The film's **host** is a small character beside the board who talks to the child (the owner's films had one: the
hoopoe هُدى, who talks, cheers and says goodbye). One folder per avatar, like the looks and effects: anyone can add
theirs. An avatar is a **character**: its pictures and its `persona` (its name, how it talks, its own lines, its
voice). The kit has `finch` (Zaza, a curious finch who learns with the child) and `huda` (a hoopoe teacher). A film
names its host at film level, `"host": "<name>"` or `"host": "none"` in `film-script.json` or the outline; left out,
the parent's choice in the app (Settings → the films' host, kept on the device) decides, then the kit's
(`app/config.js` `filmHost`), then **auto**: the kit's own `finch`, and **no host in maths**.
`python3 slk.py card avatars` lists them; `site/film.html#hosts` shows every pose and every character's lines.
Contract: `docs/ARCHITECTURE.md` §8.18 (the layer) and §8.22 (the character).

What the host does (`app/core/filmhost.js`, the `.fs-host` layer): it stands at the end of the reading line (left in
Arabic, right in French) on the back plane, in front of the framed board and under its content, and never on the
board's area. Children looked at a talking character instead of the board, so it is modest and still while the board
explains (118-124 px: in the caption's row, beside the pill; only its mouth moves, with the voice: a recorded clip's
own levels, else the narration's sentences), and big where it is the moment: about 40 % of the frame on the title
and 37 % on the recap (the area leaves it a column), 28 % at "your turn" (it thinks above the countdown ring, in the
question's column; the badge says its own words) and when it cheers on a star (a word of its own praise in a small
bubble); it points at a book picture, waves goodbye at the end. It steps out of a beat with a dense
board (a table, a text, many words) or a stage effect that owns the whole stage (spotlight, timeline_train…; it stays
with push_in, where it softens with the background, ken_burns, part_banner and every effect that draws in its own
room). The board is never scaled for it. It is never an effect: it does not count toward "effects on half the beats".
Light mode: one still pose, no bubble.

What its character does: `python3 slk.py card script [--host <name>] [--lang ar|fr|en]` gives the assistant the
host's persona, so the narration is written in its voice; `make` adds its greeting before the title beat's words and
its sign-off after the last beat's when the script has none, prints its praise on the recap's stamp, records with
its voice and voice direction, and writes `"host": "<name>"` in `film.json` (the film says that character's words).

| File | What it holds |
|---|---|
| `avatar.json` | `name` (= folder; not `none` or `auto`), `version`, `label` {ar, fr, en}, `about` (+ `about_ar`, `about_fr`), `licence` {name, credit, url?}, `drawing: true` (a drawn character, never a photo of a real person), `size` [w, h] (px, every frame), `anchor` [x, y] (the feet, 0..1 of the box), `faces` (left \| right: the way the drawing looks; the film mirrors it toward the board), `poses` {idle (1-2), talk (2-4: mouth a little, more, most open), cheer (1-4), point? (1-3: 2nd frame with the mouth open), think? (1-2: while the child answers; without it the host points), blink? (1), wave? (1-4: the goodbye; without it the host cheers)}: lists of files, and `persona` (below). Shape: `AVATAR_SCHEMA` in `tools/slk_avatars.py` |
| `persona` (in `avatar.json`) | `name` {ar, fr, en}; `gender` (f \| m: its own first-person words, «أَنا مُتَأَكِّدَةٌ»); `voice` {`name`: a Gemini prebuilt voice, `style`: one short line of plain English, letters and commas only, a direction for the recording that is never spoken}; `about` {en, ar?, fr?}: one paragraph for whoever writes the narration (tone, energy, humour, favourite images); `calls` {lang: what it calls the child}; `lines` {lang: {`greeting`, `signoff`, `turn` (≤ 24 letters), `catchphrase`?, `praise` [2-6, one ≤ 24 letters], `retry` [2-6]}} for each language it speaks (one at least). A word said to the child: `{girl\|boy\|unknown}`; Arabic fully vowelled. Shape: `PERSONA_SCHEMA` |
| `art/*.svg`, `art/*.png` or `art/*.webp` | one picture per frame, a transparent background, the character only (no text), clean edges; SVG without scripts, events or links to other files; PNG and WebP with alpha, exactly `size`; ≤ 200 KB each, ≤ 600 KB in all (every film page carries its host's pictures as `data:` URLs) |
| `golden/<case>.json` | `{about, lang, role (title \| recap \| beat), dur, first?, last?, talk?, env?, text?, point?, quiz?, say?, light?, times}`; the tests keep `<case>.out.json` (the host layer at each second) |

Add yours (the review checklist is in `CONTRIBUTING.md` "A film host"):

```bash
python3 slk.py avatar new owl_pen           # film/avatars/owl_pen/: a working starter, bundled, its goldens written
# replace art/* with your drawings; rewrite avatar.json: label, about, licence, and its whole "persona"
python3 slk.py avatar check                 # the contract, picture by picture and line by line
python3 slk.py bundle                       # app/filmkit.js
SLK_UPDATE_GOLDEN=owl_pen node tests/run.mjs
python3 slk.py film-gallery                 # site/film.html: its poses, its moments, its lines
python3 slk.py card script --host owl_pen   # what an assistant reads before writing in its voice
```

Pictures: draw a character (an animal, a robot, a creature, a person drawn by hand or modelled in 3D), never a photo
of your child or of anyone; no child's name in it. An avatar is shared with every film and every family, so it
carries a licence that allows it: your own drawing (`"own"` and your credit), CC0, or CC BY with the author's credit
and `url`.
