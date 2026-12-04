"""Study Loop Kit - films in Python (tools/slk_film.py, slk.py storyboard / video / card outline) against
tests/fixtures/film/, and the same results as app/core/film.js (parity: node computes the JS results, compared case by
case, whole results). The pages are checked as files here; their buttons are checked in headless Chrome outside the
suite (plan section 9 stories)."""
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

import slk_film as F  # noqa: E402
import slk_lesson as L  # noqa: E402
import slk_voice as V  # noqa: E402
import slk_cmd_video as VID  # noqa: E402

FIX = os.path.join(ROOT, "tests", "fixtures", "film")
HISTORY = os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json")
EXAMPLE = os.path.join(ROOT, "examples", "history-3ap-film")

NODE = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const ROOT = process.argv[1], FIX = path.join(ROOT, "tests", "fixtures", "film");
const ctx = vm.createContext({});
for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js"])
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx);
const S = ctx.SLK, lessons = {};
const lessonAt = (rel) => {
  if (!rel) return null;
  if (!lessons[rel]) {
    const r = S.lesson.load(fs.readFileSync(path.join(ROOT, rel), "utf8"), S.specs);
    lessons[rel] = Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
  }
  return lessons[rel];
};
const out = {};
for (const f of fs.readdirSync(FIX).filter((x) => x.endsWith(".json")).sort()) {
  const c = JSON.parse(fs.readFileSync(path.join(FIX, f), "utf8"));
  if (c.kind === "words") { out[f] = c.cases.map((s) => S.film.words(s)); continue; }
  if (c.kind === "sentences") { out[f] = c.cases.map((s) => S.film.sentences(s)); continue; }
  if (c.kind === "gender") { out[f] = ["f", "m", null].map((g) => c.cases.map((s) => S.film.gendered(s, g))); continue; }
  const lesson = c.lesson ? lessonAt(c.lesson) : null;
  const r = c.kind === "outline" ? S.film.outline(c.input, { lesson, registry: S.specs }) : S.film.narration(c.input, { outline: c.outline });
  const res = { result: r };
  if (c.kind === "outline" && r.outline && lesson) res.plan = S.film.plan(r.outline, lesson);
  out[f] = res;
}
out.__read = ["one", "w ".repeat(22), "w ".repeat(101), "أَنا هُنا"].map((t) => S.film.readSeconds(t));
out.__minutes = [0, 4, 59, 60, 133, 600].map((n) => S.film.minutes(n, "en"));
process.stdout.write(JSON.stringify(out));
"""


def fixtures():
    for f in sorted(os.listdir(FIX)):
        if f.endswith(".json"):
            with open(os.path.join(FIX, f), encoding="utf-8") as fh:
                yield f, json.load(fh)


_LESSONS = {}


def lesson_at(rel):
    if not rel:
        return None
    if rel not in _LESSONS:
        _LESSONS[rel] = F.load_lesson(os.path.join(ROOT, rel))["lesson"]
    return _LESSONS[rel]


def py_results():
    out = {}
    reg = F.registry()
    for f, c in fixtures():
        if c["kind"] == "words":
            out[f] = [F.words(s) for s in c["cases"]]
            continue
        if c["kind"] == "sentences":
            out[f] = [F.sentences(s) for s in c["cases"]]
            continue
        if c["kind"] == "gender":
            out[f] = [[F.gendered(s, g) for s in c["cases"]] for g in ("f", "m", None)]
            continue
        lesson = lesson_at(c.get("lesson"))
        r = F.outline(c["input"], lesson=lesson, registry=reg) if c["kind"] == "outline" else F.narration(c["input"], outline=c.get("outline"))
        res = {"result": r}
        if c["kind"] == "outline" and r["outline"] and lesson:
            res["plan"] = F.plan(r["outline"], lesson)
        out[f] = res
    out["__read"] = [VID.read_seconds(t) for t in ["one", "w " * 22, "w " * 101, "أَنا هُنا"]]
    out["__minutes"] = [F.minutes(n) for n in [0, 4, 59, 60, 133, 600]]
    return out


def run_slk(*args):
    buf = io.StringIO()
    import slk
    with redirect_stdout(buf):
        code = slk.main(list(args))
    return code, buf.getvalue()


class TestFilmFixtures(unittest.TestCase):
    def test_expectations(self):
        got = py_results()
        for f, c in fixtures():
            if "expect" not in c:
                continue
            if c["kind"] == "sentences":
                self.assertEqual(got[f], c["expect"], f)
                continue
            if c["kind"] == "gender":
                self.assertEqual(got[f], [c["expect"]["f"], c["expect"]["m"], c["expect"]["n"]], f)
                continue
            r, e = got[f]["result"], c["expect"]
            with self.subTest(f):
                self.assertEqual(r["ok"], e["ok"])
                self.assertEqual(r["accepted"], e["accepted"])
                self.assertEqual([x["id"] for x in r["rejected"]], e["rejected"])
                self.assertEqual([x["rule"] for x in r["errors"]], e["errors"])
                self.assertEqual(len(r["warnings"]), e["warnings"], r["warnings"])

    def test_js_and_python_agree(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        out = subprocess.run([node, "-e", NODE, ROOT], capture_output=True, text=True, timeout=120)
        self.assertEqual(out.returncode, 0, out.stderr)
        js = json.loads(out.stdout)
        py = json.loads(json.dumps(py_results(), ensure_ascii=False))
        self.assertEqual(sorted(js), sorted(py))
        for k in py:
            with self.subTest(k):
                self.assertEqual(js[k], py[k])

    def test_estimate(self):
        lesson = lesson_at("packs/dz/3ap/history/t1-d1/lesson.json")
        self.assertEqual(F.beat_seconds({"items": []}, lesson), 7)
        a7 = [it for it in lesson["items"] if it["id"] == "a7"][0]
        nw = min(24, max(12, 10 + F.item_words(a7) // 5))
        self.assertEqual(F.beat_seconds({"items": ["a7"]}, lesson), int(nw / 2.2 + 2))
        self.assertLessEqual(F.item_words(a7), 60)
        self.assertEqual(F.minutes(133), "about 2 min 13 s")


class TestCards(unittest.TestCase):
    def test_cards_are_short_and_named(self):
        for name in ("outline", "narration"):
            code, text = run_slk("card", name)
            self.assertEqual(code, 0)
            lines = text.strip().split("\n")
            self.assertLessEqual(len(lines), 15 if name == "outline" else 11, name)  # the outline card lists the looks and effects
            self.assertTrue(lines[0].startswith("## " + name))
            self.assertIn('"kind":"%s"' % name, text)

    def test_card_with_a_component(self):
        code, text = run_slk("card", "outline", "fact")
        self.assertEqual(code, 0)
        self.assertIn("## outline", text)
        self.assertIn("## fact", text)

    def test_index_stays_short(self):
        code, text = run_slk("card", "--index")
        self.assertEqual(code, 0)
        self.assertNotIn("outline", text.split("\n")[0])


class TestStoryboardCommand(unittest.TestCase):
    def test_page_from_the_example(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "sb.html")
            code, text = run_slk("storyboard", os.path.join(EXAMPLE, "outline.json"), "-o", out)
            self.assertEqual(code, 0, text)
            self.assertIn("9 beats", text)
            with open(out, encoding="utf-8") as fh:
                page = fh.read()
            self.assertTrue(page.startswith("<!doctype html>"))
            self.assertIn('dir="rtl"', page)
            m = re.search(r"window\.SLK_FILM_PAGE = (.*?);</script>", page)
            data = json.loads(m.group(1))
            self.assertEqual(data["page"], "storyboard")
            self.assertEqual(len(data["outline"]["beats"]), 9)
            ids = set(i for b in data["outline"]["beats"] for i in b["items"])
            # plus each skill's first fact: the closing recap draws one line per skill (contract section 8.13)
            lesson = lesson_at(os.path.relpath(F.find_lesson(data["outline"]["lesson"], os.path.join(EXAMPLE, "outline.json")), ROOT))
            for sk in lesson["skills"]:
                first = [it["id"] for it in lesson["items"] if it.get("skill") == sk["id"] and it["type"] == "fact" and it.get("back")][:1]
                ids.update(first)
            self.assertEqual(sorted(it["id"] for it in data["lesson"]["items"]), sorted(ids), "only the items the film shows")
            self.assertEqual([s["id"] for s in data["lesson"]["skills"]], [s["id"] for s in lesson["skills"]])
            # only the components the film needs are inlined, and no script ends early
            for name in ("classify", "fact", "passage"):
                self.assertIn("/* components/%s/slide.js */" % name, page)
            self.assertNotIn("/* components/money/", page)
            body = page.split("<body", 1)[1]
            self.assertEqual(body.lower().count("<script"), body.lower().count("</script>"))
            # (the scene, app/core/filmscene.js, and the larger slides brought it from about 890 KB to about 975 KB)
            self.assertLess(len(page.encode("utf-8")), 1024 * 1024)

    def test_check_and_problems(self):
        with tempfile.TemporaryDirectory() as tmp:
            bad = os.path.join(tmp, "outline.json")
            with open(bad, "w", encoding="utf-8") as fh:
                json.dump({"slk": 1, "kind": "outline", "lesson": "dz/3ap/history/t1-d1",
                           "beats": [{"id": "b1", "intent": "ok", "items": ["a7"]}, {"id": "b2", "intent": "x", "items": ["zz"]}]}, fh)
            code, text = run_slk("storyboard", bad, "--check")
            self.assertEqual(code, 1)
            self.assertIn("b2 beats[1].items[0]", text)
            self.assertIn("fix:", text)
            self.assertFalse(os.path.exists(os.path.join(tmp, "storyboard.html")))
            code, text = run_slk("storyboard", bad)
            self.assertEqual(code, 1)
            self.assertTrue(os.path.exists(os.path.join(tmp, "storyboard.html")), "the ready beats are still shown")
            with open(bad, "w", encoding="utf-8") as fh:
                fh.write("not json")
            code, text = run_slk("storyboard", bad, "--lesson", HISTORY)
            self.assertEqual(code, 1)
            self.assertIn("NOT OK", text)

    def test_lesson_not_found(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "o.json")
            with open(p, "w", encoding="utf-8") as fh:
                json.dump({"slk": 1, "kind": "outline", "lesson": "xx/1/none/u9", "beats": [{"id": "b1", "intent": "t"}]}, fh)
            code, text = run_slk("storyboard", p)
            self.assertEqual(code, 1)
            self.assertIn("--lesson", text)


class TestVideoCommand(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.lesson = os.path.join(self.tmp, "lesson.json")
        shutil.copy(HISTORY, self.lesson)
        for f in ("outline.json", "narration.json"):
            shutil.copy(os.path.join(EXAMPLE, f), os.path.join(self.tmp, f))

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def clip_for(self, beat_id, seconds, rate=24000):
        with open(os.path.join(self.tmp, "narration.json"), encoding="utf-8") as fh:
            text = [b["text"] for b in json.load(fh)["beats"] if b["id"] == beat_id][0]
        key = V.clip_key(V.spoken(text, "ar"), "Kore", "ar")
        adir = os.path.join(self.tmp, "assets", "audio")
        os.makedirs(adir, exist_ok=True)
        with open(os.path.join(adir, key + ".wav"), "wb") as fh:
            fh.write(V.wav([1000 if (i // 40) % 2 else -1000 for i in range(int(seconds * rate))], rate))
        return key

    def page_data(self, path):
        with open(path, encoding="utf-8") as fh:
            page = fh.read()
        return json.loads(re.search(r"window\.SLK_FILM_PAGE = (.*?);</script>", page).group(1))

    def test_film_with_a_mocked_clip_and_the_mix(self):
        key = self.clip_for("b2", 1.5)
        mix = os.path.join(self.tmp, "mix.wav")
        code, text = run_slk("video", os.path.join(self.tmp, "outline.json"), os.path.join(self.tmp, "narration.json"),
                             "--lesson", self.lesson, "--mix", mix)
        self.assertEqual(code, 0, text)
        self.assertIn("1 with a recorded voice", text)
        data = self.page_data(os.path.join(self.tmp, "film.html"))
        self.assertEqual(data["page"], "video")
        # the host's mouth levels (tools/slk_avatars.py envelope) come with the clip: one digit per 80 ms
        self.assertRegex(data["clips"]["b2"].pop("env", ""), r"^[0-3]{18,20}$")
        # and when each word of the beat is said (tools/slk_filmsay.py, contract section 8.21): one pair per word
        say = data["clips"]["b2"].pop("say", None)
        self.assertIsInstance(say, dict)
        self.assertEqual(len(say["w"]), 2 * say["n"])
        self.assertEqual(data["clips"], {"b2": {"src": "assets/audio/%s.wav" % key, "dur": 1.5}})
        self.assertEqual([b["id"] for b in data["narration"]["beats"]], ["b%d" % i for i in range(1, 10)])
        # the mix follows the page's timing: a clip beat lasts clip + 0.9 s, the others their reading time, and a
        # question beat (a choice, true / false or cloze item last) then its thinking time and answer (F.quiz_plan)
        with open(mix, "rb") as fh:
            w = V.read_wav(fh.read())
        beats = F.film(data["outline"], data["narration"])
        plans = F.quiz_plan(beats, F.load_lesson(self.lesson)["lesson"])
        self.assertTrue(any(plans), "the film has question beats")
        want = sum(1.5 + 0.9 if b["id"] == "b2" else VID.read_seconds(b["text"]) for b in data["narration"]["beats"])
        want += sum(F.quiz_seconds(q) for q in plans)
        self.assertAlmostEqual(w["duration"], want, delta=0.01)
        with open(os.path.join(self.tmp, "film.json"), encoding="utf-8") as fh:
            film = json.load(fh)
        self.assertEqual(film["kind"], "film")
        self.assertEqual(film["outline"]["lesson"], "dz/3ap/history/t1-d1")
        self.assertNotIn("Kore", json.dumps(film), "no clip in the film file")

    def test_kept_beats_and_no_storyboard(self):
        p = os.path.join(self.tmp, "narration.json")
        with open(p, encoding="utf-8") as fh:
            n = json.load(fh)
        n["beats"] = [n["beats"][2], n["beats"][0]]  # the parent kept b3 then b1
        with open(p, "w", encoding="utf-8") as fh:
            json.dump(n, fh, ensure_ascii=False)
        code, text = run_slk("video", os.path.join(self.tmp, "outline.json"), p, "--lesson", self.lesson)
        self.assertEqual(code, 0, text)
        self.assertIn("Left out (removed on the storyboard): b2, b4", text)
        data = self.page_data(os.path.join(self.tmp, "film.html"))
        self.assertEqual([b["id"] for b in data["narration"]["beats"]], ["b3", "b1"])
        code, text = run_slk("video", os.path.join(self.tmp, "outline.json"), p, "--lesson", self.lesson, "--no-storyboard")
        self.assertEqual(code, 1)
        self.assertIn("beats without narration", text)

    def test_make_voice_dry_run_calls_nothing(self):
        self.clip_for("b1", 1.0)
        code, text = run_slk("video", os.path.join(self.tmp, "outline.json"), os.path.join(self.tmp, "narration.json"),
                             "--lesson", self.lesson, "--make-voice", "--dry-run")
        self.assertEqual(code, 0, text)
        self.assertIn("9 beats, 1 already have a clip, 8 to make (3 request(s))", text)
        self.assertFalse(os.path.exists(os.path.join(self.tmp, "film.html")))

    def test_bad_narration(self):
        p = os.path.join(self.tmp, "narration.json")
        with open(p, "w", encoding="utf-8") as fh:
            json.dump({"slk": 1, "kind": "narration", "beats": [{"id": "b77", "text": "x"}]}, fh)
        code, text = run_slk("video", os.path.join(self.tmp, "outline.json"), p, "--lesson", self.lesson)
        self.assertEqual(code, 1)
        self.assertIn("Narrate only beats of the outline", text)


class TestScriptJson(unittest.TestCase):
    def test_hostile_text_cannot_end_the_script(self):
        s = F.script_json({"t": "</script><img src=x onerror=1> &"})
        self.assertNotIn("<", s)
        self.assertNotIn(" ", s)
        self.assertEqual(json.loads(s)["t"], "</script><img src=x onerror=1> &")


if __name__ == "__main__":
    unittest.main()
