"""slk.py film-gallery - the page of the film's looks and effects (contract section 8.10, film/README.md). Python 3.9
stdlib only. No model, no network.

    python3 slk.py film-gallery            write site/film.html
    python3 slk.py film-gallery --check    exit 1 when site/film.html is stale (nothing written)
    python3 slk.py film-gallery -o FILE    write somewhere else

One static page: every look (film/styles/<name>/) and every effect (film/effects/<name>/) playing in a loop on a
sample beat (film/gallery/sample-ar.lesson.json, sample-fr.lesson.json), with the name to write in a film outline,
its options, and how to add your own (film/README.md). The app's own scripts and fonts are inlined: it works from
file://, on GitHub Pages and copied anywhere, with no other file and no network.
"""
from __future__ import annotations

import argparse
import os
import sys
from typing import Any, Dict, List

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_film as F  # noqa: E402
import slk_filmkit as FK  # noqa: E402

OUT_DEFAULT = os.path.join(ROOT, "site", "film.html")
SAMPLES = {"ar": os.path.join(ROOT, "film", "gallery", "sample-ar.lesson.json"),
           "fr": os.path.join(ROOT, "film", "gallery", "sample-fr.lesson.json")}

# the sample beat each effect plays on (items of the sample lessons), with params in each language
DEMO: Dict[str, Dict[str, Any]] = {
    "kashida": {"items": [], "params": {"ar": {"word": "الزَّمان"}, "fr": {"word": "temps"}}},
    "boxed": {"items": ["s1"], "params": {"ar": {"word": "الأَقْدَمِ"}, "fr": {"word": "ancien"}}},
    "typewriter": {"items": ["c1"], "params": {}},
    "chalk_write": {"items": [], "params": {}, "style": "chalkboard"},
    "stamp": {"items": ["c1"], "params": {}},
    "spotlight": {"items": ["f1"], "params": {"ar": {"focus": "center", "size": "large"}, "fr": {"focus": "center", "size": "large"}}},
    "push_in": {"items": ["f1"], "params": {"ar": {"amount": "strong"}, "fr": {"amount": "strong"}}},
    "page_turn": {"items": ["f1"], "params": {}},
    "timeline_train": {"items": ["s1"], "params": {}},
}
LOOK_DEMO = ["f1"]

PAGE_SCRIPTS = [s for s in F.PAGE_SCRIPTS if s != "app/ui/film.js"] + ["app/ui/film.js"]

BOOT = r"""
(function (root) {
  "use strict";
  var SLK = root.SLK, G = root.SLK_FILM_GALLERY, doc = root.document, W = G.words;
  var lessons = {}, ui = "ar", sampleLang = "ar", fxLook = "clean", previews = [], visible = [], still = false;
  try { still = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { still = false; }
  try { var q = /[?&]lang=(ar|fr|en)\b/.exec(root.location.search || ""); if (q) ui = q[1]; } catch (e) { /* file:// */ }
  Object.keys(G.lessons).forEach(function (l) {
    var r = SLK.lesson.load(G.lessons[l], SLK.specs);
    lessons[l] = Object.assign({}, r.lesson, { items: r.lesson.items.filter(function (it) { return r.accepted.indexOf(it.id) >= 0; }) });
  });
  var css = doc.createElement("style");
  css.textContent = SLK.filmUi.css();
  doc.head.appendChild(css);
  function T(k) { return (W[ui] && W[ui][k]) || W.en[k] || k; }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function label(spec) { return spec.label[ui] || spec.label.en; }

  function preview(kind, name, spec) {
    var box = el("div", "fg-frame"), stage = el("div", "slk-stage");
    box.appendChild(stage);
    box.setAttribute("aria-hidden", "true");
    var pv = { box: box, stage: stage, kind: kind, name: name, offset: (previews.length * 0.37) % 1 };
    previews.push(pv);
    if (root.IntersectionObserver) {
      new root.IntersectionObserver(function (es) { es.forEach(function (e) { pv.on = e.isIntersecting; }); }).observe(box);
    } else pv.on = true;
    return box;
  }
  function beatOf(pv) {
    var L = lessons[sampleLang];
    if (pv.kind === "look") return { beat: { id: "look", items: G.lookItems }, style: pv.name };
    var d = G.demo[pv.name] || { items: [], params: {} };
    var params = (d.params && d.params[sampleLang]) || {};
    return { beat: { id: "fx-" + pv.name, items: d.items.filter(function (id) { return L.items.some(function (it) { return it.id === id; }); }), effect: pv.name, params: params },
      style: d.style && fxLook === "clean" ? d.style : fxLook };
  }
  function draw(pv, now) {
    var L = lessons[sampleLang], ctx = SLK.film.ctx(L), b = beatOf(pv);
    var cyc = 7, u = ((now / 1000) / cyc + pv.offset) % 1, t = still ? 1 : Math.min(1, u * cyc / 6);
    var w = pv.box.clientWidth || 360;
    if (pv.w !== w) { pv.stage.style.transform = "scale(" + (w / 1280) + ")"; pv.w = w; }
    SLK.filmUi.paint(pv.stage, SLK.film.compose(b.beat, L, ctx, t, { title: L.title, style: b.style, time: now / 1000, light: false }));
  }
  function tick(now) {
    previews.forEach(function (pv) { if (pv.on || pv.first) { draw(pv, now); pv.first = false; } });
    if (!still) root.requestAnimationFrame(tick);
  }

  function chip(text) { var c = el("code", "fg-name", text); c.setAttribute("dir", "ltr"); return c; }
  function card(kind, name, spec) {
    var c = el("article", "fg-card");
    c.appendChild(preview(kind, name, spec));
    var h = el("h3", null, label(spec));
    c.appendChild(h);
    var line = el("p", "fg-line");
    line.appendChild(el("span", "fg-small", T("name") + " "));
    line.appendChild(chip(kind === "look" ? "\"style\": \"" + name + "\"" : "\"effect\": \"" + name + "\""));
    c.appendChild(line);
    // what it does, in the page's language (about_ar / about_fr; the English line is the model's, in `card effects`)
    var aw = ui === "ar" && spec.about_ar ? ["ar", "rtl", spec.about_ar] : ui === "fr" && spec.about_fr ? ["fr", "ltr", spec.about_fr] : ["en", "ltr", spec.about];
    var about = el("p", "fg-about", aw[2]);
    about.setAttribute("dir", aw[1]);
    about.setAttribute("lang", aw[0]);
    c.appendChild(about);
    if (kind === "effect") {
      var props = (spec.params && spec.params.properties) || {}, keys = Object.keys(props);
      if (keys.length) {
        var pl = el("p", "fg-params");
        pl.appendChild(el("span", "fg-small", T("params") + " "));
        keys.forEach(function (k) {
          var p = props[k], v = p.enum ? p.enum.join(" | ") : p.type === "integer" ? p.minimum + "–" + p.maximum : p.type === "array" ? "[…]" : p.type === "boolean" ? "true | false" : "…";
          pl.appendChild(chip(k + ": " + v));
          pl.appendChild(doc.createTextNode(" "));
        });
        c.appendChild(pl);
      }
    }
    return c;
  }
  function buttons(list, cur, on) {
    var row = el("div", "fg-switch");
    list.forEach(function (x) {
      var b = el("button", "fg-btn", x[1]);
      b.type = "button";
      b.setAttribute("aria-pressed", x[0] === cur ? "true" : "false");
      b.addEventListener("click", function () { on(x[0]); });
      row.appendChild(b);
    });
    return row;
  }
  var main = doc.getElementById("fg-root");
  function render() {
    previews = [];
    main.textContent = "";
    doc.documentElement.setAttribute("dir", ui === "ar" ? "rtl" : "ltr");
    doc.documentElement.setAttribute("lang", ui);
    var head = el("header", "fg-head");
    head.appendChild(el("h1", null, T("title")));
    head.appendChild(el("p", "fg-intro", T("intro")));
    head.appendChild(buttons([["ar", "العربية"], ["fr", "Français"], ["en", "English"]], ui, function (l) { ui = l; render(); }));
    var sw = el("div", "fg-row");
    sw.appendChild(el("span", "fg-small", T("sample")));
    sw.appendChild(buttons([["ar", T("s_ar")], ["fr", T("s_fr")]], sampleLang, function (l) { sampleLang = l; render(); }));
    head.appendChild(sw);
    main.appendChild(head);
    var s1 = el("section", "fg-sec");
    s1.appendChild(el("h2", null, T("looks")));
    s1.appendChild(el("p", "fg-hint", T("looks_line")));
    var g1 = el("div", "fg-grid");
    Object.keys(SLK.filmkit.styles).sort().forEach(function (n) { g1.appendChild(card("look", n, SLK.filmkit.styles[n])); });
    s1.appendChild(g1);
    main.appendChild(s1);
    var s2 = el("section", "fg-sec");
    s2.appendChild(el("h2", null, T("effects")));
    s2.appendChild(el("p", "fg-hint", T("effects_line")));
    var lr = el("div", "fg-row");
    lr.appendChild(el("span", "fg-small", T("on_look")));
    lr.appendChild(buttons(Object.keys(SLK.filmkit.styles).sort().map(function (n) { return [n, label(SLK.filmkit.styles[n])]; }), fxLook, function (l) { fxLook = l; render(); }));
    s2.appendChild(lr);
    var g2 = el("div", "fg-grid");
    Object.keys(SLK.filmkit.effects).sort().forEach(function (n) { g2.appendChild(card("effect", n, SLK.filmkit.effects[n])); });
    s2.appendChild(g2);
    main.appendChild(s2);
    var s3 = el("section", "fg-sec fg-add");
    s3.appendChild(el("h2", null, T("add")));
    s3.appendChild(el("p", null, T("add_line")));
    var a = el("a", "fg-btn fg-link", T("add_link"));
    a.href = "../film/README.md";
    s3.appendChild(a);
    main.appendChild(s3);
    previews.forEach(function (pv) { pv.first = true; });
    if (still) tick(0);
  }
  render();
  if (!still) root.requestAnimationFrame(tick);
  root.addEventListener("resize", function () { previews.forEach(function (pv) { pv.w = 0; pv.first = true; }); if (still) tick(0); });
})(typeof globalThis !== "undefined" ? globalThis : this);
"""

PAGE_CSS = """
:root{color-scheme:light}
body{margin:0;background:#faf6ef;color:#2b2620;font-family:"Readex",system-ui,-apple-system,"Segoe UI","Geeza Pro","Noto Sans Arabic",Tahoma,sans-serif;line-height:1.5}
#fg-root{max-width:1240px;margin:0 auto;padding:16px 16px 48px}
.fg-head h1{font-size:1.6em;margin:6px 0 4px;line-height:1.3}
.fg-intro{margin:0 0 12px;color:#4d463e;max-width:760px}
.fg-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:8px 0}
.fg-switch{display:flex;gap:8px;flex-wrap:wrap}
.fg-btn{min-height:44px;min-width:44px;border-radius:12px;border:1.5px solid #ddd3c3;background:#fff;color:#2b2620;font:inherit;font-size:15px;padding:6px 14px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;text-decoration:none}
.fg-btn[aria-pressed=true]{background:#0b6e60;border-color:#0b6e60;color:#fff;font-weight:600}
.fg-btn:focus-visible{outline:3px solid #0b6e60;outline-offset:2px}
.fg-sec{margin-top:28px}
.fg-sec h2{font-size:1.3em;margin:0 0 4px}
.fg-hint{margin:0 0 10px;color:#6b6257}
.fg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:16px}
.fg-card{background:#fff;border:1.5px solid #e4dccd;border-radius:16px;padding:10px;display:flex;flex-direction:column;gap:6px;min-width:0}
.fg-card h3{margin:2px 0 0;font-size:1.1em}
.fg-frame{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:10px;background:#faf6ef}
.fg-frame>.slk-stage{position:absolute;top:0;left:0;transform-origin:0 0}
.fg-line,.fg-params,.fg-about{margin:0;overflow-wrap:anywhere}
.fg-about{color:#4d463e;font-size:14px;text-align:start}
.fg-small{color:#6b6257;font-size:14px}
.fg-name{font-family:"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace;font-size:13px;background:#f4efe6;border-radius:6px;padding:2px 6px;display:inline-block;unicode-bidi:isolate}
.fg-add{background:#e3f1ec;border-radius:16px;padding:14px}
.fg-link{margin-top:6px}
"""

WORDS = {
    "ar": {"title": "أَشْكالُ الأَفْلامِ وَحَرَكاتُها",
           "intro": "يَخْتارُ مُساعِدُكُمْ شَكْلًا لِلْفيلْمِ وَحَرَكَةً لِبَعْضِ المَشاهِدِ بِكِتابَةِ اسْمِها فَقَط. هُنا تَرَوْنَها كُلَّها تَتَحَرَّكُ عَلى مِثال.",
           "looks": "أَشْكالُ الفيلْم", "looks_line": "شَكْلٌ واحِدٌ لِلْفيلْمِ كُلِّه.",
           "effects": "حَرَكاتُ المَشاهِد", "effects_line": "حَرَكَةٌ واحِدَةٌ لِمَشْهَد، في نِصْفِ المَشاهِدِ عَلى الأَكْثَر.",
           "name": "الاِسْمُ في خُطَّةِ الفيلْم:", "params": "خِيارات:", "sample": "المِثال:", "s_ar": "بِالعَرَبِيَّة", "s_fr": "بِالفَرَنْسِيَّة",
           "on_look": "عَلى شَكْل:", "add": "أُضيفُ شَكْلًا أَوْ حَرَكَةً مِنْ عِنْدي",
           "add_line": "مُجَلَّدٌ واحِد: film/styles/<الاسم> أَوْ film/effects/<الاسم>، ثُمَّ python3 slk.py bundle وَ python3 slk.py film-gallery. تَظْهَرُ هُنا وَحْدَها.",
           "add_link": "طَريقَةُ الإِضافَة (film/README.md)"},
    "fr": {"title": "Styles et effets des films",
           "intro": "Votre assistant choisit un style pour le film et un effet pour quelques scènes, juste en écrivant leur nom. Ici, vous les voyez tous bouger sur un exemple.",
           "looks": "Styles du film", "looks_line": "Un style pour tout le film.",
           "effects": "Effets des scènes", "effects_line": "Un effet par scène, dans la moitié des scènes au plus.",
           "name": "Le nom dans le plan du film :", "params": "Options :", "sample": "Exemple :", "s_ar": "en arabe", "s_fr": "en français",
           "on_look": "Sur le style :", "add": "Ajouter mon style ou mon effet",
           "add_line": "Un seul dossier : film/styles/<nom> ou film/effects/<nom>, puis python3 slk.py bundle et python3 slk.py film-gallery. Il apparaît ici tout seul.",
           "add_link": "Comment en ajouter un (film/README.md)"},
    "en": {"title": "Film looks and effects",
           "intro": "Your assistant picks a look for the film and an effect for a few beats just by writing their name. Here you see them all moving on an example.",
           "looks": "Film looks", "looks_line": "One look for the whole film.",
           "effects": "Beat effects", "effects_line": "One effect per beat, in half the beats at most.",
           "name": "The name in the film plan:", "params": "Options:", "sample": "Example:", "s_ar": "in Arabic", "s_fr": "in French",
           "on_look": "On the look:", "add": "Add your own look or effect",
           "add_line": "One folder: film/styles/<name> or film/effects/<name>, then python3 slk.py bundle and python3 slk.py film-gallery. It shows up here by itself.",
           "add_link": "How to add one (film/README.md)"},
}


def page_text() -> str:
    reg = FK.registry()
    lessons = {}
    used = set()
    for lang, path in SAMPLES.items():
        r = F.load_lesson(path)
        if not r["lesson"]:
            raise SystemExit("film-gallery: %s does not load: %s" % (path, r["error"]))
        lessons[lang] = r["lesson"]
        used.update(it.get("type") for it in r["lesson"]["items"] if isinstance(it, dict))
    families = sorted(set(f for s in reg["styles"] for f in FK.fonts_of(s)))
    texts = []
    for rel in PAGE_SCRIPTS:
        if rel == "app/components.js":
            src = F.components_js(sorted(x for x in used if isinstance(x, str)))
        elif rel == "app/filmkit.js":
            src = FK.kit_js(sorted(reg["styles"]), sorted(reg["effects"]))
        else:
            src = F._read(rel)
        texts.append((rel, src))
    data = {"lessons": lessons, "words": WORDS, "demo": DEMO, "lookItems": LOOK_DEMO}
    scripts = "\n".join("<script>/* %s */\n%s</script>" % (rel, F._safe_script(src)) for rel, src in texts)
    return """<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="frame-src 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Study Loop Kit (python3 slk.py film-gallery)">
<title>أَشْكالُ الأَفْلامِ وَحَرَكاتُها · Film looks and effects</title>
<style>%s
%s</style>
</head>
<body>
<main id="fg-root"></main>
<script>window.SLK_FILM_GALLERY = %s;</script>
%s
<script>%s</script>
</body>
</html>
""" % (F._font_css(families), PAGE_CSS.strip(), F.script_json(data), scripts, F._safe_script(BOOT))


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--check", action="store_true", help="exit 1 when site/film.html is stale; write nothing")
    p.add_argument("-o", "--out", default=None, help="the page to write (default site/film.html)")


def run(args: argparse.Namespace) -> int:
    probs = FK.problems()
    if probs:
        print("NOT OK: fix the film modules first:")
        for p in probs:
            print("  - " + p)
        return 1
    text = page_text()
    out = os.path.abspath(args.out) if args.out else OUT_DEFAULT
    rel = os.path.relpath(out, os.getcwd())
    if args.check:
        try:
            with open(out, encoding="utf-8") as fh:
                cur = fh.read()
        except OSError:
            cur = None
        if cur != text:
            print("%s is stale: run `python3 slk.py film-gallery`." % rel)
            return 1
        print("%s is up to date." % rel)
        return 0
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)
    reg = FK.registry()
    print("Wrote %s (%d KB): %d looks, %d effects, each playing on a sample beat." % (
        rel, len(text.encode("utf-8")) // 1024, len(reg["styles"]), len(reg["effects"])))
    return 0


COMMAND = {"name": "film-gallery", "help": "the page of the film's looks and effects (site/film.html; --check: stale?)",
           "args": _add_args, "run": run}
