"""Inputs of the two real films the demo shows, for `slk.py video` (the kit's own film stage draws them):
    python3 demo/capture/film_inputs.py <lang>
- demo/.work/film-<lang>/ (fr, en): a short lesson film of the capture lesson, museum look, the timeline beat with
  timeline_train (Arabic uses examples/history-3ap-film/film.html, the kit's real history film).
- demo/.work/child-<lang>/: the child's film from the assistant's reply captured by capture.mjs (cap/<lang>/reply.json):
  the child's wrong answer (boxed) -> the same question the right way -> a new exercise -> well done, museum look.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.dirname(os.path.dirname(HERE))
W = os.path.join(KIT, "demo", ".work")
lang = sys.argv[1]
D = json.load(open(os.path.join(HERE, "lessons.json")))


def dump(o, *p):
    os.makedirs(os.path.dirname(os.path.join(*p)), exist_ok=True)
    json.dump(o, open(os.path.join(*p), "w"), ensure_ascii=False)


if lang != "ar":
    title, txt, labels = {
        "fr": ("Les repères du temps", ["Bonjour ! Dans ce film, on apprend à ranger les événements sur une frise du temps.",
               "Une frise du temps est une ligne : on range les événements du plus ancien au plus récent.",
               "On range : l’imprimerie, la Révolution française, le premier vol en avion, puis les premiers pas sur la Lune."], ["1450", "1789", "1903", "1969"]),
        "en": ("Markers of time", ["Hello! In this film, we learn to put events on a timeline.",
               "A timeline is a line: we put events in order, from the oldest to the newest.",
               "In order: the printing press, the first steam train, the first aeroplane flight, then the first steps on the Moon."], ["1450", "1804", "1903", "1969"]),
    }[lang]
    L = D[lang]["main"]
    dump(L, W, f"film-{lang}", "lesson.json")
    dump({"slk": 1, "kind": "outline", "lesson": L["id"], "title": title, "style": "museum", "beats": [
        {"id": "b1", "intent": "title", "items": [], "effect": "kashida", "params": {"word": title.split()[-1]}},
        {"id": "b2", "intent": "what a timeline is", "items": ["f1"], "effect": "push_in"},
        {"id": "b3", "intent": "order on the timeline", "items": ["s1"], "effect": "timeline_train", "params": {"labels": labels}}]},
        W, f"film-{lang}", "outline.json")
    dump({"slk": 1, "kind": "narration", "outline": L["id"], "beats": [{"id": f"b{i + 1}", "text": t} for i, t in enumerate(txt)]},
         W, f"film-{lang}", "narration.json")

r = json.load(open(os.path.join(W, "cap", lang, "reply.json")))
L = json.load(open(os.path.join(KIT, "packs/dz/3ap/history/t1-d1/lesson.json"))) if lang == "ar" else D[lang]["main"]
L = dict(L, items=L["items"] + r["new_lessons"][0]["items"])
f = r["films"][0]
# the museum look (warm, like the lesson film). b1 starts from the child's own answer: the wrong option is written in the
# band and boxed in red; b2 is the same question answered the right way; b4 praises with a stamp
o = dict(f["outline"], slk=1, kind="outline", style="museum")
old = next(x for x in L["items"] if x["id"] == o["beats"][0]["items"][0])
right = str(old.get("answer", (old.get("options") or [""])[0]))
wrong = next((str(x) for x in old.get("options", []) if str(x) != right), right)
word = max(wrong.split(), key=len)
o["beats"][0]["effect"] = "boxed"
o["beats"][0]["params"] = {"text": {"ar": "اخْتَرْتِ: ", "fr": "Tu as choisi : ", "en": "You chose: "}[lang] + wrong, "word": word, "color": "red"}
o["beats"][-1]["effect"] = "stamp"
o["beats"][-1]["params"] = {"text": {"ar": "أَحْسَنْتِ", "fr": "Bravo !", "en": "Well done!"}[lang], "color": "green"}
dump(L, W, f"child-{lang}", "lesson.json")
dump(o, W, f"child-{lang}", "outline.json")
dump({"slk": 1, "kind": "narration", "outline": L["id"], "beats": f["narration"]["beats"]}, W, f"child-{lang}", "narration.json")
print(f"{lang}: film inputs written")
