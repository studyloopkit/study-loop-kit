"""The recorded narration checked against its script (tools/slk_voicecheck.py; the owner's decision `voice-check`).
The network is always a mock: transcription and the new recording go through a fake `post`."""
from __future__ import annotations

import argparse
import base64
import io
import json
import os
import shutil
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_voice as V  # noqa: E402
import slk_voicecheck as VC  # noqa: E402

FAKE_KEY = "AIzaSyTEST-not-a-real-key-0123456789abcd"


def tone(ms=600, rate=24000, amp=6000):
    import math
    n = int(rate * ms / 1000)
    return V.wav([int(amp * math.sin(i * 0.07)) for i in range(n)], rate)


def answer(texts):
    return 200, json.dumps({"candidates": [{"content": {"parts": [{"text": json.dumps(texts, ensure_ascii=False)}]}}]})


def tts_answer():
    pcm = V.read_wav(tone())["samples"].tobytes()
    return 200, json.dumps({"candidates": [{"content": {"parts": [
        {"inlineData": {"mimeType": "audio/L16;codec=pcm;rate=24000", "data": base64.b64encode(pcm).decode()}}]}}]})


def line(bid, text, lang="ar"):
    return {"id": bid, "text": text, "spoken": V.spoken(text, lang), "lang": lang}


class CompareTest(unittest.TestCase):
    def test_arabic_same_words_without_vowel_marks_is_ok(self):
        r = VC.compare("نَحْسُبُ عَدَدَ الدَّقّاتِ في 30 ثانِيَةً ثُمَّ نَضْرِبُهُ في 2.",
                       "نحسب عدد الدقات في 30 ثانية ثم نضربه في 2", "ar")
        self.assertTrue(r["ok"], r)

    def test_arabic_hamza_ta_marbuta_and_glued_words(self):
        r = VC.compare("القَلْبُ يَنْبُضُ بِاسْتِمْرارٍ وَ الأَقْدَمُ عَلى اليَمينِ.", "القلب ينبض باستمرار والاقدم علي اليمين", "ar")
        self.assertTrue(r["ok"], r)

    def test_a_wrong_number_fails(self):
        r = VC.compare("عَدَدْتُ 50 دَقَّةً في الدَّقيقَةِ.", "عددت 15 دقة في الدقيقة", "ar")
        self.assertFalse(r["ok"])
        self.assertIn("said 15 for 50", r["note"])

    def test_a_number_heard_as_words_is_ok(self):
        r = VC.compare("Il y a 30 élèves dans la classe.", "Il y a trente élèves dans la classe", "fr")
        self.assertTrue(r["ok"], r)
        r = VC.compare("There are 12 months.", "There are twelve months", "en")
        self.assertTrue(r["ok"], r)

    def test_a_number_written_in_words_heard_as_digits_is_ok(self):
        r = VC.compare("Il y a trente élèves.", "Il y a 30 élèves", "fr")
        self.assertTrue(r["ok"], r)

    def test_a_dropped_number(self):
        r = VC.compare("En 1962, l'Algérie est indépendante.", "L'Algérie est indépendante", "fr")
        self.assertFalse(r["ok"])
        self.assertIn("number not heard: 1962", r["note"])

    def test_a_dropped_content_word_fails(self):
        r = VC.compare("يُجَسُّ النَّبْضُ عِنْدَ المِعْصَمِ أَوِ العُنُقِ.", "يجس النبض عند العنق", "ar")
        self.assertFalse(r["ok"])
        self.assertIn("dropped:", r["note"])
        self.assertIn("المِعْصَمِ", r["note"])

    def test_one_dropped_function_word_is_tolerated(self):
        r = VC.compare("Je lis le texte puis je réponds.", "Je lis texte puis je réponds", "fr")
        self.assertTrue(r["ok"], r)

    def test_spelling_noise_is_tolerated(self):
        r = VC.compare("The children measure their heartbeat.", "The children measure their heart beat", "en")
        self.assertTrue(r["ok"], r)
        r = VC.compare("هذِهِ شَهادَةُ المِيلادِ.", "هذه شهادة الميلاد", "ar")
        self.assertTrue(r["ok"], r)

    def test_a_dropped_name_is_named(self):
        r = VC.compare("Nous partons de Tlemcen vers Oran.", "Nous partons de vers Oran", "fr")
        self.assertFalse(r["ok"])
        self.assertIn("name not heard: Tlemcen", r["note"])

    def test_words_added_by_the_voice_fail(self):
        r = VC.compare("Je compte mes pas.", "Style calme et clair pour enfant. Je compte mes pas", "fr")
        self.assertFalse(r["ok"])
        self.assertIn("added:", r["note"])

    def test_nothing_heard(self):
        self.assertEqual(VC.compare("نص", "", "ar")["note"], "heard nothing")

    def test_eastern_digits_in_the_transcript(self):
        r = VC.compare("عَدَدْتُ 50 دَقَّةً.", "عددت ٥٠ دقة", "ar")
        self.assertTrue(r["ok"], r)


class RequestTest(unittest.TestCase):
    def test_request_has_the_clips_inline_and_asks_for_a_list(self):
        b = VC.request([b"RIFFxxxxWAVE", b"RIFFyyyyWAVE"], "ar")
        parts = b["contents"][0]["parts"]
        self.assertIn("2 short audio clips", parts[0]["text"])
        self.assertIn("Arabic", parts[0]["text"])
        self.assertIn("digits 0-9", parts[0]["text"])
        self.assertEqual(sum(1 for p in parts if "inline_data" in p), 2)
        self.assertEqual(b["generationConfig"]["responseMimeType"], "application/json")
        self.assertNotIn("key", json.dumps(b).lower().replace("monkey", ""))

    def test_texts_of(self):
        self.assertEqual(VC.texts_of(json.loads(answer(["a", "b"])[1]), 2), ["a", "b"])
        self.assertIsNone(VC.texts_of(json.loads(answer(["a"])[1]), 2))
        fenced = {"candidates": [{"content": {"parts": [{"text": "```json\n[\"x\"]\n```"}]}}]}
        self.assertEqual(VC.texts_of(fenced, 1), ["x"])
        self.assertIsNone(VC.texts_of({}, 1))


class CheckLinesTest(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp(prefix="slk-vc-")
        self.lines = [line("b1", "عَدَدْتُ 50 دَقَّةً في الدَّقيقَةِ."), line("b2", "القَلْبُ يَنْبُضُ بِاسْتِمْرارٍ.")]
        for l in self.lines:
            with open(os.path.join(self.d, V.clip_key(l["spoken"], V.DEFAULT_VOICE, "ar") + ".wav"), "wb") as fh:
                fh.write(tone())

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def run_check(self, heard, tts=True):
        calls = {"stt": 0, "tts": 0, "urls": []}
        queue = list(heard)

        def post(url, body):
            calls["urls"].append(url)
            calls["stt"] += 1
            n = sum(1 for p in body["contents"][0]["parts"] if "inline_data" in p)
            nxt = queue.pop(0)
            if isinstance(nxt, tuple):
                return nxt
            return answer(nxt[:n])

        def tts_post(url, body):
            calls["tts"] += 1
            return tts_answer()
        slept = []
        res = VC.check_lines(self.lines, self.d, post, slept.append, tts_post=tts_post if tts else None, last_tts=None)
        return res, calls, slept

    def test_all_good_one_request_then_cached(self):
        res, calls, _ = self.run_check([["عددت 50 دقة في الدقيقة", "القلب ينبض باستمرار"]])
        self.assertEqual((res["checked"], res["ok"], calls["stt"], calls["tts"]), (2, 2, 1, 0))
        self.assertEqual(VC.report(res), ["Voice check: 2 of 2 recorded line(s) match their script."])
        res2, calls2, _ = self.run_check([])
        self.assertEqual((res2["ok"], calls2["stt"]), (2, 0), "checked clips are never sent again")

    def test_a_failing_line_is_recorded_again_once_then_reported(self):
        res, calls, slept = self.run_check([["عددت 15 دقة في الدقيقة", "القلب ينبض باستمرار"], ["عددت 15 دقة في الدقيقة"],
                                            ["عددت 15 دقة في الدقيقة"]])
        self.assertEqual(calls["tts"], 1, "one new recording, after the line was heard wrong on its own too")
        self.assertEqual(calls["stt"], 3)
        self.assertEqual(res["rerecorded"], 1)
        self.assertEqual([f["id"] for f in res["failed"]], ["b1"])
        rep = VC.report(res)
        self.assertIn("1 of 2", rep[0])
        self.assertIn("voice check b1: said 15 for 50", rep[1])
        self.assertIn("kept after one new recording", rep[1])
        # the next make reports it again from the file, with no request and no new recording
        res2, calls2, _ = self.run_check([])
        self.assertEqual((calls2["stt"], calls2["tts"]), (0, 0))
        self.assertEqual([f["id"] for f in res2["failed"]], ["b1"])

    def test_a_new_recording_that_is_right_passes(self):
        res, calls, _ = self.run_check([["عددت 15 دقة في الدقيقة", "القلب ينبض باستمرار"], ["عددت 15 دقة في الدقيقة"],
                                        ["عددت 50 دقة في الدقيقة"]])
        self.assertEqual((res["ok"], res["checked"], res["failed"], calls["tts"]), (2, 2, [], 1))

    def test_a_shifted_list_never_records_a_good_clip_again(self):
        # the model answered for two clips with the lines shifted: each clip, heard alone, is right
        res, calls, _ = self.run_check([["القلب ينبض باستمرار", "عددت 50 دقة في الدقيقة"],
                                        ["عددت 50 دقة في الدقيقة"], ["القلب ينبض باستمرار"]])
        self.assertEqual((res["ok"], res["checked"], res["failed"], calls["tts"], calls["stt"]), (2, 2, [], 0, 3))
        self.assertFalse([n for n in os.listdir(self.d) if n.endswith(".prev.wav")])

    def test_quota_stops_the_checks_without_failing(self):
        day = json.dumps({"error": {"code": 429, "message": "Quota exceeded: GenerateRequestsPerDayPerProjectPerModel"}})
        res, calls, _ = self.run_check([(429, day)])
        self.assertEqual((res["stop"], res["checked"], res["unchecked"]), ("quota", 0, 2))
        self.assertIn("not checked (quota)", VC.report(res)[0])
        res2, calls2, _ = self.run_check([["عددت 50 دقة في الدقيقة", "القلب ينبض باستمرار"]])
        self.assertEqual(res2["ok"], 2, "the next make checks them")

    def test_unknown_model_moves_on(self):
        res, calls, _ = self.run_check([(404, "not found"), ["عددت 50 دقة في الدقيقة", "القلب ينبض باستمرار"]])
        self.assertEqual(res["ok"], 2)
        self.assertIn(VC.MODELS[0], calls["urls"][0])
        self.assertIn(VC.MODELS[1], calls["urls"][1])

    def test_an_overloaded_model_moves_on_after_one_wait(self):
        busy = (503, json.dumps({"error": {"code": 503, "message": "This model is currently experiencing high demand.",
                                           "status": "UNAVAILABLE"}}))
        res, calls, slept = self.run_check([busy, busy, ["عددت 50 دقة في الدقيقة", "القلب ينبض باستمرار"]])
        self.assertEqual((res["ok"], res["stop"]), (2, None))
        self.assertEqual([VC.MODELS[0], VC.MODELS[0], VC.MODELS[1]],
                         [next(m for m in VC.MODELS if m + ":" in u) for u in calls["urls"]])
        self.assertIn(20, slept, "one wait on the first model")

    def test_a_bad_answer_goes_one_clip_per_request(self):
        res, calls, _ = self.run_check([["only one"], ["عددت 50 دقة في الدقيقة"], ["القلب ينبض باستمرار"]])
        self.assertEqual((res["ok"], calls["stt"]), (2, 3))

    def test_out_of_time(self):
        def sleep(s):
            raise VC.OutOfTime()
        l3 = self.lines + [line("b3", "نَصٌّ آخَرُ هُنا.")]
        with open(os.path.join(self.d, V.clip_key(l3[2]["spoken"], V.DEFAULT_VOICE, "ar") + ".wav"), "wb") as fh:
            fh.write(tone())
        VC.BATCH, saved = 1, VC.BATCH
        try:
            res = VC.check_lines(l3, self.d, lambda u, b: answer(["عددت 50 دقة في الدقيقة"]), sleep)
        finally:
            VC.BATCH = saved
        self.assertEqual((res["stop"], res["ok"], res["unchecked"]), ("time", 1, 2))
        self.assertIn("in the time allowed", VC.report(res)[0])


class MakeVoiceTest(unittest.TestCase):
    """slk.py make / film: the checks run after the recording, with the same key, and print their lines."""

    def test_make_voice_records_then_checks(self):
        import slk_cmd_video as VID
        import slk_cmd_voice as CV
        d = tempfile.mkdtemp(prefix="slk-vc-mk-")
        try:
            env = os.path.join(d, ".env")
            with open(env, "w") as fh:
                fh.write("GEMINI_API_KEY=%s\n" % FAKE_KEY)
            lines = [line("b1", "Je compte 20 pas.", "fr")]
            seen = []

            def fake_poster(key, timeout=180):
                self.assertEqual(key, FAKE_KEY)

                def post(url, body):
                    seen.append(url.rsplit("/", 1)[-1])
                    if "tts" in url:
                        return tts_answer()
                    return answer(["Je compte 20 pas"])
                return post
            args = argparse.Namespace(dry_run=False, env=env, voice=V.DEFAULT_VOICE, max_requests=None, file_only=True,
                                      budget_s=60)
            buf = io.StringIO()
            with mock.patch.object(CV, "poster", fake_poster), mock.patch.object(VID.time, "sleep", lambda s: None), \
                    redirect_stdout(buf):
                code = VID.make_voice(args, lines, os.path.join(d, "audio"))
            out = buf.getvalue()
            self.assertEqual(code, 0, out)
            self.assertIn("Voice check: 1 of 1 recorded line(s) match their script.", out)
            self.assertNotIn(FAKE_KEY, out)
            self.assertTrue(any("tts" in u for u in seen) and any("tts" not in u for u in seen))
            # all clips there: the next run only reads checks.json (no request at all)
            seen.clear()
            buf = io.StringIO()
            with mock.patch.object(CV, "poster", fake_poster), redirect_stdout(buf):
                VID.make_voice(args, lines, os.path.join(d, "audio"))
            self.assertEqual(seen, [])
        finally:
            shutil.rmtree(d, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
