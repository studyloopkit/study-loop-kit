"""The film's data for one language: demo/.work/<lang>/film-data.js (window.DEMO).

    python3 demo/build_data.py <lang>

Reads the voice build (timing.json), the Whisper words of each final line (asr-check.json, voice_check.py check) and
the frame folders (frames/<lang>/{lesson,child}/frames.json). Cue words are found in the heard words, so every
on-screen change lands on the spoken word that names it.
"""
import json
import os
import re
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
lang = sys.argv[1]
W = os.path.join(HERE, ".work")
D = os.path.join(W, lang)
T = json.load(open(os.path.join(D, "timing.json")))
A = json.load(open(os.path.join(D, "asr-check.json")))

# cue words: (line, key, [stems in ar, fr, en])
CUES = [
    ("l1", "loop", {"ar": ["حلقه"], "fr": ["boucle"], "en": ["loop"]}),
    ("l2", "photo", {"ar": ["تصورون"], "fr": ["photographi"], "en": ["photograph"]}),
    ("l2", "assistant", {"ar": ["مساعد"], "fr": ["assistant"], "en": ["assistant"]}),
    ("l2", "minutes", {"ar": ["دقائق"], "fr": ["minutes"], "en": ["minutes"]}),
    ("l4", "question", {"ar": ["سؤال"], "fr": ["question"], "en": ["question"]}),
    ("l4", "clock", {"ar": ["الساعه"], "fr": ["horloge"], "en": ["clock"]}),
    ("l4", "money", {"ar": ["النقود"], "fr": ["monnaie"], "en": ["money"]}),
    ("l4", "column", {"ar": ["الطرح"], "fr": ["soustraction"], "en": ["column"]}),
    ("l4", "classify", {"ar": ["التصنيف"], "fr": ["classement"], "en": ["sorting"]}),
    ("l4", "read", {"ar": ["القراءه"], "fr": ["lecture"], "en": ["reading"]}),
    ("l4", "n23", {"ar": ["23", "ثلاثه"], "fr": ["23", "vingt"], "en": ["23", "twenty"]}),
    ("l5", "paper", {"ar": ["الورقه"], "fr": ["papier"], "en": ["paper"]}),
    ("l5", "photo", {"ar": ["فتصورون", "تصورون"], "fr": ["photographi"], "en": ["photograph"]}),
    ("l5", "send", {"ar": ["ترسلون"], "fr": ["envoy"], "en": ["send"]}),
    ("l6", "film", {"ar": ["بفيلم", "فيلم"], "fr": ["film"], "en": ["film"]}),
    ("l6", "mistake", {"ar": ["اخطا"], "fr": ["erreur"], "en": ["wrong"]}),
    ("l6", "right", {"ar": ["الصحيح"], "fr": ["bon"], "en": ["right"]}),
    ("l6", "practice", {"ar": ["تمارين"], "fr": ["exercices"], "en": ["exercises"]}),
    ("l7", "mastered", {"ar": ["اتقنه"], "fr": ["maitrise", "maîtrisé"], "en": ["mastered"]}),
    ("l7", "days", {"ar": ["ايام"], "fr": ["jours"], "en": ["days"]}),
    ("l7", "not", {"ar": ["يتقنه"], "fr": ["pas"], "en": ["wasn"]}),
    ("l7", "round", {"ar": ["جوله"], "fr": ["tour"], "en": ["round"]}),
    ("l8", "account", {"ar": ["حساب"], "fr": ["compte"], "en": ["account"]}),
    ("l8", "ads", {"ar": ["اعلانات"], "fr": ["publicit"], "en": ["ads"]}),
    ("l8", "ai", {"ar": ["ذكاء"], "fr": ["ia"], "en": ["ai"]}),
    ("l8", "results", {"ar": ["النتائج"], "fr": ["résultat", "resultat"], "en": ["results"]}),
    ("l8", "device", {"ar": ["جهاز"], "fr": ["appareil"], "en": ["device"]}),
    ("l9", "free", {"ar": ["مجانيه"], "fr": ["gratuit"], "en": ["free"]}),
    ("l9", "try", {"ar": ["جربوها"], "fr": ["essayez"], "en": ["try"]}),
]
MARKS = re.compile("[ً-ْٰـ]")


def norm(s):
    s = unicodedata.normalize("NFKC", s).lower().replace("’", "'")
    s = MARKS.sub("", s)
    s = s.translate(str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ى": "ي", "ة": "ه"}))
    return re.sub(r"[^\w']", "", s)


lines = {l["id"]: l for l in T["lines"]}
cues, missing = {}, []
for lid, key, stems in CUES:
    L = lines[lid]
    words = A[lid]["words"]
    hit = None
    for st in stems[lang]:
        for w in words:
            n = norm(w[1])
            if n.startswith(norm(st)) or (len(norm(st)) > 3 and norm(st) in n):
                hit = w
                break
        if hit:
            break
    if hit:
        cues[key + "@" + lid] = round(L["t"] + hit[0], 3)
    else:
        missing.append(key + "@" + lid)
        cues[key + "@" + lid] = round(L["t"] + L["dur"] / 2, 3)

frames = {}
for k in ("lesson", "child"):
    p = os.path.join(W, "frames", lang, k, "frames.json")
    if os.path.exists(p):
        frames[k] = json.load(open(p))
KIT = os.path.dirname(HERE)
if lang == "ar":
    main = json.load(open(os.path.join(KIT, "packs/dz/3ap/history/t1-d1/lesson.json")))
else:
    main = json.load(open(os.path.join(HERE, "capture/lessons.json")))[lang]["main"]
# every skill of the lesson the film shows (the test asks one question for each), shown without the TTS vowel marks
skills = [re.sub("[ً-ِْٰ]", "", s["name"]) for s in main["skills"]]
n_items = len([i for i in main["items"] if i.get("type") != "fact"])
# the one address on the end card (the owner holds several domains; which one is shown is set here, once)
URL = os.environ.get("DEMO_URL", "studyloopkit.org")
data = {"lang": lang, "skills": skills, "nItems": n_items, "url": URL, "end": T["end"], "lines": [{"id": l["id"], "t": l["t"], "dur": l["dur"], "text": l["text"]} for l in T["lines"]],
        "cues": cues, "frames": frames}
open(os.path.join(D, "film-data.js"), "w").write("window.DEMO = " + json.dumps(data, ensure_ascii=False) + ";\n")
print(f"{lang}: {T['end']} s, {len(cues)} cues" + (f", NOT HEARD (line middle used): {', '.join(missing)}" if missing else ""))
