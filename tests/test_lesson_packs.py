"""The shared lessons in packs/ (plan section 8, phase 4b), read by Python. Twin of tests/lesson_packs.test.mjs.

Every packs/<country>/<grade>/<subject>/<unit>/lesson.json must load whole with the repo components (no rejected
item, no lesson problem, no warning: no repeated text, no letters glued to a blank), pass `slk pack check` with no
warning, keep the shared-lesson envelope, and give every skill a produced and a chosen item.
"""
from __future__ import annotations

import json
import os
import re
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_lesson as L  # noqa: E402
import slk_pack as P  # noqa: E402

PACKS = os.path.join(ROOT, "packs")
REG = L.load_registry(os.path.join(ROOT, "components"))
EASTERN = re.compile("[٠-٩۰-۹]")


def lesson_files():
    out = []
    for d, dirs, files in os.walk(PACKS):
        dirs.sort()
        if "lesson.json" in files:
            out.append(os.path.join(d, "lesson.json"))
    return sorted(out)


class TestLessonPacks(unittest.TestCase):
    def test_found(self):
        self.assertGreaterEqual(len(lesson_files()), 1)

    def test_each_pack(self):
        for f in lesson_files():
            rel = os.path.relpath(os.path.dirname(f), PACKS).replace(os.sep, "/")
            with open(f, encoding="utf-8") as fh:
                lesson = json.load(fh)
            with self.subTest(pack=rel):
                r = L.load(lesson, REG)
                self.assertTrue(r["ok"])
                self.assertEqual(r["rejected"], [], "rejected items")
                self.assertEqual(r["errors"], [], "lesson problems")
                self.assertEqual(r["warnings"], [], "warnings")

                ck = P.check(lesson, [], REG)
                self.assertTrue(ck["ok"], ck["errors"])
                self.assertEqual(ck["warnings"], [], "pack check warnings")

                self.assertEqual(lesson["id"], rel, "id is the folder")
                country, grade, subject, unit = rel.split("/")
                self.assertEqual([lesson.get("grade"), lesson.get("subject"), lesson.get("unit")], [grade, subject, unit])
                self.assertEqual(lesson.get("curriculum"), country + "-primary")
                self.assertEqual(lesson.get("license"), "CC-BY-SA-4.0")
                self.assertIs(lesson.get("reviewed_by_teacher"), False)
                self.assertTrue(lesson.get("authors"))
                self.assertNotEqual(lesson.get("digits"), "eastern")
                self.assertIsNone(EASTERN.search(json.dumps(lesson, ensure_ascii=False)), "Western digits only")
                self.assertNotIn("needs", lesson)

                for sk in lesson["skills"]:
                    kinds = [REG[it["type"]].get("answer") for it in lesson["items"] if it["skill"] == sk["id"]]
                    self.assertIn("produced", kinds, sk["id"] + ": a produced answer")
                    self.assertTrue(any(k != "produced" for k in kinds), sk["id"] + ": a chosen answer")


if __name__ == "__main__":
    unittest.main()
