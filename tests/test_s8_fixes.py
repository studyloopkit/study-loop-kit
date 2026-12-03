"""Stage 8 review fixes on the laptop side: the busy-film warning (the same as the JS), the recap beat, the estimate
at the player's pace, `card --items` and lesson ids, `pdf` = `summary`, `summary` naming the lesson's problems, the
creative scan's whitespace and BOM parity, the effects' purity check on tokens, the scene line pointing to
`scene-check`, and `scene-check` itself (when a Chrome-family browser is on the computer)."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_creative as CR  # noqa: E402
import slk_film as F  # noqa: E402
import slk_filmkit as FK  # noqa: E402

HISTORY = os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json")
EX = os.path.join(ROOT, "examples", "history-3ap-film")


def slk(*args, cwd=ROOT):
    p = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py")] + list(args), cwd=cwd, capture_output=True,
                       text=True, timeout=300)
    return p.returncode, p.stdout, p.stderr


def lesson():
    return F.load_lesson(HISTORY)["lesson"]


class FilmTest(unittest.TestCase):
    def outline(self, n, fx):
        return {"slk": 1, "kind": "outline", "lesson": "dz/3ap/history/t1-d1",
                "beats": [dict({"id": "b%d" % (i + 1), "intent": "x", "items": []}, **({"effect": "stamp"} if i < fx else {}))
                          for i in range(n)]}

    def test_busy_film_warning(self):
        L = lesson()
        self.assertFalse([w for w in F.outline(self.outline(7, 4), L)["warnings"] if w["path"] == "beats"])
        w = [w for w in F.outline(self.outline(7, 6), L)["warnings"] if w["path"] == "beats"]
        self.assertEqual(len(w), 1)
        self.assertIn("effects on 6 of 7 beats", w[0]["note"])
        self.assertIn("half the beats at most (4)", w[0]["note"])

    def test_recap_and_pace(self):
        L = lesson()
        o = {"beats": [{"id": "b1", "intent": "t", "items": []}, {"id": "b2", "intent": "x", "items": ["a7"]},
                       {"id": "b3", "intent": "r", "items": []}]}
        p = F.plan(o, L)
        self.assertTrue(p["beats"][2].get("recap"))
        self.assertNotIn("recap", p["beats"][0])
        self.assertTrue(F.film(o, {"beats": [{"id": b["id"], "text": "x"} for b in o["beats"]]})[2].get("recap"))
        self.assertEqual(p["beats"][0]["seconds"], 7)  # 12 words / 2.2 + 1.5, rounded: the player's reading pace

    def test_card_items_and_lesson_ids(self):
        code, out, err = slk("card", "--items", "dz/3ap/history/t1-d1")
        self.assertEqual(code, 0, err)
        self.assertIn("a7 · fact · S1 · ", out)
        self.assertIn("d5 · sequence · S4 · ", out)
        code, out2, err = slk("card", "--for", "dz/3ap/history/t1-d1")
        self.assertEqual(code, 0, err)
        self.assertLess(len(out2.encode("utf-8")), 8000)
        code, out, _ = slk("card", "outline")
        self.assertIn("card --items", out)
        self.assertIn("rounded up", out)

    def test_pdf_is_summary(self):
        tmp = tempfile.mkdtemp()
        try:
            out = os.path.join(tmp, "s.html")
            code, so, err = slk("pdf", HISTORY, "-o", out, "--seed", "t1")
            self.assertEqual(code, 0, err)
            self.assertTrue(os.path.isfile(out))
            code, so, err = slk("--help")
            self.assertNotIn("not built yet", so)
        finally:
            shutil.rmtree(tmp)

    def test_summary_names_the_lessons_problems(self):
        tmp = tempfile.mkdtemp()
        try:
            with open(HISTORY, encoding="utf-8") as fh:
                L = json.load(fh)
            L["skills"][1]["summary"] = "كَلِمَةٌ " * 200
            src = os.path.join(tmp, "lesson.json")
            with open(src, "w", encoding="utf-8") as fh:
                json.dump(L, fh, ensure_ascii=False)
            code, so, err = slk("summary", src, "-o", os.path.join(tmp, "s.html"), "--seed", "t1")
            self.assertEqual(code, 0)
            self.assertIn("warning: the lesson has problems", err)
            self.assertIn("skills[1].summary", err)
        finally:
            shutil.rmtree(tmp)


class CreativeTest(unittest.TestCase):
    def test_whitespace_and_bom_like_javascript(self):
        self.assertEqual(CR.scan({"js": "﻿\n"})["problems"][0]["code"], "no_code")
        r = CR.scan({"js": "function scene(t) { return ''; }", "html": "<img onerror=x>"})
        self.assertEqual([p["code"] for p in r["problems"]], ["markup"])
        r = CR.scan({"js": "function scene(t) { return /a/.test('a') ? '' : ''; }"})
        self.assertIn("regex", [p["word"] for p in r["problems"]])
        self.assertEqual(CR.estimate(2), 3400)

    def test_scene_line_points_to_scene_check(self):
        with open(os.path.join(EX, "outline-creative.json"), encoding="utf-8") as fh:
            r = CR.resolve(json.load(fh), EX)
        self.assertTrue(any("scene-check" in line for line in r["lines"]))


class FilmkitTest(unittest.TestCase):
    def test_purity_on_tokens(self):
        for src, word in [('x = Math["random"]()', "'random'"), ("performance.now()", "performance"), ("new  Date()", "Date"),
                          ('root["docu" + "ment"].body', "a name built from strings in [ ]"), ("Math.random()", "Math.random"),
                          ("\\u0064ocument.body", "\\u escapes in names")]:
            self.assertIn(word, FK.impure(src), src)
        self.assertEqual(FK.impure("var a = {now: 1, top: 2}; a.b = Math.sin(1); var s = 'top';"), [])
        self.assertEqual(FK.problems(), [])

    def test_modules_have_parent_words(self):
        reg = FK.registry()
        for kind in ("styles", "effects"):
            for name, spec in reg[kind].items():
                self.assertTrue(spec.get("about_ar") and spec.get("about_fr"), name)


@unittest.skipIf(not __import__("slk_cmd_scene_check").find_browser(), "no Chrome-family browser on this computer")
class SceneCheckTest(unittest.TestCase):
    def test_example_passes_and_a_twinkle_fails(self):
        code, out, err = slk("scene-check", os.path.join(EX, "outline-creative.json"))
        self.assertEqual(code, 0, out + err)
        self.assertIn("b6: OK", out)
        tmp = tempfile.mkdtemp()
        try:
            os.makedirs(os.path.join(tmp, "creative"))
            with open(os.path.join(tmp, "creative", "b1.html"), "w", encoding="utf-8") as fh:
                fh.write("<script>\nfunction scene(t, el, api) {\n  return '<p style=\"font-size:40px;margin:300px;opacity:' + "
                         "(0.99 + 0.01 * Math.sin(t * 20)) + '\">x</p>';\n}\n</script>\n")
            with open(os.path.join(tmp, "outline.json"), "w", encoding="utf-8") as fh:
                json.dump({"slk": 1, "kind": "outline", "lesson": "dz/3ap/history/t1-d1", "mode": "creative",
                           "beats": [{"id": "b1", "intent": "x", "items": [], "effect": "custom"}]}, fh)
            code, out, err = slk("scene-check", os.path.join(tmp, "outline.json"), "--frames", os.path.join(tmp, "f"))
            self.assertEqual(code, 1, out + err)
            self.assertIn("moves_after_1", out)
        finally:
            shutil.rmtree(tmp)


if __name__ == "__main__":
    unittest.main()
