"""Study Loop Kit - read-aloud clips in Python (tools/slk_voice.py, slk.py voice) against tests/fixtures/voice/, and
the same rules as app/core/voice.js (parity: the JS results are computed by node and compared case by case).
The network is always a mock: the live check against Google is a separate script, never part of the suite."""
from __future__ import annotations

import base64
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from contextlib import redirect_stdout
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_voice as V  # noqa: E402
import slk_pack as P  # noqa: E402
import slk_cmd_voice as CMD  # noqa: E402

DIR = os.path.join(ROOT, "tests", "fixtures", "voice")
FAKE_KEY = "AIzaSyTEST-not-a-real-key-0123456789abcd"


def fx(name):
    with open(os.path.join(DIR, name), encoding="utf-8") as fh:
        return json.load(fh)


def gen(spec):
    """The signal generator of fixtures/voice/wav.json (tests/voice.test.mjs has the same one)."""
    out, x = [], 1
    for seg in spec["segments"]:
        kind, ms, a, b = seg[0], seg[1], seg[2], (seg[3] if len(seg) > 3 else 1)
        n = int(spec["rate"] * ms / 1000)
        for i in range(n):
            if kind == "tone":
                out.append((i % b) * 2 * a // b - a)
            else:
                x = (x * 75 + 74) % 65537
                out.append((x % (2 * a + 1)) - a if a else 0)
    return out


def b64(b):
    return base64.b64encode(bytes(b)).decode("ascii")


class Fixtures(unittest.TestCase):
    def test_numbers(self):
        for c in fx("numbers.json")["cases"]:
            got = V.words(c["n"], c["lang"], ordinal=bool(c.get("ordinal")), feminine=bool(c.get("feminine")),
                          year=bool(c.get("year")))
            self.assertEqual(got, c["words"], c)
        self.assertEqual(V.words(1954, "ar"), "أَلْفٌ وَتِسْعُمِائَةٍ وَأَرْبَعَةٌ وَخَمْسُونَ")

    def test_spoken(self):
        for c in fx("spoken.json")["cases"]:
            self.assertEqual(V.spoken(c["text"], c["lang"]), c["spoken"], c["text"])

    def test_lines(self):
        f = fx("lines.json")
        for c in f["cases"]:
            self.assertEqual(V.lines(c["value"], c["all"]), c["lines"], c["name"])
            if "speech" in c:
                self.assertEqual(V.speech_text(c["value"], "ar"), c["speech"], c["name"])
        self.assertEqual(V.lesson_lines(f["lesson"]["value"]), f["lesson"]["lines"])

    def test_keys_prompt_request(self):
        f = fx("keys.json")
        for c in f["keys"]:
            self.assertEqual(V.clip_key(c["spoken"], c["voice"], c["lang"]), c["key"])
        for c in f["hashes"]:
            self.assertEqual(V.hash16(c["text"]), c["hash"])
            self.assertEqual(V.hash16(c["text"].encode("utf-8")), c["hash"])
        for c in f["prompts"]:
            self.assertEqual(V.prompt(c["texts"], c["lang"]), c["prompt"])
            texts = c["texts"] if isinstance(c["texts"], list) else [c["texts"]]
            self.assertEqual(V.request(texts, "Kore", c["lang"]), c["request"])
        self.assertEqual(V.url(f["url"]["model"]), f["url"]["url"])

    def test_errors_batches(self):
        f = fx("errors.json")
        for c in f["errors"]:
            self.assertEqual(V.error_kind(c["status"], c["text"]), c["kind"], c)
            self.assertEqual(V.retry_delay(c["text"]), c["retryDelay"], c)
        for c in f["batches"]:
            got = V.batches(f["batch_lines"], c["opts"].get("batch", 5), c["opts"].get("chars", 500))
            self.assertEqual([[l["spoken"][0] for l in b] for b in got], c["sizes"])

    def test_wav(self):
        f = fx("wav.json")["wrap"]
        pcm = base64.b64decode(f["pcm_b64"])
        w = V.to_wav(pcm, "audio/L16;codec=pcm;rate=24000")
        self.assertEqual(b64(w), f["wav_b64"])
        self.assertEqual(len(w), 44 + 6)
        self.assertEqual(b64(V.to_wav(pcm, "audio/L16;rate=16000")), f["rate16_b64"])
        self.assertEqual(b64(V.to_wav(w, "audio/L16;rate=16000")), f["wav_b64"])  # never wrapped twice
        info = V.read_wav(w)
        self.assertEqual([info["rate"], info["channels"], info["bits"], list(info["samples"])],
                         [f["info"]["rate"], f["info"]["channels"], f["info"]["bits"], f["info"]["samples"]])
        full = fx("wav.json")
        self.assertEqual(b64(V.audio_of(full["response"])["bytes"]), full["response_wav_b64"])
        self.assertEqual(V.audio_of({"candidates": [{"content": {"parts": [{"text": "x"}]}}]}), full["no_audio"])

    def test_split(self):
        f = fx("wav.json")
        for c in f["split"]:
            s = f["signals"][c["signal"]]
            r = V.split(V.wav(gen(s), s["rate"]), c["n"])
            self.assertEqual(r["ok"], c["ok"], c)
            self.assertEqual(r.get("reason"), c["reason"], c)
            self.assertEqual(r["found"], c["found"], c)
            self.assertEqual(r["cuts"], c["cuts"], c)
            self.assertEqual([len(V.read_wav(p)["samples"]) for p in r["pieces"]], c["durations"], c)

    def test_clips_mapping(self):
        f = fx("clips.json")
        key = f["clips_of_with"][0]["key"]
        self.assertEqual(V.with_clips(f["lesson"], [{"key": key, "text": "أَلْفٌ", "voice": "Sulafat", "lang": "ar"},
                                                   {"key": "bad", "text": "x"}]), f["with"])
        self.assertEqual(V.without_audio(f["with"]), f["without"])
        self.assertEqual(V.clips_of(f["lying"]), f["clips_of_lying"])
        self.assertEqual(V.clips_of(f["with"]), f["clips_of_with"])
        self.assertEqual(V.without_audio({"a": 1, "assets": {"assets/x.wav": {}}}), f["without_plain"])


NODE = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const ROOT = process.argv[1];
const ctx = vm.createContext({});
for (const f of ["slk.js", "compare.js", "voice.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, "app/core", f), "utf8"), ctx);
const V = ctx.SLK.voice, out = { words: {}, spoken: [], lines: [], keys: [] };
for (const L of ["ar", "fr", "en"]) {
  const w = [], o = [], y = [];
  for (let n = 0; n <= 9999; n++) { w.push(V.words(n, L)); o.push(V.words(n, L, { ordinal: true })); y.push(V.words(n, L, { year: true })); }
  for (const n of [10000, 12345, 99999, 100000, 123456, 999999, 1000000, 1234567, 20000000, 999999999]) { w.push(V.words(n, L)); }
  out.words[L] = { w, o, y };
}
const texts = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/voice/parity_texts.json"), "utf8"));
for (const [lang, t] of texts) out.spoken.push(V.spoken(t, lang));
const lesson = JSON.parse(fs.readFileSync(path.join(ROOT, "packs/dz/3ap/history/t1-d1/lesson.json"), "utf8"));
out.lines = V.lessonLines(lesson);
out.keys = out.lines.map((l) => V.clipKey(l.spoken, "Sulafat", l.lang));
process.stdout.write(JSON.stringify(out));
"""


class Parity(unittest.TestCase):
    def test_same_results_as_javascript(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        out = subprocess.run([node, "-e", NODE, ROOT], capture_output=True, text=True, timeout=120)
        self.assertEqual(out.returncode, 0, out.stderr)
        js = json.loads(out.stdout)
        for L in ("ar", "fr", "en"):
            w = [V.words(n, L) for n in range(10000)] + [V.words(n, L) for n in (
                10000, 12345, 99999, 100000, 123456, 999999, 1000000, 1234567, 20000000, 999999999)]
            self.assertEqual(w, js["words"][L]["w"], L)
            self.assertEqual([V.words(n, L, ordinal=True) for n in range(10000)], js["words"][L]["o"], L)
            self.assertEqual([V.words(n, L, year=True) for n in range(10000)], js["words"][L]["y"], L)
        with open(os.path.join(DIR, "parity_texts.json"), encoding="utf-8") as fh:
            texts = json.load(fh)
        self.assertEqual([V.spoken(t, lang) for lang, t in texts], js["spoken"])
        with open(os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json"), encoding="utf-8") as fh:
            lesson = json.load(fh)
        self.assertEqual(V.lesson_lines(lesson), js["lines"])
        self.assertEqual([V.clip_key(l["spoken"], "Sulafat", l["lang"]) for l in V.lesson_lines(lesson)], js["keys"])


# ------------------------------------------------------------------ the queue with a mocked Google

def take(n, gap=1200, raw=False):
    segs = [["sil", 200, 40, 0]]
    for i in range(n):
        segs += [["tone", 500 + 100 * i, 9000, 31], ["sil", gap, 40, 0]]
    w = V.wav(gen({"rate": 8000, "segments": segs}), 8000)
    return w[44:] if raw else w


def ok(data, mime="audio/wav"):
    return 200, json.dumps({"candidates": [{"content": {"parts": [{"inlineData": {"mimeType": mime, "data": b64(data)}}]}}]})


DAILY = (429, '{"error":{"code":429,"message":"Quota exceeded for metric: generate_requests_per_model_per_day","status":"RESOURCE_EXHAUSTED"}}')
L3 = [{"spoken": s, "lang": "ar"} for s in ("السَّطْرُ الأَوَّل", "السَّطْرُ الثّاني", "السَّطْرُ الثّالِث")]


class Queue(unittest.TestCase):
    def run_queue(self, script, lines=L3, **kw):
        store, calls, waits = {}, [], []

        def post(url, body):
            calls.append((url, body))
            return script.pop(0) if script else (500, "no more")

        res = V.make_clips(lines, kw.pop("voice", "Sulafat"), lambda k: k in store,
                           lambda k, b, meta: store.__setitem__(k, (b, meta)) or {"ok": True}, post, waits.append, **kw)
        return res, store, calls, waits

    def test_batch_split_and_fallback(self):
        res, store, calls, _ = self.run_queue([ok(take(3))])
        self.assertEqual([res["made"], res["requests"], res["stop"]], [3, 1, None])
        self.assertTrue(calls[0][0].endswith("models/gemini-3.8-flash-tts:generateContent"))
        self.assertNotIn("systemInstruction", calls[0][1])
        res, store, calls, waits = self.run_queue([ok(take(2)), ok(take(1, raw=True), "audio/L16;rate=8000"), ok(take(1)), ok(take(1))])
        self.assertEqual([res["made"], res["requests"], res["splits"][0]["ok"]], [3, 4, False])
        for b, _meta in store.values():
            self.assertEqual(b[:4], b"RIFF")
            self.assertNotEqual(b[44:48], b"RIFF")
        self.assertEqual(waits, [21.0, 21.0, 21.0])

    def test_a_take_that_runs_on_is_recorded_again_then_never_kept(self):
        def long_take(sec):
            return V.wav(gen({"rate": 8000, "segments": [["sil", 200, 40, 0], ["tone", sec * 1000, 9000, 31],
                                                          ["sil", 1200, 40, 0]]}), 8000)
        one = [{"spoken": "السَّطْرُ الأَوَّل", "lang": "ar"}]
        self.assertTrue(V.too_long(30.0, "السَّطْرُ الأَوَّل"))
        self.assertFalse(V.too_long(11.0, " ".join(["كَلِمَة"] * 24)), "24 words in 11 s is a good take")
        self.assertTrue(V.too_long(163.0, " ".join(["كَلِمَة"] * 24)), "the review film's 163 s take")
        res, store, calls, _ = self.run_queue([ok(long_take(30)), ok(take(1))], lines=one)
        self.assertEqual((res["made"], res["requests"], res["failed"], len(store)), (1, 2, [], 1))
        self.assertEqual(len(res["too_long"]), 1)
        res, store, calls, _ = self.run_queue([ok(long_take(30)), ok(long_take(30))], lines=one)
        self.assertEqual((res["made"], res["requests"], len(res["failed"]), len(store)), (0, 2, 1, 0))

    def test_daily_chain_and_resume(self):
        lines = [{"spoken": "سَطْرٌ رَقْمُ " + V.words(i + 1, "ar"), "lang": "ar"} for i in range(30)]
        res, store, calls, _ = self.run_queue([ok(take(5)), ok(take(5)), DAILY, ok(take(2)), DAILY, DAILY], lines=lines)
        self.assertEqual(res["stop"], "daily")
        self.assertEqual(res["made"], 10)
        self.assertEqual(res["exhausted"], V.MODELS)
        self.assertEqual([c[0].split("/models/")[1].split(":")[0] for c in calls],
                         [V.MODELS[0]] * 3 + [V.MODELS[1]] * 2 + [V.MODELS[2]])

    def test_budget_counts_refused_calls(self):
        res, _, calls, _ = self.run_queue([DAILY, DAILY, ok(take(3))], max_requests=2)
        self.assertEqual([res["stop"], res["requests"], len(calls), res["made"]], ["budget", 2, 2, 0])

    def test_silent_single_line_region_and_vague_429(self):
        # F37: one line whose take is silent is not kept; F36: a region refusal stops at once; F38: a 429 that does
        # not name the day is waited out, no model is lost for the day
        silent = V.wav([0] * 16000, 8000)
        res, store, calls, _ = self.run_queue([ok(silent)], lines=L3[:1])
        self.assertEqual([res["made"], len(store), res["failed"]], [0, 0, [V.clip_key(L3[0]["spoken"], "Sulafat", "ar")]])
        res, _, calls, _ = self.run_queue([(400, '{"error":{"message":"User location is not supported for the API use.","status":"FAILED_PRECONDITION"}}')])
        self.assertEqual([res["stop"], len(calls)], ["region", 1])
        vague = (429, '{"error":{"code":429,"message":"Resource has been exhausted (e.g. check quota).","status":"RESOURCE_EXHAUSTED"}}')
        res, _, calls, _ = self.run_queue([vague, vague, vague], busy_waits=[0, 0])
        self.assertEqual([res["stop"], res["exhausted"]], ["busy", []])

    def test_errors(self):
        res, *_ = self.run_queue([(400, "API key not valid")])
        self.assertEqual(res["stop"], "key")
        res, *_ = self.run_queue([(0, "")])
        self.assertEqual(res["stop"], "offline")
        res, _, calls, waits = self.run_queue([(503, "x"), (500, "x"), (503, "x")])
        self.assertEqual([res["stop"], len(calls), waits], ["busy", 3, [30.0, 90.0]])
        res, _, _, waits = self.run_queue([(429, "PerMinute. Please retry in 12.5s."), ok(take(3))])
        self.assertEqual([res["stop"], res["made"], waits], [None, 3, [13.0]])


# ------------------------------------------------------------------ the command line

LESSON = {"slk": 1, "kind": "lesson", "id": "xx/3ap/test/voice", "version": "1.0.0", "title": "t", "lang": "ar",
          "skills": [{"id": "S1", "name": "s"}],
          "items": [{"id": "f1", "skill": "S1", "type": "fact", "front": "مَتى؟", "back": "سَنَةَ 1954"},
                    {"id": "f2", "skill": "S1", "type": "fact", "front": "أَيْن؟", "back": "في الجَزائِر"}]}


class Command(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.lesson = os.path.join(self.tmp, "lesson.json")
        with open(self.lesson, "w", encoding="utf-8") as fh:
            json.dump(LESSON, fh, ensure_ascii=False)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def cli(self, *args, env=None):
        e = dict(os.environ)
        for k in list(e):
            if k.startswith("GEMINI_API_KEY"):
                del e[k]
        e.update(env or {})
        return subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "voice"] + list(args),
                              capture_output=True, text=True, env=e, timeout=120)

    def test_dry_run_costs_and_no_key_needed(self):
        r = self.cli(self.lesson, "--dry-run")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("4 lines to read aloud, 0 already have a clip, 4 to make", r.stdout)
        self.assertIn("Cost: 1 request(s)", r.stdout)
        r = self.cli(self.lesson, "--dry-run", "--batch", "1")
        self.assertIn("Cost: 4 request(s)", r.stdout)

    def test_no_key(self):
        r = self.cli(self.lesson)
        self.assertEqual(r.returncode, 1)
        self.assertIn("no key", r.stdout)

    def test_key_never_printed_and_clips_written(self):
        env_file = os.path.join(self.tmp, ".env")
        with open(env_file, "w") as fh:
            fh.write("GEMINI_API_KEY_1=%s\n" % FAKE_KEY)
        seen = []

        def fake_poster(key):
            def post(url, body):
                seen.append(key)
                if len(seen) == 1:
                    return 400, "API key not valid: %s" % key  # a service that echoes the key
                return ok(take(4))
            return post

        args = CMD.argparse.Namespace(lesson=self.lesson, dry_run=False, env=env_file, model=None, voice="Sulafat",
                                      batch=5, max_requests=None, gap=0.0, components=None)
        buf = io.StringIO()
        with mock.patch.object(CMD, "poster", fake_poster), redirect_stdout(buf):
            code = CMD.run(args)
        self.assertEqual(code, 1)
        self.assertIn("key was refused", buf.getvalue())
        self.assertNotIn(FAKE_KEY, buf.getvalue())
        self.assertEqual(seen, [FAKE_KEY])
        buf = io.StringIO()
        with mock.patch.object(CMD, "poster", fake_poster), redirect_stdout(buf):
            code = CMD.run(args)
        self.assertEqual(code, 0, buf.getvalue())
        self.assertIn("4 of 4 ready.", buf.getvalue())
        self.assertNotIn(FAKE_KEY, buf.getvalue())
        adir = os.path.join(self.tmp, "assets", "audio")
        self.assertEqual(len([f for f in os.listdir(adir) if f.endswith(".wav")]), 4)
        # F3: a clip that exists is never asked again
        buf = io.StringIO()
        with mock.patch.object(CMD, "poster", fake_poster), redirect_stdout(buf):
            CMD.run(args)
        self.assertEqual(len(seen), 2)
        self.assertIn("4 already have a clip, 0 to make", buf.getvalue())
        # pack: without audio a few KB and no mapping; with audio the clips and their mapping
        out1 = os.path.join(self.tmp, "a.slkpack")
        out2 = os.path.join(self.tmp, "b.slkpack")
        r1 = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "pack", self.lesson, "-o", out1], capture_output=True, text=True)
        r2 = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "pack", self.lesson, "-o", out2, "--with-audio"],
                            capture_output=True, text=True)
        self.assertEqual((r1.returncode, r2.returncode), (0, 0), r1.stdout + r2.stdout)
        with zipfile.ZipFile(out1) as z:
            self.assertEqual(z.namelist(), ["lesson.json"])
            self.assertNotIn("assets", json.loads(z.read("lesson.json")))
        self.assertLess(os.path.getsize(out1), 4000)
        with zipfile.ZipFile(out2) as z:
            names = z.namelist()
            les = json.loads(z.read("lesson.json"))
        self.assertEqual(len([n for n in names if n.startswith("assets/audio/")]), 4)
        self.assertEqual(sorted(c["path"] for c in V.clips_of(les)), sorted(n for n in names if n.startswith("assets/")))
        chk = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "pack", "check", out2], capture_output=True, text=True)
        self.assertEqual(chk.returncode, 0, chk.stdout)

    def test_links_never_carry_sound(self):
        les = V.with_clips(LESSON, [{"key": V.clip_key("x", "Kore", "ar"), "text": "x", "voice": "Kore", "lang": "ar"}])
        r = P.link(les, "https://x.example/app/")
        self.assertTrue(r["ok"])
        self.assertNotIn("assets", json.loads(P.parse_hash(r["hash"])["text"]))
        m = P.make(les, {}, None)
        with zipfile.ZipFile(io.BytesIO(m["bytes"])) as z:
            self.assertNotIn("assets", json.loads(z.read("lesson.json")))


class Network(unittest.TestCase):
    """A dropped name lookup or connection is tried twice more before the line goes to the device voice."""

    def calls(self, outcomes):
        import urllib.error
        seen = []

        class Resp:
            status = 200

            def read(self):
                return b'{"ok": 1}'

            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

        def urlopen(req, timeout=None):
            seen.append(timeout)
            o = outcomes[len(seen) - 1]
            if o == "drop":
                raise urllib.error.URLError(OSError(8, "nodename nor servname provided"))
            return Resp()
        with mock.patch.object(CMD.urllib.request, "urlopen", urlopen), mock.patch.object(CMD.time, "sleep", lambda s: None):
            got = CMD.poster(FAKE_KEY)("https://example.invalid/x", {})
        return got, len(seen)

    def test_a_dropped_lookup_is_tried_again(self):
        self.assertEqual(self.calls(["drop", "ok"]), ((200, '{"ok": 1}'), 2))

    def test_three_drops_mean_no_connection(self):
        self.assertEqual(self.calls(["drop", "drop", "drop"]), ((0, ""), 3))

    def test_no_time_left_means_no_retry(self):
        import urllib.error
        n = []

        def urlopen(req, timeout=None):
            n.append(1)
            raise urllib.error.URLError("down")
        left = iter([5, 0])
        with mock.patch.object(CMD.urllib.request, "urlopen", urlopen), mock.patch.object(CMD.time, "sleep", lambda s: None):
            self.assertEqual(CMD.poster(FAKE_KEY, lambda: next(left))("https://example.invalid/x", {}), (0, ""))
        self.assertEqual(len(n), 1)


if __name__ == "__main__":
    unittest.main()
