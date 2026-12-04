"""slk.py film-gallery - the page of the film's looks, effects and layouts (contract sections 8.10, 8.21, film/README.md). Python 3.9
stdlib only. No model, no network.

    python3 slk.py film-gallery            write site/film.html
    python3 slk.py film-gallery --check    exit 1 when site/film.html is stale (nothing written)
    python3 slk.py film-gallery -o FILE    write somewhere else

One static page: every look (film/styles/<name>/), every effect (film/effects/<name>/), every component's slide
(components/<name>/slide.js: its choreography, SLK.act, played in a loop or scrubbed with a slider, on a golden item
of the sample's language) and every host (film/avatars/<name>/:
its poses frame by frame, and the host's moments on two sample beats) playing in a loop on a
sample beat (film/gallery/sample-ar.lesson.json, sample-fr.lesson.json), with the name to write in a film outline,
its options, and how to add your own (film/README.md). The app's own scripts and fonts are inlined: it works from
file://, on GitHub Pages and copied anywhere, with no other file and no network.

A documented exception to the site's CSP (script-src 'self', no inline scripts): this page IS its inlined runtime, so
its scripts and styles are inline. Its own policy still allows nothing from outside: no other script, style, font,
image, frame, form or connection (fonts and pictures are data: URLs).
The project's top bar and footer are written here as plain HTML (the same links as the lesson pages and the guides,
tools/slk_registry.py), and a <noscript> part says what the page is without JavaScript; the script redraws the bar
in the chosen language.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from typing import Any, Dict, List

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_film as F  # noqa: E402
import slk_filmkit as FK  # noqa: E402
import slk_registry as R  # noqa: E402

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
    "countdown_ring": {"items": ["c1"], "params": {}},
    "your_turn": {"items": ["c1"], "params": {}},
    "answer_reveal": {"items": ["c1"], "params": {}},
    "star_reward": {"items": ["c1"], "params": {}},
    "pause_card": {"items": [], "params": {"ar": {"text": "عَنِ الأَسْئِلَةِ الخَمْسَة"}, "fr": {"text": "Les questions 1 à 5"}}},
    "wipe": {"items": ["f1"], "params": {}},
    "part_banner": {"items": ["f1"], "params": {"ar": {"page": "12"}, "fr": {"page": "12"}}},
    "parts_map": {"items": [], "params": {"ar": {"labels": ["الحَدَث", "المَكان", "الزَّمان", "الخَطُّ الزَّمَنِيّ"]},
                                          "fr": {"labels": ["L'événement", "Le lieu", "Le temps", "La frise"]}}},
    "ken_burns": {"items": [], "media": True, "params": {"ar": {"zoom": "strong", "move": "end"}, "fr": {"zoom": "strong", "move": "end"}}},
    "walk_trail": {"items": ["f1"], "params": {"ar": {"icon": "🐇", "mode": "hop"}, "fr": {"icon": "🐇", "mode": "hop"}}},
    "heartbeat": {"items": ["f1"], "params": {"ar": {"bpm": 90, "label": "نَبْضَة في الدَّقيقَة"}, "fr": {"bpm": 90, "label": "battements par minute"}}},
    "counter": {"items": ["f1"], "params": {"ar": {"from": 0, "to": 80, "step": 10, "unit": "نَبْضَة"}, "fr": {"from": 0, "to": 80, "step": 10, "unit": "battements"}}},
    "balance": {"items": ["f1"], "params": {"ar": {"left": "كيلوغْرام", "right": "غْرام"}, "fr": {"left": "1 kg", "right": "100 g"}}},
}
# a book picture for the effects that move one (ken_burns): drawn here as an SVG engraving, inlined as a data: URL
PICTURE = ("<svg xmlns='http://www.w3.org/2000/svg' width='1200' height='800' viewBox='0 0 1200 800'>"
           "<defs><linearGradient id='s' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#f6e7c8'/><stop offset='1' stop-color='#e9cf9c'/></linearGradient>"
           "<pattern id='h' width='8' height='8' patternUnits='userSpaceOnUse' patternTransform='rotate(35)'><path d='M0 0V8' stroke='#7a5a35' stroke-width='1.2' opacity='.35'/></pattern></defs>"
           "<rect width='1200' height='800' fill='url(#s)'/><circle cx='920' cy='190' r='86' fill='#f3c76a' stroke='#7a5a35' stroke-width='3'/>"
           "<path d='M0 520 C180 420 330 450 480 500 S820 430 1200 470 V800 H0Z' fill='#c9a56b' stroke='#5a3f22' stroke-width='3'/>"
           "<path d='M0 520 C180 420 330 450 480 500 S820 430 1200 470 V800 H0Z' fill='url(#h)'/>"
           "<path d='M0 640 C260 580 520 610 760 650 S1060 610 1200 620 V800 H0Z' fill='#a9824a' stroke='#5a3f22' stroke-width='3'/>"
           "<path d='M240 520 V360 M240 400 L190 350 M240 430 L300 370' stroke='#4a3220' stroke-width='14' stroke-linecap='round' fill='none'/>"
           "<circle cx='240' cy='320' r='92' fill='#7d9a52' stroke='#3e4a22' stroke-width='3'/><circle cx='240' cy='320' r='92' fill='url(#h)'/>"
           "<path d='M620 500 l60 -90 l60 90 Z M640 500 v-60 h80 v60' fill='#e8d3a8' stroke='#5a3f22' stroke-width='4'/>"
           "<path d='M820 560 q30 -30 60 0 q30 -30 60 0' stroke='#5a3f22' stroke-width='4' fill='none'/></svg>")
PICTURE_URL = "data:image/svg+xml;charset=utf-8," + PICTURE.replace("#", "%23").replace("<", "%3C").replace(">", "%3E")
PICTURE_ALT = {"ar": "رَسْمٌ مِنَ الكِتاب: قَرْيَةٌ وَشَجَرَةٌ تَحْتَ الشَّمْس", "fr": "Image du livre : un village et un arbre au soleil"}
LOOK_DEMO = ["f1"]
# the golden item each component's slide plays on, per sample language (else the first golden of that language that
# the app accepts, else the component's example in its own language)
COMP_PICK = {"sequence": {"ar": "ar-timeline-eastern", "fr": "fr-timeline"}, "diagram": {"ar": "ar-map", "fr": "fr-map-six"},
             "callout": {"ar": "ar-remember", "fr": "fr-careful"}, "classify": {"ar": "ar-events", "fr": "fr-three-groups"}}


def component_demos() -> Dict[str, Any]:
    """{component: {"ar": {"item", "lang"}, "fr": {...}}} from components/<name>/golden/*.json (the case files)."""
    out: Dict[str, Any] = {}
    cdir = os.path.join(ROOT, "components")
    for name in sorted(os.listdir(cdir)):
        folder = os.path.join(cdir, name)
        if not os.path.isfile(os.path.join(folder, "component.json")) or not os.path.isfile(os.path.join(folder, "slide.js")):
            continue
        with open(os.path.join(folder, "component.json"), encoding="utf-8") as fh:
            spec = json.load(fh)
        gdir, cases = os.path.join(folder, "golden"), {}
        if os.path.isdir(gdir):
            for f in sorted(os.listdir(gdir)):
                if f.endswith(".json") and not f.endswith(".variant.json"):
                    with open(os.path.join(gdir, f), encoding="utf-8") as fh:
                        c = json.load(fh)
                    if not c.get("refused") and isinstance(c.get("item"), dict):
                        cases[f[:-5]] = c
        ex = {"item": spec.get("example"), "lang": "ar"}
        demo = {}
        for lang in ("ar", "fr"):
            want = COMP_PICK.get(name, {}).get(lang)
            pick = cases.get(want) if want else None
            if pick is None:
                pick = next((c for k, c in sorted(cases.items()) if (c.get("lang") or "ar") == lang), None)
            demo[lang] = {"item": pick["item"], "lang": pick.get("lang") or lang} if pick else ex
        out[name] = demo
    return out


# the sample beat each layout plays on (film/layouts/<name>/, contract section 8.21): items of the sample lessons, the
# picture above (with a crop on its tree where a layout needs one), a narration so the parts come on its words
LAYOUT_DEMO: Dict[str, Dict[str, Any]] = {
    "word": {"items": [], "text": {"ar": "الحَدَثُ وَالمَكانُ وَالزَّمان: ثَلاثُ كَلِمات.", "fr": "Les repères du temps : trois mots."}},
    "bleed": {"items": ["k1", "k2"], "media": [30, 18, 26, 62],
              "text": {"ar": "أَنْظُرُ إِلى الشَّجَرَةِ في الرَّسْم. أَتَذَكَّرُ: الزَّمانُ يَمْتَدُّ مِنَ الماضي إِلى الحاضِر. حِيلَتي: أَقْرَأُ مِنَ اليَمين.",
                       "fr": "Regarde l’arbre du dessin. À retenir : le temps va du passé au présent. Le truc : je lis de gauche à droite."}},
    "side": {"items": ["k1", "f1"], "media": [10, 30, 40, 60],
             "text": {"ar": "هذا رَسْمٌ مِنَ الكِتاب. أَتَذَكَّرُ: الزَّمانُ يَمْتَدُّ مِنَ الماضي إِلى الحاضِر. ما هُوَ الزَّمان؟",
                      "fr": "Voici une image du livre. À retenir : le temps va du passé au présent. Qu’est-ce que le temps ?"}},
    "zoom": {"items": ["k1"], "media": [12, 30, 30, 50],
             "text": {"ar": "أَبْحَثُ عَنِ الشَّجَرَةِ في الصَّفْحَة. أَتَذَكَّرُ: الزَّمانُ يَمْتَدُّ مِنَ الماضي إِلى الحاضِر.",
                      "fr": "Je cherche l’arbre dans la page. À retenir : le temps va du passé au présent."}},
    "compare": {"items": ["k1", "f1"], "text": {"ar": "أَتَذَكَّرُ: الزَّمانُ يَمْتَدُّ. ما هُوَ الزَّمان؟", "fr": "À retenir : le temps va du passé au présent. Qu’est-ce que le temps ?"}},
    "desk": {"items": ["c1"]},
    "card": {"items": ["f1"]},
}

PAGE_SCRIPTS = [s for s in F.PAGE_SCRIPTS if s != "app/ui/film.js"] + ["app/ui/film.js"]

BOOT = r"""
(function (root) {
  "use strict";
  var SLK = root.SLK, G = root.SLK_FILM_GALLERY, doc = root.document, W = G.words;
  var lessons = {}, ui = "ar", sampleLang = "ar", fxLook = "clean", previews = [], visible = [], still = false;
  try { still = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { still = false; }
  // the page's language: ?lang=, then the choice kept by the front page and the lesson pages, then the browser's
  var LKEY = "slk.home.lang", fromQuery = false;
  function store() { try { return root.localStorage || null; } catch (e) { return null; } }
  try { var q = /[?&]lang=(ar|fr|en)\b/.exec(root.location.search || ""); if (q) { ui = q[1]; fromQuery = true; } } catch (e) { /* file:// */ }
  if (!fromQuery) {
    var kept = null;
    try { var st = store(); kept = st && st.getItem(LKEY); } catch (e) { kept = null; }
    if (kept === "ar" || kept === "fr" || kept === "en") ui = kept;
    else {
      var nl = (root.navigator && (root.navigator.languages || [root.navigator.language])) || [];
      for (var li = 0; li < nl.length; li++) { var two = String(nl[li] || "").slice(0, 2).toLowerCase(); if (two === "ar" || two === "fr" || two === "en") { ui = two; break; } }
    }
  }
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
  // an avatar's preview: two beats in a loop, the host's moments: the entrance, pointing at a book picture, talking,
  // your turn beside the ring and a cheer on the star; then the recap's cheer, the goodbye wave and the exit
  function hostDemo(pv, now) {
    var L = lessons[sampleLang], q = SLK.film.quizPlan([{ id: "hq", items: ["c1"] }], L, {})[0];
    var A = 7 + (q ? q.think + q.reveal : 0), B = 6.5, u = ((now / 1000) + pv.offset * (A + B)) % (A + B);
    var pic = { image: "gallery-picture.svg", size: [1200, 800], alt: G.pictureAlt[sampleLang] || "" };
    if (still) return { beat: { id: "hq", items: ["c1"], media: pic }, t: 0.3, opts: { base: 7, host: { name: pv.name } } };
    if (u < A) return { beat: { id: "hq", items: ["c1"], media: pic }, t: u / A, opts: { quiz: q, base: 7, hud: true, stars: 0,
      host: { name: pv.name, first: true, talk: [2.3, 6.4], text: "" } } };
    return { beat: { id: "hr", items: [], recap: true }, t: (u - A) / B, opts: { base: B, hud: true, stars: 1, host: { name: pv.name, last: true, talk: [1.8, 4.2] } } };
  }
  function beatOf(pv) {
    var L = lessons[sampleLang];
    if (pv.kind === "look") return { beat: { id: "look", items: G.lookItems }, style: pv.name };
    if (pv.kind === "layout") {
      var ld = G.layoutDemo[pv.name] || { items: [] }, lb = { id: "ly-" + pv.name, layout: pv.name, text: (ld.text && ld.text[sampleLang]) || "",
        items: ld.items.filter(function (id) { return L.items.some(function (it) { return it.id === id; }); }) };
      if (ld.media) lb.media = { image: "gallery-picture.svg", size: [1200, 800], crop: ld.media, alt: G.pictureAlt[sampleLang] || "" };
      lb.say = SLK.film.sayBeat ? SLK.film.sayBeat(lb, { base: 7 }) : null;
      return { beat: lb, style: fxLook };
    }
    var d = G.demo[pv.name] || { items: [], params: {} };
    var params = (d.params && d.params[sampleLang]) || {};
    var beat = { id: "fx-" + pv.name, items: d.items.filter(function (id) { return L.items.some(function (it) { return it.id === id; }); }), effect: pv.name, params: params };
    if (d.media) beat.media = { image: "gallery-picture.svg", size: [1200, 800], alt: G.pictureAlt[sampleLang] || "" };
    return { beat: beat, style: d.style && fxLook === "clean" ? d.style : fxLook };
  }
  // a component's slide alone on the stage (SLK.film.slide): in a loop, or held where its slider was put
  function drawComp(pv, now) {
    var d = G.comps[pv.name][sampleLang], lang = d.lang || sampleLang;
    var ctx = SLK.film.ctx({ lang: lang, dir: lang === "ar" ? "rtl" : "ltr" }, lang, function () { return G.picture; });
    var w = pv.box.clientWidth || 360;
    if (pv.w !== w) { pv.stage.style.transform = "scale(" + (w / 1280) + ")"; pv.w = w; }
    var t = pv.hold !== null && pv.hold !== undefined ? pv.hold : still ? 1 : Math.min(1, (((now / 1000) / 7 + pv.offset) % 1) * 7 / 6);
    if (pv.range && pv.hold === null) pv.range.value = String(Math.round(t * 1000));
    if (!pv.v || pv.vl !== sampleLang) { pv.v = SLK.film.variant(d.item); pv.vl = sampleLang; }
    var html;
    try { html = SLK.film.slide(pv.v, ctx, t); } catch (e) { html = ""; }
    if (pv.last !== html) { pv.stage.innerHTML = html; pv.last = html; }
  }
  function draw(pv, now) {
    if (pv.kind === "comp") return drawComp(pv, now);
    var L = lessons[sampleLang], ctx = SLK.film.ctx(L, null, function (p) { return p === "gallery-picture.svg" ? G.picture : null; });
    var w = pv.box.clientWidth || 360;
    if (pv.w !== w) { pv.stage.style.transform = "scale(" + (w / 1280) + ")"; pv.w = w; }
    if (pv.kind === "avatar") {
      var hd = hostDemo(pv, now);
      SLK.filmUi.paint(pv.stage, SLK.film.compose(hd.beat, L, ctx, hd.t, Object.assign({ title: L.title, style: fxLook, time: now / 1000, light: false }, hd.opts)));
      return;
    }
    var b = beatOf(pv);
    var cyc = 7, u = ((now / 1000) / cyc + pv.offset) % 1, t = still ? 1 : Math.min(1, u * cyc / 6);
    SLK.filmUi.paint(pv.stage, SLK.film.compose(b.beat, L, ctx, t, { title: L.title, style: b.style, time: now / 1000, light: false }));
  }
  function tick(now) {
    previews.forEach(function (pv) { if (pv.on || pv.first) { draw(pv, now); pv.first = false; } });
    if (!still) root.requestAnimationFrame(tick);
  }

  // a component's card: its slide, a play / pause button and a slider through its progress (0 -> 1)
  function compCard(name) {
    var c = el("article", "fg-card"), box = preview("comp", name, {}), pv = previews[previews.length - 1];
    pv.hold = null;
    c.appendChild(box);
    c.appendChild(el("h3", null, name.replace(/_/g, " ")));
    var row = el("div", "fg-scrub"), btn = el("button", "fg-btn fg-play", T("pause")), range = el("input", "fg-range");
    btn.type = "button";
    range.type = "range"; range.min = "0"; range.max = "1000"; range.step = "1"; range.value = "0";
    range.setAttribute("aria-label", T("progress") + " — " + name);
    range.setAttribute("dir", "ltr");
    pv.range = range;
    btn.addEventListener("click", function () {
      pv.hold = pv.hold === null ? (+range.value || 0) / 1000 : null;
      btn.textContent = T(pv.hold === null ? "pause" : "play");
      pv.first = true; if (still) tick(0);
    });
    range.addEventListener("input", function () { pv.hold = (+range.value || 0) / 1000; btn.textContent = T("play"); pv.first = true; draw(pv, 0); });
    row.appendChild(btn);
    row.appendChild(range);
    c.appendChild(row);
    var line = el("p", "fg-line");
    line.appendChild(el("span", "fg-small", T("comp_name") + " "));
    line.appendChild(chip("\"type\": \"" + name + "\""));
    c.appendChild(line);
    return c;
  }
  function chip(text) { var c = el("code", "fg-name", text); c.setAttribute("dir", "ltr"); return c; }
  function card(kind, name, spec) {
    var c = el("article", "fg-card");
    c.appendChild(preview(kind, name, spec));
    var h = el("h3", null, label(spec));
    c.appendChild(h);
    var line = el("p", "fg-line");
    line.appendChild(el("span", "fg-small", T("name") + " "));
    line.appendChild(chip(kind === "look" ? "\"style\": \"" + name + "\"" : kind === "avatar" ? "\"host\": \"" + name + "\"" : kind === "layout" ? "\"layout\": \"" + name + "\"" : "\"effect\": \"" + name + "\""));
    c.appendChild(line);
    // what it does, in the page's language (about_ar / about_fr; the English line is the model's, in `card effects`)
    var aw = ui === "ar" && spec.about_ar ? ["ar", "rtl", spec.about_ar] : ui === "fr" && spec.about_fr ? ["fr", "ltr", spec.about_fr] : ["en", "ltr", spec.about];
    var about = el("p", "fg-about", aw[2]);
    about.setAttribute("dir", aw[1]);
    about.setAttribute("lang", aw[0]);
    c.appendChild(about);
    if (kind === "avatar") {
      // every pose, frame by frame, as the film draws it
      var strip = el("div", "fg-poses");
      Object.keys(spec.poses).sort().forEach(function (p) {
        spec.poses[p].forEach(function (f, k) {
          var tile = el("figure", "fg-pose"), pic = el("i", "fs-host-art av-" + name + "-" + p + "-" + k);
          pic.setAttribute("aria-hidden", "true");
          tile.appendChild(pic);
          var cap = el("figcaption", null, p + (spec.poses[p].length > 1 ? " " + (k + 1) : ""));
          cap.setAttribute("dir", "ltr");
          tile.appendChild(cap);
          strip.appendChild(tile);
        });
      });
      c.appendChild(strip);
      var lic = el("p", "fg-params");
      lic.appendChild(el("span", "fg-small", T("licence") + " "));
      lic.appendChild(chip(spec.licence.name));
      lic.appendChild(el("span", "fg-small", " " + spec.licence.credit));
      c.appendChild(lic);
      // the character (avatar.json "persona"): who it is, how it talks, its own lines as a child the kit does not
      // know hears them (the page's language when the character speaks it, else its first)
      var pz = SLK.film.hostPersona ? SLK.film.hostPersona(name) : null;
      if (pz) {
        var box = el("div", "fg-persona");
        var who = el("p", "fg-who");
        who.appendChild(el("strong", null, (pz.name && (pz.name[ui] || pz.name.en)) || name));
        who.appendChild(el("span", "fg-small", " · " + T(pz.gender === "f" ? "p_she" : "p_he") + " · " + T("p_voice") + " "));
        who.appendChild(chip((pz.voice && pz.voice.name) || "?"));
        box.appendChild(who);
        var ab = pz.about || {}, al = ab[ui] ? ui : "en";
        var abp = el("p", "fg-about", ab[al] || "");
        abp.setAttribute("dir", al === "ar" ? "rtl" : "ltr");
        abp.setAttribute("lang", al);
        box.appendChild(abp);
        var ll = pz.lines[ui] ? ui : ["ar", "fr", "en"].filter(function (l) { return pz.lines[l]; })[0];
        var said = el("div", "fg-lines");
        said.setAttribute("dir", ll === "ar" ? "rtl" : "ltr");
        said.setAttribute("lang", ll);
        // what it calls a girl, a boy, and a child the film does not know
        var cl = pz.calls && typeof pz.calls[ll] === "string" ? pz.calls[ll] : "";
        if (cl) {
          var crow = el("p", "fg-say"), seen = {};
          crow.appendChild(el("span", "fg-small", T("p_calls")));
          ["f", "m", null].forEach(function (g) {
            var w = String(SLK.film.gendered(cl, g)).replace(/\s+/g, " ").trim();
            if (!w || seen[w]) return;
            seen[w] = 1;
            crow.appendChild(el("q", "fg-bubble", w));
          });
          said.appendChild(crow);
        }
        [["greeting", 0], ["turn", 0], ["praise", 0], ["praise", 1], ["retry", 0], ["catchphrase", 0], ["signoff", 0]].forEach(function (kv) {
          var text = SLK.film.hostLine(name, kv[0], { lang: ll, g: null }, kv[1]);
          if (!text) return;
          var row = el("p", "fg-say");
          row.appendChild(el("span", "fg-small", T("p_" + kv[0])));
          row.appendChild(el("q", "fg-bubble", text));
          said.appendChild(row);
        });
        box.appendChild(said);
        var langs = ["ar", "fr", "en"].filter(function (l) { return pz.lines[l]; });
        box.appendChild(el("p", "fg-small", T("p_speaks") + " " + langs.join(" · ")));
        c.appendChild(box);
      }
    }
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
  var main = doc.getElementById("fg-root"), bar = doc.getElementById("fg-bar"), foot = doc.getElementById("fg-foot");
  function link(href, text, cls) { var a = el("a", cls || null, text); a.href = href; return a; }
  function setLang(l) {
    ui = l;
    try { var st = store(); if (st) st.setItem(LKEY, l); } catch (e) { /* private mode */ }
    try { if (root.history && root.history.replaceState) root.history.replaceState(null, "", "?lang=" + l + (root.location.hash || "")); } catch (e) { /* file: pages */ }
    render();
    var cur = bar.querySelector('[data-set-lang="' + l + '"]');
    if (cur) cur.focus();
  }
  // the project's top bar (as on the front page, the lesson pages and the guides) and its footer
  function chrome() {
    bar.textContent = "";
    var w = el("div", "fg-wrap fg-barin");
    var brand = link("../index.html", "", "fg-brand");
    brand.setAttribute("aria-label", T("brand"));
    brand.innerHTML = G.brandSvg;
    var bt = el("span", null, T("brand")), small = el("small", null, T("brand2"));
    small.setAttribute("lang", ui === "ar" ? "en" : "ar");
    bt.appendChild(small);
    brand.appendChild(bt);
    w.appendChild(brand);
    var menu = el("nav", "fg-menu");
    menu.setAttribute("aria-label", T("menu"));
    G.menu[ui].forEach(function (m) {
      var a = link(m[0], m[1]);
      if (m[2] === "films") a.setAttribute("aria-current", "page");
      menu.appendChild(a);
    });
    w.appendChild(menu);
    var th = el("button", "fg-theme");
    th.type = "button";
    th.setAttribute("aria-label", T("theme"));
    th.title = T("theme");
    th.innerHTML = G.themeSvg;
    th.addEventListener("click", function () {
      var html = doc.documentElement, set = html.getAttribute("data-theme");
      var dark = set ? set === "dark" : !!(root.matchMedia && root.matchMedia("(prefers-color-scheme: dark)").matches);
      var next = dark ? "light" : "dark";
      html.setAttribute("data-theme", next);
      try { var st = store(); if (st) st.setItem("slk.home.theme", next); } catch (e) { /* private mode */ }
    });
    w.appendChild(th);
    var langs = el("nav", "fg-langs");
    langs.setAttribute("aria-label", T("lang"));
    [["ar", "ع"], ["fr", "FR"], ["en", "EN"]].forEach(function (x) {
      var a = link("?lang=" + x[0], x[1]);
      a.setAttribute("lang", x[0]);
      a.setAttribute("data-set-lang", x[0]);
      if (x[0] === ui) a.setAttribute("aria-current", "true");
      a.addEventListener("click", function (e) { e.preventDefault(); setLang(x[0]); });
      langs.appendChild(a);
    });
    w.appendChild(langs);
    bar.appendChild(w);
    // phones: the menu is a row that scrolls sideways; the page being read is brought into it
    var here = menu.querySelector("[aria-current]");
    if (here && menu.scrollWidth > menu.clientWidth) { try { here.scrollIntoView({ block: "nearest", inline: "center" }); } catch (e) { /* old browsers */ } }
    foot.textContent = "";
    var fw = el("div", "fg-wrap"), cols = el("div", "fg-cols");
    G.footer[ui].links.forEach(function (m) { cols.appendChild(link(m[0], m[1])); });
    fw.appendChild(cols);
    var line = el("p");
    line.innerHTML = G.footer[ui].line;  // the licence line, built and escaped in Python (slk_registry.footer_line)
    fw.appendChild(line);
    foot.appendChild(fw);
  }
  function render() {
    previews = [];
    main.textContent = "";
    doc.documentElement.setAttribute("dir", ui === "ar" ? "rtl" : "ltr");
    doc.documentElement.setAttribute("lang", ui);
    doc.title = T("title") + " — " + T("brand");
    chrome();
    var hero = el("section", "fg-hero"), head = el("div", "fg-wrap fg-head");
    var kick = el("p", "fg-kick");
    kick.appendChild(el("span", "fg-chip", T("chip")));
    head.appendChild(kick);
    head.appendChild(el("h1", null, T("title")));
    head.appendChild(el("p", "fg-intro", T("intro")));
    var sw = el("div", "fg-row");
    sw.appendChild(el("span", "fg-small", T("sample")));
    sw.appendChild(buttons([["ar", T("s_ar")], ["fr", T("s_fr")]], sampleLang, function (l) { sampleLang = l; render(); }));
    head.appendChild(sw);
    hero.appendChild(head);
    main.appendChild(hero);
    var body = el("div", "fg-wrap");
    main.appendChild(body);
    main = body;
    var s1 = el("section", "fg-sec");
    s1.appendChild(el("h2", null, T("looks")));
    s1.appendChild(el("p", "fg-hint", T("looks_line")));
    var g1 = el("div", "fg-grid fg-looks");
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
    var lays = SLK.filmkit.layouts || {};
    if (Object.keys(lays).length) {
      var s5 = el("section", "fg-sec");
      s5.appendChild(el("h2", null, T("layouts")));
      s5.appendChild(el("p", "fg-hint", T("layouts_line")));
      var g5 = el("div", "fg-grid");
      Object.keys(lays).sort(function (a, b) { return (lays[a].rank - lays[b].rank) || (a < b ? -1 : 1); }).forEach(function (n) { g5.appendChild(card("layout", n, lays[n])); });
      s5.appendChild(g5);
      main.appendChild(s5);
    }
    var s6 = el("section", "fg-sec");
    s6.appendChild(el("h2", null, T("comps")));
    s6.appendChild(el("p", "fg-hint", T("comps_line")));
    var g6 = el("div", "fg-grid");
    Object.keys(G.comps).sort().forEach(function (n) { if (SLK.components[n] && SLK.components[n].slide) g6.appendChild(compCard(n)); });
    s6.appendChild(g6);
    main.appendChild(s6);
    var avs = SLK.filmkit.avatars || {};
    if (Object.keys(avs).length) {
      var s4 = el("section", "fg-sec");
      s4.id = "hosts"; // site/film.html#hosts
      s4.appendChild(el("h2", null, T("hosts")));
      s4.appendChild(el("p", "fg-hint", T("hosts_line")));
      var g4 = el("div", "fg-grid fg-hosts");
      Object.keys(avs).sort().forEach(function (n) { g4.appendChild(card("avatar", n, avs[n])); });
      s4.appendChild(g4);
      main.appendChild(s4);
    }
    // the illustrations (film/art/<pack>/, contract section 8.23): every sprite of every pack, its name for "art", its tags
    var packs = SLK.filmkit.art || {}, pics = SLK.filmArt || {};
    if (Object.keys(packs).length) {
      var s7 = el("section", "fg-sec");
      s7.appendChild(el("h2", null, T("art")));
      s7.appendChild(el("p", "fg-hint", T("art_line")));
      Object.keys(packs).sort().forEach(function (pn) {
        var pk = packs[pn], lic = pk.licence || {};
        s7.appendChild(el("h3", null, ((pk.label && pk.label[ui]) || pn) + " · " + (lic.name || "") + " · " + (lic.credit || "")));
        var g7 = el("div", "fg-grid fg-art");
        Object.keys(pk.sprites || {}).sort().forEach(function (sn) {
          var sp = pk.sprites[sn], fig = el("figure", "fg-sprite"), im = doc.createElement("img");
          im.src = (pics[pn] || {})[sn] || "";
          im.alt = (sp.label && sp.label[ui]) || sn;
          im.loading = "lazy";
          fig.appendChild(im);
          var cap = el("figcaption");
          cap.appendChild(chip("\"sprite\": \"" + sn + "\""));
          cap.appendChild(el("span", "fg-tags", ((sp.tags && sp.tags[ui]) || []).slice(0, 6).join(" · ")));
          fig.appendChild(cap);
          g7.appendChild(fig);
        });
        s7.appendChild(g7);
      });
      main.appendChild(s7);
    }
    var s3 = el("section", "fg-sec fg-add");
    s3.appendChild(el("h2", null, T("add")));
    s3.appendChild(el("p", null, T("add_line")));
    s3.appendChild(el("p", null, T("add_host")));
    var a = el("a", "fg-btn fg-link", T("add_link"));
    a.href = "../film/README.md";
    s3.appendChild(a);
    main.appendChild(s3);
    main = doc.getElementById("fg-root");
    previews.forEach(function (pv) { pv.first = true; });
    if (still) tick(0);
  }
  render();
  if (!still) root.requestAnimationFrame(tick);
  // a link to a section the page built (site/film.html#hosts)
  try { var hh = /^#([a-z]{2,16})$/.exec(root.location.hash || ""), ht = hh ? doc.getElementById(hh[1]) : null; if (ht) ht.scrollIntoView(); } catch (e) { /* no location */ }
  root.addEventListener("resize", function () { previews.forEach(function (pv) { pv.w = 0; pv.first = true; }); if (still) tick(0); });
})(typeof globalThis !== "undefined" ? globalThis : this);
"""

PAGE_CSS = """
:root{color-scheme:light dark;--bg:#f7f4ee;--paper:#fffdf9;--ink:#1f2522;--muted:#59625d;--line:#e2dccf;--brand:#0b6e60;--brand-ink:#fff;--soft:#e4f1ed;--warm:#fbefe0;--accent:#9a5214;--code:#f4efe6;--shadow:0 1px 2px rgba(31,37,34,.06),0 12px 32px -12px rgba(31,37,34,.22)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#121614;--paper:#1a201d;--ink:#eef2ef;--muted:#a7b2ac;--line:#2e3833;--brand:#45b8a3;--brand-ink:#08130f;--soft:#1b2f2a;--warm:#2a2219;--accent:#e8a467;--code:#243029;--shadow:0 1px 2px rgba(0,0,0,.4),0 16px 40px -16px rgba(0,0,0,.7)}}
:root[data-theme="dark"]{--bg:#121614;--paper:#1a201d;--ink:#eef2ef;--muted:#a7b2ac;--line:#2e3833;--brand:#45b8a3;--brand-ink:#08130f;--soft:#1b2f2a;--warm:#2a2219;--accent:#e8a467;--code:#243029;--shadow:0 1px 2px rgba(0,0,0,.4),0 16px 40px -16px rgba(0,0,0,.7)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:"Readex",system-ui,-apple-system,"Segoe UI","Geeza Pro","Noto Sans Arabic",Tahoma,sans-serif;line-height:1.6;font-size:17px}
a{color:var(--brand)}
.fg-wrap{max-width:1120px;margin:0 auto;padding:0 20px}
/* the project's top bar (assets/home/site.css .bar, inlined: this page needs no other file) */
#fg-bar{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.fg-barin{display:flex;align-items:center;gap:16px;min-height:64px;flex-wrap:wrap}
.fg-brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:var(--ink);font-weight:700;font-size:1.05rem;line-height:1.3}
.fg-brand svg{flex:none}
.fg-brand small{display:block;font-weight:400;color:var(--muted);font-size:.78rem;line-height:1.2}
.fg-menu{display:flex;gap:4px 18px;flex-wrap:wrap;margin-inline-start:auto;font-size:.95rem}
.fg-menu a{color:var(--ink);text-decoration:none;padding:6px 2px}
.fg-menu a:hover,.fg-menu a[aria-current="page"]{color:var(--brand)}
.fg-menu a[aria-current="page"]{font-weight:700}
.fg-theme{width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:var(--paper);color:var(--ink);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none}
.fg-theme .i-sun{display:none}
:root[data-theme="dark"] .fg-theme .i-sun{display:block}:root[data-theme="dark"] .fg-theme .i-moon{display:none}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .fg-theme .i-sun{display:block}:root:not([data-theme="light"]) .fg-theme .i-moon{display:none}}
.fg-langs{display:flex;border:1px solid var(--line);border-radius:999px;padding:3px;background:var(--paper)}
.fg-langs a{min-width:44px;min-height:36px;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;text-decoration:none;color:var(--muted);font-size:.9rem;font-weight:700;padding:0 10px}
.fg-langs a[aria-current="true"]{background:var(--brand);color:var(--brand-ink)}
a:focus-visible,button:focus-visible{outline:3px solid var(--brand);outline-offset:3px;border-radius:8px}
@media (max-width:760px){.fg-barin{row-gap:0}.fg-theme{margin-inline-start:auto}.fg-menu{order:5;flex:1 0 100%;flex-wrap:nowrap;overflow-x:auto;gap:6px;margin:0 -20px;padding:0 20px 10px;scrollbar-width:none;font-size:.88rem}.fg-menu a{flex:none;padding:5px 12px;border-radius:999px;border:1px solid var(--line);background:var(--paper);white-space:nowrap}.fg-menu a[aria-current="page"]{background:var(--brand);border-color:var(--brand);color:var(--brand-ink)}}
@media (max-width:480px){.fg-wrap{padding:0 16px}.fg-menu{margin:0 -16px;padding:0 16px 10px}.fg-barin{gap:8px}.fg-brand{font-size:.95rem;gap:8px}.fg-brand svg{width:32px;height:32px}.fg-brand small{display:none}.fg-langs a{min-width:34px;padding:0 6px}.fg-theme{width:40px;height:40px}}
/* hero */
.fg-hero{padding:40px 0 30px;background:linear-gradient(var(--soft),var(--bg) 88%);border-bottom:1px solid var(--line)}
.fg-kick{margin:0 0 12px}
.fg-chip{display:inline-block;padding:4px 12px;border-radius:999px;background:var(--paper);border:1px solid var(--line);color:var(--brand);font-weight:700;font-size:.85rem}
.fg-head h1{font-size:clamp(1.8rem,4vw,2.7rem);margin:0 0 10px;line-height:1.3;letter-spacing:-.01em}
[lang="ar"] .fg-head h1{letter-spacing:0;line-height:1.4}
.fg-intro{margin:0 0 16px;color:var(--muted);max-width:40em;font-size:1.1rem}
.fg-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:8px 0}
.fg-switch{display:flex;gap:8px;flex-wrap:wrap}
.fg-btn{min-height:44px;min-width:44px;border-radius:12px;border:1.5px solid var(--line);background:var(--paper);color:var(--ink);font:inherit;font-size:15px;padding:6px 14px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;text-decoration:none}
.fg-btn[aria-pressed=true]{background:var(--brand);border-color:var(--brand);color:var(--brand-ink);font-weight:600}
.fg-sec{margin-top:36px}
.fg-sec h2{font-size:1.45em;margin:0 0 4px;line-height:1.35}
.fg-hint{margin:0 0 14px;color:var(--muted)}
.fg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));gap:18px}
/* the looks: four in a row on a wide screen, two by two on a tablet (never three and a lone fourth) */
.fg-grid.fg-looks{grid-template-columns:repeat(2,minmax(0,1fr))}
@media (min-width:1100px){.fg-grid.fg-looks{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media (max-width:640px){.fg-grid.fg-looks{grid-template-columns:minmax(0,1fr)}}
.fg-nojs{display:flex;flex-direction:column;gap:22px}
.fg-nojs h2{margin:0 0 6px;font-size:1.35em;line-height:1.35}
.fg-card{background:var(--paper);border:1px solid var(--line);border-radius:20px;padding:10px 10px 14px;display:flex;flex-direction:column;gap:6px;min-width:0}
.fg-card h3{margin:6px 6px 0;font-size:1.1em}
.fg-frame{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:12px;background:#faf6ef}
.fg-frame>.slk-stage{position:absolute;top:0;left:0;transform-origin:0 0}
.fg-line,.fg-params,.fg-about{margin:0 6px;overflow-wrap:anywhere}
.fg-about{color:var(--muted);font-size:14px;text-align:start}
.fg-small{color:var(--muted);font-size:14px}
.fg-name{font-family:"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace;font-size:13px;background:var(--code);color:var(--ink);border-radius:6px;padding:2px 6px;display:inline-block;unicode-bidi:isolate}
.fg-scrub{display:flex;align-items:center;gap:10px;margin:0 6px}
.fg-scrub .fg-play{min-width:84px}
.fg-range{flex:1;min-width:0;height:44px;accent-color:var(--brand)}
.fg-grid.fg-hosts{grid-template-columns:repeat(auto-fill,minmax(min(100%,460px),1fr))}
.fg-grid.fg-art{grid-template-columns:repeat(auto-fill,minmax(min(100%,200px),1fr))}
.fg-sprite{margin:0;padding:14px 12px 12px;border-radius:16px;background:var(--paper);border:1px solid var(--line);box-shadow:var(--shadow);display:flex;flex-direction:column;align-items:center;gap:10px}
.fg-sprite img{height:170px;max-width:100%;object-fit:contain;filter:drop-shadow(0 8px 10px rgba(90,50,10,.18))}
.fg-sprite figcaption{display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center}
.fg-tags{color:var(--muted);font-size:.82rem;line-height:1.4}
.fg-poses{display:flex;flex-wrap:wrap;gap:6px;margin:4px 6px}
.fg-pose{margin:0;width:64px;display:flex;flex-direction:column;align-items:center;gap:2px;background:#faf6ef;border:1px solid var(--line);border-radius:10px;padding:4px 2px}
.fg-pose .fs-host-art{position:relative;display:block;width:50px;height:60px;background-repeat:no-repeat;background-position:50% 100%;background-size:contain}
.fg-persona{margin:6px;padding:12px 14px;border:1px solid var(--line);border-radius:16px;background:var(--soft);display:flex;flex-direction:column;gap:8px}
.fg-persona p{margin:0}
.fg-who strong{font-size:1.15rem}
.fg-lines{display:flex;flex-direction:column;gap:6px}
.fg-say{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.fg-say .fg-small{flex:0 0 7.5em}
.fg-say .fg-bubble{max-width:calc(100% - 8.5em)}
.fg-bubble{quotes:none;background:var(--paper);color:var(--ink);border:1.5px solid var(--line);border-radius:14px;padding:3px 12px;font-weight:600;overflow-wrap:anywhere}
.fg-bubble::before,.fg-bubble::after{content:""}
.fg-pose figcaption{font-size:11px;color:#59625d;font-family:"JetBrains Mono",ui-monospace,Menlo,monospace}
.fg-add{background:var(--soft);border:1px solid var(--line);border-radius:20px;padding:22px 24px;margin-bottom:56px}
.fg-add p{color:var(--muted)}
.fg-link{margin-top:6px}
/* footer */
#fg-foot{padding:36px 0 52px;color:var(--muted);font-size:.92rem;border-top:1px solid var(--line)}
.fg-cols{display:flex;flex-wrap:wrap;gap:12px 28px;margin-bottom:14px}
.fg-cols a{color:var(--ink)}
#fg-foot p{margin:0}
"""

WORDS = {
    "ar": {
           "brand": "حلقة المراجعة", "brand2": "Study Loop", "menu": "صفحات المشروع", "lang": "اللغة",
           "theme": "تبديل الوضع الفاتح والداكن", "chip": "معرض الأفلام",
           "m_project": "المشروع", "m_lessons": "الدروس الجاهزة", "m_missing": "الدروس الناقصة", "m_films": "الأفلام",
           "m_guides": "الأدلّة", "f_app": "التطبيق", "f_films_guide": "دليل الأفلام", "f_parents": "دليل الأولياء",
           "f_contrib": "المساهمة",
           "nojs": "تتحرّك الأمثلة في هذه الصفحة بـ JavaScript، وهو معطّل في متصفّحكم. أسماء الأشكال والحركات، وطريقة إضافة شكل أو حركة، في دليل الأفلام (بالإنجليزية).",
           "title": "أَشْكالُ الأَفْلامِ وَحَرَكاتُها",
           "intro": "يَخْتارُ مُساعِدُكُمْ شَكْلًا لِلْفيلْمِ وَحَرَكَةً لِبَعْضِ المَشاهِدِ بِكِتابَةِ اسْمِها فَقَط. هُنا تَرَوْنَها كُلَّها تَتَحَرَّكُ عَلى مِثال.",
           "looks": "أَشْكالُ الفيلْم", "looks_line": "شَكْلٌ واحِدٌ لِلْفيلْمِ كُلِّه.",
           "effects": "حَرَكاتُ المَشاهِد", "effects_line": "حَرَكَةٌ واحِدَةٌ لِمَشْهَد، في نِصْفِ المَشاهِدِ عَلى الأَكْثَر.",
           "name": "الاِسْمُ في خُطَّةِ الفيلْم:", "params": "خِيارات:", "sample": "المِثال:", "s_ar": "بِالعَرَبِيَّة", "s_fr": "بِالفَرَنْسِيَّة",
           "on_look": "عَلى شَكْل:", "add": "أُضيفُ شَكْلًا أَوْ حَرَكَةً أَوْ مُضيفًا مِنْ عِنْدي",
           "add_line": "مُجَلَّدٌ واحِد: film/styles/<الاسم> أَوْ film/effects/<الاسم>، ثُمَّ python3 slk.py bundle وَ python3 slk.py film-gallery. تَظْهَرُ هُنا وَحْدَها.",
           "add_link": "طَريقَةُ الإِضافَة (film/README.md)",
           "layouts": "تَرْتيبُ المَشاهِد", "layouts_line": "يَخْتارُ make لِكُلِّ مَشْهَدٍ تَرْتيبًا بِنَفْسِه، فَلا يَتَشابَهُ مَشْهَدانِ مُتَتالِيان: كُلُّ جُزْءٍ يَظْهَرُ حينَ يَذْكُرُهُ الصَّوْت، وَتُضاءُ كَلِماتُ القاعِدَةِ وَهِيَ تُقال.",
           "art": "الرُّسوم", "art_line": "رُسومٌ تَقِفُ كَبيرَةً عَلى اللَّوْحَةِ بِجانِبِ النَّصّ: تَدْخُلُ بِقَفْزَة، تَتَنَفَّس، وَلَها ظِلٌّ ناعِم. يَخْتارُها make مِنْ كَلِماتِ الصَّوْت، وَأَضَعُ رُسومي في مُجَلَّدِ art/ بِجانِبِ الدَّرْس.",
           "hosts": "مُضيفو الأَفْلام", "hosts_line": "شَخْصِيَّةٌ صَغيرَةٌ بِجانِبِ اللَّوْحَة، لا تُغَطّيها: تَدْخُلُ في البِدايَة، تَتَكَلَّمُ مَعَ الصَّوْت، تُشيرُ إِلى صورَةِ الكِتاب، تَنْتَظِرُ دَوْرَ الطِّفْل، تَفْرَحُ بِالنَّجْمَة، وَتُوَدِّعُ في النِّهايَة. وَلا مُضيفَ في الرِّياضِيّات إِلّا إِذا اخْتَرْتُموه.",
           "licence": "الرُّخْصَة:",
           "p_she": "تَتَكَلَّمُ بِالمُؤَنَّث", "p_he": "يَتَكَلَّمُ بِالمُذَكَّر", "p_voice": "الصَّوْت:", "p_speaks": "لَها كَلِماتُها في:",
           "p_calls": "تُنادي الطِّفْل", "p_greeting": "التَّحِيَّة", "p_turn": "دَوْرُ الطِّفْل", "p_praise": "المَدْح", "p_retry": "بَعْدَ الخَطَأ",
           "p_catchphrase": "عِبارَتُها", "p_signoff": "الوَداع",
           "comps": "الوَحَداتُ عَلى اللَّوْحَة", "comps_line": "كُلُّ وَحْدَةٍ تَتَحَرَّكُ بِطَريقَتِها: البِطاقاتُ تَطيرُ إِلى أَعْمِدَتِها، الخُطوطُ تُرْسَمُ، الأَجْوِبَةُ تَنْزِلُ في أَماكِنِها. حَرِّكوا الشَّريطَ لِتَرَوْا كُلَّ لَحْظَة.",
           "play": "تَشْغيل", "pause": "إيقاف", "progress": "التَّقَدُّم", "comp_name": "نَوْعُ البَنْد:",
           "add_host": "مُضيفٌ مِنْ عِنْدي: python3 slk.py avatar new <الاسم> يَكْتُبُ مُجَلَّدًا يَعْمَلُ في film/avatars/<الاسم>، ثُمَّ أَضَعُ رُسوماتي مَكانَ رُسوماتِه (خَلْفِيَّةٌ شَفّافَة، رَسْمٌ لا صورَةُ طِفْلٍ حَقيقِيّ، رُخْصَةٌ تَسْمَحُ بِالمُشارَكَة) وَأَكْتُبُ شَخْصِيَّتَهُ: اِسْمُه، طَريقَةُ كَلامِه، تَحِيَّتُهُ وَمَدْحُهُ وَصَوْتُه (CONTRIBUTING.md)."},
    "fr": {
           "brand": "Study Loop", "brand2": "حلقة المراجعة", "menu": "Pages du projet", "lang": "Langue",
           "theme": "Basculer entre mode clair et mode sombre", "chip": "Galerie des films",
           "m_project": "Le projet", "m_lessons": "Leçons prêtes", "m_missing": "Leçons manquantes", "m_films": "Films",
           "m_guides": "Guides", "f_app": "L’application", "f_films_guide": "Guide des films", "f_parents": "Guide des parents",
           "f_contrib": "Contribuer",
           "nojs": "Les exemples de cette page bougent grâce à JavaScript, désactivé dans votre navigateur. Les noms des styles et des effets, et comment en ajouter un, sont dans le guide des films (en anglais).",
           "title": "Styles et effets des films",
           "intro": "Votre assistant choisit un style pour le film et un effet pour quelques scènes, juste en écrivant leur nom. Ici, vous les voyez tous bouger sur un exemple.",
           "looks": "Styles du film", "looks_line": "Un style pour tout le film.",
           "effects": "Effets des scènes", "effects_line": "Un effet par scène, dans la moitié des scènes au plus.",
           "name": "Le nom dans le plan du film :", "params": "Options :", "sample": "Exemple :", "s_ar": "en arabe", "s_fr": "en français",
           "on_look": "Sur le style :", "add": "Ajouter mon style, mon effet ou mon hôte",
           "add_line": "Un seul dossier : film/styles/<nom> ou film/effects/<nom>, puis python3 slk.py bundle et python3 slk.py film-gallery. Il apparaît ici tout seul.",
           "add_link": "Comment en ajouter un (film/README.md)",
           "layouts": "Mises en scène", "layouts_line": "make choisit seul une mise en scène par scène, jamais la même deux fois de suite : chaque partie arrive quand la voix la nomme, les mots de la règle s’allument quand ils sont dits.",
           "art": "Les dessins", "art_line": "Des dessins qui se tiennent en grand sur le tableau, à côté du texte : ils entrent d’un bond, respirent, ont une ombre douce. make les choisit d’après les mots de la voix ; je pose les miens dans le dossier art/ à côté de la leçon.",
           "hosts": "Les hôtes des films", "hosts_line": "Un petit personnage à côté du tableau, jamais dessus : il entre au début, parle avec la voix, montre l’image du livre, attend le tour de l’enfant, se réjouit de l’étoile et dit au revoir à la fin. Aucun en maths, sauf si vous le choisissez.",
           "licence": "Licence :",
           "p_she": "parle au féminin", "p_he": "parle au masculin", "p_voice": "voix :", "p_speaks": "Ses propres répliques en :",
           "p_calls": "Appelle l’enfant", "p_greeting": "Bonjour", "p_turn": "À l’enfant", "p_praise": "Bravo", "p_retry": "Après une erreur",
           "p_catchphrase": "Sa phrase", "p_signoff": "Au revoir",
           "comps": "Les modules au tableau", "comps_line": "Chaque module bouge à sa façon : les cartes volent vers leur colonne, les traits se tracent, les réponses glissent à leur place. Faites glisser la barre pour voir chaque instant.",
           "play": "Lecture", "pause": "Pause", "progress": "Avancement", "comp_name": "Le type de l’item :",
           "add_host": "Mon propre hôte : python3 slk.py avatar new <nom> écrit un dossier qui marche dans film/avatars/<nom> ; je remplace ses dessins par les miens (fond transparent, un dessin et jamais la photo d’un vrai enfant, une licence qui permet le partage) et j’écris son caractère : son nom, sa façon de parler, son bonjour, ses bravos, sa voix (CONTRIBUTING.md)."},
    "en": {
           "brand": "Study Loop", "brand2": "حلقة المراجعة", "menu": "Project pages", "lang": "Language",
           "theme": "Switch between light and dark mode", "chip": "Film gallery",
           "m_project": "The project", "m_lessons": "Ready lessons", "m_missing": "Missing lessons", "m_films": "Films",
           "m_guides": "Guides", "f_app": "The app", "f_films_guide": "Films guide", "f_parents": "Parents’ guide",
           "f_contrib": "Contributing",
           "nojs": "The examples on this page move with JavaScript, which is off in your browser. The names of the looks and effects, and how to add one, are in the films guide.",
           "title": "Film looks and effects",
           "intro": "Your assistant picks a look for the film and an effect for a few beats just by writing their name. Here you see them all moving on an example.",
           "looks": "Film looks", "looks_line": "One look for the whole film.",
           "effects": "Beat effects", "effects_line": "One effect per beat, in half the beats at most.",
           "name": "The name in the film plan:", "params": "Options:", "sample": "Example:", "s_ar": "in Arabic", "s_fr": "in French",
           "on_look": "On the look:", "add": "Add your own look, effect or host",
           "add_line": "One folder: film/styles/<name> or film/effects/<name>, then python3 slk.py bundle and python3 slk.py film-gallery. It shows up here by itself.",
           "add_link": "How to add one (film/README.md)",
           "layouts": "Beat layouts", "layouts_line": "make picks a layout for every beat by itself, never the same twice in a row: each part comes when the voice names it, the rule's words light up as they are said.",
           "art": "Illustrations", "art_line": "Drawings that stand large on the board beside the text: they spring in, breathe and stand on a soft shadow. make picks them from the voice's words; put your own in the art/ folder beside the lesson.",
           "hosts": "Film hosts", "hosts_line": "A small character beside the board, never on it: it enters at the start, talks with the voice, points at the book's picture, waits for the child's turn, cheers on the star and waves goodbye at the end. None in maths unless you choose one.",
           "licence": "Licence:",
           "p_she": "speaks as she", "p_he": "speaks as he", "p_voice": "voice:", "p_speaks": "Its own lines in:",
           "p_calls": "Calls the child", "p_greeting": "Greeting", "p_turn": "Your turn", "p_praise": "Praise", "p_retry": "After a mistake",
           "p_catchphrase": "Catchphrase", "p_signoff": "Sign-off",
           "comps": "Modules on the board", "comps_line": "Each module moves its own way: cards fly to their column, lines draw themselves, answers slide into place. Drag the bar to see any moment.",
           "play": "Play", "pause": "Pause", "progress": "Progress", "comp_name": "The item type:",
           "add_host": "Your own host: python3 slk.py avatar new <name> writes a working folder in film/avatars/<name>; replace its drawings with yours (a transparent background, a drawing and never a photo of a real child, a licence that allows sharing) and write its character: its name, the way it talks, its greeting, its praise, its voice (CONTRIBUTING.md)."},
}


CSP = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; "
       "media-src data: blob:; base-uri 'none'; form-action 'none'; frame-src 'none'")


def _words() -> Dict[str, Dict[str, str]]:
    """WORDS with French spacing (a narrow no-break space before : ; ? ! and inside « »)."""
    return {lang: ({k: R.fr_text(v) for k, v in w.items()} if lang == "fr" else dict(w)) for lang, w in WORDS.items()}


def _static_bar(words: Dict[str, Dict[str, str]], lang: str = "ar") -> str:
    """The top bar as plain HTML (the page's first language): the script redraws it in the chosen one."""
    w = words[lang]
    menu = "".join('<a href="%s"%s>%s</a>' % (R.esc(h), ' aria-current="page"' if k == "films" else "", R.esc(t))
                   for h, t, k in R.site_menu(lang))
    langs = "".join('<a href="?lang=%s" lang="%s" data-set-lang="%s"%s>%s</a>' % (
        l, l, l, ' aria-current="true"' if l == lang else "", n) for l, n in (("ar", "ع"), ("fr", "FR"), ("en", "EN")))
    return ('<div class="fg-wrap fg-barin"><a class="fg-brand" href="../index.html" aria-label="%s">%s<span>%s'
            '<small lang="%s">%s</small></span></a><nav class="fg-menu" aria-label="%s">%s</nav>'
            '<button type="button" class="fg-theme" aria-label="%s" title="%s">%s</button>'
            '<nav class="fg-langs" aria-label="%s">%s</nav></div>' % (
                R.esc(w["brand"]), R.BRAND_SVG, R.esc(w["brand"]), "en" if lang == "ar" else "ar", R.esc(w["brand2"]),
                R.esc(w["menu"]), menu, R.esc(w["theme"]), R.esc(w["theme"]), R.THEME_SVG, R.esc(w["lang"]), langs))


def _static_footer(lang: str = "ar") -> str:
    cols = "".join('<a href="%s">%s</a>' % (R.esc(h), R.esc(t)) for h, t in R.footer_links(lang, _repo()))
    return '<div class="fg-wrap"><div class="fg-cols">%s</div><p>%s</p></div>' % (cols, R.footer_line(lang))


def _noscript(words: Dict[str, Dict[str, str]]) -> str:
    """Without JavaScript: what this page is, in the three languages, and the films guide."""
    parts = "".join(
        '<div lang="%s" dir="%s"><h2>%s</h2><p class="fg-intro">%s</p><a class="fg-btn fg-link" href="../guides/films.html">%s</a></div>' % (
            lang, "rtl" if lang == "ar" else "ltr", R.esc(words[lang]["title"]), R.esc(words[lang]["nojs"]),
            R.esc(words[lang]["f_films_guide"])) for lang in ("ar", "fr", "en"))
    return ('<noscript><style>.fg-theme{display:none}</style><section class="fg-hero"><div class="fg-wrap fg-head">'
            '<p class="fg-kick"><span class="fg-chip">%s</span></p><div class="fg-nojs">%s</div></div></section></noscript>' % (
                R.esc(words["ar"]["chip"]), parts))


def _repo() -> str:
    return R.read_config(ROOT).get("repo", "") or ""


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
    comps = component_demos()
    texts = []
    for rel in PAGE_SCRIPTS:
        if rel == "app/components.js":
            src = F.components_js(sorted(set(x for x in used if isinstance(x, str)) | set(comps)))
        elif rel == "app/filmkit.js":
            src = FK.kit_js(sorted(reg["styles"]), sorted(reg["effects"]), sorted(reg.get("avatars") or {}))
        else:
            src = F._read(rel)
        texts.append((rel, src))
    words = _words()
    repo = _repo()
    data = {"lessons": lessons, "words": words, "demo": DEMO, "layoutDemo": LAYOUT_DEMO, "lookItems": LOOK_DEMO, "comps": comps, "brandSvg": R.BRAND_SVG,
            "picture": PICTURE_URL, "pictureAlt": PICTURE_ALT,
            "themeSvg": R.THEME_SVG,
            "menu": {lang: [list(m) for m in R.site_menu(lang)] for lang in ("ar", "fr", "en")},
            "footer": {lang: {"links": [list(x) for x in R.footer_links(lang, repo)], "line": R.footer_line(lang)}
                       for lang in ("ar", "fr", "en")}}
    scripts = "\n".join("<script>/* %s */\n%s</script>" % (rel, F._safe_script(src)) for rel, src in texts)
    return """<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="%s">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Study Loop Kit (python3 slk.py film-gallery)">
<meta name="color-scheme" content="light dark">
<!-- GENERATED by `python3 slk.py film-gallery` (tools/slk_cmd_film_gallery.py): never edit by hand. -->
<title>أَشْكالُ الأَفْلامِ وَحَرَكاتُها · Film looks and effects</title>
<script>try { var t = localStorage.getItem("slk.home.theme"); if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t); } catch (e) { /* private mode */ }</script>
<style>%s
%s</style>
</head>
<body>
<header id="fg-bar">%s</header>
<main id="fg-root">%s</main>
<footer id="fg-foot">%s</footer>
<script>window.SLK_FILM_GALLERY = %s;</script>
%s
<script>%s</script>
</body>
</html>
""" % (CSP, F._font_css(families), PAGE_CSS.strip(), _static_bar(words), _noscript(words), _static_footer(),
       F.script_json(data), scripts, F._safe_script(BOOT))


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
    print("Wrote %s (%d KB): %d looks, %d effects, %d layouts and %d hosts, each playing on a sample beat." % (
        rel, len(text.encode("utf-8")) // 1024, len(reg["styles"]), len(reg["effects"]), len(reg.get("layouts") or {}), len(reg.get("avatars") or {})))
    return 0


COMMAND = {"name": "film-gallery", "help": "the page of the film's looks and effects (site/film.html; --check: stale?)",
           "args": _add_args, "run": run}
