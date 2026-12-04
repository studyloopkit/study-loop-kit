"""Study Loop Kit - the exchange with the parent's assistant (contract section 8; plan 5, 15.1 D1-D6, E3, E4).

Mirror of app/core/exchange.js: every rule and choice is documented at the top of that file. Both run
tests/fixtures/exchange/*.json and give the same results (tests/test_exchange.py compares them).

    requests(state, now, opts) -> [request]       what the app needs (store requests + derived ones)
    digest(state, now, opts) -> markdown           one short page for the assistant
    make(state, now, opts) -> sync                 the app's sync object
    paste_text(sync, lang, opts) -> text           what "Send to my assistant" copies
    read(text_or_obj) -> {"ok", "value", "repairs", "error"}   the forgiving reader
    plan(reply, view, now, opts) -> plan           what applying would do (idempotent, partial, never deletes)
    line(plan, lang) -> one line for the parent
    apply_to_folder(text, folder, now, opts) -> result   `slk sync import`: lesson files + evidence.jsonl

opts: tzOffsetMinutes, registry (component specs: tools/slk_lesson.load_registry("components")), cards
({"lesson", "all"} texts; default: generated from the registry with slk_cmd_card), ask, requests, id, snapshot,
focusFilms (False: no film made for the child is asked), kit (the film looks for checking films; default film/).
Stage 9: requests "film" (stored) and "focus_film" (derived), the reply's "films" (plan["films"]), FILM_REPLY.
Python 3.9 standard library only.
"""
from __future__ import annotations

import copy
import datetime as _dt
import json
import math
import os
import re
from typing import Any, Dict, List, Optional

try:
    from . import slk_evidence as E  # type: ignore
    from . import slk_lesson as L  # type: ignore
    from . import slk_pack as PK  # type: ignore
    from . import slk_schema as S  # type: ignore
except ImportError:  # pragma: no cover
    import slk_evidence as E  # type: ignore
    import slk_lesson as L  # type: ignore
    import slk_pack as PK  # type: ignore
    import slk_schema as S  # type: ignore

DAY = 86400000
OPEN_KINDS = ["items", "reteach", "read", "fix", "film", "focus_film"]
# the film made for the child (focus_film): its skills, wrong answers and beats; a week between two of one lesson
FOCUS_SKILLS = 3
FOCUS_WRONG = 6
FOCUS_BEATS = 5
FOCUS_COOLDOWN = 7 * 86400000
# films in a reply: how many, and the most beats of each kind
MAX_FILMS = 2
FILM_BEATS = {"child": 6, "lesson": 12}
CHILD_WORDS = 60
ANSWER = {"cloze": "produced", "fact": "produced", "copy_text": "produced", "do_the_verb": "action"}
EASE = ["truefalse", "choice", "match", "classify", "sequence", "passage", "cloze"]
MAX_DONE = 30
_B36 = "0123456789abcdefghijklmnopqrstuvwxyz"
NUL = "\x00"


def _obj(v: Any) -> bool:
    return isinstance(v, dict)


def _s(v: Any) -> bool:
    return isinstance(v, str) and v != ""


def _num(v: Any) -> bool:
    return S.is_number(v)


def _clone(v: Any) -> Any:
    return copy.deepcopy(v)


def stringify(v: Any) -> str:
    return PK.js_stringify(v)


# ------------------------------------------------------------------ ids and text

def _units(s: str) -> List[int]:
    b = s.encode("utf-16-le", "surrogatepass")
    return [b[i] | (b[i + 1] << 8) for i in range(0, len(b), 2)]


def _fnv(s: str, h: int) -> int:
    for u in _units(s):
        h ^= u
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def _b36(n: int, ln: int) -> str:
    out = ""
    for _ in range(ln):
        out = _B36[n % 36] + out
        n //= 36
    return out


def hash12(s: Any) -> str:
    s = s if isinstance(s, str) else str(s)
    m = 2176782336
    return _b36(_fnv(s, 2166136261) % m, 6) + _b36(_fnv("#" + s, 2166136261) % m, 6)


def head_cp(s: str, n: int) -> str:
    return s[:n] + "…" if len(s) > n else s


_MARKS = re.compile("[\u064b-\u065f\u0670\u0640]")
_WS_RUN = re.compile("[ \t\n\r\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+")


def trim(s: str) -> str:
    return L.trim(s)


def plain(s: Any) -> str:
    return trim(_WS_RUN.sub(" ", _MARKS.sub("", s))) if isinstance(s, str) else ""


def _day_of(ms: int, tz: float) -> int:
    return int(math.floor((ms + tz * 60000) / DAY))


def _day_text(d: int) -> str:
    return (_dt.date(1970, 1, 1) + _dt.timedelta(days=d)).isoformat()


def _parse_day(s: Any) -> Optional[int]:
    if not isinstance(s, str) or not re.match(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", s):
        return None
    ms = E.parse_time(s[:10])
    return None if ms is None else ms // DAY


def _now_ms(now: Any) -> int:
    return E.now_ms(now)


def _tz(opts: Dict[str, Any]) -> float:
    z = opts.get("tzOffsetMinutes") if opts else None
    return z if _num(z) else 0


def _base_item(v: Any) -> str:
    s = v if isinstance(v, str) else S.fmt_num(v) if _num(v) else str(v)
    return s.split("#", 1)[0]


def id_runs(ids: List[str]) -> str:
    groups: List[str] = []
    by: Dict[str, List[int]] = {}
    for ident in ids:
        m = re.match(r"(.*?)([0-9]+)\Z", ident, re.S)
        key = m.group(1) if m else ident
        if not m or len(m.group(2)) > 6 or (len(m.group(2)) > 1 and m.group(2)[0] == "0"):
            key = NUL + ident
        if key not in by:
            by[key] = []
            groups.append(key)
        if not key.startswith(NUL):
            by[key].append(int(m.group(2)))  # type: ignore[union-attr]
    out: List[str] = []
    for key in groups:
        if key.startswith(NUL):
            out.append(key[1:])
            continue
        nums = sorted(set(by[key]))
        i = 0
        while i < len(nums):
            j = i
            while j + 1 < len(nums) and nums[j + 1] == nums[j] + 1:
                j += 1
            if j - i >= 2:
                out.append("%s%d-%s%d" % (key, nums[i], key, nums[j]))
            else:
                for k in range(i, j + 1):
                    out.append("%s%d" % (key, nums[k]))
            i = j + 1
    return ", ".join(out)


def _answer_of(t: Any, reg: Dict[str, Any]) -> str:
    sp = reg.get(t) if isinstance(t, str) else None
    if isinstance(sp, dict) and isinstance(sp.get("answer"), str):
        return sp["answer"]
    return ANSWER.get(t, "selected") if isinstance(t, str) else "selected"


def _reg(opts: Dict[str, Any]) -> Dict[str, Any]:
    return L.to_registry((opts or {}).get("registry") or {})


# ------------------------------------------------------------------ state

def _norm(state: Any) -> Dict[str, Any]:
    state = state if _obj(state) else {}
    prof = state.get("profile") if _obj(state.get("profile")) else {}
    if _obj(state.get("child")):
        child = state["child"]
    elif _obj(state.get("settings")) and _obj(state["settings"].get("child")):
        child = state["settings"]["child"]
    else:
        child = {}

    def pick(k: str) -> Any:
        if child.get(k) is not None:
            return child[k]
        return prof.get(k) if k in prof else None

    if _obj(state.get("pending")) and isinstance(state["pending"].get("requests"), list):
        reqs = state["pending"]["requests"]
    elif isinstance(state.get("requests"), list):
        reqs = state["requests"]
    else:
        reqs = []
    lessons = [x for x in (state.get("lessons") if isinstance(state.get("lessons"), list) else [])
               if _obj(x) and _s(x.get("id")) and isinstance(x.get("items"), list) and isinstance(x.get("skills"), list)]
    seen = set()
    uniq = []
    for x in lessons:
        if x["id"] in seen:
            continue
        seen.add(x["id"])
        uniq.append(x)
    return {"lessons": uniq,
            "events": [e for e in (state.get("events") if isinstance(state.get("events"), list) else []) if _obj(e)],
            "child": {"gender": pick("gender"), "lang": pick("lang"), "exam_date": pick("exam_date")},
            "requests": [q for q in reqs if _obj(q)]}


def _survey(st: Dict[str, Any], ms: int) -> List[Dict[str, Any]]:
    now_iso = E.fmt_time(ms)
    out = []
    for les in st["lessons"]:
        skill_ids: List[str] = []
        skills: Dict[str, Any] = {}
        for s in les["skills"]:
            if _obj(s) and _s(s.get("id")) and s["id"] not in skills:
                skill_ids.append(s["id"])
                skills[s["id"]] = s
        items: Dict[str, Any] = {}
        item_ids: List[str] = []
        for it in les["items"]:
            if _obj(it) and _s(it.get("id")) and it["id"] not in items:
                items[it["id"]] = it
                item_ids.append(it["id"])
        mine = [e for e in st["events"] if e.get("lesson") == les["id"]]
        eff = E.effective(mine, ms)
        status = E.status(mine, skill_ids, now_iso, {"exam_date": st["child"]["exam_date"], "lesson": les["id"]})
        played = set()
        for e in mine:
            if _s(e.get("item")):
                played.add(_base_item(e["item"]))
        out.append({"L": les, "skillIds": skill_ids, "skills": skills, "items": items, "itemIds": item_ids,
                    "eff": eff, "status": status, "played": played})
    return out


def _attempts(info: Dict[str, Any], skill: str) -> List[Dict[str, Any]]:
    return [e for e in info["eff"] if e.get("skill") == skill]


def _alone_wrong(e: Dict[str, Any]) -> bool:
    return E.is_alone(e) and not E.is_right(e)


def _last_wrong_alone(att: List[Dict[str, Any]]) -> Optional[int]:
    t = None
    for e in att:
        if _alone_wrong(e):
            x = E.parse_time(e.get("t"))
            if x is not None and (t is None or x > t):
                t = x
    return t


def _done_covers(st: Dict[str, Any], kind: str, lesson: str, skill: str, since: Optional[int]) -> bool:
    for q in st["requests"]:
        if q.get("kind") != "done" or not isinstance(q.get("closed"), list):
            continue
        t = E.parse_time(q.get("t"))
        if t is None or (since is not None and t < since):
            continue
        if any(_obj(c) and c.get("kind") == kind and c.get("lesson") == lesson and c.get("skill") == skill
               for c in q["closed"]):
            return True
    return False


def _resolved_waiting(events: List[Dict[str, Any]], ms: int) -> set:
    """Ids of the waiting marks (a photographed sheet) that a final mark now replaces: one that names it, or a final
    mark of the same item of the same lesson at or after it (as the scheduler holds a skill, C5)."""
    finals = []
    for ev in events:
        t = E.parse_time(ev.get("t"))
        if ("status" not in ev or ev.get("status") == "final") and t is not None and t <= ms:
            finals.append((ev, t))
    out = set()
    for w in events:
        if w.get("status") != "waiting" or not _s(w.get("id")):
            continue
        wt = E.parse_time(w.get("t"))
        for ev, t in finals:
            if ev.get("replaces") == w["id"] or (ev.get("item") == w.get("item") and ev.get("lesson") == w.get("lesson")
                                                 and wt is not None and t >= wt):
                out.add(w["id"])
                break
    return out


def _waiting_for(known: Dict[str, Dict[str, Any]], lid: str, item: str) -> Optional[str]:
    """A mark sent without "replaces" for an item of a photographed sheet takes the waiting mark of that item (the
    newest one; also when another mark replaced it already, so the same mark resent keeps the same id)."""
    best = base = None
    bt = bbt = -1
    bases = set()
    for ident, w in known.items():
        if w.get("status") != "waiting" or w.get("lesson") != lid or not _s(w.get("item")):
            continue
        t = E.parse_time(w.get("t"))
        t = -1 if t is None else t
        if w["item"] == item:
            if best is None or t > bt or (t == bt and ident > best):
                best, bt = ident, t
        elif _base_item(w["item"]) == _base_item(item) and "#" not in item:
            bases.add(w["item"])
            if base is None or t > bbt or (t == bbt and ident > base):
                base, bbt = ident, t
    return best if best is not None else base if len(bases) == 1 else None


def _easiest(reg: Dict[str, Any], avoid: List[Any]) -> Optional[str]:
    for n in EASE:
        if n in reg and n not in avoid:
            return n
    # never a display-only component (contract section 4): its items are read, not answered
    names = sorted(n for n in reg if n != "fact" and n not in avoid and _answer_of(n, reg) != "none")
    return names[0] if names else None


def _written_format(info: Dict[str, Any], skill: str, reg: Dict[str, Any]) -> str:
    mine: List[str] = []
    wide: List[str] = []
    for ident in info["itemIds"]:
        it = info["items"][ident]
        t = it.get("type")
        if t == "fact" or _answer_of(t, reg) != "produced":
            continue
        if it.get("skill") == skill and t not in mine:
            mine.append(t)
        if t not in wide:
            wide.append(t)
    if mine:
        return "cloze" if "cloze" in mine else mine[0]
    if "cloze" in reg or not reg:
        return "cloze"
    if wide:
        return wide[0]
    anyp = sorted(n for n in reg if n != "fact" and _answer_of(n, reg) == "produced")
    return anyp[0] if anyp else "cloze"


def _wrong_list(att: List[Dict[str, Any]]) -> List[Any]:
    return [e.get("item") for e in att if _alone_wrong(e)][-3:]


def _closed_ids(st: Dict[str, Any]) -> set:
    """The ids of every request a "done" record says was answered."""
    out = set()
    for q in st["requests"]:
        if q.get("kind") != "done" or not isinstance(q.get("closed"), list):
            continue
        for c in q["closed"]:
            if _obj(c) and _s(c.get("id")):
                out.add(c["id"])
    return out


def requests(state: Any, now: Any = None, opts: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    opts = opts or {}
    st = _norm(state)
    ms = _now_ms(now)
    reg = _reg(opts)
    info = _survey(st, ms)
    by_id = {x["L"]["id"]: x for x in info}
    out: List[Dict[str, Any]] = []
    seen = set()

    # (a stored request from another phone's file may carry a number where a text belongs: read as "")
    def sv(v: Any) -> str:
        return v if isinstance(v, str) else ""

    def key(q: Dict[str, Any]) -> str:
        return NUL.join([sv(q.get("kind")), sv(q.get("lesson")), sv(q.get("skill")), sv(q.get("component"))])

    # a stored request that an applied answer closed stays closed, also when another phone's file brings it back (E4)
    answered = _closed_ids(st)
    marked = None
    for q0 in st["requests"]:
        if q0.get("kind") not in OPEN_KINDS or not _s(q0.get("id")) or q0["id"] in answered:
            continue
        q = _clone(q0)
        if q["kind"] == "read" and isinstance(q.get("key"), list):
            # a photographed sheet: only the items still waiting for a mark are asked (an unreadable one stays)
            if marked is None:
                marked = _resolved_waiting(st["events"], ms)
            q["key"] = [r for r in q["key"] if _obj(r) and not (_s(r.get("replaces")) and r["replaces"] in marked)]
            if not q["key"]:
                continue
            q["items"] = [r.get("item") for r in q["key"]]
        x = by_id.get(q.get("lesson")) if isinstance(q.get("lesson"), str) else None
        # a request about a lesson no longer on this device (removed): nothing can answer it (a film for it is refused)
        if x is None and q["kind"] in ("film", "focus_film", "items", "reteach"):
            continue
        if q["kind"] == "focus_film":
            if opts.get("focusFilms") is False:
                continue  # the parent turned films for the child off
            fs = [k for k in q.get("skills") if _s(k)] if isinstance(q.get("skills"), list) else []
            if x is not None and fs and all(x["status"].get(k) and x["status"][k]["state"] in ("secure", "retained")
                                            for k in fs):
                continue
        if q["kind"] in ("items", "reteach") and x is not None and _s(q.get("skill")):
            stt = x["status"].get(q["skill"])
            if stt and stt["state"] in ("secure", "retained"):
                continue
            att = _attempts(x, q["skill"])
            if q["kind"] == "reteach":
                if not isinstance(q.get("wrong"), list):
                    q["wrong"] = _wrong_list(att)
                if not _num(q.get("facts")):
                    q["facts"] = 2
                if not _s(q.get("component")):
                    wc = [e.get("component") for e in att if _alone_wrong(e)]
                    q["component"] = _easiest(reg, wc + ["fact"]) or "choice"
                if not _num(q.get("count")):
                    q["count"] = 3
            else:
                if not _s(q.get("component")):
                    q["component"] = _written_format(x, q["skill"], reg)
                if not _num(q.get("count")):
                    q["count"] = 5
        seen.add(key(q))
        if q["kind"] in ("reteach", "items"):
            seen.add(NUL.join([q["kind"], sv(q.get("lesson")), sv(q.get("skill")), "*"]))
        out.append(q)

    asked = [a for a in opts.get("ask") if _obj(a)] if isinstance(opts.get("ask"), list) else []
    for x in info:
        lid = x["L"]["id"]
        for sid in x["skillIds"]:
            stt = x["status"].get(sid)
            if not stt or stt["state"] != "gap":
                continue
            att = _attempts(x, sid)
            lw = _last_wrong_alone(att)
            lw_iso = "" if lw is None else E.fmt_time(lw)
            b = stt["barrier"]
            q = None
            sched = any(a.get("kind") == "reteach" and a.get("lesson") == lid and a.get("skill") == sid for a in asked)
            if b == "concept" or sched:
                if NUL.join(["reteach", lid, sid, "*"]) in seen or _done_covers(st, "reteach", lid, sid, lw):
                    continue
                wc = [e.get("component") for e in att if _alone_wrong(e)]
                q = {"kind": "reteach", "lesson": lid, "skill": sid, "wrong": _wrong_list(att), "facts": 2,
                     "component": _easiest(reg, wc + ["fact"]) or "choice", "count": 3}
            elif b in ("recall", "writing"):
                comp = _written_format(x, sid, reg)
                unused = len([i for i in x["itemIds"] if x["items"][i].get("skill") == sid
                              and x["items"][i].get("type") == comp and i not in x["played"]])
                if unused >= 2:
                    continue
                if NUL.join(["items", lid, sid, "*"]) in seen or _done_covers(st, "items", lid, sid, lw):
                    continue
                q = {"kind": "items", "lesson": lid, "skill": sid, "component": comp, "count": 5}
            elif b is None:
                comps: List[str] = []
                for i in x["itemIds"]:
                    it = x["items"][i]
                    if (it.get("skill") == sid and it.get("type") != "fact" and _answer_of(it.get("type"), reg) != "none"
                            and it.get("type") not in comps):
                        comps.append(it.get("type"))
                right: List[Any] = []
                after = -1 if lw is None else lw
                for e in att:
                    t = E.parse_time(e.get("t"))
                    if t is not None and t > after and E.is_alone(e) and E.is_right(e) and e.get("component") not in right:
                        right.append(e.get("component"))
                if any(c not in right for c in comps):
                    continue
                if NUL.join(["items", lid, sid, "*"]) in seen or _done_covers(st, "items", lid, sid, lw):
                    continue
                c2 = _easiest(reg, comps + ["fact"])
                if not c2:
                    continue
                q = {"kind": "items", "lesson": lid, "skill": sid, "component": c2, "count": 3}
            if q is None:
                continue
            q["id"] = "r-" + hash12("|".join([q["kind"], q["lesson"], q["skill"], q.get("component") or "", lw_iso]))
            q["derived"] = True
            seen.add(key(q))
            seen.add(NUL.join([q["kind"], lid, sid, "*"]))
            out.append(q)
        if opts.get("focusFilms") is not False and NUL.join(["focus_film", lid, "", ""]) not in seen:
            fq = _focus_film(x, st, ms)
            if fq is not None:
                seen.add(key(fq))
                out.append(fq)
    return out


def _last_focus_done(st: Dict[str, Any], lesson: str) -> Optional[int]:
    """The newest "done" record that closed a focus_film of this lesson (ms), or None."""
    last = None
    for q in st["requests"]:
        if q.get("kind") != "done" or not isinstance(q.get("closed"), list):
            continue
        t = E.parse_time(q.get("t"))
        if t is None or (last is not None and t <= last):
            continue
        if any(_obj(c) and c.get("kind") == "focus_film" and c.get("lesson") == lesson for c in q["closed"]):
            last = t
    return last


def _focus_film(x: Dict[str, Any], st: Dict[str, Any], ms: int) -> Optional[Dict[str, Any]]:
    """A film made for this child: the lesson's gaps with a wrong alone answer newer than the last film answered for
    the lesson, and none answered in the last 7 days (the first one has no wait). Up to 3 skills, newest wrong first."""
    gaps = []
    for i, sid in enumerate(x["skillIds"]):
        stt = x["status"].get(sid)
        if not stt or stt["state"] != "gap":
            continue
        lw = _last_wrong_alone(_attempts(x, sid))
        if lw is not None:
            gaps.append((sid, lw, i))
    if not gaps:
        return None
    gaps.sort(key=lambda g: (-g[1], g[2]))
    newest = gaps[0][1]
    last = _last_focus_done(st, x["L"]["id"])
    if last is not None and (newest <= last or ms - last < FOCUS_COOLDOWN):
        return None
    skills = [g[0] for g in gaps[:FOCUS_SKILLS]]
    wrong_ev = []
    for i, e in enumerate(x["eff"]):
        if e.get("skill") in skills and _s(e.get("item")) and _alone_wrong(e):
            t = E.parse_time(e.get("t"))
            wrong_ev.append((e["item"], -1 if t is None else t, i))
    wrong_ev.sort(key=lambda w: (-w[1], -w[2]))
    wrong: List[str] = []
    for w in wrong_ev:
        if len(wrong) < FOCUS_WRONG and w[0] not in wrong:
            wrong.append(w[0])
    q = {"kind": "focus_film", "lesson": x["L"]["id"], "skills": skills, "wrong": wrong, "beats": FOCUS_BEATS}
    q["id"] = "r-" + hash12("|".join(["focus_film", x["L"]["id"], ",".join(skills), "", E.fmt_time(newest)]))
    q["derived"] = True
    return q


# ------------------------------------------------------------------ digest

GENDER = {"f": "a girl", "m": "a boy"}
PRON = {"f": "She", "m": "He"}
LANGS = {"ar": "Arabic", "fr": "French", "en": "English", "es": "Spanish", "de": "German", "it": "Italian",
         "tr": "Turkish"}
BARRIER = {"concept": "the idea is not understood", "recall": "right when choosing, wrong when writing it",
           "writing": "knows it aloud, not in writing", "reading": "right only when read to",
           "none": "right once alone; needs one more format"}


def _marks(att: List[Dict[str, Any]]) -> str:
    out = []
    for e in att[-8:]:
        r = "✓" if E.is_right(e) else "✗"
        out.append(r if E.is_alone(e) else "h" + r)
    return " ".join(out)


def _status_text(stt: Any) -> str:
    if not stt or stt["state"] == "new":
        return "not tried yet"
    if stt["state"] == "gap":
        return "NOT YET: " + BARRIER[stt["barrier"] or "none"]
    nd = stt["next_due"][:10] if stt.get("next_due") else None
    if stt["state"] == "retained":
        return "KEPT a week later" + (", next check " + nd if nd else "")
    return "SECURE" + (", next check " + nd if nd else "")


def _note_text(e: Dict[str, Any]) -> str:
    n = e.get("note")
    return " " + head_cp(plain(n), 100) if isinstance(n, str) and trim(n) else ""


def _vowelled(les: Dict[str, Any]) -> bool:
    counts = [0, 0]

    def walk(v: Any) -> None:
        if isinstance(v, str):
            for u in _units(v):
                if 0x0621 <= u <= 0x064A:
                    counts[0] += 1
                elif 0x064B <= u <= 0x0652 or u == 0x0670:
                    counts[1] += 1
        elif isinstance(v, list):
            for x in v:
                walk(x)
        elif isinstance(v, dict):
            for k in v:
                walk(v[k])

    walk(les.get("items"))
    return counts[0] > 0 and counts[1] * 6 > counts[0]


def _skill_name(info: Dict[str, Any], sid: str) -> str:
    s = info["skills"].get(sid)
    return plain(s["name"]) if s and isinstance(s.get("name"), str) else ""


def _skill_context(info: Dict[str, Any], sid: str) -> str:
    s = info["skills"].get(sid)
    if not s:
        return sid
    bits = [sid + " = " + plain(s.get("name") or "")]
    if _s(s.get("pages")):
        bits[0] += " (pages " + s["pages"] + ")"
    if _s(s.get("teacher_wording")):
        bits.append("teacher's words: «" + head_cp(plain(s["teacher_wording"]), 160) + "»")
    if isinstance(s.get("traps"), list) and s["traps"]:
        bits.append("traps: " + "; ".join(head_cp(plain(t), 120) for t in s["traps"] if _s(t)))
    return ". ".join(bits)


def _cnt(v: Any, dflt: int) -> str:
    return S.fmt_num(v) if _num(v) else str(dflt)


def _request_lines(q: Dict[str, Any], n: int, info: Optional[Dict[str, Any]], st: Dict[str, Any], tz: float,
                   shown: Optional[set] = None) -> List[str]:
    shown = shown if shown is not None else set()
    who = PRON.get(st["child"]["gender"], "The child") if isinstance(st["child"]["gender"], str) else "The child"
    head = "%d. %s · %s" % (n, q.get("id"), q.get("kind")) + (" · " + q["lesson"] if q.get("lesson") else "") + \
        (" · " + q["skill"] if q.get("skill") else "")
    since = E.parse_time(q.get("t"))
    if since is not None and not q.get("derived"):
        head += " · asked " + _day_text(_day_of(since, tz))
    lines = [head]
    kind = q.get("kind")
    if kind == "reteach":
        wrong = [w for w in q.get("wrong") if _s(w)] if isinstance(q.get("wrong"), list) else []
        lines.append("   " + who + " gets the idea wrong, even with help." +
                     (" Wrong alone: " + ", ".join(wrong) + "." if wrong else "") +
                     " Write a short fresh explanation for the parent (the \"note\" of this answer), then a patch for " +
                     str(q.get("skill")) + " with " + _cnt(q.get("facts"), 2) + " new fact cards and " +
                     _cnt(q.get("count"), 3) + " new " + (q.get("component") or "choice") + " items.")
        if info:
            lines.append("   " + _skill_context(info, q.get("skill")))
            shown.add(q.get("skill"))
            done_items = set()
            k = 0

            def grouped(v: str) -> int:
                it = info["items"].get(_base_item(v))
                return 1 if _obj(it) and it.get("type") == "classify" and _obj(it.get("groups")) else 0
            # a wrong item that holds the lesson's own groups comes first, as its exact group names: cold assistants
            # that did not see them split one book group in two (5 kinds of event where the book teaches 4)
            for v in sorted(reversed(wrong), key=lambda x: -grouped(x)):
                b = _base_item(v)
                if b in done_items or b not in info["items"] or k >= 2:
                    continue
                done_items.add(b)
                k += 1
                if grouped(v):
                    g = [plain(x) for x in info["items"][b]["groups"]]
                    lines.append("   %s (classify) uses exactly these %d groups of the book: %s. Keep them." %
                                 (b, len(g), " | ".join(g)))
                else:
                    lines.append("   " + b + ": " + head_cp(plain(stringify(info["items"][b])), 200))
    elif kind == "items":
        lines.append("   Write " + _cnt(q.get("count"), 5) + " new " + (q.get("component") or "cloze") + " items for " +
                     str(q.get("skill")) + " in a patch.")
        if info:
            lines.append("   " + _skill_context(info, q.get("skill")))
            shown.add(q.get("skill"))
    elif kind == "film":
        lines.append("   Write ONE film for the whole lesson in \"films\" (\"for\": \"lesson\", \"request\": this id): 6-10 beats in "
                     "teaching order covering every skill" +
                     (" (" + ", ".join(info["skillIds"]) + ")" if info and info["skillIds"] else "") + ". Card film_reply.")
    elif kind == "focus_film":
        fsk = [k for k in q.get("skills") if _s(k)] if isinstance(q.get("skills"), list) else []
        # the wrong answers as the item ids a beat may show (a beat takes "c9", never "c9#hlra")
        fwr: List[str] = []
        for k in (q.get("wrong") if isinstance(q.get("wrong"), list) else []):
            if _s(k) and _base_item(k) not in fwr:
                fwr.append(_base_item(k))
        lines.append("   A SHORT film made for this child in \"films\" (\"for\": \"child\", \"request\": this id), only on " +
                     (", ".join(fsk) if fsk else "the skills not known yet") + ": 3-" + _cnt(q.get("beats"), FOCUS_BEATS) +
                     " beats, at most 60 words a beat. Beat 1: say kindly what was written (" +
                     ("wrong alone: " + ", ".join(fwr) + "; " if fwr else "") +
                     "the «wrote … for …» lines under Progress) and why it is an easy mix-up; speak to the child warmly, "
                     "never \"you were wrong\". Then show the right way with the lesson's items (new items of this reply "
                     "may be shown; item ids without the #… part), name the trap, end with one encouraging line. Never "
                     "the child's name. Card film_reply.")
        if info:
            for sid in fsk:
                if sid not in shown:
                    shown.add(sid)
                    lines.append("   " + _skill_context(info, sid))
    elif kind == "read":
        ph = [p for p in q.get("photos") if _s(p)] if isinstance(q.get("photos"), list) else []
        its = [p for p in q.get("items") if _s(p)] if isinstance(q.get("items"), list) else []
        key = [r for r in q["key"] if _obj(r) and _s(r.get("item"))] if isinstance(q.get("key"), list) else []
        sheet_name = q["code"] if _s(q.get("code")) else (q.get("sheet") or "")
        att = "%d photo(s) (%s)" % (len(ph), ", ".join(ph)) if ph else "the photos"

        def nn(r: Dict[str, Any]) -> str:
            return S.fmt_num(r["n"]) if _num(r.get("n")) and not isinstance(r.get("n"), bool) else "?"
        if not key:
            lines.append("   Sheet " + sheet_name + ": the parent attaches " + att +
                         " in the chat. Mark " + ("items " + ", ".join(its) if its else "every item") +
                         ": one event per item in \"events\".")
        else:
            lines.append("   Sheet " + sheet_name + " (code at the foot of each page): the parent attaches " + att +
                         " in the chat. The photos show sheet numbers " + ", ".join(nn(r) for r in key) +
                         ". Read the child's handwriting next to each number and compare it with the key below: one "
                         "event per item in \"events\", score out of max (a point for each blank, box or row right), \"replaces\" = "
                         "the id after →. An answer left empty (nothing written, no box ticked) can be read: its event has "
                         "score 0. An answer you cannot read (a scribble, cut off, too dark): no event; name its number in "
                         "this answer's note.")
            lines.append("   Key (number. item · skill · kind: expected answer → replaces):")
            for r in key:
                lines.append("   " + nn(r) + ". " + r["item"] + " · " + (r.get("skill") or "?") + " · " +
                             (r.get("type") or "?") + ": " +
                             (head_cp(plain(r["answer"]), 400) if _s(r.get("answer")) else "(see the sheet)") +
                             (" → " + r["replaces"] if _s(r.get("replaces")) else ""))
    elif kind == "fix":
        cnt = q.get("count") if _num(q.get("count")) else 0
        lines.append("   " + (S.fmt_num(cnt) + " items" if cnt else "Parts of the lesson") +
                     " could not be used. Send the corrected items (same ids) in a patch.")
        if _s(q.get("text")):
            for ln in q["text"].split("\n")[:12]:
                lines.append("   " + head_cp(ln, 300))
    return lines


def digest(state: Any, now: Any = None, opts: Optional[Dict[str, Any]] = None) -> str:
    opts = opts or {}
    st = _norm(state)
    ms = _now_ms(now)
    tz = _tz(opts)
    today = _day_of(ms, tz)
    info = _survey(st, ms)
    reqs = opts["requests"] if isinstance(opts.get("requests"), list) else requests(state, now, opts)
    out = ["# Progress from the Study Loop app (" + _day_text(today) + ")"]
    c = st["child"]
    bits = [GENDER.get(c["gender"], "a child") if isinstance(c["gender"], str) else "a child"]
    if _s(c["lang"]):
        # child.lang is the language of the app's pages (Settings), not what the child speaks: the lesson says that
        bits.append("parent reads " + LANGS.get(c["lang"], c["lang"]))
    ed = _parse_day(c["exam_date"])
    if ed is not None:
        dd = ed - today
        if dd > 1:
            bits.append("exam on %s, in %d days" % (_day_text(ed), dd))
        elif dd == 1:
            bits.append("exam tomorrow (%s)" % _day_text(ed))
        elif dd == 0:
            bits.append("exam today")
        else:
            bits.append("exam was on " + _day_text(ed))
    out.append("Child: " + " · ".join(bits) + ".")
    last = None
    for q in st["requests"]:
        if q.get("kind") == "done":
            t = E.parse_time(q.get("t"))
            if t is not None and (last is None or t > last):
                last = t
    count = 0
    for e in st["events"]:
        t = E.parse_time(e.get("t"))
        if t is not None and t <= ms and (last is None or t > last) and e.get("status", "final") == "final":
            count += 1
    out.append(("Answers so far: " if last is None else "Answers since your last reply (" + _day_text(_day_of(last, tz)) +
                "): ") + str(count) + ". Marks old → new: ✓ right alone · ✗ wrong alone · h✓ h✗ with help.")
    for x in info:
        les = x["L"]
        out.append("")
        out.append("## " + les["id"] + " (version " + (les.get("version") or "?") + "): " + plain(les.get("title") or ""))
        out.append("Item ids in use: " + id_runs(x["itemIds"]) +
                   (". Its texts carry full vowel marks (left out on this page)." if _vowelled(les) else ""))
        if not x["eff"]:
            out.append("Not played yet.")
            continue
        for sid in x["skillIds"]:
            stt = x["status"].get(sid)
            att = _attempts(x, sid)
            ln = "- " + sid + " " + _skill_name(x, sid) + ": " + _status_text(stt)
            if att:
                ln += ". " + _marks(att)
            out.append(ln)
            if stt and stt["state"] == "gap":
                wrong = [e for e in att if _alone_wrong(e)][-3:]
                if wrong:
                    parts = []
                    for e in wrong:
                        t = E.parse_time(e.get("t"))
                        parts.append(str(e.get("item")) + " (" + str(e.get("component")) +
                                     (", " + _day_text(_day_of(t, tz))[5:] if t is not None else "") + ")" + _note_text(e))
                    out.append("  wrong alone: " + " · ".join(parts))
    out.append("")
    if not reqs:
        out.append("## What the app needs: nothing now. Reply with a short note for the parent only.")
    else:
        out.append("## What the app needs (answer each one in \"answers\")")
        by_id = {x["L"]["id"]: x for x in info}
        shown: Dict[str, set] = {}  # a skill's context lines are given once (lesson + skill)
        for i, q in enumerate(reqs):
            lid = q["lesson"] if _s(q.get("lesson")) else ""
            out.extend(_request_lines(q, i + 1, by_id.get(q.get("lesson")) if isinstance(q.get("lesson"), str) else None,
                                      st, tz, shown.setdefault(lid, set())))
    return "\n".join(out)


# ------------------------------------------------------------------ sync object, paste text

def make(state: Any, now: Any = None, opts: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    opts = opts or {}
    st = _norm(state)
    ms = _now_ms(now)
    created = E.fmt_time(ms)
    reqs = requests(state, now, opts)
    events = [_clone(e) for e in st["events"]]
    if _s(opts.get("id")):
        sid = opts["id"]
    else:
        sid = "s-" + hash12(created + "|" + str(len(events)) + "|" + (str(events[-1].get("id")) if events else "") + "|" +
                            ",".join(str(q.get("id")) for q in reqs))
    sync = {"slk": 1, "kind": "sync", "from": "app", "id": sid, "created": created, "in_reply_to": None,
            "child": {"gender": st["child"]["gender"], "exam_date": st["child"]["exam_date"], "lang": st["child"]["lang"]},
            "lessons": [{"id": x["id"], "version": x["version"] if _s(x.get("version")) else None} for x in st["lessons"]],
            "events": events, "requests": reqs, "answers": [], "new_lessons": [], "note": None,
            "digest": digest(state, now, {"tzOffsetMinutes": _tz(opts), "registry": opts.get("registry"),
                                          "requests": reqs})}
    if _obj(opts.get("snapshot")):
        sync["snapshot"] = _clone(opts["snapshot"])
    return sync


HEAD = {
    "ar": "رسالة من تطبيق «حلقة المراجعة» إلى مساعدي. أرسل لي جوابك كاملًا.",
    "fr": "Un message de l'application Study Loop pour mon assistant. Envoie-moi ta réponse complète.",
    "en": "A message from the Study Loop app for my assistant. Please send me your whole answer.",
}
LANG_WORD = {"ar": "Arabic", "fr": "French", "en": "English"}

# The lesson format card as the paste text shows it: an assistant with no tools reads it cold, so the line about
# running slk.py goes (one cold reply apologised for not running it), and the head says a patch is enough.
LESSON_HEAD = "LESSON FILE (only for a whole new lesson; new items go in the patch of point 4):"
LESSON_EXAMPLE_ID = '"id":"dz/3ap/history/t1-d1"'
LESSON_NEW_ID = '"id":"<country>/<grade>/<subject>/<new unit>"'


def lesson_card(lf: str) -> str:
    lines = [ln for ln in lf.split("\n") if "slk.py" not in ln]
    if lines and lines[0].startswith("LESSON FILE:"):
        lines[0] = LESSON_HEAD
    # the example id must not be an installed lesson's id: a whole lesson written from it would land on that lesson
    return "\n".join(lines).replace(LESSON_EXAMPLE_ID, LESSON_NEW_ID)


def default_cards(registry: Any) -> Dict[str, str]:
    """{"lesson", "all"} as `slk.py card --lesson` / `--all` print them (what app/components.js bundles)."""
    import slk_cmd_card as C  # lazy: it imports the bundler
    reg = L.to_registry(registry or {})
    return {"lesson": C.LESSON_FORMAT, "all": C.cards_text([reg[n] for n in reg])}


def cards_for(names: List[str], cards: Any) -> str:
    alltext = cards.get("all") if _obj(cards) and isinstance(cards.get("all"), str) else ""
    blocks: Dict[str, List[str]] = {}
    shared = ""
    for b in alltext.split("\n\n"):
        m = re.match(r"## ([^ \n]+) ", b)
        if not m:
            continue
        lines = []
        for ln in b.split("\n"):
            if ln.startswith("fields: "):
                at = ln.find(". ITEMS: ")
                if at >= 0:
                    if not shared:
                        shared = ln[at + 2:]
                    ln = ln[:at]
            lines.append(ln)
        blocks[m.group(1)] = lines
    out = []
    for i, n in enumerate(names):
        lines = blocks.get(n)
        if lines is None:
            continue
        lines = list(lines)
        if i == 0 and shared:
            lines = [ln + ". " + shared if ln.startswith("fields: ") else ln for ln in lines]
        out.append("\n".join(lines))
    return "\n\n".join(out)


def card_names(reqs: List[Dict[str, Any]]) -> List[str]:
    names: List[str] = []

    def add(n: Any) -> None:
        if _s(n) and n not in names:
            names.append(n)

    for q in reqs:
        if q.get("kind") == "reteach":
            add("fact")
            add(q.get("component"))
        elif q.get("kind") == "items":
            add(q.get("component"))
    return names


# The card for films in a reply (`slk.py card film_reply` prints this text; app/core/exchange.js FILM_REPLY is the same).
# The example's inner objects carry no "slk": the reader must never take them for an answer in a pasted-back message.
FILM_REPLY = "\n".join([
    "## film_reply (films in your reply)",
    "Add \"films\" (at most 2) to the reply object {\"slk\":1,\"kind\":\"sync\",\"from\":\"assistant\",…}. A film = an outline "
    "(beats in teaching order, each one line of intent + 0-3 item ids) + a narration (the words spoken over each beat, "
    "same ids):",
    "\"films\":[{\"kind\":\"film\",\"for\":\"child\",\"request\":\"<request id>\",\"outline\":{\"lesson\":\"<lesson id>\","
    "\"title\":\"…\",\"beats\":[{\"id\":\"b1\",\"intent\":\"…\",\"items\":[\"a1\"]},{\"id\":\"b2\",\"intent\":\"…\","
    "\"items\":[\"n1\"]},{\"id\":\"b3\",\"intent\":\"…\",\"items\":[]}]},\"narration\":{\"beats\":[{\"id\":\"b1\","
    "\"text\":\"…\"},{\"id\":\"b2\",\"text\":\"…\"},{\"id\":\"b3\",\"text\":\"…\"}]}}]",
    "- \"for\": \"lesson\" = the lesson film (6-10 beats, every skill); \"child\" = a short film on the request's skills "
    "only (3-5 beats).",
    "- intent: one line (≤ 120 letters) for the parent, in their language. items: ids in use, or new items of this same "
    "reply; [] = a title or recap card.",
    "- text: 1-4 short sentences (≤ 60 words) in the lesson's language (Arabic fully vowelled), saying what the screen "
    "shows; a child film speaks to the child, kindly; numbers as digits.",
    "- Narrate every beat. No \"mode\", \"effect\" or \"custom\"; never a child's name.",
])


def _is_film_req(q: Any) -> bool:
    return _obj(q) and q.get("kind") in ("film", "focus_film")


def paste_text(sync: Dict[str, Any], lang: str = "en", opts: Optional[Dict[str, Any]] = None) -> str:
    opts = opts or {}
    lang = lang if lang in HEAD else "en"
    reqs = sync.get("requests") if isinstance(sync.get("requests"), list) else []
    cards = opts["cards"] if "cards" in opts else default_cards(opts.get("registry"))
    names = card_names(reqs)
    has_read = any(q.get("kind") == "read" for q in reqs)
    has_film = any(_is_film_req(q) for q in reqs)
    lines = [
        HEAD[lang],
        "",
        "To the assistant: a parent's child practises school lessons in the Study Loop app. The app has no AI; you are the parent's assistant. Nothing needs installing.",
        "1. Read the progress below, then do every numbered request under \"What the app needs\". If one is impossible, say why in its answer.",
        "2. Reply with ONE json code block (between lines of three backticks) holding only this object (same keys; fill the lists):",
        "{\"slk\":1,\"kind\":\"sync\",\"from\":\"assistant\",\"in_reply_to\":\"" + (sync.get("id") or "") + "\",\"answers\":[{\"request\":\"<request id>\",\"done\":true,\"note\":\"…\"}],\"new_lessons\":[],\"events\":[],\"note\":\"…\"}",
        "3. answers: one per request, with its id; \"done\": false if you could not do it. The parent sees its note too: write it as point 7 says.",
        "4. new_lessons: new items go in a patch {\"extends\":\"<lesson id>\",\"items\":[…]}: only new items, ids not in \"Item ids in use\", each written exactly as its card below says (add \"skills\" only for a new skill).",
        "5. events: for a \"read\" request, one per item you can read on the photos (an empty answer too: score 0): {\"lesson\":\"…\",\"skill\":\"…\",\"item\":\"<item id>\",\"score\":1,\"max\":1,\"support\":\"none\",\"replaces\":\"<id after →>\"} (support \"read_aloud\" or \"oral_only\" only if that box is ticked on the sheet). Never guess an answer you cannot read."
        if has_read else "5. events: leave it [] (it is only for marking photos).",
        "6. Write items in the lesson's language and style, Western digits 0-9, instructions in the first person; never a child's name.",
        "7. note: 1-3 short sentences for the parent, in " + LANG_WORD[lang] + ", plain words, speaking to the parent in the plural (no field names; only what the photos or the progress show).",
        "8. The parent copies your whole reply back into the app; a few words outside the code block are fine.",
    ]
    if has_film:
        lines.append("9. films: for a film request, add \"films\" to the object as the card film_reply below shows (its "
                     "\"request\": the request id), and answer the request in \"answers\" too.")
    lines += ["", "--- Progress ---", sync.get("digest") if isinstance(sync.get("digest"), str) else ""]
    if names or has_film:
        lines += ["", "--- Cards: how to write each kind of item ---"]
    if names:
        lf = cards.get("lesson") if _obj(cards) and isinstance(cards.get("lesson"), str) else ""
        if lf:
            lines += [lesson_card(lf), ""]
        lines.append(cards_for(names, cards))
    if has_film:
        if names:
            lines.append("")
        lines.append(FILM_REPLY)
    data = {"slk": 1, "kind": "sync", "from": "app", "id": sync.get("id"), "created": sync.get("created"),
            "child": sync.get("child"), "lessons": sync.get("lessons"),
            "requests": [{k: q[k] for k in S.js_keys(q) if k not in ("text", "derived", "t")} for q in reqs],
            "events": "%d answers, summarised above" % len(sync["events"]) if isinstance(sync.get("events"), list) else "none"}
    lines += ["", "--- App data ---", "```json", stringify(data), "```"]
    return "\n".join(lines)


def file_text(sync: Dict[str, Any]) -> str:
    return stringify(sync)


def file_bytes(sync: Dict[str, Any], photos: Optional[Dict[str, bytes]] = None) -> bytes:
    """A .slksync file: a zip (store method) with sync.json and photos/<sheet id>-<n>.jpg (JS: SLK.exchange.fileBytes;
    each side reads the other's file to the same sync object and photos)."""
    files = [{"path": "sync.json", "data": file_text(sync)}]
    for k in sorted(photos or {}):
        files.append({"path": k, "data": photos[k]})
    return PK.zip_bytes(files)


# ------------------------------------------------------------------ the forgiving reader

SMART_OPEN = "\u201c\u201d\u201e\u201f\u2033\uff02"
ODD_SPACE = "\u00a0\u2007\u202f\u3000"
ZERO_WIDTH = "\u200b\u200c\u200d\u2060\ufeff"


def fix_quotes(s: str) -> str:
    out = []
    mode = 0
    i = 0
    n = len(s)

    def closes(j: int) -> bool:
        k = j + 1
        while k < n and s[k] in " \t\r\n":
            k += 1
        return k >= n or s[k] in ":,}]"

    while i < n:
        c = s[i]
        if mode == 0:
            if c == '"':
                mode = 1
                out.append(c)
            elif c in SMART_OPEN:
                mode = 2
                out.append('"')
            elif c in ODD_SPACE:
                out.append(" ")
            elif c in ZERO_WIDTH:
                pass
            else:
                out.append(c)
        elif c == "\\" and i + 1 < n:
            out.append(c + s[i + 1])
            i += 1
        elif mode == 1:
            out.append(c)
            if c == '"':
                mode = 0
        elif (c == '"' or c in SMART_OPEN) and closes(i):
            out.append('"')
            mode = 0
        elif c == '"':
            out.append('\\"')
        else:
            out.append(c)
        i += 1
    return "".join(out)


# Where a reply cut off at the end may be closed: after a whole event, answer, lesson, skill or item, never inside
# one (so a match item is not kept with 4 of its 5 pairs).
CUT_SAFE = {"events", "answers", "new_lessons", "new_lessons/#/items", "new_lessons/#/skills", "items", "skills", "films"}


def close_cut(s: str) -> Optional[str]:
    stack: List[List[str]] = []
    in_str = False
    esc = False
    safe = -1
    safe_stack: List[List[str]] = []
    str_at = -1
    last: Optional[str] = None
    key: Optional[str] = None
    for i, c in enumerate(s):
        if in_str:
            if esc:
                esc = False
            elif c == "\\":
                esc = True
            elif c == '"':
                in_str = False
                last = s[str_at:i]
            continue
        if c == '"':
            in_str = True
            str_at = i + 1
        elif c == ":":
            key = last
        elif c == ",":
            key = None
        elif c in "{[":
            top = stack[-1] if stack else None
            stack.append([c, "#" if top and top[0] == "[" else "?" if key is None else key])
            key = None
        elif c in "}]":
            if not stack or (c == "}") != (stack[-1][0] == "{"):
                return None
            shut = stack.pop()
            key = None
            if not stack:
                return None
            where = "/".join(x[1] for x in stack[1:])
            if (c == "}" and shut[1] == "#" and where in CUT_SAFE) or \
                    (c == "]" and ((where + "/" + shut[1]) if where else shut[1]) in CUT_SAFE):
                safe = i + 1
                safe_stack = list(stack)
    if not stack or safe < 0:
        return None
    return s[:safe] + "".join("}" if x[0] == "{" else "]" for x in reversed(safe_stack))


# Hostile input (plan §15.3): nesting deeper than this is refused before parsing (a deep reply overflowed the stack),
# and only so many places in one text are tried (each '{"slk":' used to be parsed on its own: minutes for 18 KB).
MAX_DEPTH = 64
MAX_TRIES = 12


def _too_deep(s: str) -> bool:
    d = 0
    in_str = False
    esc = False
    for c in s:
        if in_str:
            if esc:
                esc = False
            elif c == "\\":
                esc = True
            elif c == '"':
                in_str = False
            continue
        if c == '"':
            in_str = True
        elif c in "{[":
            d += 1
            if d > MAX_DEPTH:
                return True
        elif c in "}]":
            d -= 1
    return False


def _whole(t: str) -> Optional[Dict[str, Any]]:
    """Whole-text parse only (trailing commas allowed)."""
    t = L.trim(t)
    if not t or _too_deep(t):
        return None
    try:
        r = L._try_parse(t)
    except RecursionError:
        return None
    if not r["ok"]:
        return None
    return {"value": r["value"], "commas": bool(r.get("fixed"))}


REPLYISH = ["answers", "new_lessons", "requests", "items", "events", "films"]


def _filled(v: Any) -> bool:
    return len(v) > 0 if isinstance(v, list) else _obj(v)


def _own_message(v: Dict[str, Any]) -> bool:
    """The app's own message, as it was sent (nothing added by an assistant)."""
    return v.get("from") == "app" and not _obj(v.get("snapshot")) and \
        not (isinstance(v.get("events"), list) and v["events"]) and not _filled(v.get("answers")) and \
        not _filled(v.get("new_lessons")) and not _filled(v.get("films"))


def _template(v: Dict[str, Any]) -> bool:
    """The reply form printed in the app's own instruction lines (point 2), not filled in yet."""
    return v.get("from") == "assistant" and isinstance(v.get("answers"), list) and \
        any(_obj(a) and a.get("request") == "<request id>" for a in v["answers"])


def _good(v: Any) -> int:
    """3: an answer, a lesson or a file with "slk" · 2: the app's own message (or its reply form) · 1: reply-shaped."""
    if not _obj(v):
        return 0
    if "slk" in v:
        return 2 if _own_message(v) or _template(v) else 3
    return 1 if any(k in v for k in REPLYISH) else 0


_FENCE = re.compile(r"(```|~~~)[^\n]*\n([\s\S]*?)(\n?\1|\Z)")
_SLK_START = re.compile("\\{[ \t\n\r]*[\"\u201c\u201d]slk[\"\u201c\u201d][ \t\n\r]*:")
_FENCE_TAIL = re.compile(r"\n?(```|~~~)[\s\S]*\Z")


def read(inp: Any) -> Dict[str, Any]:
    """The first answer with "slk" wins; the app's own message (quoted before the answer) only when nothing else is."""
    if _obj(inp):
        return {"ok": True, "value": _clone(inp), "repairs": [], "error": None}
    if not isinstance(inp, str):
        return {"ok": False, "value": None, "repairs": [], "error": "unreadable"}
    s = inp[1:] if inp.startswith("\ufeff") else inp
    if not L.trim(s):
        return {"ok": False, "value": None, "repairs": [], "error": "empty"}
    regions = [(s, None)]
    blocks = []
    for m in _FENCE.finditer(s):
        if len(blocks) >= MAX_TRIES:
            break
        blocks.append(m.group(2))
        regions.append((m.group(2), "fenced"))
    if len(blocks) > 1:
        regions.append(("".join(blocks), "joined_blocks"))
    starts = 0
    for m in _SLK_START.finditer(s):
        if starts >= MAX_TRIES:
            break
        starts += 1
        start = m.start()
        end = -1
        depth = 0
        in_str = False
        esc = False
        for i in range(start, len(s)):
            c = s[i]
            if in_str:
                if esc:
                    esc = False
                elif c == "\\":
                    esc = True
                elif c == '"':
                    in_str = False
                continue
            if c == '"':
                in_str = True
            elif c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0:
                    end = i
                    break
        text = s[start:end + 1] if end >= 0 else _FENCE_TAIL.sub("", s[start:], count=1)
        regions.append((text, "around_text"))
    own = None
    best = None
    for text, how in regions:
        reps = [how] if how else []
        got = _whole(text)
        if not got:
            fq = fix_quotes(text)
            if fq != text:
                got = _whole(fq)
                if got:
                    reps.append("smart_quotes")
            if not got:
                cut = close_cut(fq)
                if cut is not None:
                    got = _whole(cut)
                    if got:
                        if fq != text:
                            reps.append("smart_quotes")
                        reps.append("cut_off")
        if not got:
            continue
        if got["commas"]:
            reps.append("trailing_commas")
        g = _good(got["value"])
        if g == 3:
            return {"ok": True, "value": got["value"], "repairs": reps, "error": None}
        if g == 2 and own is None:
            own = {"ok": True, "value": got["value"], "repairs": reps, "error": None}
        if g == 1 and best is None:
            best = {"ok": True, "value": got["value"], "repairs": reps + ["no_slk"], "error": None}
    return own or best or {"ok": False, "value": None, "repairs": [], "error": "unreadable"}


# ------------------------------------------------------------------ plan

def _cmp_semver(a: Any, b: Any) -> int:
    pa = re.split(r"[.+-]", str(a))
    pb = re.split(r"[.+-]", str(b))
    for i in range(3):
        x = _js_int(pa[i] if i < len(pa) else "")
        y = _js_int(pb[i] if i < len(pb) else "")
        if x != y:
            return -1 if x < y else 1
    return 0


def _js_int(s: str) -> int:
    m = re.match(r"[ \t\n\r]*([+-]?[0-9]+)", s)
    return int(m.group(1)) if m else 0


_SEMVER = re.compile(r"[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?\Z")
_EID = re.compile(r"e-[0-9a-z]{4,32}\Z")


def _bump(v: Any) -> str:
    m = re.match(r"([0-9]+)\.([0-9]+)\.([0-9]+)", str(v or ""))
    return "%s.%s.%d" % (m.group(1), m.group(2), int(m.group(3)) + 1) if m else "1.0.1"


def _lesson_key(les: Dict[str, Any]) -> str:
    src = (les.get("title") if isinstance(les.get("title"), str) else "") or "lesson"
    h = 2166136261
    for u in _units(src):
        h ^= u
        h = (h * 16777619) & 0xFFFFFFFF
    out = ""
    n = h
    while True:
        out = _B36[n % 36] + out
        n //= 36
        if n == 0:
            break
    return "local/untitled/" + out


def _empty_plan(kind: str, key: Optional[str]) -> Dict[str, Any]:
    return {"kind": kind, "key": key, "already": False, "lessons": [], "events": [], "rejectedEvents": [],
            "duplicates": 0, "close": [], "open": [], "requests": [], "problems": [], "films": [], "note": None,
            "notes": [], "done": None, "cut": False, "fix": "",
            "counts": {"lessons_new": 0, "lessons_updated": 0, "items_added": 0, "items_changed": 0,
                       "items_rejected": 0, "events_added": 0, "events_rejected": 0, "answered": 0, "still_open": 0,
                       "films": 0, "films_rejected": 0}}


def _plan_lesson(src: Any, view: Dict[str, Any], opts: Dict[str, Any], P: Dict[str, Any], idx: int) -> None:
    where = "new_lessons[%d]" % idx
    if isinstance(src, str):
        rr = read(src)
        src = rr["value"] if rr["ok"] else None
    if not _obj(src):
        P["problems"].append(where + ": not a lesson object")
        return
    target = src["extends"] if _s(src.get("extends")) else src["id"] if _s(src.get("id")) else None
    base = None
    for les in view["lessons"]:
        if les["id"] == target:
            base = les
    if base is None and _s(src.get("extends")):
        P["problems"].append(where + ": the lesson \"" + src["extends"] + "\" it extends is not on this device; send the "
                             "whole lesson, or extend one of: " + ", ".join(x["id"] for x in view["lessons"]))
        return
    if base is not None and not _s(src.get("extends")) and _s(src.get("title")) and _s(base.get("title")) and \
            plain(src["title"]) != plain(base["title"]):
        P["problems"].append(where + ": the id \"" + base["id"] + "\" is already the lesson \"" +
                             head_cp(plain(base["title"]), 60) + "\" on this device. Give a new lesson its own id, or "
                             "send only new items with \"extends\": \"" + base["id"] + "\"")
        return
    added: List[Optional[str]] = []
    changed: List[str] = []
    clash: List[str] = []
    is_new = base is None
    new_skills = 0
    if base is not None:
        merged = _clone(base)
        pos: Dict[str, int] = {}
        for i, it in enumerate(merged["items"]):
            if _obj(it) and _s(it.get("id")):
                pos[it["id"]] = i
        skill_ids = {s["id"] for s in merged["skills"] if _obj(s) and _s(s.get("id"))}
        for s in src.get("skills") if isinstance(src.get("skills"), list) else []:
            if _obj(s) and _s(s.get("id")) and s["id"] not in skill_ids:
                merged["skills"].append(_clone(s))
                skill_ids.add(s["id"])
                new_skills += 1
        for it in src.get("items") if isinstance(src.get("items"), list) else []:
            if not _obj(it):
                merged["items"].append(it)
                added.append(None)
                continue
            ident = it.get("id")
            if _num(ident):
                ident = S.fmt_num(ident)
            if _s(ident) and ident in pos:
                old = merged["items"][pos[ident]]
                if _obj(old) and old.get("type") != it.get("type"):
                    # the child's answers point at this id: another kind of question must not take its place
                    clash.append(ident)
                    P["problems"].append(where + ": item \"" + ident + "\" is already a " + str(old.get("type")) +
                                         " item in " + base["id"] + "; give your " +
                                         (it["type"] if _s(it.get("type")) else "new") + " item a new id")
                    continue
                if S.deep_equal(old, it):
                    continue
                merged["items"][pos[ident]] = _clone(it)
                changed.append(ident)
            else:
                merged["items"].append(_clone(it))
                added.append(ident if _s(ident) else None)
                if _s(ident):
                    pos[ident] = len(merged["items"]) - 1
        if not added and not changed and not new_skills:
            return
        sv = src.get("version")
        merged["version"] = sv if _s(sv) and _SEMVER.match(sv) and _cmp_semver(sv, base.get("version")) > 0 \
            else _bump(base.get("version"))
        merged["extends"] = base["extends"] if "extends" in base else None
    else:
        merged = _clone(src)
        if "extends" in merged and not _s(merged["extends"]):
            merged["extends"] = None
        for it in merged.get("items") if isinstance(merged.get("items"), list) else []:
            added.append(it["id"] if _obj(it) and _s(it.get("id")) else None)
    r = L.load(merged, opts.get("registry") or {})
    if not r["ok"] or not r["lesson"]:
        P["problems"].append(where + ": the lesson could not be used. " +
                             " ".join((L.fix_request(r) or "It is not a lesson object.").split("\n")))
        return
    acc = set(r["accepted"])
    les = r["lesson"]
    if not _s(les.get("id")):
        les["id"] = _lesson_key(les)
    rec = {"id": les["id"], "version": les["version"] if _s(les.get("version")) else "0.0.0", "isNew": is_new,
           "lesson": les, "added": [i for i in added if i is not None and i in acc],
           "changed": [i for i in changed if i in acc],
           "rejected": ["#%d" % (x["index"] + 1) if x["id"] is None else x["id"] for x in r["rejected"]],
           "fix": L.fix_request(r)}
    if not is_new:
        mine = {i for i in added + changed if i is not None}  # type: ignore[operator]
        rec["rejected"] = [i for i in rec["rejected"] if i in mine or i.startswith("#")] + clash
    rec["store"] = is_new or bool(rec["added"]) or bool(rec["changed"]) or new_skills > 0
    P["lessons"].append(rec)


def _plan_event(e: Any, i: int, key: str, ms: int, opts: Dict[str, Any], P: Dict[str, Any],
                after: List[Dict[str, Any]], known: Dict[str, Dict[str, Any]]) -> None:
    where = "events[%d]" % i
    if not _obj(e):
        P["rejectedEvents"].append({"index": i, "why": where + ": not an object"})
        return
    lid = e["lesson"] if _s(e.get("lesson")) else after[0]["id"] if len(after) == 1 else None
    les = None
    for x in after:
        if x["id"] == lid:
            les = x
    if les is None:
        P["rejectedEvents"].append({"index": i, "why": where + ": \"lesson\" must be one of " +
                                    ", ".join(x["id"] for x in after)})
        return
    item = S.fmt_num(e["item"]) if _num(e.get("item")) else e.get("item")
    if not _s(item):
        P["rejectedEvents"].append({"index": i, "why": where + ": \"item\" is missing (the item id from the request)"})
        return
    it = None
    for x in les["items"]:
        if _obj(x) and x.get("id") == _base_item(item):
            it = x
    skill = e["skill"] if _s(e.get("skill")) else it.get("skill") if it else None
    if not any(_obj(s) and s.get("id") == skill for s in les["skills"]):
        P["rejectedEvents"].append({"index": i, "why": where + ": \"skill\" must be a skill id of " + les["id"]})
        return
    comp = e["component"] if _s(e.get("component")) else it.get("type") if it else None
    if not _s(comp):
        P["rejectedEvents"].append({"index": i, "why": where + ": \"item\" " + item + " is not in " + les["id"] +
                                    "; give \"component\" too"})
        return
    mx = e["max"] if _num(e.get("max")) and e["max"] > 0 else 1
    if not _num(e.get("score")):
        P["rejectedEvents"].append({"index": i, "why": where + ": \"score\" must be a number from 0 to max"})
        return
    t = E.parse_time(e.get("t"))
    reg = _reg(opts)
    rid = e["replaces"] if isinstance(e.get("replaces"), str) and _EID.match(e["replaces"]) else None
    if rid is None and e.get("replaces") in (None, ""):
        rid = _waiting_for(known, les["id"], item)
    if rid is not None:
        # a mark may correct a sheet waiting for marking, or one of the assistant's own marks; never the child's answers
        target = known.get(rid)
        if not target or not (target.get("status") == "waiting" or target.get("by") == "assistant"):
            P["rejectedEvents"].append({"index": i, "why": where + ": \"replaces\" may only name a mark waiting for "
                                        "marking (from a read request) or one of your own marks; leave it out to add a mark"})
            return
    score = max(0, min(mx, e["score"]))
    support = e["support"] if isinstance(e.get("support"), str) and e["support"] in E.SUPPORT else "none"
    # the same mark sent again (in a reply that differs elsewhere) keeps its id, so it is not recorded twice
    mark = stringify([les["id"], item, skill, comp, score, mx, support, e["t"] if isinstance(e.get("t"), str) else "",
                      rid or ""])
    ev = {"id": e["id"] if isinstance(e.get("id"), str) and _EID.match(e["id"]) else "e-" + hash12("mark|" + mark),
          "t": E.fmt_time(t) if t is not None and t <= ms + DAY else E.fmt_time(ms),
          "lesson": les["id"], "skill": skill, "item": item, "component": comp,
          "score": score, "max": mx,
          "support": support,
          "response": e["response"] if isinstance(e.get("response"), str) and e["response"] in E.RESPONSE
          else _answer_of(comp, reg),
          "where": "school" if e.get("where") == "school" else "paper", "by": "assistant", "status": "final"}
    if rid is not None:
        ev["replaces"] = rid
    if isinstance(e.get("note"), str) and trim(e["note"]):
        ev["note"] = head_cp(trim(e["note"]), 200)
    v = E.validate(ev)
    if not v["valid"]:
        P["rejectedEvents"].append({"index": i, "why": where + ": " + ", ".join(x["path"] + " " + x["rule"]
                                                                              for x in v["errors"])})
        return
    P["events"].append(ev)


# A note for the parent is cut after this many code points. Vowelled Arabic takes about twice the code points of
# plain text: a cold re-teach explanation of 450 letters was 703 code points and lost its last sentence at 600.
NOTE_MAX = 1200


def _film_error(res: Dict[str, Any]) -> Optional[str]:
    """One line saying what to change, from a film check result (slk_film.outline / narration), or None."""
    e = res["errors"][0] if res["errors"] else \
        res["rejected"][0]["errors"][0] if res["rejected"] and res["rejected"][0]["errors"] else None
    if e:
        return (e["path"] + ": " if e["path"] else "") + e["fix"] + \
            (" (got " + e["got"] + ")" if e.get("got") and e["got"] != "nothing" else "")
    return None if res["ok"] else "it could not be read"


def _beat_skills(o: Dict[str, Any], les: Dict[str, Any]) -> List[str]:
    """The skills a film shows: those of its beats' items, in order."""
    items: Dict[str, Any] = {}
    for it in les["items"]:
        if _obj(it) and _s(it.get("id")) and it["id"] not in items:
            items[it["id"]] = it
    out: List[str] = []
    for b in o["beats"]:
        for ident in b["items"]:
            sk = items[ident].get("skill") if ident in items else None
            if _s(sk) and sk not in out:
                out.append(sk)
    return out


def _base_beat_items(o: Any, les: Dict[str, Any]) -> Any:
    """A beat's item written as a variant id ("c9#hlra") shows its item ("c9") when the lesson has that item and no item
    with the whole id (app/core/exchange.js baseBeatItems). Returns the outline (a copy when something changed)."""
    if not _obj(o) or not isinstance(o.get("beats"), list):
        return o
    ids = {it["id"] for it in les["items"] if _obj(it) and _s(it.get("id"))}
    changed = False
    beats = []
    for b in o["beats"]:
        if not _obj(b) or not isinstance(b.get("items"), list):
            beats.append(b)
            continue
        items = []
        for ident in b["items"]:
            if isinstance(ident, str) and "#" in ident and ident not in ids and _base_item(ident) in ids:
                changed = True
                items.append(_base_item(ident))
            else:
                items.append(ident)
        beats.append(dict(b, items=items) if changed else b)
    return dict(o, beats=beats) if changed else o


def _focus_dones(dones: List[Dict[str, Any]]) -> set:
    """The "done" records kept out of the pruning (MAX_DONE): per lesson, the newest one that closed a focus_film
    (app/core/exchange.js focusDones)."""
    best: Dict[str, Any] = {}
    for q in dones:
        if not isinstance(q.get("closed"), list):
            continue
        t = E.parse_time(q.get("t"))
        t = -1 if t is None else t
        for c in q["closed"]:
            if not _obj(c) or c.get("kind") != "focus_film" or not _s(c.get("lesson")):
                continue
            b = best.get(c["lesson"])
            if b is None or t >= b[1]:
                best[c["lesson"]] = (q.get("id"), t)
    return {v[0] for v in best.values()}


def _plan_films(src: Dict[str, Any], P: Dict[str, Any], after: List[Dict[str, Any]], open_now: List[Dict[str, Any]],
                by_req: Dict[str, Any], opts: Dict[str, Any], close: Any, closed: set) -> None:
    """Films in a reply (app/core/exchange.js planFilms): checked like a film file against the lesson as it will be
    after this reply; "child" at most 6 beats of at most 60 words, "lesson" at most 12, never creative, no film for the
    child while the parent turned them off. An accepted film answers the request it names (only that one), else (no
    "request") the open one of its kind for that lesson; one film per request. A refused one is one fix line."""
    lst = src.get("films")
    lst = lst if isinstance(lst, list) else [lst] if _obj(lst) else []
    used: Dict[str, int] = {}
    for i, f in enumerate(lst):
        where = "films[%d]" % i

        def refuse(msg: str) -> None:
            P["problems"].append(where + ": " + msg)
            P["counts"]["films_rejected"] += 1
        if i >= MAX_FILMS:
            refuse("at most %d films in one reply; send this one in your next reply" % MAX_FILMS)
            continue
        if not _obj(f) or not _obj(f.get("outline")) or not _obj(f.get("narration")):
            refuse("write a film as {\"kind\":\"film\",\"for\":\"lesson\" or \"child\",\"request\":\"<request id>\","
                   "\"outline\":{…},\"narration\":{…}}")
            continue
        try:
            from . import slk_film as F  # type: ignore
        except ImportError:  # pragma: no cover
            import slk_film as F  # type: ignore
        named = _s(f.get("request"))
        q = by_req[f["request"]] if named and f["request"] in by_req and _is_film_req(by_req[f["request"]]) else None
        fr = f.get("for") if f.get("for") in ("lesson", "child") else \
            ("child" if q["kind"] == "focus_film" else "lesson") if q is not None else None
        if fr is None:
            refuse("write \"for\": \"lesson\" (the lesson film) or \"child\" (the film made for the child)")
            continue
        if fr == "child" and opts.get("focusFilms") is False:
            refuse("the parent turned films for the child off: send no film with \"for\": \"child\"")
            continue
        if q is not None and (q["kind"] == "focus_film") != (fr == "child"):
            refuse("request " + q["id"] + " asks for " + ("a film made for the child: write \"for\": \"child\""
                                                         if q["kind"] == "focus_film" else
                                                         "the lesson film: write \"for\": \"lesson\""))
            continue
        ol = f["outline"]
        lid = trim(ol["lesson"]) if _s(ol.get("lesson")) else q["lesson"] if q is not None and _s(q.get("lesson")) else None
        les = None
        for x in after:
            if x["id"] == lid:
                les = x
        if les is None:
            refuse("the outline's \"lesson\" must be a lesson on this device or in this reply (" +
                   ", ".join(x["id"] for x in after) + ")" + (", not " + lid if lid else ""))
            continue
        if q is not None and _s(q.get("lesson")) and q["lesson"] != les["id"]:
            refuse("request " + q["id"] + " is for lesson " + q["lesson"] + ", not " + les["id"])
            continue
        if q is not None and q["id"] in used:
            refuse("films[%d] already answers request %s; send one film per request" % (used[q["id"]], q["id"]))
            continue
        o = F.outline(_base_beat_items(ol, les), les, opts.get("registry") if isinstance(opts.get("registry"), dict) else {}, opts.get("kit"))
        oe = _film_error(o)
        if oe:
            refuse("outline " + oe)
            continue
        ob = o["outline"]
        if ob.get("mode") == "creative" or any(b.get("effect") == "custom" or "custom" in b for b in ob["beats"]):
            refuse("no \"mode\": \"creative\" and no \"custom\" beats in a film sent here (hand-made scenes need the "
                   "parent's yes in the film screen); send a plain film")
            continue
        mx = FILM_BEATS[fr]
        if len(ob["beats"]) > mx:
            refuse("a %s has at most %d beats (this one has %d); keep the strongest %s" % (
                "film made for the child" if fr == "child" else "lesson film", mx, len(ob["beats"]),
                "3-5" if fr == "child" else "6-10"))
            continue
        n = F.narration(f["narration"], ob)
        ne = _film_error(n)
        if ne:
            refuse("narration " + ne)
            continue
        told = {b["id"] for b in n["narration"]["beats"]}
        silent = [b["id"] for b in ob["beats"] if b["id"] not in told]
        if silent:
            refuse("narrate every beat of the outline (no text for " + ", ".join(silent) + ")")
            continue
        if fr == "child":
            wordy = [b for b in n["narration"]["beats"] if F.words(b.get("text")) > CHILD_WORDS]
            if wordy:
                refuse("a film made for the child has at most %d words a beat (%s); say less in each beat" % (
                    CHILD_WORDS, ", ".join("%s: %d" % (b["id"], F.words(b.get("text"))) for b in wordy)))
                continue
        if q is None and not named:
            want = "focus_film" if fr == "child" else "film"
            q = next((x for x in open_now if x["kind"] == want and x.get("lesson") == les["id"] and x["id"] not in closed
                      and x["id"] not in used), None)
        if q is not None:
            used[q["id"]] = i
        sk = [k for k in q["skills"] if _s(k)] if q is not None and isinstance(q.get("skills"), list) and q["skills"] \
            else _beat_skills(ob, les)
        P["films"].append({"lesson": les["id"], "for": fr,
                           "request": q["id"] if q is not None else None,
                           "skills": sk, "outline": ob, "narration": n["narration"]})
        if q is not None:
            close(q)


def plan(reply: Any, view: Any, now: Any = None, opts: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    opts = opts or {}
    view = view if _obj(view) else {}
    ms = _now_ms(now)
    V = {"lessons": [x for x in (view.get("lessons") if isinstance(view.get("lessons"), list) else [])
                     if _obj(x) and _s(x.get("id")) and isinstance(x.get("items"), list) and isinstance(x.get("skills"), list)],
         "events": [x for x in (view.get("events") if isinstance(view.get("events"), list) else []) if _obj(x)],
         "requests": [x for x in (view.get("requests") if isinstance(view.get("requests"), list) else []) if _obj(x)],
         "profile": view.get("profile") if _obj(view.get("profile")) else {}}
    if not _obj(reply):
        return _empty_plan("unknown", None)
    key = hash12(stringify(reply))
    if reply.get("kind") == "lesson" or ("kind" not in reply and isinstance(reply.get("items"), list)
                                         and isinstance(reply.get("skills"), list)):
        kind = "lesson"
    elif reply.get("kind") == "snapshot":
        kind = "backup"
    elif reply.get("kind") == "sync" or "answers" in reply or "new_lessons" in reply or "events" in reply or \
            "films" in reply:
        # the app's block that an assistant filled in (answers or lessons added, "from" left as it was) is an answer
        if reply.get("from") == "app" and not _filled(reply.get("answers")) and not _filled(reply.get("new_lessons")) \
                and not _filled(reply.get("films")):
            kind = "backup" if _obj(reply.get("snapshot")) else \
                "app_file" if isinstance(reply.get("events"), list) and reply["events"] else "own"
        else:
            kind = "reply"
    else:
        kind = "unknown"
    P = _empty_plan(kind, key)
    P["cut"] = bool(opts.get("cut"))
    prev = next((q for q in V["requests"] if q.get("kind") == "done" and q.get("reply") == key), None)
    if prev is not None:
        # pasted again: nothing changes, and the assistant's notes can be read again (they are kept with the record)
        P["already"] = True
        P["note"] = prev["note"] if _s(prev.get("note")) else None
        P["notes"] = [x for x in prev["notes"] if _s(x)] if isinstance(prev.get("notes"), list) else []
        return P
    if kind in ("unknown", "own"):
        return P
    have = {e["id"] for e in V["events"] if _s(e.get("id"))}

    if kind in ("backup", "app_file"):
        snap = reply if reply.get("kind") == "snapshot" else reply["snapshot"] if _obj(reply.get("snapshot")) else None
        if snap is not None and isinstance(snap.get("events"), list):
            evs = snap["events"]
        else:
            evs = reply["events"] if isinstance(reply.get("events"), list) else []
        for i, ev in enumerate(evs):
            if not _obj(ev):
                P["rejectedEvents"].append({"index": i, "why": "events[%d]: not an object" % i})
                continue
            v = E.validate(ev)
            if not v["valid"]:
                P["rejectedEvents"].append({"index": i, "why": "events[%d]: " % i +
                                            ", ".join(x["path"] + " " + x["rule"] for x in v["errors"])})
                continue
            if ev["id"] in have:
                P["duplicates"] += 1
                continue
            have.add(ev["id"])
            P["events"].append(_clone(ev))
        mine = _closed_ids(V) | {q["id"] for q in V["requests"] if _s(q.get("id"))}  # answered here: not back (E4)
        if snap is not None and isinstance(snap.get("requests"), list):
            theirs = snap["requests"]
        else:
            theirs = reply["requests"] if isinstance(reply.get("requests"), list) else []
        for q in theirs:
            if _obj(q) and _s(q.get("id")) and q["id"] not in mine and (q.get("kind") in OPEN_KINDS or q.get("kind") == "done"):
                c = _clone(q)
                c.pop("derived", None)
                P["requests"].append(c)
                mine.add(q["id"])
        P["counts"]["events_added"] = len(P["events"])
        P["counts"]["events_rejected"] = len(P["rejectedEvents"])
        return P

    src = {"new_lessons": [reply]} if kind == "lesson" else reply
    nl = src.get("new_lessons")
    for i, x in enumerate(nl if isinstance(nl, list) else [nl] if _obj(nl) else []):
        _plan_lesson(x, V, opts, P, i)
    after = list(V["lessons"])
    for rec in P["lessons"]:
        if not rec["store"]:
            continue
        at = -1
        for i, x in enumerate(after):
            if x["id"] == rec["id"]:
                at = i
        if at >= 0:
            after[at] = rec["lesson"]
        else:
            after.append(rec["lesson"])
    known = {x["id"]: x for x in V["events"] if _s(x.get("id"))}
    for i, e in enumerate(src.get("events") if isinstance(src.get("events"), list) else []):
        _plan_event(e, i, key, ms, opts, P, after, known)
    kept = []
    for ev in P["events"]:
        if ev["id"] in have:
            P["duplicates"] += 1
            continue
        have.add(ev["id"])
        kept.append(ev)
    P["events"] = kept

    open_now = requests({"lessons": V["lessons"], "events": V["events"], "profile": V["profile"],
                         "pending": {"requests": V["requests"]}}, ms,
                        {"registry": opts.get("registry"), "tzOffsetMinutes": opts.get("tzOffsetMinutes"),
                         "focusFilms": opts.get("focusFilms")})
    by_req = {q["id"]: q for q in open_now}
    closed = set()

    def close(q: Dict[str, Any]) -> None:
        if q["id"] in closed:
            return
        closed.add(q["id"])
        P["close"].append({"id": q["id"], "kind": q["kind"], "lesson": q.get("lesson") or None,
                           "skill": q.get("skill") or None, "stored": not q.get("derived")})

    for a in src.get("answers") if isinstance(src.get("answers"), list) else []:
        if not _obj(a):
            continue
        rid = a["request"] if _s(a.get("request")) else a["id"] if _s(a.get("id")) else None
        if _s(a.get("note")):
            P["notes"].append(head_cp(trim(a["note"]), NOTE_MAX))
        if not rid or rid not in by_req:
            continue
        if a.get("done") is False:
            if rid not in P["open"]:
                P["open"].append(rid)
            continue
        # photos of a sheet: answered only when every item still waiting got a mark (an unreadable one stays open)
        if by_req[rid]["kind"] == "read" and isinstance(by_req[rid].get("key"), list):
            continue
        # a film request is answered only by a film the app accepts (below)
        if _is_film_req(by_req[rid]):
            continue
        close(by_req[rid])
    new_by_skill = set()
    for rec in P["lessons"]:
        for ident in rec["added"]:
            for it in rec["lesson"]["items"]:
                if it.get("id") == ident:
                    new_by_skill.add(rec["id"] + NUL + str(it.get("skill")))
    marked = set()
    for ev in P["events"]:
        marked.add(ev["lesson"] + NUL + _base_item(ev["item"]))
        marked.add(NUL + _base_item(ev["item"]))
    for q in open_now:
        if q["id"] in closed or q["id"] in P["open"]:
            continue
        if q["kind"] in ("items", "reteach") and (str(q.get("lesson")) + NUL + str(q.get("skill"))) in new_by_skill:
            close(q)
        elif q["kind"] == "read" and isinstance(q.get("items"), list) and q["items"] and \
                all(((q.get("lesson") or "") + NUL + _base_item(it)) in marked for it in q["items"]):
            close(q)
        elif q["kind"] == "fix" and any(rec["id"] == q.get("lesson") and rec["store"] and not rec["rejected"]
                                        for rec in P["lessons"]):
            close(q)
    _plan_films(src, P, after, open_now, by_req, opts, close, closed)
    if isinstance(src.get("note"), str) and trim(src["note"]):
        P["note"] = head_cp(trim(src["note"]), NOTE_MAX)
    c = P["counts"]
    for rec in P["lessons"]:
        if rec["store"]:
            c["lessons_new" if rec["isNew"] else "lessons_updated"] += 1
        c["items_added"] += len(rec["added"])
        c["items_changed"] += len(rec["changed"])
        c["items_rejected"] += len(rec["rejected"])
    c["events_added"] = len(P["events"])
    c["events_rejected"] = len(P["rejectedEvents"])
    c["answered"] = len(P["close"])
    c["films"] = len(P["films"])
    c["still_open"] = len([q for q in open_now if q["id"] not in closed])
    fx = [rec["fix"] for rec in P["lessons"] if rec["rejected"] and rec["fix"]]
    fx += ["- " + p for p in P["problems"]]
    fx += ["- " + x["why"] for x in P["rejectedEvents"]]
    if P["cut"]:
        fx.append("- Your answer was cut off at the end. Send the rest (what came after the last complete item) in the "
                  "same form.")
    if fx:
        P["fix"] = ("Some parts of your last answer" + (" (" + reply["id"] + ")" if _s(reply.get("id")) else "") +
                    " could not be used. Send back only the corrected parts, in the same JSON form "
                    "({\"slk\":1,\"kind\":\"sync\",\"from\":\"assistant\",…}), in one code block:\n" + "\n".join(fx))
    P["done"] = {"id": "r-" + hash12("done|" + key), "kind": "done", "reply": key,
                 "reply_id": reply["id"] if _s(reply.get("id")) else None,
                 "in_reply_to": reply["in_reply_to"] if _s(reply.get("in_reply_to")) else None,
                 "closed": [{"id": x["id"], "kind": x["kind"], "lesson": x["lesson"], "skill": x["skill"]}
                            for x in P["close"]],
                 "note": P["note"], "notes": list(P["notes"]), "t": E.fmt_time(ms)}
    return P


# ------------------------------------------------------------------ one line for the parent

LINES = {
    "ar": {
        "unreadable": "هذا لا يُشْبِهُ جَوابًا مِنْ مُساعِدِكُم.",
        "empty": "لا يوجَدُ نَصٌّ لِلَصْقِه. اِنْسَخوا جَوابَ المُساعِدِ أَوَّلًا.",
        "already": "هذا الجَوابُ أُضيفَ مِنْ قَبْل. لَمْ يَتَغَيَّرْ شَيْء.",
        "own": "هذِهِ هِيَ الرِّسالَةُ إِلى مُساعِدِكُم. أَرْسِلوها إِلَيْه، ثُمَّ أَلْصِقوا جَوابَه.",
        "nothing": "لا جَديدَ في هذا الجَواب.",
        "lessons_new": "دُروسٌ جَديدَة: {n}", "lessons_updated": "دُروسٌ زادَتْ: {n}", "items_added": "أَسْئِلَةٌ جَديدَة: {n}",
        "items_changed": "أَسْئِلَةٌ مُصَحَّحَة: {n}", "events_added": "عَلاماتٌ مُسَجَّلَة: {n}",
        "answered": "مَهامُّ أَنْجَزَها المُساعِد: {n}",
        "items_rejected": "أَسْئِلَةٌ تَحْتاجُ إِلى إِصْلاح: {n}", "events_rejected": "عَلاماتٌ لَمْ تُقْبَل: {n}",
        "cut": "الجَوابُ مَقْطوعٌ في آخِرِه", "restored": "اُسْتُرْجِعَ السِّجِلّ", "note": "رِسالَةٌ مِنَ المُساعِدِ أَدْناه",
        "answers_added": "إِجاباتٌ مُضافَة: {n}",
        "film_child": "فيلْمٌ خاصٌّ بِطِفْلِكُم", "films_child": "أَفْلامٌ خاصَّةٌ بِطِفْلِكُم: {n}", "film_lesson": "فيلْمُ الدَّرْس",
        "films_lesson": "أَفْلامُ الدُّروس: {n}", "films_rejected": "أَفْلامٌ تَحْتاجُ إِلى إِصْلاح: {n}",
        "failed": "لَمْ يُحْفَظْ هذا الجَواب: ذاكِرَةُ الجِهازِ مُمْتَلِئَة. أَلْصِقوهُ مَرَّةً أُخْرى لاحِقًا.",
    },
    "fr": {
        "unreadable": "Ceci ne ressemble pas à une réponse de votre assistant.",
        "empty": "Rien à coller. Copiez d'abord la réponse de l'assistant.",
        "already": "Cette réponse a déjà été ajoutée. Rien n'a changé.",
        "own": "Ceci est le message pour votre assistant. Envoyez-le-lui, puis collez sa réponse.",
        "nothing": "Rien de nouveau dans cette réponse.",
        "lessons_new": "nouvelles leçons : {n}", "lessons_updated": "leçons enrichies : {n}",
        "items_added": "nouvelles questions : {n}", "items_changed": "questions corrigées : {n}",
        "events_added": "notes enregistrées : {n}", "answered": "tâches faites par l'assistant : {n}",
        "items_rejected": "questions à réparer : {n}", "events_rejected": "notes refusées : {n}",
        "cut": "la réponse est coupée à la fin", "restored": "historique restauré",
        "note": "un mot de l'assistant ci-dessous",
        "answers_added": "réponses ajoutées : {n}",
        "film_child": "un film pour votre enfant", "films_child": "films pour votre enfant : {n}",
        "film_lesson": "le film de la leçon", "films_lesson": "films de leçon : {n}", "films_rejected": "films à réparer : {n}",
        "failed": "Cette réponse n'a pas été enregistrée : la mémoire de l'appareil est pleine. Collez-la de nouveau plus "
                  "tard.",
    },
    "en": {
        "unreadable": "This does not look like an answer from your assistant.",
        "empty": "Nothing to paste. Copy your assistant's answer first.",
        "already": "This answer was already added. Nothing changed.",
        "own": "This is the message for your assistant. Send it, then paste its answer.",
        "nothing": "Nothing new in this answer.",
        "lessons_new": "new lessons: {n}", "lessons_updated": "lessons updated: {n}", "items_added": "new questions: {n}",
        "items_changed": "questions corrected: {n}", "events_added": "marks saved: {n}",
        "answered": "tasks done by the assistant: {n}",
        "items_rejected": "questions to fix: {n}", "events_rejected": "marks not taken: {n}",
        "cut": "the answer is cut off at the end", "restored": "history restored",
        "note": "a note from your assistant below",
        "answers_added": "answers added: {n}",
        "film_child": "a film made for your child", "films_child": "films made for your child: {n}",
        "film_lesson": "the lesson film", "films_lesson": "lesson films: {n}", "films_rejected": "films to fix: {n}",
        "failed": "This answer was not saved: the device's storage is full. Paste it again later.",
    },
}
_LINE_KEYS = ["lessons_new", "lessons_updated", "items_added", "items_changed", "events_added", "answered"]
_LINE_KEYS_LATE = ["items_rejected", "events_rejected", "films_rejected"]


def line(P: Any, lang: str = "en") -> str:
    T = LINES.get(lang) or LINES["en"]
    if not P or P.get("kind") in ("unreadable", "unknown"):
        return T["unreadable"]
    if P.get("kind") == "empty":
        return T["empty"]
    if P.get("already"):
        return T["already"]
    if P.get("kind") == "own":
        return T["own"]
    if P.get("failed"):
        return T["failed"]
    parts = []
    history = P["kind"] in ("backup", "app_file")
    if history:
        parts.append(T["restored"])
    def count(k: str) -> None:
        if P["counts"].get(k):
            # a history file brings the child's answers (the Restore? question counts them so); a reply brings marks
            w = T["answers_added"] if history and k == "events_added" else T[k]
            parts.append(w.replace("{n}", str(P["counts"][k])))
    for k in _LINE_KEYS:
        count(k)
    films = P.get("films") if isinstance(P.get("films"), list) else []
    for k in ("lesson", "child"):
        nf = len([f for f in films if f.get("for") == k])
        if nf:
            parts.append(T["film_" + k] if nf == 1 else T["films_" + k].replace("{n}", str(nf)))
    for k in _LINE_KEYS_LATE:
        count(k)
    if P.get("cut"):
        parts.append(T["cut"])
    if P.get("note") or P.get("notes"):
        parts.append(T["note"])
    if not parts:
        return T["nothing"]
    s = " · ".join(parts)
    return s[0].upper() + s[1:] + "."


# ------------------------------------------------------------------ the laptop side: a folder of lesson files

STATE_FILE = ".slk-sync.json"
SKIP_DIRS = {"inbox", "outbox", ".slk-old", "node_modules", ".git"}


def folder_lessons(folder: str) -> List[Dict[str, Any]]:
    """[{"path", "lesson"}] for lesson.json / *.lesson.json under folder (not inbox/, outbox/, .slk-old/)."""
    out = []
    for dirpath, dirnames, filenames in os.walk(folder):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS and not d.startswith("."))
        for fn in sorted(filenames):
            if fn == "lesson.json" or fn.endswith(".lesson.json"):
                p = os.path.join(dirpath, fn)
                try:
                    with open(p, encoding="utf-8") as fh:
                        r = L.parse(fh.read())
                except (OSError, UnicodeDecodeError):
                    continue
                v = r.get("value")
                if r["ok"] and _obj(v) and _s(v.get("id")) and isinstance(v.get("items"), list) and \
                        isinstance(v.get("skills"), list):
                    out.append({"path": p, "lesson": v})
    return out


def folder_state(folder: str) -> Dict[str, Any]:
    p = os.path.join(folder, STATE_FILE)
    try:
        with open(p, encoding="utf-8") as fh:
            v = S.loads(fh.read())
        return v if _obj(v) else {}
    except (OSError, ValueError, UnicodeDecodeError):
        return {}


def save_folder_state(folder: str, st: Dict[str, Any]) -> None:
    with open(os.path.join(folder, STATE_FILE), "w", encoding="utf-8") as fh:
        json.dump(st, fh, ensure_ascii=False, indent=1)
        fh.write("\n")


def folder_view(folder: str) -> Dict[str, Any]:
    st = folder_state(folder)
    lessons = folder_lessons(folder)
    events = E.read_jsonl(os.path.join(folder, "evidence.jsonl"))
    child = st.get("child") if _obj(st.get("child")) else {}
    return {"lessons": [x["lesson"] for x in lessons], "paths": {x["lesson"]["id"]: x["path"] for x in lessons},
            "events": events, "requests": st.get("requests") if isinstance(st.get("requests"), list) else [],
            "profile": child, "child": child}


def apply_to_folder(text: Any, folder: str, now: Any = None, opts: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """slk sync import: apply a reply to a folder (lesson files, evidence.jsonl, .slk-sync.json). Never deletes:
    a lesson file that changes is first copied to .slk-old/<name>.<old version>.json."""
    opts = opts or {}
    lang = opts.get("lang") or "en"
    ms = _now_ms(now)
    r = read(text)
    if not r["ok"]:
        k = "empty" if r["error"] == "empty" else "unreadable"
        return {"ok": False, "kind": k, "already": False, "line": line({"kind": k}, lang), "fix": "", "note": None,
                "plan": None, "written": [], "films": []}
    V = folder_view(folder)
    P = plan(r["value"], V, ms, {"registry": opts.get("registry"), "tzOffsetMinutes": opts.get("tzOffsetMinutes"),
                                 "cut": "cut_off" in r["repairs"] or bool(opts.get("cut")), "kit": opts.get("kit"),
                                 "focusFilms": opts.get("focusFilms")})
    if P["kind"] == "backup":
        _plan_backup_lessons(r["value"], V, opts, P)
    res = {"ok": P["kind"] != "unknown", "kind": P["kind"], "already": P["already"], "line": line(P, lang),
           "fix": P["fix"], "note": P["note"], "notes": P["notes"], "plan": P, "written": [],
           "films": [] if P["already"] else _clone(P["films"])}
    if P["kind"] == "unknown" or P["already"] or P["kind"] == "own":
        return res
    try:
        _write_folder(folder, V, P, ms, r, res)
    except OSError as e:
        # nothing is marked as answered: the same file can be imported again once the disk has room
        P["failed"] = True
        res["ok"] = False
        res["line"] = line(P, lang)
        res["error"] = str(e)
    return res


def _plan_backup_lessons(value: Dict[str, Any], V: Dict[str, Any], opts: Dict[str, Any], P: Dict[str, Any]) -> None:
    """A phone's backup also carries its lessons (lessons added there, versions with the assistant's items): each
    current version is merged into the folder by item id, as the app's restore does. An item the folder has with the
    same id keeps the folder's text unless the phone's version is newer."""
    snap = value if value.get("kind") == "snapshot" else value.get("snapshot")
    ls = snap.get("lessons") if _obj(snap) else None
    if not _obj(ls):
        return
    have = {x["id"]: x for x in V["lessons"]}
    for i, lid in enumerate(sorted(ls)):
        rec = ls[lid]
        if not _obj(rec) or not _obj(rec.get("versions")):
            continue
        order = [v for v in (rec.get("order") if isinstance(rec.get("order"), list) else list(rec["versions"]))
                 if isinstance(v, str) and v in rec["versions"]]
        cur = rec.get("current") if isinstance(rec.get("current"), str) and rec.get("current") in rec["versions"] else \
            (order[-1] if order else None)
        ver = rec["versions"].get(cur) if cur is not None else None
        les = ver.get("lesson") if _obj(ver) else None
        if not _obj(les) or les.get("id", lid) != lid:
            continue
        src = _clone(les)
        src["id"] = lid
        if lid in have:
            src["extends"] = lid
            if _cmp_semver(src.get("version"), have[lid].get("version")) <= 0:
                old = {x.get("id") for x in have[lid]["items"] if _obj(x)}
                src["items"] = [x for x in (src.get("items") if isinstance(src.get("items"), list) else [])
                                if not (_obj(x) and x.get("id") in old)]
        n = len(P["lessons"])
        _plan_lesson(src, V, opts, P, i)
        for x in P["lessons"][n:]:
            if x["store"]:
                P["counts"]["lessons_new" if x["isNew"] else "lessons_updated"] += 1
            P["counts"]["items_added"] += len(x["added"])


def _old_copy_name(folder: str, path: str, version: Any) -> str:
    """.slk-old/<path inside the folder, / as __>.<version>.json: two lesson.json files never share a name."""
    rel = os.path.relpath(path, folder)
    base = rel[:-5] if rel.endswith(".json") else rel
    base = re.sub(r"[\\/:]+", "__", base)
    old_dir = os.path.join(folder, ".slk-old")
    name = os.path.join(old_dir, "%s.%s.json" % (base, version if _s(version) else "old"))
    k = 2
    while os.path.exists(name):
        name = os.path.join(old_dir, "%s.%s-%d.json" % (base, version if _s(version) else "old", k))
        k += 1
    return name


def _write_folder(folder: str, V: Dict[str, Any], P: Dict[str, Any], ms: int, r: Dict[str, Any],
                  res: Dict[str, Any]) -> None:
    st = folder_state(folder)
    reqs = st.get("requests") if isinstance(st.get("requests"), list) else []
    closed = _closed_ids({"requests": [q for q in reqs if _obj(q)]})
    if P["kind"] in ("backup", "app_file") and _obj(r["value"].get("child")) and not _obj(st.get("child")):
        st["child"] = {k: r["value"]["child"].get(k) for k in ("gender", "lang", "exam_date")}
    if P["events"]:
        n = E.append_jsonl(os.path.join(folder, "evidence.jsonl"), P["events"])
        res["written"].append("evidence.jsonl (+%d)" % n)
    have = {q.get("id") for q in reqs if _obj(q)}
    for q in P["requests"]:
        if q["id"] not in have and q["id"] not in closed:
            reqs.append(q)
            have.add(q["id"])
    for rec in P["lessons"]:
        if rec["store"]:
            path = V["paths"].get(rec["id"])
            if path:
                os.makedirs(os.path.join(folder, ".slk-old"), exist_ok=True)
                old_ver = next((x.get("version") for x in V["lessons"] if x["id"] == rec["id"]), "old")
                with open(path, encoding="utf-8") as fh:
                    old = fh.read()
                with open(_old_copy_name(folder, path, old_ver), "w", encoding="utf-8") as fh:
                    fh.write(old)
            else:
                seg = re.sub(r"[^a-z0-9-]", "-", rec["id"].split("/")[-1].lower()) or "lesson"
                path = os.path.join(folder, seg + ".lesson.json")
                k = 2
                while os.path.exists(path):
                    path = os.path.join(folder, "%s-%d.lesson.json" % (seg, k))
                    k += 1
            with open(path, "w", encoding="utf-8") as fh:
                json.dump(rec["lesson"], fh, ensure_ascii=False, indent=1)
                fh.write("\n")
            res["written"].append(os.path.relpath(path, folder))
        reqs = [q for q in reqs if not (_obj(q) and q.get("kind") == "fix" and q.get("lesson") == rec["id"])]
        if rec["rejected"] and rec["fix"]:
            fq = {"kind": "fix", "lesson": rec["id"], "title": rec["lesson"].get("title") or rec["id"],
                  "count": len(rec["rejected"]), "text": rec["fix"]}
            fq["id"] = "r-" + hash12("fix|" + stringify(fq))
            fq["t"] = E.fmt_time(ms)
            reqs.append(fq)
    stored = {c["id"] for c in P["close"] if c["stored"]}
    reqs = [q for q in reqs if not (_obj(q) and q.get("id") in stored)]
    if P["done"]:
        reqs.append(P["done"])
        dones = [q for q in reqs if _obj(q) and q.get("kind") == "done"]
        keep = _focus_dones(dones)
        drop = set()
        left = len(dones) - MAX_DONE
        for q in dones:
            if left > 0 and q.get("id") not in keep:
                drop.add(q.get("id"))
                left -= 1
        reqs = [q for q in reqs if not (_obj(q) and q.get("id") in drop)]
    st["requests"] = reqs
    save_folder_state(folder, st)
    res["written"].append(STATE_FILE)


def folder_sync(folder: str, now: Any = None, opts: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """The app-side sync object made from a folder (slk sync make)."""
    V = folder_view(folder)
    state = {"lessons": V["lessons"], "events": V["events"], "child": V["child"],
             "profile": {"exam_date": V["child"].get("exam_date")}, "pending": {"requests": V["requests"]}}
    return make(state, now, opts)
