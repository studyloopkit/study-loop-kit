"""Study Loop Kit - creative film mode in Python: the twin of app/core/creative.js for the static checks (tokens,
scan) and the estimate, plus what only the laptop does: reading a scene file and putting the scenes into an outline
(contract section 8.11, skills/study-loop/references/creative-film.md). Python 3.9, standard library only. Same
results as the JS on tests/fixtures/creative/*.json (tests/test_creative.py runs both).

    scan(custom) -> {"ok", "problems": [{"code", "where", "line", "word"}]}
    estimate(n) -> tokens a model spends for n hand-made scenes
    read_scene(text) -> {"html", "css", "js"}      a scene file: <style>…</style>, markup, one <script>…</script>
    resolve(outline, folder) -> {"outline", "lines", "scenes"}   creative/<name>.html next to the outline, put inline
    custom_beats(outline) -> [beat id]
"""
from __future__ import annotations

import json
import os
import re
from typing import Any, Dict, List, Optional

LIMITS = {"bytes": 20000, "minFont": 22, "ms": 150, "nodes": 1500, "problems": 12}
EST = {"reference": 1600, "scene": 900}  # measured on the Stage 8 gates (see creative.js)
FORBID = ("eval Function fetch XMLHttpRequest WebSocket EventSource Worker SharedWorker importScripts import require "
          "setTimeout setInterval setImmediate requestAnimationFrame requestIdleCallback queueMicrotask Date performance crypto "
          "localStorage sessionStorage indexedDB caches navigator window self globalThis top parent opener frames document "
          "location postMessage alert confirm prompt WebAssembly BroadcastChannel MessageChannel Notification debugger RegExp").split(" ")
FORBID_MEMBER = ("constructor __proto__ ownerDocument defaultView contentWindow contentDocument getRootNode cookie "
                 "postMessage location opener parent sendBeacon animate getAnimations animation animationName transition").split(" ")
RE_KW = ["return", "typeof", "case", "do", "else", "in", "of", "new", "delete", "void", "throw", "instanceof", "yield", "await"]
_WS = re.compile("[ \t\r\v\f   -     　﻿]")
_ID_START = re.compile("[A-Za-z_$\u0080-￿]")
_ID_PART = re.compile("[A-Za-z0-9_$\u0080-￿]")
_DIGIT = re.compile("[0-9]")
_NUM_PART = re.compile("[0-9A-Za-z_.]")
NAME_RE = re.compile(r"^[a-z][a-z0-9_-]{0,31}$")
_F = re.I | re.A
# JavaScript's \s (Python's ASCII \s misses the no-break space; its Unicode \s adds \x1c-\x1f and \x85, misses \ufeff)
_S = "[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]"
_JS_TRIM = "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
MARKUP = [
    (re.compile(r"<S*/?S*(script|iframe|frame|frameset|object|embed|link|meta|base|form|portal|applet)\b".replace("S", _S), _F), "markup"),
    (re.compile(r"javascriptS*:".replace("S", _S), _F), "markup"),
    (re.compile(r"Son[a-z]{3,}S*=".replace("S", _S), _F), "markup"),
    (re.compile(r"\bsrcdoc\b", _F), "markup"),
    (re.compile(r"\b(?:https?|wss?|ftp)://", _F), "network"),
]
MOTION = [
    (re.compile(r"@keyframes|\banimation(?:-[a-z-]+)?S*:|\btransition(?:-[a-z-]+)?S*:".replace("S", _S), _F), "moves_after_1"),
    (re.compile(r"<S*(?:animate(?:Motion|Transform)?|set)\b".replace("S", _S), _F), "moves_after_1"),
]
CSS_BAD = [
    (re.compile(r"@import", _F), "markup"),
    (re.compile(r"url\(S*['\"]?(?!data:|#)".replace("S", _S), _F), "network"),
    (re.compile(r"expressionS*\(".replace("S", _S), _F), "markup"),
    (re.compile(r"behaviorS*:".replace("S", _S), _F), "markup"),
    (re.compile(r"-moz-binding", _F), "markup"),
]


def _is_obj(v: Any) -> bool:
    return isinstance(v, dict)


def tokens(src: str) -> Dict[str, Any]:
    """The twin of SLK.creative.tokens: {"tokens": [{t, v, line, d, at, dot?}], "error": {"line"} | None}."""
    s = str(src)
    n = len(s)
    st = {"i": 0, "line": 1, "depth": 0, "error": None}
    out: List[Dict[str, Any]] = []
    tstack: List[int] = []

    def ch(k: int) -> str:
        return s[k] if 0 <= k < n else ""

    def push(t: str, v: str, ln: int, at: int) -> None:
        out.append({"t": t, "v": v, "line": ln, "d": st["depth"], "at": at})

    def regex_ok() -> bool:
        if not out:
            return True
        p = out[-1]
        if p["t"] == "id":
            return not p.get("dot") and p["v"] in RE_KW
        if p["t"] == "p":
            return p["v"] not in (")", "]")
        return False

    def tmpl(ln: int) -> None:
        v, at = "", st["i"]
        while st["i"] < n:
            i = st["i"]
            c = s[i]
            if c == "\\":
                if ch(i + 1) == "\n":
                    st["line"] += 1
                v += s[i:i + 2]
                st["i"] += 2
                continue
            if c == "`":
                push("s", v, ln, at)
                st["i"] += 1
                return
            if c == "$" and ch(i + 1) == "{":
                push("s", v, ln, at)
                push("p", "${", st["line"], i)
                tstack.append(st["depth"])
                st["depth"] += 1
                st["i"] += 2
                return
            if c == "\n":
                st["line"] += 1
            v += c
            st["i"] += 1
        st["error"] = st["error"] or {"line": ln}

    while st["i"] < n and not st["error"]:
        i = st["i"]
        c = s[i]
        line = st["line"]
        if c == "\n":
            st["line"] += 1
            st["i"] += 1
            continue
        if _WS.match(c):
            st["i"] += 1
            continue
        if c == "/" and ch(i + 1) == "/":
            e1 = s.find("\n", i)
            st["i"] = n if e1 < 0 else e1
            continue
        if c == "/" and ch(i + 1) == "*":
            e2 = s.find("*/", i + 2)
            if e2 < 0:
                st["error"] = {"line": line}
                break
            st["line"] += s[i:e2].count("\n")
            st["i"] = e2 + 2
            continue
        if c in ("'", '"'):
            v, j, closed = "", i + 1, False
            while j < n:
                c2 = s[j]
                if c2 == "\\":
                    if ch(j + 1) == "\n":
                        st["line"] += 1
                    v += s[j:j + 2]
                    j += 2
                    continue
                if c2 == c:
                    closed = True
                    break
                if c2 == "\n":
                    break
                v += c2
                j += 1
            if not closed:
                st["error"] = {"line": line}
                break
            push("s", v, line, i)
            st["i"] = j + 1
            continue
        if c == "`":
            st["i"] += 1
            tmpl(line)
            continue
        if _ID_START.match(c):
            j = i + 1
            while j < n and _ID_PART.match(s[j]):
                j += 1
            prev = out[-1] if out else None
            out.append({"t": "id", "v": s[i:j], "line": line, "d": st["depth"], "at": i,
                        "dot": bool(prev and prev["t"] == "p" and prev["v"] in (".", "?."))})
            st["i"] = j
            continue
        if _DIGIT.match(c) or (c == "." and _DIGIT.match(ch(i + 1))):
            j = i
            hexa = c == "0" and ch(i + 1) in ("x", "X")
            while j < n and _NUM_PART.match(s[j]):
                if not hexa and s[j] in ("e", "E") and ch(j + 1) in ("+", "-"):
                    j += 2
                else:
                    j += 1
            push("n", s[i:j], line, i)
            st["i"] = j
            continue
        if c == "/" and regex_ok():
            j, cls, ok = i + 1, False, False
            while j < n:
                rc = s[j]
                if rc == "\\":
                    j += 2
                    continue
                if rc == "\n":
                    break
                if cls:
                    if rc == "]":
                        cls = False
                elif rc == "[":
                    cls = True
                elif rc == "/":
                    ok = True
                    break
                j += 1
            if not ok:
                st["error"] = {"line": line}
                break
            j += 1
            while j < n and "a" <= s[j] <= "z":
                j += 1
            push("r", s[i:j], line, i)
            st["i"] = j
            continue
        p3, p2 = s[i:i + 3], s[i:i + 2]
        if p3 == "...":
            push("p", p3, line, i)
            st["i"] += 3
            continue
        if p2 == "=>" or (p2 == "?." and not _DIGIT.match(ch(i + 2))):
            push("p", p2, line, i)
            st["i"] += 2
            continue
        if c == "{":
            push("p", c, line, i)
            st["depth"] += 1
            st["i"] += 1
            continue
        if c == "}":
            if tstack and tstack[-1] == st["depth"] - 1:
                st["depth"] -= 1
                tstack.pop()
                st["i"] += 1
                tmpl(line)
                continue
            st["depth"] -= 1
            push("p", c, line, i)
            st["i"] += 1
            continue
        push("p", c, line, i)
        st["i"] += 1
    if not st["error"] and (tstack or st["depth"] != 0):
        st["error"] = {"line": st["line"]}
    return {"tokens": out, "error": st["error"]}


def _is_p(tk: Optional[Dict[str, Any]], v: str) -> bool:
    return bool(tk) and tk["t"] == "p" and tk["v"] == v


def _is_id(tk: Optional[Dict[str, Any]], v: str) -> bool:
    return bool(tk) and tk["t"] == "id" and not tk.get("dot") and tk["v"] == v


def _close_paren(T: List[Dict[str, Any]], k: int) -> int:
    lvl = 0
    for j in range(k, len(T)):
        if _is_p(T[j], "("):
            lvl += 1
        elif _is_p(T[j], ")"):
            lvl -= 1
            if lvl == 0:
                return j
    return -1


def _at(T: List[Dict[str, Any]], k: int) -> Optional[Dict[str, Any]]:
    return T[k] if 0 <= k < len(T) else None


def utf8_len(s: str) -> int:
    return len(s.encode("utf-8", "surrogatepass"))


def scan(custom: Any) -> Dict[str, Any]:
    """The twin of SLK.creative.scan."""
    probs: List[Dict[str, Any]] = []
    seen = set()

    def add(code: str, where: str, line: int, word: str) -> None:
        k = code + "|" + word
        if k in seen or len(probs) >= LIMITS["problems"]:
            return
        seen.add(k)
        probs.append({"code": code, "where": where, "line": line, "word": word})

    if not _is_obj(custom):
        add("shape", "", 0, "custom")
        return {"ok": False, "problems": probs}
    js = custom.get("js")
    if not isinstance(js, str) or not js.strip(_JS_TRIM):
        add("no_code", "js", 0, "")
        return {"ok": False, "problems": probs}
    for k in ("html", "css"):
        if custom.get(k) is not None and not isinstance(custom.get(k), str):
            add("shape", k, 0, k)
    if probs:
        return {"ok": False, "problems": probs}
    html, css = custom.get("html") or "", custom.get("css") or ""
    size = utf8_len(js) + utf8_len(html) + utf8_len(css)
    if "data" in custom:
        import slk_pack as P
        size += utf8_len(P.js_stringify(custom["data"]))
    if size > LIMITS["bytes"]:
        add("too_big", "", 0, str(size))
    tk = tokens(js)
    T = tk["tokens"]
    if tk["error"]:
        add("unclosed", "js", tk["error"]["line"], "")
        return {"ok": False, "problems": probs}
    has_scene = False
    for k, x in enumerate(T):
        if x["t"] == "id" and not x.get("dot"):
            # an object's key ({top: 1}) is only a name, not the global
            key = _is_p(_at(T, k + 1), ":") and (_is_p(_at(T, k - 1), "{") or _is_p(_at(T, k - 1), ","))
            if not key and (x["v"] in FORBID or x["v"].startswith("__slk")):
                add("forbidden", "js", x["line"], x["v"])
            n2 = _at(T, k + 2)
            if x["v"] == "Math" and _is_p(_at(T, k + 1), ".") and n2 and n2["t"] == "id" and n2["v"] == "random":
                add("forbidden", "js", x["line"], "Math.random")
            n1 = _at(T, k + 1)
            if x["v"] == "function" and x["d"] == 0 and n1 and n1["t"] == "id" and n1["v"] == "scene" and _is_p(n2, "("):
                has_scene = True
            if x["v"] == "for":
                f = k + 2 if _is_id(_at(T, k + 1), "await") else k + 1
                fe = _close_paren(T, f) if _is_p(_at(T, f), "(") else -1
                if fe < 0 or not _is_p(_at(T, fe + 1), "{"):
                    add("loop_braces", "js", x["line"], "for")
            elif x["v"] == "while":
                we = _close_paren(T, k + 1) if _is_p(_at(T, k + 1), "(") else -1
                if we < 0 or (not _is_p(_at(T, we + 1), "{") and not _is_p(_at(T, k - 1), "}")):
                    add("loop_braces", "js", x["line"], "while")
            elif x["v"] == "do" and not _is_p(_at(T, k + 1), "{"):
                add("loop_braces", "js", x["line"], "do")
        elif x["t"] == "id":
            if x["v"] in FORBID_MEMBER:
                add("forbidden", "js", x["line"], "." + x["v"])
        elif x["t"] == "s":
            if x["v"] in FORBID_MEMBER or x["v"] in FORBID:
                add("forbidden", "js", x["line"], x["v"])
            _text_problems(x["v"], "js", x["line"], MARKUP + MOTION, add)
        elif x["t"] == "r":
            add("forbidden", "js", x["line"], "regex")
        elif _is_p(x, "\\"):
            add("forbidden", "js", x["line"], "\\u")
    if not has_scene:
        add("no_scene", "js", 0, "scene")
    _text_problems(html, "html", None, MARKUP + MOTION, add)
    _text_problems(css, "css", None, MARKUP + MOTION + CSS_BAD, add)
    return {"ok": not probs, "problems": probs}


def _text_problems(text: str, where: str, line0: Optional[int], rules: List[Any], add: Any) -> None:
    for rx, code in rules:
        m = rx.search(text)
        if m:
            line = line0 if line0 is not None else text[:m.start()].count("\n") + 1
            add(code, where, line, re.sub(_S + "+", " ", m.group(0)).strip(_JS_TRIM).lower())


def estimate(n: int) -> int:
    n = max(0, int(n or 0))
    if not n:
        return 0
    return int(round((EST["reference"] + n * EST["scene"]) / 100.0)) * 100


def custom_beats(outline: Any) -> List[str]:
    return [b["id"] for b in (outline.get("beats") or []) if _is_obj(b) and b.get("effect") == "custom"] \
        if _is_obj(outline) else []


_STYLE_RE = re.compile(r"<style\b[^>]*>(.*?)</style\s*>", re.S | re.I)
_SCRIPT_RE = re.compile(r"<script\b[^>]*>(.*?)</script\s*>", re.S | re.I)


def read_scene(text: str) -> Dict[str, str]:
    """A scene file (creative/<name>.html): its <style> blocks, its one <script> (the scene), the rest is markup."""
    css = "\n".join(m.group(1).strip("\n") for m in _STYLE_RE.finditer(text))
    scripts = [m.group(1) for m in _SCRIPT_RE.finditer(text)]
    rest = _SCRIPT_RE.sub("", _STYLE_RE.sub("", text))
    rest = re.sub(r"<!--.*?-->", "", rest, flags=re.S).strip()
    out = {"js": "\n".join(s.strip("\n") for s in scripts)}
    if css.strip():
        out["css"] = css
    if rest:
        out["html"] = rest
    return out


def resolve(outline: Dict[str, Any], folder: str) -> Dict[str, Any]:
    """Each custom beat's scene file (creative/<custom.scene or beat id>.html in `folder`) read into the beat's custom
    object; lines for the assistant say what was found and what the static checks say. Nothing is ever run here."""
    o = json.loads(json.dumps(outline))
    lines: List[str] = []
    scenes: Dict[str, Any] = {}
    ids = custom_beats(o)
    if not ids:
        return {"outline": o, "lines": lines, "scenes": scenes}
    if o.get("mode") != "creative":
        lines.append("  warning: %s play their slides: the outline has no \"mode\": \"creative\"" % ", ".join(ids))
        return {"outline": o, "lines": lines, "scenes": scenes}
    for b in o["beats"]:
        if not _is_obj(b) or b.get("effect") != "custom":
            continue
        cu = b.get("custom") if _is_obj(b.get("custom")) else {}
        if isinstance(cu.get("js"), str):
            r = scan(cu)
            scenes[b["id"]] = {"file": None, "scan": r}
            lines.append(_scene_line(b["id"], "(inline)", r, cu))
            continue
        name = cu.get("scene") if isinstance(cu.get("scene"), str) else b["id"]
        if not NAME_RE.match(name) and name != b["id"]:
            lines.append("  - %s: scene name %r: use a-z 0-9 _ - (the file creative/<name>.html)" % (b["id"], name))
            continue
        path = os.path.join(folder, "creative", name + ".html")
        if not os.path.isfile(path):
            lines.append("  %s: no creative/%s.html yet: the beat plays its slide" % (b["id"], name))
            continue
        with open(path, encoding="utf-8") as fh:
            part = read_scene(fh.read())
        merged = dict(cu)
        merged.update(part)
        merged["scene"] = name
        b["custom"] = merged
        r = scan(merged)
        scenes[b["id"]] = {"file": path, "scan": r}
        lines.append(_scene_line(b["id"], "creative/%s.html" % name, r, merged))
    return {"outline": o, "lines": lines, "scenes": scenes}


def _scene_line(bid: str, where: str, r: Dict[str, Any], cu: Dict[str, Any]) -> str:
    kb = (utf8_len(cu.get("js") or "") + utf8_len(cu.get("html") or "") + utf8_len(cu.get("css") or "")) / 1024.0
    if r["ok"]:
        return ("  %s: scene %s OK (%.1f KB) in the static check only; python3 slk.py scene-check <outline> runs the page "
                "checks (still from t = 1, sizes, overlap) and saves its frames" % (bid, where, kb))
    probs = "; ".join("%s%s%s" % (p["code"], " " + p["word"] if p["word"] else "",
                                  " (%s line %d)" % (p["where"], p["line"]) if p["line"] else "") for p in r["problems"])
    return "  - %s: scene %s NOT USED, the beat plays its slide: %s" % (bid, where, probs)
