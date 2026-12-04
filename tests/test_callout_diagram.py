"""The display-only components callout and diagram on the Python side (contract section 4, section 8.9): the static
summary page (`slk.py summary`) carries both for EVERY lesson (the skills' traps are drawn as careful callouts; the
lesson map is diagram's summary.top), `slk.py check` refuses a diagram without its kind's data (the app's own check,
through Node), both cards print and stay short. Python 3.9 stdlib."""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_lesson as L  # noqa: E402

HISTORY = os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json")


def slk(*args):
    return subprocess.run([sys.executable, os.path.join(ROOT, "slk.py")] + list(args), capture_output=True, cwd=ROOT,
                          text=True)


def spec(name):
    with open(os.path.join(ROOT, "components", name, "component.json"), encoding="utf-8") as fh:
        return json.load(fh)


class CalloutDiagram(unittest.TestCase):
    def test_both_are_display_only(self):
        for n in ("callout", "diagram"):
            self.assertTrue(L.is_display(spec(n)), n)
        self.assertTrue(spec("diagram").get("summary_top"), "the lesson map on every summary")
        self.assertEqual(spec("callout")["schema"]["properties"]["kind"]["enum"],
                         ["remember", "trick", "careful", "tip", "definition", "did_you_know", "example"])

    def test_the_summary_page_carries_callout_and_diagram_for_every_lesson(self):
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "s.html")
            r = slk("summary", HISTORY, "-o", out, "--seed", "cd01")
            self.assertEqual(r.returncode, 0, r.stderr)
            with open(out, encoding="utf-8") as fh:
                html = fh.read()
        marks = set(re.findall(r"\n/\* =+ ([a-z_]+) \*/\n", html))
        self.assertTrue({"callout", "diagram"} <= marks, marks)
        self.assertNotIn("clock", marks)

    def test_check_refuses_a_diagram_without_its_data(self):
        if not shutil.which("node"):
            self.skipTest("node is needed for the app's own checks")
        with open(HISTORY, encoding="utf-8") as fh:
            lesson = json.load(fh)
        sk = lesson["skills"][0]["id"]
        lesson["items"] = lesson["items"] + [
            {"id": "dg-ok", "skill": sk, "type": "diagram", "kind": "flow", "steps": ["a", "b", "c"]},
            {"id": "dg-bad", "skill": sk, "type": "diagram", "kind": "map", "branches": {"a": [], "b": []}},
            {"id": "co-ok", "skill": sk, "type": "callout", "kind": "tip", "text": "x"}]
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "lesson.json")
            with open(p, "w", encoding="utf-8") as fh:
                json.dump(lesson, fh, ensure_ascii=False)
            r = slk("check", p)
        self.assertIn("dg-bad", r.stdout + r.stderr)
        self.assertIn("centre", r.stdout + r.stderr)
        self.assertNotIn("dg-ok", r.stdout)
        self.assertNotIn("co-ok", r.stdout)

    def test_cards_print_and_stay_short(self):
        r = slk("card", "callout", "diagram")
        self.assertEqual(r.returncode, 0, r.stderr)
        for n in ("callout", "diagram"):
            self.assertIn("## %s" % n, r.stdout)
            self.assertLessEqual(len(spec(n)["card"].strip().split("\n")), 11)
        self.assertIn("READS", r.stdout)


if __name__ == "__main__":
    unittest.main()
