"""slk.py component - start a new component (a "module") that passes the tests at once. Python 3.9 stdlib only.

    python3 slk.py component new <name>              a question: the child writes one answer (auto-marked)
    python3 slk.py component new <name> --display    a display-only item: read, never answered (a box, a note)
    python3 slk.py component new <name> --no-goldens write the files only (no bundle, no golden outputs)

It writes components/<name>/ with every file the contract asks (docs/ARCHITECTURE.md section 4, components/README.md
"Your first module in 10 minutes"): component.json (card, example), sample.js (questions only), draw.js (the ONE
drawing every view reuses: paper, play, slide and summary), paper.js, play.js, slide.js, summary.js, style.css,
summary.css and golden/ar-example.json + golden/fr-example.json. Then it runs `slk.py bundle` and writes the golden
outputs (`SLK_UPDATE_GOLDEN=<name> node --test tests/components.test.mjs`), so `node tests/run.mjs` passes before
the author changes a line. The author then edits draw.js, the schema and the card, and re-runs the goldens.
Nothing outside components/<name>/ and app/components.js (+ app/filmkit.js, unchanged) is written.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from typing import Any, Dict, List

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_cmd_bundle as BUNDLE  # noqa: E402

NAME = re.compile(r"^[a-z][a-z0-9_]{1,31}$")


# ---------------------------------------------------------------------------------------------- component.json

def spec_question(name: str) -> Dict[str, Any]:
    return {
        "name": name, "version": 1, "aliases": [], "answer": "produced", "marking": "auto",
        "verb": {"ar": "أُجيبُ", "fr": "je réponds", "en": "I answer"},
        "schema": {"type": "object", "required": ["question", "answer"], "properties": {
            "prompt": {"type": "string", "minLength": 1, "maxLength": 160},
            "question": {"type": "string", "minLength": 1, "maxLength": 240},
            "answer": {"type": "string", "minLength": 1, "maxLength": 80}}},
        "card": ("One short question; the child writes the answer (TODO: say what YOUR component asks).\n"
                 "question: the question, ≤ 20 words, no answer in it. answer: the right answer, ≤ 6 words;\n"
                 "other right answers: \"{أ|ب}\". Vowel marks, hamza forms and capitals are forgiven."),
        "example": {"id": "q1", "skill": "S1", "type": name, "question": "ما عاصِمَةُ الجَزائِر؟", "answer": "الجَزائِرُ العاصِمَة"},
    }


def spec_display(name: str) -> Dict[str, Any]:
    return {
        "name": name, "version": 1, "aliases": [], "answer": "none", "marking": "none",
        "verb": {"ar": "أَقْرَأُ", "fr": "je lis", "en": "I read"},
        "schema": {"type": "object", "required": ["text"], "properties": {
            "title": {"type": "string", "minLength": 1, "maxLength": 80},
            "text": {"type": "string", "minLength": 1, "maxLength": 300}}},
        "card": ("A box the child READS (never answered, never on a test sheet) (TODO: say what YOUR box shows).\n"
                 "text: 1-2 short sentences from the book, ≤ 40 words. title: optional heading, ≤ 6 words.\n"
                 "Use it for what the book frames; never for a question (that is another component)."),
        "example": {"id": "n1", "skill": "S1", "type": name, "title": "أَتَذَكَّرُ",
                    "text": "الزَّمَنُ يَمْضي: الماضي ثُمَّ الحاضِرُ ثُمَّ المُسْتَقْبَل."},
    }


# ---------------------------------------------------------------------------------------------- the JS files
# Tokens: __NAME__ (the component), __P__ (its class prefix: the name without "_"), __KIND__ (question | display).

HEAD = """(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.__NAME__ = SLK.components.__NAME__ || {};
"""
FOOT = "})(typeof globalThis !== \"undefined\" ? globalThis : this);\n"

DRAW_QUESTION = """/* __NAME__ — draw.js: the ONE drawing of this component, reused by paper.js, play.js, slide.js and summary.js
 * (made by `slk.py component new`; change it, then `SLK_UPDATE_GOLDEN=__NAME__ node tests/run.mjs` and read the
 * goldens). Pure strings, no DOM; every lesson text through SLK.kit.show (escape + the lesson's digits).
 *   C.text(ctx)          this component's own words, ar / fr / en, first person for the child
 *   C.alts(answer)       the right answers: "{a|b}" -> ["a", "b"] (SLK.compare, the app's forgiving comparison)
 *   C.draw(v, ctx, opts) the question box; opts.answer = true writes the answer in (the key, the slide's end, the
 *                        summary), opts.line = true leaves a dotted line to write on (the sheet)
 */
""" + HEAD + """
  var TEXT = {
    ar: { prompt: "أُجيبُ عَنِ السُّؤال.", answer: "جَوابي", ok: "أَحْسَنْت!", right: "الجَوابُ الصَّحيح:" },
    fr: { prompt: "Je réponds à la question.", answer: "ma réponse", ok: "Bravo !", right: "La bonne réponse :" },
    en: { prompt: "I answer the question.", answer: "my answer", ok: "Well done!", right: "The right answer:" }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  C.alts = function (answer) {
    if (SLK.compare && typeof SLK.compare.alternatives === "function") return SLK.compare.alternatives(answer);
    return typeof answer === "string" && answer.trim() ? [answer.trim()] : [];
  };

  C.draw = function (v, ctx, opts) {
    var K = SLK.kit, o = opts || {}, alts = C.alts(v.answer);
    var ans = o.answer ? "<b class=\\"__P__-ans\\" dir=\\"auto\\">" + K.show(alts[0] || "", ctx) + "</b>" :
      o.line ? "<span class=\\"__P__-line\\"></span>" : "";
    return "<div class=\\"c-__NAME__\\"><p class=\\"__P__-q\\" dir=\\"auto\\">" + K.show(v.question || "", ctx) + "</p>" + ans + "</div>";
  };
""" + FOOT

DRAW_DISPLAY = """/* __NAME__ — draw.js: the ONE drawing of this display-only component (a box the child reads), reused by
 * paper.js, play.js, slide.js and summary.js (made by `slk.py component new --display`; change it, then
 * `SLK_UPDATE_GOLDEN=__NAME__ node tests/run.mjs` and read the goldens). Pure strings, no DOM; every lesson text
 * through SLK.kit.show (escape + the lesson's digits).
 *   C.draw(v, ctx) the box: the optional title, then the text
 */
""" + HEAD + """
  C.draw = function (v, ctx) {
    var K = SLK.kit;
    return "<div class=\\"c-__NAME__\\">" + (v.title ? "<p class=\\"__P__-title\\" dir=\\"auto\\">" + K.show(v.title, ctx) + "</p>" : "") +
      "<p class=\\"__P__-text\\" dir=\\"auto\\">" + K.show(v.text || "", ctx) + "</p></div>";
  };
""" + FOOT

SAMPLE = """/* __NAME__ — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng (use only rng(),
 * rng.int / pick / shuffle / sample). The variant is the item's fields plus what the views need; an item that cannot
 * be shown gets `problem` (one sentence for a model): the app's loader and `slk.py check` then refuse it.
 */
""" + HEAD + """
  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    if (!C.alts(item.answer).length) v.problem = "the answer is empty";
    return v;
  };
""" + FOOT

PAPER_QUESTION = """/* __NAME__ — paper.render / paper.key (contract §4). Pure strings, no DOM. The sheet: the instruction, the question
 * and a dotted line to write on (C.draw, draw.js); the key: the answer written in. No item number, points or tick
 * boxes: the paper shell adds them.
 */
""" + HEAD + """
  C.paper = {
    render: function (v, ctx) {
      return "<p class=\\"__P__-prompt\\" dir=\\"auto\\">" + SLK.kit.show(v.prompt || C.text(ctx).prompt, ctx) + "</p>" + C.draw(v, ctx, { line: true });
    },
    key: function (v, ctx) { return C.draw(v, ctx, { answer: true }); }
  };
""" + FOOT

PAPER_DISPLAY = """/* __NAME__ — paper.render / paper.key (contract §4). A display-only item is never printed on a test sheet
 * (SLK.paper.build leaves it out); render is the box as it would print (the goldens, the film's fallback), key "".
 */
""" + HEAD + """
  C.paper = {
    render: function (v, ctx) { return C.draw(v, ctx); },
    key: function () { return ""; }
  };
""" + FOOT

PLAY_QUESTION = """/* __NAME__ — play.mount(el, variant, ctx, report) (contract §4). Builds inside `el` only, works at 360 px, RTL and
 * LTR: the question, a box to type in, a Check button (44 px+). Reports ONCE: {correct, score, max, response, detail}.
 * Lesson text only through textContent. An item with a problem throws: the shell skips it and records nothing.
 */
""" + HEAD + """
  C.play = {
    mount: function (el, v, ctx, report) {
      if (v.problem) throw new Error("__NAME__ " + (v.id || "") + ": " + v.problem);
      var doc = el.ownerDocument, K = SLK.kit, tx = C.text(ctx), done = false;
      var t = typeof ctx.t === "function" ? ctx.t : function (k) { return k; };
      function node(tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = K.digits(text, ctx);
        return n;
      }
      var box = node("div", "c-__NAME__ __P__-play");
      box.setAttribute("dir", ctx.dir || "rtl");
      box.appendChild(node("p", "__P__-q", v.question || "")).setAttribute("dir", "auto");
      var inp = doc.createElement("input");
      inp.type = "text";
      inp.className = "__P__-in";
      inp.setAttribute("dir", "auto");
      inp.setAttribute("aria-label", tx.answer);
      inp.setAttribute("autocomplete", "off");
      box.appendChild(inp);
      var msg = node("p", "__P__-msg");
      msg.setAttribute("aria-live", "polite");
      box.appendChild(msg);
      var check = node("button", "__P__-check", t("check"));
      check.type = "button";
      box.appendChild(check);
      function finish() {
        if (done || !inp.value.trim()) return;
        done = true;
        var alts = C.alts(v.answer), lang = ctx.lang;
        var m = SLK.compare && typeof SLK.compare.match === "function" ? SLK.compare.match(inp.value, alts, lang) :
          (alts.indexOf(inp.value.trim()) >= 0 ? "exact" : "wrong");
        var ok = m === "exact";
        inp.disabled = true; check.disabled = true;
        msg.textContent = ok ? tx.ok : tx.right + " " + K.digits(alts[0] || "", ctx);
        report({ correct: ok, score: ok ? 1 : 0, max: 1, response: "produced", detail: { given: inp.value.trim() } });
      }
      check.addEventListener("click", finish);
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); finish(); } });
      el.appendChild(box);
    }
  };
""" + FOOT

PLAY_DISPLAY = """/* __NAME__ — play.mount(el, variant, ctx) (contract §4, display-only). The app's card: the box to read. Nothing to
 * answer: the play shell shows "Next" at once and records nothing, so report is never called. The shell draws the
 * item's own media above it.
 */
""" + HEAD + """
  C.play = {
    mount: function (el, v, ctx) {
      var box = el.ownerDocument.createElement("div");
      box.className = "__P__-play";
      box.setAttribute("dir", ctx.dir || "rtl");
      box.innerHTML = C.draw(v, ctx); // escaped strings only (draw.js)
      el.appendChild(box);
    }
  };
""" + FOOT

SLIDE = """/* __NAME__ — slide.render(variant, ctx, t) for the film page (contract §4, §8.7): HTML for a 1280 × 720 stage,
 * revealed as t goes 0 -> 1 (the answer shown at 1, nothing left hidden or moving), a pure function of t, every
 * lesson text escaped, dir and lang on the root. Helpers: SLK.film.phase / ease / enter / steps / size.
 */
""" + HEAD + """
  C.slide = {
    css: [
      ".s__P__-in{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:24px}",
      ".s__P__-in .sl-card{max-width:1080px;padding:26px 40px;line-height:1.4;text-align:center}",
      ".s__P__-in .c-__NAME__ p{margin:0}"
    ].join("\\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var p1 = F.ease(F.phase(t, 0, 0.3)), p2 = F.ease(F.phase(t, 0.45, 0.75)); // the box, then (a question) its answer
      var body = __SLIDE_BODY__;
      return "<div class=\\"sl sl-__NAME__\\" dir=\\"" + K.esc(ctx.dir) + "\\" lang=\\"" + K.esc(ctx.lang) + "\\">" +
        "<div class=\\"s__P__-in\\" style=\\"font-size:44px\\">" + body + "</div></div>";
    }
  };
""" + FOOT

SLIDE_BODY_QUESTION = ("\"<div class=\\\"sl-card\\\"\" + F.enter(p1, 16) + \">\" + C.draw(v, ctx) + \"</div>\" +\n"
                       "        \"<div class=\\\"sl-card\\\"\" + F.enter(p2, 16) + \">\" + C.draw({ answer: v.answer }, ctx, { answer: true }) + \"</div>\"")
SLIDE_BODY_DISPLAY = "\"<div class=\\\"sl-card\\\"\" + F.enter(p1, 16) + \">\" + C.draw(v, ctx) + \"</div>\""

SUMMARY_QUESTION = """/* __NAME__ — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9): the REVISION
 * view, the answer shown, compact (A4 and 360 px), no interaction, pure, every text escaped. `item` is the lesson's
 * item with its defaults (no random draw). Return null when nothing is worth revising (ctx.gap(text): a text with
 * … or __ is a question, not a fact). Optional: `always: true` (outside the skill's budget), `spare: true` (only a
 * place the others left), size "s" (two small views share a row) / "l" (wide), place "start" / "end".
 */
""" + HEAD + """
  C.summary = {
    render: function (item, ctx) {
      var a = C.alts(item.answer)[0] || "";
      if (!a || ctx.gap(item.question) || ctx.gap(a)) return null;
      return { html: C.draw(item, ctx, { answer: true }), cls: "sm__P__-box", size: "s", speech: [item.question, a] };
    }
  };
""" + FOOT

SUMMARY_DISPLAY = """/* __NAME__ — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9): the same box, in
 * the skill's colours (summary.css: var(--c), var(--cs)). A display item is always shown (`always`, up to `max` per
 * skill), at the top of its skill (`place: "start"`). Pure, every text escaped (draw.js).
 */
""" + HEAD + """
  C.summary = {
    always: true,
    max: 3,
    render: function (item, ctx) {
      if (!item.text) return null;
      return { html: C.draw(item, ctx), cls: "sm__P__-box", place: "start", speech: [item.title || "", item.text].filter(Boolean) };
    }
  };
""" + FOOT

STYLE_QUESTION = """/* __NAME__ — bundled as SLK.components.__NAME__.css; the shells add it once. Prefix every rule (.c-__NAME__, .__P__-). */
.c-__NAME__ .__P__-q { margin: 0 0 .3em; font-weight: 700; }
.__P__-prompt { margin: 0 0 .3em; }
.__P__-line { display: block; min-height: 9mm; border-bottom: .3mm dotted #3d362c; }
.__P__-ans { display: block; }
.__P__-play { display: flex; flex-direction: column; gap: 12px; }
.__P__-in { font: inherit; min-height: 48px; padding: 8px 12px; border-radius: 12px; border: 2px solid var(--line, #d8cfbf); }
.__P__-check { font: inherit; font-weight: 700; min-height: 48px; border-radius: 14px; border: 0; padding: 10px 18px;
  background: var(--accent, #0d7a6b); color: #fff; cursor: pointer; }
.__P__-check:disabled { background: var(--line, #d8cfbf); color: var(--muted, #5b5348); }
.__P__-msg { margin: 0; font-weight: 700; }
"""

STYLE_DISPLAY = """/* __NAME__ — bundled as SLK.components.__NAME__.css; the shells add it once. Prefix every rule (.c-__NAME__, .__P__-). */
.c-__NAME__ { padding: 2mm 3mm; border: .3mm solid #b8ad9c; border-radius: 2mm; background: #fbf8f2; }
.c-__NAME__ p { margin: 0; }
.__P__-title { font-weight: 700; color: #0b6e60; }
.__P__-play .c-__NAME__ { padding: 12px 16px; border-radius: 14px; font-size: 1.1em; }
"""

SUMMARY_CSS_QUESTION = """/* __NAME__ — the summary view (summary.js), bundled as SLK.components.__NAME__.summaryCss. --c / --cs: the skill's colours. */
.sm__P__-box .__P__-q { margin: 0; font-size: .9em; }
.sm__P__-box .__P__-ans { color: var(--c); }
"""

SUMMARY_CSS_DISPLAY = """/* __NAME__ — the summary view (summary.js), bundled as SLK.components.__NAME__.summaryCss. --c / --cs: the skill's colours. */
.sm__P__-box .c-__NAME__ { margin: 0; padding: .8mm 3mm; border-inline-start: 1.2mm solid var(--c); border-radius: 1.5mm; background: var(--cs);
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.sm__P__-box .c-__NAME__ p { margin: 0; }
.sm__P__-box .__P__-title { font-weight: 700; color: var(--c); }
.sm-screen .sm__P__-box .c-__NAME__ { padding: 8px 14px; border-radius: 10px; border-inline-start-width: 5px; }
"""


def goldens(spec: Dict[str, Any], display: bool) -> Dict[str, Dict[str, Any]]:
    ar = dict(spec["example"])
    if display:
        fr = {"id": "n2", "skill": "S1", "type": spec["name"], "title": "À retenir",
              "text": "Le temps passe : le passé, puis le présent, puis le futur."}
    else:
        fr = {"id": "q2", "skill": "S1", "type": spec["name"], "question": "Quelle est la capitale de la France ?",
              "answer": "{Paris|la ville de Paris}"}
    return {
        "ar-example": {"about": "Arabic, the card's example (written by `slk.py component new`: replace it with a case of yours)",
                       "seed": "g0ld", "lang": "ar", "dir": "rtl", "digits": "western", "item": ar},
        "fr-example": {"about": "French, left to right" + ("" if display else ", two right answers {a|b}"),
                       "seed": "g0ld", "lang": "fr", "dir": "ltr", "digits": "western", "item": fr},
    }


def files(name: str, display: bool) -> Dict[str, str]:
    p = name.replace("_", "")
    sub = lambda s: s.replace("__NAME__", name).replace("__P__", p)  # noqa: E731
    out = {
        "draw.js": sub(DRAW_DISPLAY if display else DRAW_QUESTION),
        "paper.js": sub(PAPER_DISPLAY if display else PAPER_QUESTION),
        "play.js": sub(PLAY_DISPLAY if display else PLAY_QUESTION),
        "slide.js": sub(SLIDE.replace("__SLIDE_BODY__", SLIDE_BODY_DISPLAY if display else SLIDE_BODY_QUESTION)),
        "summary.js": sub(SUMMARY_DISPLAY if display else SUMMARY_QUESTION),
        "style.css": sub(STYLE_DISPLAY if display else STYLE_QUESTION),
        "summary.css": sub(SUMMARY_CSS_DISPLAY if display else SUMMARY_CSS_QUESTION),
    }
    if not display:
        out["sample.js"] = sub(SAMPLE)
    return out


def taken(name: str, cdir: str) -> str:
    """Why the name cannot be used ("" when it can): a folder, a component name or one of its aliases."""
    if not NAME.match(name):
        return "a name is [a-z][a-z0-9_], 2 to 32 characters (e.g. star_note)"
    if os.path.exists(os.path.join(cdir, name)):
        return "components/%s already exists" % name
    for other, folder in BUNDLE.find_components(cdir):
        try:
            sp = BUNDLE.read_spec(folder)
        except Exception:  # a broken neighbour is not this command's business
            continue
        if name in (sp.get("aliases") or []):
            return "\"%s\" is an alias of the component %s" % (name, other)
    return ""


def write(name: str, display: bool, cdir: str) -> List[str]:
    folder = os.path.join(cdir, name)
    spec = spec_display(name) if display else spec_question(name)
    os.makedirs(os.path.join(folder, "golden"))
    written = []
    with open(os.path.join(folder, "component.json"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(spec, ensure_ascii=False, indent=2) + "\n")
    written.append("component.json")
    for fname, text in sorted(files(name, display).items()):
        with open(os.path.join(folder, fname), "w", encoding="utf-8", newline="\n") as fh:
            fh.write(text)
        written.append(fname)
    for case, g in goldens(spec, display).items():
        with open(os.path.join(folder, "golden", case + ".json"), "w", encoding="utf-8", newline="\n") as fh:
            fh.write(json.dumps(g, ensure_ascii=False, indent=1) + "\n")
        written.append("golden/%s.json" % case)
    return written


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("action", choices=["new"], help="new: write components/<name>/ ready to change")
    p.add_argument("name", help="the component's name: [a-z][a-z0-9_], e.g. star_note")
    p.add_argument("--display", action="store_true", help="display-only: read, never answered (a box, a note, a diagram)")
    p.add_argument("--no-goldens", action="store_true", help="write the files only: no bundle, no golden outputs")


def run(args: argparse.Namespace) -> int:
    cdir = BUNDLE.COMPONENTS_DIR
    why = taken(args.name, cdir)
    if why:
        sys.stderr.write("Cannot make components/%s: %s.\n" % (args.name, why))
        return 2
    written = write(args.name, args.display, cdir)
    print("wrote components/%s/: %s" % (args.name, ", ".join(written)))
    if args.no_goldens:
        print("next: python3 slk.py bundle; SLK_UPDATE_GOLDEN=%s node tests/run.mjs" % args.name)
        return 0
    r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "bundle"], cwd=ROOT, capture_output=True, text=True)
    sys.stdout.write(r.stdout)
    if r.returncode:
        sys.stderr.write(r.stderr)
        return r.returncode
    node = shutil.which("node")
    if not node:
        print("Node.js was not found: write the golden outputs later with SLK_UPDATE_GOLDEN=%s node tests/run.mjs" % args.name)
        return 0
    env = dict(os.environ, SLK_UPDATE_GOLDEN=args.name)
    r = subprocess.run([node, "--test", os.path.join("tests", "components.test.mjs")], cwd=ROOT, env=env,
                       capture_output=True, text=True)
    bad = [ln for ln in r.stdout.splitlines() if ln.startswith("not ok") and (" " + args.name + ":") in ln]
    if bad:
        sys.stderr.write("the new component's tests fail:\n%s\n" % "\n".join(bad))
        return 1
    print("wrote the golden outputs (components/%s/golden/*.html, *.variant.json): read them" % args.name)
    print("next: edit draw.js (one drawing for paper, play, slide and summary), the schema and the card in component.json,\n"
          "      then: python3 slk.py bundle && SLK_UPDATE_GOLDEN=%s node tests/run.mjs && python3 slk.py card %s"
          % (args.name, args.name))
    return 0


COMMAND = {"name": "component", "help": "start a new component that passes the tests: component new <name> [--display]",
           "args": _add_args, "run": run}
