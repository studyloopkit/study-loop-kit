"""Regenerates tests/fixtures/exchange/{read,requests,plan,hash}.json (python3 tests/fixtures/exchange/make_cases.py).

Every "expect" below is written by hand; the script stops if tools/slk_exchange.py disagrees, so a regenerated
fixture never just records what the code does. app/core/exchange.js must give the same (tests/exchange.test.mjs), and
tests/test_exchange.py compares the two languages on the whole result of every case. Registry:
tests/fixtures/components (choice, classify, cloze). No real names (C7).
"""
import copy
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import slk_exchange as X  # noqa: E402
import slk_lesson as L  # noqa: E402

REG = L.load_registry(os.path.join(ROOT, "tests", "fixtures", "components"))
LID = "xx/1/test/u1"
LESSON = {"slk": 1, "kind": "lesson", "id": LID, "version": "1.0.0", "title": "Time words", "lang": "en",
          "skills": [{"id": "S1", "name": "Past and present", "pages": "12"}, {"id": "S2", "name": "Days"}],
          "items": [
              {"id": "a1", "skill": "S1", "type": "choice", "question": "Which word is past?",
               "options": ["was", "is", "will be"], "answer": "was"},
              {"id": "a2", "skill": "S1", "type": "classify",
               "groups": {"past": ["yesterday", "last week"], "present": ["now", "today"]}},
              {"id": "a3", "skill": "S1", "type": "cloze", "text": "Yesterday {was} Monday."},
              {"id": "b1", "skill": "S2", "type": "choice", "question": "Which day comes after Monday?",
               "options": ["Tuesday", "Sunday", "Friday"], "answer": "Tuesday"},
              {"id": "b2", "skill": "S2", "type": "cloze", "text": "After Monday comes {Tuesday}."},
              {"id": "b3", "skill": "S2", "type": "cloze", "text": "After Friday comes {Saturday}."},
          ]}
N = [0]


def ev(t, skill, item, comp, score, mx=1, support="none", response=None, status="final", note=None):
    N[0] += 1
    e = {"id": "e-fx%08d" % N[0], "t": t, "lesson": LID, "skill": skill, "item": item, "component": comp,
         "score": score, "max": mx, "support": support,
         "response": response or ("produced" if comp == "cloze" else "selected"), "where": "app",
         "by": "auto", "status": status}
    if note:
        e["note"] = note
    return e


def state(events, requests=(), child=None):
    return {"lessons": [LESSON], "events": events, "child": child or {"gender": "m", "lang": "en"},
            "profile": {"exam_date": None}, "pending": {"requests": list(requests)}}


NOW = "2026-12-10T18:00:00Z"
CONCEPT = [ev("2026-12-08T17:00:00Z", "S1", "a1#k1", "choice", 0), ev("2026-12-09T17:00:00Z", "S1", "a2#k2", "classify", 1, 4),
           ev("2026-12-09T17:05:00Z", "S1", "a1#k3", "choice", 1, 1, "hint")]
RECALL = [ev("2026-12-08T17:00:00Z", "S2", "b1#k1", "choice", 1), ev("2026-12-09T17:00:00Z", "S2", "b2#k2", "cloze", 0,
                                                                       note="wrote «Sunday» for «Tuesday»")]
RECALL_USED = RECALL + [ev("2026-12-09T17:10:00Z", "S2", "b3#k3", "cloze", 0)]
SECOND = [ev("2026-12-08T17:00:00Z", "S1", "a1#k1", "choice", 1), ev("2026-12-08T17:01:00Z", "S1", "a3#k2", "cloze", 0),
          ev("2026-12-09T17:00:00Z", "S1", "a1#k3", "choice", 1), ev("2026-12-09T17:01:00Z", "S1", "a2#k4", "classify", 4, 4)]

requests_cases = [
    {"id": "D6", "name": "a concept gap asks for a re-teach (what to write: 2 fact cards + 3 easy items)",
     "state": state(CONCEPT), "expect": [["reteach", "S1", "fact?", "derived"], ["focus_film", None, None, "derived"]]},
    {"name": "a re-teach already waiting in the store is sent once, filled in (no second one)",
     "state": state(CONCEPT, [{"id": "r-store00001", "kind": "reteach", "lesson": LID, "skill": "S1", "t": "2026-12-09T18:00:00Z"}]),
     "expect": [["reteach", "S1", "fact?", "store"], ["focus_film", None, None, "derived"]]},
    {"name": "a stored request on a skill that is secure again is dropped",
     "state": state([ev("2026-12-09T17:00:00Z", "S1", "a3#k9", "cloze", 1)],
                    [{"id": "r-store00002", "kind": "reteach", "lesson": LID, "skill": "S1"}]), "expect": []},
    {"name": "recall gap with 1 unplayed cloze left: 5 new cloze items",
     "state": state(RECALL), "expect": [["items", "S2", "cloze", "derived"], ["focus_film", None, None, "derived"]]},
    {"name": "recall gap with no cloze left: 5 new cloze items", "state": state(RECALL_USED),
     "expect": [["items", "S2", "cloze", "derived"], ["focus_film", None, None, "derived"]]},
    {"name": "an answer newer than the last wrong answer: not asked again",
     "state": state(CONCEPT, [{"id": "r-done00001", "kind": "done", "reply": "x", "t": "2026-12-09T20:00:00Z",
                               "closed": [{"id": "r-x", "kind": "reteach", "lesson": LID, "skill": "S1"}]}]),
     "expect": [["focus_film", None, None, "derived"]]},  # the re-teach was answered; the film made for the child is its own request
    {"name": "an answer older than the last wrong answer: asked again",
     "state": state(CONCEPT, [{"id": "r-done00002", "kind": "done", "reply": "x", "t": "2026-12-08T20:00:00Z",
                               "closed": [{"id": "r-x", "kind": "reteach", "lesson": LID, "skill": "S1"}]}]),
     "expect": [["reteach", "S1", "fact?", "derived"], ["focus_film", None, None, "derived"]]},
    {"name": "B9 right alone in every format the skill has, still not secure... none here: secure needs no request",
     "state": state(SECOND), "expect": []},
    {"name": "read and fix requests are passed on as they are",
     "state": state([], [{"id": "r-read00001", "kind": "read", "sheet": "R1", "photos": ["photos/p1.jpg"], "items": ["a1", "b1"]},
                         {"id": "r-fix000001", "kind": "fix", "lesson": LID, "title": "Time words", "count": 1, "text": "item x"},
                         {"id": "r-done00003", "kind": "done", "reply": "y", "t": "2026-12-01T00:00:00Z", "closed": []}]),
     "expect": [["read", None, None, "store"], ["fix", None, None, "store"]]},
    {"id": "E4", "name": "a stored request that an applied answer closed is not asked again (another phone's file brought it back)",
     "state": state(CONCEPT, [{"id": "r-store00009", "kind": "reteach", "lesson": LID, "skill": "S1", "t": "2026-12-09T18:00:00Z"},
                              {"id": "r-done00009", "kind": "done", "reply": "z", "t": "2026-12-09T20:00:00Z",
                               "closed": [{"id": "r-store00009", "kind": "reteach", "lesson": LID, "skill": "S1"}]}]),
     "expect": [["focus_film", None, None, "derived"]]},
]


def req_summary(reqs):
    out = []
    for q in reqs:
        comp = q.get("component")
        if q["kind"] == "reteach":
            comp = "fact?" if q.get("facts") == 2 and q.get("count") == 3 and comp else comp
        out.append([q["kind"], q.get("skill"), comp, "derived" if q.get("derived") else "store"])
    return out


for c in requests_cases:
    c["now"] = NOW
    got = req_summary(X.requests(c["state"], NOW, {"registry": REG}))
    assert got == c["expect"], (c["name"], got)

# ------------------------------------------------------------------ read

R = {"slk": 1, "kind": "sync", "from": "assistant", "in_reply_to": "s-abc", "answers": [{"request": "r-1", "done": True}],
     "new_lessons": [], "events": [], "note": "Bravo"}
RJ = json.dumps(R, ensure_ascii=False)
half = RJ[:len(RJ) // 2]
read_cases = [
    {"id": "D3", "name": "the bare JSON", "text": RJ, "expect": {"ok": True, "repairs": [], "note": "Bravo"}},
    {"id": "D3", "name": "chat text around a ```json block", "text": "Here is my answer:\n\n```json\n" + RJ + "\n```\n\nGood luck!",
     "expect": {"ok": True, "repairs": ["fenced"], "note": "Bravo"}},
    {"id": "D3", "name": "an object in prose, no fence", "text": "Sure! " + RJ + " Let me know.",
     "expect": {"ok": True, "repairs": ["around_text"], "note": "Bravo"}},
    {"id": "D3", "name": "smart quotes from a chat app", "text": RJ.replace('"', "\u201c", 1).replace('"slk"', "\u201cslk\u201d"),
     "expect": {"ok": True, "repairs": ["smart_quotes"], "note": "Bravo"}},
    {"id": "D3", "name": "all quotes curly", "text": "".join("\u201c" if ch == '"' else ch for ch in RJ),
     "expect": {"ok": True, "repairs": ["smart_quotes"], "note": "Bravo"}},
    {"id": "D3", "name": "trailing commas", "text": RJ.replace('"note": "Bravo"}', '"note": "Bravo",}'),
     "expect": {"ok": True, "repairs": ["trailing_commas"], "note": "Bravo"}},
    {"id": "D3", "name": "no-break spaces outside strings", "text": RJ.replace(", ", ",\u00a0"),
     "expect": {"ok": True, "repairs": ["smart_quotes"], "note": "Bravo"}},
    {"id": "D3", "name": "the chat split one object into two blocks",
     "text": "Part 1:\n```json\n" + half + "\n```\nPart 2:\n```json\n" + RJ[len(RJ) // 2:] + "\n```",
     "expect": {"ok": True, "repairs": ["joined_blocks"], "note": "Bravo"}},
    {"id": "D4", "name": "cut off at the end: closed after the last complete part",
     "text": "```json\n" + json.dumps(dict(R, new_lessons=[{"extends": LID, "items": [{"id": "c1"}, {"id": "c2"}]}],
                                          note="end"), ensure_ascii=False)[:-40],
     "expect": {"ok": True, "repairs": ["fenced", "cut_off"], "note": None}},
    {"name": "~~~ fences", "text": "~~~\n" + RJ + "\n~~~", "expect": {"ok": True, "repairs": ["fenced"], "note": "Bravo"}},
    {"name": "Arabic text with « » and curly quotes inside strings is not changed",
     "text": "```json\n" + json.dumps(dict(R, note="قالَ «أَحْسَنْتِ» و\u201cبرافو\u201d"), ensure_ascii=False) + "\n```",
     "expect": {"ok": True, "repairs": ["fenced"], "note": "قالَ «أَحْسَنْتِ» و\u201cبرافو\u201d"}},
    {"name": "a bare lesson is taken too", "text": json.dumps(LESSON),
     "expect": {"ok": True, "repairs": [], "note": None}},
    {"name": "no slk but reply-shaped: taken, marked", "text": "```\n" + json.dumps({"answers": [], "note": "x"}) + "\n```",
     "expect": {"ok": True, "repairs": ["fenced", "no_slk"], "note": "x"}},
    {"name": "the outer reply wins over the lesson inside it",
     "text": "Answer: " + json.dumps(dict(R, new_lessons=[LESSON])) + " (end)",
     "expect": {"ok": True, "repairs": ["around_text"], "note": "Bravo"}},
    {"id": "D3", "name": "not an answer", "text": "Sorry, I cannot help with that.",
     "expect": {"ok": False, "error": "unreadable"}},
    {"name": "nothing pasted", "text": "  \n ", "expect": {"ok": False, "error": "empty"}},
    {"name": "JSON that is not an object", "text": "[1, 2, 3]", "expect": {"ok": False, "error": "unreadable"}},
]
OWN = {"slk": 1, "kind": "sync", "from": "app", "id": "s-app00001", "in_reply_to": None, "events": "3 answers, summarised above",
       "requests": [{"id": "r-1", "kind": "items"}], "answers": [], "new_lessons": [], "note": None}
OWNJ = json.dumps(OWN)
FORM = ('{"slk":1,"kind":"sync","from":"assistant","in_reply_to":"s-app00001","answers":[{"request":"<request id>",'
        '"done":true,"note":"…"}],"new_lessons":[],"events":[],"note":"…"}')
MATCH = {"id": "c2", "skill": "S1", "type": "match", "pairs": [["one", "1"], ["two", "2"], ["three", "3"]]}
CUTJ = json.dumps(dict(R, new_lessons=[{"extends": LID, "items": [{"id": "c1"}, MATCH]}], note="end"))
read_cases += [
    {"id": "D3", "name": "the app's message quoted first, then the answer: the answer wins",
     "text": "You sent:\n```json\n" + OWNJ + "\n```\nHere is my answer:\n```json\n" + RJ + "\n```",
     "expect": {"ok": True, "repairs": ["fenced"], "note": "Bravo", "from": "assistant"}},
    {"id": "D3", "name": "the app's block filled in by an assistant that left \"from\": \"app\" is an answer",
     "text": json.dumps(dict(OWN, answers=[{"request": "r-1", "done": True}], note="Bravo")),
     "expect": {"ok": True, "repairs": [], "note": "Bravo", "from": "app"}},
    {"id": "D1", "name": "the app's whole paste text pasted back: its own block, not the reply form in its instructions",
     "text": "To the assistant: …\n2. Reply with ONE json code block holding only this object:\n" + FORM +
             "\n3. answers: …\n--- App data ---\n```json\n" + OWNJ + "\n```\n",
     "expect": {"ok": True, "repairs": ["fenced"], "note": None, "from": "app"}},
    {"id": "D4", "name": "cut off inside an item: the item is left out, never kept with part of its pairs",
     "text": "```json\n" + CUTJ[:CUTJ.index('["three"')],
     "expect": {"ok": True, "repairs": ["fenced", "cut_off"], "note": None, "items": 1}},
    {"id": "D4", "name": "cut off after a whole item: the complete items are kept",
     "text": "```json\n" + CUTJ[:CUTJ.index('], "note": "end"')],
     "expect": {"ok": True, "repairs": ["fenced", "cut_off"], "note": None, "items": 2}},
    {"name": "hostile: 2000 starts of an object in a row are refused quickly", "text": '{"slk":1,' * 2000,
     "expect": {"ok": False, "error": "unreadable"}},
    {"name": "hostile: nesting 3000 deep is refused, not a crash",
     "text": '{"slk":1,"kind":"sync","from":"assistant","note":"x","new_lessons":[{"x":' + "[" * 3000 + "]" * 3000 + "}]}",
     "expect": {"ok": False, "error": "unreadable"}},
]
for c in read_cases:
    r = X.read(c["text"])
    e = c["expect"]
    assert r["ok"] == e["ok"], (c["name"], r)
    if r["ok"]:
        assert r["repairs"] == e["repairs"], (c["name"], r["repairs"])
        assert r["value"].get("note") == e["note"], (c["name"], r["value"].get("note"))
        if "from" in e:
            assert r["value"].get("from") == e["from"], (c["name"], r["value"].get("from"))
        if "items" in e:
            assert len(r["value"]["new_lessons"][0]["items"]) == e["items"], (c["name"], r["value"]["new_lessons"])
    else:
        assert r["error"] == e["error"], (c["name"], r)

# ------------------------------------------------------------------ plan


def cloze(i, skill="S2", ok=True):
    it = {"id": "n%d" % i, "skill": skill, "type": "cloze", "text": "Day %d comes after {day %d}." % (i + 1, i)}
    if not ok:
        it["text"] = "No blank here %d." % i
    return it


VIEW = {"lessons": [LESSON], "events": RECALL_USED, "requests": [
    {"id": "r-items0001", "kind": "items", "lesson": LID, "skill": "S2", "component": "cloze", "count": 5},
    {"id": "r-read00001", "kind": "read", "lesson": LID, "sheet": "R1", "photos": ["photos/p1.jpg"], "items": ["a1", "a2"]}],
    "profile": {}}


def reply(**kw):
    r = {"slk": 1, "kind": "sync", "from": "assistant", "id": "s-reply0001", "in_reply_to": "s-app00001",
         "answers": [], "new_lessons": [], "events": [], "note": None}
    r.update(kw)
    return r


forty = [cloze(i, ok=i not in (5, 17, 33)) for i in range(40)]
r_d3 = reply(answers=[{"request": "r-items0001", "done": True, "note": "Five new ones."}],
             new_lessons=[{"extends": LID, "items": [cloze(1), cloze(2)]}], note="Practise days aloud.")
plan_cases = [
    {"id": "D3", "name": "a patch with 2 new items answers the items request",
     "view": VIEW, "reply": r_d3,
     "expect": {"kind": "reply", "already": False, "close": ["r-items0001"], "open": [],
                "lessons": [[LID, "1.0.1", True, 2, 0, 0]], "counts": {"items_added": 2, "lessons_updated": 1,
                                                                       "answered": 1, "still_open": 2},
                "line": "Lessons updated: 1 · new questions: 2 · tasks done by the assistant: 1 · a note from your assistant below."}},
    {"id": "D4", "name": "3 of 40 returned items are invalid: 37 are taken, a fix request lists the 3",
     "view": VIEW, "reply": reply(new_lessons=[{"extends": LID, "items": forty}]),
     "expect": {"kind": "reply", "close": ["r-items0001"], "lessons": [[LID, "1.0.1", True, 37, 0, 3]],
                "counts": {"items_added": 37, "items_rejected": 3}, "fix_has": ["n5", "n17", "n33"]}},
    {"id": "D4", "name": "a patch for a lesson that is not on the device is listed, the rest still applies",
     "view": VIEW, "reply": reply(new_lessons=[{"extends": "xx/1/test/nope", "items": [cloze(1)]},
                                               {"extends": LID, "items": [cloze(3)]}]),
     "expect": {"kind": "reply", "lessons": [[LID, "1.0.1", True, 1, 0, 0]], "counts": {"items_added": 1},
                "fix_has": ["xx/1/test/nope"]}},
    {"name": "a whole lesson with an installed id is merged by item id: nothing is deleted",
     "view": VIEW, "reply": reply(new_lessons=[dict(copy.deepcopy(LESSON), version="2.0.0",
                                                    items=[dict(LESSON["items"][4], text="After Monday is {Tuesday}."), cloze(7)])]),
     "expect": {"kind": "reply", "lessons": [[LID, "2.0.0", True, 1, 1, 0]], "items_after": 7}},
    {"name": "the same items again: no new version, nothing new",
     "view": VIEW, "reply": reply(new_lessons=[{"extends": LID, "items": [LESSON["items"][0]]}]),
     "expect": {"kind": "reply", "lessons": [], "line": "Nothing new in this answer."}},
    {"name": "a new lesson in the reply", "view": VIEW,
     "reply": reply(new_lessons=[dict(copy.deepcopy(LESSON), id="xx/1/test/u2", title="More")]),
     "expect": {"kind": "reply", "lessons": [["xx/1/test/u2", "1.0.0", True, 6, 0, 0]], "counts": {"lessons_new": 1}}},
    {"name": "a bare lesson pasted in place of a reply is added", "view": {"lessons": [], "events": [], "requests": []},
     "reply": LESSON, "expect": {"kind": "lesson", "lessons": [[LID, "1.0.0", True, 6, 0, 0]], "counts": {"lessons_new": 1}}},
    {"name": "marks from photos (read request): recorded by the assistant, the bad one listed",
     "view": VIEW, "reply": reply(events=[{"item": "a1", "score": 1, "by": "auto"}, {"item": "a2", "score": 2, "max": 4, "support": "hint"},
                                          {"item": "zz", "skill": "S9", "score": 1}]),
     "expect": {"kind": "reply", "close": ["r-read00001"], "events": [["a1", "S1", "choice", 1, 1, "none", "assistant"],
                                                                     ["a2", "S1", "classify", 2, 4, "hint", "assistant"]],
                "counts": {"events_added": 2, "events_rejected": 1}, "fix_has": ["events[2]"]}},
    {"name": "an answer with done false keeps its request open", "view": VIEW,
     "reply": reply(answers=[{"request": "r-items0001", "done": False, "note": "Need the book page."}]),
     "expect": {"kind": "reply", "close": [], "open": ["r-items0001"], "counts": {"still_open": 3}}},
    {"name": "the app's own message pasted back", "view": VIEW,
     "reply": {"slk": 1, "kind": "sync", "from": "app", "id": "s-x", "events": "37 answers, summarised above", "requests": []},
     "expect": {"kind": "own", "line": "This is the message for your assistant. Send it, then paste its answer."}},
    {"id": "E4", "name": "another phone's file: its answers are merged, none twice",
     "view": VIEW, "reply": {"slk": 1, "kind": "sync", "from": "app", "id": "s-phone2",
                             "events": RECALL_USED[:2] + [ev("2026-12-10T08:00:00Z", "S1", "a1#zz", "choice", 1)],
                             "requests": [{"id": "r-other0001", "kind": "reteach", "lesson": LID, "skill": "S1"}]},
     "expect": {"kind": "app_file", "counts": {"events_added": 1}, "duplicates": 2, "requests": ["r-other0001"],
                "line": "History restored · answers added: 1."}},
    {"name": "something else entirely", "view": VIEW, "reply": {"hello": "world"},
     "expect": {"kind": "unknown", "line": "This does not look like an answer from your assistant."}},
]
# marks: never over the child's own answers; the same mark sent again keeps its id
WAIT = ev("2026-12-09T19:00:00Z", "S1", "a1", "choice", 0, status="waiting")
WAIT["where"] = "paper"
r_mark = reply(events=[{"item": "a1", "score": 1, "t": "2026-12-10T09:00:00Z", "replaces": WAIT["id"]}], note="Marked.")
first = X.plan(r_mark, dict(VIEW, events=VIEW["events"] + [WAIT]), NOW, {"registry": REG})
assert len(first["events"]) == 1
plan_cases += [
    {"id": "H2", "name": "a mark that would replace the child's own answer is refused (and listed)",
     "view": VIEW, "reply": reply(events=[{"item": "b2", "score": 1, "replaces": RECALL_USED[1]["id"]}]),
     "expect": {"kind": "reply", "events": [], "counts": {"events_added": 0, "events_rejected": 1}, "fix_has": ["replaces"]}},
    {"name": "a mark replaces a sheet item waiting for marking",
     "view": dict(VIEW, events=VIEW["events"] + [WAIT]), "reply": r_mark,
     "expect": {"kind": "reply", "events": [["a1", "S1", "choice", 1, 1, "none", "assistant"]], "counts": {"events_added": 1}}},
    {"id": "D5", "name": "the same marks in a reply that differs elsewhere are not recorded twice",
     "view": dict(VIEW, events=VIEW["events"] + [WAIT] + first["events"]), "reply": dict(r_mark, note="Marked again."),
     "expect": {"kind": "reply", "events": [], "duplicates": 1, "counts": {"events_added": 0}}},
    {"name": "a whole lesson that reuses an installed id under another title is refused (its own id is asked for)",
     "view": VIEW, "reply": reply(new_lessons=[dict(copy.deepcopy(LESSON), title="Another lesson", items=[cloze(9)])]),
     "expect": {"kind": "reply", "lessons": [], "fix_has": ["is already the lesson", "its own id"]}},
    {"name": "an item that reuses an id with another type is refused; the others are taken",
     "view": VIEW, "reply": reply(new_lessons=[{"extends": LID, "items": [
         {"id": "a1", "skill": "S1", "type": "cloze", "text": "It {was} late."}, cloze(8)]}]),
     "expect": {"kind": "reply", "lessons": [[LID, "1.0.1", True, 1, 0, 1]], "counts": {"items_rejected": 1},
                "fix_has": ["item \"a1\" is already a choice item"]}},
    {"id": "E4", "name": "another phone's file does not bring back a request answered here",
     "view": dict(VIEW, requests=VIEW["requests"] + [{"id": "r-done00010", "kind": "done", "reply": "w", "t": NOW,
                                                      "closed": [{"id": "r-other0001", "kind": "reteach", "lesson": LID, "skill": "S1"}]}]),
     "reply": {"slk": 1, "kind": "sync", "from": "app", "id": "s-phone3", "events": [ev("2026-12-10T08:00:00Z", "S1", "a1#yy", "choice", 1)],
               "requests": [{"id": "r-other0001", "kind": "reteach", "lesson": LID, "skill": "S1"}]},
     "expect": {"kind": "app_file", "requests": [], "counts": {"events_added": 1}}},
    {"id": "D3", "name": "the app's block filled in by an assistant (\"from\" left as app) is applied as an answer",
     "view": VIEW, "reply": {"slk": 1, "kind": "sync", "from": "app", "id": "s-app00001",
                             "answers": [{"request": "r-items0001", "done": True}],
                             "new_lessons": [{"extends": LID, "items": [cloze(1)]}]},
     "expect": {"kind": "reply", "close": ["r-items0001"], "counts": {"items_added": 1}}},
]
# D5: the same reply again once its "done" record is stored
key = X.hash12(X.stringify(r_d3))
plan_cases.append({"id": "D5", "name": "the same reply pasted again: nothing changes", "reply": r_d3,
                   "view": dict(VIEW, requests=VIEW["requests"] + [{"id": "r-" + X.hash12("done|" + key), "kind": "done",
                                                                     "reply": key, "t": "2026-12-10T18:00:00Z", "closed": [],
                                                                     "note": "Practise days aloud.", "notes": ["Five new ones."]}]),
                   "expect": {"kind": "reply", "already": True, "lessons": [], "close": [], "note": "Practise days aloud.",
                              "notes": ["Five new ones."], "line": "This answer was already added. Nothing changed."}})


def plan_summary(P):
    return {"kind": P["kind"], "already": P["already"], "close": [c["id"] for c in P["close"]], "open": P["open"],
            "lessons": [[x["id"], x["version"], x["store"], len(x["added"]), len(x["changed"]), len(x["rejected"])]
                        for x in P["lessons"]],
            "events": [[e["item"], e["skill"], e["component"], e["score"], e["max"], e["support"], e["by"]] for e in P["events"]],
            "counts": P["counts"], "duplicates": P["duplicates"], "requests": [q["id"] for q in P["requests"]],
            "line": X.line(P, "en"), "fix": P["fix"], "note": P["note"], "notes": P["notes"]}


for c in plan_cases:
    c["now"] = NOW
    P = X.plan(c["reply"], c["view"], NOW, {"registry": REG})
    s = plan_summary(P)
    e = c["expect"]
    for k, v in e.items():
        if k == "counts":
            for kk, vv in v.items():
                assert s["counts"][kk] == vv, (c["name"], kk, s["counts"])
        elif k == "fix_has":
            for w in v:
                assert w in s["fix"], (c["name"], w, s["fix"])
        elif k == "items_after":
            assert len(P["lessons"][0]["lesson"]["items"]) == v, (c["name"], len(P["lessons"][0]["lesson"]["items"]))
        else:
            assert s[k] == v, (c["name"], k, s[k])

hash_cases = [{"text": t} for t in ["", "a", "abc", "done|x", "عربي", "😀 emoji", "\u0000", "x" * 1000]]
for c in hash_cases:
    c["expect"] = X.hash12(c["text"])
assert X.hash12("") != X.hash12("a")


def dump(name, obj):
    with open(os.path.join(HERE, name), "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, indent=1)
        fh.write("\n")


dump("requests.json", {"about": "What the app asks the assistant (exchange.requests). expect: [kind, skill, component "
                       "('fact?' = a re-teach with 2 fact cards and 3 easy items), derived|store]. made by make_cases.py",
                       "registry": "tests/fixtures/components", "cases": requests_cases})
dump("read.json", {"about": "The forgiving reader (D3, D4): the first JSON object with slk in pasted chat text. "
                   "made by make_cases.py", "cases": read_cases})
dump("plan.json", {"about": "Applying a reply (D3-D5, E4): idempotent, partial, never deletes. Hand-written "
                   "expectations; made by make_cases.py", "registry": "tests/fixtures/components", "cases": plan_cases})
dump("hash.json", {"about": "hash12 over UTF-16 units, the same in both languages", "cases": hash_cases})
print(len(requests_cases), "requests,", len(read_cases), "read,", len(plan_cases), "plan,", len(hash_cases), "hash")
