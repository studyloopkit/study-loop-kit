"""Stage 8: `python3 slk.py summary <lesson.json>` writes the printable document (summary + practice sheet + key) as one
static page: the app's own scripts inlined, fonts embedded, the lesson as escaped JSON, the seed printed; and the skill
"summary" field in the lesson card. The page's layout in a browser (pages, nothing cut, print to PDF) is checked in
headless Chrome outside the repo; tests/summary.test.mjs checks the builder itself."""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HISTORY = os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json")
MATH = os.path.join(ROOT, "packs", "dz", "3ap", "mathematics", "b2", "lesson.json")
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_cmd_summary as C  # noqa: E402


def slk(*args):
    return subprocess.run([sys.executable, os.path.join(ROOT, "slk.py")] + list(args), capture_output=True, cwd=ROOT,
                          text=True)


def page_data(html):
    m = re.search(r"<script>window\.SLK_SUMMARY_PAGE = (.*?);</script>", html, re.S)
    return json.loads(m.group(1)) if m else None


class SummaryCommand(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def run_cmd(self, lesson, *more):
        out = os.path.join(self.tmp.name, "out.html")
        r = slk("summary", lesson, "-o", out, *more)
        html = open(out, encoding="utf-8").read() if os.path.isfile(out) else None
        return r, html

    def test_history_page_holds_everything_it_needs(self):
        r, html = self.run_cmd(HISTORY, "--seed", "pdf-t1")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("seed pdf-t1", r.stdout)
        self.assertIn("Save as PDF", r.stdout)
        data = page_data(html)
        self.assertEqual(data["seed"], "pdf-t1")
        self.assertEqual(data["lesson"]["id"], "dz/3ap/history/t1-d1")
        self.assertRegex(data["now"], r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$")
        self.assertEqual(data["assets"], {})
        for rel in C.PAGE_SCRIPTS:
            self.assertIn("<script>/* %s */" % rel, html)
        # only the lesson's components are inlined; the model cards are left out
        marks = set(re.findall(r"\n/\* =+ ([a-z_]+) \*/\n", html))
        self.assertTrue({"classify", "match", "sequence", "fact", "cloze", "choice"} <= marks, marks)
        self.assertNotIn("clock", marks)
        self.assertNotIn("SLK.cards =", html)
        self.assertIn('<html lang="ar" dir="rtl">', html)
        self.assertIn('id="view-paper"', html)
        self.assertIn('id="paper-pages"', html)
        self.assertIn("@font-face{font-family:\"Scheherazade\";src:url(data:font/ttf;base64,", html)
        self.assertNotIn("../assets/fonts/", html, "fonts embedded: the page works anywhere")
        self.assertNotIn("<script src=", html)
        self.assertNotIn("<link", html)
        self.assertIn("@page", html, "the app's print styles (A4)")
        self.assertLess(len(html.encode("utf-8")), 1500 * 1024)

    def test_a_fresh_seed_each_time_unless_given(self):
        a = page_data(self.run_cmd(HISTORY)[1])["seed"]
        b = page_data(self.run_cmd(HISTORY)[1])["seed"]
        self.assertRegex(a, r"^pdf-[0-9a-z]{4}$")
        self.assertRegex(b, r"^pdf-[0-9a-z]{4}$")
        r, _ = self.run_cmd(HISTORY, "--seed", "bad seed<")
        self.assertEqual(r.returncode, 2)

    def test_math_lesson_without_facts_and_default_output(self):
        with tempfile.TemporaryDirectory() as d:
            src = os.path.join(d, "lesson.json")
            with open(MATH, encoding="utf-8") as fh, open(src, "w", encoding="utf-8") as out:
                out.write(fh.read())
            r = slk("summary", src)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertTrue(os.path.isfile(os.path.join(d, "summary.html")))

    def test_hostile_lesson_text_cannot_end_the_script(self):
        with open(HISTORY, encoding="utf-8") as fh:
            lesson = json.load(fh)
        lesson["title"] = "</script><script>alert(1)</script>\u2028&"
        lesson["skills"][0]["summary"] = "<!-- </SCRIPT x> -->"
        with tempfile.TemporaryDirectory() as d:
            src = os.path.join(d, "lesson.json")
            with open(src, "w", encoding="utf-8") as fh:
                json.dump(lesson, fh, ensure_ascii=False)
            out = os.path.join(d, "s.html")
            r = slk("summary", src, "-o", out)
            self.assertEqual(r.returncode, 0, r.stderr)
            html = open(out, encoding="utf-8").read()
        m = re.search(r"<script>window\.SLK_SUMMARY_PAGE = (.*?);</script>", html, re.S)
        self.assertNotRegex(m.group(1), r"(?i)</script|<!--|\u2028")
        self.assertEqual(json.loads(m.group(1))["lesson"]["title"], lesson["title"])
        title = re.search(r"<title>(.*?)</title>", html, re.S).group(1)
        self.assertNotIn("<", title)

    def test_pictures_next_to_the_lesson_are_embedded_safe_paths_only(self):
        with open(HISTORY, encoding="utf-8") as fh:
            lesson = json.load(fh)
        lesson["items"][0]["media"] = {"image": "assets/p.png", "alt": "صورة"}
        lesson["items"][1]["media"] = {"image": "../secret.png", "alt": "x"}
        png = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
               b"\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82")
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "l", "assets"))
            with open(os.path.join(d, "l", "assets", "p.png"), "wb") as fh:
                fh.write(png)
            with open(os.path.join(d, "secret.png"), "wb") as fh:
                fh.write(png)
            src = os.path.join(d, "l", "lesson.json")
            with open(src, "w", encoding="utf-8") as fh:
                json.dump(lesson, fh, ensure_ascii=False)
            self.assertEqual(sorted(C.pictures(lesson, os.path.dirname(src))), ["assets/p.png"])

    def test_a_lesson_that_does_not_load_is_refused(self):
        with tempfile.TemporaryDirectory() as d:
            src = os.path.join(d, "lesson.json")
            with open(src, "w", encoding="utf-8") as fh:
                fh.write("not a lesson")
            r = slk("summary", src)
            self.assertEqual(r.returncode, 1)
            self.assertIn("check", r.stderr)


class SkillSummaryField(unittest.TestCase):
    def test_lesson_card_names_the_optional_summary_and_stays_small(self):
        r = slk("card", "--lesson")
        self.assertEqual(r.returncode, 0)
        self.assertIn('optional "summary"', r.stdout)
        self.assertIn("1-3 sentences", r.stdout)
        r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "card", "--for", HISTORY], capture_output=True, cwd=ROOT)
        self.assertLess(len(r.stdout), 8000)

    def test_both_loaders_check_the_field(self):
        import slk_lesson
        self.assertEqual(slk_lesson.SKILL["properties"]["summary"], {"type": "string", "minLength": 1, "maxLength": 400})
        js = open(os.path.join(ROOT, "app", "core", "lesson.js"), encoding="utf-8").read()
        self.assertIn("summary: { type: \"string\", minLength: 1, maxLength: 400 }", js)
        self.assertTrue(os.path.isfile(os.path.join(ROOT, "tests", "fixtures", "lessons", "31-skill-summary.json")))


if __name__ == "__main__":
    unittest.main()


class SummaryTopComponents(unittest.TestCase):
    """A component with "summary_top": true (the lesson map) goes into every summary page, even when the lesson has
    no item of it: read from app/components.js (contract section 4)."""

    def test_detects_summary_top_in_the_bundle(self):
        import slk_film as F
        real = F._read
        spec = lambda name, top: ('\n/* ================================================================ %s */\n'
                                  '/* components/%s/component.json + style.css */\n(function (root) {\n  "use strict";\n'
                                  '  var SLK = root.SLK;\n  SLK.specs["%s"] = {\n    "name": "%s",%s\n    "card": "x"\n  };\n'
                                  '  var c = SLK.components["%s"] = SLK.components["%s"] || {};\n})(this);\n'
                                  % (name, name, name, name, '\n    "summary_top": true,' if top else "", name, name))
        fake = "/* prelude */\n" + spec("aa", False) + spec("diagram", True) + spec("zz", False) + "\n/* the model cards */\n"
        try:
            F._read = lambda rel: fake if rel == "app/components.js" else real(rel)
            self.assertEqual(F.summary_top_components(), ["diagram"])
        finally:
            F._read = real
        self.assertIsInstance(F.summary_top_components(), list)
