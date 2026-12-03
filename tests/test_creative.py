"""Study Loop Kit - creative film mode in Python (tools/slk_creative.py; contract section 8.11): the static scan gives
the same whole results as app/core/creative.js on tests/fixtures/creative/*.json, on the example scenes and on the
reference's examples (node computes the JS side); the estimate; reading a scene file; putting scenes into an
outline; `storyboard` and `video` on the creative example (the pages carry the sandbox code only when creative);
lessons and packs refuse scene code (`pack check`, `registry check`)."""
from __future__ import annotations

import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_creative as CR  # noqa: E402
import slk_film as F  # noqa: E402
import slk_pack as P  # noqa: E402

FIX = os.path.join(ROOT, "tests", "fixtures", "creative")
EX = os.path.join(ROOT, "examples", "history-3ap-film")
REF = os.path.join(ROOT, "skills", "study-loop", "references", "creative-film.md")

NODE = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const ROOT = process.argv[1], inputs = JSON.parse(fs.readFileSync(0, "utf8"));
const ctx = vm.createContext({});
for (const f of ["slk.js", "creative.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx);
const C = ctx.SLK.creative;
process.stdout.write(JSON.stringify({ scans: inputs.map((c) => C.scan(c)), est: [0, 1, 2, 5].map((n) => C.estimate(n)),
  forbid: C.FORBID, members: C.FORBID_MEMBER, limits: C.LIMITS, est0: C.EST }));
"""


def fixtures():
    out = []
    for name in sorted(os.listdir(FIX)):
        if name.endswith(".json"):
            with open(os.path.join(FIX, name), encoding="utf-8") as fh:
                out.append((name, json.load(fh)))
    return out


def ref_blocks():
    with open(REF, encoding="utf-8") as fh:
        md = fh.read()
    return [CR.read_scene(m) for m in re.findall(r"```html\n(.*?)```", md, re.S)]


def scene_files():
    folder = os.path.join(EX, "creative")
    out = []
    for name in sorted(os.listdir(folder)):
        if name.endswith(".html"):
            with open(os.path.join(folder, name), encoding="utf-8") as fh:
                out.append((name, CR.read_scene(fh.read())))
    return out


def run_slk(*args):
    p = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py")] + list(args), cwd=ROOT, capture_output=True,
                       text=True, timeout=300)
    return p.returncode, p.stdout + p.stderr


@unittest.skipIf(shutil.which("node") is None, "node is not installed")
class ParityTest(unittest.TestCase):
    def test_scan_same_results_as_js(self) -> None:
        inputs = [c["custom"] for _, c in fixtures()] + [s for _, s in scene_files()] + ref_blocks()
        p = subprocess.run(["node", "-e", NODE, ROOT], input=json.dumps(inputs), capture_output=True, text=True, timeout=120)
        self.assertEqual(p.returncode, 0, p.stderr)
        js = json.loads(p.stdout)
        for i, custom in enumerate(inputs):
            self.assertEqual(CR.scan(custom), js["scans"][i], "input #%d" % i)
        self.assertEqual([CR.estimate(n) for n in [0, 1, 2, 5]], js["est"])
        self.assertEqual(CR.FORBID, js["forbid"])
        self.assertEqual(CR.FORBID_MEMBER, js["members"])
        self.assertEqual(CR.LIMITS, js["limits"])
        self.assertEqual(CR.EST, js["est0"])


class ScanTest(unittest.TestCase):
    def test_fixtures(self) -> None:
        self.assertGreaterEqual(len(fixtures()), 20)
        for name, c in fixtures():
            r = CR.scan(c["custom"])
            codes = list(dict.fromkeys(p["code"] for p in r["problems"]))
            self.assertEqual({"ok": r["ok"], "codes": codes}, c["expect"], name)

    def test_examples_and_reference_pass(self) -> None:
        names = [n for n, _ in scene_files()]
        self.assertEqual(names, ["b6.html", "b7.html"])
        for name, s in scene_files():
            self.assertEqual(CR.scan(s), {"ok": True, "problems": []}, name)
            self.assertNotIn("html", s, "the scenes draw everything from t")
            self.assertIn("css", s)
        self.assertEqual(len(ref_blocks()), 2)
        for s in ref_blocks():
            self.assertTrue(CR.scan(s)["ok"])

    def test_read_scene(self) -> None:
        s = CR.read_scene("<!-- note -->\n<style>\n.a{color:red}\n</style>\n<div class=\"a\">x</div>\n"
                          "<script>\nfunction scene(t, el) { return ''; }\n</script>\n")
        self.assertEqual(s, {"js": "function scene(t, el) { return ''; }", "css": ".a{color:red}", "html": "<div class=\"a\">x</div>"})

    def test_estimate(self) -> None:
        self.assertEqual(CR.estimate(0), 0)
        self.assertEqual(CR.estimate(2), 3400)


class ResolveTest(unittest.TestCase):
    def outline(self):
        with open(os.path.join(EX, "outline-creative.json"), encoding="utf-8") as fh:
            return json.load(fh)

    def test_scenes_put_inline(self) -> None:
        r = CR.resolve(self.outline(), EX)
        beats = {b["id"]: b for b in r["outline"]["beats"]}
        self.assertEqual(sorted(r["scenes"]), ["b6", "b7"])
        for bid in ("b6", "b7"):
            self.assertEqual(beats[bid]["custom"]["scene"], bid)
            self.assertIn("function scene(t, el, api)", beats[bid]["custom"]["js"])
        self.assertTrue(all("OK" in line for line in r["lines"]), r["lines"])
        self.assertNotIn("custom", beats["b8"])

    def test_not_creative_or_missing(self) -> None:
        o = self.outline()
        del o["mode"]
        r = CR.resolve(o, EX)
        self.assertIn("no \"mode\": \"creative\"", r["lines"][0])
        self.assertFalse(r["scenes"])
        o = self.outline()
        tmp = tempfile.mkdtemp()
        try:
            r = CR.resolve(o, tmp)
            self.assertTrue(all("no creative/" in line for line in r["lines"]), r["lines"])
            os.makedirs(os.path.join(tmp, "creative"))
            with open(os.path.join(tmp, "creative", "b6.html"), "w", encoding="utf-8") as fh:
                fh.write("<script>function scene(t, el) { return fetch('http://x'); }</script>")
            r = CR.resolve(o, tmp)
            self.assertRegex(r["lines"][0], r"b6: scene creative/b6\.html NOT USED, the beat plays its slide: forbidden fetch")
            self.assertIn("network", r["lines"][0])
        finally:
            shutil.rmtree(tmp)


class CommandsTest(unittest.TestCase):
    def test_storyboard_and_video_on_the_creative_example(self) -> None:
        tmp = tempfile.mkdtemp()
        try:
            sb = os.path.join(tmp, "storyboard.html")
            code, out = run_slk("storyboard", os.path.join(EX, "outline-creative.json"), "-o", sb)
            self.assertEqual(code, 0, out)
            self.assertIn("Creative mode: 2 beat(s) with a scene by hand (b6, b7): about 3400 tokens more", out)
            self.assertIn("b6: scene creative/b6.html OK", out)
            film = os.path.join(tmp, "film.html")
            code, out = run_slk("video", os.path.join(EX, "outline-creative.json"), os.path.join(EX, "narration.json"), "-o", film)
            self.assertEqual(code, 0, out)
            for page in (sb, film):
                with open(page, encoding="utf-8") as fh:
                    html = fh.read()
                self.assertIn("/* app/core/creative.js */", html)
                self.assertIn("/* app/ui/creative.js */", html)
                self.assertLess(html.index("/* app/ui/creative.js */"), html.index("/* app/ui/film.js */"))
                self.assertIn("function scene(t, el, api)", html)
            with open(os.path.join(tmp, "film.json"), encoding="utf-8") as fh:
                fj = json.load(fh)
            self.assertEqual(fj["outline"]["mode"], "creative")
            self.assertIn("js", [b for b in fj["outline"]["beats"] if b["id"] == "b7"][0]["custom"])
            # the plain example: no creative code in its pages
            code, out = run_slk("video", os.path.join(EX, "outline.json"), os.path.join(EX, "narration.json"), "-o", os.path.join(tmp, "plain.html"))
            self.assertEqual(code, 0, out)
            with open(os.path.join(tmp, "plain.html"), encoding="utf-8") as fh:
                self.assertNotIn("app/core/creative.js", fh.read())
        finally:
            shutil.rmtree(tmp)

    def test_committed_creative_pages_are_current(self) -> None:
        # examples/history-3ap-film/{storyboard,film}-creative.html are the demo: rebuilt with the code they show
        for page in ("storyboard-creative.html", "film-creative.html"):
            with open(os.path.join(EX, page), encoding="utf-8") as fh:
                html = fh.read()
            for rel in ("app/core/creative.js", "app/ui/creative.js"):
                with open(os.path.join(ROOT, rel), encoding="utf-8") as fh:
                    self.assertIn(F._safe_script(fh.read()), html, "%s: %s changed; run slk.py storyboard / video again" % (page, rel))

    def test_card_names_creative_mode(self) -> None:
        card = F._with_kit(F.OUTLINE_CARD)
        self.assertIn("mode \"creative\"", card)
        self.assertIn("references/creative-film.md", card)
        self.assertLessEqual(len(card.splitlines()), 15)


class PackRefusalTest(unittest.TestCase):
    LESSON = {"slk": 1, "kind": "lesson", "id": "xx/1/test/u1", "version": "1.0.0", "title": "Test", "lang": "en",
              "skills": [{"id": "S1", "name": "Past"}],
              "items": [{"id": "a1", "skill": "S1", "type": "cloze", "text": "Yesterday {was} Monday."}]}

    def test_pack_check_refuses_scene_code(self) -> None:
        import slk_lesson as L
        reg = L.load_registry(os.path.join(ROOT, "components"))
        bad = json.loads(json.dumps(self.LESSON))
        bad["items"][0]["custom"] = {"js": "function scene(t, el) { return ''; }"}
        r = P.check(bad, [], reg, {})
        self.assertFalse(r["ok"])
        self.assertIn(("scene_code", "items[0].custom"), [(e["code"], e["path"]) for e in r["errors"]])
        self.assertTrue(P.check(self.LESSON, [], reg, {})["ok"])
        tmp = tempfile.mkdtemp()
        try:
            f = os.path.join(tmp, "lesson.json")
            with open(f, "w", encoding="utf-8") as fh:
                json.dump(bad, fh)
            code, out = run_slk("pack", "check", f)
            self.assertNotEqual(code, 0)
            self.assertIn("scene code", out)
        finally:
            shutil.rmtree(tmp)

    def test_registry_refuses_a_scene_file_under_packs(self) -> None:
        import slk_registry as R
        tmp = tempfile.mkdtemp()
        try:
            d = os.path.join(tmp, "packs", "dz", "3ap", "history", "u1")
            os.makedirs(os.path.join(d, "creative"))
            with open(os.path.join(d, "lesson.json"), "w", encoding="utf-8") as fh:
                json.dump(self.LESSON, fh)
            for rel in ("creative/b6.html", "scene.js"):
                with open(os.path.join(d, rel), "w", encoding="utf-8") as fh:
                    fh.write("<script>function scene(t){}</script>")
            good, probs = R.find_packs(tmp)
            self.assertEqual(good, ["dz/3ap/history/u1/lesson.json"])
            self.assertEqual(sorted(p["where"] for p in probs if p["code"] == "not_allowed"),
                             ["packs/dz/3ap/history/u1/creative/b6.html", "packs/dz/3ap/history/u1/scene.js"])
        finally:
            shutil.rmtree(tmp)


class DocsTest(unittest.TestCase):
    def test_reference_and_router(self) -> None:
        with open(os.path.join(ROOT, "skills", "study-loop", "SKILL.md"), encoding="utf-8") as fh:
            self.assertIn("references/creative-film.md", fh.read())
        with open(REF, encoding="utf-8") as fh:
            ref = fh.read()
        for needed in ("function scene(t, el, api)", "allow-scripts", "api.rng", "film/effects/<name>/", "pull request",
                       "pack check", "creative/<beat id>.html"):
            self.assertIn(needed, ref)
        with open(os.path.join(ROOT, "docs", "ARCHITECTURE.md"), encoding="utf-8") as fh:
            self.assertIn("8.11", fh.read())


if __name__ == "__main__":
    unittest.main()
