# Creative film mode (read only when the parent asked for it)

Hand-made scenes cost tokens: write one only for a beat the parent ALLOWED (the storyboard's copied lines say
`Creative mode: ALLOWED … only for b6, b7`). Everything else stays named effects (`card effects`).

## 1. Outline, then the parent

`"mode": "creative"` at the film level; a beat that gets a scene: `"effect": "custom"` (no params), its intent says
what the scene shows. Run `slk.py storyboard`: the parent sees the cost (a few minutes of your work) and answers
*allow* or *the usual slides*. NOT allowed, not answered yet, or a beat removed: write no scene; it plays its slide.

## 2. The scene file: `creative/<beat id>.html` next to the outline

One file, three parts: optional `<style>`, optional markup, ONE `<script>` that defines

```js
function scene(t, el, api) { return "<svg viewBox=\"0 0 1280 720\">…</svg>"; }
```

- `t`: the beat's time, 0 → 1 (it can go past 1 while the beat holds). Return an HTML string (set into `el` only
  when it changes) or change `el` yourself. Same `t` → same picture, from any earlier `t` (seek, pause, export).
- Finish every reveal by about t = 0.9: from t = 1 nothing moves, nothing is half shown or blurred. The check draws
  t = 1.4 too: **clamp every term that uses `t`**, idle ones included (a twinkle `Math.sin(api.clamp(t) * 20)`, never
  raw `t`). No CSS `animation`/`transition`/`@keyframes`, no `<animate>`: only `t` moves things.
- Words at least 22 px at 1280 × 720 (32+ for titles); Arabic vowelled; numbers with `api.num(n)`; RTL: the oldest on
  the right; `text-anchor="middle"` in SVG reads the same in both directions.
- `api`: `w`, `h` (1280, 720), `lang`, `dir`, `light` (reduced motion: move less), `palette` {bg, ink, accent, muted,
  card} of the film's look (default: bg #faf6ef cream, ink #2b2620, accent #0b6e60, muted #6b6257, card #ffffff;
  white or pale glows vanish on the cream: use the accent, or a dark halo), `font`, `data` (the beat's `custom.data`), `phase(t, a, b)`, `ease`, `easeIn`,
  `easeInOut`, `smooth`, `spring(u, response, damping)`, `settle(p)` (a spring exactly at rest at 1), `mix`, `clamp`,
  `rng(seed)` (seeded random), `esc(text)` (escape every text you put in markup), `make(tag, attrs)`.
- Not allowed (the check refuses the scene; the beat plays its slide): `Math.random` (use `api.rng`), `Date`,
  `performance`, timers (`setTimeout`, `setInterval`, `requestAnimationFrame`), `fetch` and any network or web
  address, `eval`/`Function`/`import`, `window`, `document`, `top`, `parent`, `self`, `location`, storage, cookies,
  `.constructor`, names starting `__slk`, `<script>`/`<iframe>`/`on…=` in strings, `url(…)` other than `data:`,
  regular expressions and `RegExp`, `\u` in names, `.animate()`. Loop bodies always in `{ }`. At most 20 KB, 1,500
  elements. `api.make` makes drawing elements only (no links, forms, frames, media).
- **Make it worth its cost** (a flat two-tone sketch is worse than the slide it replaces): fill the 1280 × 720 frame
  (nothing important in the outer 40 px or clipped at the top), give things material and light (gradients, a soft
  shadow, depth), and SHOW the taught content itself — the sentence the three questions make, each event's name
  next to its year — not a label about it. Something on screen from t = 0 (no blank first third). Leave room for
  every word: words never overlap.

## 3. Where it runs, what is checked

The app never runs a scene in its own page: a sandboxed iframe (`allow-scripts` only: no storage, no cookies, no
page around it, no popups, no navigation) with a policy that blocks every network request, talking by
`postMessage` only (`{seek: t}` → `{ready}` / `{error}`); the page forbids any navigation of the frame. `slk.py video`
(and `storyboard`) read the files and run only the static check. **Then run `python3 slk.py scene-check
outline.json --frames frames/`**: it runs every scene as the app does (a Chrome on the computer), warns on words
over words and words cut by the edge, and saves t = 0, 0.5, 1 as PNGs — look at them before you hand the film over. The page then checks each scene before showing
it: t = 0.3 twice → the same DOM, t = 1 and 1.4 the same, words whole and large enough, each frame under 150 ms; an
endless loop is stopped. Any failure → the beat's normal slide, and a plain note on the storyboard.

## 4. Two short examples

```html
<script>
function scene(t, el, api) {            // a word that grows in, then rests
  var s = api.settle(api.phase(t, 0.1, 0.6));
  return '<svg viewBox="0 0 1280 720"><text x="640" y="380" text-anchor="middle" font-size="' + (40 + 60 * s).toFixed(1) +
    '" fill="' + api.palette.accent + '">' + api.esc(api.lang === "ar" ? "الزَّمان" : "le temps") + '</text></svg>';
}
</script>
```

```html
<script>
function scene(t, el, api) {            // dates on a line, oldest on the right in Arabic
  var Y = [1945, 1954, 1962], out = "", rtl = api.dir === "rtl";
  for (var i = 0; i < Y.length; i++) {
    var p = api.ease(api.phase(t, 0.15 + i * 0.2, 0.35 + i * 0.2)), x = rtl ? 1080 - i * 400 : 200 + i * 400;
    out += '<g opacity="' + (p >= 1 ? 1 : p.toFixed(3)) + '"><circle cx="' + x + '" cy="360" r="14" fill="' + api.palette.accent +
      '"/><text x="' + x + '" y="420" text-anchor="middle" font-size="36">' + api.num(Y[i]) + '</text></g>';
  }
  return '<svg viewBox="0 0 1280 720"><line x1="160" y1="360" x2="1120" y2="360" stroke="' + api.palette.muted + '" stroke-width="6"/>' + out + '</svg>';
}
</script>
```

Full examples: `examples/history-3ap-film/creative/b6.html` (a map of the passage's places), `b7.html` (a clock and a
dial of years). Then `slk.py video outline.json narration.json`; the film file and page carry the scenes.

## 5. Never in a lesson or a pack

Scenes live in the film's folder and in its film file on this device. `slk.py pack check` and `registry check`
refuse a lesson holding scene code (`scene_code`); packs hold no `.html`/`.js` files.

## 6. A good scene becomes everyone's effect

When a scene is reusable (its texts and numbers come from `api.data` or the slide), offer it to the project as an
effect module: `film/effects/<name>/` with `effect.json` (params with defaults), `effect.js`
(`SLK.filmfx.<name> = function (p, params, ctx) -> {html, style, cls, bg}`: the same pure-of-time rules) and
goldens, through a pull request (film/README.md). Then a cheap model only names it: `"effect": "<name>"`.
