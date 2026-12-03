"""Study Loop Kit - Python twin of the answer comparison (contract sections 7 and C5; plan 15.1 B5, B6).

    python3 -m unittest discover tests

Runs tests/fixtures/compare/*.json through tools/slk_compare.py, then asks Node for app/core/compare.js's results on
the same fixtures plus extra parity inputs, and requires both languages to give exactly the same answers.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = os.path.join(ROOT, "tests", "fixtures", "compare")
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_compare as C  # noqa: E402
import slk_schema as S  # noqa: E402


def read(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as fh:
        return S.loads(fh.read())["cases"]


MATCH, NORM, BLANKS = read("match.json"), read("normalize.json"), read("blanks.json")

# Inputs where the two languages could drift apart: white space sets, numbers, case rules, code points.
EXTRA = [
    {"given": " 　Paris ", "expected": "paris", "lang": "fr"},
    {"given": "\x1c paris \x1f", "expected": "paris", "lang": "fr"},
    {"given": "\x85paris", "expected": "paris", "lang": "fr"},
    {"given": 1962, "expected": "1962", "lang": "ar"},
    {"given": 1.5, "expected": ["1.5"], "lang": "fr"},
    {"given": 1e21, "expected": "1e+21", "lang": "en"},
    {"given": True, "expected": "true", "lang": "en"},
    {"given": "ΟΔΟΣ", "expected": "οδος", "lang": "el"},
    {"given": "STRASSE", "expected": "straße", "lang": "de"},
    {"given": "İstanbul", "expected": "istanbul", "lang": "tr"},
    {"given": "été", "expected": "été", "lang": "fr"},
    {"given": "ete", "expected": "été", "lang": "fr", "opts": {"accents": False}},
    {"given": "\U0001f600abcd", "expected": "abcd", "lang": "en"},
    {"given": "abc\U0001f600", "expected": "abcd", "lang": "en"},
    {"given": "الماضى", "expected": "{الْمَاضِي|ماضٍ}", "lang": "ar"},
    {"given": "۱۹۶۲", "expected": "١٩٦٢", "lang": "ar"},
    {"given": "1963", "expected": "1962", "lang": "ar"},
    {"given": "abdc", "expected": "abcd", "lang": "en"},
    {"given": "", "expected": "", "lang": "en"},
    {"given": None, "expected": None, "lang": "en"},
    {"given": "x", "expected": [], "lang": "en"},
    {"given": "a b", "expected": "{a|b} {c|d}", "lang": "en"},
]
EXTRA_TEXTS = ["{a\\|b}", "{\\{x\\}}", "{ | }", "{a{b}", "\\\\{x}", "{x", "}{", "‏{الماضي}‏",
               "{" + "|".join(str(i) for i in range(80)) + "} {a|b}"]

NODE_SCRIPT = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const root = process.argv[1];
const ctx = vm.createContext({});
for (const f of ["slk.js", "compare.js"]) {
  const file = path.join(root, "app", "core", f);
  vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
}
const C = ctx.SLK.compare;
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const out = {
  match: input.match.map((c) => C.match(c.given, c.expected, c.lang, c.opts || {})),
  normalize: input.normalize.map((c) => C.normalize(c.text, c.lang, c.opts || {})),
  blanks: input.blanks.map((t) => JSON.parse(JSON.stringify(C.blanks(t)))),
  alternatives: input.alternatives.map((e) => JSON.parse(JSON.stringify(C.alternatives(e)))),
  oneEdit: input.oneEdit.map((p) => C.oneEdit(p[0], p[1])),
  letters: input.letters.map((s) => C.letterCount(s))
};
process.stdout.write(JSON.stringify(out));
"""


def py_results(inp):
    return {
        "match": [C.match(c["given"], c["expected"], c.get("lang"), c.get("opts") or {}) for c in inp["match"]],
        "normalize": [C.normalize(c["text"], c.get("lang"), c.get("opts") or {}) for c in inp["normalize"]],
        "blanks": [C.blanks(t) for t in inp["blanks"]],
        "alternatives": [C.alternatives(e) for e in inp["alternatives"]],
        "oneEdit": [C.one_edit(a, b) for a, b in inp["oneEdit"]],
        "letters": [C.letter_count(s) for s in inp["letters"]],
    }


def parity_input():
    texts = [c["text"] for c in BLANKS] + EXTRA_TEXTS
    words = [c["given"] for c in MATCH if isinstance(c["given"], str)] + [x for x in EXTRA_TEXTS]
    return {
        "match": MATCH + EXTRA,
        "normalize": NORM + [{"text": c["given"], "lang": c.get("lang"), "opts": c.get("opts")} for c in MATCH + EXTRA],
        "blanks": texts,
        "alternatives": [c["expected"] for c in MATCH + EXTRA] + texts,
        "oneEdit": [[a, b] for a in words[:12] for b in words[:12]] + [["abcd", "abdc"], ["ab", "ba"], ["a", ""], ["", ""],
                                                                      ["\U0001f600a", "a"], ["abc", "abcde"]],
        "letters": words + ["ß", "ǅ", "123", "٠١", "ٱۓۺ"],
    }


class TestCompareFixtures(unittest.TestCase):
    def test_match(self):
        for c in MATCH:
            with self.subTest(c["name"]):
                self.assertEqual(C.match(c["given"], c["expected"], c.get("lang"), c.get("opts") or {}), c["expect"])

    def test_normalize(self):
        for c in NORM:
            with self.subTest(c["name"]):
                self.assertEqual(C.normalize(c["text"], c.get("lang"), c.get("opts") or {}), c["expect"])

    def test_blanks(self):
        for c in BLANKS:
            with self.subTest(c["name"]):
                self.assertEqual(C.blanks(c["text"]), c["expect"])

    def test_B5_B6_present(self):
        self.assertGreaterEqual(len([c for c in MATCH if c.get("id") == "B5"]), 5)
        self.assertGreaterEqual(len([c for c in MATCH if c.get("id") == "B6"]), 5)

    def test_B6_near_is_one_edit_and_never_a_number(self):
        self.assertEqual(C.match("الماض", "الماضي", "ar"), "near")
        self.assertEqual(C.match("1963", "1962", "ar"), "wrong")
        self.assertEqual(C.match("ab", "ac", "en"), "wrong")  # fewer than 4 letters: never "almost"


class TestCompareParity(unittest.TestCase):
    """app/core/compare.js and tools/slk_compare.py give the same answers on every input above."""

    def test_js_and_python_agree(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        inp = parity_input()
        proc = subprocess.run([node, "-e", NODE_SCRIPT, ROOT], input=json.dumps(inp, ensure_ascii=False),
                              capture_output=True, text=True, encoding="utf-8", timeout=60)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        js = json.loads(proc.stdout)
        py = json.loads(json.dumps(py_results(inp), ensure_ascii=False))
        for section in py:
            self.assertEqual(len(js[section]), len(py[section]), section)
            for i, (a, b) in enumerate(zip(js[section], py[section])):
                with self.subTest(section=section, i=i):
                    self.assertEqual(a, b, json.dumps(inp[section][i], ensure_ascii=False))


if __name__ == "__main__":
    unittest.main()
