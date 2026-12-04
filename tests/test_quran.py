"""The Qur'an text (tools/slk_quran.py, components/quran): the twins on the shared fixtures, the bundled text, the
build that refuses a mismatch, and `slk.py check` refusing verses typed into another item kind."""
import json
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import slk_quran as Q  # noqa: E402

FIX = json.load(open(os.path.join(ROOT, "tests", "fixtures", "quran", "cases.json"), encoding="utf-8"))


class Twins(unittest.TestCase):
    def test_skeleton(self):
        for c in FIX["skeleton"]:
            self.assertEqual(Q.skeleton(c["text"]), c["skeleton"], c["text"])

    def test_find(self):
        for c in FIX["find"]:
            self.assertEqual([list(r) for r in Q.find(c["text"])], c["find"], c["about"])

    def test_lint(self):
        for c in FIX["lint"]:
            self.assertEqual(Q.lint(c["item"]) is not None, c["refused"], c["about"])
        m = Q.lint(FIX["lint"][0]["item"])
        self.assertIn('"surah": 102, "from": 1, "to": 2', m)


class Bundled(unittest.TestCase):
    def test_text(self):
        d = Q.load()
        self.assertEqual(sorted(int(s) for s in d["surahs"]), [1] + list(range(78, 115)))
        self.assertEqual(sum(len(s["verses"]) for s in d["surahs"].values()), 571)
        self.assertIn("tanzil.net", d["source"]["url"])
        self.assertIn("alquran.cloud", d["source"]["checked"])
        self.assertEqual([n for n, _ in Q.verses(102, 1, 3)], [1, 2, 3])
        b, v = Q.split_basmala(102, 1, Q.verses(102, 1, 1)[0][1])
        self.assertEqual(b, Q.basmala())
        self.assertEqual(Q.skeleton(v), Q.skeleton("أَلْهاكُمُ التَّكاثُرُ"))
        self.assertEqual(b + " " + v, Q.verses(102, 1, 1)[0][1], "only cut, never changed")
        b95, _ = Q.split_basmala(95, 1, Q.verses(95, 1, 1)[0][1])
        self.assertNotEqual(b95, Q.basmala(), "95 writes the basmala with a shadda on its first letter")
        self.assertEqual(Q.skeleton(b95), Q.skeleton(Q.basmala()), "95 and 97: still the basmala heading")

    def test_build_refuses_a_mismatch(self):
        with tempfile.TemporaryDirectory() as tmp:
            tz = os.path.join(tmp, "t.txt")
            with open(tz, "w", encoding="utf-8") as fh:
                fh.write("1|1|بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\n# Tanzil Quran Text (Uthmani, Version 1.1)\n"
                         "# License: Creative Commons Attribution 3.0\n")
            cj = os.path.join(tmp, "c.json")
            with open(cj, "w", encoding="utf-8") as fh:
                json.dump({"data": {"number": 1, "name": "x", "ayahs": [{"numberInSurah": 1, "text": "بِسْمِ ٱللَّهِ"}]}}, fh)
            out = os.path.join(tmp, "data.js")
            said = []
            self.assertEqual(Q.build(tz, cj, cj, out=out, say=said.append), 1)
            self.assertFalse(os.path.exists(out), "nothing is written on a mismatch")
            self.assertTrue(said[0].startswith("NOT WRITTEN"))
            self.assertTrue(any("differs from alquran.cloud" in s for s in said))


class Check(unittest.TestCase):
    def test_check_refuses_typed_verses(self):
        lesson = {"slk": 1, "kind": "lesson", "id": "xx/1/islamic/u1", "version": "1.0.0", "title": "t", "lang": "ar",
                  "dir": "rtl", "skills": [{"id": "S1", "name": "s"}], "items": [
                      {"id": "c1", "skill": "S1", "type": "cloze", "text": "أَلْهاكُمُ {التَّكاثُرُ} حَتَّى زُرْتُمُ {الْمَقابِرَ}."},
                      {"id": "q1", "skill": "S1", "type": "quran", "surah": 102, "task": "complete"},
                      {"id": "b1", "skill": "S1", "type": "truefalse", "true": ["تُحَذِّرُ سورَةُ التَّكاثُرِ مِنَ الاِنْشِغالِ بِالدُّنْيا"],
                       "false": ["سورَةُ التَّكاثُرِ تَتَحَدَّثُ عَنِ الصِّيامِ"]}]}
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "lesson.json")
            with open(p, "w", encoding="utf-8") as fh:
                json.dump(lesson, fh, ensure_ascii=False)
            r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "check", p, "--json"], capture_output=True,
                               text=True, cwd=ROOT)
            res = json.loads(r.stdout)
            self.assertEqual(r.returncode, 1)
            self.assertEqual([x["id"] for x in res["rejected"]], ["c1"])
            self.assertIn('"type": "quran"', res["rejected"][0]["errors"][0]["fix"])
            self.assertEqual(sorted(res["accepted"]), ["b1", "q1"])


if __name__ == "__main__":
    unittest.main()
