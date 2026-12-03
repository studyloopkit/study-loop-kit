"""Stage 7 review fixes on the Python side: the film's narration mix keeps the film's timeline when the first beat has
no clip (F6); the static film pages keep a do_the_verb item's source item (F4); the token diet of the cards (F9)."""
import os
import subprocess
import sys
import tempfile
import unittest
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_cmd_video as CV  # noqa: E402
import slk_film as F  # noqa: E402
import slk_voice as V  # noqa: E402


class Mix(unittest.TestCase):
    def test_silence_before_the_first_clip_uses_the_clips_rate(self):
        with tempfile.TemporaryDirectory() as d:
            clip = os.path.join(d, "b2.wav")
            with open(clip, "wb") as fh:
                fh.write(V.wav([0] * 32000, 16000))  # 2 s at 16 kHz
            beats = [{"id": "b1", "text": "نَتَعَلَّمُ اليَوْمَ الماضِيَ وَالحاضِرَ وَالمُسْتَقْبَلَ مَعًا"},
                     {"id": "b2", "text": "كَلِمَة"}]
            clips = {"b2": {"path": clip, "dur": 2.0}}
            out = os.path.join(d, "mix.wav")
            self.assertEqual(CV.write_mix(out, beats, clips), "")
            w = wave.open(out)
            got = w.getnframes() / w.getframerate()
            want = CV.read_seconds(beats[0]["text"]) + 2.0 + CV.LEAD + CV.TAIL
            self.assertEqual(w.getframerate(), 16000)
            self.assertAlmostEqual(got, want, places=2)


class Pages(unittest.TestCase):
    def test_a_from_item_keeps_its_source(self):
        lesson = {"id": "x/1/2/3", "lang": "ar", "items": [
            {"id": "a1", "type": "choice"}, {"id": "v1", "type": "do_the_verb", "from": "a1"}, {"id": "z9", "type": "fact"}]}
        page = F.lesson_for_page(lesson, ["v1"])
        self.assertEqual(sorted(it["id"] for it in page["items"]), ["a1", "v1"])

    def test_estimate_close_to_the_film(self):
        import json
        with open(os.path.join(ROOT, "examples", "history-3ap-film", "outline.json"), encoding="utf-8") as fh:
            o = json.load(fh)
        with open(os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json"), encoding="utf-8") as fh:
            lesson = json.load(fh)
        total = F.plan(o, lesson)["total"]
        self.assertTrue(60 <= total <= 105, total)  # the timed film is about 83 s (F26)


class TokenDiet(unittest.TestCase):
    def card(self, *args):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "card"] + list(args),
                           capture_output=True, cwd=ROOT)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

    def test_card_for_history_under_8000_bytes(self):
        self.assertLess(len(self.card("--for", "packs/dz/3ap/history/t1-d1/lesson.json")), 8000)

    def test_card_index_one_short_line_per_component(self):
        out = self.card("--index").decode("utf-8")
        self.assertLess(len(out.encode("utf-8")), 3000)
        for line in out.splitlines():
            self.assertLessEqual(len(line), 160, line)


if __name__ == "__main__":
    unittest.main()
