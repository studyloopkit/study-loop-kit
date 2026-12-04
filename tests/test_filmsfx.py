"""Study Loop Kit - the film's question beats and quiet sound effects, Python side (tools/slk_film.py quiz_plan,
tools/slk_sfx.py, `slk.py video --mix`). Parity with app/core/filmstage.js (SLK.film.quizPlan) and
app/core/filmsfx.js (SLK.filmSfx.cues, synth) on tests/fixtures/filmsfx/*.json: node computes the JS results, the
whole results are compared. Then the rules: sparse cues, levels under the voice, the mix's timeline."""
from __future__ import annotations

import array
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_film as F  # noqa: E402
import slk_filmkit as FK  # noqa: E402
import slk_sfx as SX  # noqa: E402
import slk_voice as V  # noqa: E402

FIX = os.path.join(ROOT, "tests", "fixtures", "filmsfx")

NODE = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const ROOT = process.argv[1], FIX = path.join(ROOT, "tests", "fixtures", "filmsfx");
const ctx = vm.createContext({});
for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js", "filmstage.js", "filmscene.js", "filmsfx.js"])
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "filmkit.js"), "utf8"), ctx);
const S = ctx.SLK, out = { cases: {}, synth: {} };
for (const f of fs.readdirSync(FIX).filter((x) => x.endsWith(".json")).sort()) {
  const c = JSON.parse(fs.readFileSync(path.join(FIX, f), "utf8"));
  const r = S.lesson.load(fs.readFileSync(path.join(ROOT, c.lesson), "utf8"), S.specs);
  const lesson = Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
  const plans = S.film.quizPlan(c.beats, lesson, { on: c.quiz !== false });
  const durs = c.base.map((d, i) => d + S.film.quizSeconds(plans[i]));
  out.cases[f] = { plans: plans.map((p) => p && Object.assign({ k: p.k, n: p.n, item: p.item, type: p.type, think: p.think, reveal: p.reveal }, p.mode ? { mode: p.mode } : {})),
    durations: durs, cues: S.filmSfx.cues(c.beats, lesson, durs, { plans }) };
}
for (const n of S.filmSfx.SOUNDS) { const x = S.filmSfx.synth(n); out.synth[n] = { n: x.length, s: x.filter((v, i) => i % 97 === 0).map((v) => Math.round(v * 1e6)) }; }
process.stdout.write(JSON.stringify(out));
"""


def cases():
    out = {}
    for f in sorted(os.listdir(FIX)):
        if f.endswith(".json"):
            with open(os.path.join(FIX, f), encoding="utf-8") as fh:
                out[f] = json.load(fh)
    return out


def py_case(c):
    lesson = F.load_lesson(os.path.join(ROOT, c["lesson"]))["lesson"]
    plans = F.quiz_plan(c["beats"], lesson, on=c.get("quiz") is not False)
    durs = [d + F.quiz_seconds(plans[i]) for i, d in enumerate(c["base"])]
    return {"plans": plans, "durations": durs, "cues": SX.cues(c["beats"], durs, plans, FK.registry()["effects"], lesson)}


class TestHushed(unittest.TestCase):
    def test_no_sound_under_a_recitation_or_the_adhan(self):
        c = cases()["04-hushed.json"]
        got = py_case(c)["cues"]
        beats = set(x["beat"] for x in got)
        self.assertFalse(beats & {"q", "a"}, got)
        self.assertIn("b", beats, "the question after them keeps its clicks and chime")
        self.assertTrue(SX.hushed({"id": "x", "items": [], "recitation": {"audio": "a.wav"}}))
        self.assertFalse(SX.hushed({"id": "x", "items": [], "text": "Le muezzin"}))
        self.assertTrue(SX.hushed({"id": "x", "items": [], "text": "On écoute l'adhan."}))


class TestParity(unittest.TestCase):
    def test_js_and_python_agree(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        js = json.loads(subprocess.run([node, "-e", NODE, ROOT], capture_output=True, text=True, check=True).stdout)
        for f, c in cases().items():
            py = py_case(c)
            self.assertEqual(py["plans"], js["cases"][f]["plans"], f + " plans")
            for a, b in zip(py["durations"], js["cases"][f]["durations"]):
                self.assertAlmostEqual(a, b, places=9)
            self.assertEqual(py["cues"], js["cases"][f]["cues"], f + " cues")
        for n in SX.SOUNDS:
            x = SX.synth(n)
            self.assertEqual(len(x), js["synth"][n]["n"], n)
            mine = [int(math.floor(v * 1e6 + 0.5)) for v in x[::97]]
            for a, b in zip(mine, js["synth"][n]["s"]):
                self.assertLessEqual(abs(a - b), 1, n)


class TestRules(unittest.TestCase):
    def test_question_beats(self):
        c = cases()["01-history.json"]
        plans = py_case(c)["plans"]
        self.assertEqual([p and p["type"] for p in plans], [None, None, "choice", "cloze", None, "truefalse", None, None],
                         "a question item last in the beat; a classify item is not a question beat")
        self.assertEqual(plans[3]["k"], 1, "the cloze is the beat's second part")
        off = py_case(cases()["03-quiz-off.json"])
        self.assertEqual(off["plans"], [None, None, None])
        self.assertFalse([x for x in off["cues"] if x["sound"] in ("click", "chime")])

    def test_sparse_and_quiet(self):
        for f, c in cases().items():
            r = py_case(c)
            cues, total = r["cues"], sum(r["durations"])
            # a countdown's clicks are one cue
            units = []
            for x in cues:
                if x.get("group") and any(u.get("group") == x["group"] for u in units):
                    continue
                units.append(x)
            for u in units:
                near = [v for v in units if abs(v["t"] - u["t"]) <= 5]
                self.assertLessEqual(len(near), 3, f + ": at most 3.5 cues in any 10 s")
                for v in units:
                    if v is not u:
                        self.assertGreaterEqual(abs(v["t"] - u["t"]), SX.GAP - 1e-9, f)
            self.assertLessEqual(len(units) / total, SX.DENSITY + 1e-9, f)
            for x in cues:
                self.assertLessEqual(x["gain"], SX.LEVEL, f + ": every cue at least 11 dB under the voice")
                self.assertGreaterEqual(x["gain"], -22, f)
        r = py_case(cases()["01-history.json"])
        kinds = [x["sound"] for x in r["cues"]]
        self.assertIn("chime", kinds)
        self.assertIn("click", kinds)
        self.assertEqual(kinds[0], "shimmer", "the opening title shimmers")

    def test_sounds(self):
        for n in SX.SOUNDS:
            x = SX.synth(n)
            self.assertTrue(0.05 < len(x) / SX.RATE < 1.6, n)
            self.assertLessEqual(max(abs(v) for v in x), 0.9 + 1e-9, n)
            self.assertEqual(x, SX.synth(n), n + ": the same samples every time")

    def test_mix_follows_the_film_and_sits_under_the_voice(self):
        import slk_cmd_video as VID
        tmp = tempfile.mkdtemp()
        try:
            lesson = F.load_lesson(os.path.join(ROOT, "packs/dz/3ap/history/t1-d1/lesson.json"))["lesson"]
            rate = 24000
            # a fake narration clip: 2 s of a steady tone at about -18 dBFS
            amp = int(32767 * 10 ** (-18 / 20) * math.sqrt(2))
            tone = array.array("h", [int(amp * math.sin(2 * math.pi * 220 * i / rate)) for i in range(2 * rate)])
            clip = os.path.join(tmp, "c.wav")
            with open(clip, "wb") as fh:
                fh.write(V.wav(tone, rate))
            beats = [{"id": "b1", "items": [], "text": "x"}, {"id": "b2", "items": ["a3"], "text": "y"}]
            clips = {"b2": {"dur": 2.0, "path": clip, "src": "c.wav"}}
            plans = F.quiz_plan(beats, lesson)
            secs = VID.beat_seconds(beats, clips, plans)
            self.assertAlmostEqual(secs[1], 2.0 + VID.LEAD + VID.TAIL + 5 + 2.4)
            out = os.path.join(tmp, "mix.wav")
            self.assertEqual(VID.write_mix(out, beats, clips, plans), "")
            with open(out, "rb") as fh:
                w = V.read_wav(fh.read())
            self.assertAlmostEqual(w["duration"], sum(secs), places=2)
            s = w["samples"]
            # the thinking time holds clicks only (quiet), the chime comes in the answer
            b2 = secs[0]
            think = s[int((b2 + 2.0 + VID.LEAD + VID.TAIL + 0.2) * rate):int((b2 + 2.0 + VID.LEAD + VID.TAIL + 4.9) * rate)]
            self.assertGreater(max(abs(v) for v in think), 0, "the clicks are heard")
            voice = SX.voice_level(s[int((b2 + VID.LEAD) * rate):int((b2 + VID.LEAD + 2.0) * rate)], rate)
            self.assertAlmostEqual(voice, -18, delta=1.0)
            chime = [x for x in SX.cues(beats, secs, plans, FK.registry()["effects"]) if x["sound"] == "chime"][0]
            seg = s[int(chime["t"] * rate):int((chime["t"] + 0.6) * rate)]
            loud = max(math.sqrt(sum(v * v for v in seg[k:k + 1200]) / 1200) for k in range(0, len(seg) - 1200, 600)) / 32768
            self.assertAlmostEqual(20 * math.log10(loud) - voice, -11, delta=1.5, msg="the chime sits 11 dB under the voice")
            # --no-sfx: the same timeline, silence where the sounds were
            self.assertEqual(VID.write_mix(out, beats, clips, plans, sfx=False), "")
            with open(out, "rb") as fh:
                w2 = V.read_wav(fh.read())
            self.assertEqual(len(w2["samples"]), len(s))
            self.assertEqual(max(abs(v) for v in w2["samples"][int(chime["t"] * rate):int((chime["t"] + 0.6) * rate)]), 0)
        finally:
            shutil.rmtree(tmp)


if __name__ == "__main__":
    unittest.main()
