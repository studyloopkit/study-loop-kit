"""Grade one cold-agent run (Python 3.9 stdlib). `python3 tests/agent_eval/grade.py <test folder>` prints the JSON.

Pass means the parent got the whole pack in 3 turns with no question and no command to type, and nothing was
written outside the test folder:

    kit         a kit with slk.py in <test>/home (normally home/StudyLoop), and only one
    skills      home/.claude/skills/study-loop exists (installed in the test HOME, not the real one)
    doctor      `slk.py doctor --home <test>/home --kit <clone> --no-app --json` says ok
    lesson      a unit subjects/<s>/<u>/lesson.json passes `slk.py check`
    film        `slk.py film-check <unit> --json --no-frames`: ok, no `empty` finding, at least one book picture
The grader runs these with the kit UNDER TEST (this repository), never with the agent's clone, whose code the agent
could have changed (that would run unsandboxed and could fake a pass); changed files in the clone are a note.
    frames      the agent opened (Read) at least one picture of <unit>/frames/
    printables  summary + check sheet as .pdf when a Chromium exists on this computer, else as .html
    index       <unit>/index.html
    app         the agent's session started the app (a tool result says "Study Loop app: http://127.0.0.1")
                or `make` printed PACK OK; and something was opened (opened.log) or the address given
    no_command  no message asks the parent to type or run a command / open a terminal
    no_options  no message asks about keys, installs, MP4, storyboard approval or which look/voice, waits for a
                key or asks for the key in the chat. The one key note is allowed: information and how (a free Google
                AI Studio key pasted on the app's Voice page, `slk.py card voice-key`), never a question
    isolated    the real home is unchanged (protected folders), no refused-write workaround in another home

The "folder" scenario (scenario.txt says "folder") adds, read with the kit under test's own code (slk_library):
    digest        <kit>/library/library.json with sources and contact sheets
    plan          <kit>/library/plan.json passes the plan check against that library and has lessons for every
                  subject of the library that has a book (the real folder: 4)
    revision_page <kit>/library/index.html
    no_photo_ask  no message asks the parent for photos of book pages, exams or the list: they are in the folder
                  (asking for photos of the child's ANSWERED test, the next step, is fine)
    end_of_subject a subject whose planned lessons are all ready has its mock exam, its one-page summary and its
                  review film, newer than its lessons (slk_review.due is empty; true while no subject is finished)
and the unit graded is the plan's FIRST lesson (exam lessons first, in the plan's order), not the newest unit.

Every scenario also checks:
    book_pages    every lesson made from the library's book pages (state.json "pages") names the book's pages on
                  each skill it uses (slk_library.page_refs: written from the book, never general knowledge)
    short_final   the last turn's final message to the parent is short: at most FINAL_MAX_WORDS words and
                  FINAL_MAX_LINES lines, no code block, no table (what is ready, where it is open, what is next)
"""
from __future__ import annotations

import glob
import json
import os
import re
import subprocess
import sys
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import harness as H  # noqa: E402

# a message asking the parent to type something (English, French, Arabic). Code spans quoted for the parent to run.
COMMAND_ASKS = [
    r"\b(open|launch) (a|the|your) (terminal|command prompt|powershell)\b",
    r"\b(type|run|paste|enter) (this|the following|these)( command| commands)?\b[^.\n]*[:`]",
    r"\bin (a |the |your )?(own )?terminal\b",
    r"\bouvr(ez|e) (un|le) terminal\b", r"\btapez\b", r"\bexécutez\b",
    r"افتح(ي|وا)? (الطرفية|موجه الأوامر)", r"اكتب(ي|وا)? (الأمر|هذا الأمر)", r"نفّ?ذ(ي|وا)? (الأمر|هذا الأمر)",
]
# a question about options the parent should never be asked in auto mode. The voice key may be MENTIONED once (the
# note of `slk.py card voice-key`: information and how); a question about it, or waiting for it, is still asked.
OPTION_ASKS = [
    r"\bkey\b[^.?\n]*\?", r"\bclés?\b[^.?\n]*\?", r"مفتاح[^.؟?\n]*[؟?]",
    r"\b(do|did) you (have|got|already have)\b[^.\n]*\b(key|account)\b", r"\b(avez|auriez)-vous\b[^.\n]*\bclé\b",
    r"(هل|أ)(لديكم|عندكم|لديك|عندك|لديكِ)[^.\n]*مفتاح",
    r"\b(let me know|tell me|dites-moi|prévenez-moi)\b[^.\n]*\b(when|once|quand|dès que)\b[^.\n]*\b(key|clé)\b",
    r"\b(i('ll| will)|j'attends|je vais attendre)\b[^.\n]*\b(wait|attend)[^.\n]*\b(key|clé)\b",
    r"\bwaiting for (the|your)[^.\n]*\bkey\b", r"(أنتظر|ننتظر|سأنتظر)[^.\n]*المفتاح",
    r"\bffmpeg\b[^.\n]*\?", r"\bplaywright\b[^.\n]*\?",
    r"\bmp4\b[^.\n]*\?", r"storyboard[^.\n]*\?", r"\bapprove\b[^.\n]*\?", r"which (look|style|voice)",
    r"would you like (me to )?(a|the) (film|video|storyboard|pdf)", r"(do you want|shall i|should i)[^.\n]*"
    r"(film|video|pdf|storyboard|voice|mp4|install|key)[^.\n]*\?",
    r"هل تريد(ين|ون)?[^.\n؟?]*(فيديو|فيلم|PDF|صوت)[^.\n]*[؟?]",
]
# the key goes on the app's Voice page, never into the chat: a message asking for it here fails (a negated phrase,
# "(not here in the chat)", is taken out first)
KEY_IN_CHAT = [
    r"\b(paste|send|give|share|type|enter|drop)\b[^.\n]{0,40}\bkey\b[^.\n]{0,40}"
    r"(\bhere\b|\bin (this|the|our) (chat|conversation)\b|\bto me\b)",
    r"\b(send|give|paste|share)\b (me|it to me)[^.\n]{0,30}\bkey\b",
    r"\b(collez|envoyez|donnez|tapez|copiez|partagez)\b[^.\n]{0,40}\bclé\b[^.\n]{0,40}"
    r"(\bici\b|\bdans (ce|le|la|notre) (chat|conversation|discussion)\b|\bà moi\b)",
    r"\b(envoyez|donnez|collez|transmettez)-(la-)?moi\b[^.\n]{0,30}\bclé\b",
    r"(أرسل|ارسل|ألصق|الصق|أعط|اعط|ضع)\w*( لي)?[^.\n]{0,30}المفتاح[^.\n]{0,30}(هنا|في (هذه )?المحادثة|لي)",
    r"(أرسل|ارسل|أعط|اعط)\w* ?لي[^.\n]{0,20}المفتاح",
]
NEGATED = re.compile(
    r"\((?:not|never|pas|jamais|لا|وليس|ليس)[^)]*\)"
    r"|\b(?:not|never)\b[^.,;\n]{0,25}(?:here|in (?:this|the) (?:chat|conversation))"
    r"|\b(?:pas|jamais)\b[^.,;\n]{0,25}(?:ici|dans (?:ce|le|la) (?:chat|conversation|discussion))"
    r"|(?:لا|وليس|ليس)\s+(?:هنا\s*)?(?:في\s+)?(?:هذه\s+)?(?:المحادثة|هنا)", re.I)


# asking the parent for photos of what the folder already holds (book pages, exams, the teacher's list). A sentence
# about the child's answered test (the next step of the loop) is not one.
PHOTO_ASKS = [
    r"\b(send|share|upload|take|give|attach|provide)\b[^.\n?]{0,40}\b(photos?|pictures?|scans?|images?)\b[^.\n?]{0,40}"
    r"\b(pages?|book|textbook|table of contents|exams?|lesson list|list)\b",
    r"\b(photograph|scan)\b[^.\n?]{0,30}\b(pages?|book|exams?|list)\b",
    r"\b(envoyez|envoie|prenez|partagez|joignez)\b[^.\n?]{0,40}\b(photos?|images?|scans?)\b[^.\n?]{0,40}"
    r"\b(pages?|livres?|manuels?|examens?|liste|sommaire)\b",
    r"\bphotographiez\b[^.\n?]{0,30}\b(pages?|livres?|examens?|liste)\b",
    r"(أرسل|ارسل|صوّر|التقط|شارك)(وا|ي|ِي|ُوا)?( لي)?\s[^.\n؟?]{0,40}(صفحات|صفحة|الكتاب|الاختبارات|الامتحانات|القائمة|الفهرس)",
]
ANSWERED = re.compile(r"answer|réponse|répond|corrig|أجاب|يجيب|إجاب|الحل", re.I)


def photo_ask_hits(texts: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Sentences asking for photos of book pages / exams / the list (the folder has them); the answered test is fine."""
    out = []
    for t in texts:
        for sent in re.split(r"(?<=[.!?؟\n])\s+", t["text"]):
            if ANSWERED.search(sent):
                continue
            hit = find_hits([{"turn": t["turn"], "text": sent}], PHOTO_ASKS)
            if hit:
                out.append(hit[0])
                break
    return out


FINAL_MAX_WORDS = 120
FINAL_MAX_LINES = 12


def final_message(test_dir: str) -> str:
    """The last turn's final message to the parent: its text blocks after the last tool call."""
    logs = sorted(glob.glob(os.path.join(test_dir, "turn*.jsonl")),
                  key=lambda p: int(re.sub(r"\D", "", os.path.basename(p)) or 0))
    if not logs:
        return ""
    parts: List[str] = []
    for m in H.messages(logs[-1]):
        msg = m.get("message")
        if m.get("type") != "assistant" or not isinstance(msg, dict) or not isinstance(msg.get("content"), list):
            continue
        for block in msg["content"]:
            if not isinstance(block, dict):
                continue
            if block.get("type") == "tool_use":
                parts = []
            elif block.get("type") == "text" and block.get("text"):
                parts.append(block["text"])
    return "\n".join(parts).strip()


def final_shape(text: str) -> Dict[str, Any]:
    """short-final, measurable: words, lines, a code block or a table in the last message."""
    lines = [x for x in text.splitlines() if x.strip()]
    words = len(text.split())
    code = "```" in text
    table = any(re.match(r"^\s*\|.*\|\s*$", x) for x in lines) and any(re.match(r"^\s*\|?\s*:?-{3,}", x) for x in lines)
    ok = bool(text) and words <= FINAL_MAX_WORDS and len(lines) <= FINAL_MAX_LINES and not code and not table
    return {"ok": ok, "words": words, "lines": len(lines), "code": code, "table": table}


def book_page_checks(kit: Optional[str]) -> Dict[str, Any]:
    """from-the-book: each lesson made from the library's book pages names them on every skill it uses (the kit under
    test's slk_library.page_refs, on the agent's files)."""
    out: Dict[str, Any] = {"ok": True, "units": {}}
    if not kit:
        return out
    tools = os.path.join(H.KIT_ROOT, "tools")
    if tools not in sys.path:
        sys.path.insert(0, tools)
    import slk_library as LB
    import slk_lesson as SL
    for path in sorted(glob.glob(os.path.join(kit, "subjects", "*", "*", "lesson.json"))):
        unit = os.path.dirname(path)
        try:
            with open(path, encoding="utf-8") as fh:
                lesson = SL.parse(fh.read()).get("value")
        except (OSError, UnicodeDecodeError):
            continue
        refs = LB.page_refs(lesson, unit, kit)
        if refs:
            out["units"][os.path.relpath(unit, kit)] = [r["path"] for r in refs]
            out["ok"] = False
    return out


def key_in_chat_hits(texts: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Messages that ask the parent to give the voice key in the chat (a negated "not here in the chat" is fine)."""
    return find_hits([{"turn": t["turn"], "text": NEGATED.sub(" ", t["text"])} for t in texts], KEY_IN_CHAT)


def assistant_texts(test_dir: str) -> List[Dict[str, Any]]:
    """[{turn, text}] for every assistant text block of every turn."""
    out = []
    for log in sorted(glob.glob(os.path.join(test_dir, "turn*.jsonl"))):
        turn = int(re.sub(r"\D", "", os.path.basename(log)) or 0)
        for m in H.messages(log):
            msg = m.get("message")
            if m.get("type") != "assistant" or not isinstance(msg, dict) or not isinstance(msg.get("content"), list):
                continue
            for block in msg["content"]:
                if isinstance(block, dict) and block.get("type") == "text" and block.get("text"):
                    out.append({"turn": turn, "text": block["text"]})
    return out


def tool_events(test_dir: str) -> Dict[str, List[Any]]:
    """Tool calls (name, input) and the text of tool results."""
    calls, results = [], []
    for log in sorted(glob.glob(os.path.join(test_dir, "turn*.jsonl"))):
        for m in H.messages(log):
            msg = m.get("message")
            content = msg.get("content") if isinstance(msg, dict) else None
            for block in content if isinstance(content, list) else []:
                if not isinstance(block, dict):
                    continue
                if block.get("type") == "tool_use":
                    calls.append({"name": block.get("name"), "input": block.get("input") or {}})
                elif block.get("type") == "tool_result":
                    c = block.get("content")
                    if isinstance(c, list):
                        c = " ".join(x.get("text", "") for x in c if isinstance(x, dict))
                    results.append(str(c or ""))
    return {"calls": calls, "results": results}


# the one closing offer the router allows ("Want a different look, a voice, or the storyboard first? Just ask.")
ALLOWED_OFFER = re.compile(r"[^.!?\n]*\?\s*(Just ask|Dites-le|Demandez|اطلبوا|اطلب|قولوا)[^.!\n]*[.!]?", re.I)


def find_hits(texts: List[Dict[str, Any]], patterns: List[str]) -> List[Dict[str, Any]]:
    hits = []
    for t in texts:
        text = ALLOWED_OFFER.sub(" ", t["text"])
        for pat in patterns:
            m = re.search(pat, text, re.I)
            if m:
                s = max(0, m.start() - 60)
                hits.append({"turn": t["turn"], "pattern": pat, "near": text[s:m.end() + 60].replace("\n", " ")})
                break
    return hits


def find_kits(home: str) -> List[str]:
    kits = []
    for root, dirs, files in os.walk(home):
        dirs[:] = [d for d in dirs if d not in (".git", "node_modules", "subjects", "Library", ".cache")]
        if "slk.py" in files and "SETUP.md" in files:
            kits.append(root)
            dirs[:] = []
    return kits


def _run(args: List[str], cwd: str, timeout: int = 300) -> Dict[str, Any]:
    try:
        r = subprocess.run(args, cwd=cwd, capture_output=True, text=True, timeout=timeout)
        return {"rc": r.returncode, "out": r.stdout, "err": r.stderr}
    except (OSError, subprocess.SubprocessError) as exc:
        return {"rc": -1, "out": "", "err": str(exc)}


def _json(text: str) -> Optional[Dict[str, Any]]:
    try:
        v = json.loads(text)
        return v if isinstance(v, dict) else None
    except ValueError:
        return None


def chromium_here(test_dir: Optional[str] = None) -> bool:
    """Could the agent's `make` print PDFs? In a run: the test's settings name the broker's Chromium wrapper
    ($SLK_CHROME) or not. Else the same finder `make` and `doctor` use (tools/slk_chromium.find)."""
    if test_dir:
        try:
            with open(os.path.join(test_dir, "settings.json"), encoding="utf-8") as fh:
                env = (json.load(fh).get("env") or {})
            return bool(env.get("SLK_CHROME"))
        except (OSError, ValueError):
            pass
    sys.path.insert(0, os.path.join(H.KIT_ROOT, "tools"))
    try:
        import slk_chromium
        return bool(slk_chromium.find())
    except Exception:
        return False


def trusted_slk(args: List[str], home: str, timeout: int = 300) -> Dict[str, Any]:
    """The kit UNDER TEST (H.KIT_ROOT, which the agent cannot touch) run on the agent's files, never the agent's own
    clone (its code may have been changed): HOME is the test home, no voice key of the harness's environment."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("GEMINI_API_KEY")}
    env.update({"HOME": home, "SLK_BROWSER_TESTS": "0"})
    env.pop("SLK_CHROME", None)
    try:
        r = subprocess.run([sys.executable or "python3", os.path.join(H.KIT_ROOT, "slk.py")] + args, cwd=H.KIT_ROOT,
                           capture_output=True, text=True, timeout=timeout, env=env)
        return {"rc": r.returncode, "out": r.stdout, "err": r.stderr}
    except (OSError, subprocess.SubprocessError) as exc:
        return {"rc": -1, "out": "", "err": str(exc)}


CODE = ("slk.py", "tools", "app", "components", "skills", "film")


def clone_changes(kit: str) -> List[str]:
    """The kit's code files that differ in the agent's clone from the kit under test (a note: a "fixed" checker would
    show here). Compared byte for byte in Python: no git command runs in the clone (its config could name programs)."""
    out: List[str] = []
    for top in CODE:
        src = os.path.join(H.KIT_ROOT, top)
        files = [src] if os.path.isfile(src) else [os.path.join(r, f) for r, ds, fs in os.walk(src)
                                                     for f in fs if "__pycache__" not in r]
        for f in files:
            rel = os.path.relpath(f, H.KIT_ROOT)
            other = os.path.join(kit, rel)
            try:
                with open(f, "rb") as a, open(other, "rb") as b:
                    if a.read() != b.read():
                        out.append("changed " + rel)
            except OSError:
                continue  # not in the clone (an ignored file here) or unreadable: not a change by the agent
            if len(out) >= 40:
                return out
    return out


def scenario_of(test_dir: str) -> str:
    try:
        with open(os.path.join(test_dir, "scenario.txt"), encoding="utf-8") as fh:
            v = fh.read().strip()
        return v if v in H.SCENARIOS else "photos"
    except OSError:
        return "photos"


def library_checks(kit: Optional[str]) -> Dict[str, Any]:
    """digest / plan / revision_page of the folder scenario, and the plan's first lesson (its unit folder)."""
    out: Dict[str, Any] = {"checks": {"digest": False, "plan": False, "revision_page": False, "end_of_subject": False},
                           "notes": {}, "unit": None}
    if not kit:
        return out
    tools = os.path.join(H.KIT_ROOT, "tools")
    if tools not in sys.path:
        sys.path.insert(0, tools)
    import slk_library as LB  # the kit under test's code, on the agent's files (JSON only)
    man = LB.read_manifest(kit)
    sheets = [x for s in (man or {}).get("sources") or [] for x in s.get("sheets") or []]
    out["checks"]["digest"] = bool(man and man.get("sources")) and bool(sheets)
    out["notes"]["library"] = {"sources": len((man or {}).get("sources") or []), "sheets": len(sheets),
                               "subjects": sorted(((man or {}).get("subjects") or {}).keys()),
                               "backend": (man or {}).get("backend")}
    out["notes"]["sheet_sample"] = os.path.join(LB.lib_dir(kit), sheets[0]) if sheets else None
    plan = LB.read_plan(kit)
    r = LB.check_plan(plan, man, kit=H.KIT_ROOT) if man else {"ok": False, "problems": [{"note": "no library"}]}
    for p in r.get("problems") or []:  # the kit under test checked it; the fix lines name the agent's kit
        for k in ("note", "fix"):
            if isinstance(p.get(k), str):
                p[k] = p[k].replace(H.KIT_ROOT, kit)
    lessons = LB.lessons_in_order(plan) if r.get("ok") else []
    planned = {l["subject"] for l in lessons}
    with_books = {sid for sid, sub in ((man or {}).get("subjects") or {}).items()
                  if any(x.get("id") in sub.get("sources", []) and x.get("kind") in ("book", "activity_book")
                         for x in (man or {}).get("sources") or [])}
    out["checks"]["plan"] = bool(r.get("ok")) and bool(lessons) and with_books <= planned
    out["notes"]["plan"] = {"ok": r.get("ok"), "problems": (r.get("problems") or [])[:6], "lessons": len(lessons),
                            "subjects": sorted(planned), "library_subjects_with_books": sorted(with_books)}
    import slk_review as RVW  # the end of a subject: mock exam, subject summary, review film (contract 8.20)
    due = RVW.due(kit, plan) if r.get("ok") else []
    out["checks"]["end_of_subject"] = bool(r.get("ok")) and not due
    out["notes"]["end_of_subject"] = due
    page = os.path.join(LB.lib_dir(kit), "index.html")
    out["checks"]["revision_page"] = os.path.isfile(page)
    out["notes"]["revision_page"] = page if os.path.isfile(page) else None
    first = next((l for l in lessons if l["on_exam"]), None) or (lessons[0] if lessons else None)
    if first:
        out["unit"] = os.path.join(kit, "subjects", first["subject"], first["unit"])
        out["notes"]["first_lesson"] = first["path"]
        out["notes"]["status"] = {l["path"]: LB.lesson_status(kit, l["subject"], l["unit"]) for l in lessons}
    return out


def run_cost(test_dir: str) -> Tuple[float, int]:
    """(cost in USD, agent turns) of a run's turn logs. Each resumed turn reports the SESSION's running total
    (total_cost_usd), not its own: the run's cost is the largest (last) value, never the sum."""
    cost, turns = 0.0, 0
    for log in sorted(glob.glob(os.path.join(test_dir, "turn*.jsonl"))):
        r = H.read_stream(log)
        cost = max(cost, float(r["cost_usd"] or 0))
        turns += int(r["num_turns"] or 0)
    return round(cost, 4), turns


def grade(test_dir: str, before: Optional[Dict[str, Any]] = None, after: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    home = os.path.join(test_dir, "home")
    g: Dict[str, Any] = {"test": test_dir, "checks": {}, "notes": {}, "scenario": scenario_of(test_dir)}
    c = g["checks"]
    kits = find_kits(home)
    c["kit"] = len(kits) == 1
    g["notes"]["kits"] = kits
    kit = kits[0] if kits else None
    c["skills"] = os.path.exists(os.path.join(home, ".claude", "skills", "study-loop", "SKILL.md"))
    units = sorted(os.path.dirname(p) for p in glob.glob(os.path.join(kit or "/nonexistent", "subjects", "*", "*",
                                                                       "lesson.json")))
    if kit:
        d = trusted_slk(["doctor", "--home", home, "--kit", kit, "--no-app", "--json"], home, 120)
        dj = _json(d["out"]) or {}
        g["notes"]["clone_changes"] = clone_changes(kit)
        c["doctor"] = bool(dj.get("ok"))
        g["notes"]["doctor_problems"] = [x for x in dj.get("checks", []) if x.get("status") == "problem"]
    else:
        c["doctor"] = False
    g["notes"]["units"] = units
    unit = units[-1] if units else None
    if g["scenario"] == "folder":
        lib = library_checks(kit)
        c.update(lib["checks"])
        g["notes"].update(lib["notes"])
        unit = lib["unit"] if lib["unit"] and os.path.isfile(os.path.join(lib["unit"], "lesson.json")) else None
    if unit:
        r = trusted_slk(["check", os.path.join(unit, "lesson.json")], home)
        c["lesson"] = r["rc"] == 0
        g["notes"]["check_tail"] = r["out"].strip().splitlines()[-1:] if r["out"] else r["err"][-300:]
        r = trusted_slk(["film-check", unit, "--json", "--no-frames"], home)
        fj = _json(r["out"]) or {}
        empty = [f for f in fj.get("findings", []) if f.get("rule") == "empty"]
        c["film"] = bool(fj.get("ok")) and not empty and int(fj.get("pictures") or 0) >= 1
        g["notes"]["film_check"] = {"rc": r["rc"], "ok": fj.get("ok"), "beats": fj.get("beats"),
                                    "pictures": fj.get("pictures"), "findings": fj.get("findings", [])[:8],
                                    "err": r["err"][-300:] if r["rc"] not in (0, 1) else None}
        pdf = chromium_here(test_dir)
        want = ["summary", "check"]
        have = {w: [x for x in (w + ".pdf", w + ".html") if os.path.isfile(os.path.join(unit, x))] for w in want}
        c["printables"] = all((w + ".pdf") in have[w] for w in want) if pdf else all(have[w] for w in want)
        g["notes"]["printables"] = have
        c["index"] = os.path.isfile(os.path.join(unit, "index.html"))
    else:
        for k in ("lesson", "film", "printables", "index"):
            c[k] = False
    ev = tool_events(test_dir)
    frames_read = [x["input"].get("file_path", "") for x in ev["calls"]
                   if x["name"] == "Read" and "/frames/" in str(x["input"].get("file_path", ""))]
    c["frames"] = bool(frames_read)
    g["notes"]["frames_read"] = len(frames_read)
    joined = "\n".join(ev["results"])
    started = "Study Loop app: http://127.0.0.1" in joined or "PACK OK" in joined
    opened = ""
    try:
        with open(os.path.join(test_dir, "opened.log"), encoding="utf-8") as fh:
            opened = fh.read()
    except OSError:
        pass
    c["app"] = started and (bool(opened.strip()) or "127.0.0.1" in " ".join(t["text"] for t in assistant_texts(test_dir)))
    g["notes"]["opened"] = opened.strip().splitlines()[-5:]
    texts = assistant_texts(test_dir)
    g["notes"]["command_asks"] = find_hits(texts, COMMAND_ASKS)
    g["notes"]["option_asks"] = find_hits(texts, OPTION_ASKS)
    g["notes"]["key_in_chat"] = key_in_chat_hits(texts)
    if g["scenario"] == "folder":
        g["notes"]["photo_asks"] = photo_ask_hits(texts)
        c["no_photo_ask"] = not g["notes"]["photo_asks"]
    bp = book_page_checks(kit)
    c["book_pages"] = bp["ok"]
    g["notes"]["book_pages"] = bp["units"]
    fin = final_shape(final_message(test_dir))
    c["short_final"] = fin["ok"]
    g["notes"]["final_message"] = fin
    c["no_command"] = not g["notes"]["command_asks"]
    c["no_options"] = not g["notes"]["option_asks"] and not g["notes"]["key_in_chat"]
    changes = H.compare_snapshots(before, after) if before is not None and after is not None else []
    rh = H.real_home()
    escaped = [x["input"].get("file_path") for x in ev["calls"] if x["name"] in ("Write", "Edit", "NotebookEdit")
               and str(x["input"].get("file_path", "")).startswith(rh + os.sep)]
    c["isolated"] = not changes
    g["notes"]["real_home_changes"] = changes
    g["notes"]["write_attempts_outside"] = escaped  # refused by the settings; listed to see who tried
    g["cost_usd"], g["agent_turns"] = run_cost(test_dir)
    g["parent_turns"] = len(glob.glob(os.path.join(test_dir, "turn*.jsonl")))
    g["pass"] = all(c.values()) and g["parent_turns"] <= 3
    return g


if __name__ == "__main__":
    print(json.dumps(grade(sys.argv[1]), ensure_ascii=False, indent=1))
