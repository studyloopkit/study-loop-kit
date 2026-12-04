/* Study Loop Kit — films: outline -> storyboard -> film page (plan §9, §7.3; contract §8.7). Pure: no DOM, no clock,
 * no storage. Mirrored in tools/slk_film.py (the same results on tests/fixtures/film/*.json, checked by
 * tests/test_film.py). Needs app/core/slk.js, schema.js, lesson.js (parse, trim), voice.js (lines, spoken) and kit.js.
 *
 * The assistant writes two small texts; code does the rest:
 *   outline   {"slk":1,"kind":"outline","lesson":"<lesson id>","title":"…","beats":[{"id":"b1","intent":"one line",
 *              "items":["a1","c3"],"component":"<optional>","effect":"<optional>","params":{}}],"style":"<optional>"}
 *              (python3 slk.py card outline; looks and effects: film/README.md, app/core/filmstage.js;
 *              "quiz": false turns off the question effects a question beat gets by itself)
 *   narration {"slk":1,"kind":"narration","outline":"<outline id>","beats":[{"id":"b1","text":"…"}]}
 *              only the beats the parent kept, in the kept order        (python3 slk.py card narration)
 *
 * SLK.film.outline(input, {lesson, registry}) -> {ok, outline, accepted: [beat id], rejected: [{id, index, errors}],
 *        repairs: [{kind, path, note}], errors: [{path, rule, expected, got, fix}], warnings: [{path, note}]}
 *        The forgiving reader of the lesson loader (whole text, ``` blocks, an object inside text). Repairs: "slk"
 *        and "kind" added, a missing beat id (auto-<n>), a number id, items written as one text ("a1, c3"), an
 *        intent on several lines, spaces and direction marks; unknown fields dropped (warnings). A beat is rejected
 *        for a bad or repeated id, no intent, an intent over 200 letters, more than 4 items, an item the lesson does
 *        not have. `component` is kept only when it draws every item of the beat ("title": a beat with no items).
 *        `style` (the film's look) and a beat's `effect` + `params` are checked against opts.kit (else SLK.filmkit):
 *        an unknown name or a bad param is dropped with a warning; "custom" (creative mode) passes through.
 *        ok = readable, kind outline, and at least one beat accepted.
 * SLK.film.narration(input, {outline}) -> the same shape, with `narration`: beats {id, text} in the film's order;
 *        a beat the outline does not have, a repeated id, an empty text or one over 700 letters is rejected.
 * SLK.film.outlineId(outline) -> its "id", else its "lesson"
 * SLK.film.film(outline, narration) -> [{id, intent, items, component?, text}]   narrated beats, narration order
 * SLK.film.words(text) -> number of words (runs without white space)
 * SLK.film.itemWords(item) -> words the item shows (SLK.voice.lines(item, true)), at most 60
 * SLK.film.beatSeconds(beat, lesson) -> an estimate before narration: the time to say 10 words plus one per 5 words its
 *                                items show (12 to 24 words, at the film's reading pace), 7-13 s
 * SLK.film.plan(outline, lesson) -> {beats: [{id, intent, items, component?, seconds}], total}
 * SLK.film.minutes(seconds, lang) -> "about 3 min 20 s" in ar | fr | en (Western digits)
 * SLK.film.result(outline, lesson, state) -> the few lines the parent copies for the assistant (English, the
 *        parent's comments as written). state = {order: [id], removed: {id: true}, long: {id: true},
 *        notes: {id: text}, approved: bool}
 * SLK.film.readSeconds(text) -> how long a narration text shows as a caption with no voice (≥ 4 s)
 * SLK.film.captions(text) -> [chunk]   sentences joined up to ~90 letters; SLK.film.captionAt(chunks, t) -> chunk
 * SLK.film.timeline(durations) -> {starts, total};  SLK.film.at(timeline, seconds) -> {index, t}
 * Drawing (pure HTML strings, every lesson text escaped; same t -> same HTML):
 * SLK.film.variant(item, lesson?) -> the variant a film shows (seed "film": the same draw every time; an item with
 *                                "from" is drawn with its lesson, so do_the_verb finds its source item)
 * SLK.film.slide(variant, ctx, t) -> the item's slide: components/<type>/slide.js, else its paper view, scaled,
 *        with the key from t = 0.65 (a component without slide.js still plays)
 * SLK.film.frame(beat, lesson, ctx, t, title) -> one beat's 16:9 frame (1280 × 720): its items one after the other,
 *        or the title card for a beat with no items
 * SLK.film.ctx(lesson, lang?) -> the ctx slides get (lesson language, direction, digits; film: true)
 * Helpers for slide.js files: phase(t, a, b) · ease(x) · steps(t, n, from?, to?) -> [0..1 per part] ·
 *        enter(p, dy?) -> inline style ("" when shown) · pick(ctx, {ar, fr, en}) · size(n, [[max, px], …])
 * SLK.film.css   the stage's own styles (the slides' shared classes .sl-*); each slide.js may add slide.css
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var ID_RE = /^[A-Za-z0-9_-]{1,24}$/;
  var MAX_BEATS = 60, MAX_ITEMS = 4, INTENT_MAX = 200, TEXT_MAX = 700, TITLE_MAX = 160, ITEM_WORDS_MAX = 60;
  var OUTLINE_KEYS = ["slk", "kind", "lesson", "id", "title", "style", "mode", "quiz", "host", "beats"];
  var BEAT_KEYS = ["id", "intent", "items", "component", "effect", "params", "custom", "media", "quiz", "layout", "art"];
  var MAX_MEDIA = 3, MAX_ART = 3;
  var NARRATION_KEYS = ["slk", "kind", "outline", "lang", "beats"];
  var NBEAT_KEYS = ["id", "text"];
  var WS = " \\t\\n\\r\\v\\f\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff";
  var WS_RUN = new RegExp("[" + WS + "]+", "g");
  var LINE_BREAK = /[\n\r\u2028\u2029]/;
  var BIDI_RE = /[\u202a-\u202e\u2066-\u2069]/g;
  var ITEM_SPLIT = /[\s,;،؛]+/;

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function has(o, k) { return isObj(o) && Object.prototype.hasOwnProperty.call(o, k); }
  function trim(s) { return SLK.lesson.trim(s); }
  function headCp(s, n) { var a = Array.from(s); return a.length > n ? a.slice(0, n).join("") + "…" : s; }
  function cpLen(s) { return Array.from(s).length; }
  // at most n letters, cut at the last space before the limit (never in the middle of a word), then "…"
  function headWords(s, n) {
    var a = Array.from(s);
    if (a.length <= n) return s;
    var cut = a.slice(0, n).join(""), sp = cut.lastIndexOf(" ");
    return (sp > n / 2 ? cut.slice(0, sp) : cut).replace(/[\s,،;؛:.\-–—]+$/, "") + "…";
  }
  function joinKey(p, k) { return p ? p + "." + k : String(k); }
  function joinIndex(p, i) { return p + "[" + i + "]"; }

  function got(v) {
    if (v === undefined || v === null) return "nothing";
    if (typeof v === "string") return v === "" ? "an empty text" : "«" + headCp(v, 40) + "»";
    if (typeof v === "number") return "the number " + String(v);
    if (typeof v === "boolean") return v ? "true" : "false";
    if (Array.isArray(v)) return "a list";
    return "an object";
  }
  function err(path, rule, expected, gotv, fix) { return { path: path, rule: rule, expected: expected, got: gotv, fix: fix }; }

  // text as written, without direction marks and outer spaces (repairs listed)
  function clean(s, path, repairs) {
    var out = s;
    if (BIDI_RE.test(out)) { out = out.replace(BIDI_RE, ""); repairs.push({ kind: "bidi", path: path, note: "direction control characters removed" }); }
    BIDI_RE.lastIndex = 0;
    var tr = trim(out);
    if (tr !== out) { out = tr; repairs.push({ kind: "trimmed", path: path, note: "spaces trimmed" }); }
    return out;
  }
  // an id: a number becomes text, Eastern digits become 0-9
  function cleanId(v, path, repairs) {
    if (typeof v === "number" && isFinite(v) && Math.floor(v) === v && v >= 0) {
      repairs.push({ kind: "id_text", path: path, note: "number written as text" });
      return String(v);
    }
    if (typeof v !== "string") return v;
    var s = clean(v, path, repairs);
    if (SLK.digits.hasNonWestern(s)) { s = SLK.digits.toWestern(s); repairs.push({ kind: "digits", path: path, note: "Eastern digits written as 0-9" }); }
    return s;
  }

  function parse(input) {
    var p = SLK.lesson.parse(input);
    if (p.ok && isObj(p.value)) {
      p.repairs = p.repairs.map(function (r) {
        return r.kind === "unwrapped" ? { kind: r.kind, path: r.path, note: r.note.replace(/^lesson /, "found ") } : r;
      });
    }
    return p;
  }

  function envelope(v, kind, res) {
    if (!has(v, "slk")) res.repairs.push({ kind: "added", path: "slk", note: "\"slk\": 1 added" });
    else if (v.slk !== 1) res.repairs.push({ kind: "slk", path: "slk", note: "\"slk\" set to 1" });
    if (!has(v, "kind")) { res.repairs.push({ kind: "added", path: "kind", note: "\"kind\": \"" + kind + "\" added" }); return true; }
    if (typeof v.kind === "string" && trim(v.kind).toLowerCase() === kind) {
      if (v.kind !== kind) res.repairs.push({ kind: "kind", path: "kind", note: "\"kind\" written \"" + kind + "\"" });
      return true;
    }
    res.errors.push(err("kind", "kind", "\"" + kind + "\"", got(v.kind),
      kind === "outline" ? "Send the film outline: {\"slk\":1,\"kind\":\"outline\",…} (python3 slk.py card outline)."
        : "Send the narration: {\"slk\":1,\"kind\":\"narration\",…} (python3 slk.py card narration)."));
    return false;
  }

  function unknownKeys(o, known, path, res) {
    Object.keys(o).forEach(function (k) {
      if (known.indexOf(k) < 0) res.warnings.push({ path: joinKey(path, k), note: "unknown field dropped" });
    });
  }

  function lessonItems(lesson) {
    var map = Object.create(null);
    (isObj(lesson) && Array.isArray(lesson.items) ? lesson.items : []).forEach(function (it) {
      if (isObj(it) && typeof it.id === "string" && !map[it.id]) map[it.id] = it;
    });
    return map;
  }

  // ------------------------------------------------------------------ looks and effects (film/README.md, contract §8.10)
  // the modules an outline may name: opts.kit, else SLK.filmkit (app/filmkit.js, generated from film/), else none.
  // A name the kit lacks is dropped with a warning (never a rejection): the film then plays its default look or no
  // effect. "custom" is kept for beats made by hand later (creative mode): its params and the beat's "custom" object
  // pass through untouched.
  var CUSTOM = "custom";
  function kitOf(opts) {
    var k = opts && isObj(opts.kit) ? opts.kit : SLK.filmkit;
    return { styles: isObj(k) && isObj(k.styles) ? k.styles : {}, effects: isObj(k) && isObj(k.effects) ? k.effects : {},
      avatars: isObj(k) && isObj(k.avatars) ? k.avatars : {}, layouts: isObj(k) && isObj(k.layouts) ? k.layouts : {} };
  }
  function namesOf(o) { var a = Object.keys(o).sort(); return a.length ? a.join(", ") : "none"; }
  function cloneJson(v) { return JSON.parse(JSON.stringify(v)); }

  function beatLook(b, path, kit, res, look) {
    var name = null;
    if (has(b, "effect") && b.effect !== null && b.effect !== "") {
      var en = typeof b.effect === "string" ? trim(b.effect).toLowerCase() : null;
      if (en === CUSTOM || (en && has(kit.effects, en))) name = en;
      else res.warnings.push({ path: joinKey(path, "effect"), note: "unknown effect " + got(b.effect) + " dropped: the beat plays without one (effects: " + namesOf(kit.effects) + ")" });
    }
    if (name) look.effect = name;
    if (has(b, "params") && b.params !== null) {
      var pp = joinKey(path, "params");
      if (!name) res.warnings.push({ path: pp, note: "params dropped: the beat has no effect" });
      else if (!isObj(b.params)) res.warnings.push({ path: pp, note: "params dropped: write them as an object {\"name\": value}" });
      else if (name === CUSTOM) look.params = cloneJson(b.params);
      else {
        var sch = kit.effects[name] && isObj(kit.effects[name].params) ? kit.effects[name].params : {};
        var props = isObj(sch.properties) ? sch.properties : {}, keep = {}, any = false;
        Object.keys(b.params).forEach(function (k) {
          var kp = joinKey(pp, k), val = b.params[k];
          if (!has(props, k)) { res.warnings.push({ path: kp, note: "unknown param dropped (" + name + " takes: " + namesOf(props) + ")" }); return; }
          if (typeof val === "string") val = clean(val, kp, res.repairs);
          var c = SLK.schema.check(props[k], val, { path: kp });
          if (!c.valid) { res.warnings.push({ path: kp, note: "param dropped, its default is used: expected " + c.errors[0].expected + "; got " + c.errors[0].got }); return; }
          keep[k] = cloneJson(val);
          any = true;
        });
        if (any) look.params = keep;
      }
    }
    if (has(b, "custom") && b.custom !== null) {
      if (isObj(b.custom)) look.custom = cloneJson(b.custom);
      else res.warnings.push({ path: joinKey(path, "custom"), note: "custom dropped: write it as an object" });
    }
    // a beat's layout (film/layouts/<name>/, contract §8.21): make picks one by itself; a script may name one
    if (has(b, "layout") && b.layout !== null && b.layout !== "") {
      var ln = typeof b.layout === "string" ? trim(b.layout).toLowerCase() : null;
      if (ln && has(kit.layouts, ln)) look.layout = ln;
      else res.warnings.push({ path: joinKey(path, "layout"), note: "unknown layout " + got(b.layout) + " dropped: make picks one (layouts: " + namesOf(kit.layouts) + ")" });
    }
    // a beat's own question flow (a review film, contract §8.20): false = none on this beat (its slide shows the
    // answer by itself); "ask" = a mock exam's question: the item as on paper (no key), the thinking time, no answer
    if (has(b, "quiz") && b.quiz !== null) {
      if (b.quiz === false || b.quiz === "ask") look.quiz = b.quiz;
      else res.warnings.push({ path: joinKey(path, "quiz"), note: "quiz " + got(b.quiz) + " dropped: write false (no question flow on this beat) or \"ask\" (a mock exam's question)" });
    }
  }

  function registryOf(opts) {
    if (opts && isObj(opts.registry)) return opts.registry;
    return SLK.specs || {};
  }

  function newResult(key) {
    var r = { ok: false, accepted: [], rejected: [], repairs: [], errors: [], warnings: [] };
    r[key] = null;
    return r;
  }

  // a beat id: written, a number, or made (auto-<n>); null when the beat must be rejected (the message is pushed)
  function beatId(b, i, path, taken, res, errs, auto) {
    var p = joinKey(path, "id");
    if (!has(b, "id") || b.id === "" || b.id === null) {
      if (!auto) { errs.push(err(p, "required", "a beat id of the outline", "nothing", "Give each beat the id it has in the outline (b1, b2…).")); return null; }
      var id = "auto-" + (i + 1);
      while (taken[id]) id += "x";
      res.repairs.push({ kind: "auto_id", path: p, note: "missing id set to " + id });
      return id;
    }
    var v = cleanId(b.id, p, res.repairs);
    if (typeof v !== "string" || !ID_RE.test(v)) {
      errs.push(err(p, "pattern", "an id of 1-24 letters A-Z, digits, - or _ (b1, b2…)", got(v), "Name the beat b1, b2… (Latin letters and digits only)."));
      return null;
    }
    if (taken[v]) {
      errs.push(err(p, "unique", "an id no other beat has", got(v), "Give this beat its own id; ids are never used twice."));
      return null;
    }
    return v;
  }

  // a beat's book pictures (contract §8.13): one picture or a list of up to 3, each checked by SLK.lesson.media, the
  // path a photo next to the lesson file -> the accepted pictures as a list (errors pushed to errs)
  var SAFE_PATH = /^(?![\\/])(?!.*(^|[\\/])\.\.([\\/]|$))(?!.*:)[^\u0000]+$/;
  function beatMedia(b, path, res, errs) {
    var out = [];
    if (!has(b, "media") || b.media === null) return out;
    var mp = joinKey(path, "media"), many = Array.isArray(b.media), list = many ? b.media : [b.media];
    if (list.length > MAX_MEDIA) {
      errs.push(err(mp, "maxItems", "at most " + MAX_MEDIA + " pictures in a beat", list.length + " pictures", "Split this beat in two, or show fewer pictures."));
      return out;
    }
    list.forEach(function (m, k) {
      var pp = many ? joinIndex(mp, k) : mp, r = SLK.lesson.media(m, pp, res.repairs), bad = r.errors.slice();
      var img = isObj(r.value) ? r.value.image : undefined;
      if (!bad.length && (typeof img !== "string" || trim(img) === "" || !SAFE_PATH.test(img))) {
        bad.push(err(joinKey(pp, "image"), "path", "a photo next to the lesson file (\"sources/p21.jpg\")", got(img),
          "Copy the photo into the lesson's folder (sources/) and write its path from there."));
      }
      if (bad.length) { bad.forEach(function (e) { errs.push(e); }); return; }
      out.push(r.value);
    });
    return out;
  }

  // a beat's illustrations (contract §8.22): "art": [{"sprite": "<name>", "side"?: start | end, "size"?: 0.15-1, "at"?:
  // [x, y], "when"?: a word of the narration, "glow"?: true | [x, y], "beat"?, "flip"?}] (a name alone is fine), at
  // most 3; a bad one is dropped with a warning. Twin of beat_art in tools/slk_film.py.
  var ART_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,40}(\/[A-Za-z0-9][A-Za-z0-9_-]{0,40})?$/;
  function unit01(v) { return Array.isArray(v) && v.length === 2 && v.every(function (x) { return typeof x === "number" && isFinite(x) && x >= 0 && x <= 1; }); }
  function beatArt(b, path, res) {
    var out = [];
    if (!has(b, "art") || b.art === null) return out;
    var ap = joinKey(path, "art"), many = Array.isArray(b.art), list = many ? b.art : [b.art];
    list.forEach(function (a, k) {
      var pp = many ? joinIndex(ap, k) : ap, o = typeof a === "string" ? { sprite: a } : a;
      var nm = isObj(o) && typeof o.sprite === "string" ? trim(o.sprite) : "";
      if (!ART_NAME.test(nm)) { res.warnings.push({ path: pp, note: "illustration dropped: write {\"sprite\": \"<name>\"} (python3 slk.py card art)" }); return; }
      if (out.length >= MAX_ART) { res.warnings.push({ path: pp, note: "illustration dropped: at most " + MAX_ART + " on a beat" }); return; }
      var x = { sprite: nm };
      if (o.side === "start" || o.side === "end") x.side = o.side;
      if (typeof o.size === "number" && o.size >= 0.15 && o.size <= 1) x.size = o.size;
      if (unit01(o.at)) x.at = [o.at[0], o.at[1]];
      if (typeof o.when === "string" && trim(o.when) !== "" && cpLen(trim(o.when)) <= 40) x.when = trim(o.when);
      if (typeof o.glow === "boolean") x.glow = o.glow;
      else if (unit01(o.glow)) x.glow = [o.glow[0], o.glow[1]];
      if (typeof o.beat === "boolean") x.beat = o.beat;
      if (typeof o.flip === "boolean") x.flip = o.flip;
      out.push(x);
    });
    return out;
  }

  // ------------------------------------------------------------------ the outline

  function outline(input, opts) {
    opts = opts || {};
    var res = newResult("outline");
    var p = parse(input);
    if (!p.ok || !isObj(p.value)) {
      res.errors.push(err("", "unreadable", "one JSON object {\"slk\":1,\"kind\":\"outline\",…}", p.ok ? got(p.value) : "text that is not JSON",
        "Send the outline as one JSON object (python3 slk.py card outline)."));
      return res;
    }
    res.repairs = p.repairs.slice();
    var v = p.value, lesson = isObj(opts.lesson) ? opts.lesson : null, reg = registryOf(opts);
    if (!envelope(v, "outline", res)) return res;
    var out = { slk: 1, kind: "outline" };

    var lid = has(v, "lesson") ? cleanId(v.lesson, "lesson", res.repairs) : undefined;
    var fileId = lesson && typeof lesson.id === "string" ? lesson.id : null;
    if (typeof lid !== "string" || lid === "") {
      if (fileId) { lid = fileId; res.repairs.push({ kind: "added", path: "lesson", note: "lesson id taken from the lesson file" }); }
      else {
        res.errors.push(err("lesson", "required", "the lesson id (\"dz/3ap/history/t1-d1\")", got(v.lesson), "Write the id of the lesson the film is about."));
        lid = null;
      }
    } else if (fileId && lid !== fileId) {
      res.errors.push(err("lesson", "lesson", "the id of the lesson file (" + fileId + ")", got(lid), "Write the outline for this lesson's id, or give the lesson it was written for."));
    }
    if (lid !== null) out.lesson = lid;

    if (has(v, "id")) {
      var oid = cleanId(v.id, "id", res.repairs);
      if (typeof oid === "string" && oid !== "") out.id = oid;
      else res.repairs.push({ kind: "dropped", path: "id", note: "an id that is not a text was dropped" });
    }
    if (has(v, "title")) {
      if (typeof v.title === "string" && trim(v.title) !== "") {
        var title = clean(v.title, "title", res.repairs).replace(WS_RUN, " ");
        if (cpLen(title) > TITLE_MAX) {
          title = Array.from(title).slice(0, TITLE_MAX).join("");
          res.repairs.push({ kind: "cut", path: "title", note: "title cut to " + TITLE_MAX + " letters" });
        }
        out.title = title;
      } else res.repairs.push({ kind: "dropped", path: "title", note: "an empty title or one that is not a text was dropped" });
    }
    var kit = kitOf(opts);
    if (has(v, "style") && v.style !== null && v.style !== "") {
      var sn = typeof v.style === "string" ? trim(v.style).toLowerCase() : null;
      if (sn && has(kit.styles, sn)) out.style = sn;
      else res.warnings.push({ path: "style", note: "unknown style " + got(v.style) + " dropped: the clean look is used (styles: " + namesOf(kit.styles) + ")" });
    }
    // creative mode (contract §8.11): the only mode; beats with "effect": "custom" may then carry a scene written by hand
    if (has(v, "mode") && v.mode !== null && v.mode !== "") {
      if (typeof v.mode === "string" && trim(v.mode).toLowerCase() === "creative") out.mode = "creative";
      else res.warnings.push({ path: "mode", note: "mode " + got(v.mode) + " dropped: the only mode is \"creative\" (custom scenes, the parent approves)" });
    }
    // the question effects (countdown, your turn, the answer, a star: app/core/filmstage.js quizPlan) are on by
    // default; "quiz": false turns them off for this film
    if (has(v, "quiz") && v.quiz !== null) {
      if (v.quiz === false) out.quiz = false;
      else if (v.quiz !== true) res.warnings.push({ path: "quiz", note: "quiz " + got(v.quiz) + " dropped: write false to turn the question effects off (on by default)" });
    }
    // the film's host (contract §8.18): an avatar's name, "none", or "auto" (the kit's choice, as when left out)
    if (has(v, "host") && v.host !== null && v.host !== "") {
      var hn = typeof v.host === "string" ? trim(v.host).toLowerCase() : null;
      if (hn && (hn === "none" || hn === "auto" || has(kit.avatars, hn))) out.host = hn;
      else res.warnings.push({ path: "host", note: "unknown host " + got(v.host) + " dropped: the kit's choice is used (write none, auto or an avatar: " + namesOf(kit.avatars) + ")" });
    }
    unknownKeys(v, OUTLINE_KEYS, "", res);

    if (!Array.isArray(v.beats) || !v.beats.length) {
      res.errors.push(err("beats", "required", "a list of 1-" + MAX_BEATS + " beats", got(v.beats),
        "List the beats: [{\"id\":\"b1\",\"intent\":\"…\",\"items\":[\"a1\"]}, …]."));
      return res;
    }

    var items = lesson ? lessonItems(lesson) : null, taken = Object.create(null), beats = [];
    var written = Object.create(null);
    v.beats.forEach(function (b) { if (isObj(b) && typeof b.id === "string") written[trim(b.id)] = true; });
    v.beats.forEach(function (b, i) {
      var path = joinIndex("beats", i), errs = [];
      var reject = function (id) { res.rejected.push({ id: id, index: i, errors: errs }); };
      if (!isObj(b)) {
        errs.push(err(path, "type", "a beat object {\"id\",\"intent\",\"items\"}", got(b), "Write each beat as an object."));
        return reject(null);
      }
      if (i >= MAX_BEATS) {
        errs.push(err(path, "maxItems", "at most " + MAX_BEATS + " beats", "beat " + (i + 1), "Keep the film to " + MAX_BEATS + " beats or fewer."));
        return reject(typeof b.id === "string" ? b.id : null);
      }
      var auto = Object.create(null);
      Object.keys(written).forEach(function (k) { auto[k] = true; });
      Object.keys(taken).forEach(function (k) { auto[k] = true; });
      var id = beatId(b, i, path, has(b, "id") && b.id !== "" && b.id !== null ? taken : auto, res, errs, true);
      if (id === null) return reject(typeof b.id === "string" ? b.id : null);

      var intent = b.intent, ip = joinKey(path, "intent");
      if (typeof intent !== "string" || trim(intent) === "") {
        errs.push(err(ip, "required", "one line saying what the beat teaches", got(intent), "Add \"intent\": one line for the parent (what this beat shows)."));
      } else {
        intent = clean(intent, ip, res.repairs);
        if (LINE_BREAK.test(intent)) res.repairs.push({ kind: "one_line", path: ip, note: "intent written on one line" });
        intent = intent.replace(WS_RUN, " ");
        if (cpLen(intent) > INTENT_MAX) {
          errs.push(err(ip, "maxLength", "one line of at most " + INTENT_MAX + " letters", cpLen(intent) + " letters", "Shorten the intent to one line; the narration comes later."));
        }
      }

      var list = [], lp = joinKey(path, "items"), its = b.items;
      if (its === undefined || its === null) its = [];
      if (typeof its === "string") {
        its = trim(its) === "" ? [] : trim(its).split(ITEM_SPLIT).filter(Boolean);
        res.repairs.push({ kind: "items_list", path: lp, note: "items written as a list" });
      } else if (typeof its === "number") {
        its = [its];
        res.repairs.push({ kind: "items_list", path: lp, note: "items written as a list" });
      }
      if (!Array.isArray(its)) {
        errs.push(err(lp, "type", "a list of item ids [\"a1\",\"c3\"]", got(its), "Write items as a list of the lesson's item ids."));
      } else {
        its.forEach(function (x, k) {
          var xp = joinIndex(lp, k), s = cleanId(x, xp, res.repairs);
          if (typeof s !== "string" || s === "") {
            errs.push(err(xp, "type", "an item id of the lesson", got(s), "Write the item's id as text (\"a1\")."));
            return;
          }
          if (list.indexOf(s) >= 0) { res.repairs.push({ kind: "duplicate", path: xp, note: "the same item twice: kept once" }); return; }
          if (items && !items[s]) {
            errs.push(err(xp, "item", "an item id of lesson " + (lesson.id || "(this lesson)"), got(s),
              "Use an id the lesson has (python3 slk.py card --for <lesson> lists them)."));
            return;
          }
          list.push(s);
        });
        if (list.length > MAX_ITEMS) {
          errs.push(err(lp, "maxItems", "at most " + MAX_ITEMS + " items in a beat", list.length + " items", "Split this beat in two, or show fewer items."));
        }
      }

      var comp = null;
      if (has(b, "component") && b.component !== null && b.component !== "") {
        var cp = joinKey(path, "component"), name = typeof b.component === "string" ? trim(b.component) : null;
        var resolved = name === null ? null : name.toLowerCase() === "title" ? "title" : SLK.lesson.resolveType(name, reg);
        if (resolved === null) {
          res.warnings.push({ path: cp, note: "unknown component " + got(b.component) + " dropped: the items' own type draws them" });
        } else if (resolved === "title" ? list.length > 0 : items && list.some(function (x) { return items[x].type !== resolved && SLK.lesson.resolveType(items[x].type, reg) !== resolved; })) {
          res.warnings.push({ path: cp, note: "component " + resolved + " dropped: it does not draw every item of this beat (each item's own type draws it)" });
        } else comp = resolved;
      }
      var look = {};
      beatLook(b, path, kit, res, look);
      unknownKeys(b, BEAT_KEYS, path, res);
      var med = beatMedia(b, path, res, errs), arts = beatArt(b, path, res);

      if (errs.length) return reject(id);
      taken[id] = true;
      var beat = { id: id, intent: intent, items: list };
      if (comp) beat.component = comp;
      ["effect", "params", "custom", "quiz", "layout"].forEach(function (k) { if (has(look, k)) beat[k] = look[k]; });
      if (med.length) beat.media = med;
      if (arts.length) beat.art = arts;
      beats.push(beat);
      res.accepted.push(id);
    });
    out.beats = beats;
    // the card's rule "effects on half the beats at most": a warning (the effects are kept; the parent sees a busy film)
    var fx = beats.filter(function (b) { return typeof b.effect === "string" && b.effect !== CUSTOM; }).map(function (b) { return b.id; });
    var most = Math.floor((beats.length + 1) / 2);
    if (fx.length > most) res.warnings.push({ path: "beats", note: "effects on " + fx.length + " of " + beats.length + " beats (" + fx.join(", ") +
      "): half the beats at most (" + most + "); a busy film tires the eye, remove the weakest" });
    res.outline = out;
    res.ok = beats.length > 0 && !res.errors.some(function (e) { return e.rule === "unreadable" || e.rule === "kind"; });
    return res;
  }

  function outlineId(o) {
    if (!isObj(o)) return null;
    return typeof o.id === "string" && o.id ? o.id : typeof o.lesson === "string" ? o.lesson : null;
  }

  // ------------------------------------------------------------------ the narration

  function narration(input, opts) {
    opts = opts || {};
    var res = newResult("narration");
    var p = parse(input);
    if (!p.ok || !isObj(p.value)) {
      res.errors.push(err("", "unreadable", "one JSON object {\"slk\":1,\"kind\":\"narration\",…}", p.ok ? got(p.value) : "text that is not JSON",
        "Send the narration as one JSON object (python3 slk.py card narration)."));
      return res;
    }
    res.repairs = p.repairs.slice();
    var v = p.value, o = isObj(opts.outline) ? opts.outline : null, oid = outlineId(o);
    if (!envelope(v, "narration", res)) return res;
    var out = { slk: 1, kind: "narration" };
    var ref = has(v, "outline") ? cleanId(v.outline, "outline", res.repairs) : undefined;
    if (typeof ref !== "string" || ref === "") {
      if (oid) { ref = oid; res.repairs.push({ kind: "added", path: "outline", note: "outline id taken from the outline" }); }
      else {
        res.errors.push(err("outline", "required", "the outline's id (its lesson id)", got(v.outline), "Write \"outline\": the outline's \"id\", or its \"lesson\"."));
        ref = null;
      }
    } else if (oid && ref !== oid) {
      res.errors.push(err("outline", "outline", "the outline's id (" + oid + ")", got(ref), "Write the narration for this outline, or give the outline it was written for."));
    }
    if (ref !== null) out.outline = ref;
    if (has(v, "lang")) {
      if (typeof v.lang === "string" && /^[a-z]{2,3}$/.test(trim(v.lang).toLowerCase())) out.lang = trim(v.lang).toLowerCase();
      else res.repairs.push({ kind: "dropped", path: "lang", note: "a language that is not a 2-3 letter code was dropped" });
    }
    unknownKeys(v, NARRATION_KEYS, "", res);
    if (!Array.isArray(v.beats) || !v.beats.length) {
      res.errors.push(err("beats", "required", "a list of narrated beats [{\"id\":\"b1\",\"text\":\"…\"}]", got(v.beats),
        "List the kept beats, in the kept order, each with its text."));
      return res;
    }
    var known = Object.create(null);
    if (o && Array.isArray(o.beats)) o.beats.forEach(function (b) { if (isObj(b) && typeof b.id === "string") known[b.id] = true; });
    var taken = Object.create(null), beats = [];
    v.beats.forEach(function (b, i) {
      var path = joinIndex("beats", i), errs = [];
      var reject = function (id) { res.rejected.push({ id: id, index: i, errors: errs }); };
      if (!isObj(b)) {
        errs.push(err(path, "type", "a beat object {\"id\",\"text\"}", got(b), "Write each beat as {\"id\":\"b1\",\"text\":\"…\"}."));
        return reject(null);
      }
      var id = beatId(b, i, path, taken, res, errs, false);
      if (id === null) return reject(typeof b.id === "string" ? b.id : null);
      if (o && !known[id]) {
        errs.push(err(joinKey(path, "id"), "beat", "a beat of the outline", got(id), "Narrate only beats of the outline, with their ids."));
      }
      var text = b.text, tp = joinKey(path, "text");
      if (typeof text !== "string" || trim(text) === "") {
        errs.push(err(tp, "required", "the words spoken over this beat", got(text), "Add \"text\": 1-4 short sentences."));
      } else {
        text = clean(text, tp, res.repairs);
        if (cpLen(text) > TEXT_MAX) {
          errs.push(err(tp, "maxLength", "at most " + TEXT_MAX + " letters", cpLen(text) + " letters", "Shorten this beat's text (1-4 short sentences)."));
        }
      }
      unknownKeys(b, NBEAT_KEYS, path, res);
      if (errs.length) return reject(id);
      taken[id] = true;
      beats.push({ id: id, text: text });
      res.accepted.push(id);
    });
    out.beats = beats;
    res.narration = out;
    res.ok = beats.length > 0 && !res.errors.some(function (e) { return e.rule === "unreadable" || e.rule === "kind"; });
    return res;
  }

  function film(o, n) {
    var byId = Object.create(null), out = [];
    (isObj(o) && Array.isArray(o.beats) ? o.beats : []).forEach(function (b) { if (isObj(b)) byId[b.id] = b; });
    (isObj(n) && Array.isArray(n.beats) ? n.beats : []).forEach(function (nb) {
      var b = byId[nb.id];
      if (!b) return;
      var x = { id: b.id, intent: b.intent, items: (b.items || []).slice() };
      if (b.component) x.component = b.component;
      ["effect", "params", "custom", "media", "quiz", "layout", "art"].forEach(function (k) { if (has(b, k)) x[k] = cloneJson(b[k]); });
      x.text = nb.text;
      out.push(x);
    });
    markRecap(out);
    return out;
  }
  // the closing beat with no items (the outline card: "end with a recap beat") draws the recap, not the title again
  function markRecap(list) {
    var last = list.length > 1 ? list[list.length - 1] : null;
    if (last && !(last.items || []).length && !mediaList(last.media).length && !last.component && last.effect !== "custom") last.recap = true;
  }

  // ------------------------------------------------------------------ lengths

  function words(text) {
    if (typeof text !== "string") return 0;
    return text.split(WS_RUN).filter(function (w) { return w !== ""; }).length;
  }

  function itemWords(item) {
    var n = words(SLK.voice.lines(item, true).join(" "));
    return n > ITEM_WORDS_MAX ? ITEM_WORDS_MAX : n;
  }

  function beatSeconds(beat, lesson) {
    return Math.round(beatWords(beat, lesson) / 2.2 + 1.5); // the player's own reading pace (readSeconds)
  }
  // the words a beat's narration is guessed to have before it is written: 10 plus one per 5 its items show, 12-24
  // (the storyboard's estimate; the result lines ask the assistant for about this many, so the film keeps the length
  // the parent approved)
  function beatWords(beat, lesson) {
    var map = lessonItems(lesson), w = 0;
    ((beat && beat.items) || []).forEach(function (id) { if (map[id]) w += itemWords(map[id]); });
    return Math.min(24, Math.max(12, 10 + Math.floor(w / 5)));
  }

  function plan(o, lesson) {
    var beats = [], total = 0;
    (isObj(o) && Array.isArray(o.beats) ? o.beats : []).forEach(function (b) {
      var s = beatSeconds(b, lesson), x = { id: b.id, intent: b.intent, items: (b.items || []).slice() };
      if (b.component) x.component = b.component;
      ["effect", "params", "custom", "media", "quiz", "layout", "art"].forEach(function (k) { if (has(b, k)) x[k] = cloneJson(b[k]); });
      x.seconds = s;
      total += s;
      beats.push(x);
    });
    markRecap(beats);
    return { beats: beats, total: total };
  }

  var MIN_WORDS = {
    ar: { about: "نَحْوَ", min: "د", s: "ث", and: " وَ" },
    fr: { about: "environ", min: "min", s: "s", and: " " },
    en: { about: "about", min: "min", s: "s", and: " " }
  };
  function minutes(sec, lang) {
    var W = MIN_WORDS[String(lang || "en").slice(0, 2)] || MIN_WORDS.en;
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60, parts = [];
    if (m) parts.push(m + " " + W.min);
    if (s || !m) parts.push(s + " " + W.s);
    return W.about + " " + parts.join(W.and);
  }

  function readSeconds(text) {
    var w = words(text);
    return Math.max(4, Math.round((w / 2.2 + 1.5) * 10) / 10);
  }

  // ------------------------------------------------------------------ the storyboard result

  function result(o, lesson, st) {
    st = st || {};
    var p = plan(o, lesson), byId = Object.create(null), ids = [];
    p.beats.forEach(function (b) { byId[b.id] = b; ids.push(b.id); });
    var order = (Array.isArray(st.order) ? st.order : []).filter(function (id, i, a) { return byId[id] && a.indexOf(id) === i; });
    ids.forEach(function (id) { if (order.indexOf(id) < 0) order.push(id); });
    var removed = isObj(st.removed) ? st.removed : {}, long = isObj(st.long) ? st.long : {}, notes = isObj(st.notes) ? st.notes : {};
    var kept = order.filter(function (id) { return !removed[id]; });
    var secs = kept.reduce(function (n, id) { return n + byId[id].seconds; }, 0);
    var title = (o && o.title) || (lesson && lesson.title) || "";
    var lines = [];
    lines.push("FILM STORYBOARD for lesson " + ((o && o.lesson) || "?") + (title ? " «" + title + "»" : "") + ": " +
      (st.approved ? "APPROVED by the parent." : "the parent asks for changes."));
    lines.push("Keep, in this order: " + (kept.length ? kept.join(", ") : "(no beat)") + " (" + kept.length + " of " + ids.length +
      " beats, " + minutes(secs, "en") + ").");
    // creative mode (contract §8.11): the parent allows the hand-made scenes or not; the assistant reads which beats
    if (o && o.mode === "creative") {
      var cus = kept.filter(function (id) { return byId[id].effect === "custom"; });
      var est = SLK.creative && SLK.creative.estimate ? SLK.creative.estimate(cus.length) : 0;
      if (!cus.length) lines.push("Creative mode: no kept beat has \"effect\": \"custom\"; no scene to write.");
      else if (st.creative === true) lines.push("Creative mode: ALLOWED by the parent" + (est ? " (about " + est + " tokens more)" : "") +
        ". Scenes by hand only for " + cus.join(", ") + ": one file each, creative/<beat id>.html (skills/study-loop/references/creative-film.md).");
      else if (st.creative === false) lines.push("Creative mode: NOT allowed by the parent. Write no scene: " + cus.join(", ") + " play their slides (named effects are fine).");
      else lines.push("Creative mode: the parent has not answered yet. Write no scene until they allow it: " + cus.join(", ") + " play their slides for now.");
    }
    var gone = order.filter(function (id) { return removed[id]; });
    if (gone.length) lines.push("Removed: " + gone.join(", ") + ".");
    var lg = kept.filter(function (id) { return long[id]; });
    if (lg.length) lines.push("Too long, keep their narration short: " + lg.join(", ") + ".");
    // the length the parent approved holds only if the narration has about the words it was estimated with
    if (kept.length) lines.push("Words per beat, to keep the length the parent saw: " + kept.map(function (id) {
      var w = beatWords(byId[id], lesson);
      return id + " " + (long[id] ? Math.max(8, Math.round(w / 2)) : w);
    }).join(", ") + ".");
    kept.concat(gone).forEach(function (id) {
      var nt = typeof notes[id] === "string" ? trim(notes[id].replace(WS_RUN, " ")) : "";
      if (nt) lines.push("Comment on " + id + ": " + headCp(nt, 140));
    });
    lines.push(kept.length ? "Next: narration for the kept beats only, in this order (python3 slk.py card narration)."
      : "Next: a new outline (python3 slk.py card outline).");
    return lines.join("\n");
  }

  // ------------------------------------------------------------------ captions and timing

  function captions(text) {
    var s = typeof text === "string" ? trim(text.replace(WS_RUN, " ")) : "";
    if (!s) return [];
    var parts = s.match(/[^.!?؟…]+[.!?؟…]*["»”)]?\s*/g) || [s];
    var out = [], cur = "";
    parts.forEach(function (ptx) {
      ptx = trim(ptx);
      if (!ptx) return;
      if (cur && cpLen(cur) + 1 + cpLen(ptx) > 90) { out.push(cur); cur = ptx; } else cur = cur ? cur + " " + ptx : ptx;
    });
    if (cur) out.push(cur);
    // a sentence longer than 130 letters: cut at spaces into pieces of about 110 letters at most
    var res = [];
    out.forEach(function (c) {
      if (cpLen(c) <= 130) { res.push(c); return; }
      var cur2 = "";
      c.split(" ").forEach(function (w) {
        if (cur2 && cpLen(cur2) + 1 + cpLen(w) > 110) { res.push(cur2); cur2 = w; } else cur2 = cur2 ? cur2 + " " + w : w;
      });
      if (cur2) res.push(cur2);
    });
    return res;
  }

  // the narration's sentences (the cuts of captions() before short ones are joined): a beat with one sentence per
  // part changes part at each sentence (split). Twin of sentences() in tools/slk_film.py.
  var SENTENCE = /[^.!?؟…]+[.!?؟…]*["»”)]?\s*/g;
  function sentences(text) {
    var s = typeof text === "string" ? trim(text.replace(WS_RUN, " ")) : "";
    if (!s) return [];
    return (s.match(SENTENCE) || [s]).map(function (x) { return trim(x); }).filter(function (x) { return x !== ""; });
  }

  // a word said TO the child in both forms, «{girl|boy|unknown}» (the third: the first person or a neutral word, for a
  // child the kit does not know; without it, the boy's form): g "f" | "m" | null picks one. Twin of gendered() in
  // tools/slk_film.py (tests/fixtures/film/22-gender.json). Braces without a "|" (a cloze blank) are left alone.
  var GENDER_RE = /\{([^{}|]*)\|([^{}|]*)(?:\|([^{}|]*))?\}/g;
  function gendered(text, g) {
    if (typeof text !== "string" || text.indexOf("|") < 0) return text;
    return text.replace(GENDER_RE, function (m, f, b, u) {
      return trim(g === "f" ? f : g === "m" ? b : (u !== undefined ? u : b));
    });
  }

  function captionAt(chunks, t) {
    if (!chunks || !chunks.length) return "";
    var total = 0, i;
    for (i = 0; i < chunks.length; i++) total += cpLen(chunks[i]);
    var at = Math.max(0, Math.min(1, t)) * total, acc = 0;
    for (i = 0; i < chunks.length; i++) {
      acc += cpLen(chunks[i]);
      if (at < acc) return chunks[i];
    }
    return chunks[chunks.length - 1];
  }

  function timeline(durs) {
    var starts = [], total = 0;
    (durs || []).forEach(function (d) { starts.push(total); total += Math.max(0.5, +d || 0); });
    return { starts: starts, durations: (durs || []).map(function (d) { return Math.max(0.5, +d || 0); }), total: total };
  }

  function at(tl, sec) {
    var n = tl.starts.length;
    if (!n) return { index: 0, t: 0 };
    if (sec <= 0) return { index: 0, t: 0 };
    for (var i = 0; i < n; i++) {
      var end = tl.starts[i] + tl.durations[i];
      if (sec < end) return { index: i, t: (sec - tl.starts[i]) / tl.durations[i] };
    }
    return { index: n - 1, t: 1 };
  }

  // ------------------------------------------------------------------ drawing helpers (for slide.js files)

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function phase(t, a, b) { return b <= a ? (t >= b ? 1 : 0) : clamp01((t - a) / (b - a)); }
  function ease(x) { x = clamp01(x); return 1 - Math.pow(1 - x, 3); }
  function n3(x) { return String(Math.round(x * 1000) / 1000); }
  // the reveal of n parts between `from` and `to` (default 0.12 .. 0.9): one value 0..1 per part, eased
  function steps(t, n, from, to) {
    var a = from === undefined ? 0.12 : from, b = to === undefined ? 0.9 : to, out = [];
    if (n <= 0) return out;
    var slot = (b - a) / n, len = Math.min(slot * 0.85, 0.18);
    for (var i = 0; i < n; i++) out.push(ease(phase(t, a + slot * i, a + slot * i + len)));
    return out;
  }
  // inline style of a part that fades in and rises dy px; "" once it is fully shown (so t = 1 is plain HTML)
  function enter(p, dy) {
    if (p >= 1) return "";
    if (p <= 0) return " style=\"opacity:0\"";
    var d = dy === undefined ? 18 : dy;
    return " style=\"opacity:" + n3(p) + ";transform:translateY(" + n3(d * (1 - p)) + "px)\"";
  }
  function pick(ctx, words) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return words[l] || words.en;
  }
  // a font size from a count: size(7, [[4, 40], [8, 30]], 24) -> 30
  function size(n, table, last) {
    for (var i = 0; i < table.length; i++) if (n <= table[i][0]) return table[i][1];
    return last;
  }

  function filmCtx(lesson, lang, assetUrl) {
    var L = lang || (isObj(lesson) && lesson.lang) || "ar";
    var c = SLK.kit.ctx({ lang: L, dir: isObj(lesson) && lesson.dir ? lesson.dir : undefined,
      digits: isObj(lesson) && lesson.digits === "eastern" ? "eastern" : "western", assetUrl: assetUrl,
      lesson: isObj(lesson) ? lesson : null });
    c.film = true;
    return c;
  }

  // an item that names another item of its lesson (do_the_verb "from") is drawn with its lesson, as the app does
  function variantOf(item, lesson) {
    var env = isObj(lesson) && isObj(item) && typeof item.from === "string" ? { lesson: lesson } : null;
    return SLK.kit.variant(item, "film", env);
  }

  var KEY_WORD = { ar: "الحَلّ", fr: "Réponse", en: "Answer" };

  // noKey: a mock exam's question (beat.quiz "ask"): the item as the exam sheet prints it, never its answer
  function paperSlide(v, ctx, t, noKey) {
    var comp = SLK.components && SLK.components[v.type], K = SLK.kit, body = "", key = "";
    try { body = comp && comp.paper ? comp.paper.render(v, ctx) : ""; } catch (e) { body = ""; }
    try { key = !noKey && comp && comp.paper && typeof comp.paper.key === "function" ? comp.paper.key(v, ctx) : ""; } catch (e2) { key = ""; }
    if (!body) body = "<p>" + K.show(SLK.voice.lines(v, false).join(" · "), ctx) + "</p>";
    var p1 = ease(phase(t, 0, 0.2)), p2 = ease(phase(t, 0.65, 0.8));
    // a mock exam's question fills the board: the fewer its words, the larger it is printed
    var w = noKey ? itemWords(v) : 0, big = !noKey ? "" : w <= 25 ? " sl-paper-xl" : w <= 45 ? " sl-paper-l" : "";
    return "<div class=\"sl sl-paper" + (noKey ? " sl-paper-ask" + big : "") + "\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
      "<div class=\"sl-paper-in\"" + enter(p1, 12) + ">" + body + "</div>" +
      (key ? "<div class=\"sl-paper-key\"" + enter(p2, 12) + "><b>" + K.esc(pick(ctx, KEY_WORD)) + "</b>" + key + "</div>" : "") +
      "</div>";
  }

  function slide(v, ctx, t) {
    var comp = SLK.components && SLK.components[v && v.type];
    t = clamp01(+t || 0);
    if (comp && comp.slide && typeof comp.slide.render === "function") return comp.slide.render(v, ctx, t);
    return paperSlide(v, ctx, t);
  }

  function titleSlide(title, sub, ctx, t) {
    var K = SLK.kit;
    return "<div class=\"sl sl-title\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
      "<div class=\"sl-title-main\"" + enter(ease(phase(t, 0, 0.3)), 24) + ">" + K.show(title, ctx) + "</div>" +
      (sub ? "<div class=\"sl-title-sub\"" + enter(ease(phase(t, 0.25, 0.5)), 16) + ">" + K.show(sub, ctx) + "</div>" : "") +
      "</div>";
  }

  // a beat's book pictures (contract §8.13): its own (beat.media, one or a list), then the pictures of its items
  // (item.media), each once -> [{kind: "pic", media, item?} | {kind: "item", id}] in the order they show: the beat's
  // pictures first, an item's picture just before the item
  function mediaList(m) { return (Array.isArray(m) ? m : isObj(m) ? [m] : []).filter(function (x) { return isObj(x) && typeof x.image === "string" && x.image !== ""; }); }
  function parts(beat, lesson) {
    var map = lessonItems(lesson), out = [], seen = Object.create(null);
    var key = function (m) { return m.image + "|" + (Array.isArray(m.crop) ? m.crop.join(",") : ""); };
    mediaList(beat && beat.media).forEach(function (m) { if (!seen[key(m)]) { seen[key(m)] = true; out.push({ kind: "pic", media: m }); } });
    ((beat && beat.items) || []).forEach(function (id) {
      var it = map[id];
      if (!it) return;
      var im = mediaList(it.media)[0];
      // a component that draws the item's picture itself (SLK.kit.ownMedia: a picture diagram writes its labels on it)
      // gets no plain picture part before it (twin: slk_film.beat_parts)
      if (im && SLK.kit && SLK.kit.ownMedia && SLK.kit.ownMedia(it)) seen[key(im)] = true;
      else if (im && !seen[key(im)]) { seen[key(im)] = true; out.push({ kind: "pic", media: im, item: id }); }
      out.push({ kind: "item", id: id });
    });
    return out;
  }
  var PIC_WEIGHT = 12; // a picture stays about as long as an item that shows 8 words

  // where each part starts (0..1 of the beat), from the narration when it has ONE SENTENCE PER PART (the card asks for
  // it): part k starts with sentence k, at its share of the letters, as the captions and the voice reach it; else null
  function sentenceCuts(text, n) {
    var ss = sentences(text);
    if (n < 2 || ss.length !== n) return null;
    var all = cpLen(ss.join(" "));
    if (!all) return null;
    var cuts = [0];
    for (var i = 1; i < n; i++) cuts.push(cpLen(ss.slice(0, i).join(" ") + " ") / all);
    return cuts;
  }

  // a beat's time between its parts (pictures, then items): with one sentence per part, each part shows while its
  // sentence is said (sentenceCuts); else each gets a share by the words it shows (4 + its words; a picture 12), so a
  // long answer stays on screen longer than a short one -> {k: the part shown at t, local: its own 0..1, n, cuts:
  // [start of each], list: [item id, or null for a picture], parts, synced: true when cut at the sentences}
  function split(beat, lesson, t) {
    // a word-timed beat (a layout chosen by make, or the voice's own word times: app/core/filmsay.js, contract §8.21):
    // each part starts when the narration names it
    if (beat && (beat.layout || beat.say) && typeof SLK.film.cueSplit === "function") return SLK.film.cueSplit(beat, lesson, t);
    var map = lessonItems(lesson), ps = parts(beat, lesson), n = ps.length;
    var list = ps.map(function (x) { return x.kind === "item" ? x.id : null; });
    t = clamp01(+t || 0);
    if (n <= 1) return { k: 0, local: t, n: n, cuts: [0], list: list, parts: ps, synced: false };
    var cuts = sentenceCuts(beat && beat.text, n), synced = !!cuts;
    if (!cuts) {
      var w = ps.map(function (x) { return x.kind === "pic" ? PIC_WEIGHT : 4 + itemWords(map[x.id]); }), sum = w.reduce(function (a, b) { return a + b; }, 0), acc = 0;
      cuts = [];
      w.forEach(function (x) { cuts.push(acc / sum); acc += x; });
    }
    var k = 0;
    for (var i = 1; i < n; i++) if (t >= cuts[i]) k = i;
    var end = k + 1 < n ? cuts[k + 1] : 1;
    return { k: k, local: k === n - 1 && t >= 1 ? 1 : clamp01((t - cuts[k]) / (end - cuts[k])), n: n, cuts: cuts, list: list, parts: ps, synced: synced };
  }

  var PIC_WORD = { ar: "مِنَ الكِتاب", fr: "Dans le livre", en: "From the book" };
  // a book picture on the stage: the photo (its crop box) as a print on the board with a slow push-in (pure of t, at
  // rest when t = 1), its description under it; without an address, the description in a card (never an empty frame)
  function picSlide(m, ctx, t) {
    var K = SLK.kit, url = ctx && typeof ctx.assetUrl === "function" ? ctx.assetUrl(m.image) : null;
    var alt = typeof m.alt === "string" ? m.alt : "", p1 = ease(phase(t, 0, 0.18)), zoom = 1 + 0.035 * ease(phase(t, 0, 1));
    // on the film's stage (app/core/filmscene.js): a print from the child's book, at its honest size
    if (url && typeof SLK.film.bookPrint === "function") {
      var pr = SLK.film.bookPrint(m, url, ctx, [860, alt ? 360 : 420], { tilt: ctx.dir === "rtl" ? 1.2 : -1.2, move: "transform:scale(" + n3(zoom) + ")" });
      if (pr) return "<div class=\"sl sl-pic sl-pic-book\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-pic-in\"" + (p1 < 1 ? " style=\"opacity:" + n3(p1) + ";transform:scale(" + n3(0.97 + 0.03 * p1) + ")\"" : "") + ">" + pr + "</div></div>";
    }
    var pic = url ? K.picture(m, url, { box: [alt ? 1100 : 1160, alt ? 540 : 610], cls: "sl-pic-img" }) : "";
    if (!pic) {
      return "<div class=\"sl sl-pic sl-pic-none\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + enter(p1, 16) + ">" + K.show(pick(ctx, PIC_WORD), ctx) + "</div>" +
        "<div class=\"sl-card sl-pic-alt\"" + enter(p1, 12) + ">" + K.show(alt || m.image, ctx) + "</div></div>";
    }
    return "<div class=\"sl sl-pic\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
      "<div class=\"sl-pic-print\"" + (p1 < 1 ? " style=\"opacity:" + n3(p1) + ";transform:scale(" + n3(0.97 + 0.03 * p1) + ")\"" : "") + ">" +
      "<div class=\"sl-pic-zoom\" style=\"transform:scale(" + n3(zoom) + ")\">" + pic + "</div></div>" +
      (alt ? "<div class=\"sl-pic-alt\"" + enter(ease(phase(t, 0.1, 0.3)), 10) + ">" + K.show(alt, ctx) + "</div>" : "") + "</div>";
  }

  // the closing beat with no items: what the lesson asks the child to know, one line per skill (its name, then its
  // first fact or its own summary), never the opening title card again
  function recapSlide(lesson, ctx, t, title, beat) {
    var K = SLK.kit, L = isObj(lesson) ? lesson : {}, items = Array.isArray(L.items) ? L.items : [];
    var rows = (Array.isArray(L.skills) ? L.skills : []).filter(function (s) { return isObj(s) && typeof s.name === "string" && s.name; }).slice(0, 8).map(function (s) {
      var fact = items.filter(function (it) { return isObj(it) && it.skill === s.id && it.type === "fact" && typeof it.back === "string" && it.back; })[0];
      var line = typeof s.summary === "string" && s.summary ? s.summary : fact ? fact.front + " " + fact.back : "";
      return { name: s.name, line: headWords(String(line).replace(WS_RUN, " "), 110) };
    });
    if (!rows.length) return null;
    // the heading at once, the first row right after it, each next row when the voice names it (SLK.film.recapCues,
    // app/core/filmsay.js), else right after the row before: never a third of the beat on an empty card
    var p;
    if (beat && typeof SLK.film.recapCues === "function") {
      var rc = SLK.film.recapCues(beat, lesson, rows.map(function (r) { return r.name + " " + r.line; })), b = rc.base;
      p = [ease(clamp01(t * b / 0.4))].concat(rc.at.map(function (a) { return ease(clamp01((t - a) * b / 0.5)); }));
    } else p = steps(t, rows.length + 1, 0.02, 0.4);
    return "<div class=\"sl sl-recap" + (rows.length > 5 ? " sl-recap-many" : "") + "\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
      "<div class=\"sl-head\"" + enter(p[0], 16) + ">" + K.show(pick(ctx, RECAP_WORD), ctx) + "</div><ol class=\"sl-recap-list\">" +
      rows.map(function (r, i) {
        return "<li class=\"sl-card\"" + enter(p[i + 1], 14) + "><b>" + K.show(r.name, ctx) + "</b>" + (r.line ? "<span>" + K.show(r.line, ctx) + "</span>" : "") + "</li>";
      }).join("") + "</ol></div>";
  }
  var RECAP_WORD = { ar: "ما تَعَلَّمْناه", fr: "Ce que nous avons appris", en: "What we learned" };

  // one beat's frame: the items one after the other (each gets its share of the beat: split), the title card for a
  // beat with no items, or the recap for the last beat with no items (beat.recap, set by plan/film)
  // o: {qk: the part the question flow holds (compose)}; a question part is never drawn past its question before its
  // answer moment (SLK.film.askWarp, app/core/filmstage.js)
  function frame(beat, lesson, ctx, t, title, o) {
    t = clamp01(+t || 0);
    var sp = split(beat, lesson, t), list = sp.list, map = lessonItems(lesson);
    if (!sp.parts.length) {
      if (beat && beat.recap) { var rc = recapSlide(lesson, ctx, t, title, beat); if (rc) return rc; }
      var main = title || (isObj(lesson) && lesson.title) || "";
      var sub = isObj(lesson) && lesson.title && lesson.title !== main ? lesson.title : "";
      return titleSlide(main, sub, ctx, t);
    }
    var n = sp.n, k = sp.k, local = sp.local;
    var html, part = sp.parts[k];
    if (part.kind === "item" && typeof SLK.film.askWarp === "function" && !(beat && beat.quiz === "ask")) {
      var vk = variantOf(map[list[k]], lesson), ak = SLK.film.askOf(vk, ctx);
      if (ak !== null) {
        var secs = ((k + 1 < n ? sp.cuts[k + 1] : 1) - sp.cuts[k]) * (beat && beat.say && +beat.say.base > 0 ? +beat.say.base : 8);
        local = SLK.film.askWarp(local, ak, secs, !!(o && o.qk === k));
      }
    }
    if (part.kind === "pic") html = picSlide(part.media, ctx, local);
    else if (beat && beat.quiz === "ask") html = paperSlide(variantOf(map[list[k]], lesson), ctx, local, true);
    else {
      try { html = slide(variantOf(map[list[k]], lesson), ctx, local); } catch (e) { html = paperSlide(variantOf(map[list[k]], lesson), ctx, local); }
      html = html.replace(/^<div class="sl /, "<div data-part=\"" + k + "\" class=\"sl ");
    }
    if (n > 1) {
      var dots = "";
      for (var i = 0; i < n; i++) dots += "<i class=\"" + (i === k ? "on" : i < k ? "done" : "") + "\"></i>";
      html += "<div class=\"sl-dots\" dir=\"" + SLK.kit.esc(ctx.dir) + "\" aria-hidden=\"true\">" + dots + "</div>";
    }
    return html;
  }

  var CSS = [
    ".slk-stage{position:relative;width:1280px;height:720px;overflow:hidden;box-sizing:border-box;background:#faf6ef;",
    "background-image:radial-gradient(circle at 85% 0%,#e8f3ef 0,rgba(232,243,239,0) 55%),radial-gradient(circle at 0% 100%,#f6ead6 0,rgba(246,234,214,0) 50%);",
    "color:#2b2620;font-family:\"Readex\",system-ui,-apple-system,\"Segoe UI\",\"Geeza Pro\",\"Noto Sans Arabic\",Tahoma,sans-serif;line-height:1.45}",
    ".slk-stage *{box-sizing:border-box}",
    ".sl{position:absolute;inset:0;padding:40px 60px 44px;display:flex;flex-direction:column;gap:22px}",
    ".sl-head{font-family:\"Baloo\",\"Readex\",system-ui,\"Geeza Pro\",sans-serif;font-weight:700;font-size:44px;line-height:1.3;color:#0b6e60;overflow-wrap:anywhere}",
    ".sl-body{flex:1;min-height:0;display:flex;flex-direction:column;gap:14px}",
    ".sl-card{background:linear-gradient(180deg,#fff 0%,#fffaf0 100%);border:2px solid #eadfcb;border-radius:22px;padding:12px 24px;box-shadow:0 18px 30px -18px rgba(110,60,10,.42),0 4px 10px -6px rgba(110,60,10,.2),inset 0 2px 0 rgba(255,255,255,.95),inset 0 -5px 0 rgba(214,160,80,.16);overflow-wrap:anywhere}",
    ".sl-ok{background:#e3f4e8;border-color:#17703c;color:#0f4f2a}",
    ".sl-bad{background:#fdeadf;border-color:#c2410c;color:#a3370a}",
    ".sl-dim{opacity:.38}",
    ".sl-badge{display:inline-flex;align-items:center;justify-content:center;min-width:1.6em;height:1.6em;border-radius:999px;",
    "background:#0b6e60;color:#fff;font-weight:700;font-size:.8em;padding:0 .4em;flex:none}",
    ".sl-tag{display:inline-block;border-radius:999px;padding:2px 14px;font-weight:700;font-size:.8em;white-space:nowrap}",
    ".sl-tag.ok{background:#17703c;color:#fff}.sl-tag.bad{background:#c2410c;color:#fff}",
    ".sl-title{align-items:center;justify-content:center;text-align:center;gap:26px}",
    ".sl-title-main{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;font-size:64px;line-height:1.3;color:#0b6e60;max-width:1080px;overflow-wrap:anywhere}",
    ".sl-title-sub{font-size:34px;color:#6b6257;max-width:1000px}",
    ".sl-recap{gap:10px}",
    ".sl-recap>.sl-head{font-size:48px}",
    /* the heading keeps the area's first line (the recap's stamp lands on its free end); the rows sit in the middle of the rest */
    ".sl-recap-list{list-style:none;margin:0;padding:0;flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:16px;counter-reset:rc}",
    ".sl-recap-list li{display:flex;flex-direction:column;gap:2px;font-size:34px;line-height:1.35;counter-increment:rc;padding:16px 30px 18px}",
    ".sl-recap-many .sl-recap-list{gap:6px}.sl-recap-many .sl-recap-list li{font-size:22px;line-height:1.25;padding:6px 20px}.sl-recap-many .sl-recap-list b{font-size:24px}",
    ".sl-recap-list b{color:#0b6e60;font-size:42px}.sl-recap-list b::before{content:counter(rc) \". \";color:#8fbfb5}",
    ".sl-paper{padding:30px 60px}",
    ".sl-paper-in{zoom:1.45;flex:1;min-height:0;overflow:hidden}",
    ".sl-paper-ask{justify-content:center}.sl-paper-ask .sl-paper-in{flex:none;background:#fff;border-radius:14px;padding:14px 18px;box-shadow:0 10px 30px -16px rgba(43,38,32,.45)}",
    ".sl-paper-l .sl-paper-in{zoom:1.7}.sl-paper-xl .sl-paper-in{zoom:2}",
    ".sl-paper-key{zoom:1.3;background:#e3f4e8;border:2px solid #17703c;border-radius:16px;padding:8px 16px}",
    ".sl-paper-key b{display:block;color:#17703c}",
    ".sl-pic{align-items:center;justify-content:center;gap:14px;padding:30px 60px 40px}",
    ".sl-pic-print{background:#fff;padding:12px;border-radius:6px;box-shadow:0 18px 40px rgba(60,40,10,.22),0 2px 6px rgba(60,40,10,.12);transform-origin:50% 50%}",
    ".sl-pic-zoom{overflow:hidden;transform-origin:50% 45%}",
    ".sl-pic-zoom .slk-pic{border-radius:2px}",
    ".sl-pic-alt{font-size:30px;line-height:1.35;color:#4a4238;text-align:center;max-width:1100px;overflow-wrap:anywhere}",
    ".sl-pic-none .sl-pic-alt{font-size:40px;padding:30px 40px}",
    ".slk-light .sl-pic-print{box-shadow:none;border:2px solid #e4dccd}",
    ".sl-dots{position:absolute;bottom:14px;left:0;right:0;display:flex;justify-content:center;gap:10px}",
    ".sl-dots i{width:14px;height:14px;border-radius:50%;background:#ddd3c3}.sl-dots i.on{background:#0b6e60}.sl-dots i.done{background:#8fbfb5}",
    ".slk-light .slk-stage{background-image:none}.slk-light .sl-card{box-shadow:none}",
    ".slk-light .sl *{transition:none!important;animation:none!important;filter:none!important}"
  ].join("\n");

  SLK.film = {
    outline: outline, narration: narration, outlineId: outlineId, film: film,
    words: words, itemWords: itemWords, beatSeconds: beatSeconds, beatWords: beatWords, split: split, recapSlide: recapSlide, plan: plan, minutes: minutes, result: result,
    readSeconds: readSeconds, captions: captions, captionAt: captionAt, sentences: sentences, gendered: gendered, sentenceCuts: sentenceCuts, headWords: headWords, timeline: timeline, at: at,
    variant: variantOf, slide: slide, paperSlide: paperSlide, frame: frame, ctx: filmCtx, parts: parts, picSlide: picSlide, mediaList: mediaList,
    phase: phase, ease: ease, steps: steps, enter: enter, pick: pick, size: size, n3: n3,
    css: CSS, LIMITS: { media: MAX_MEDIA, beats: MAX_BEATS, items: MAX_ITEMS, intent: INTENT_MAX, text: TEXT_MAX, title: TITLE_MAX }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
