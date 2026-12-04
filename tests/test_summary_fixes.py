"""The Python twins of the summary's finishing rules (contract section 4, section 8.9): component.json "own_media" read by
slk_lesson.own_media and the film's beat parts (film-check counts no plain picture before a picture diagram), an alias
that names a field's value fills it (the loader twin of lesson.js), the bundle refusing an alias two components
claim, the registry counting questions only. Python 3.9 stdlib."""
from __future__ import annotations

import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_cmd_bundle as B  # noqa: E402
import slk_film as F  # noqa: E402
import slk_lesson as L  # noqa: E402

M = {"image": "sources/p1.jpg", "crop": [10, 10, 50, 50], "size": [1000, 800], "alt": "x"}


def lesson(items):
    return {"slk": 1, "kind": "lesson", "id": "xx/1/test/u1", "version": "1.0.0", "title": "t", "lang": "ar", "dir": "rtl",
            "skills": [{"id": "S1", "name": "a"}], "items": items}


class SummaryFixes(unittest.TestCase):
    def setUp(self):
        self.reg = L.load_registry(os.path.join(ROOT, "components"))

    def test_own_media(self):
        dg = self.reg["diagram"]
        self.assertEqual(dg["own_media"], {"kind": ["picture"]})
        self.assertTrue(L.own_media(dg, {"type": "diagram", "kind": "picture", "media": M}))
        self.assertFalse(L.own_media(dg, {"type": "diagram", "kind": "map", "media": M}))
        self.assertFalse(L.own_media(dg, {"type": "diagram", "kind": "picture"}))
        self.assertFalse(L.own_media(self.reg["callout"], {"type": "callout", "media": M}))

    def test_beat_parts_skip_the_plain_picture_of_a_picture_diagram(self):
        items = {"d1": {"id": "d1", "type": "diagram", "kind": "picture", "media": M, "spots": {"a": [1, 1], "b": [9, 9]}},
                 "c1": {"id": "c1", "type": "choice", "media": M},
                 "f1": {"id": "f1", "type": "fact", "media": dict(M, crop=[60, 60, 40, 40])}}
        parts = F.beat_parts({"items": ["d1", "c1", "f1"]}, items, self.reg)
        self.assertEqual([p["kind"] + (":" + p["id"] if "id" in p else "") for p in parts], ["item:d1", "item:c1", "pic", "item:f1"])
        self.assertEqual(F.beat_parts({"items": ["d1"]}, items), [{"kind": "item", "id": "d1"}], "the kit's registry by default")

    def test_an_alias_naming_a_kind_fills_it(self):
        r = L.load(lesson([{"id": "k1", "skill": "S1", "type": "tip", "text": "t"},
                           {"id": "k2", "skill": "S1", "type": "definition_box", "title": "w", "text": "t"},
                           {"id": "k3", "skill": "S1", "type": "note", "text": "t"},
                           {"id": "q1", "skill": "S1", "type": "choice", "question": "q", "options": ["a", "b"], "answer": "a"}]),
                   self.reg)
        self.assertEqual(r["rejected"], [])
        self.assertEqual([(it["type"], it.get("kind")) for it in r["lesson"]["items"][:3]],
                         [("callout", "tip"), ("callout", "definition"), ("callout", None)])
        self.assertTrue(any(x["path"] == "items[0].kind" for x in r["repairs"]))

    def test_the_bundle_refuses_an_alias_two_components_claim(self):
        specs = [{"name": "aa", "aliases": ["bb"]}, {"name": "bb", "aliases": []}, {"name": "cc", "aliases": ["x-y"]},
                 {"name": "dd", "aliases": ["X Y"]}]
        probs = B.alias_clashes(specs)
        self.assertEqual(len(probs), 2, probs)
        self.assertIn('the alias "bb" is already the name of bb', probs[0])
        self.assertIn('the alias "X Y" is already an alias of cc', probs[1])
        real = [s for s in self.reg.values()]
        self.assertEqual(B.alias_clashes(real), [])


if __name__ == "__main__":
    unittest.main()
