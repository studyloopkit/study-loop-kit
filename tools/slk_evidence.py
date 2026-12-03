"""Study Loop Kit - evidence log and skill status (contract section 5).

Mirror of app/core/evidence.js; the rules and every choice made where the contract is silent are documented at
the top of that file. Both run tests/fixtures/status/*.json and tests/fixtures/events/*.json.

    make_event(fields, now=None, rng=None) -> event
    validate(event) -> {"valid", "errors"}
    merge(*lists) -> union by id, sorted by time then id
    effective(events, now=None) -> final, not replaced, usable events up to now
    status(events, skill_ids, now, opts) -> {skill: {state, barrier, next_due, last_alone, attempts, secure_since}}
    read_jsonl(path) / append_jsonl(path, events) for subjects/<subject>/evidence.jsonl

Python 3.9 standard library only.
"""
from __future__ import annotations

import calendar
import datetime as _dt
import json
import math
import random
import re
import time
from typing import Any, Callable, Dict, Iterable, List, Optional

try:
    from . import slk_schema as S  # type: ignore
except ImportError:  # pragma: no cover
    import slk_schema as S  # type: ignore

DAY = 86400000
MAX_MS = 253370764799999  # 9998-12-31T23:59:59.999Z (see evidence.js)
INTERVALS = [1, 3, 7, 14, 30]
SUPPORT = ["none", "read_aloud", "oral_only", "hint", "unknown"]
RESPONSE = ["selected", "produced", "action"]
WHERE = ["app", "paper", "school"]
BY = ["auto", "parent_tap", "parent_override", "assistant", "school_paper"]
STATUS = ["final", "waiting"]
KEY_ORDER = ["id", "t", "lesson", "skill", "item", "component", "score", "max", "support", "response",
             "where", "by", "status", "replaces", "note"]

EVENT = {
    "type": "object",
    "required": ["id", "t", "lesson", "skill", "item", "component", "score", "max", "support", "response", "where",
                 "by", "status"],
    "properties": {
        "id": {"type": "string", "pattern": "^e-[0-9a-z]{4,32}$"},
        "t": {"type": "string", "minLength": 10},
        "lesson": {"type": "string", "minLength": 1},
        "skill": {"type": "string", "minLength": 1},
        "item": {"type": "string", "minLength": 1},
        "component": {"type": "string", "minLength": 1},
        "score": {"type": "number", "minimum": 0},
        "max": {"type": "number", "minimum": 0},
        "support": {"type": "string", "enum": SUPPORT},
        "response": {"type": "string", "enum": RESPONSE},
        "where": {"type": "string", "enum": WHERE},
        "by": {"type": "string", "enum": BY},
        "status": {"type": "string", "enum": STATUS, "default": "final"},
        "replaces": {"type": "string", "pattern": "^e-[0-9a-z]{4,32}$"},
        "note": {"type": "string"},
    },
}

# ------------------------------------------------------------------ ids

_B36 = "0123456789abcdefghijklmnopqrstuvwxyz"
_SYS = random.SystemRandom()


def make_id(prefix: str = "e", rng: Optional[Callable[[], float]] = None) -> str:
    """prefix + "-" + 12 base36 characters (like SLK.makeId)."""
    r = rng if rng is not None else _SYS.random
    out = "".join(_B36[int(r() * 36)] for _ in range(12))
    if not prefix:
        return out
    return prefix + out if prefix.endswith("-") else prefix + "-" + out


# ------------------------------------------------------------------ time

_TIME_RE = re.compile(r"^([0-9]{4})-([0-9]{2})-([0-9]{2})(?:[T ]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\.([0-9]{1,3})[0-9]*)?)?)?(Z|[+-][0-9]{2}:?[0-9]{2})?$")
_EPOCH = _dt.datetime(1970, 1, 1)


def parse_time(v: Any) -> Optional[int]:
    """ISO text (or epoch ms, or a datetime) -> epoch ms, or None."""
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return _in_range(int(math.floor(v)) if S.is_number(v) else None)
    if isinstance(v, _dt.datetime):
        if v.tzinfo is not None:
            v = v.astimezone(_dt.timezone.utc).replace(tzinfo=None)
        return _in_range(int((v - _EPOCH) // _dt.timedelta(milliseconds=1)))
    if not isinstance(v, str):
        return None
    m = _TIME_RE.match(v.strip(" \t\r\n"))
    if not m:
        return None
    y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
    h = int(m.group(4)) if m.group(4) else 0
    mi = int(m.group(5)) if m.group(5) else 0
    s = int(m.group(6)) if m.group(6) else 0
    ms = int((m.group(7) + "00")[:3]) if m.group(7) else 0
    if y < 1970 or y > 9998 or mo < 1 or mo > 12 or d < 1 or d > calendar.monthrange(y, mo)[1] or h > 23 or mi > 59 or s > 59:
        return None
    off = 0
    zone = m.group(8)
    if zone and zone != "Z":
        z = zone.replace(":", "")
        sign = -1 if z[0] == "-" else 1
        oh, om = int(z[1:3]), int(z[3:5])
        if oh > 23 or om > 59:
            return None
        off = sign * (oh * 60 + om) * 60000
    return _in_range(calendar.timegm((y, mo, d, h, mi, s, 0, 0, 0)) * 1000 + ms - off)


def _in_range(ms: Optional[int]) -> Optional[int]:
    return None if ms is None or ms < 0 or ms > MAX_MS else ms


def now_ms(now: Any) -> int:
    """now -> epoch ms; missing or unreadable -> the current time (as evidence.js nowMs)."""
    ms = None if now is None else parse_time(now)
    return int(time.time() * 1000) if ms is None else ms


_EXAM_RE = re.compile(r"^[ \t\r\n]*([0-9]{4}-[0-9]{2}-[0-9]{2})")


def exam_day(v: Any) -> Optional[int]:
    """exam_date -> start of the exam day (epoch ms), or None. Only the leading YYYY-MM-DD of a text counts."""
    if isinstance(v, str):
        m = _EXAM_RE.match(v)
        return parse_time(m.group(1)) if m else None
    ms = parse_time(v)
    return None if ms is None else day_start(ms)


def fmt_time(ms: Optional[int]) -> Optional[str]:
    if ms is None:
        return None
    return (_EPOCH + _dt.timedelta(milliseconds=ms)).strftime("%Y-%m-%dT%H:%M:%SZ")


def day_start(ms: int) -> int:
    return ms - (ms % DAY)


# ------------------------------------------------------------------ events

def make_event(fields: Optional[Dict[str, Any]] = None, now: Any = None,
               rng: Optional[Callable[[], float]] = None) -> Dict[str, Any]:
    fields = fields or {}
    base = {
        "id": fields.get("id") or make_id("e", rng),
        "t": fields.get("t") or fmt_time(now_ms(now)),
        "status": fields.get("status") or "final",
        "support": fields.get("support") or "unknown",
    }
    ev: Dict[str, Any] = {}
    for k in KEY_ORDER:
        if k in base:
            ev[k] = base[k]
        elif k in fields and fields[k] is not None:
            ev[k] = fields[k]
    for k in fields:
        if k not in ev and fields[k] is not None:
            ev[k] = fields[k]
    return ev


def validate(ev: Any) -> Dict[str, Any]:
    errors = list(S.check(EVENT, ev, root="the event")["errors"])
    if isinstance(ev, dict):
        if isinstance(ev.get("t"), str) and parse_time(ev["t"]) is None:
            errors.append({"path": "t", "rule": "time", "expected": "a date and time like 2026-12-03T18:40:00Z",
                           "got": S.describe(ev["t"]), "fix": 'Write "t" as YYYY-MM-DDTHH:MM:SSZ.'})
        mx = ev.get("max")
        sc = ev.get("score")
        if S.is_number(mx) and mx == 0:
            errors.append({"path": "max", "rule": "max_positive", "expected": "a number above 0", "got": "the number 0",
                           "fix": 'Set "max" to the points of the item (1 when it is right/wrong).'})
        if S.is_number(sc) and S.is_number(mx) and mx > 0 and sc > mx:
            errors.append({"path": "score", "rule": "score_max",
                           "expected": "a score not above max (" + S.fmt_num(mx) + ")",
                           "got": S.describe(sc), "fix": 'Lower "score" or raise "max".'})
        if isinstance(ev.get("replaces"), str) and ev.get("replaces") == ev.get("id"):
            errors.append({"path": "replaces", "rule": "replaces_self", "expected": "the id of another event",
                           "got": S.describe(ev["replaces"]), "fix": 'Point "replaces" at the event being corrected.'})
    return {"valid": not errors, "errors": errors}


def _js_str(v: Any) -> str:
    if v is None:
        return "undefined"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return S.fmt_num(v)
    return str(v)


def _sort_key(ev: Any) -> tuple:
    t = parse_time(ev.get("t")) if isinstance(ev, dict) else None
    # ids compare as UTF-16 code units, as JavaScript compares strings
    i = _js_str(ev.get("id")).encode("utf-16-be", "surrogatepass") if isinstance(ev, dict) else b""
    return (1, 0, i) if t is None else (0, t, i)


def merge(*lists: Iterable[Any]) -> List[Dict[str, Any]]:
    seen = set()
    out = []
    for lst in lists:
        if not isinstance(lst, list):
            continue
        for ev in lst:
            if not isinstance(ev, dict) or not isinstance(ev.get("id"), str) or ev["id"] in seen:
                continue
            seen.add(ev["id"])
            out.append(ev)
    out.sort(key=_sort_key)
    return out


def _usable(ev: Any) -> bool:
    return (isinstance(ev, dict) and isinstance(ev.get("id"), str) and isinstance(ev.get("skill"), str)
            and S.is_number(ev.get("score")) and S.is_number(ev.get("max")) and ev["max"] > 0
            and parse_time(ev.get("t")) is not None)


def effective(events: Optional[List[Any]], now: Any = None) -> List[Dict[str, Any]]:
    """now: omitted -> no time cut-off; given but unreadable -> the current time. See evidence.js for the
    correction rule (only final, readable, not-future events hide what they replace)."""
    cut = None if now is None else now_ms(now)
    events = events or []
    replaced = set()
    for ev in events:
        if not isinstance(ev, dict) or not isinstance(ev.get("replaces"), str):
            continue
        if ev.get("status", "final") != "final":
            continue
        t = parse_time(ev.get("t"))
        if t is None or (cut is not None and t > cut):
            continue
        replaced.add(ev["replaces"])
    seen = set()
    out = []
    for ev in events:
        if not _usable(ev) or ev["id"] in seen or ev["id"] in replaced:
            continue
        if ev.get("status", "final") != "final":
            continue
        if cut is not None and parse_time(ev["t"]) > cut:
            continue
        seen.add(ev["id"])
        out.append(ev)
    out.sort(key=_sort_key)
    return out


# ------------------------------------------------------------------ status

def is_alone(a: Dict[str, Any]) -> bool:
    return a.get("support") == "none"


def is_right(a: Dict[str, Any]) -> bool:
    return float(a["score"]) / float(a["max"]) >= 0.75


def _due(base: int, k: int, exam: Optional[Dict[str, int]]) -> int:
    """exam: None or {"day", "cap"} (start of the exam day, start of exam day - 2 days); see evidence.js."""
    d = day_start(base) + INTERVALS[min(k, len(INTERVALS) - 1)] * DAY
    if exam is not None and base < exam["day"] and d > exam["cap"]:
        d = max(exam["cap"], day_start(base) + DAY)
    return d


def _barrier(att: List[Dict[str, Any]], last_alone: int) -> Optional[str]:
    if last_alone >= 0 and is_right(att[last_alone]):
        return None
    right_alone = right_read = right_oral = right_known = right_any = False
    sel_right = prod_wrong = other_wrong = False
    for a in att:
        r = is_right(a)
        sup = a.get("support")
        if r:
            right_any = True
            if sup != "unknown":
                right_known = True
            if sup == "none":
                right_alone = True
            if sup == "read_aloud":
                right_read = True
            if sup == "oral_only":
                right_oral = True
        if is_alone(a):
            if r and a.get("response") == "selected":
                sel_right = True
            if not r and a.get("response") == "produced":
                prod_wrong = True
            if not r and a.get("response") != "produced":
                other_wrong = True
    if last_alone < 0 and right_any and not right_known:
        return None
    if not right_alone and right_read:
        return "reading"
    if not right_alone and right_oral and not other_wrong:
        return "writing"
    if sel_right and prod_wrong:
        return "recall"
    return "concept"


def _skill_status(att: List[Dict[str, Any]], exam: Optional[Dict[str, int]]) -> Dict[str, Any]:
    st: Dict[str, Any] = {"state": "new", "barrier": None, "next_due": None, "last_alone": None,
                          "attempts": len(att), "secure_since": None}
    if not att:
        return st
    last_wrong = -1
    last_alone = -1
    for i, a in enumerate(att):
        if is_alone(a):
            last_alone = i
            if not is_right(a):
                last_wrong = i
    if last_alone >= 0:
        st["last_alone"] = fmt_time(parse_time(att[last_alone]["t"]))

    s = -1
    comps = set()
    for i in range(last_wrong + 1, len(att)):
        a = att[i]
        if not is_alone(a) or not is_right(a):
            continue
        if a.get("response") in ("produced", "action"):
            s = i
            break
        if a.get("response") == "selected" and isinstance(a.get("component"), str) and a["component"] != "":
            comps.add(a["component"])
            if len(comps) >= 2:
                s = i
                break

    if s < 0:
        st["state"] = "gap"
        st["barrier"] = _barrier(att, last_alone)
        return st

    s_ms = parse_time(att[s]["t"])
    st["state"] = "secure"
    st["secure_since"] = fmt_time(s_ms)
    k = 0
    nxt = _due(s_ms, 0, exam)
    retained = False
    for i in range(s + 1, len(att)):
        a = att[i]
        if not is_alone(a) or not is_right(a):
            continue
        t_ms = parse_time(a["t"])
        if t_ms - s_ms >= 7 * DAY:
            retained = True
        if t_ms >= nxt:
            k += 1
            nxt = _due(t_ms, k, exam)
    if retained:
        st["state"] = "retained"
    st["next_due"] = fmt_time(nxt)
    return st


def status(events: Optional[List[Any]], skill_ids: Optional[List[str]] = None, now: Any = None,
           opts: Optional[Dict[str, Any]] = None) -> Dict[str, Dict[str, Any]]:
    opts = opts or {}
    cut = now_ms(now)
    exam = None
    if opts.get("exam_date"):
        ex = exam_day(opts["exam_date"])
        if ex is not None:
            exam = {"day": ex, "cap": ex - 2 * DAY}
    eff = [ev for ev in effective(events, cut) if not opts.get("lesson") or ev.get("lesson") == opts["lesson"]]
    if not isinstance(skill_ids, list):
        skill_ids = []
        for ev in eff:
            if ev["skill"] not in skill_ids:
                skill_ids.append(ev["skill"])
    out: Dict[str, Dict[str, Any]] = {}
    for sid in skill_ids:
        out[sid] = _skill_status([ev for ev in eff if ev["skill"] == sid], exam)
    return out


# ------------------------------------------------------------------ evidence.jsonl

def read_jsonl(path: str) -> List[Dict[str, Any]]:
    """Read an append-only evidence.jsonl; unreadable lines are skipped."""
    out = []
    try:
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    ev = S.loads(line)
                except ValueError:
                    continue
                if isinstance(ev, dict):
                    out.append(ev)
    except FileNotFoundError:
        return []
    return out


def append_jsonl(path: str, events: Iterable[Dict[str, Any]]) -> int:
    """Append events whose id is not already in the file. Returns how many were written.

    A file whose last line has no final newline (a hand edit, a write cut by a crash) gets one first, so the new
    event never glues onto it. An event that is not plain JSON (NaN, Infinity) is skipped, not written.
    """
    have = {ev.get("id") for ev in read_jsonl(path)}
    lines = []
    for ev in events:
        if not isinstance(ev, dict) or ev.get("id") in have:
            continue
        try:
            text = json.dumps(ev, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        except (ValueError, TypeError):
            continue
        lines.append(text + "\n")
        have.add(ev.get("id"))
    if not lines:
        return 0
    with open(path, "ab+") as fh:
        fh.seek(0, 2)
        if fh.tell() > 0:
            fh.seek(-1, 2)
            if fh.read(1) not in (b"\n", b"\r"):
                fh.seek(0, 2)
                fh.write(b"\n")
        fh.seek(0, 2)
        fh.write("".join(lines).encode("utf-8"))
    return len(lines)
