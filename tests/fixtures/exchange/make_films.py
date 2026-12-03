"""Regenerates tests/fixtures/exchange/films.json (python3 tests/fixtures/exchange/make_films.py). Stage 9.

The films of the loop: the lesson film the parent asks for (request "film", stored) and the film made for the child
from the wrong answers (request "focus_film", derived), and the reply's "films". Every "expect" below is written by
hand; the script stops if tools/slk_exchange.py disagrees, so a regenerated fixture never just records what the code
does. app/core/exchange.js must give the same (tests/exchange_films.test.mjs), and tests/test_exchange_films.py
compares the two languages on the whole result of every case. Registry: tests/fixtures/components (choice, classify,
cloze); film kit: none ({"styles": {}, "effects": {}}). No real names (C7).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import slk_exchange as X  # noqa: E402
import slk_lesson as L  # noqa: E402

REG = L.load_registry(os.path.join(ROOT, "tests", "fixtures", "components"))
KIT = {"styles": {}, "effects": {}}
OPTS = {"registry": REG, "kit": KIT}
LID = "xx/1/test/u1"
LESSON = {"slk": 1, "kind": "lesson", "id": LID, "version": "1.0.0", "title": "Time words", "lang": "en",
          "skills": [{"id": "S1", "name": "Past and present", "pages": "12", "traps": ["was / is"]},
                     {"id": "S2", "name": "Days"}],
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


def ev(t, skill, item, comp, score, mx=1, support="none"):
    N[0] += 1
    return {"id": "e-fm%08d" % N[0], "t": t, "lesson": LID, "skill": skill, "item": item, "component": comp,
            "score": score, "max": mx, "support": support, "response": "produced" if comp == "cloze" else "selected",
            "where": "app", "by": "auto", "status": "final"}


def state(events, requests=()):
    return {"lessons": [LESSON], "events": events, "child": {"gender": "f", "lang": "en"},
            "profile": {"exam_date": None}, "pending": {"requests": list(requests)}}


def done(t, kind="focus_film", lesson=LID):
    return {"id": "r-done" + t[5:10].replace("-", ""), "kind": "done", "reply": "x" + t, "t": t,
            "closed": [{"id": "r-old", "kind": kind, "lesson": lesson, "skill": None}]}


NOW = "2026-12-10T18:00:00Z"
# S1: wrong alone on a1 (choice) and a2 (classify), then right only with a hint: a gap with wrong alone answers
S1W = [ev("2026-12-08T17:00:00Z", "S1", "a1#k1", "choice", 0), ev("2026-12-09T17:00:00Z", "S1", "a2#k2", "classify", 1, 4),
       ev("2026-12-09T17:05:00Z", "S1", "a1#k3", "choice", 1, 1, "hint")]
# S2: wrong alone on b2 (cloze) the latest
S2W = [ev("2026-12-08T17:10:00Z", "S2", "b1#k4", "choice", 1), ev("2026-12-09T18:00:00Z", "S2", "b2#k5", "cloze", 0)]
OLD = [ev("2026-11-20T17:00:00Z", "S1", "a1#k6", "choice", 0)]
HELPED = [ev("2026-12-09T17:00:00Z", "S1", "a1#k7", "choice", 0, 1, "hint")]
FILM_REQ = {"id": "r-film000001", "kind": "film", "lesson": LID, "t": "2026-12-09T08:00:00Z"}
STORED_FOCUS = {"id": "r-focus00001", "kind": "focus_film", "lesson": LID, "skills": ["S1"], "wrong": ["a1#k1"],
                "beats": 5, "t": "2026-12-09T20:00:00Z"}


def fsum(reqs):
    """[kind, lesson, skills, wrong, beats, derived|store] of the film requests only."""
    return [[q["kind"], q.get("lesson"), q.get("skills"), q.get("wrong"), q.get("beats"),
             "derived" if q.get("derived") else "store"] for q in reqs if q.get("kind") in ("film", "focus_film")]


requests_cases = [
    {"name": "focus_film derived: a gap with wrong alone answers (newest wrong first, never the helped one)",
     "state": state(S1W), "expect": [["focus_film", LID, ["S1"], ["a2#k2", "a1#k1"], 5, "derived"]]},
    {"name": "focus_film derived on two skills, the skill with the newest wrong answer first",
     "state": state(S1W + S2W),
     "expect": [["focus_film", LID, ["S2", "S1"], ["b2#k5", "a2#k2", "a1#k1"], 5, "derived"]]},
    {"name": "not derived: the parent turned films for the child off", "state": state(S1W), "opts": {"focusFilms": False},
     "expect": []},
    {"name": "not derived: a film for the child was answered 3 days ago (one a week), even with newer wrong answers",
     "state": state(S1W + S2W, [done("2026-12-07T09:00:00Z")]), "expect": []},
    {"name": "not derived: the film answered (2 weeks ago) is newer than the last wrong answer",
     "state": state(OLD, [done("2026-11-26T09:00:00Z")]), "expect": []},
    {"name": "derived again: the last film is over a week old and a wrong answer came after it",
     "state": state(S1W, [done("2026-12-01T09:00:00Z")]),
     "expect": [["focus_film", LID, ["S1"], ["a2#k2", "a1#k1"], 5, "derived"]]},
    {"name": "a done record of another lesson's film does not count",
     "state": state(S1W, [done("2026-12-09T20:00:00Z", lesson="xx/1/test/other")]),
     "expect": [["focus_film", LID, ["S1"], ["a2#k2", "a1#k1"], 5, "derived"]]},
    {"name": "not derived: no wrong alone answer (wrong only with help)", "state": state(HELPED), "expect": []},
    {"name": "not derived: nothing played yet", "state": state([]), "expect": []},
    {"name": "the lesson film request is stored by the app and passed on as it is", "state": state([], [FILM_REQ]),
     "expect": [["film", LID, None, None, None, "store"]]},
    {"name": "a stored focus_film is sent as it was stored; no second one is derived",
     "state": state(S1W + S2W, [STORED_FOCUS]), "expect": [["focus_film", LID, ["S1"], ["a1#k1"], 5, "store"]]},
    {"name": "a stored focus_film is dropped when the parent turned films for the child off",
     "state": state(S1W, [STORED_FOCUS, FILM_REQ]), "opts": {"focusFilms": False},
     "expect": [["film", LID, None, None, None, "store"]]},
    {"name": "stored film and focus_film requests of a lesson no longer on the device (removed) are dropped",
     "state": state(S1W, [dict(STORED_FOCUS, lesson="xx/1/test/gone"), dict(FILM_REQ, lesson="xx/1/test/gone")]),
     "expect": [["focus_film", LID, ["S1"], ["a2#k2", "a1#k1"], 5, "derived"]]},
    {"name": "a stored request whose lesson is a number (another phone's file) is dropped, no error",
     "state": state(S1W, [dict(STORED_FOCUS, lesson=5), {"id": "r-items00005", "kind": "items", "lesson": 5, "skill": "S1"}]),
     "expect": [["focus_film", LID, ["S1"], ["a2#k2", "a1#k1"], 5, "derived"]]},
    {"name": "a stored focus_film is dropped when its skills are secure again",
     "state": state(S1W + [ev("2026-12-10T09:00:00Z", "S1", "a3#k9", "cloze", 1)], [STORED_FOCUS]), "expect": []},
]
for c in requests_cases:
    c["now"] = NOW
    got = fsum(X.requests(c["state"], NOW, dict(OPTS, **c.get("opts", {}))))
    assert got == c["expect"], (c["name"], got)

# the same need gives the same id; a newer wrong answer gives a new one
q1 = [q for q in X.requests(state(S1W), NOW, OPTS) if q["kind"] == "focus_film"][0]
q2 = [q for q in X.requests(state(S1W), "2026-12-11T09:00:00Z", OPTS) if q["kind"] == "focus_film"][0]
q3 = [q for q in X.requests(state(S1W + S2W), NOW, OPTS) if q["kind"] == "focus_film"][0]
assert q1["id"] == q2["id"] and q1["id"] != q3["id"]
FOCUS_ID = q1["id"]
# the S1 gap also asks for a re-teach: a new S1 item in the same reply answers it (as every patch does)
RETEACH_ID = [q for q in X.requests(state(S1W), NOW, OPTS) if q["kind"] == "reteach"][0]["id"]

# ------------------------------------------------------------------ plan: the reply's films

VIEW = {"lessons": [LESSON], "events": S1W, "requests": [FILM_REQ], "profile": {}}
NEW_ITEM = {"id": "n1", "skill": "S1", "type": "choice", "question": "Which word is about now?",
            "options": ["is", "was", "will be"], "answer": "is"}


def beats(n, items=None):
    items = items or ["a1"]
    return [{"id": "b%d" % (i + 1), "intent": "Step %d" % (i + 1), "items": items if i < n - 1 else []} for i in range(n)]


def film(for_, n=3, lesson=LID, items=None, request=None, **kw):
    o = {"lesson": lesson, "title": "A film", "beats": beats(n, items)}
    o.update(kw.pop("outline", {}))
    f = {"kind": "film", "for": for_, "outline": o,
         "narration": {"beats": [{"id": b["id"], "text": "Words for %s." % b["id"]} for b in o["beats"]]}}
    if request:
        f["request"] = request
    f.update(kw)
    return f


def reply(**kw):
    r = {"slk": 1, "kind": "sync", "from": "assistant", "id": "s-films0001", "in_reply_to": "s-app00001",
         "answers": [], "new_lessons": [], "events": [], "note": None}
    r.update(kw)
    return r


child_ok = reply(answers=[{"request": FOCUS_ID, "done": True, "note": "A short film on past and present."}],
                 new_lessons=[{"extends": LID, "items": [NEW_ITEM]}],
                 films=[film("child", 4, items=["a1", "n1"], request=FOCUS_ID)])
plan_cases = [
    {"name": "a child film that shows a new item of the same reply is accepted and answers the focus_film request",
     "view": VIEW, "reply": child_ok,
     "expect": {"kind": "reply", "films": [[LID, "child", FOCUS_ID, ["S1"], 4]], "close": [RETEACH_ID, FOCUS_ID],
                "counts": {"films": 1, "films_rejected": 0, "items_added": 1, "answered": 2}, "fix": "",
                "line": "Lessons updated: 1 · new questions: 1 · tasks done by the assistant: 2 · a film made for "
                        "your child · a note from your assistant below."}},
    {"name": "the lesson film answers the stored film request (found by its lesson when \"request\" is left out)",
     "view": VIEW, "reply": reply(films=[film("lesson", 7, items=["a1", "b1"])]),
     "expect": {"kind": "reply", "films": [[LID, "lesson", "r-film000001", ["S1", "S2"], 7]], "close": ["r-film000001"],
                "counts": {"films": 1, "answered": 1}, "line": "Tasks done by the assistant: 1 · the lesson film."}},
    {"name": "an answer \"done\" for a film request with no film does not close it",
     "view": VIEW, "reply": reply(answers=[{"request": FOCUS_ID, "done": True}, {"request": "r-film000001", "done": True}]),
     "expect": {"kind": "reply", "films": [], "close": [], "counts": {"answered": 0, "still_open": 3}}},  # + the S1 re-teach
    {"name": "refused: a creative film (mode creative)", "view": VIEW,
     "reply": reply(films=[film("child", 3, request=FOCUS_ID, outline={"mode": "creative"})]),
     "expect": {"kind": "reply", "films": [], "close": [], "counts": {"films": 0, "films_rejected": 1},
                "fix_has": ["films[0]: no \"mode\": \"creative\""], "line": "Films to fix: 1."}},
    {"name": "refused: a custom beat", "view": VIEW,
     "reply": reply(films=[film("lesson", 3, outline={"beats": [{"id": "b1", "intent": "x", "items": [], "effect": "custom",
                                                                 "custom": {"html": "<b>x</b>"}}]})]),
     "expect": {"kind": "reply", "films": [], "counts": {"films_rejected": 1}, "fix_has": ["\"custom\" beats"]}},
    {"name": "refused: a film for the child with 7 beats (6 at most)", "view": VIEW,
     "reply": reply(films=[film("child", 7, request=FOCUS_ID)]),
     "expect": {"kind": "reply", "films": [], "close": [], "counts": {"films_rejected": 1},
                "fix_has": ["films[0]: a film made for the child has at most 6 beats (this one has 7)"]}},
    {"name": "refused: a lesson film with 13 beats (12 at most)", "view": VIEW, "reply": reply(films=[film("lesson", 13)]),
     "expect": {"kind": "reply", "films": [], "counts": {"films_rejected": 1}, "fix_has": ["at most 12 beats"]}},
    {"name": "refused: an item the lesson does not have (a new item of another reply)", "view": VIEW,
     "reply": reply(films=[film("child", 3, items=["n1"], request=FOCUS_ID)]),
     "expect": {"kind": "reply", "films": [], "close": [], "counts": {"films_rejected": 1},
                "fix_has": ["films[0]: outline beats[0].items[0]", "«n1»"]}},
    {"name": "refused: a lesson that is not on the device nor in the reply", "view": VIEW,
     "reply": reply(films=[film("lesson", 3, lesson="xx/1/test/nope")]),
     "expect": {"kind": "reply", "films": [], "counts": {"films_rejected": 1},
                "fix_has": ["the outline's \"lesson\" must be a lesson on this device", "not xx/1/test/nope"]}},
    {"name": "refused: a beat with no narration", "view": VIEW,
     "reply": reply(films=[dict(film("lesson", 3), narration={"beats": [{"id": "b1", "text": "One."}]})]),
     "expect": {"kind": "reply", "films": [], "counts": {"films_rejected": 1}, "fix_has": ["no text for b2, b3"]}},
    {"name": "refused: \"for\" missing and no film request named", "view": VIEW,
     "reply": reply(films=[{k: v for k, v in film("child").items() if k != "for"}]),
     "expect": {"kind": "reply", "films": [], "counts": {"films_rejected": 1}, "fix_has": ["write \"for\""]}},
    {"name": "\"for\" left out: taken from the request it names", "view": VIEW,
     "reply": reply(films=[{k: v for k, v in film("child", request=FOCUS_ID).items() if k != "for"}]),
     "expect": {"kind": "reply", "films": [[LID, "child", FOCUS_ID, ["S1"], 3]], "close": [FOCUS_ID]}},
    {"name": "refused: a lesson film sent for the focus_film request", "view": VIEW,
     "reply": reply(films=[film("lesson", 3, request=FOCUS_ID)]),
     "expect": {"kind": "reply", "films": [], "close": [], "fix_has": ["asks for a film made for the child"]}},
    {"name": "at most 2 films: the third is refused, the first two are taken", "view": VIEW,
     "reply": reply(films=[film("child", 3, request=FOCUS_ID), film("lesson", 6), film("lesson", 6)]),
     "expect": {"kind": "reply", "films": [[LID, "child", FOCUS_ID, ["S1"], 3], [LID, "lesson", "r-film000001", ["S1"], 6]],
                "close": [FOCUS_ID, "r-film000001"], "counts": {"films": 2, "films_rejected": 1},
                "fix_has": ["films[2]: at most 2 films"],
                "line": "Tasks done by the assistant: 2 · the lesson film · a film made for your child · films to fix: 1."}},
    {"name": "refused: a child film while the parent turned films for the child off",
     "view": VIEW, "opts": {"focusFilms": False}, "reply": reply(films=[film("child", 3)]),
     "expect": {"kind": "reply", "films": [], "close": [], "counts": {"films_rejected": 1},
                "fix_has": ["films[0]: the parent turned films for the child off"]}},
    {"name": "a film naming an answered or unknown request closes nothing (not the newer open focus_film)",
     "view": VIEW, "reply": reply(films=[film("child", 3, request="r-answered01")]),
     "expect": {"kind": "reply", "films": [[LID, "child", None, ["S1"], 3]], "close": [],
                "counts": {"films": 1, "films_rejected": 0}}},
    {"name": "a beat item written as a variant id (a1#k1, copied from the wrong answers) shows its item",
     "view": VIEW, "reply": reply(films=[film("child", 3, items=["a1#k1", "a2"], request=FOCUS_ID)]),
     "expect": {"kind": "reply", "films": [[LID, "child", FOCUS_ID, ["S1"], 3]], "close": [FOCUS_ID],
                "counts": {"films_rejected": 0}}},
    {"name": "one film per request: a second child film for the same request is refused",
     "view": VIEW, "reply": reply(films=[film("child", 3, request=FOCUS_ID), film("child", 4, request=FOCUS_ID)]),
     "expect": {"kind": "reply", "films": [[LID, "child", FOCUS_ID, ["S1"], 3]], "close": [FOCUS_ID],
                "counts": {"films": 1, "films_rejected": 1},
                "fix_has": ["films[1]: films[0] already answers request " + FOCUS_ID]}},
    {"name": "refused: a child film with a beat over 60 words",
     "view": VIEW, "reply": reply(films=[dict(film("child", 3, request=FOCUS_ID), narration={"beats": [
         {"id": "b1", "text": " ".join(["word"] * 61)}, {"id": "b2", "text": "Two."}, {"id": "b3", "text": "Three."}]})]),
     "expect": {"kind": "reply", "films": [], "close": [], "counts": {"films_rejected": 1},
                "fix_has": ["at most 60 words a beat (b1: 61)"]}},
]
# D5: the same reply again once its "done" record is stored: nothing, no film twice
key = X.hash12(X.stringify(child_ok))
plan_cases.append({"name": "the same reply with a film pasted again: already added, no film",
                   "view": dict(VIEW, requests=VIEW["requests"] + [{"id": "r-" + X.hash12("done|" + key), "kind": "done",
                                                                     "reply": key, "t": NOW, "closed": [], "note": None,
                                                                     "notes": []}]),
                   "reply": child_ok,
                   "expect": {"kind": "reply", "already": True, "films": [], "close": [],
                              "line": "This answer was already added. Nothing changed."}})


def psum(P):
    return {"kind": P["kind"], "already": P["already"], "close": [c["id"] for c in P["close"]],
            "films": [[f["lesson"], f["for"], f["request"], f["skills"], len(f["outline"]["beats"])] for f in P["films"]],
            "counts": P["counts"], "fix": P["fix"], "line": X.line(P, "en")}


for c in plan_cases:
    c["now"] = NOW
    s = psum(X.plan(c["reply"], c["view"], NOW, dict(OPTS, **c.get("opts", {}))))
    for k, v in c["expect"].items():
        if k == "counts":
            for kk, vv in v.items():
                assert s["counts"][kk] == vv, (c["name"], kk, s["counts"])
        elif k == "fix_has":
            for w in v:
                assert w in s["fix"], (c["name"], w, s["fix"])
        else:
            assert s[k] == v, (c["name"], k, s[k])

with open(os.path.join(HERE, "films.json"), "w", encoding="utf-8") as fh:
    json.dump({"about": "Stage 9 films: the lesson film request (film, stored), the film made for the child "
                        "(focus_film, derived), the reply's films. requests expect: [kind, lesson, skills, wrong, beats, "
                        "derived|store] of the film requests; plan expect: films [lesson, for, request, skills, beats]. "
                        "Hand-written expectations; made by make_films.py",
               "registry": "tests/fixtures/components", "kit": KIT, "focus_id": FOCUS_ID,
               "requests": requests_cases, "plan": plan_cases}, fh, ensure_ascii=False, indent=1)
    fh.write("\n")
print(len(requests_cases), "requests,", len(plan_cases), "plan")
