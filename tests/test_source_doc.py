"""components/source_doc on the Python side: a pack's "needs" lists the kinds of the questions a document holds (twin
of SLK.pack.needs), the pages load those components (slk_film.used_types), and the Python loader accepts the example
and the golden items (the questions themselves are checked by the app's loader: tests/source_doc.test.mjs)."""
from __future__ import annotations

import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_lesson as L  # noqa: E402
import slk_pack as P  # noqa: E402
import slk_film as F  # noqa: E402

REG = L.load_registry(os.path.join(ROOT, "components"))
TF = {"type": "truefalse", "true": ["a b c"], "false": ["d e f"], "show": 2}
CZ = {"type": "cloze", "text": "x {y}."}


def lesson(items):
    return {"slk": 1, "kind": "lesson", "id": "xx/1/test/u1", "version": "1.0.0", "title": "t",
            "skills": [{"id": "S1", "name": "s"}], "items": items}


class SourceDocTest(unittest.TestCase):
    def test_needs_lists_the_questions_kinds(self):
        doc = {"id": "s1", "skill": "S1", "type": "source_doc", "text": "abc", "questions": [TF, CZ, {"type": "nope"}]}
        self.assertEqual(sorted(P.needs(lesson([doc]), REG)), ["cloze", "source_doc", "truefalse"])

    def test_pages_load_the_questions_components(self):
        doc = {"id": "s1", "type": "source_doc", "questions": [TF, CZ]}
        self.assertEqual(F.used_types([doc, {"type": "match"}]), ["cloze", "match", "source_doc", "truefalse"])

    def test_python_loader_accepts_example_and_goldens(self):
        spec = REG["source_doc"]
        gdir = os.path.join(ROOT, "components", "source_doc", "golden")
        items = [spec["example"]]
        for f in sorted(os.listdir(gdir)):
            if f.endswith(".json") and not f.endswith(".variant.json"):
                with open(os.path.join(gdir, f), encoding="utf-8") as fh:
                    items.append(dict(json.load(fh)["item"], id="g%d" % len(items)))
        r = L.load(json.dumps(lesson(items), ensure_ascii=False), REG)
        self.assertEqual(r["rejected"], [])
        self.assertEqual(len(r["accepted"]), len(items))


if __name__ == "__main__":
    unittest.main()
