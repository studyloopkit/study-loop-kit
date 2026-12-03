# Components: how to add one

A component is **one folder**, `components/<name>/` (`name` = `[a-z][a-z0-9_]+`). Nothing else names it.
Copy `classify/` and change it. Contract: `docs/ARCHITECTURE.md` §4.

## The files

| File | What it holds |
|---|---|
| `component.json` | `name` (= folder), `version`, `aliases`, `answer` (selected · produced · action), `marking` (auto · boxes · by_hand), `verb` {ar, fr, en}, `schema` (the item fields), optional `checks` (below), optional `"listen": false` (the play shell hides its Listen button: a timed reading), `card`, `example`. The full shape is `COMPONENT_SCHEMA` in `tools/slk_cmd_bundle.py` (in the app: `SLK.componentSchema`) |
| `sample.js` | optional `SLK.components.<name>.sample(item, rng, env) -> variant` (`env`: `null` or `{lesson, events}`, see `docs/ARCHITECTURE.md` §4). Deterministic: use only `rng()`, `rng.int/pick/shuffle/sample`. `item` already has its schema defaults. An item that cannot be shown gets `variant.problem` (a sentence for a model): the app's loader then rejects it and lists it in the fix request, and so does `slk.py check` (it runs the app's loader with Node). Set `variant.response` when the answer kind depends on the drawn task (paper records keep it), and `variant.helped: true` when the sheet prints its own help (its paper answer is then never "alone") |
| `paper.js` | `paper.render(v, ctx)` and `paper.key(v, ctx)`: HTML strings, no DOM. Optional `paper.points(v)` (default 1) and `paper.missing(v, ctx)` (a reason the item cannot be printed here, e.g. its picture is not on the device: the sheet leaves it out, points too) |
| `play.js` | `play.mount(el, v, ctx, report)`: build inside `el` only; call `report({correct, score, max, response, detail})` once. Optional `support: "oral_only"` / `"unknown"` and `by: "parent_tap"` / `"parent_override"` in the report when the adult judged a spoken answer (fact does); the shell keeps them. Throw when `v.problem` is set |
| `style.css` | optional; bundled as `SLK.components.<name>.css`. Prefix every rule with your own classes (`.c-<name>`, `.xx-…`). Mark a part that must stay with the one before it on paper with `break-before: avoid` |
| `slide.js` | `slide.render(v, ctx, t)` (HTML for a 1280 × 720 stage, revealed step by step in teaching order as `t` goes 0 → 1, answer shown at 1 with nothing left hidden or moving; pure function of `t`; escape everything; `dir`/`lang` on the root) and `slide.css`. Helpers: `SLK.film.steps/phase/ease/enter/size/pick`. Every component has one (`tests/film_slides.test.mjs` fails without it; the film would fall back to the paper view, scaled). Colours: plain ones inside `.sl-card` (a card stays light in every look), `var(--fs-accent)`, `var(--fs-muted)` or `currentColor` on the board, so a dark look (chalkboard) keeps them readable. Models: `classify/slide.js`, a generator's `column_arithmetic/slide.js` |
| `golden/<case>.json` | `{about, seed, lang, dir, digits, item}`, plus `"refused": true` for a broken item the app must reject (its views still print it, with a note in the key); the tests keep `<case>.paper.html`, `.key.html`, `.variant.json` |

## Classic scripts

Every JS file is a classic script: `(function (root) { var SLK = root.SLK = root.SLK || {}; … })(typeof globalThis !== "undefined" ? globalThis : this);`
and adds to `SLK.components.<name>` (create it if missing). No `import`, no `fetch`, nothing global besides that.

## Rules the tests check

- **Escape every lesson text.** In strings use `SLK.kit.show(text, ctx)` (escape + the lesson's digits) or
  `SLK.kit.esc(text)`. In `play.js` set text with `textContent` (use `SLK.kit.digits(text, ctx)`), never `innerHTML`.
- `paper.render` gives only the child's part: no item number, points or tick boxes (the paper shell adds them).
- `play.mount` must work at 360 px, with touch and mouse, in RTL and LTR. Use buttons (44 px+), `ctx.dir`.
  It shows its own check button; the shell shows "Next", records the first report and the help used.
- `ctx` = `{lang, dir, digits, g, number, points, t(key, vars), assetUrl}`. Shared words: `ctx.t("check")`. Words
  only your component needs live in your files, in ar / fr / en, first person for the child (`أَلْمِسُ…`, `Je classe…`).
  `ctx.assetUrl(path)` gives a picture's address or null (then show the text instead). The shells draw the item's
  own `media` picture above it: do not draw `item.media` yourself.
- **Checks across fields** that the schema cannot say go in `component.json` `"checks"`, run by both loaders (the
  app and `slk.py check`): `{"rule": "one_of", "field": "answer", "in": "options", "key": "text"}` (every answer
  text is one of the options, forgiving vowel marks, accents, case and punctuation) and
  `{"rule": "has_blank", "field": "text"}` (the text holds a `{blank}`) and `{"rule": "item_ref", "field": "from",
  "types": [...]}` (the id of another item of the lesson, of one of these types); an optional `"fix"` replaces the message.
  Finer problems (an answer that fits two options) come from `sample.js` `problem`: the app's loader and `slk.py
  check` (through Node) both see them.
- The hostile-text test replaces every text and every key of nested objects with an `<img onerror>` string (the
  same text always gets the same string, and a text with a `{blank}` keeps one). So keys inside nested objects
  cannot be fixed words (use a keyed object, like passage `questions`, or plain lists, like truefalse), and a text
  field needs `maxLength` ≥ 40.
- The `card`: ≤ 11 lines (the generated header and example make it ≤ 15). Line 1 = one-line purpose. Say every
  field, the limits, and the common mistakes. A cheap model given only the card must write a valid item.
- No internal words on screen (component, variant, support, evidence, barrier, JSON…).

## Commands

Then run, from the kit folder:

```bash
python3 slk.py bundle                 # regenerate app/components.js (never edit it by hand)
python3 slk.py card <name>            # read your card as a model will
SLK_UPDATE_GOLDEN=<name> node tests/run.mjs   # write only your goldens (or =1 for all), then read them
node tests/run.mjs && python3 -m unittest discover tests
```

Builders working in a scratch copy can use `python3 slk.py bundle --out PATH` and `--components DIR`.
