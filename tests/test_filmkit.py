"""Study Loop Kit - the film's looks and effects in Python (tools/slk_filmkit.py, the outline checks in
tools/slk_film.py, `slk.py bundle`, `card outline`, `card effects`, `storyboard`, `video`, `film-gallery`). The same
outline results as app/core/film.js on tests/fixtures/filmkit/*.json (parity: node computes the JS results, whole
results compared). The modules' own goldens, determinism and light mode are checked in tests/filmkit.test.mjs."""
from __future__ import annotations

import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_film as F  # noqa: E402
import slk_filmkit as FK  # noqa: E402
import slk_cmd_film_gallery as G  # noqa: E402
import slk_registry as R  # noqa: E402

FIX = os.path.join(ROOT, "tests", "fixtures", "filmkit")
EXAMPLE = os.path.join(ROOT, "examples", "history-3ap-film")

NODE = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const ROOT = process.argv[1], FIX = path.join(ROOT, "tests", "fixtures", "filmkit");
const ctx = vm.createContext({});
for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js", "filmstage.js", "filmscene.js"])
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "filmkit.js"), "utf8"), ctx);
const S = ctx.SLK, lessons = {}, out = {};
const lessonAt = (rel) => {
  if (!lessons[rel]) {
    const r = S.lesson.load(fs.readFileSync(path.join(ROOT, rel), "utf8"), S.specs);
    lessons[rel] = Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
  }
  return lessons[rel];
};
for (const f of fs.readdirSync(FIX).filter((x) => x.endsWith(".json")).sort()) {
  const c = JSON.parse(fs.readFileSync(path.join(FIX, f), "utf8"));
  const lesson = c.lesson ? lessonAt(c.lesson) : null;
  const r = S.film.outline(c.input, { lesson, registry: S.specs });
  out[f] = { result: r, plan: r.outline && lesson ? S.film.plan(r.outline, lesson) : null };
}
process.stdout.write(JSON.stringify(out));
"""


def run_slk(*args):
    buf = io.StringIO()
    import slk
    with redirect_stdout(buf):
        try:
            code = slk.main(list(args))
        except SystemExit as exc:
            code = exc.code
    return code, buf.getvalue()


sys.path.insert(0, ROOT)


class TestModules(unittest.TestCase):
    def test_every_module_is_fine(self):
        self.assertEqual(FK.problems(), [])
        reg = FK.registry()
        self.assertGreaterEqual(set(reg["styles"]), {"chalkboard", "notebook", "museum", "clean"})
        self.assertGreaterEqual(set(reg["effects"]), {"stamp", "kashida", "boxed", "typewriter", "chalk_write", "push_in",
                                                      "timeline_train", "spotlight", "page_turn"})

    def test_filmkit_js_is_current(self):
        text, probs = FK.bundle_text()
        self.assertEqual(probs, [])
        with open(FK.OUT_DEFAULT, encoding="utf-8") as fh:
            self.assertEqual(fh.read(), text, "app/filmkit.js is stale: run `python3 slk.py bundle`")
        self.assertIn("GENERATED", text.split("\n")[0])

    def test_css_must_use_the_module_class(self):
        self.assertEqual(FK.css_problems(".fs-x .a{color:red}\n.fs-x-page .b{x:y}\n@media (max-width:9px){.fs-x b{a:b}}", ".fs-x"), [])
        bad = FK.css_problems(".a{color:red}\n.fs-xy{a:b}\nbody .fs-x{a:b}\n@import url(x.css);\n@font-face{font-family:A}"
                              "\n.fs-x{background:url(http://e.org/a.png)}\n@keyframes spin{from{a:b}}", ".fs-x")
        self.assertEqual(len(bad), 7, bad)
        # a data: texture may hold anything
        self.assertEqual(FK.css_problems(".fs-x{background:url(\"data:image/svg+xml,%3Csvg%3E{a}%3C/svg%3E\")}", ".fs-x"), [])

    def test_a_broken_folder_is_named(self):
        tmp = tempfile.mkdtemp()
        try:
            shutil.copytree(os.path.join(ROOT, "film"), os.path.join(tmp, "film"))
            d = os.path.join(tmp, "film", "effects", "wobble")
            os.makedirs(d)
            with open(os.path.join(d, "effect.json"), "w", encoding="utf-8") as fh:
                json.dump({"name": "wobbly", "version": 1, "kind": "zoom", "target": "text", "window": [0.5, 0.2],
                           "label": {"ar": "x", "fr": "x", "en": "x"}, "about": "too short",
                           "params": {"type": "object", "properties": {"Bad-Name": {"type": "string"}}}}, fh)
            with open(os.path.join(d, "effect.js"), "w", encoding="utf-8") as fh:
                fh.write("SLK.filmfx.wobble = function () { return { style: 'x:' + Math.random() }; };\n")
            probs = [p for p in FK.problems(os.path.join(tmp, "film")) if "wobble" in p]
            text = "\n".join(probs)
            for want in ('"name" is "wobbly"', "kind", "about", "Math.random", "window [0.5, 0.2]", "Bad-Name", "default",
                         "missing golden/"):
                self.assertIn(want, text)
        finally:
            shutil.rmtree(tmp)


class TestOutlineParity(unittest.TestCase):
    def py_results(self):
        out = {}
        lessons = {}
        for f in sorted(os.listdir(FIX)):
            if not f.endswith(".json"):
                continue
            with open(os.path.join(FIX, f), encoding="utf-8") as fh:
                c = json.load(fh)
            rel = c.get("lesson")
            if rel and rel not in lessons:
                lessons[rel] = F.load_lesson(os.path.join(ROOT, rel))["lesson"]
            lesson = lessons.get(rel)
            r = F.outline(c["input"], lesson=lesson, registry=F.registry())
            out[f] = {"result": r, "plan": F.plan(r["outline"], lesson) if r["outline"] and lesson else None}
        return out

    def test_js_and_python_agree(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        js = json.loads(subprocess.run([node, "-e", NODE, ROOT], capture_output=True, text=True, check=True).stdout)
        py = self.py_results()
        self.assertEqual(sorted(js), sorted(py))
        for f in py:
            self.assertEqual(py[f], js[f], f)

    def test_expectations(self):
        for f, got in self.py_results().items():
            with open(os.path.join(FIX, f), encoding="utf-8") as fh:
                e = json.load(fh)["expect"]
            r = got["result"]
            self.assertEqual(r["ok"], e["ok"], f)
            self.assertEqual(r["accepted"], e["accepted"], f)
            self.assertEqual(len(r["warnings"]), e["warnings"], f + json.dumps(r["warnings"], ensure_ascii=False, indent=1))
        o = self.py_results()["01-looks-ok.json"]["result"]["outline"]
        self.assertEqual(o["style"], "museum")
        self.assertEqual([b.get("effect") for b in o["beats"]], ["kashida", "push_in", "timeline_train", "stamp", None])
        self.assertEqual(o["beats"][0]["params"], {"word": "الزَّمان"})


class TestCommands(unittest.TestCase):
    def test_outline_card_lists_the_names_and_stays_short(self):
        code, text = run_slk("card", "outline")
        self.assertEqual(code, 0)
        lines = text.strip().split("\n")
        self.assertLessEqual(len(lines), 15)
        reg = FK.registry()
        style_line = [l for l in lines if l.startswith("- style")][0]
        effect_line = [l for l in lines if l.startswith("- effect")][0]
        for n in reg["styles"]:
            self.assertIn(n, style_line)
        for n in reg["effects"]:
            self.assertIn(n, effect_line)
        code, text = run_slk("card", "effects")
        self.assertEqual(code, 0)
        for n in reg["effects"]:
            self.assertIn("- %s [" % n, text)
        self.assertLessEqual(len(text.strip().split("\n")), 3 + len(reg["effects"]))

    def test_unknown_names_warn_in_storyboard_and_video_and_the_pages_still_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            with open(os.path.join(EXAMPLE, "outline.json"), encoding="utf-8") as fh:
                o = json.load(fh)
            o["style"] = "neon"
            o["beats"][1]["effect"] = "explode"
            o["beats"][2]["effect"] = "stamp"
            o["beats"][2]["params"] = {"colour": "red"}
            op = os.path.join(tmp, "outline.json")
            with open(op, "w", encoding="utf-8") as fh:
                json.dump(o, fh, ensure_ascii=False)
            code, text = run_slk("storyboard", op, "-o", os.path.join(tmp, "sb.html"))
            self.assertEqual(code, 0, text)
            self.assertIn("warning style: unknown style «neon» dropped: the clean look is used", text)
            self.assertIn("warning beats[1].effect: unknown effect «explode» dropped", text)
            self.assertIn("warning beats[2].params.colour: unknown param dropped (stamp takes: at, color, text)", text)
            code, text = run_slk("video", op, os.path.join(EXAMPLE, "narration.json"), "-o", os.path.join(tmp, "film.html"))
            self.assertEqual(code, 0, text)
            self.assertIn("unknown effect «explode»", text)
            with open(os.path.join(tmp, "film.html"), encoding="utf-8") as fh:
                page = fh.read()
            self.assertIn("/* app/core/filmstage.js */", page)
            self.assertIn("/* app/filmkit.js */", page)
            self.assertIn("effect stamp */", page)
            self.assertNotIn("effect spotlight */", page, "only the effects the film uses are in the page")
            self.assertNotIn("style museum */", page)

    def test_the_example_uses_a_look_and_several_effects(self):
        with open(os.path.join(EXAMPLE, "outline.json"), encoding="utf-8") as fh:
            o = json.load(fh)
        r = F.outline(o, lesson=F.load_lesson(os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json"))["lesson"],
                      registry=F.registry())
        self.assertEqual(r["warnings"], [])
        self.assertIn(r["outline"]["style"], FK.registry()["styles"])
        fx = [b["effect"] for b in r["outline"]["beats"] if b.get("effect")]
        self.assertGreaterEqual(len(set(fx)), 4)
        self.assertLessEqual(len(fx) * 2, len(r["outline"]["beats"]) + 2, "effects on about half the beats at most")
        with open(os.path.join(EXAMPLE, "film.json"), encoding="utf-8") as fh:
            self.assertEqual(json.load(fh)["outline"], r["outline"], "film.json was rebuilt from the outline")
        for page in ("film.html", "storyboard.html"):
            with open(os.path.join(EXAMPLE, page), encoding="utf-8") as fh:
                text = fh.read()
            self.assertIn("/* app/filmkit.js */", text, page)
            self.assertIn("style %s */" % r["outline"]["style"], text, page)
            self.assertIn('"style":"%s"' % r["outline"]["style"], text, page)
            self.assertLess(len(text.encode("utf-8")), 900 * 1024, page)

    def test_gallery(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "film.html")
            code, text = run_slk("film-gallery", "-o", out)
            self.assertEqual(code, 0, text)
            with open(out, encoding="utf-8") as fh:
                page = fh.read()
            reg = FK.registry()
            for kind, names in reg.items():
                for n in names:
                    self.assertIn("%s %s */" % ({"styles": "style", "effects": "effect", "avatars": "avatar", "layouts": "layout"}[kind], n), page)
            self.assertTrue(page.startswith("<!doctype html>"))
            self.assertIn('href = "../film/README.md"', page)
            # no network: no address outside the page (the generator line and the SVG namespace are not loaded)
            # (the footer's GitHub link is a link to follow, as on the other pages, not a load)
            loads = re.sub(r'<a href="https://github\.com/[A-Za-z0-9._/-]+">GitHub</a>', "", page)
            self.assertIsNone(re.search(r"""(src|href)\s*=\s*["']?https?:|url\(\s*["']?https?:|@import""", loads))
            # the project's top bar and footer, as on the front page and the lesson pages; light and dark; the
            # language kept with the other pages (slk.home.lang) and the theme too (slk.home.theme)
            # The bar and the footer are plain HTML (no JavaScript needed to leave the page), the site's own links
            # (tools/slk_registry.py, as on the lesson pages and the guides); the script redraws them per language.
            bar = page[page.index('<header id="fg-bar">'):page.index("</header>")]
            foot = page[page.index('<footer id="fg-foot">'):page.index("</footer>")]
            for href, _, _ in R.site_menu("ar"):
                self.assertIn('href="%s"' % href, bar, href)
            self.assertIn('href="../site/film.html" aria-current="page"', bar)
            for href, _ in R.footer_links("ar"):
                self.assertIn('href="%s"' % href, foot, href)
            self.assertIn("CC BY-SA 4.0", foot)
            self.assertNotIn("slk.py film-gallery", foot)  # no note for developers in the footer
            self.assertIn("<!-- GENERATED by `python3 slk.py film-gallery`", page)
            self.assertIn("G.menu[ui]", page)
            self.assertIn("G.footer[ui]", page)
            # without JavaScript: visible text in the three languages and the films guide, not a blank page (M4)
            nos = page[page.index('<main id="fg-root"><noscript>'):page.index("</noscript></main>")]
            for lang in ("ar", "fr", "en"):
                self.assertIn(R.esc(G._words()[lang]["title"]), nos, lang)
                self.assertIn(R.esc(G._words()[lang]["nojs"]), nos, lang)
            self.assertIn('href="../guides/films.html"', nos)
            self.assertIn(".fg-theme{display:none}", nos)
            # the documented CSP exception: inline (the page is its own runtime), but nothing from outside
            csp = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"', page).group(1)
            self.assertEqual(csp, G.CSP)
            for d in ("default-src 'none'", "script-src 'unsafe-inline'", "font-src data:", "base-uri 'none'",
                      "form-action 'none'", "frame-src 'none'"):
                self.assertIn(d, csp)
            self.assertNotIn("http", csp)
            self.assertIn("documented exception", G.__doc__)
            self.assertEqual(page.count("<script>"), len(G.PAGE_SCRIPTS) + 3)  # the runtime, the theme, the data, the boot
            # the looks: four in a row, or two by two, never three and a lone fourth (m8)
            self.assertEqual(len(reg["styles"]) % 2, 0)
            self.assertIn('el("div", "fg-grid fg-looks")', page)
            self.assertIn("@media (min-width:1100px){.fg-grid.fg-looks{grid-template-columns:repeat(4,minmax(0,1fr))}}", page)
            self.assertIn('setAttribute("aria-current", "page")', page)
            self.assertIn('"slk.home.lang"', page)
            self.assertIn('localStorage.getItem("slk.home.theme")', page)
            self.assertIn(':root[data-theme="dark"]{--bg:', page)
            self.assertIn('<meta name="color-scheme" content="light dark">', page)
            for lang in ("ar", "fr", "en"):
                for k in ("m_project", "m_lessons", "m_missing", "m_films", "m_guides", "theme", "nojs"):
                    self.assertTrue(G.WORDS[lang].get(k), (lang, k))
            self.assertNotRegex(G._words()["fr"]["intro"] + G._words()["fr"]["name"], r" [:;?!»]")
            code, text = run_slk("film-gallery", "-o", out, "--check")
            self.assertEqual(code, 0, text)
            with open(out, "a", encoding="utf-8") as fh:
                fh.write(" ")
            code, text = run_slk("film-gallery", "-o", out, "--check")
            self.assertEqual(code, 1)


if __name__ == "__main__":
    unittest.main()
