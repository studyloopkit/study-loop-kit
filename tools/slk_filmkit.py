"""Study Loop Kit - film modules: the looks (film/styles/<name>/), effects (film/effects/<name>/) and layouts
(film/layouts/<name>/) a film outline names (contract sections 8.10, 8.21, film/README.md). Python 3.9 stdlib only.

    find(kind)                     [(name, folder)] of film/styles, film/effects or film/layouts, sorted ("_x"/".x" skipped)
    registry()                     {"styles": {name: style.json}, "effects": {name: effect.json}, "layouts": {name:
                                   layout.json}, "avatars": {…}} (readable, named ones)
    problems()                     every problem of every module, as sentences (empty when all are fine)
    bundle_text()                  (the text of app/filmkit.js, problems): never write it when there are problems
    kit_js(styles, effects, avatars)  the same bundle cut to the modules one page needs (film pages)
The avatars (film/avatars/<name>/: the film's host) are read by tools/slk_avatars.py and bundled here too.
    names_line(kind)               "chalkboard · clean · museum · notebook" for the outline card
    css_problems(css, prefix)      selectors that do not start with the module's own class

The bundle is one classic script: SLK.filmkit = {styles, effects, layouts, avatars} (the json files),
SLK.filmStyles[name] = {spec, css, bg?}, SLK.filmfx[name] (effect.js) and SLK.filmLayouts[name] (layout.js) with .spec
and .css. The output depends only on the files.
"""
from __future__ import annotations

import json
import os
import re
import sys
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_schema as S  # noqa: E402

FILM_DIR = os.path.join(ROOT, "film")
OUT_DEFAULT = os.path.join(ROOT, "app", "filmkit.js")
KINDS = {"styles": "style", "effects": "effect", "layouts": "layout"}

# Fonts a look may name: the ones the app ships (assets/fonts) and generic or system families. Nothing is downloaded.
SHIPPED_FONTS = {"Readex": ["readex-arabic-400.woff2"], "Baloo": ["baloo-arabic-700.woff2"],
                 "Scheherazade": [], "JetBrains Mono": []}
SYSTEM_FONTS = ["system-ui", "serif", "sans-serif", "monospace", "Georgia", "Palatino", "Times New Roman",
                "Geeza Pro", "Noto Naskh Arabic", "Noto Sans Arabic", "Tahoma", "Segoe UI", "Iowan Old Style"]

LABEL = {"type": "object", "required": ["ar", "fr", "en"], "properties": {
    "ar": {"type": "string", "minLength": 1, "maxLength": 40},
    "fr": {"type": "string", "minLength": 1, "maxLength": 40},
    "en": {"type": "string", "minLength": 1, "maxLength": 40}}}
COLOR = {"type": "string", "pattern": "^#[0-9a-fA-F]{6}$"}

STYLE_SCHEMA: Dict[str, Any] = {
    "type": "object",
    "required": ["name", "version", "label", "about", "palette", "fonts", "caption", "frame"],
    "properties": {
        "name": {"type": "string", "pattern": "^[a-z][a-z0-9_]{1,31}$"},
        "version": {"type": "integer", "minimum": 1},
        "label": LABEL,
        "about": {"type": "string", "minLength": 10, "maxLength": 160},
        "about_ar": {"type": "string", "minLength": 10, "maxLength": 220},
        "about_fr": {"type": "string", "minLength": 10, "maxLength": 220},
        "palette": {"type": "object", "required": ["bg", "ink", "accent", "muted", "card"], "properties": {
            "bg": COLOR, "ink": COLOR, "accent": COLOR, "muted": COLOR, "card": COLOR},
            "additionalProperties": COLOR},
        "fonts": {"type": "array", "minItems": 1, "maxItems": 4, "items": {"type": "string", "minLength": 1}},
        "caption": {"type": "object", "required": ["position", "size"], "properties": {
            "position": {"type": "string", "enum": ["below", "over"]},
            "size": {"type": "string", "enum": ["s", "m", "l"]}}},
        "frame": {"type": "string", "minLength": 10, "maxLength": 240},
        "dark": {"type": "boolean"},
    },
}

EFFECT_SCHEMA: Dict[str, Any] = {
    "type": "object",
    "required": ["name", "version", "kind", "target", "window", "label", "about", "params"],
    "properties": {
        "name": {"type": "string", "pattern": "^[a-z][a-z0-9_]{1,31}$"},
        "version": {"type": "integer", "minimum": 1},
        "kind": {"type": "string", "enum": ["entrance", "emphasis", "transition", "camera"]},
        "target": {"type": "string", "enum": ["text", "stage"]},
        "window": {"type": "array", "minItems": 2, "maxItems": 2, "items": {"type": "number", "minimum": 0, "maximum": 1}},
        "heavy": {"type": "boolean"},
        "label": LABEL,
        "about": {"type": "string", "minLength": 10, "maxLength": 160},
        "about_ar": {"type": "string", "minLength": 10, "maxLength": 220},
        "about_fr": {"type": "string", "minLength": 10, "maxLength": 220},
        "params": {"type": "object", "required": ["type", "properties"], "properties": {
            "type": {"type": "string", "enum": ["object"]},
            "properties": {"type": "object"}}},
        # when to use it, one line for the model (card effects); "question": the film adds it by itself to question
        # beats (app/core/filmstage.js quiz layer), so it never counts toward the "half the beats" rule
        "when": {"type": "string", "minLength": 10, "maxLength": 220},
        "auto": {"type": "string", "enum": ["question"]},
        # the part of the board's area the effect draws in (contract section 8.22): the content and the illustrations
        # share the rest; "all": the effect is the board's subject (beside the content, the larger part)
        # it draws the top row itself (the part's ribbon): the scene leaves the row to it on its beat
        "top": {"type": "boolean"},
        "room": {"type": "object", "required": ["side"], "properties": {
            "side": {"type": "string", "enum": ["top", "bottom", "start", "end", "all"]},
            "share": {"type": "number", "minimum": 0.15, "maximum": 0.8},
            # a band (top / bottom) across the whole area, under the illustrations too (a very large key word)
            "wide": {"type": "boolean"}}},
        # its sound cues (app/core/filmsfx.js, tools/slk_sfx.py): "at" is 0..1 of the effect's window; "each":
        # "second" repeats it every second of the window (a countdown's clicks)
        "sfx": {"type": "array", "maxItems": 3, "items": {"type": "object", "required": ["at", "sound"], "properties": {
            "at": {"type": "number", "minimum": 0, "maximum": 1},
            "sound": {"type": "string", "enum": ["whoosh", "click", "chime", "shimmer", "pop"]},
            "gain": {"type": "number", "minimum": -24, "maximum": 0},
            "each": {"type": "string", "enum": ["second"]}}}},
    },
}

LAYOUT_SCHEMA: Dict[str, Any] = {
    "type": "object",
    "required": ["name", "version", "label", "about", "when", "fits", "rank"],
    "properties": {
        "name": {"type": "string", "pattern": "^[a-z][a-z0-9_]{1,31}$"},
        "version": {"type": "integer", "minimum": 1},
        "label": LABEL,
        "about": {"type": "string", "minLength": 10, "maxLength": 160},
        "about_ar": {"type": "string", "minLength": 10, "maxLength": 220},
        "about_fr": {"type": "string", "minLength": 10, "maxLength": 220},
        "when": {"type": "string", "minLength": 10, "maxLength": 220},
        "fits": {"type": "array", "minItems": 1, "maxItems": 12, "items": {"type": "string", "enum": [
            "title", "recap", "question", "busy", "picture", "picture_rule", "picture_only", "two", "rule", "rules", "any"]}},
        "rank": {"type": "integer", "minimum": 1, "maximum": 9},
        "needs": {"type": "array", "maxItems": 3, "items": {"type": "string", "enum": ["crop"]}},
        "host": {"type": "string", "enum": ["off", "explain"]},
        # the parts stay on the board together (a column of cards beside a picture, two columns): a part the voice
        # never names then comes right after the one before it, never late into an empty board (app/core/filmsay.js)
        "together": {"type": "boolean"},
    },
}

HEADER = ("/* GENERATED by `python3 slk.py bundle` from film/styles/<name>/, film/effects/<name>/ and film/layouts/<name>/ - do not edit.\n"
          " * Edit the files in film/ and run `python3 slk.py bundle` again (film/README.md).\n"
          " * Styles: %s\n"
          " * Effects: %s\n"
          " * Layouts: %s\n"
          "%s"
          " */\n")

PRELUDE = """(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmkit = SLK.filmkit || { styles: {}, effects: {}, avatars: {}, layouts: {} };
  SLK.filmkit.layouts = SLK.filmkit.layouts || {};
  SLK.filmkit.art = SLK.filmkit.art || {};
  SLK.filmArt = SLK.filmArt || {};
  SLK.filmStyles = SLK.filmStyles || {};
  SLK.filmLayouts = SLK.filmLayouts || {};
  SLK.filmfx = SLK.filmfx || {};
})(typeof globalThis !== "undefined" ? globalThis : this);
"""

STYLE_BLOCK = """(function (root) {
  "use strict";
  var SLK = root.SLK;
  SLK.filmkit.styles[%s] = %s;
  var s = SLK.filmStyles[%s] = SLK.filmStyles[%s] || {};
  s.spec = SLK.filmkit.styles[%s];
  s.css = %s;
})(typeof globalThis !== "undefined" ? globalThis : this);
"""

EFFECT_BLOCK = """(function (root) {
  "use strict";
  var SLK = root.SLK;
  SLK.filmkit.effects[%s] = %s;
})(typeof globalThis !== "undefined" ? globalThis : this);
"""

EFFECT_TAIL = """(function (root) {
  "use strict";
  var SLK = root.SLK, f = SLK.filmfx[%s];
  if (typeof f === "function") { f.spec = SLK.filmkit.effects[%s]; f.css = %s; }
})(typeof globalThis !== "undefined" ? globalThis : this);
"""


LAYOUT_BLOCK = """(function (root) {
  "use strict";
  var SLK = root.SLK;
  SLK.filmkit.layouts[%s] = %s;
})(typeof globalThis !== "undefined" ? globalThis : this);
"""

LAYOUT_TAIL = """(function (root) {
  "use strict";
  var SLK = root.SLK, f = SLK.filmLayouts[%s];
  if (typeof f === "function") { f.spec = SLK.filmkit.layouts[%s]; f.css = %s; }
})(typeof globalThis !== "undefined" ? globalThis : this);
"""

# the beat shapes a layout may draw (layout.json "fits"; tools/slk_filmauto.py auto_layout reads them):
# title, recap, question, busy (a stage effect owns the board), picture (book pictures with up to 3 light items),
# picture_rule (a picture with 1-2 rule or fact cards), picture_only, two (two items of different kinds), rule (one
# rule card alone), any (everything else)
SHAPES = ["title", "recap", "question", "busy", "picture", "picture_rule", "picture_only", "two", "rule", "rules", "any"]


def _js(value: Any, indent: Any = None) -> str:
    text = json.dumps(value, ensure_ascii=False, indent=indent)
    return text.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def _read(path: str) -> str:
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    if text.startswith("\ufeff"):
        text = text[1:]
    return text if text.endswith("\n") else text + "\n"


def find(kind: str, fdir: str = FILM_DIR) -> List[Tuple[str, str]]:
    """[(folder name, folder)] of film/<kind>/<name>/ holding <style|effect>.json, sorted by name."""
    base = os.path.join(fdir, kind)
    out = []
    if not os.path.isdir(base):
        return out
    for entry in sorted(os.listdir(base)):
        full = os.path.join(base, entry)
        if entry.startswith(("_", ".")) or not os.path.isdir(full):
            continue
        if os.path.isfile(os.path.join(full, KINDS[kind] + ".json")):
            out.append((entry, full))
    return out


def read_spec(kind: str, folder: str) -> Any:
    return S.loads(_read(os.path.join(folder, KINDS[kind] + ".json")))


def registry(fdir: str = FILM_DIR) -> Dict[str, Dict[str, Any]]:
    """The readable modules whose name is their folder's: what an outline may name."""
    out: Dict[str, Dict[str, Any]] = {"styles": {}, "effects": {}, "layouts": {}}
    for kind in ("styles", "effects", "layouts"):
        for name, folder in find(kind, fdir):
            try:
                spec = read_spec(kind, folder)
            except (ValueError, OSError):
                continue
            if isinstance(spec, dict) and spec.get("name") == name:
                out[kind][name] = spec
    import slk_avatars as AV
    out["avatars"] = AV.registry(os.path.join(fdir, "avatars"))
    return out


def names_line(kind: str, fdir: str = FILM_DIR) -> str:
    return " · ".join(sorted(registry(fdir)[kind]))


# ------------------------------------------------------------------ checks

def _strip_comments(css: str) -> str:
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def css_problems(css: str, prefix: str) -> List[str]:
    """Every selector must start with `prefix` (".fs-chalkboard", ".fx-stamp"), followed by anything but a name
    letter; @keyframes names must start with the prefix's name (fs-chalkboard-…); no @import, no @font-face, no url()
    that leaves the page (data: only)."""
    out: List[str] = []
    text = _strip_comments(css)
    pname = prefix[1:]
    # data: URLs (an inline texture) may hold anything; they are taken out before the checks
    text = re.sub(r"url\(\s*\"data:[^\"]*\"\s*\)|url\(\s*'data:[^']*'\s*\)", "url(data:)", text)
    for m in re.finditer(r"url\(\s*([\"']?)([^\"')]*)\1\s*\)", text):
        if not m.group(2).startswith("data:") and not m.group(2).startswith("#"):
            out.append("url(%s) loads a file: use a data: URL or a gradient" % m.group(2)[:40])
    depth = 0
    buf = ""
    skip_depth = -1  # inside @keyframes: the inner selectors (from, to, 40%) are not checked
    for ch in text:
        if ch == "{":
            sel = buf.strip()
            buf = ""
            if skip_depth >= 0:
                depth += 1
                continue
            if sel.startswith("@"):
                low = sel.lower()
                if low.startswith("@keyframes") or low.startswith("@-webkit-keyframes"):
                    name = sel.split(None, 1)[1].strip() if len(sel.split(None, 1)) > 1 else ""
                    if not name.startswith(pname):
                        out.append("@keyframes %s: name it %s-…" % (name, pname))
                    skip_depth = depth
                elif low.startswith("@import") or low.startswith("@font-face"):
                    out.append("%s is not allowed (fonts and files come with the app)" % sel.split()[0])
                    skip_depth = depth
                elif not (low.startswith("@media") or low.startswith("@supports")):
                    out.append("%s is not allowed here" % sel.split()[0])
                    skip_depth = depth
                depth += 1
                continue
            for one in sel.split(","):
                one = one.strip()
                if not one:
                    continue
                ok = one.startswith(prefix) and (len(one) == len(prefix) or not re.match(r"[a-z0-9_]", one[len(prefix)]))
                if not ok:
                    out.append("selector %r must start with %s" % (one[:60], prefix))
            depth += 1
        elif ch == "}":
            depth -= 1
            buf = ""
            if skip_depth >= 0 and depth == skip_depth:
                skip_depth = -1
        elif ch == ";" and depth == 0:
            buf = ""
        else:
            buf += ch
    return out


def _schema_problems(schema: Dict[str, Any], spec: Any, what: str) -> List[str]:
    return ["%s: expected %s; got %s. %s" % (e["path"] or what, e["expected"], e["got"], e["fix"])
            for e in S.check(schema, spec, root=what)["errors"]]


def check_module(kind: str, name: str, folder: str, spec: Any) -> List[str]:
    """Problems with one module folder, as sentences (empty when fine)."""
    what = KINDS[kind] + ".json"
    probs = _schema_problems(STYLE_SCHEMA if kind == "styles" else EFFECT_SCHEMA if kind == "effects" else LAYOUT_SCHEMA,
                             spec, what)
    if not isinstance(spec, dict):
        return probs
    if spec.get("name") != name:
        probs.append('"name" is %s but the folder is %s: they must be the same' % (_js(spec.get("name")), name))
    if name == "custom":
        probs.append('"custom" is kept for beats made by hand (creative mode): choose another name')
    have = set(os.listdir(folder))
    if kind == "styles":
        for f in spec.get("fonts") or []:
            if isinstance(f, str) and f not in SHIPPED_FONTS and f not in SYSTEM_FONTS:
                probs.append("font %r is neither shipped by the app (%s) nor a system font (%s)" % (
                    f, ", ".join(SHIPPED_FONTS), ", ".join(SYSTEM_FONTS)))
        if "style.css" not in have:
            probs.append("missing style.css")
        else:
            probs.extend("style.css: " + p for p in css_problems(_read(os.path.join(folder, "style.css")), ".fs-" + name))
        if "bg.js" in have:
            probs.extend("bg.js uses %s: a look's background is a pure function of time" % w for w in impure(_read(os.path.join(folder, "bg.js"))))
        if "bg.js" in have and ("SLK.filmStyles." + name) not in _read(os.path.join(folder, "bg.js")) and \
                ("SLK.filmStyles[\"%s\"]" % name) not in _read(os.path.join(folder, "bg.js")):
            probs.append("bg.js must set SLK.filmStyles.%s.bg" % name)
    elif kind == "layouts":
        if "layout.js" not in have:
            probs.append("missing layout.js")
        else:
            src = _read(os.path.join(folder, "layout.js"))
            if ("SLK.filmLayouts." + name + " =") not in src:
                probs.append("layout.js must set SLK.filmLayouts.%s = function (parts, lc) {…}" % name)
            probs.extend("layout.js uses %s: a layout is a pure function of the beat's time" % w for w in impure(src))
        if "layout.css" in have:
            probs.extend("layout.css: " + p for p in css_problems(_read(os.path.join(folder, "layout.css")), ".fl-" + name))
    else:
        if "effect.js" not in have:
            probs.append("missing effect.js")
        else:
            src = _read(os.path.join(folder, "effect.js"))
            if ("SLK.filmfx." + name + " =") not in src:
                probs.append("effect.js must set SLK.filmfx.%s = function (p, params, ctx) {…}" % name)
            probs.extend("effect.js uses %s: an effect is a pure function of p (seeded ctx.rng only)" % w for w in impure(src))
        if "effect.css" in have:
            probs.extend("effect.css: " + p for p in css_problems(_read(os.path.join(folder, "effect.css")), ".fx-" + name))
        w = spec.get("window")
        if isinstance(w, list) and len(w) == 2 and all(isinstance(x, (int, float)) for x in w) and w[0] >= w[1]:
            probs.append("window [%s, %s]: the start must come before the end" % (w[0], w[1]))
        params = spec.get("params")
        if isinstance(params, dict) and isinstance(params.get("properties"), dict):
            for k, ps in params["properties"].items():
                if not re.match(r"^[a-z][a-z0-9_]{0,23}$", k):
                    probs.append("param %r: name it with a-z, 0-9, _" % k)
                if not isinstance(ps, dict) or "default" not in ps:
                    probs.append("param %r needs a \"default\"" % k)
    if not os.path.isdir(os.path.join(folder, "golden")):
        probs.append("missing golden/ (run SLK_UPDATE_GOLDEN=film node tests/run.mjs)")
    return probs


# names an effect (or a look's bg.js) never uses: the clock, chance, timers, the page, the network, code from text.
# Effects run in the app's own page (not in a sandbox like creative scenes), so this is checked on the tokens of the
# code (slk_creative.tokens), not on substrings: Math["random"], performance.now(), new  Date(), a name built from
# strings in brackets (root["docu" + "ment"]) and \u escapes in names are all refused.
IMPURE_NAMES = ("Date performance setTimeout setInterval setImmediate requestAnimationFrame requestIdleCallback "
                "queueMicrotask document window self top parent frames location navigator localStorage sessionStorage "
                "indexedDB fetch XMLHttpRequest WebSocket EventSource Worker eval Function import require crypto").split(" ")
IMPURE_MEMBERS = ("random now innerHTML outerHTML insertAdjacentHTML ownerDocument defaultView cookie "
                  "constructor __proto__").split(" ")
# the same names written as strings (obj["random"]); "top" or "self" in a string are CSS words, not the page
IMPURE_STRINGS = ("random now Date performance document window globalThis location localStorage eval Function fetch "
                  "setTimeout setInterval requestAnimationFrame innerHTML outerHTML constructor __proto__ cookie").split(" ")


def impure(src: str) -> List[str]:
    """The words of an effect.js / bg.js that make it more than a pure function of p (empty: fine)."""
    import slk_creative as CR
    tk = CR.tokens(src)
    if tk["error"]:
        return ["code that does not parse (line %d)" % tk["error"]["line"]]
    T, out = tk["tokens"], []

    def add(w: str) -> None:
        if w not in out:
            out.append(w)
    for k, x in enumerate(T):
        prev = T[k - 1] if k > 0 else None
        if x["t"] == "id" and not x.get("dot") and x["v"] in IMPURE_NAMES:
            if not (prev and prev["t"] == "p" and prev["v"] in ("{", ",") and k + 1 < len(T) and T[k + 1]["v"] == ":"):
                add(x["v"])
        elif x["t"] == "id" and x.get("dot") and x["v"] in IMPURE_MEMBERS:
            owner = T[k - 2] if k > 1 and T[k - 2]["t"] == "id" else None
            add((owner["v"] if owner else "") + "." + x["v"])
        elif x["t"] == "s" and x["v"] in IMPURE_STRINGS:
            add(repr(x["v"]))
        elif x["t"] == "s" and prev and prev["t"] == "p" and prev["v"] == "[" and k + 1 < len(T) and T[k + 1]["v"] == "+":
            add("a name built from strings in [ ]")
        elif x["t"] == "p" and x["v"] == "\\":
            add("\\u escapes in names")
    return out


def problems(fdir: str = FILM_DIR) -> List[str]:
    return bundle_text(fdir)[1]


# ------------------------------------------------------------------ the bundle

def _style_part(name: str, folder: str, spec: Any) -> List[str]:
    css_path = os.path.join(folder, "style.css")
    css = _read(css_path) if os.path.isfile(css_path) else ""
    q = _js(name)
    parts = ["\n/* ================================================================ style %s */\n" % name,
             "/* film/styles/%s/style.json + style.css */\n" % name,
             STYLE_BLOCK % (q, _js(spec, 2).replace("\n", "\n  "), q, q, q, _js(css))]
    if os.path.isfile(os.path.join(folder, "bg.js")):
        parts.append("\n/* film/styles/%s/bg.js */\n" % name)
        parts.append(_read(os.path.join(folder, "bg.js")))
    return parts


def _effect_part(name: str, folder: str, spec: Any) -> List[str]:
    css_path = os.path.join(folder, "effect.css")
    css = _read(css_path) if os.path.isfile(css_path) else ""
    q = _js(name)
    parts = ["\n/* ================================================================ effect %s */\n" % name,
             "/* film/effects/%s/effect.json */\n" % name,
             EFFECT_BLOCK % (q, _js(spec, 2).replace("\n", "\n  "))]
    if os.path.isfile(os.path.join(folder, "effect.js")):
        parts.append("\n/* film/effects/%s/effect.js */\n" % name)
        parts.append(_read(os.path.join(folder, "effect.js")))
    parts.append(EFFECT_TAIL % (q, q, _js(css)))
    return parts


def _layout_part(name: str, folder: str, spec: Any) -> List[str]:
    css_path = os.path.join(folder, "layout.css")
    css = _read(css_path) if os.path.isfile(css_path) else ""
    q = _js(name)
    parts = ["\n/* ================================================================ layout %s */\n" % name,
             "/* film/layouts/%s/layout.json */\n" % name,
             LAYOUT_BLOCK % (q, _js(spec, 2).replace("\n", "\n  "))]
    if os.path.isfile(os.path.join(folder, "layout.js")):
        parts.append("\n/* film/layouts/%s/layout.js */\n" % name)
        parts.append(_read(os.path.join(folder, "layout.js")))
    parts.append(LAYOUT_TAIL % (q, q, _js(css)))
    return parts


def bundle_text(fdir: str = FILM_DIR, only_styles: Optional[List[str]] = None,
                only_effects: Optional[List[str]] = None, only_avatars: Optional[List[str]] = None,
                only_layouts: Optional[List[str]] = None, only_art: Optional[List[str]] = None) -> Tuple[str, List[str]]:
    """(the text of app/filmkit.js, problems). `only_*`: keep just those modules (a page's cut)."""
    probs: List[str] = []
    parts: List[str] = []
    names: Dict[str, List[str]] = {"styles": [], "effects": [], "layouts": []}
    for kind in ("styles", "effects", "layouts"):
        keep = only_styles if kind == "styles" else only_effects if kind == "effects" else only_layouts
        for name, folder in find(kind, fdir):
            try:
                spec = read_spec(kind, folder)
            except (ValueError, OSError) as exc:
                probs.append("film/%s/%s/%s.json cannot be read: %s" % (kind, name, KINDS[kind], exc))
                continue
            for p in check_module(kind, name, folder, spec):
                probs.append("film/%s/%s: %s" % (kind, name, p))
            if keep is not None and name not in keep:
                continue
            names[kind].append("%s@%s" % (name, spec.get("version") if isinstance(spec, dict) else "?"))
            parts.extend(_style_part(name, folder, spec) if kind == "styles" else _effect_part(name, folder, spec)
                         if kind == "effects" else _layout_part(name, folder, spec))
    import slk_avatars as AV
    adir = os.path.join(fdir, "avatars")
    probs.extend(AV.problems(adir))
    av_parts, av_names = AV.bundle_parts(adir, only_avatars)
    parts.extend(av_parts)
    # the art packs (film/art/<pack>/, contract section 8.22): their sprites as data: URLs
    import slk_art as ART
    art_dir = os.path.join(fdir, "art")
    probs.extend(ART.problems(art_dir))
    art_parts, art_names = ART.bundle_parts(art_dir, only_art)
    parts.extend(art_parts)
    head = HEADER % (", ".join(names["styles"]) or "(none)", ", ".join(names["effects"]) or "(none)",
                     ", ".join(names["layouts"]) or "(none)",
                     (" * Avatars: %s\n" % ", ".join(av_names) if av_names else "") +
                     (" * Art: %s\n" % ", ".join(art_names) if art_names else ""))
    return head + PRELUDE + "".join(parts), probs


def kit_js(styles: List[str], effects: List[str], avatars: Optional[List[str]] = None, fdir: str = FILM_DIR,
           layouts: Optional[List[str]] = None, art: Optional[List[str]] = None) -> str:
    """The bundle cut to a page's look, effects, layouts and host (avatars: None or [] = no avatar; layouts: None =
    every layout)."""
    return bundle_text(fdir, only_styles=list(styles), only_effects=list(effects), only_avatars=list(avatars or []),
                       only_layouts=None if layouts is None else list(layouts),
                       only_art=None if art is None else list(art))[0]


def fonts_of(style: Optional[str], fdir: str = FILM_DIR) -> List[str]:
    """The shipped font families a look uses (the film pages embed their files)."""
    spec = registry(fdir)["styles"].get(style or "") or {}
    return [f for f in (spec.get("fonts") or []) if f in SHIPPED_FONTS]
