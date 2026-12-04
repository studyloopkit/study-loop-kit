"""The films' hosts (film/avatars/<name>/, tools/slk_avatars.py, contract section 8.18): the folder contract and its
checks (schema, pictures, sizes, transparency, unsafe SVG), who hosts a film (tests/fixtures/avatars/pick.json, the
same answers as app/core/filmhost.js), the mouth levels from a voice clip, the starter folder `slk.py avatar new`
writes (it passes the checks and draws in Node), the film page carrying only its host, `card avatars`."""
from __future__ import annotations

import array
import io
import json
import math
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib
from contextlib import redirect_stdout

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)

import slk_avatars as AV  # noqa: E402
import slk_film as F  # noqa: E402
import slk_filmkit as FK  # noqa: E402

FIX = os.path.join(ROOT, "tests", "fixtures", "avatars")
HISTORY = os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json")


def run_slk(*args):
    buf = io.StringIO()
    import slk
    with redirect_stdout(buf):
        try:
            code = slk.main(list(args))
        except SystemExit as exc:
            code = exc.code
    return code, buf.getvalue()


def png(w, h, alpha=True):
    """A tiny valid PNG (one colour) with or without an alpha channel."""
    ctype, bpp = (6, 4) if alpha else (2, 3)
    raw = b"".join(b"\x00" + b"\x80" * (w * bpp) for _ in range(h))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, ctype, 0, 0, 0)) +
            chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


class TestFolders(unittest.TestCase):
    def test_every_avatar_is_fine_and_bundled(self):
        self.assertEqual(AV.problems(), [])
        reg = AV.registry()
        self.assertIn(AV.DEFAULT, reg)
        self.assertEqual(FK.registry()["avatars"], reg)
        text, probs = FK.bundle_text()
        self.assertEqual(probs, [])
        for name in reg:
            self.assertIn("SLK.filmkit.avatars[\"%s\"]" % name, text)
        self.assertIn(" * Avatars: finch@", text)

    def test_the_default_avatar_is_drawn_in_code_and_light(self):
        spec = AV.registry()[AV.DEFAULT]
        total = 0
        for pose, k, rel in AV.frames(spec):
            self.assertTrue(rel.endswith(".svg"), rel)
            with open(os.path.join(AV.AV_DIR, AV.DEFAULT, rel), encoding="utf-8") as fh:
                text = fh.read()
            self.assertEqual(AV.svg_problems(text), [])
            total += len(text.encode("utf-8"))
        self.assertLess(total, 60 * 1024)
        for pose in ("idle", "blink", "talk", "cheer", "point", "wave"):
            self.assertIn(pose, spec["poses"])
        self.assertGreaterEqual(len(spec["poses"]["talk"]), 3)

    def test_a_broken_folder_is_named(self):
        tmp = tempfile.mkdtemp()
        try:
            adir = os.path.join(tmp, "avatars")
            self.assertTrue(AV.scaffold("pebble", adir)["ok"])
            d = os.path.join(adir, "pebble")
            self.assertEqual(AV.check_module("pebble", d, AV.read_spec(d)), [])
            with open(os.path.join(d, "avatar.json"), encoding="utf-8") as fh:
                spec = json.load(fh)
            spec["name"] = "rock"
            spec["drawing"] = False
            del spec["poses"]["point"]
            spec["poses"]["talk"] = ["art/talk0.svg", "../../x.svg", "art/nope.svg"]
            spec["poses"]["cheer"] = ["art/cheer0.png", "art/cheer1.png", "art/script.svg"]
            spec["poses"]["dance"] = ["art/idle0.svg"]
            spec["licence"] = {"name": "own"}
            with open(os.path.join(d, "avatar.json"), "w", encoding="utf-8") as fh:
                json.dump(spec, fh)
            with open(os.path.join(d, "art", "cheer0.png"), "wb") as fh:
                fh.write(png(200, 240, alpha=False))
            with open(os.path.join(d, "art", "cheer1.png"), "wb") as fh:
                fh.write(png(100, 100, alpha=True))
            with open(os.path.join(d, "art", "script.svg"), "w", encoding="utf-8") as fh:
                fh.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2" onload="x()"><script>alert(1)</script>'
                         '<image href="https://e.org/a.png"/></svg>')
            text = "\n".join(AV.check_module("pebble", d, AV.read_spec(d)))
            for want in ('"name" is "rock"', "drawing: expected one of: true", "point", "licence.credit", "../../x.svg", "nope.svg: the file is missing",
                         "no transparency", "100x100 px but \"size\" says 200x240", "a <script>", "on…= event",
                         "link to another file", "pose 'dance'"):
                self.assertIn(want, text)
            # too heavy
            with open(os.path.join(d, "art", "idle0.svg"), "w", encoding="utf-8") as fh:
                fh.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2">' + "<!--" + "x" * (AV.MAX_FILE + 10) + "--></svg>")
            self.assertIn("over 200 KB a picture", "\n".join(AV.check_module("pebble", d, AV.read_spec(d))))
            # "none" and "auto" are words of the host field
            self.assertFalse(AV.scaffold("none", adir)["ok"])
            self.assertFalse(AV.scaffold("pebble", adir)["ok"], "never over a folder that exists")
            self.assertFalse(AV.scaffold("Bad-Name", adir)["ok"])
        finally:
            shutil.rmtree(tmp)

    def test_png_reader(self):
        self.assertEqual(AV.png_info(png(3, 4, True)), {"w": 3, "h": 4, "alpha": True})
        self.assertEqual(AV.png_info(png(3, 4, False))["alpha"], False)
        self.assertIsNone(AV.png_info(b"GIF89a....."))


class TestStarter(unittest.TestCase):
    def test_the_starter_passes_and_draws(self):
        """avatar new: the folder passes the checks, bundles, and its host layer draws in Node (the JS of the app)."""
        tmp = tempfile.mkdtemp()
        try:
            fdir = os.path.join(tmp, "film")
            shutil.copytree(os.path.join(ROOT, "film"), fdir)
            res = AV.scaffold("pebble", os.path.join(fdir, "avatars"))
            self.assertTrue(res["ok"], res)
            self.assertIn("art/talk2.svg", res["files"])
            text, probs = FK.bundle_text(fdir)
            self.assertEqual(probs, [])
            kit = os.path.join(tmp, "filmkit.js")
            with open(kit, "w", encoding="utf-8") as fh:
                fh.write(text)
            node = shutil.which("node")
            if not node:
                self.skipTest("node is not installed")
            js = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const ROOT = process.argv[1], KIT = process.argv[2], ctx = vm.createContext({});
for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js", "filmstage.js", "filmscene.js", "filmhost.js"])
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx);
vm.runInContext(fs.readFileSync(KIT, "utf8"), ctx);
const S = ctx.SLK, r = S.film.hostFrame("pebble", { role: "beat", s: 1.1, dur: 8, talk: [0.3, 7], env: "0123012301230123" }, { dir: "rtl", lang: "ar" });
process.stdout.write(JSON.stringify({ html: r.html, css: S.filmAvatars.pebble.css.length, pick: S.film.hostPick({ kit: "pebble" }) }));
"""
            out = json.loads(subprocess.run([node, "-e", js, ROOT, kit], capture_output=True, text=True, check=True).stdout)
            self.assertIn("av-pebble-talk-", out["html"])
            self.assertGreater(out["css"], 1000)
            self.assertEqual(out["pick"], "pebble")
        finally:
            shutil.rmtree(tmp)

    def test_the_command_refuses_a_bad_name(self):
        code, text = run_slk("avatar", "new", "Bad Name")
        self.assertEqual(code, 2)
        code, text = run_slk("avatar", "check")
        self.assertEqual(code, 0, text)
        self.assertIn("AVATARS OK", text)
        code, text = run_slk("avatar", "list")
        self.assertEqual(code, 0)
        self.assertIn("finch", text)
        self.assertIn("kit default (app/config.js filmHost): auto -> finch", text)


class TestPick(unittest.TestCase):
    def test_the_fixture(self):
        with open(os.path.join(FIX, "pick.json"), encoding="utf-8") as fh:
            cases = json.load(fh)["cases"]
        for c in cases:
            self.assertEqual(AV.pick(script=c.get("script"), device=c.get("device"), kit=c.get("kit"), lesson=c.get("lesson"),
                                     names=c.get("names")), c.get("expect"), c["about"])

    def test_js_gives_the_same_answers(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        js = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const ROOT = process.argv[1], ctx = vm.createContext({});
for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js", "filmstage.js", "filmscene.js", "filmhost.js"])
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "filmkit.js"), "utf8"), ctx);
const S = ctx.SLK, cases = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", "avatars", "pick.json"), "utf8")).cases;
const lessons = [{ id: "dz/3ap/history/x" }, { id: "dz/3ap/math/x" }, { subject: "Maths" }, { subject: "رياضيات" }, { id: "fr/ce2/francais/x" },
  { id: "x/sciences/y" }, { subject: 3 }, null, { id: "math" }, { id: "dz/islamic/quran" }];
process.stdout.write(JSON.stringify({
  picks: cases.map((c) => S.film.hostPick({ device: c.device, script: c.script, kit: c.kit, lesson: c.lesson,
    avatars: c.names ? Object.fromEntries(c.names.map((x) => [x, {}])) : undefined })),
  subjects: lessons.map((l) => S.film.subjectOf(l)) }));
"""
        out = json.loads(subprocess.run([node, "-e", js, ROOT], capture_output=True, text=True, check=True).stdout)
        with open(os.path.join(FIX, "pick.json"), encoding="utf-8") as fh:
            cases = json.load(fh)["cases"]
        self.assertEqual(out["picks"], [AV.pick(script=c.get("script"), device=c.get("device"), kit=c.get("kit"), lesson=c.get("lesson"),
                                                names=c.get("names")) for c in cases])
        lessons = [{"id": "dz/3ap/history/x"}, {"id": "dz/3ap/math/x"}, {"subject": "Maths"}, {"subject": "رياضيات"},
                   {"id": "fr/ce2/francais/x"}, {"id": "x/sciences/y"}, {"subject": 3}, None, {"id": "math"}, {"id": "dz/islamic/quran"}]
        self.assertEqual(out["subjects"], [AV.subject_of(x) for x in lessons])

    def test_kit_default(self):
        self.assertEqual(AV.kit_default(), "auto")
        tmp = tempfile.mkdtemp()
        try:
            os.makedirs(os.path.join(tmp, "app"))
            self.assertEqual(AV.kit_default(tmp), "auto")
            with open(os.path.join(tmp, "app", "config.js"), "w", encoding="utf-8") as fh:
                fh.write('SLK.config = { repo: "", pages: "", filmHost: "none" };')
            self.assertEqual(AV.kit_default(tmp), "none")
        finally:
            shutil.rmtree(tmp)


class TestVoice(unittest.TestCase):
    def test_envelope_follows_the_voice(self):
        rate = 24000
        s = array.array("h")
        for i in range(rate):  # 1 s: silence, then a loud tone, then a quiet one
            t = i / rate
            amp = 0 if t < 0.32 else 12000 if t < 0.64 else 3000
            s.append(int(amp * math.sin(2 * math.pi * 220 * t)))
        env = AV.envelope(s, rate)
        self.assertEqual(len(env), 13)
        self.assertTrue(env.startswith("0000"))
        self.assertIn("3", env[4:8])
        self.assertTrue(set(env[9:]) <= {"1", "2"}, env)
        self.assertEqual(AV.envelope(array.array("h"), rate), "")

    def test_page_clips_carry_the_levels(self):
        import slk_voice as V
        tmp = tempfile.mkdtemp()
        try:
            p = os.path.join(tmp, "a.wav")
            with open(p, "wb") as fh:
                fh.write(V.wav(array.array("h", [0] * 2400 + [9000, -9000] * 6000), 24000))
            got = AV.page_clips({"b1": {"src": "a.wav", "dur": 0.6, "path": p}, "b2": {"src": "x.wav", "dur": 1.0, "path": os.path.join(tmp, "no.wav")}})
            self.assertEqual(got["b1"]["src"], "a.wav")
            self.assertTrue(got["b1"]["env"].startswith("0"))
            self.assertIn("3", got["b1"]["env"])
            self.assertEqual(got["b2"], {"src": "x.wav", "dur": 1.0})
        finally:
            shutil.rmtree(tmp)


class TestPages(unittest.TestCase):
    def page(self, outline_extra=None, lesson_id=None):
        lesson = F.load_lesson(HISTORY)["lesson"]
        if lesson_id:
            lesson = dict(lesson, id=lesson_id)
        o = {"slk": 1, "kind": "outline", "lesson": lesson["id"], "beats": [{"id": "b1", "intent": "t", "items": []}]}
        o.update(outline_extra or {})
        data = {"outline": o, "narration": {"beats": [{"id": "b1", "text": "x"}]}, "lesson": F.lesson_for_page(lesson, []),
                "title": "t", "lang": "ar", "clips": {}}
        return F.page("video", data, "t", "ar", "rtl")

    def test_a_film_page_carries_only_its_host(self):
        self.assertIn("/* app/core/filmhost.js */", self.page())
        self.assertIn("SLK.filmkit.avatars[\"finch\"]", self.page())
        self.assertNotIn("SLK.filmkit.avatars[", self.page({"host": "none"}))
        self.assertNotIn("SLK.filmkit.avatars[", self.page(lesson_id="dz/3ap/math/u1"), "auto: no host in maths")
        self.assertIn("SLK.filmkit.avatars[\"finch\"]", self.page({"host": "finch"}, lesson_id="dz/3ap/math/u1"))

    def test_the_card(self):
        code, text = run_slk("card", "avatars")
        self.assertEqual(code, 0)
        self.assertIn("## avatars", text)
        self.assertIn("python3 slk.py avatar new <name>", text)
        self.assertIn("never a photo of a real child", text)
        code, text = run_slk("card", "effects")
        self.assertIn("card avatars", text)


if __name__ == "__main__":
    unittest.main()
