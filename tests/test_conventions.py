"""Study Loop Kit - local conventions as data (conventions/<country>.json): the Python twin tools/slk_conventions.py
runs the same cases as SLK.conventions (tests/conventions.test.mjs, tests/fixtures/conventions/cases.json), the bundle
carries the same data, `card --for` names only what a country does differently."""
from __future__ import annotations

import json
import os
import re
import shutil
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_conventions as CV  # noqa: E402

with open(os.path.join(ROOT, "tests", "fixtures", "conventions", "cases.json"), encoding="utf-8") as _fh:
    CASES = json.load(_fh)


class TwinCases(unittest.TestCase):
    def test_resolve(self):
        for c in CASES["resolve"]:
            got = CV.resolve(c["country"], c["lang"])
            for k, v in c["want"].items():
                self.assertEqual(got.get(k), v, (c, k))
            self.assertNotIn("lang", got)

    def test_country_of_and_timeline_dir(self):
        for c in CASES["country_of"]:
            self.assertEqual(CV.country_of(c["lesson"]), c["want"], c)
        for c in CASES["timeline_dir"]:
            self.assertEqual(CV.timeline_dir(c["conventions"], c["dir"]), c["want"], c)

    def test_every_file_is_valid_and_named_by_its_country(self):
        folder = os.path.join(ROOT, "conventions")
        names = sorted(f[:-5] for f in os.listdir(folder) if f.endswith(".json"))
        self.assertIn("default", names)
        self.assertIn("dz", names)
        self.assertIn("fr", names)
        for n in names:
            with open(os.path.join(folder, n + ".json"), encoding="utf-8") as fh:
                v = json.load(fh)
            self.assertEqual(v["kind"], "conventions", n)
            self.assertEqual(v["id"], n)
            if n != "default":
                self.assertEqual(v["country"], n)
            self.assertIn(v.get("timeline_dir", "reading"), ("rtl", "ltr", "reading"), n)
            self.assertIn(v.get("digits", "western"), ("western", "eastern"), n)
        self.assertEqual(sorted(CV.data()["countries"]), [n for n in names if n != "default"])
        with open(os.path.join(ROOT, "conventions", "README.md"), encoding="utf-8") as fh:
            self.assertIn("A country adds its file", fh.read())

    def test_the_bundle_holds_the_same_data(self):
        with open(os.path.join(ROOT, "app", "components.js"), encoding="utf-8") as fh:
            js = fh.read()
        m = re.search(r"SLK\.conventions\.data = (\{.*?\});\n", js, re.S)
        self.assertTrue(m, "SLK.conventions.data in app/components.js (python3 slk.py bundle)")
        self.assertEqual(json.loads(m.group(1)), json.loads(json.dumps(CV.data())))
        self.assertIn("/* conventions/conventions.js */", js)

    def test_an_unreadable_or_foreign_file_is_skipped(self):
        tmp = tempfile.mkdtemp(prefix="slk-conv-")
        try:
            os.makedirs(os.path.join(tmp, "conventions"))
            for name, text in (("default.json", '{"kind": "conventions", "id": "default", "timeline_dir": "reading"}'),
                               ("ma.json", '{"kind": "conventions", "id": "ma", "country": "ma", "timeline_dir": "ltr"}'),
                               ("xx.json", '{"kind": "lesson"}'), ("bad.json", "{"), ("tn.json", '{"kind": "conventions", "country": "dz"}')):
                with open(os.path.join(tmp, "conventions", name), "w") as fh:
                    fh.write(text)
            d = CV.data(tmp)
            self.assertEqual(sorted(d["countries"]), ["ma"], "a file whose country is not its name is skipped")
            self.assertEqual(CV.resolve("ma", "ar", tmp)["timeline_dir"], "ltr")
            self.assertEqual(CV.lines(CV.resolve("ma", "ar", tmp), "rtl"),
                             "conventions (ma): time lines left to right (oldest on the left)")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
            CV._CACHE.pop(tmp, None)

    def test_card_lines_name_only_what_differs(self):
        self.assertEqual(CV.lines(CV.resolve("dz", "ar"), "rtl"), "", "Algeria in Arabic: the usual ways")
        self.assertEqual(CV.lines(CV.resolve("dz", "fr"), "ltr"), "")
        self.assertIn("Eastern digits", CV.lines(dict(CV.resolve(None), digits="eastern")))
        self.assertIn("right to left", CV.lines(dict(CV.resolve(None), column_sums={"dir": "rtl", "sign": "right"})))


if __name__ == "__main__":
    unittest.main()
