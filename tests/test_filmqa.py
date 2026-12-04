"""The films' quality pass (contract section 8.21 "Quality pass"): slk.py film-qa's rules on a page's report (pure, no
browser), the rule table never putting a topic effect (heartbeat, walk_trail) on a beat that asks something (a match
with no question flow included), the layouts' "together" key, and, with a Chromium browser, a real film page measured
frame by frame (empty boards, empty dashed frames, small words, the caption, an answer before its moment). The Node side: tests/filmqa.test.mjs."""
import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, os.path.join(ROOT, "tests"))
import slk_cmd_film_qa as Q  # noqa: E402
import slk_filmauto as A  # noqa: E402
import slk_filmkit as FK  # noqa: E402


def sample(ink=6.0, pics=0, said=True, small=None, dashed=None, u=0.5, body=None):
    return {"content": int(ink * 10), "body": int(ink * 10) if body is None else body, "ink": ink, "pics": pics, "said": said,
            "small": small or [], "dashed": dashed or [], "u": u}


class Rules(unittest.TestCase):
    def report(self, samples, caption=None):
        return {"look": "clean", "beats": [{"beat": "b9", "samples": samples}],
                "caption": caption if caption is not None else {"px": 36, "contrast": 14.9}}

    def rules(self, rep):
        return [f["rule"] for f in Q.findings(rep)]

    def test_a_board_empty_for_a_third_of_its_narration_fails(self):
        # the recap on an empty card for the first third (a heading alone: no letters outside it)
        s = [sample(0.9, u=(i + 0.5) / 12, body=0) for i in range(4)] + [sample(5.0) for _ in range(8)]
        self.assertEqual(self.rules(self.report(s)), ["empty_board"])
        # a quarter or less passes; a picture alone is not empty; after the narration (the thinking time) is not counted
        self.assertEqual(self.rules(self.report([sample(0.9, body=0)] * 3 + [sample()] * 9)), [])
        # short statements or options are content, however little of the stage they cover (true / false, choice)
        self.assertEqual(self.rules(self.report([sample(1.2, body=14)] * 12)), [])
        nums = sample(0.8, body=2)
        nums["cards"] = 3  # three options «60», «90», «15»: cards on the board
        self.assertEqual(self.rules(self.report([nums] * 12)), [])
        self.assertEqual(self.rules(self.report([sample(0, pics=1)] * 12)), [])
        self.assertEqual(self.rules(self.report([sample()] * 6 + [sample(0, said=False)] * 6)), [])

    def test_an_empty_dashed_frame_and_small_words_fail(self):
        f = Q.findings(self.report([sample(dashed=[{"w": 560, "h": 600}])] + [sample()] * 11))
        self.assertEqual([x["rule"] for x in f], ["dashed"])
        self.assertIn("560x600", f[0]["note"])
        tiny = sample(small=[{"px": 14.2, "text": "الأقدم"}, {"px": 25, "text": "ok"}])
        f = Q.findings(self.report([tiny, tiny] + [sample()] * 10))
        self.assertEqual([x["rule"] for x in f], ["small_text"])
        self.assertIn("الأقدم", f[0]["note"])
        self.assertNotIn("ok", f[0]["note"])
        f = Q.findings(self.report([sample()] * 11 + [tiny]))
        self.assertEqual([x["rule"] for x in f], ["small_text"], "small at the end of the beat")
        # a badge caught once while it pops in (scaled near 0) is not small text
        pop = sample(small=[{"px": 1.1, "text": "📝"}])
        self.assertEqual(self.rules(self.report([sample(), pop] + [sample()] * 10)), [])

    def test_an_answer_before_its_moment_fails(self):
        def at(asking, ans, u=0.5):
            d = sample(u=u)
            d["asking"], d["ans"] = asking, ans
            return d
        # the cloze of the question flow (part 2) shows a filled gap during the thinking time
        f = Q.findings(self.report([at([1], {"1": 1}, 0.8)] + [sample()] * 11))
        self.assertEqual([x["rule"] for x in f], ["answer_leak"])
        self.assertIn("part 2", f[0]["note"])
        self.assertIn("0.80", f[0]["note"])
        # another part's answers (an earlier question past its answer step) are not a leak; nor answers after the moment
        self.assertEqual(self.rules(self.report([at([1], {"0": 3}), at([], {"1": 2})] + [sample()] * 10)), [])
        # a frame with no part marks: any answer while a part is asking
        self.assertEqual(self.rules(self.report([at([0], {"?": 1})] + [sample()] * 11)), ["answer_leak"])

    def test_the_caption_band_is_large_and_contrasted_in_every_look(self):
        self.assertEqual(self.rules(self.report([sample()] * 12, {"px": 27, "contrast": 14})), ["caption"])
        self.assertEqual(self.rules(self.report([sample()] * 12, {"px": 36, "contrast": 3.2})), ["caption"])
        self.assertEqual(self.rules(self.report([sample()] * 12, {"px": 36, "contrast": 7.5})), [])

    def test_page_of(self):
        with tempfile.TemporaryDirectory() as tmp:
            page = os.path.join(tmp, "film.html")
            with open(page, "w") as fh:
                fh.write("<!doctype html>")
            self.assertEqual(Q.page_of(tmp), page)
            self.assertEqual(Q.page_of(os.path.join(tmp, "film.json")), page)
            self.assertIsNone(Q.page_of(os.path.join(tmp, "focus.json")))


PULSE = {"slk": 1, "kind": "lesson", "id": "xx/3ap/science/pulse", "version": "1.0.0", "title": "النَّبْضُ", "lang": "ar",
         "dir": "rtl", "subject": "science", "license": "CC-BY-SA-4.0", "authors": ["tests"],
         "skills": [{"id": "S1", "name": "أَجُسُّ النَّبْضَ"}],
         "items": [
             {"id": "k1", "skill": "S1", "type": "callout", "kind": "remember", "text": "النَّبْضُ هُوَ عَدَدُ دَقّاتِ القَلْبِ في الدَّقيقَةِ."},
             {"id": "m1", "skill": "S1", "type": "match", "prompt": "أَرْبِطُ", "pairs": [["المِعْصَم", "مَكانُ جَسِّ النَّبْض"], ["الصَّدْر", "مَكانُ دَقّاتِ القَلْب"]]},
             {"id": "d1", "skill": "S1", "type": "callout", "kind": "remember", "text": "يُحَسُّ النَّبْضُ في عِدَّةِ أَماكِن."}]}


class RuleTable(unittest.TestCase):
    def test_no_topic_effect_on_a_beat_that_asks(self):
        # b2 is a match question (no question flow, so not a quiz beat) whose narration speaks of the pulse: the
        # heartbeat goes to the next beat that teaches, never to the question
        o = {"beats": [{"id": "b1", "items": []},
                       {"id": "b2", "items": ["m1"], "text": "أَرْبِطُ كُلَّ مَكانٍ: الصَّدْرُ مَكانُ دَقّاتِ القَلْبِ وَالنَّبْض."},
                       {"id": "b3", "items": ["d1"], "text": "يُحَسُّ النَّبْضُ في عِدَّةِ أَماكِنَ مِنَ الجِسْم."},
                       {"id": "b4", "items": []}]}
        A.auto_pick(o, PULSE)
        fx = {b["id"]: b.get("effect") for b in o["beats"]}
        self.assertIsNone(fx["b2"])
        self.assertEqual(fx["b3"], "heartbeat")
        # and walk_trail likewise
        o2 = {"beats": [{"id": "b1", "items": []}, {"id": "b2", "items": ["m1"], "text": "الأَرْنَبُ يَقْفِزُ؛ أَرْبِطُ."},
                        {"id": "b3", "items": []}]}
        A.auto_pick(o2, PULSE)
        self.assertIsNone(o2["beats"][1].get("effect"))

    def test_compare_only_for_a_real_comparison_a_rule_and_its_trick_stack(self):
        items = {"k1": {"id": "k1", "type": "callout", "kind": "remember", "text": "الفِعْلُ الماضي يَدُلُّ على عَمَلٍ انْتَهى."},
                 "k2": {"id": "k2", "type": "callout", "kind": "trick", "text": "حيلَةٌ: إِذا انْتَهى العَمَلُ فَالفِعْلُ ماضٍ."},
                 "f1": {"id": "f1", "type": "fact", "front": "الماضي", "back": "عَمَلٌ انْتَهى"},
                 "f2": {"id": "f2", "type": "fact", "front": "المُضارِع", "back": "عَمَلٌ يَحْدُثُ الآن"},
                 "d1": {"id": "d1", "type": "callout", "kind": "definition", "text": "الاِسْمُ كَلِمَةٌ."}}
        shape = lambda ids: A.beat_shape({"id": "b", "items": ids}, 1, 4, items, None, {}, {})[0]
        self.assertEqual(shape(["k1", "k2"]), "rules")
        self.assertEqual(shape(["f1", "f2"]), "two")
        self.assertEqual(shape(["f1", "d1"]), "two")
        self.assertEqual(shape(["k1", "f1"]), "rules")
        lesson = {"lang": "ar", "items": list(items.values()), "skills": []}
        o = {"beats": [{"id": "b1", "items": []}, {"id": "b2", "items": ["k1", "k2"]}, {"id": "b3", "items": ["f1", "f2"]}, {"id": "b4", "items": []}]}
        A.auto_layout(o, lesson)
        self.assertEqual(o["beats"][1]["layout"], "stack")
        self.assertEqual(o["beats"][2]["layout"], "compare")

    def test_the_layouts_that_keep_their_parts_together(self):
        lay = FK.registry()["layouts"]
        self.assertEqual(sorted(n for n, s in lay.items() if s.get("together")), ["compare", "side", "stack", "zoom"])
        bad = dict(lay["side"], together="yes")
        self.assertTrue(FK._schema_problems(FK.LAYOUT_SCHEMA, bad, "layout.json"))


def _browser_works() -> bool:
    import slk_chromium as C
    if not C.find() or os.environ.get("SLK_BROWSER_TESTS", "1") == "0":
        return False
    with tempfile.TemporaryDirectory() as tmp:
        page = os.path.join(tmp, "p.html")
        with open(page, "w") as fh:
            fh.write("<!doctype html><p>ok</p>")
        return C.pdf(page, os.path.join(tmp, "p.pdf"), budget_ms=1000)["ok"]


@unittest.skipUnless(_browser_works(), "no Chromium browser that prints here")
class WithBrowser(unittest.TestCase):
    def test_a_real_film_page_measured_frame_by_frame(self):
        import slk_cmd_film as CF
        from test_auto_pack import unit_with
        with tempfile.TemporaryDirectory() as tmp:
            unit = unit_with(tmp)
            with redirect_stdout(io.StringIO()):
                CF.build(os.path.join(unit, "film-script.json"), voice=False)
            r = Q.run_qa(unit, 6)
            self.assertEqual(r["note"], "")
            self.assertEqual(r["beats"], 4)
            rep = r["report"]
            self.assertEqual(rep["caption"]["px"], 39)  # the pill on the stage: 26 px on the 1280 stage
            self.assertTrue(rep["caption"]["stage"])
            self.assertGreaterEqual(rep["caption"]["contrast"], 7)
            for row in rep["beats"]:
                self.assertEqual(len(row["samples"]), 6)
                for s in row["samples"]:
                    self.assertEqual(s["dashed"], [], row["beat"])
                    self.assertGreater(s["scale"], 1.3)  # drawn as the 1080p export draws it
            self.assertEqual(r["findings"], [], json.dumps(r["findings"], ensure_ascii=False))
            self.assertTrue(r["ok"])


if __name__ == "__main__":
    unittest.main()
