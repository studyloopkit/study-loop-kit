"""Word-timed films and layouts (contract section 8.21): the moments of a recorded clip's words from its pauses
(tools/slk_filmsay.py, a synthetic WAV with known pauses), the estimate's parity with app/core/filmsay.js
(tests/fixtures/filmsay/), the rule table of layouts (tools/slk_filmauto.py auto_layout: the shape of each beat, never
the same layout twice in a row, a named one kept), the "layout" key of a script in both readers, the page's clips
with their word moments, and film-check on a film with layouts. Scratch kits in temporary folders; no browser."""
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
sys.path.insert(0, os.path.join(ROOT, "tests"))
import slk_avatars as AV  # noqa: E402
import slk_cmd_film as CF  # noqa: E402
import slk_cmd_film_check as FC  # noqa: E402
import slk_film as F  # noqa: E402
import slk_filmauto as A  # noqa: E402
import slk_filmkit as FK  # noqa: E402
import slk_filmsay as SAY  # noqa: E402
import slk_voice as V  # noqa: E402
from test_teach import PULSE, png  # noqa: E402

RATE = 24000


def speech(segments, total, rate=RATE, seed=7):
    """A synthetic voice: a buzzing vowel-like tone (with a syllable rhythm) in each (start, end) segment, faint noise
    elsewhere -> int16 samples"""
    out = array.array("h", [0] * int(total * rate))
    x = seed
    for i in range(len(out)):
        x = (x * 1103515245 + 12345) & 0x7FFFFFFF
        out[i] = (x % 61) - 30  # a quiet room
    for a, b in segments:
        for i in range(int(a * rate), min(len(out), int(b * rate))):
            t = i / rate
            syl = 0.55 + 0.45 * math.sin(2 * math.pi * 4.5 * t) ** 2  # syllables: the level breathes, never silent
            v = 0.6 * math.sin(2 * math.pi * 180 * t) + 0.3 * math.sin(2 * math.pi * 360 * t) + 0.1 * math.sin(2 * math.pi * 720 * t)
            out[i] = int(9000 * syl * v)
    return out


class Moments(unittest.TestCase):
    def test_phrases_start_where_the_voice_starts_again(self):
        # three phrases with pauses after "واحِدَة." (0.7 s) and "حِيلَتي:" (0.5 s); a breath (0.15 s) inside the last
        text = "نَبْضُ القَلْبِ عَدَدُ دَقّاتِهِ في دَقيقَةٍ واحِدَة. حِيلَتي: أَعُدُّ الدَّقّاتِ في ثَلاثينَ ثانِيَة، ثُمَّ أَضْرِبُ في اثْنَيْن."
        segs = [(0.2, 3.1), (3.8, 4.5), (5.0, 7.4), (7.55, 8.3), (8.6, 10.2)]
        r = SAY.analyse(speech(segs, 10.6), RATE, text)
        ws = SAY.tokens(text)
        self.assertEqual(r["n"], len(ws))
        self.assertEqual(r["how"], "pauses")
        self.assertEqual(len(r["w"]), 2 * len(ws))
        start = lambda word: r["w"][2 * ws.index(word)]  # noqa: E731
        self.assertAlmostEqual(start("نَبْضُ"), 0.2, delta=0.05)
        self.assertAlmostEqual(start("حِيلَتي:"), 3.8, delta=0.05, msg="the sentence after the long pause")
        self.assertAlmostEqual(start("أَعُدُّ"), 5.0, delta=0.05, msg="the phrase after the colon's pause")
        self.assertAlmostEqual(start("ثُمَّ"), 8.6, delta=0.05, msg="the phrase after the comma's pause")
        # words never run backwards, and never into a pause they do not span
        starts = r["w"][0::2]
        self.assertEqual(starts, sorted(starts))
        self.assertTrue(all(not (3.15 < s < 3.75) for s in starts), starts)

    def test_no_pause_found_spreads_by_letters(self):
        text = "one two three, four five."
        r = SAY.analyse(speech([(0.3, 2.3)], 2.6), RATE, text)
        self.assertEqual(r["how"], "letters")
        self.assertAlmostEqual(r["w"][0], 0.3, delta=0.05)
        self.assertAlmostEqual(r["w"][-1], 2.3, delta=0.05)
        # a silent clip: the estimate over the whole clip
        silent = SAY.analyse(array.array("h", [0] * RATE), RATE, text)
        self.assertEqual(silent["how"], "letters")
        self.assertEqual(SAY.analyse(speech([(0.1, 0.5)], 1), RATE, "")["n"], 0)

    def test_a_wav_file_and_the_page_clips(self):
        tmp = tempfile.mkdtemp(prefix="slk-say-")
        self.addCleanup(shutil.rmtree, tmp, True)
        p = os.path.join(tmp, "c.wav")
        with open(p, "wb") as fh:
            fh.write(V.wav(speech([(0.2, 1.4), (2.0, 3.0)], 3.3), RATE))
        text = "Le temps passe. Il revient."
        say = SAY.clip_say(p, text)
        self.assertEqual(say["how"], "pauses")
        self.assertAlmostEqual(say["w"][6], 2.0, delta=0.05, msg="«Il» after the pause")
        clips = AV.page_clips({"b1": {"src": "c.wav", "dur": 3.3, "path": p}}, {"b1": text})
        self.assertEqual(clips["b1"]["say"], say)
        self.assertIn("env", clips["b1"])
        # a recitation (a credit) gets no word map; without texts, none
        self.assertNotIn("say", AV.page_clips({"b1": {"src": "c.wav", "dur": 3.3, "path": p, "credit": "x"}}, {"b1": text})["b1"])
        self.assertNotIn("say", AV.page_clips({"b1": {"src": "c.wav", "dur": 3.3, "path": p}})["b1"])
        self.assertIsNone(SAY.clip_say(os.path.join(tmp, "none.wav"), text))

    def test_the_estimate_agrees_with_the_page(self):
        with open(os.path.join(ROOT, "tests", "fixtures", "filmsay", "estimate.json"), encoding="utf-8") as fh:
            fx = json.load(fh)
        for c in fx["cases"]:
            toks = SAY.tokens(c["text"])
            self.assertEqual(toks, c["expect"]["tokens"], c["about"])
            self.assertEqual([SAY.weight(w) for w in toks], c["expect"]["weights"], c["about"])
            self.assertEqual([list(x) for x in SAY.breaks(toks)], c["expect"]["breaks"], c["about"])
            self.assertEqual(SAY.estimate(c["text"], c["start"], c["length"]), c["expect"]["map"], c["about"])
        # the page counts words the same way: node gives the same tokens and map (app/core/filmsay.js)
        js = ("const vm=require('vm'),fs=require('fs');const c=vm.createContext({});"
              "for(const f of ['slk.js','kit.js','film.js','filmsay.js'])vm.runInContext(fs.readFileSync('app/core/'+f,'utf8'),c);"
              "const S=c.SLK;const fx=JSON.parse(fs.readFileSync('tests/fixtures/filmsay/estimate.json','utf8'));"
              "process.stdout.write(JSON.stringify(fx.cases.map(x=>S.film.sayEstimate(x.text,x.start,x.length))));")
        out = subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertEqual(json.loads(out.stdout), [c["expect"]["map"] for c in fx["cases"]])


MEDIA = {"image": "sources/p19.png", "crop": [10, 10, 60, 40], "alt": "جَسُّ النَّبْضِ", "size": [120, 160]}
WIDE = dict(MEDIA, crop=[5, 70, 90, 10])


def outline(beats, **kw):
    o = {"slk": 1, "kind": "outline", "lesson": PULSE["id"], "beats": [dict({"intent": "x"}, **b) for b in beats]}
    o.update(kw)
    return o


class Layouts(unittest.TestCase):
    def pick(self, beats, **kw):
        o = outline(beats, **kw)
        A.auto_layout(o, PULSE)
        return [b.get("layout") for b in o["beats"]]

    def test_every_layout_module_is_fine_and_listed(self):
        reg = FK.registry()["layouts"]
        self.assertTrue({"card", "desk", "bleed", "side", "zoom", "compare", "word", "stack"} <= set(reg))
        self.assertEqual([p for p in FK.problems() if "layouts" in p], [])
        for name, spec in reg.items():
            self.assertTrue(set(spec["fits"]) <= set(FK.SHAPES), name)

    def test_shapes_pick_their_layouts(self):
        got = self.pick([{"id": "b1", "items": []},                                       # title
                         {"id": "b2", "items": ["k1", "k2"], "media": MEDIA},             # a picture and its rule
                         {"id": "b3", "items": ["t1"]},                                   # a question
                         {"id": "b4", "items": ["k1", "t1"], "media": MEDIA},             # a picture, rule and question
                         {"id": "b5", "items": ["k1", "k2"]},                             # a rule and its trick: stacked
                         {"id": "b6", "items": ["k3"]},                                   # one rule alone
                         {"id": "b7", "items": ["c1"]},                                   # a question
                         {"id": "b8", "items": []}])                                      # the recap
        self.assertEqual(got, ["word", "bleed", "desk", "side", "stack", "word", "card", "desk"])

    def test_never_the_same_layout_twice_in_a_row(self):
        beats = [{"id": "b1", "items": []}] + [{"id": "b%d" % i, "items": [["t1"], ["c1"], ["k1", "k2"], ["k3"]][i % 4],
                                                "media": MEDIA if i % 3 == 0 else None} for i in range(2, 14)] + [{"id": "b14", "items": []}]
        for b in beats:
            if b.get("media") is None:
                b.pop("media", None)
        got = self.pick(beats)
        self.assertTrue(all(got), got)
        self.assertTrue(all(a != b for a, b in zip(got, got[1:])), got)
        # questions in a row alternate the card and the desk
        q = self.pick([{"id": "b%d" % i, "items": ["c1"]} for i in range(1, 6)])
        self.assertEqual(q, ["desk", "card", "desk", "card", "desk"])
        # picture beats in a row rotate (each layout costs more once used)
        p = self.pick([{"id": "b%d" % i, "items": ["k1"], "media": MEDIA} for i in range(1, 5)])
        self.assertEqual(len(set(p[:3])), 3, p)
        self.assertTrue(all(a != b for a, b in zip(p, p[1:])), p)

    def test_needs_crop_dark_look_named_and_effects(self):
        # no crop or no size: never the layouts that need the page around the picture
        nc = self.pick([{"id": "b1", "items": ["k1"], "media": {"image": "sources/p19.png"}}])
        self.assertEqual(nc, ["side"])
        # a wide picture is fine for the side layout (across the top)
        self.assertEqual(self.pick([{"id": "b1", "items": ["k1", "t1"], "media": WIDE}]), ["side"])
        # a dark look (chalkboard) never gets the desk's paper sheet
        self.assertNotIn("desk", self.pick([{"id": "b%d" % i, "items": ["c1"]} for i in range(1, 4)], style="chalkboard"))
        # a named layout stays, and the next beat avoids it
        self.assertEqual(self.pick([{"id": "b1", "items": ["c1"], "layout": "desk"}, {"id": "b2", "items": ["c1"]}]), ["desk", "card"])
        # a stage effect that owns the board (a train, a spotlight) keeps the card; a banner leaves the layout
        self.assertEqual(self.pick([{"id": "b1", "items": ["k1", "k2"], "media": MEDIA, "effect": "spotlight"}]), ["card"])
        self.assertEqual(self.pick([{"id": "b1", "items": ["k1", "k2"], "media": MEDIA, "effect": "part_banner"}]), ["bleed"])
        # a hand-made scene gets none
        self.assertEqual(self.pick([{"id": "b1", "items": ["k1"], "effect": "custom"}]), [None])

    def test_the_layout_key_in_both_readers(self):
        o = outline([{"id": "b1", "items": ["k1"], "layout": " Side "}, {"id": "b2", "items": ["k1"], "layout": "nope"}])
        r = F.outline(json.dumps(o, ensure_ascii=False), lesson=PULSE, registry=F.registry())
        self.assertTrue(r["ok"])
        self.assertEqual([b.get("layout") for b in r["outline"]["beats"]], ["side", None])
        self.assertEqual([w["path"] for w in r["warnings"]], ["beats[1].layout"])
        self.assertIn("unknown layout «nope» dropped", r["warnings"][0]["note"])
        self.assertEqual(F.film(r["outline"], {"beats": [{"id": "b1", "text": "x"}]})[0]["layout"], "side")
        js = ("const vm=require('vm'),fs=require('fs');const c=vm.createContext({});"
              "for(const f of ['slk.js','schema.js','lesson.js','evidence.js','compare.js','kit.js','voice.js','film.js'])vm.runInContext(fs.readFileSync('app/core/'+f,'utf8'),c);"
              "vm.runInContext(fs.readFileSync('app/components.js','utf8'),c);vm.runInContext(fs.readFileSync('app/filmkit.js','utf8'),c);"
              "const S=c.SLK;const r=S.film.outline(JSON.parse(process.argv[1]),{lesson:JSON.parse(process.argv[2])});"
              "process.stdout.write(JSON.stringify({beats:r.outline.beats.map(b=>b.layout||null),warnings:r.warnings}));")
        out = subprocess.run(["node", "-e", js, json.dumps(o, ensure_ascii=False), json.dumps(PULSE, ensure_ascii=False)],
                             cwd=ROOT, capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertEqual(json.loads(out.stdout), {"beats": ["side", None], "warnings": r["warnings"]})


class MakeAndCheck(unittest.TestCase):
    def test_film_with_layouts_passes_film_check_and_empty_beats_still_fail(self):
        kit = tempfile.mkdtemp(prefix="slk-lay-")
        self.addCleanup(shutil.rmtree, kit, True)
        unit = os.path.join(kit, "subjects", "science", "u1")
        os.makedirs(os.path.join(unit, "sources"))
        with open(os.path.join(unit, "sources", "p19.png"), "wb") as fh:
            fh.write(png(120, 160))
        with open(os.path.join(unit, "lesson.json"), "w", encoding="utf-8") as fh:
            json.dump(PULSE, fh, ensure_ascii=False)
        beats = [{"id": "b1", "items": [], "text": "اَلْيَوْمَ نَتَعَلَّمُ النَّبْضَ."},
                 {"id": "b2", "items": ["k1", "k2"], "media": {"image": "sources/p19.png", "crop": [10, 10, 60, 40], "alt": "جَسُّ النَّبْضِ"},
                  "text": "هَلْ تَرى هذا الطِّفْل؟ يَجُسُّ نَبْضَهُ. قَلْبُهُ يَدُقُّ، وَلِعَدَدِ دَقّاتِهِ في دَقيقَةٍ اسْم: النَّبْض. وَالحيلَة؟ إِصْبَعانِ فَقَط، وَبِلُطْف."},
                 {"id": "b3", "items": ["t1"], "text": "النَّبْضُ يُجَسُّ عِنْدَ المِعْصَمِ، لا عِنْدَ الأُذُنِ."},
                 {"id": "b4", "items": ["k3", "c1"], "layout": "compare", "text": "نَعُدُّ نِصْفَ دَقيقَةٍ فَقَط، ثُمَّ نُضاعِف. 30 دَقَّةً تَصيرُ 60!"},
                 {"id": "b5", "items": [], "text": "النَّبْضُ عَدَدُ الدَّقّاتِ في الدَّقيقَة."}]
        with open(os.path.join(unit, "film-script.json"), "w", encoding="utf-8") as fh:
            json.dump({"slk": 1, "kind": "script", "lesson": PULSE["id"], "beats": beats}, fh, ensure_ascii=False)
        said = []
        r = CF.build(os.path.join(unit, "film-script.json"), voice=False, say=said.append)
        self.assertTrue(r["ok"], "\n".join(said))
        self.assertTrue(any(s.startswith("Layouts: ") for s in said), said)
        with open(os.path.join(unit, "film.json"), encoding="utf-8") as fh:
            fj = json.load(fh)
        lays = [b.get("layout") for b in fj["outline"]["beats"]]
        self.assertEqual(lays[3], "compare", "the script's own layout is kept")
        self.assertTrue(all(lays) and all(a != b for a, b in zip(lays, lays[1:])), lays)
        c = FC.run_check(unit, stills=False)
        self.assertTrue(c["ok"], c["findings"])
        self.assertFalse([f for f in c["findings"] if "layout" in f.get("note", "")], c["findings"])
        # the page carries only the layouts its beats use (and the card, every layout's fallback)
        with open(os.path.join(unit, "film.html"), encoding="utf-8") as fh:
            page = fh.read()
        for n in set(lays) | {"card"}:
            self.assertIn("/* film/layouts/%s/layout.js */" % n, page)
        # an empty beat in the middle still fails, with a layout or not
        fj["outline"]["beats"].insert(2, {"id": "bx", "intent": "x", "items": [], "layout": "word"})
        fj["narration"]["beats"].insert(2, {"id": "bx", "text": "لا شَيْءَ هُنا."})
        with open(os.path.join(unit, "film.json"), "w", encoding="utf-8") as fh:
            json.dump(fj, fh, ensure_ascii=False)
        c2 = FC.check(os.path.join(unit, "film.json"))
        self.assertIn(("bx", "empty"), [(f["beat"], f["rule"]) for f in c2["findings"]])


if __name__ == "__main__":
    unittest.main()
