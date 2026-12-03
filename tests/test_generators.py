"""Study Loop Kit - the generator components and the money of the curriculum profiles. Python 3.9 stdlib.

The JS side (tests/generators.test.mjs) checks the drawn numbers and keys; here: `slk.py check` (the Python loader)
reads generator items the same way as the app's loader, and `slk.py bundle` carries each profile's currency.
"""
from __future__ import annotations

import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_cmd_bundle as BUNDLE  # noqa: E402
import slk_lesson as L  # noqa: E402

GEN = ["column_arithmetic", "place_value", "number_line", "times_table", "clock", "money", "measure"]


def lesson(items):
    return {"slk": 1, "kind": "lesson", "id": "xx/1/test/u1", "version": "1.0.0", "title": "t", "lang": "ar", "dir": "rtl",
            "skills": [{"id": "S1", "name": "s1"}, {"id": "S2", "name": "s2"}], "items": items}


class Generators(unittest.TestCase):
    def setUp(self):
        self.reg = L.load_registry(os.path.join(ROOT, "components"))

    def load(self, items):
        return L.load(json.dumps(lesson(items), ensure_ascii=False), self.reg)

    def test_examples_pass_the_python_loader(self):
        for name in GEN:
            r = self.load([self.reg[name]["example"]])
            self.assertEqual(r["rejected"], [], name)
            self.assertEqual(r["warnings"], [], name)

    def test_settings_outside_the_schema_are_rejected_with_the_allowed_values(self):
        bad = [
            {"id": "a", "skill": "S1", "type": "column_arithmetic", "op": "addition"},
            {"id": "b", "skill": "S1", "type": "column_arithmetic", "carry": "yes"},
            {"id": "c", "skill": "S1", "type": "column_arithmetic", "digits": 6},
            {"id": "d", "skill": "S1", "type": "clock", "level": "minutes"},
            {"id": "e", "skill": "S1", "type": "times_table", "tables": [12]},
            {"id": "f", "skill": "S1", "type": "times_table"},
            {"id": "g", "skill": "S1", "type": "money", "task": "count"},
            {"id": "h", "skill": "S1", "type": "measure", "level": 3},
        ]
        r = self.load(bad)
        self.assertEqual(sorted(x["id"] for x in r["rejected"]), [x["id"] for x in bad])
        op = [x for x in r["rejected"] if x["id"] == "a"][0]["errors"][0]
        self.assertIn("add", op["fix"])

    def test_aliases_resolve(self):
        r = self.load([{"id": "a", "skill": "S1", "type": "operations_posees", "op": "sub", "borrow": True, "digits": 3},
                       {"id": "b", "skill": "S1", "type": "multiplication_table", "tables": [2, 5]}])
        self.assertEqual(r["rejected"], [])
        self.assertEqual([it["type"] for it in r["lesson"]["items"]], ["column_arithmetic", "times_table"])

    def test_bundle_carries_the_profiles_currencies(self):
        cur = BUNDLE.currencies()
        with open(os.path.join(ROOT, "curricula", "dz-primary.json"), encoding="utf-8") as fh:
            dz = json.load(fh)["currency"]
        self.assertEqual(cur["DZD"], dz)
        self.assertEqual(dz["coins"], [5, 10, 20, 50, 100, 200])
        self.assertEqual(dz["notes"], [200, 500, 1000, 2000])
        text, problems = BUNDLE.bundle_text()
        self.assertEqual(problems, [])
        self.assertIn("SLK.currencies = " + BUNDLE._js(cur) + ";", text)


if __name__ == "__main__":
    unittest.main()
